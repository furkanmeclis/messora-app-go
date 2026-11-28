-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

-- Phase 18 P1 (docs/PHASE-18.md, docs/BILLING.md): card payments through
-- PayTR (iFrame checkout, stored cards, automatic renewal, callbacks and
-- refunds), the TCMB daily exchange rate and contact-tier pricing with a
-- per-period unique contact quota.

-- ── Contact tiers ──────────────────────────────────────────────────────────
-- [{"key", "max_contacts" (0 = no limit, the last tier only),
--   "monthly_price", "yearly_price" (decimal TL strings, VAT excluded;
--   yearly null = ten monthly prices)}], ascending by max_contacts. The
-- price is added to the plan's price; the tier's max_contacts is the
-- plan's contact limit for the company.
ALTER TABLE plans ADD COLUMN contact_tiers jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE plans ADD CONSTRAINT plans_contact_tiers_array CHECK (jsonb_typeof(contact_tiers) = 'array') NOT VALID;
-- The plan catalogue is small: validated at once.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE plans VALIDATE CONSTRAINT plans_contact_tiers_array;

-- The company's chosen tier (NULL = the plan's first tier), a lower tier
-- scheduled for the next renewal, automatic card renewal and the PayTR
-- customer token of its stored cards (sealed, never shown).
ALTER TABLE subscriptions
    ADD COLUMN contact_tier         text,
    ADD COLUMN pending_contact_tier text,
    ADD COLUMN auto_renew           boolean NOT NULL DEFAULT false,
    ADD COLUMN paytr_utoken_enc     bytea;
ALTER TABLE proformas ADD COLUMN contact_tier text;

