-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The owner ended the subscription (docs/BILLING.md "Cancelling"): when and
-- who. While it is set the subscription is not renewed, reminded or charged;
-- it runs to the end of the paid period and its grace days, then the status
-- is canceled. Taking it back or a new payment clears both.
ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS cancel_requested_at timestamptz,
    ADD COLUMN IF NOT EXISTS cancel_requested_by uuid;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE subscriptions DROP COLUMN IF EXISTS cancel_requested_by;
-- squawk-ignore ban-drop-column
ALTER TABLE subscriptions DROP COLUMN IF EXISTS cancel_requested_at;
