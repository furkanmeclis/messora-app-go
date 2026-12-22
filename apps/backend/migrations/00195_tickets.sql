-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Tickets (departments-tickets, departments spec D13): a piece of work
-- about a contact, numbered per company from #1001, optionally linked to a
-- conversation and to messages of the same contact. Uninstalling the
-- extension keeps every row.
CREATE TABLE ticket_counters (
    tenant_id   uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    last_number bigint NOT NULL DEFAULT 1000
);
ALTER TABLE ticket_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_counters FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON ticket_counters USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE tickets (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    number          bigint NOT NULL,
    subject         text NOT NULL CHECK (length(subject) BETWEEN 1 AND 200),
    status          text NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'waiting_customer', 'waiting_internal', 'resolved', 'closed')),
    priority        text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    department_id   uuid,
    assignee_id     uuid REFERENCES users (id) ON DELETE SET NULL,
    contact_id      uuid NOT NULL REFERENCES contacts (id) ON DELETE CASCADE,
    conversation_id uuid REFERENCES conversations (id) ON DELETE SET NULL,
    created_by      uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    resolved_at     timestamptz,
    closed_at       timestamptz,
    UNIQUE (tenant_id, number),
    CONSTRAINT tickets_department_id_fkey FOREIGN KEY (tenant_id, department_id)
        REFERENCES departments (tenant_id, id) ON DELETE SET NULL (department_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tickets_list_idx ON tickets (tenant_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tickets_conversation_idx ON tickets (conversation_id) WHERE conversation_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tickets_contact_idx ON tickets (contact_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tickets_department_idx ON tickets (tenant_id, department_id, status);
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tickets USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE ticket_messages (
    ticket_id  uuid NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
    message_id uuid NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    linked_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (ticket_id, message_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX ticket_messages_message_idx ON ticket_messages (message_id);
ALTER TABLE ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON ticket_messages USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE ticket_notes (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    ticket_id     uuid NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
    author_id     uuid REFERENCES users (id) ON DELETE SET NULL,
    body          text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
    audience      text NOT NULL DEFAULT 'company' CHECK (audience IN ('company', 'department')),
    department_id uuid,
    created_at    timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX ticket_notes_ticket_idx ON ticket_notes (ticket_id, id);
ALTER TABLE ticket_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_notes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON ticket_notes USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE ticket_events (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    ticket_id  uuid NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('created', 'status_changed', 'priority_changed', 'assignee_changed',
        'department_changed', 'subject_changed', 'messages_linked', 'message_sent', 'note_added', 'archive_moved')),
    actor_type text NOT NULL CHECK (actor_type IN ('user', 'system', 'automation', 'api_key')),
    actor_id   uuid,
    data       jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX ticket_events_ticket_idx ON ticket_events (ticket_id, id);
ALTER TABLE ticket_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON ticket_events USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

INSERT INTO permissions (key, module, description) VALUES
    ('tickets.read', 'tickets', 'View tickets'),
    ('tickets.manage', 'tickets', 'Create and change tickets');
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM roles r, (VALUES ('tickets.read'), ('tickets.manage')) AS p (key)
WHERE r.key IN ('owner', 'admin', 'manager', 'agent')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key IN ('tickets.read', 'tickets.manage');
DELETE FROM permissions WHERE key IN ('tickets.read', 'tickets.manage');
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS ticket_events;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS ticket_notes;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS ticket_messages;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS tickets;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS ticket_counters;
