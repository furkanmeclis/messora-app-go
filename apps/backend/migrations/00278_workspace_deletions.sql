-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Workspaces whose trial or subscription ended and whose data is to be
-- deleted (docs/PURGE.md "Ended workspaces"). The billing job writes a row
-- with the first warning; a new plan removes it. Nothing is deleted from
-- here: a platform admin approves each workspace once delete_after passed.
CREATE TABLE workspace_deletions (
    tenant_id       uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    reason          text NOT NULL CHECK (reason IN ('trial', 'subscription')),
    -- The day the terms count from: the end of the trial, or the day the
    -- workspace turned read-only.
    ended_at        timestamptz NOT NULL,
    -- subscriptions.read_only_since of the end this row is about: another
    -- value there means that a new subscription came in between.
    read_only_since timestamptz NOT NULL,
    delete_after    timestamptz NOT NULL,
    warned_at       timestamptz NOT NULL DEFAULT now(),
    -- The second warning, shortly before delete_after.
    reminded_at     timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX workspace_deletions_due_idx ON workspace_deletions (delete_after);
ALTER TABLE workspace_deletions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_deletions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON workspace_deletions USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY platform_access ON workspace_deletions TO messora_platform USING (true) WITH CHECK (true);
REVOKE INSERT, UPDATE, DELETE ON workspace_deletions FROM messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON workspace_deletions TO messora_platform;

-- A purge run that is the approved deletion of such a workspace.
ALTER TABLE purge_runs ADD COLUMN ended boolean NOT NULL DEFAULT false;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE purge_runs DROP COLUMN IF EXISTS ended;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS workspace_deletions;
