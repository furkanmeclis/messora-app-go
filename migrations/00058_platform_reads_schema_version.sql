-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The platform admin's system health page checks the schema version
-- (database.Status) on a platform connection (messora_platform), which
-- could not read goose_db_version: the "Database schema" row showed
-- "permission denied". Reading it is all it needs.
GRANT SELECT ON goose_db_version TO messora_platform;

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

REVOKE SELECT ON goose_db_version FROM messora_platform;
