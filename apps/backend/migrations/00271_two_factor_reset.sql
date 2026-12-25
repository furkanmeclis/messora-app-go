-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Support resets the two-factor sign-in of a person who lost their device
-- (docs/SECURITY.md "Two-factor reset by support").
--   platform_mfa_reset: this platform admin may do it. Given by an admin who
--     has it, never to oneself; the first platform admin has it.
--   mfa_setup_required_at: the person sets two-factor sign-in up again at the
--     next sign-in, whatever the workspace's policy; cleared once they did.
--   email_changed_at: the last change of the address, which a reset waits for.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS platform_mfa_reset boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS mfa_setup_required_at timestamptz,
    ADD COLUMN IF NOT EXISTS email_changed_at timestamptz;

UPDATE users SET platform_mfa_reset = true
WHERE id = (SELECT id FROM users WHERE is_platform_admin AND status = 'active'
            ORDER BY platform_admin_since NULLS FIRST, created_at, id LIMIT 1);

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE users DROP COLUMN IF EXISTS email_changed_at;
-- squawk-ignore ban-drop-column
ALTER TABLE users DROP COLUMN IF EXISTS mfa_setup_required_at;
-- squawk-ignore ban-drop-column
ALTER TABLE users DROP COLUMN IF EXISTS platform_mfa_reset;
