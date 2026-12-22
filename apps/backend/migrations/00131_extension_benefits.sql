-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Modules as extensions, Stage 2 (docs/superpowers/specs/2026-12-13-
-- modules-as-extensions-design.md §5.5, §5.10): a discount code or a
-- referral reward may carry an extension benefit — the extension free
-- (a right of source promo or referral) or a discount on its line.

-- Codes of kind extension: extension_key gets extension_benefit; free has
-- no value, percent a value in basis points (2000 = 20 %), amount in US
-- cents. extension_months: how long (NULL: for good).
ALTER TABLE promo_codes
    ADD COLUMN extension_key     text CHECK (extension_key ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
    ADD COLUMN extension_benefit text CHECK (extension_benefit IN ('free', 'percent', 'amount')),
    ADD COLUMN extension_value   bigint CHECK (extension_value > 0),
    ADD COLUMN extension_months  bigint CHECK (extension_months BETWEEN 1 AND 120);
-- squawk-ignore ban-drop-constraint
ALTER TABLE promo_codes DROP CONSTRAINT promo_codes_kind_check;
ALTER TABLE promo_codes ADD CONSTRAINT promo_codes_kind_check
    CHECK (kind IN ('percent', 'fixed', 'ai_credits', 'message_balance', 'trial_days', 'feature', 'extension')) NOT VALID;
-- Every stored row has an old kind: validated at once (a few hundred rows).
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE promo_codes VALIDATE CONSTRAINT promo_codes_kind_check;
ALTER TABLE promo_codes ADD CONSTRAINT promo_codes_extension CHECK (
    (kind = 'extension') = (extension_key IS NOT NULL AND extension_benefit IS NOT NULL)
    AND (kind = 'extension' OR (extension_value IS NULL AND extension_months IS NULL))
    AND (extension_benefit = 'free') = (extension_value IS NULL)
    AND (extension_benefit IS DISTINCT FROM 'percent' OR extension_value <= 10000)) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE promo_codes VALIDATE CONSTRAINT promo_codes_extension;
-- squawk-ignore ban-drop-constraint
ALTER TABLE promo_codes DROP CONSTRAINT promo_codes_value;
ALTER TABLE promo_codes ADD CONSTRAINT promo_codes_value CHECK (
    (kind = 'percent' AND percent_bp IS NOT NULL AND duration IS NOT NULL)
    OR (kind = 'fixed' AND (amount_cents IS NOT NULL OR amount_kurus IS NOT NULL) AND duration IS NOT NULL)
    OR (kind = 'ai_credits' AND credits IS NOT NULL)
    OR (kind = 'message_balance' AND (amount_cents IS NOT NULL OR amount_kurus IS NOT NULL))
    OR (kind = 'trial_days' AND days IS NOT NULL)
    OR (kind = 'feature' AND feature IS NOT NULL AND days IS NOT NULL)
    OR kind = 'extension') NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE promo_codes VALIDATE CONSTRAINT promo_codes_value;

-- squawk-ignore ban-drop-constraint
ALTER TABLE promo_redemptions DROP CONSTRAINT promo_redemptions_kind_check;
ALTER TABLE promo_redemptions ADD CONSTRAINT promo_redemptions_kind_check
    CHECK (kind IN ('percent', 'fixed', 'ai_credits', 'message_balance', 'trial_days', 'feature', 'extension')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE promo_redemptions VALIDATE CONSTRAINT promo_redemptions_kind_check;

-- squawk-ignore ban-drop-constraint
ALTER TABLE referral_rewards DROP CONSTRAINT referral_rewards_kind_check;
ALTER TABLE referral_rewards ADD CONSTRAINT referral_rewards_kind_check
    CHECK (kind IN ('ai_credits', 'message_balance', 'trial_days', 'feature', 'period_extension', 'extension')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE referral_rewards VALIDATE CONSTRAINT referral_rewards_kind_check;

-- A discount on a company's extension line, given by a code or a referral
-- reward: every proforma line of the extension issued while it runs
-- (starts_at to ends_at, NULL: for good) is that much cheaper. The newest
-- running one counts.
CREATE TABLE tenant_extension_discounts (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    extension_key text NOT NULL CHECK (extension_key ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
    percent_bp    bigint CHECK (percent_bp BETWEEN 1 AND 10000),
    amount_cents  bigint CHECK (amount_cents > 0),
    source        text NOT NULL CHECK (source IN ('promo', 'referral', 'admin')),
    starts_at     timestamptz NOT NULL,
    ends_at       timestamptz,
    note          text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
    created_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT tenant_extension_discounts_value CHECK ((percent_bp IS NULL) <> (amount_cents IS NULL)),
    CONSTRAINT tenant_extension_discounts_window CHECK (ends_at IS NULL OR ends_at > starts_at)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tenant_extension_discounts_tenant_idx ON tenant_extension_discounts (tenant_id, extension_key, created_at DESC);

ALTER TABLE tenant_extension_discounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_extension_discounts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenant_extension_discounts USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
-- Written by billing (the platform role scoped to the company), like the
-- rights.
REVOKE INSERT, UPDATE, DELETE ON tenant_extension_discounts FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON tenant_extension_discounts TO messora_platform;
CREATE POLICY platform_read ON tenant_extension_discounts FOR SELECT TO messora_platform USING (true);

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Down migrations intentionally drop what Up created: extension discounts
-- and the benefits of extension codes are lost; the old kind checks are
-- not validated (extension codes and rewards made meanwhile stay).
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS tenant_extension_discounts;
-- squawk-ignore ban-drop-constraint
ALTER TABLE referral_rewards DROP CONSTRAINT referral_rewards_kind_check;
ALTER TABLE referral_rewards ADD CONSTRAINT referral_rewards_kind_check
    CHECK (kind IN ('ai_credits', 'message_balance', 'trial_days', 'feature', 'period_extension')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE promo_redemptions DROP CONSTRAINT promo_redemptions_kind_check;
ALTER TABLE promo_redemptions ADD CONSTRAINT promo_redemptions_kind_check
    CHECK (kind IN ('percent', 'fixed', 'ai_credits', 'message_balance', 'trial_days', 'feature')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE promo_codes DROP CONSTRAINT promo_codes_extension;
-- squawk-ignore ban-drop-constraint
ALTER TABLE promo_codes DROP CONSTRAINT promo_codes_kind_check;
ALTER TABLE promo_codes ADD CONSTRAINT promo_codes_kind_check
    CHECK (kind IN ('percent', 'fixed', 'ai_credits', 'message_balance', 'trial_days', 'feature')) NOT VALID;
-- squawk-ignore ban-drop-column
ALTER TABLE promo_codes DROP COLUMN IF EXISTS extension_key;
-- squawk-ignore ban-drop-column
ALTER TABLE promo_codes DROP COLUMN IF EXISTS extension_benefit;
-- squawk-ignore ban-drop-column
ALTER TABLE promo_codes DROP COLUMN IF EXISTS extension_value;
-- squawk-ignore ban-drop-column
ALTER TABLE promo_codes DROP COLUMN IF EXISTS extension_months;
