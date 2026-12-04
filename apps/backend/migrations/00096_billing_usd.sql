-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';

-- Prices in US dollars and managed taxes (docs/BILLING.md "Currency",
-- "Taxes"). This migration only adds: 00097 converts the stored prices.
--
-- It runs while the previous release still serves, so it is written for
-- both. The old release reads the lira columns, which keep their values;
-- the new one reads the new dollar columns and never the lira ones. Every
-- document and payment names its currency, and a payment must have its
-- proforma's: the database refuses a lira payment for a dollar proforma
-- whatever code writes it.
--
-- The *_kurus columns of documents, payments and account entries are minor
-- units of the row's currency (kuruş or cents); rows without one are lira.

-- ── Prices ─────────────────────────────────────────────────────────────────
-- List prices in cents; NULL = not shown, not sold. The old price_monthly,
-- price_yearly and currency are the lira list prices of before the change:
-- kept as history, read by nothing.
ALTER TABLE plans
    ADD COLUMN price_monthly_cents bigint,
    ADD COLUMN price_yearly_cents  bigint;
ALTER TABLE plans ADD CONSTRAINT plans_price_cents CHECK (price_monthly_cents >= 0 AND price_yearly_cents >= 0) NOT VALID;
-- The plan catalogue is small: validated at once.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE plans VALIDATE CONSTRAINT plans_price_cents;

-- A company's own price (custom_price_kurus is the lira one it replaces)
-- and its dollar account credit. The lira credit stays in
-- account_credit_kurus and pays lira proformas only.
ALTER TABLE subscriptions
    ADD COLUMN custom_price_cents   bigint,
    ADD COLUMN account_credit_cents bigint NOT NULL DEFAULT 0;
ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_cents CHECK (custom_price_cents >= 0 AND account_credit_cents >= 0) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE subscriptions VALIDATE CONSTRAINT subscriptions_cents;

-- ── Taxes ──────────────────────────────────────────────────────────────────
-- What is added to (or contained in) the list prices, by the buyer's
-- country. country NULL is every country without a rate of its own;
-- is_default is the rate of a buyer whose country is not known yet (the
-- website, a company without invoice details) or that nothing else covers.
-- Two rates of one country, and two defaults, never overlap in time (the
-- billing service checks it under a lock). Documents copy what they used:
-- changing a rate changes nothing that was issued.
CREATE TABLE tax_rates (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    country    text CHECK (country ~ '^[A-Z]{2}$'),
    -- As printed on documents: KDV, VAT, MwSt.
    name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
    -- Basis points: 2000 = 20 %.
    rate_bp    bigint NOT NULL CHECK (rate_bp BETWEEN 0 AND 10000),
    -- Both days inclusive; NULL = open.
    valid_from date,
    valid_to   date,
    is_default boolean NOT NULL DEFAULT false,
    created_by uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT tax_rates_window CHECK (valid_from IS NULL OR valid_to IS NULL OR valid_to >= valid_from)
);
REVOKE INSERT, UPDATE, DELETE ON tax_rates FROM messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tax_rates TO messora_platform;

-- The buyer's tax number depends on the country (checked by the billing
-- service); some buyers have none.
-- squawk-ignore ban-drop-constraint
ALTER TABLE billing_profiles DROP CONSTRAINT billing_profiles_tax_number_check;
ALTER TABLE billing_profiles ADD CONSTRAINT billing_profiles_tax_number_check CHECK (tax_number ~ '^[0-9A-Z]{0,32}$') NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE billing_profiles VALIDATE CONSTRAINT billing_profiles_tax_number_check;

