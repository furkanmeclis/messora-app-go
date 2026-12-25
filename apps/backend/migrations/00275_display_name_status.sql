-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Meta's review of a number's display name (name_status) and of a name asked
-- for later (new_name_status); '' until Meta has reported it.
ALTER TABLE phone_numbers ADD COLUMN name_status text NOT NULL DEFAULT '';
ALTER TABLE phone_numbers ADD COLUMN new_name_status text NOT NULL DEFAULT '';
-- An approved name only takes effect once the number is registered again,
-- within 14 days: when it was approved, and when to try next (NULL: nothing
-- to do).
ALTER TABLE phone_numbers ADD COLUMN name_approved_at timestamptz;
ALTER TABLE phone_numbers ADD COLUMN name_registration_at timestamptz;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-column
ALTER TABLE phone_numbers DROP COLUMN IF EXISTS name_registration_at;
-- squawk-ignore ban-drop-column
ALTER TABLE phone_numbers DROP COLUMN IF EXISTS name_approved_at;
-- squawk-ignore ban-drop-column
ALTER TABLE phone_numbers DROP COLUMN IF EXISTS new_name_status;
-- squawk-ignore ban-drop-column
ALTER TABLE phone_numbers DROP COLUMN IF EXISTS name_status;