-- ── Card payments ──────────────────────────────────────────────────────────
-- One row per payment attempt at PayTR: a checkout (the iFrame) or an
-- automatic renewal charge of a stored card. merchant_oid is the order
-- number PayTR knows it by (letters and digits only); a callback is
-- applied once per order.
CREATE TABLE card_payments (
    id                 uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id          uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    proforma_id        uuid NOT NULL,
    merchant_oid       text NOT NULL UNIQUE CHECK (merchant_oid ~ '^[A-Za-z0-9]{1,64}$'),
    kind               text NOT NULL CHECK (kind IN ('checkout', 'recurring')),
    status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
    amount_kurus       bigint NOT NULL CHECK (amount_kurus > 0),
    -- What PayTR collected (total_amount: with installment interest).
    collected_kurus    bigint CHECK (collected_kurus >= 0),
    refunded_kurus     bigint NOT NULL DEFAULT 0 CHECK (refunded_kurus >= 0),
    store_card         boolean NOT NULL DEFAULT false,
    card_id            uuid,
    -- Automatic renewal: the attempt number and when the next one is due.
    -- squawk-ignore prefer-bigint-over-int
    attempt            integer NOT NULL DEFAULT 1 CHECK (attempt BETWEEN 1 AND 20),
    next_attempt_at    timestamptz,
    failed_reason_code text NOT NULL DEFAULT '' CHECK (length(failed_reason_code) <= 40),
    failed_reason      text NOT NULL DEFAULT '' CHECK (length(failed_reason) <= 500),
    test_mode          boolean NOT NULL DEFAULT false,
    created_by         uuid REFERENCES users (id) ON DELETE SET NULL,
    paid_at            timestamptz,
    failed_at          timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT card_payments_tenant_id_key UNIQUE (tenant_id, id),
    CONSTRAINT card_payments_proforma_fkey FOREIGN KEY (tenant_id, proforma_id) REFERENCES proformas (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT card_payments_refund CHECK (refunded_kurus <= coalesce(collected_kurus, amount_kurus))
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX card_payments_tenant_idx ON card_payments (tenant_id, created_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX card_payments_proforma_idx ON card_payments (tenant_id, proforma_id, created_at DESC);

-- Cards stored at PayTR (Kart Saklama): only PayTR's card token (sealed)
-- and what identifies the card to its owner. Never a card number or CVV.
CREATE TABLE saved_cards (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    ctoken_enc    bytea NOT NULL,
    -- sha256 of the card token: the same card is stored once.
    ctoken_hash   text NOT NULL CHECK (ctoken_hash ~ '^[0-9a-f]{64}$'),
    last4         text NOT NULL CHECK (last4 ~ '^[0-9]{4}$'),
    brand         text NOT NULL DEFAULT '' CHECK (length(brand) <= 40),
    bank          text NOT NULL DEFAULT '' CHECK (length(bank) <= 100),
    card_type     text NOT NULL DEFAULT '' CHECK (length(card_type) <= 20),
    -- squawk-ignore prefer-bigint-over-int
    expiry_month  integer CHECK (expiry_month BETWEEN 1 AND 12),
    -- squawk-ignore prefer-bigint-over-int
    expiry_year   integer CHECK (expiry_year BETWEEN 2000 AND 2100),
    require_cvv   boolean NOT NULL DEFAULT false,
    is_default    boolean NOT NULL DEFAULT false,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    deleted_at    timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX saved_cards_one_token ON saved_cards (tenant_id, ctoken_hash) WHERE deleted_at IS NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX saved_cards_one_default ON saved_cards (tenant_id) WHERE is_default AND deleted_at IS NULL;

-- Refunds a platform admin made through PayTR's refund API.
CREATE TABLE card_refunds (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    card_payment_id uuid NOT NULL,
    amount_kurus    bigint NOT NULL CHECK (amount_kurus > 0),
    reason          text NOT NULL CHECK (length(reason) BETWEEN 3 AND 500),
    status          text NOT NULL CHECK (status IN ('succeeded', 'failed')),
    reference_no    text NOT NULL CHECK (reference_no ~ '^[A-Za-z0-9]{1,64}$'),
    error           text NOT NULL DEFAULT '' CHECK (length(error) <= 500),
    created_by      uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT card_refunds_payment_fkey FOREIGN KEY (tenant_id, card_payment_id) REFERENCES card_payments (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX card_refunds_payment_idx ON card_refunds (tenant_id, card_payment_id);

-- A card payment applied to a proforma.
-- squawk-ignore ban-drop-constraint
ALTER TABLE billing_payments DROP CONSTRAINT billing_payments_source_check;
ALTER TABLE billing_payments ADD CONSTRAINT billing_payments_source_check
    CHECK (source IN ('transfer', 'account_credit', 'card')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE billing_payments VALIDATE CONSTRAINT billing_payments_source_check;
ALTER TABLE billing_payments ADD COLUMN card_payment_id uuid;
-- A card payment for a proforma that no longer needs it is kept as
-- account credit.
-- squawk-ignore ban-drop-constraint
ALTER TABLE billing_account_entries DROP CONSTRAINT billing_account_entries_reason_check;
ALTER TABLE billing_account_entries ADD CONSTRAINT billing_account_entries_reason_check
    CHECK (reason IN ('overpayment', 'unallocated', 'applied', 'adjustment', 'card')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE billing_account_entries VALIDATE CONSTRAINT billing_account_entries_reason_check;

-- Every callback PayTR sent (platform): the raw form with its tokens
-- redacted (sealed apart in secrets_enc, for a re-process), whether the
-- hash and the sender's address were right and what processing did.
CREATE TABLE paytr_callbacks (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    merchant_oid    text NOT NULL DEFAULT '' CHECK (length(merchant_oid) <= 100),
    tenant_id       uuid REFERENCES tenants (id) ON DELETE SET NULL,
    card_payment_id uuid,
    status          text NOT NULL DEFAULT '' CHECK (length(status) <= 40),
    total_kurus     bigint,
    hash_ok         boolean NOT NULL,
    remote_ip       text NOT NULL DEFAULT '' CHECK (length(remote_ip) <= 64),
    ip_allowed      boolean NOT NULL,
    payload         jsonb NOT NULL,
    secrets_enc     bytea,
    outcome         text NOT NULL CHECK (outcome IN ('processed', 'duplicate', 'rejected', 'failed', 'unknown_order')),
    error           text NOT NULL DEFAULT '' CHECK (length(error) <= 1000),
    -- squawk-ignore prefer-bigint-over-int
    attempts        integer NOT NULL DEFAULT 0,
    processed_at    timestamptz,
    received_at     timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX paytr_callbacks_received_idx ON paytr_callbacks (received_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX paytr_callbacks_oid_idx ON paytr_callbacks (merchant_oid);

-- ── Exchange rates ─────────────────────────────────────────────────────────
-- TCMB's indicative rates of each bulletin (day = the bulletin's date) and
-- the platform admin's manual rates. The message balance uses the rate in
-- effect (billing pricing.fx_usd_try).
CREATE TABLE fx_rates (
    id               uuid PRIMARY KEY DEFAULT uuidv7(),
    day              date NOT NULL,
    currency         text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    source           text NOT NULL CHECK (source IN ('tcmb', 'manual')),
    forex_buying     numeric(14, 6),
    forex_selling    numeric(14, 6),
    banknote_buying  numeric(14, 6),
    banknote_selling numeric(14, 6),
    -- The rate applied (TCMB: the chosen field; manual: what was typed).
    rate             numeric(14, 6) NOT NULL CHECK (rate > 0),
    bulletin         text NOT NULL DEFAULT '' CHECK (length(bulletin) <= 40),
    applied          boolean NOT NULL DEFAULT false,
    created_by       uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at       timestamptz NOT NULL DEFAULT now()
);
-- One TCMB row per bulletin day and currency.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX fx_rates_tcmb_day ON fx_rates (day, currency) WHERE source = 'tcmb';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX fx_rates_created_idx ON fx_rates (currency, created_at DESC);

-- ── Contact quota ──────────────────────────────────────────────────────────
-- The contact limit counts the unique contacts of a billing period: the
-- contacts that existed when the period opened plus every one created
-- during it, whether or not it was deleted since (deleting gives no quota
-- back within the period). A period row is opened on first use (seeded
-- with the existing contacts); every new contact is added to the tenant's
-- latest period by the trigger below, whichever path created it.
-- Members are sha256 digests of the phone number, so a number deleted and
-- created again counts once; old periods are dropped on the next opening.
CREATE TABLE contact_quota_periods (
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    period_start timestamptz NOT NULL,
    period_end   timestamptz NOT NULL,
    opened_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, period_start),
    CONSTRAINT contact_quota_periods_span CHECK (period_end > period_start)
);
CREATE TABLE contact_quota_members (
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id(),
    period_start timestamptz NOT NULL,
    phone_hash   bytea NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, period_start, phone_hash),
    CONSTRAINT contact_quota_members_period_fkey FOREIGN KEY (tenant_id, period_start)
        REFERENCES contact_quota_periods (tenant_id, period_start) ON DELETE CASCADE
);

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION contact_quota_track() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO contact_quota_members (tenant_id, period_start, phone_hash)
    SELECT NEW.tenant_id, p.period_start, sha256(convert_to(NEW.phone_e164, 'UTF8'))
    FROM contact_quota_periods p
    WHERE p.tenant_id = NEW.tenant_id
    ORDER BY p.period_start DESC
    LIMIT 1
    ON CONFLICT DO NOTHING;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER contacts_quota_track
    AFTER INSERT ON contacts
    FOR EACH ROW EXECUTE FUNCTION contact_quota_track();

-- ── Row-level security ─────────────────────────────────────────────────────
ALTER TABLE card_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_payments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON card_payments USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE saved_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_cards FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON saved_cards USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE card_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_refunds FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON card_refunds USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE contact_quota_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_quota_periods FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contact_quota_periods USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE contact_quota_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_quota_members FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contact_quota_members USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- ── Privileges ─────────────────────────────────────────────────────────────
-- Card payments, cards and refunds are billing documents: written only by
-- the billing service's platform transactions; the company reads its own.
REVOKE INSERT, UPDATE, DELETE ON card_payments, saved_cards, card_refunds FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON card_payments, saved_cards, card_refunds TO messora_platform;
CREATE POLICY platform_access ON card_payments TO messora_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_access ON card_refunds TO messora_platform USING (true) WITH CHECK (true);
-- Callbacks and rates are the platform's (the application reads the rates).
REVOKE ALL ON paytr_callbacks FROM messora_app;
REVOKE INSERT, UPDATE, DELETE ON fx_rates FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON paytr_callbacks, fx_rates TO messora_platform;
-- The contact quota is kept by the application role (contact creation and
-- its trigger); nothing updates a member.
REVOKE UPDATE ON contact_quota_members FROM messora_app;
-- The platform panel shows a company's plan usage (in its context).
GRANT SELECT ON contact_quota_periods, contact_quota_members TO messora_platform;

-- +goose Down
-- Down migrations intentionally drop what Up created.
DROP TRIGGER IF EXISTS contacts_quota_track ON contacts;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS contact_quota_track();
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contact_quota_members;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contact_quota_periods;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS fx_rates;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS paytr_callbacks;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS card_refunds;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS saved_cards;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS card_payments;
DELETE FROM billing_account_entries WHERE reason = 'card';
-- squawk-ignore ban-drop-constraint
ALTER TABLE billing_account_entries DROP CONSTRAINT billing_account_entries_reason_check;
ALTER TABLE billing_account_entries ADD CONSTRAINT billing_account_entries_reason_check
    CHECK (reason IN ('overpayment', 'unallocated', 'applied', 'adjustment')) NOT VALID;
-- squawk-ignore ban-drop-column
ALTER TABLE billing_payments DROP COLUMN IF EXISTS card_payment_id;
DELETE FROM billing_payments WHERE source = 'card';
-- squawk-ignore ban-drop-constraint
ALTER TABLE billing_payments DROP CONSTRAINT billing_payments_source_check;
ALTER TABLE billing_payments ADD CONSTRAINT billing_payments_source_check
    CHECK (source IN ('transfer', 'account_credit')) NOT VALID;
-- squawk-ignore ban-drop-column
ALTER TABLE proformas DROP COLUMN IF EXISTS contact_tier;
-- squawk-ignore ban-drop-column
ALTER TABLE subscriptions DROP COLUMN IF EXISTS paytr_utoken_enc;
-- squawk-ignore ban-drop-column
ALTER TABLE subscriptions DROP COLUMN IF EXISTS auto_renew;
-- squawk-ignore ban-drop-column
ALTER TABLE subscriptions DROP COLUMN IF EXISTS pending_contact_tier;
-- squawk-ignore ban-drop-column
ALTER TABLE subscriptions DROP COLUMN IF EXISTS contact_tier;
-- squawk-ignore ban-drop-constraint
ALTER TABLE plans DROP CONSTRAINT IF EXISTS plans_contact_tiers_array;
-- squawk-ignore ban-drop-column
ALTER TABLE plans DROP COLUMN IF EXISTS contact_tiers;
