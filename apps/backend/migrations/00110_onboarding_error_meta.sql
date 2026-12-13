-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- What Meta said when an Embedded Signup step failed (Graph code, subcode,
-- fbtrace_id and its own words), so the panel can explain the failure in
-- the reader's language on every later read, not only in the response of
-- the request that failed. Null for failures that did not come from Meta.
ALTER TABLE meta_onboardings ADD COLUMN error_meta jsonb;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE meta_onboardings DROP COLUMN IF EXISTS error_meta;
