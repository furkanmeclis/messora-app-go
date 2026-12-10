-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';

-- Two currencies (docs/BILLING.md "Currency", "Taxes"). The dollar list of
-- 00101/00102 stays the master list. Buyers in Türkiye are priced, charged
-- and invoiced in TL: software made in Türkiye may not be priced, contracted
-- or invoiced in a foreign currency to Turkish residents (Decree No. 32).
-- Their TL prices are the dollar list at the platform's TL price rate, a
-- rate a platform admin sets for a period (every 15 days or monthly), never
-- a live rate per payment. Buyers abroad stay in dollars, with Turkish VAT
-- exempt as a service export (KDV Kanunu 11/1-a, exemption code 302).
-- Only additions: the release before this one reads nothing of it.

-- ── The TL price rate ──────────────────────────────────────────────────────
-- Lira per dollar for the TL price list. The rate in effect is the newest
-- row whose valid_from has come; a later valid_from schedules the next one.
-- Rows are history: a rate that took effect is never changed or deleted (a
-- scheduled one may be deleted before it starts). tcmb_buying and tcmb_day
-- are TCMB's forex buying rate (döviz alış) the rate was prefilled from,
-- margin_bp the safety margin added to it (basis points, 300 = 3 %).
CREATE TABLE try_price_rates (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    rate           numeric(14, 6) NOT NULL CHECK (rate > 0),
    source         text NOT NULL CHECK (source IN ('manual', 'tcmb')),
    tcmb_buying    numeric(14, 6) CHECK (tcmb_buying > 0),
    tcmb_day       date,
    margin_bp      bigint NOT NULL DEFAULT 0 CHECK (margin_bp BETWEEN 0 AND 5000),
    valid_from     timestamptz NOT NULL DEFAULT now(),
    -- When the next rate is planned (shown to the admin; nothing happens by
    -- itself on that day).
    next_update_on date,
    note           text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
    created_by     uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT try_price_rates_tcmb CHECK (source = 'manual' OR (tcmb_buying IS NOT NULL AND tcmb_day IS NOT NULL))
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX try_price_rates_valid_idx ON try_price_rates (valid_from DESC, created_at DESC);
REVOKE INSERT, UPDATE, DELETE ON try_price_rates FROM messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON try_price_rates TO messora_platform;

-- The first rate: TCMB's latest stored forex buying rate, without a margin,
-- next update in 15 days. A platform admin reviews it after the deploy
-- (docs/BILLING.md "The changeover"); without a stored bulletin there is no
-- rate and nothing is sold in TL until one is set.
INSERT INTO try_price_rates (rate, source, tcmb_buying, tcmb_day, margin_bp, next_update_on, note)
SELECT forex_buying, 'tcmb', forex_buying, day, 0, (now() AT TIME ZONE 'Europe/Istanbul')::date + 15, 'First rate (migration 00106)'
FROM fx_rates
WHERE currency = 'USD' AND source = 'tcmb' AND forex_buying > 0
ORDER BY day DESC
LIMIT 1;

-- ── Tax exemptions ─────────────────────────────────────────────────────────
-- A rate may carry an exemption: its code (the e-invoice's three digits,
-- 302 = service export) and the note printed on documents. Both are copied
-- to proformas and invoices with the rate.
ALTER TABLE tax_rates
    ADD COLUMN exemption_code text,
    ADD COLUMN exemption_note text NOT NULL DEFAULT '';
ALTER TABLE tax_rates ADD CONSTRAINT tax_rates_exemption CHECK ((exemption_code IS NULL OR (exemption_code ~ '^[0-9]{3}$' AND rate_bp = 0)) AND length(exemption_note) <= 200) NOT VALID;
-- A handful of rows: validated at once.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE tax_rates VALIDATE CONSTRAINT tax_rates_exemption;

ALTER TABLE proformas
    ADD COLUMN tax_exemption_code text,
    ADD COLUMN tax_exemption_note text NOT NULL DEFAULT '';
ALTER TABLE invoices
    ADD COLUMN tax_exemption_code text,
    ADD COLUMN tax_exemption_note text NOT NULL DEFAULT '';

-- Buyers abroad: Turkish VAT at 0 %, exempt as a service export. Added
-- when no rate of "other countries" exists yet; Türkiye keeps its 20 %
-- (00102), which stays the default of a buyer whose country is unknown.
INSERT INTO tax_rates (country, name, rate_bp, is_default, exemption_code, exemption_note)
SELECT NULL, 'KDV', 0, false, '302', 'KDV Kanunu 11/1-a: hizmet ihracatı (istisna kodu 302)'
WHERE NOT EXISTS (SELECT 1 FROM tax_rates WHERE country IS NULL);

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS tax_exemption_note;
-- squawk-ignore ban-drop-column
ALTER TABLE invoices DROP COLUMN IF EXISTS tax_exemption_code;
-- squawk-ignore ban-drop-column
ALTER TABLE proformas DROP COLUMN IF EXISTS tax_exemption_note;
-- squawk-ignore ban-drop-column
ALTER TABLE proformas DROP COLUMN IF EXISTS tax_exemption_code;
DELETE FROM tax_rates WHERE country IS NULL AND exemption_code = '302';
-- squawk-ignore ban-drop-constraint
ALTER TABLE tax_rates DROP CONSTRAINT IF EXISTS tax_rates_exemption;
-- squawk-ignore ban-drop-column
ALTER TABLE tax_rates DROP COLUMN IF EXISTS exemption_note;
-- squawk-ignore ban-drop-column
ALTER TABLE tax_rates DROP COLUMN IF EXISTS exemption_code;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS try_price_rates;
