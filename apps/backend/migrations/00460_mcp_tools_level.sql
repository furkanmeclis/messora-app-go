-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The tools a connected app was allowed (docs/MCP.md "New tools and earlier
-- connections"): a pack that gains tools does not give them to a connection
-- until the member approves it again. 1 is every tool before this column. A
-- constant default is stored once, so no row is rewritten.
ALTER TABLE oauth_grants ADD COLUMN tools_level bigint NOT NULL DEFAULT 1;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE oauth_grants DROP COLUMN tools_level;
