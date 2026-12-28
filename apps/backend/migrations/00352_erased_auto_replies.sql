-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- What auto_reply_checks says about a person goes when they are erased; the
-- campaign keeps that this recipient's automatic reply was left out, for its
-- totals (docs/AUTO_REPLIES.md "Erased people").
ALTER TABLE campaign_recipients ADD COLUMN erased_auto_reply boolean NOT NULL DEFAULT false;

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- squawk-ignore ban-drop-column
ALTER TABLE campaign_recipients DROP COLUMN IF EXISTS erased_auto_reply;
