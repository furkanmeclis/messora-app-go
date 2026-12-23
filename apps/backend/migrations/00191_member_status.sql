-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Departments mode's member status (departments spec D11): available,
-- busy, on a break or offline, and how long each lasted.
CREATE TABLE member_status (
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id    uuid NOT NULL,
    status     text NOT NULL DEFAULT 'offline' CHECK (status IN ('available', 'busy', 'break', 'offline')),
    back_at    timestamptz,
    -- auto: set by the presence sweep, not by the person.
    auto       boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id),
    CONSTRAINT member_status_user_id_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
ALTER TABLE member_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_status FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON member_status USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE member_status_history (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id    uuid NOT NULL,
    status     text NOT NULL CHECK (status IN ('available', 'busy', 'break', 'offline')),
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at   timestamptz,
    CONSTRAINT member_status_history_user_id_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES tenant_memberships (tenant_id, user_id)
        ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX member_status_history_user_idx ON member_status_history (tenant_id, user_id, started_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX member_status_history_open_idx ON member_status_history (tenant_id, user_id) WHERE ended_at IS NULL;
ALTER TABLE member_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_status_history FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON member_status_history USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS member_status_history;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS member_status;
