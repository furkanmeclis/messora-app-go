-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Billing and plan-limit notifications (docs/NOTIFICATIONS.md, TEC-1346).
--
-- plan_limit_notices is the "already sent" marker of the plan-limit
-- notifications: one row per tenant, limit, billing period and level
-- (approaching at 80 %, reached at 100 %). The notification is queued in
-- the transaction that inserts the row, so retries and concurrent
-- requests send it once per period; the catalogue's coalescing window is
-- only a second line of defence.
CREATE TABLE plan_limit_notices (
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    resource     text NOT NULL CHECK (length(resource) BETWEEN 1 AND 60),
    period_start timestamptz NOT NULL,
    level        text NOT NULL CHECK (level IN ('approaching', 'reached')),
    used         bigint NOT NULL,
    max          bigint NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, resource, period_start, level)
);
ALTER TABLE plan_limit_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_limit_notices FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON plan_limit_notices USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS plan_limit_notices;
