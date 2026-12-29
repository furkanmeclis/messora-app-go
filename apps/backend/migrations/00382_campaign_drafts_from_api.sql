-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Drafts another system leaves for a person to check and start
-- (docs/CAMPAIGN_ANALYTICS.md "Drafts from another system"). Both columns are
-- nullable without a default: no row is rewritten.
--   created_by_api_key  the API key that created the campaign; created_by
--                       (a user) is empty then. Without a foreign key, like
--                       campaign_events.actor_id: keys are revoked, not
--                       deleted
--   suggested_start_at  when its creator suggests to start it. Nothing
--                       starts or is scheduled by it
ALTER TABLE campaigns ADD COLUMN created_by_api_key uuid;
ALTER TABLE campaigns ADD COLUMN suggested_start_at timestamptz;

-- +goose Down
SET LOCAL lock_timeout = '5s';
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS suggested_start_at;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS created_by_api_key;
