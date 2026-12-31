-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- What Ora remembers of one member (docs/ASSISTANT.md "Memory"): preferences
-- they stated and approved. Nobody else reads it, not even their admins; it
-- goes with the member. No row in assistant_member_settings: all is off.
CREATE TABLE assistant_member_settings (
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id    uuid NOT NULL,
    memory     boolean NOT NULL DEFAULT false,
    greeting   boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id),
    CONSTRAINT assistant_member_settings_user_fkey FOREIGN KEY (tenant_id, user_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
ALTER TABLE assistant_member_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_member_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON assistant_member_settings USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE assistant_memories (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id    uuid NOT NULL,
    text       text NOT NULL CHECK (length(text) BETWEEN 1 AND 300),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT assistant_memories_user_fkey FOREIGN KEY (tenant_id, user_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_memories_user_idx ON assistant_memories (tenant_id, user_id, id);
ALTER TABLE assistant_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_memories FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON assistant_memories USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- What the member was greeted with on a day of theirs: the same open item is
-- named once a day. item_id is a question, a message or a file; the row goes
-- after a week.
CREATE TABLE assistant_greeted (
    tenant_id uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id   uuid NOT NULL,
    item_id   uuid NOT NULL,
    told_on   date NOT NULL,
    PRIMARY KEY (tenant_id, user_id, item_id, told_on),
    CONSTRAINT assistant_greeted_user_fkey FOREIGN KEY (tenant_id, user_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
ALTER TABLE assistant_greeted ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_greeted FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON assistant_greeted USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS assistant_greeted;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS assistant_memories;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS assistant_member_settings;
