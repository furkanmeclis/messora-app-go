-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- When an account became a platform admin (the admin panel's "Platform
-- admins" page). NULL for every other account; revoking the role clears it.
-- Existing admins take the time of their bootstrap or `messora admin
-- create` entry in the platform audit log, else the account's creation.
ALTER TABLE users ADD COLUMN platform_admin_since timestamptz;

UPDATE users u SET platform_admin_since = coalesce(
    (SELECT max(l.occurred_at) FROM platform_audit_logs l
     WHERE l.entity_id = u.id AND l.action IN ('platform.bootstrap', 'platform.admin_create')),
    u.created_at)
WHERE u.is_platform_admin;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE users DROP COLUMN IF EXISTS platform_admin_since;
