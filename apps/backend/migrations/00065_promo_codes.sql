-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Discount and bonus codes (docs/BILLING.md "Discount and bonus codes").
--
-- A code is either a discount on a plan period (a percentage or a fixed
-- TL amount, VAT excluded, for one period, N periods or for good) or a
-- bonus that grants a right instead of money (AI credits, message
-- balance, trial days, a plan feature for N days). Codes and batches are
-- the platform's: a company never reads them directly, the billing
-- service checks a code for it in a platform transaction.

-- A batch generates many single codes with a prefix (a campaign); turning
-- a batch off turns off every code in it.
CREATE TABLE promo_batches (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    name        text NOT NULL CHECK (length(name) BETWEEN 2 AND 120),
    prefix      text NOT NULL CHECK (prefix ~ '^[A-Z0-9]{2,12}$'),
    code_count  bigint NOT NULL CHECK (code_count BETWEEN 1 AND 10000),
    active      boolean NOT NULL DEFAULT true,
    note        text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
    created_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Codes are stored upper-case: entering one is case-insensitive.
CREATE TABLE promo_codes (
    id                  uuid PRIMARY KEY DEFAULT uuidv7(),
    code                text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
    batch_id            uuid REFERENCES promo_batches (id) ON DELETE RESTRICT,
    kind                text NOT NULL CHECK (kind IN ('percent', 'fixed', 'ai_credits', 'message_balance', 'trial_days', 'feature')),
    -- percent: basis points (2000 = 20 %).
    percent_bp          bigint CHECK (percent_bp BETWEEN 1 AND 10000),
    -- fixed: TL off per period; message_balance: TL added (VAT excluded).
    amount_kurus        bigint CHECK (amount_kurus > 0),
    credits             bigint CHECK (credits > 0),
    -- trial_days and feature: how many days.
    days                bigint CHECK (days BETWEEN 1 AND 366),
    feature             text CHECK (length(feature) BETWEEN 1 AND 60),
    -- Discounts: once, repeating (duration_periods billing periods) or forever.
    duration            text CHECK (duration IN ('once', 'repeating', 'forever')),
    duration_periods    bigint CHECK (duration_periods BETWEEN 1 AND 120),
    -- Empty: every plan / both cycles.
    plan_keys           text[] NOT NULL DEFAULT '{}',
    cycles              text[] NOT NULL DEFAULT '{}' CHECK (cycles <@ ARRAY['monthly', 'yearly']::text[]),
    starts_at           timestamptz,
    ends_at             timestamptz,
    max_redemptions     bigint CHECK (max_redemptions > 0),
    per_company_limit   bigint NOT NULL DEFAULT 1 CHECK (per_company_limit BETWEEN 1 AND 1000),
    first_purchase_only boolean NOT NULL DEFAULT false,
    -- Discounts: the period's price (VAT excluded) must be at least this.
    min_amount_kurus    bigint CHECK (min_amount_kurus > 0),
    -- Live redemptions (released ones do not count). The check is the
    -- last line against over-redemption: redeeming locks the row first.
    redemption_count    bigint NOT NULL DEFAULT 0 CHECK (redemption_count >= 0),
    active              boolean NOT NULL DEFAULT true,
    note                text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
    created_by          uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT promo_codes_limit CHECK (max_redemptions IS NULL OR redemption_count <= max_redemptions),
    CONSTRAINT promo_codes_window CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at),
    CONSTRAINT promo_codes_value CHECK (
        (kind = 'percent' AND percent_bp IS NOT NULL AND duration IS NOT NULL)
        OR (kind = 'fixed' AND amount_kurus IS NOT NULL AND duration IS NOT NULL)
        OR (kind = 'ai_credits' AND credits IS NOT NULL)
        OR (kind = 'message_balance' AND amount_kurus IS NOT NULL)
        OR (kind = 'trial_days' AND days IS NOT NULL)
        OR (kind = 'feature' AND feature IS NOT NULL AND days IS NOT NULL)),
    CONSTRAINT promo_codes_duration CHECK ((duration IS NOT DISTINCT FROM 'repeating') = (duration_periods IS NOT NULL))
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX promo_codes_batch_idx ON promo_codes (batch_id) WHERE batch_id IS NOT NULL;

-- A company's use of a code. A discount is reserved with the proforma it
-- is entered on, active once that is paid, and completed when its
-- periods are used; a bonus is completed when it is granted. A released
-- redemption (its proforma voided, or released by a platform admin)
-- frees its place in the code's limits.
CREATE TABLE promo_redemptions (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    code_id        uuid NOT NULL REFERENCES promo_codes (id) ON DELETE RESTRICT,
    code           text NOT NULL,
    kind           text NOT NULL CHECK (kind IN ('percent', 'fixed', 'ai_credits', 'message_balance', 'trial_days', 'feature')),
    status         text NOT NULL CHECK (status IN ('reserved', 'active', 'completed', 'released')),
    -- Discounts: the periods it applies to (NULL: forever), the periods
    -- paid with it and the discount given on paid proformas.
    periods_total  bigint CHECK (periods_total > 0),
    periods_used   bigint NOT NULL DEFAULT 0 CHECK (periods_used >= 0),
    discount_kurus bigint NOT NULL DEFAULT 0 CHECK (discount_kurus >= 0),
    -- The proforma the code was entered on (discounts).
    proforma_id    uuid,
    -- What a bonus granted (rewards.Granted).
    reward         jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(reward) = 'object'),
    redeemed_by    uuid REFERENCES users (id) ON DELETE SET NULL,
    released_at    timestamptz,
    release_reason text NOT NULL DEFAULT '' CHECK (length(release_reason) <= 500),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT promo_redemptions_tenant_id_key UNIQUE (tenant_id, id)
);
-- Discounts do not stack: one live discount per company.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX promo_redemptions_one_discount ON promo_redemptions (tenant_id)
    WHERE kind IN ('percent', 'fixed') AND status IN ('reserved', 'active');
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX promo_redemptions_code_idx ON promo_redemptions (code_id, tenant_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX promo_redemptions_tenant_idx ON promo_redemptions (tenant_id, created_at DESC);

-- The discount on a proforma (a line of its own, before VAT) and on the
-- invoice record of a paid one.
ALTER TABLE proformas ADD COLUMN discount_kurus bigint NOT NULL DEFAULT 0;
ALTER TABLE proformas ADD COLUMN promo_redemption_id uuid;
ALTER TABLE invoices ADD COLUMN discount_kurus bigint NOT NULL DEFAULT 0;

-- ── Row-level security ─────────────────────────────────────────────────────
ALTER TABLE promo_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE promo_redemptions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON promo_redemptions USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- ── Privileges ─────────────────────────────────────────────────────────────
-- Codes and batches are the platform's; redemptions are billing records,
-- written only by the billing service's platform transactions (a company
-- reads its own). The platform panel lists redemptions of every company.
REVOKE ALL ON promo_batches, promo_codes FROM messora_app;
REVOKE INSERT, UPDATE, DELETE ON promo_redemptions FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON promo_batches, promo_codes, promo_redemptions TO messora_platform;
CREATE POLICY platform_access ON promo_redemptions TO messora_platform USING (true) WITH CHECK (true);

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS discount_kurus;
-- squawk-ignore ban-drop-column
ALTER TABLE proformas DROP COLUMN IF EXISTS promo_redemption_id;
-- squawk-ignore ban-drop-column
ALTER TABLE proformas DROP COLUMN IF EXISTS discount_kurus;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS promo_redemptions;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS promo_codes;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS promo_batches;
