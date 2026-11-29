-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 18 P8 — support tickets and feedback (docs/SUPPORT.md).
--
-- A workspace's tickets, their thread and attachments, and the quick
-- feedback items belong to the workspace (tenant_isolation, as every
-- tenant table). The platform admin panel reads and works them across
-- companies through the platform role (platform_access policies); writes
-- of the panel scope their transaction to the ticket's company first
-- (set_config('app.tenant_id', …, true)).
--
-- Internal notes of the support team are never visible to a company: a
-- restrictive policy hides internal messages and attachments from the
-- application role whatever a query asks for; only the platform role
-- (which is not a member of messora_app) sees them.

-- Human-friendly, platform-wide ticket numbers: MSR-T-000123.
CREATE SEQUENCE support_ticket_number_seq;

CREATE TABLE support_tickets (
    id                    uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id             uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    number                bigint NOT NULL DEFAULT nextval('support_ticket_number_seq') UNIQUE,
    -- A category key of the platform's support settings (labels live there).
    category              text NOT NULL CHECK (category ~ '^[a-z][a-z0-9_]{0,39}$'),
    priority              text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
    -- open: waiting for support; pending: waiting for the customer;
    -- resolved: support considers it done; closed: finished.
    status                text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'pending', 'resolved', 'closed')),
    subject               text NOT NULL CHECK (length(subject) BETWEEN 1 AND 200),
    description           text NOT NULL CHECK (length(description) <= 20000),
    -- Captured with the ticket and shown to the person before sending:
    -- page, browser, operating system, app version, workspace, user.
    context               jsonb NOT NULL DEFAULT '{}'::jsonb,
    source                text NOT NULL DEFAULT 'panel' CHECK (source IN ('panel', 'feedback')),
    created_by            uuid REFERENCES users (id) ON DELETE SET NULL,
    -- A platform admin.
    assignee_id           uuid REFERENCES users (id) ON DELETE SET NULL,
    merged_into           uuid,
    first_response_due_at timestamptz,
    resolution_due_at     timestamptz,
    first_responded_at    timestamptz,
    resolved_at           timestamptz,
    closed_at             timestamptz,
    last_activity_at      timestamptz NOT NULL DEFAULT now(),
    last_support_reply_at timestamptz,
    -- When the ticket's creator last opened it (unread replies).
    customer_seen_at      timestamptz,
    -- squawk-ignore prefer-bigint-over-smallint
    rating                smallint CHECK (rating BETWEEN 1 AND 5),
    rating_comment        text NOT NULL DEFAULT '' CHECK (length(rating_comment) <= 2000),
    rated_at              timestamptz,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT support_tickets_tenant_id_key UNIQUE (tenant_id, id),
    CONSTRAINT support_tickets_merged_fkey FOREIGN KEY (tenant_id, merged_into) REFERENCES support_tickets (tenant_id, id),
    CONSTRAINT support_tickets_not_self CHECK (merged_into IS NULL OR merged_into <> id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX support_tickets_tenant_idx ON support_tickets (tenant_id, last_activity_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX support_tickets_inbox_idx ON support_tickets (status, last_activity_at DESC);

CREATE TABLE support_messages (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    ticket_id   uuid NOT NULL,
    -- customer: a member of the workspace; support: a platform admin;
    -- system: Messora (status changes, merges, automatic closing).
    author_kind text NOT NULL CHECK (author_kind IN ('customer', 'support', 'system')),
    author_id   uuid REFERENCES users (id) ON DELETE SET NULL,
    body        text NOT NULL DEFAULT '' CHECK (length(body) <= 20000),
    -- An internal note of the support team: never shown to the company.
    internal    boolean NOT NULL DEFAULT false,
    -- A system event (status, priority, category, assigned, merged,
    -- support_access, auto_closed, rated) and its details.
    event       text CHECK (event ~ '^[a-z_]{1,40}$'),
    event_data  jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT support_messages_tenant_id_key UNIQUE (tenant_id, id),
    CONSTRAINT support_messages_ticket_fkey FOREIGN KEY (tenant_id, ticket_id) REFERENCES support_tickets (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX support_messages_ticket_idx ON support_messages (ticket_id, created_at);

CREATE TABLE feedback_items (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    -- The emoji scale: 1 (very unhappy) … 5 (very happy).
    -- squawk-ignore prefer-bigint-over-smallint
    rating     smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
    message    text NOT NULL DEFAULT '' CHECK (length(message) <= 5000),
    page_url   text NOT NULL DEFAULT '' CHECK (length(page_url) <= 2000),
    context    jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_by uuid REFERENCES users (id) ON DELETE SET NULL,
    tags       text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 20),
    status     text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'converted')),
    ticket_id  uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT feedback_items_tenant_id_key UNIQUE (tenant_id, id),
    CONSTRAINT feedback_items_ticket_fkey FOREIGN KEY (tenant_id, ticket_id) REFERENCES support_tickets (tenant_id, id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX feedback_items_created_idx ON feedback_items (created_at DESC);

-- Files of tickets, replies and feedback, in the object store under the
-- company's prefix (t/<tenant>/support/…). An upload is linked to a
-- ticket, a message or a feedback item when it is sent; unlinked uploads
-- are removed after a day.
CREATE TABLE support_attachments (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    ticket_id     uuid,
    message_id    uuid,
    feedback_id   uuid,
    storage_key   text NOT NULL CHECK (length(storage_key) <= 300),
    filename      text NOT NULL CHECK (length(filename) BETWEEN 1 AND 240),
    content_type  text NOT NULL CHECK (length(content_type) <= 120),
    size_bytes    bigint NOT NULL CHECK (size_bytes > 0),
    uploader_kind text NOT NULL CHECK (uploader_kind IN ('customer', 'support')),
    uploaded_by   uuid REFERENCES users (id) ON DELETE SET NULL,
    -- Attached to an internal note.
    internal      boolean NOT NULL DEFAULT false,
    created_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT support_attachments_ticket_fkey FOREIGN KEY (tenant_id, ticket_id) REFERENCES support_tickets (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT support_attachments_message_fkey FOREIGN KEY (tenant_id, message_id) REFERENCES support_messages (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT support_attachments_feedback_fkey FOREIGN KEY (tenant_id, feedback_id) REFERENCES feedback_items (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX support_attachments_ticket_idx ON support_attachments (ticket_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX support_attachments_unlinked_idx ON support_attachments (created_at) WHERE ticket_id IS NULL AND feedback_id IS NULL;

-- Canned responses of the support team (platform table; companies have
-- no access).
CREATE TABLE support_canned_responses (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    title      text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    body       text NOT NULL CHECK (length(body) BETWEEN 1 AND 10000),
    -- The language it is written in; 'any' fits every ticket.
    locale     text NOT NULL DEFAULT 'any' CHECK (locale IN ('tr', 'en', 'any')),
    created_by uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON support_tickets USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON support_messages USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE feedback_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON feedback_items USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE support_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_attachments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON support_attachments USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Internal notes and their files stay with the support team.
CREATE POLICY hide_internal ON support_messages AS RESTRICTIVE FOR SELECT TO messora_app USING (NOT internal);
CREATE POLICY hide_internal ON support_attachments AS RESTRICTIVE FOR SELECT TO messora_app USING (NOT internal);

-- ── Privileges ─────────────────────────────────────────────────────────────
-- A company never deletes its tickets, their thread or its feedback;
-- unlinked uploads are cleaned up in the company's own job.
REVOKE DELETE ON support_tickets, support_messages, feedback_items FROM messora_app;
REVOKE ALL ON support_canned_responses FROM messora_app;
GRANT USAGE ON SEQUENCE support_ticket_number_seq TO messora_app, messora_platform;
-- The platform panel works the tickets and feedback of every company.
GRANT SELECT, INSERT, UPDATE ON support_tickets, support_messages, feedback_items TO messora_platform;
GRANT SELECT, INSERT, UPDATE, DELETE ON support_attachments TO messora_platform;
GRANT SELECT, INSERT, UPDATE, DELETE ON support_canned_responses TO messora_platform;
CREATE POLICY platform_access ON support_tickets TO messora_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_access ON support_messages TO messora_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_access ON feedback_items TO messora_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_access ON support_attachments TO messora_platform USING (true) WITH CHECK (true);

-- Every member sees the workspace's tickets and opens new ones; replying
-- to, closing and rating someone else's ticket needs support.manage.
INSERT INTO permissions (key, module, description) VALUES
    ('support.manage', 'support', 'Reply to, close and rate every support ticket of the workspace')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'support.manage' FROM roles r WHERE r.key IN ('owner', 'admin')
ON CONFLICT DO NOTHING;

-- +goose Down
-- Down migrations intentionally drop what Up created.
DELETE FROM role_permissions WHERE permission_key = 'support.manage';
DELETE FROM permissions WHERE key = 'support.manage';
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS support_canned_responses;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS support_attachments;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS feedback_items;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS support_messages;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS support_tickets;
-- squawk-ignore ban-drop-sequence
DROP SEQUENCE IF EXISTS support_ticket_number_seq;
