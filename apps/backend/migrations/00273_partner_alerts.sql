-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Warnings for the provider's own team (docs/PARTNERS.md "Warnings"): when
-- this many sends of the last 24 hours failed, its people are told, at most
-- once in 24 hours (failed_alerted_at). NULL: off.
ALTER TABLE partner_settings ADD COLUMN failed_alert_threshold bigint;
ALTER TABLE partner_settings ADD COLUMN failed_alerted_at timestamptz;
ALTER TABLE partner_settings ADD CONSTRAINT partner_settings_failed_alert_threshold_check
    CHECK (failed_alert_threshold IS NULL OR failed_alert_threshold BETWEEN 1 AND 1000000) NOT VALID;
-- The column is new (every row NULL), so validating scans nothing to fail.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE partner_settings VALIDATE CONSTRAINT partner_settings_failed_alert_threshold_check;

-- The failed sends of the last 24 hours, counted after each failure.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_messages_failed_idx ON partner_messages (tenant_id, created_at) WHERE 'failed' = ANY (events);

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS partner_messages_failed_idx;
-- squawk-ignore ban-drop-column
ALTER TABLE partner_settings DROP COLUMN IF EXISTS failed_alerted_at;
-- squawk-ignore ban-drop-column
ALTER TABLE partner_settings DROP COLUMN IF EXISTS failed_alert_threshold;
