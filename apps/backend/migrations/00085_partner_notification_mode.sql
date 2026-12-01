-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 20 P2 (docs/PARTNERS.md "Notification mode", "Daily limit",
-- "Low credit").
--
-- A number in notification mode only sends notifications: its
-- conversations are left out of the inbox, the AI and automations never
-- answer on it, and no auto-reply is sent. Replies and statuses are still
-- stored (attribution, webhooks).
ALTER TABLE phone_numbers ADD COLUMN notification_only boolean NOT NULL DEFAULT false;

-- A sub-customer's optional daily limit of sends (a calendar day in the
-- workspace's time zone) and its own low-credit threshold;
-- credit_low_notified remembers that credit.low fired for the current
-- crossing (cleared when the balance is back at or above the threshold).
ALTER TABLE partner_customers ADD COLUMN daily_limit bigint;
ALTER TABLE partner_customers ADD COLUMN credit_low_threshold bigint;
ALTER TABLE partner_customers ADD COLUMN credit_low_notified boolean NOT NULL DEFAULT false;
ALTER TABLE partner_customers ADD CONSTRAINT partner_customers_daily_limit_check
    CHECK (daily_limit IS NULL OR daily_limit BETWEEN 1 AND 10000000) NOT VALID;
ALTER TABLE partner_customers ADD CONSTRAINT partner_customers_credit_low_threshold_check
    CHECK (credit_low_threshold IS NULL OR credit_low_threshold BETWEEN 1 AND 1000000000) NOT VALID;
-- The columns are new (every row NULL), so validating scans nothing to fail.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE partner_customers VALIDATE CONSTRAINT partner_customers_daily_limit_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE partner_customers VALIDATE CONSTRAINT partner_customers_credit_low_threshold_check;

-- The provider's defaults (one row per provider workspace).
CREATE TABLE partner_settings (
    tenant_id            uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    -- credit.low fires when a customer's available credits fall below it
    -- (a customer's own threshold wins); NULL: off.
    credit_low_threshold bigint CHECK (credit_low_threshold IS NULL OR credit_low_threshold BETWEEN 1 AND 1000000000),
    updated_at           timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE partner_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_settings USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_settings;
-- squawk-ignore ban-drop-column
ALTER TABLE partner_customers DROP COLUMN IF EXISTS credit_low_notified;
-- squawk-ignore ban-drop-column
ALTER TABLE partner_customers DROP COLUMN IF EXISTS credit_low_threshold;
-- squawk-ignore ban-drop-column
ALTER TABLE partner_customers DROP COLUMN IF EXISTS daily_limit;
-- squawk-ignore ban-drop-column
ALTER TABLE phone_numbers DROP COLUMN IF EXISTS notification_only;
