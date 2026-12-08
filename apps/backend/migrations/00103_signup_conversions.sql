-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Conversion measurement of the public website (docs/GOOGLE.md
-- "Conversions"): what the visitor allowed there travels with the sign-up.
-- Adding columns without a default, or with a constant one, rewrites
-- nothing.
ALTER TABLE tenant_attribution
    -- The website's visitor allowed marketing cookies. Ad click ids are
    -- stored, and may be given to Google Ads, only with it. Rows from before
    -- this column have no proof of it and stay out of the export.
    ADD COLUMN marketing_consent boolean NOT NULL DEFAULT false,
    -- The visitor's Google Analytics ids, handed over only with consent to
    -- analytics cookies. They are cleared once the sign_up event went out,
    -- and after two days at the latest.
    ADD COLUMN ga_client_id text CHECK (length(ga_client_id) <= 60),
    ADD COLUMN ga_session_id text CHECK (length(ga_session_id) <= 20),
    -- Claimed for sending; stays as the record that the event was sent.
    ADD COLUMN ga_sent_at timestamptz;

-- The few rows waiting to be sent or cleared. The table has one row per
-- sign-up, so a plain index is built in no time.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tenant_attribution_ga_idx ON tenant_attribution (signup_at) WHERE ga_client_id IS NOT NULL;

-- +goose Down
ALTER TABLE tenant_attribution
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS ga_sent_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS ga_session_id,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS ga_client_id,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS marketing_consent;
