-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The Departmanlar extension package (docs/superpowers/specs/
-- 2026-12-13-departments-module-design.md): departments with members and
-- leads, the department and routing state of each conversation, the
-- transfer log, read-only access grants after a transfer, templates per
-- department and campaign replies to a department. Nothing here is ever
-- deleted by uninstalling, pausing or archiving (D19, D20).

CREATE TABLE departments (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    name            text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    -- Stable machine name (the external classifier answers it).
    code            text NOT NULL CHECK (code ~ '^[a-z0-9][a-z0-9_-]{1,31}$'),
    -- What the department handles (AI routing reads it).
    description     text NOT NULL DEFAULT '' CHECK (length(description) <= 500),
    is_default      boolean NOT NULL DEFAULT false,
    assignment_mode text NOT NULL DEFAULT 'pool' CHECK (assignment_mode IN ('pool', 'round_robin', 'least_busy')),
    -- At most this many open conversations per member (automatic modes).
    -- squawk-ignore prefer-bigint-over-int
    member_cap      integer CHECK (member_cap > 0),
    -- Weekly schedule; NULL is around the clock.
    business_hours  jsonb CHECK (business_hours IS NULL OR jsonb_typeof(business_hours) = 'object'),
    reopen_rule     text NOT NULL DEFAULT 'window' CHECK (reopen_rule IN ('window', 'same', 'reroute')),
    -- squawk-ignore prefer-bigint-over-int
    reopen_days     integer NOT NULL DEFAULT 7 CHECK (reopen_days BETWEEN 1 AND 365),
    ai_profile_id   uuid REFERENCES ai_profiles (id) ON DELETE SET NULL,
    -- The member who got the last round-robin assignment.
    rr_cursor       uuid,
    status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
    archived_at     timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT departments_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT departments_code_key UNIQUE (tenant_id, code)
);
-- One default department per workspace.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX departments_default_key ON departments (tenant_id) WHERE is_default;
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON departments USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE department_members (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    department_id uuid NOT NULL,
    user_id       uuid NOT NULL,
    role          text NOT NULL DEFAULT 'member' CHECK (role IN ('lead', 'member')),
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (department_id, user_id),
    CONSTRAINT department_members_department_id_fkey FOREIGN KEY (tenant_id, department_id)
        REFERENCES departments (tenant_id, id) ON DELETE CASCADE,
    -- A member of the workspace; leaving the workspace leaves its departments.
    CONSTRAINT department_members_user_id_fkey FOREIGN KEY (tenant_id, user_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX department_members_user_idx ON department_members (tenant_id, user_id);
ALTER TABLE department_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE department_members FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON department_members USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Workspace-wide settings of the package (one row per workspace).
CREATE TABLE department_settings (
    tenant_id           uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    -- Who keeps read-only access after a transfer (D10).
    transfer_visibility text NOT NULL DEFAULT 'transferrer' CHECK (transfer_visibility IN ('nobody', 'transferrer', 'old_department')),
    -- AI routing's confidence threshold.
    ai_threshold        numeric(3, 2) NOT NULL DEFAULT 0.70 CHECK (ai_threshold BETWEEN 0 AND 1),
    -- Departments mode starts when the setup wizard is finished.
    setup_completed_at  timestamptz,
    -- The wizard's first step: AI auto-reply on or off.
    ai_reply_choice     text CHECK (ai_reply_choice IN ('on', 'off')),
    updated_at          timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE department_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE department_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON department_settings USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- A conversation's department and routing state. The columns are added
-- empty (nothing to rewrite); the indexes come in the next migration,
-- built without blocking writes.
ALTER TABLE conversations ADD COLUMN department_id uuid;
ALTER TABLE conversations ADD COLUMN routing_state text NOT NULL DEFAULT 'none';
ALTER TABLE conversations ADD COLUMN routing_reason text;
ALTER TABLE conversations ADD COLUMN routing_started_at timestamptz;
ALTER TABLE conversations ADD COLUMN routed_at timestamptz;
ALTER TABLE conversations ADD CONSTRAINT conversations_routing_state_check
    CHECK (routing_state IN ('none', 'pending', 'placed')) NOT VALID;
ALTER TABLE conversations ADD CONSTRAINT conversations_routing_reason_check
    CHECK (routing_reason IN ('sticky', 'number', 'tag', 'ai', 'external', 'default', 'manual', 'transfer', 'campaign', 'archive')) NOT VALID;
ALTER TABLE conversations ADD CONSTRAINT conversations_department_id_fkey FOREIGN KEY (tenant_id, department_id)
    REFERENCES departments (tenant_id, id) ON DELETE SET NULL (department_id) NOT VALID;

-- The department that held the conversation when a message was sent or
-- received (D25): per-department reports stay right after transfers. No
-- foreign key on this large table: departments that hold anything are
-- never deleted (only archived).
ALTER TABLE messages ADD COLUMN department_id uuid;

-- +goose StatementBegin
CREATE FUNCTION messages_department_fill() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.department_id IS NULL THEN
        SELECT c.department_id INTO NEW.department_id
        FROM conversations c
        WHERE c.contact_id = NEW.contact_id AND c.phone_number_id = NEW.phone_number_id;
    END IF;
    RETURN NEW;
END
$$;
-- +goose StatementEnd
CREATE TRIGGER messages_department_fill BEFORE INSERT ON messages
    FOR EACH ROW EXECUTE FUNCTION messages_department_fill();

-- Every route, transfer and archive move of a conversation, with its real
-- result (a failed transfer is logged as failed, never as done).
CREATE TABLE conversation_transfers (
    id                 uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id          uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    conversation_id    uuid NOT NULL,
    contact_id         uuid NOT NULL,
    kind               text NOT NULL CHECK (kind IN ('route', 'transfer', 'archive')),
    from_department_id uuid,
    to_department_id   uuid,
    reason             text NOT NULL DEFAULT '' CHECK (length(reason) <= 40),
    actor_type         text NOT NULL CHECK (actor_type IN ('user', 'api_key', 'system', 'automation', 'ai')),
    actor_id           uuid,
    note               text CHECK (length(note) <= 2000),
    result             text NOT NULL CHECK (result IN ('done', 'failed')),
    error_code         text CHECK (length(error_code) <= 80),
    detail             jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(detail) = 'object'),
    created_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT conversation_transfers_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT conversation_transfers_conversation_id_fkey FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES conversations (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT conversation_transfers_contact_id_fkey FOREIGN KEY (tenant_id, contact_id)
        REFERENCES contacts (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT conversation_transfers_from_fkey FOREIGN KEY (tenant_id, from_department_id) REFERENCES departments (tenant_id, id),
    CONSTRAINT conversation_transfers_to_fkey FOREIGN KEY (tenant_id, to_department_id) REFERENCES departments (tenant_id, id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX conversation_transfers_conversation_idx ON conversation_transfers (tenant_id, conversation_id, created_at);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX conversation_transfers_contact_idx ON conversation_transfers (tenant_id, contact_id, created_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX conversation_transfers_from_idx ON conversation_transfers (tenant_id, from_department_id) WHERE from_department_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX conversation_transfers_to_idx ON conversation_transfers (tenant_id, to_department_id) WHERE to_department_id IS NOT NULL;
ALTER TABLE conversation_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_transfers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON conversation_transfers USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Read-only access to a conversation that left a department (D10): the
-- person who transferred it, or the whole old department until it closes.
CREATE TABLE conversation_access_grants (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    conversation_id uuid NOT NULL,
    user_id         uuid,
    department_id   uuid,
    transfer_id     uuid NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    revoked_at      timestamptz,
    CONSTRAINT conversation_access_grants_one_subject CHECK ((user_id IS NULL) <> (department_id IS NULL)),
    CONSTRAINT conversation_access_grants_conversation_id_fkey FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES conversations (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT conversation_access_grants_user_id_fkey FOREIGN KEY (tenant_id, user_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE,
    CONSTRAINT conversation_access_grants_department_id_fkey FOREIGN KEY (tenant_id, department_id)
        REFERENCES departments (tenant_id, id),
    CONSTRAINT conversation_access_grants_transfer_id_fkey FOREIGN KEY (tenant_id, transfer_id)
        REFERENCES conversation_transfers (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX conversation_access_grants_conversation_idx ON conversation_access_grants (tenant_id, conversation_id) WHERE revoked_at IS NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX conversation_access_grants_user_idx ON conversation_access_grants (tenant_id, user_id) WHERE revoked_at IS NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX conversation_access_grants_department_idx ON conversation_access_grants (tenant_id, department_id) WHERE revoked_at IS NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX conversation_access_grants_transfer_idx ON conversation_access_grants (tenant_id, transfer_id);
ALTER TABLE conversation_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_access_grants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON conversation_access_grants USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Templates opened to departments (D17): inside a department only these
-- are listed.
CREATE TABLE template_departments (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    template_id   uuid NOT NULL REFERENCES message_templates (id) ON DELETE CASCADE,
    department_id uuid NOT NULL,
    created_by    uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (template_id, department_id),
    CONSTRAINT template_departments_department_id_fkey FOREIGN KEY (tenant_id, department_id)
        REFERENCES departments (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX template_departments_department_idx ON template_departments (tenant_id, department_id);
ALTER TABLE template_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_departments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON template_departments USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Campaign replies go to a department for a while after the send (D21).
ALTER TABLE campaigns ADD COLUMN reply_department_id uuid;
-- squawk-ignore prefer-bigint-over-int
ALTER TABLE campaigns ADD COLUMN reply_window_hours integer NOT NULL DEFAULT 72;
ALTER TABLE campaigns ADD CONSTRAINT campaigns_reply_window_hours_check CHECK (reply_window_hours BETWEEN 1 AND 720) NOT VALID;
ALTER TABLE campaigns ADD CONSTRAINT campaigns_reply_department_id_fkey FOREIGN KEY (tenant_id, reply_department_id)
    REFERENCES departments (tenant_id, id) ON DELETE SET NULL (reply_department_id) NOT VALID;

INSERT INTO permissions (key, module, description) VALUES
    ('departments.read', 'departments', 'View departments and their members'),
    ('departments.manage', 'departments', 'Create and change departments, members and routing'),
    ('conversations.transfer', 'conversations', 'Transfer conversations between departments'),
    ('conversations.route', 'conversations', 'Answer the routing of a conversation (external classifier)');

INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM roles r,
    (VALUES ('departments.read'), ('departments.manage'), ('conversations.transfer'), ('conversations.route')) AS p (key)
WHERE r.key IN ('owner', 'admin')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM roles r, (VALUES ('departments.read'), ('conversations.transfer')) AS p (key)
WHERE r.key IN ('manager', 'agent')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key IN ('departments.read', 'departments.manage', 'conversations.transfer', 'conversations.route');
DELETE FROM permissions WHERE key IN ('departments.read', 'departments.manage', 'conversations.transfer', 'conversations.route');
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS reply_window_hours;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS reply_department_id;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS template_departments;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS conversation_access_grants;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS conversation_transfers;
DROP TRIGGER IF EXISTS messages_department_fill ON messages;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS messages_department_fill();
-- squawk-ignore ban-drop-column
ALTER TABLE messages DROP COLUMN IF EXISTS department_id;
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN IF EXISTS routed_at;
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN IF EXISTS routing_started_at;
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN IF EXISTS routing_reason;
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN IF EXISTS routing_state;
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN IF EXISTS department_id;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS department_settings;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS department_members;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS departments;
