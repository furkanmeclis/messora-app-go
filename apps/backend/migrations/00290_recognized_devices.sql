-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Devices an account signed in from with more than its password
-- (docs/SIGN_IN.md): there the password alone is enough, elsewhere a code
-- is e-mailed when two-factor sign-in is off.
--
-- They belong to the global account, like its passkeys: no row-level
-- security, and the platform role forgets them (password change, reset by
-- support, a disabled account).
--   token_hash: the browser's random cookie, or the app's installation ID.
--   session_id: the last session opened there (of any workspace, so no
--     foreign key): ending that session in the list forgets the device.
CREATE TABLE recognized_devices (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind         text NOT NULL CHECK (kind IN ('web', 'mobile')),
    token_hash   bytea NOT NULL,
    label        text NOT NULL DEFAULT '' CHECK (char_length(label) <= 200),
    session_id   uuid,
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL,
    UNIQUE (user_id, kind, token_hash)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX recognized_devices_expires_idx ON recognized_devices (expires_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON recognized_devices TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS recognized_devices;
