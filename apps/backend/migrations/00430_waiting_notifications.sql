-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- When the team was told that a conversation the AI handed over waits for
-- somebody, and when it was reminded (docs/INBOX.md "Waiting customers").
ALTER TABLE conversation_handoffs ADD COLUMN announced_at timestamptz, ADD COLUMN reminded_at timestamptz;

-- What a person was told about customers who wait: one row per kind of wait
-- (docs/NOTIFICATIONS.md "Customers who wait"). notification_id is the
-- notification that shows the number, announced_at when it last rang;
-- due_at: somebody new waits since then; held: it could not ring in the quiet hours.
CREATE TABLE notification_waits (
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id         uuid NOT NULL,
    kind            text NOT NULL CHECK (kind ~ '^[a-z_]+\.[a-z_]+$'),
    notification_id uuid,
    announced_at    timestamptz,
    due_at          timestamptz,
    held            boolean NOT NULL DEFAULT false,
    PRIMARY KEY (tenant_id, user_id, kind),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
ALTER TABLE notification_waits ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_waits FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON notification_waits USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS notification_waits;
ALTER TABLE conversation_handoffs
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS announced_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS reminded_at;
