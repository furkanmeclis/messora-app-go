-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- How many messages a company received, sent and failed to deliver per day
-- (Europe/Istanbul), for the platform admin panel: the platform role cannot
-- read messages, and counting every company's on each page view would be slow.
-- Numbers only: no contact, no text. The worker fills it (platform.Activity,
-- docs/DATABASE_DESIGN.md §6); the table is new and empty.
CREATE TABLE tenant_activity_daily (
    tenant_id  uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    day        date NOT NULL,
    inbound    bigint NOT NULL DEFAULT 0 CHECK (inbound >= 0),
    outbound   bigint NOT NULL DEFAULT 0 CHECK (outbound >= 0),
    -- Of the outbound ones.
    failed     bigint NOT NULL DEFAULT 0 CHECK (failed >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, day)
);
CREATE INDEX tenant_activity_daily_day_idx ON tenant_activity_daily (day);

ALTER TABLE tenant_activity_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_activity_daily FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenant_activity_daily USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY platform_read ON tenant_activity_daily FOR SELECT TO messora_platform USING (true);

REVOKE INSERT, UPDATE, DELETE ON tenant_activity_daily FROM messora_app;
GRANT SELECT ON tenant_activity_daily TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS tenant_activity_daily;
