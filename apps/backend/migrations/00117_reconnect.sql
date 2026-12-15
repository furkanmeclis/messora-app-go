-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Connecting a disconnected WhatsApp account again (docs/WHATSAPP.md,
-- "Connecting it again").

-- Why a finished campaign ended, when its status alone does not say it:
-- ended_while_disconnected is a cancelled campaign whose offer ran out
-- while its account was disconnected. NULL for every other one.
ALTER TABLE campaigns ADD COLUMN end_reason text;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS end_reason;