-- ── Documents and payments ─────────────────────────────────────────────────
-- squawk-ignore ban-drop-constraint
ALTER TABLE proformas DROP CONSTRAINT proformas_currency_check;
ALTER TABLE proformas ADD CONSTRAINT proformas_currency_check CHECK (currency IN ('TRY', 'USD')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE proformas VALIDATE CONSTRAINT proformas_currency_check;
-- The tax as applied (vat_rate_bp and vat_kurus are its rate and amount)
-- and whether the lines' prices contain it.
ALTER TABLE proformas
    ADD COLUMN tax_name           text NOT NULL DEFAULT 'KDV',
    ADD COLUMN tax_country        text NOT NULL DEFAULT 'TR',
    ADD COLUMN prices_include_tax boolean NOT NULL DEFAULT false;
-- The target of the payments' currency keys below. One row per proforma:
-- built in well under a second.
-- squawk-ignore disallowed-unique-constraint
ALTER TABLE proformas ADD CONSTRAINT proformas_currency_key UNIQUE (tenant_id, id, currency);

ALTER TABLE card_payments ADD COLUMN currency text NOT NULL DEFAULT 'TRY';
ALTER TABLE billing_payments ADD COLUMN currency text NOT NULL DEFAULT 'TRY';
ALTER TABLE invoices
    ADD COLUMN currency           text NOT NULL DEFAULT 'TRY',
    ADD COLUMN tax_name           text NOT NULL DEFAULT 'KDV',
    ADD COLUMN tax_country        text NOT NULL DEFAULT 'TR',
    ADD COLUMN tax_rate_bp        bigint,
    ADD COLUMN prices_include_tax boolean NOT NULL DEFAULT false,
    -- The lira equivalent of a dollar invoice and the rate and day it was
    -- computed with, when the accountant wants them recorded.
    ADD COLUMN try_rate           numeric(14, 6),
    ADD COLUMN try_rate_on        date,
    ADD COLUMN try_total_kurus    bigint;
-- squawk-ignore adding-foreign-key-constraint
ALTER TABLE card_payments ADD CONSTRAINT card_payments_currency_fkey
    FOREIGN KEY (tenant_id, proforma_id, currency) REFERENCES proformas (tenant_id, id, currency) ON DELETE CASCADE NOT VALID;
-- squawk-ignore adding-foreign-key-constraint
ALTER TABLE billing_payments ADD CONSTRAINT billing_payments_currency_fkey
    FOREIGN KEY (tenant_id, proforma_id, currency) REFERENCES proformas (tenant_id, id, currency) ON DELETE CASCADE NOT VALID;
-- squawk-ignore adding-foreign-key-constraint
ALTER TABLE invoices ADD CONSTRAINT invoices_currency_fkey
    FOREIGN KEY (tenant_id, proforma_id, currency) REFERENCES proformas (tenant_id, id, currency) ON DELETE CASCADE NOT VALID;
-- Billing tables hold a few rows per company and month.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE card_payments VALIDATE CONSTRAINT card_payments_currency_fkey;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE billing_payments VALIDATE CONSTRAINT billing_payments_currency_fkey;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE invoices VALIDATE CONSTRAINT invoices_currency_fkey;

-- squawk-ignore ban-drop-constraint
ALTER TABLE bank_transfers DROP CONSTRAINT bank_transfers_currency_check;
ALTER TABLE bank_transfers ADD CONSTRAINT bank_transfers_currency_check CHECK (currency IN ('TRY', 'USD')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE bank_transfers VALIDATE CONSTRAINT bank_transfers_currency_check;

-- Account credit entries: one ledger per currency (balance_after is that
-- currency's balance); "conversion" moves lira credit to dollars at a rate
-- a platform admin enters.
ALTER TABLE billing_account_entries ADD COLUMN currency text NOT NULL DEFAULT 'TRY';
ALTER TABLE billing_account_entries ADD CONSTRAINT billing_account_entries_currency_check CHECK (currency IN ('TRY', 'USD')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE billing_account_entries VALIDATE CONSTRAINT billing_account_entries_currency_check;
-- squawk-ignore ban-drop-constraint
ALTER TABLE billing_account_entries DROP CONSTRAINT billing_account_entries_reason_check;
ALTER TABLE billing_account_entries ADD CONSTRAINT billing_account_entries_reason_check
    CHECK (reason IN ('overpayment', 'unallocated', 'applied', 'adjustment', 'card', 'conversion')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE billing_account_entries VALIDATE CONSTRAINT billing_account_entries_reason_check;

-- ── Codes ──────────────────────────────────────────────────────────────────
-- Dollar values of codes; amount_kurus and min_amount_kurus stay as the
-- lira values they were converted from. A redemption's discounts are summed
-- per currency.
ALTER TABLE promo_codes
    ADD COLUMN amount_cents     bigint,
    ADD COLUMN min_amount_cents bigint;
ALTER TABLE promo_codes ADD CONSTRAINT promo_codes_cents CHECK (amount_cents > 0 AND min_amount_cents > 0) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE promo_codes VALIDATE CONSTRAINT promo_codes_cents;
-- squawk-ignore ban-drop-constraint
ALTER TABLE promo_codes DROP CONSTRAINT promo_codes_value;
ALTER TABLE promo_codes ADD CONSTRAINT promo_codes_value CHECK (
    (kind = 'percent' AND percent_bp IS NOT NULL AND duration IS NOT NULL)
    OR (kind = 'fixed' AND (amount_cents IS NOT NULL OR amount_kurus IS NOT NULL) AND duration IS NOT NULL)
    OR (kind = 'ai_credits' AND credits IS NOT NULL)
    OR (kind = 'message_balance' AND (amount_cents IS NOT NULL OR amount_kurus IS NOT NULL))
    OR (kind = 'trial_days' AND days IS NOT NULL)
    OR (kind = 'feature' AND feature IS NOT NULL AND days IS NOT NULL)) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE promo_codes VALIDATE CONSTRAINT promo_codes_value;
ALTER TABLE promo_redemptions ADD COLUMN discount_cents bigint NOT NULL DEFAULT 0;
ALTER TABLE promo_redemptions ADD CONSTRAINT promo_redemptions_cents CHECK (discount_cents >= 0) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE promo_redemptions VALIDATE CONSTRAINT promo_redemptions_cents;

-- ── Message balance ────────────────────────────────────────────────────────
-- The balance is dollars from here (micro-dollars, like Meta's prices).
-- balance_micros stays the lira ledger: 00097 converts what is on it, and a
-- lira top-up paid later (an open lira proforma, or one the old release
-- applies during the deploy) is converted when the new release next touches
-- the wallet. try_converted_micros is how much of balance_micros has been
-- converted, so nothing is converted twice.
ALTER TABLE message_wallets
    ADD COLUMN balance_usd_micros   bigint NOT NULL DEFAULT 0,
    ADD COLUMN try_converted_micros bigint NOT NULL DEFAULT 0;
-- A conversion entry is in dollars and keeps the lira amount it replaces
-- and the rate (fx_rate).
ALTER TABLE message_wallet_entries
    ADD COLUMN currency            text NOT NULL DEFAULT 'TRY',
    ADD COLUMN original_try_micros bigint;
-- The entries table can be large (one row per charged message): the checks
-- hold for every new row and the old rows cannot break them.
ALTER TABLE message_wallet_entries ADD CONSTRAINT message_wallet_entries_currency_check CHECK (currency IN ('TRY', 'USD')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE message_wallet_entries DROP CONSTRAINT message_wallet_entries_kind_check;
ALTER TABLE message_wallet_entries ADD CONSTRAINT message_wallet_entries_kind_check
    CHECK (kind IN ('top_up', 'charge', 'adjustment', 'conversion')) NOT VALID;

-- Converts the lira of the context tenant's wallet that is not converted
-- yet at rate (lira per dollar), rounding half away from zero to a
-- micro-dollar.
-- +goose StatementBegin
CREATE FUNCTION message_wallet_convert(rate numeric) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
    w  message_wallets%ROWTYPE;
    tl bigint;
    us bigint;
BEGIN
    SELECT * INTO w FROM message_wallets WHERE tenant_id = app_tenant_id() FOR UPDATE;
    IF NOT FOUND OR w.balance_micros = w.try_converted_micros THEN
        RETURN;
    END IF;
    tl := w.balance_micros - w.try_converted_micros;
    us := round(tl / rate)::bigint;
    UPDATE message_wallets SET balance_usd_micros = balance_usd_micros + us, try_converted_micros = balance_micros, updated_at = now()
    WHERE tenant_id = w.tenant_id;
    IF us <> 0 THEN
        INSERT INTO message_wallet_entries (tenant_id, kind, amount_micros, balance_after, currency, original_try_micros, fx_rate, note)
        VALUES (w.tenant_id, 'conversion', us, w.balance_usd_micros + us, 'USD', tl, rate, 'TL balance converted to USD');
    END IF;
END;
$$;
-- +goose StatementEnd

-- +goose Down
-- The lira columns were never touched: going back drops what is in dollars.
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS message_wallet_convert(numeric);
DELETE FROM message_wallet_entries WHERE currency = 'USD';
-- squawk-ignore ban-drop-constraint
ALTER TABLE message_wallet_entries DROP CONSTRAINT message_wallet_entries_kind_check;
ALTER TABLE message_wallet_entries ADD CONSTRAINT message_wallet_entries_kind_check
    CHECK (kind IN ('top_up', 'charge', 'adjustment')) NOT VALID;
-- squawk-ignore ban-drop-column
ALTER TABLE message_wallet_entries DROP COLUMN IF EXISTS original_try_micros;
-- squawk-ignore ban-drop-column
ALTER TABLE message_wallet_entries DROP COLUMN IF EXISTS currency;
-- squawk-ignore ban-drop-column
ALTER TABLE message_wallets DROP COLUMN IF EXISTS try_converted_micros;
-- squawk-ignore ban-drop-column
ALTER TABLE message_wallets DROP COLUMN IF EXISTS balance_usd_micros;
-- squawk-ignore ban-drop-column
ALTER TABLE promo_redemptions DROP COLUMN IF EXISTS discount_cents;
DELETE FROM promo_redemptions r USING promo_codes c
WHERE c.id = r.code_id AND c.kind IN ('fixed', 'message_balance') AND c.amount_kurus IS NULL;
DELETE FROM promo_codes WHERE kind IN ('fixed', 'message_balance') AND amount_kurus IS NULL;
-- squawk-ignore ban-drop-constraint
ALTER TABLE promo_codes DROP CONSTRAINT promo_codes_value;
ALTER TABLE promo_codes ADD CONSTRAINT promo_codes_value CHECK (
    (kind = 'percent' AND percent_bp IS NOT NULL AND duration IS NOT NULL)
    OR (kind = 'fixed' AND amount_kurus IS NOT NULL AND duration IS NOT NULL)
    OR (kind = 'ai_credits' AND credits IS NOT NULL)
    OR (kind = 'message_balance' AND amount_kurus IS NOT NULL)
    OR (kind = 'trial_days' AND days IS NOT NULL)
    OR (kind = 'feature' AND feature IS NOT NULL AND days IS NOT NULL)) NOT VALID;
-- squawk-ignore ban-drop-column
ALTER TABLE promo_codes DROP COLUMN IF EXISTS min_amount_cents;
-- squawk-ignore ban-drop-column
ALTER TABLE promo_codes DROP COLUMN IF EXISTS amount_cents;
DELETE FROM billing_account_entries WHERE currency = 'USD' OR reason = 'conversion';
-- squawk-ignore ban-drop-constraint
ALTER TABLE billing_account_entries DROP CONSTRAINT billing_account_entries_reason_check;
ALTER TABLE billing_account_entries ADD CONSTRAINT billing_account_entries_reason_check
    CHECK (reason IN ('overpayment', 'unallocated', 'applied', 'adjustment', 'card')) NOT VALID;
-- squawk-ignore ban-drop-column
ALTER TABLE billing_account_entries DROP COLUMN IF EXISTS currency;
DELETE FROM bank_transfers WHERE currency = 'USD';
-- squawk-ignore ban-drop-constraint
ALTER TABLE bank_transfers DROP CONSTRAINT bank_transfers_currency_check;
ALTER TABLE bank_transfers ADD CONSTRAINT bank_transfers_currency_check CHECK (currency = 'TRY') NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_currency_fkey;
-- squawk-ignore ban-drop-constraint
ALTER TABLE billing_payments DROP CONSTRAINT IF EXISTS billing_payments_currency_fkey;
-- squawk-ignore ban-drop-constraint
ALTER TABLE card_payments DROP CONSTRAINT IF EXISTS card_payments_currency_fkey;
DELETE FROM proformas WHERE currency = 'USD';
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS try_total_kurus;
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS try_rate_on;
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS try_rate;
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS prices_include_tax;
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS tax_rate_bp;
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS tax_country;
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS tax_name;
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS currency;
-- squawk-ignore ban-drop-column
ALTER TABLE billing_payments DROP COLUMN IF EXISTS currency;
-- squawk-ignore ban-drop-column
ALTER TABLE card_payments DROP COLUMN IF EXISTS currency;
-- squawk-ignore ban-drop-constraint
ALTER TABLE proformas DROP CONSTRAINT IF EXISTS proformas_currency_key;
-- squawk-ignore ban-drop-column
ALTER TABLE proformas DROP COLUMN IF EXISTS prices_include_tax;
-- squawk-ignore ban-drop-column
ALTER TABLE proformas DROP COLUMN IF EXISTS tax_country;
-- squawk-ignore ban-drop-column
ALTER TABLE proformas DROP COLUMN IF EXISTS tax_name;
-- squawk-ignore ban-drop-constraint
ALTER TABLE proformas DROP CONSTRAINT proformas_currency_check;
ALTER TABLE proformas ADD CONSTRAINT proformas_currency_check CHECK (currency = 'TRY') NOT VALID;
DELETE FROM billing_profiles WHERE tax_number !~ '^[0-9]{10,11}$';
-- squawk-ignore ban-drop-constraint
ALTER TABLE billing_profiles DROP CONSTRAINT billing_profiles_tax_number_check;
ALTER TABLE billing_profiles ADD CONSTRAINT billing_profiles_tax_number_check CHECK (tax_number ~ '^[0-9]{10,11}$') NOT VALID;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS tax_rates;
-- squawk-ignore ban-drop-column
ALTER TABLE subscriptions DROP COLUMN IF EXISTS account_credit_cents;
-- squawk-ignore ban-drop-column
ALTER TABLE subscriptions DROP COLUMN IF EXISTS custom_price_cents;
-- squawk-ignore ban-drop-column
ALTER TABLE plans DROP COLUMN IF EXISTS price_yearly_cents;
-- squawk-ignore ban-drop-column
ALTER TABLE plans DROP COLUMN IF EXISTS price_monthly_cents;
