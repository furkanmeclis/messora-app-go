-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Where a preference came from (docs/ASSISTANT.md "Memory"): the member said
-- it in a chat with Ora, or added it in Ora's settings. NULL: kept before
-- this column, nobody knows.
ALTER TABLE assistant_memories ADD COLUMN source text CHECK (source IN ('chat', 'member'));

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE assistant_memories DROP COLUMN IF EXISTS source;
