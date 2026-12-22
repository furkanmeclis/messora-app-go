-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Modules as extensions, Stage 2 (docs/superpowers/specs/2026-12-13-
-- modules-as-extensions-design.md §5.4–5.6, §5.10): buying extensions.
-- A proforma of kind extension is a prorated subscription bought during a
-- paid period or a one-time extension; renewals stay kind subscription with
-- a line per bought extension (the lines name it, proformas.lines).
-- squawk-ignore ban-drop-constraint
ALTER TABLE proformas DROP CONSTRAINT proformas_kind_check;
ALTER TABLE proformas ADD CONSTRAINT proformas_kind_check
    CHECK (kind IN ('subscription', 'upgrade', 'ai_credits', 'message_balance', 'extension')) NOT VALID;
-- Every stored row has one of the old kinds: validated at once.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE proformas VALIDATE CONSTRAINT proformas_kind_check;

-- Extensions bought without a paid period (Messora's trial, read-only,
-- never paid): each becomes a line of the next plan proforma and starts
-- with the period it pays. A constant default: no table rewrite.
ALTER TABLE subscriptions ADD COLUMN pending_extensions text[] NOT NULL DEFAULT '{}';

-- The admin's price is the source of truth (Task 2.1); the manifest's
-- pricing only seeds a settings row. Rows created before the price columns
-- existed got 'free' whatever the manifest said: rows no admin has edited
-- take the newest version's model and trial length (a few dozen rows).
UPDATE extension_settings s
SET price_model = m.model, trial_days = m.trial_days
FROM (
    SELECT DISTINCT ON (v.key) v.key,
           CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(nullif(v.manifest -> 'pricing', 'null'::jsonb), '[]'::jsonb)) p
                             WHERE p ->> 'model' = 'subscription') THEN 'subscription'
                WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(nullif(v.manifest -> 'pricing', 'null'::jsonb), '[]'::jsonb)) p
                             WHERE p ->> 'model' = 'one_time') THEN 'one_time'
                ELSE 'free' END AS model,
           least(60, coalesce((SELECT max((p ->> 'trial_days')::int)
                               FROM jsonb_array_elements(coalesce(nullif(v.manifest -> 'pricing', 'null'::jsonb), '[]'::jsonb)) p), 0)) AS trial_days
    FROM extension_versions v
    ORDER BY v.key, v.published_at DESC, v.version DESC
) m
WHERE s.key = m.key AND s.updated_by IS NULL AND s.price_model = 'free'
  AND s.price_month_cents IS NULL AND s.price_year_cents IS NULL AND s.price_once_cents IS NULL;
UPDATE extension_settings SET trial_days = 0 WHERE price_model = 'free' AND trial_days <> 0;

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Down migrations intentionally drop what Up created: pending purchases are
-- lost; extension proformas stay (the old check is not validated).
-- squawk-ignore ban-drop-column
ALTER TABLE subscriptions DROP COLUMN IF EXISTS pending_extensions;
-- squawk-ignore ban-drop-constraint
ALTER TABLE proformas DROP CONSTRAINT proformas_kind_check;
ALTER TABLE proformas ADD CONSTRAINT proformas_kind_check
    CHECK (kind IN ('subscription', 'upgrade', 'ai_credits', 'message_balance')) NOT VALID;
