-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Modules as extensions, Stage 2 (docs/superpowers/specs/2026-12-13-
-- modules-as-extensions-design.md §5.3–5.5): the platform admin sets each
-- extension's price and trial length. Amounts are US cents, as the plans'
-- prices; Turkish companies pay them in TL at try_price_rates. free: no
-- price; one_time: price_once_cents, never renewed; subscription:
-- price_month_cents, and price_year_cents for the yearly cycle (NULL = ten
-- monthly prices). trial_days: once per company and extension (0 = none).
-- Constant defaults: no table rewrite (a few dozen rows anyway).
ALTER TABLE extension_settings
    ADD COLUMN price_model text NOT NULL DEFAULT 'free' CHECK (price_model IN ('free', 'one_time', 'subscription')),
    ADD COLUMN price_month_cents bigint,
    ADD COLUMN price_year_cents bigint,
    ADD COLUMN price_once_cents bigint;
-- trial_days is at most 60: int is plenty.
-- squawk-ignore prefer-bigint-over-int
ALTER TABLE extension_settings ADD COLUMN trial_days int NOT NULL DEFAULT 0 CHECK (trial_days BETWEEN 0 AND 60);

-- No negative amounts (the API refuses them first).
ALTER TABLE extension_settings ADD CONSTRAINT extension_settings_prices_check CHECK (
    coalesce(price_month_cents, 0) >= 0 AND coalesce(price_year_cents, 0) >= 0 AND coalesce(price_once_cents, 0) >= 0) NOT VALID;
-- The new columns are NULL in every row: validated at once (a few dozen
-- rows, under the lock the ALTER above already holds).
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE extension_settings VALIDATE CONSTRAINT extension_settings_prices_check;

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Down migrations intentionally drop what Up created: the admin's prices
-- are lost (rights and proformas keep their own amounts).
-- squawk-ignore ban-drop-constraint
ALTER TABLE extension_settings DROP CONSTRAINT IF EXISTS extension_settings_prices_check;
-- squawk-ignore ban-drop-column
ALTER TABLE extension_settings DROP COLUMN IF EXISTS trial_days;
-- squawk-ignore ban-drop-column
ALTER TABLE extension_settings DROP COLUMN IF EXISTS price_once_cents;
-- squawk-ignore ban-drop-column
ALTER TABLE extension_settings DROP COLUMN IF EXISTS price_year_cents;
-- squawk-ignore ban-drop-column
ALTER TABLE extension_settings DROP COLUMN IF EXISTS price_month_cents;
-- squawk-ignore ban-drop-column
ALTER TABLE extension_settings DROP COLUMN IF EXISTS price_model;
