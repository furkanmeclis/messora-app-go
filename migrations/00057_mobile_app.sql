-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The mobile app's backend (docs/MOBILE.md): devices, their sessions and
-- rotating refresh tokens, and mobile push through Expo.
--
-- A device is one installation of the app signed in to one workspace
-- (tenant-bound like the panel's sessions and web push subscriptions). Its
-- session is an ordinary user_sessions row with device_id set: the access
-- token (msa_, one hour) is the session's token_hash, replaced at every
-- refresh, so revoking the session from the web ends the app at once.

CREATE TABLE mobile_devices (
    id                    uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id             uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id               uuid NOT NULL,
    -- The app's own random identifier of this installation; refreshing a
    -- session needs it (binding).
    installation_id       text NOT NULL CHECK (length(installation_id) BETWEEN 16 AND 128),
    platform              text NOT NULL CHECK (platform IN ('ios', 'android')),
    -- The device model or name the app reports ("Pixel 9", "iPhone").
    name                  text NOT NULL DEFAULT '' CHECK (length(name) <= 100),
    os_version            text NOT NULL DEFAULT '' CHECK (length(os_version) <= 40),
    app_version           text NOT NULL DEFAULT '' CHECK (length(app_version) <= 40),
    locale                text NOT NULL DEFAULT '' CHECK (length(locale) <= 20),
    -- The Expo push token (ExponentPushToken[…]); NULL: no push.
    push_token            text CHECK (length(push_token) <= 200),
    push_token_updated_at timestamptz,
    -- Refusals in a row; the token is dropped after a few.
    -- squawk-ignore prefer-bigint-over-int
    push_failures         integer NOT NULL DEFAULT 0 CHECK (push_failures >= 0),
    created_at            timestamptz NOT NULL DEFAULT now(),
    last_seen_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, user_id, installation_id),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX mobile_devices_push_idx ON mobile_devices (user_id) WHERE push_token IS NOT NULL;
ALTER TABLE mobile_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE mobile_devices FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON mobile_devices USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The session of a device, and when its current access token ends.
ALTER TABLE user_sessions ADD COLUMN device_id uuid;
ALTER TABLE user_sessions ADD COLUMN access_expires_at timestamptz;
ALTER TABLE user_sessions ADD CONSTRAINT user_sessions_device_id_fkey
    FOREIGN KEY (device_id) REFERENCES mobile_devices (id) ON DELETE CASCADE NOT VALID;
-- The column was just added (all NULL): validated at once.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE user_sessions VALIDATE CONSTRAINT user_sessions_device_id_fkey;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX user_sessions_device_idx ON user_sessions (device_id) WHERE device_id IS NOT NULL;

-- Refresh tokens of a device's session: 30 days at most, rotated at every
-- use. A used token presented again ends the session (the whole family).
-- The plain value names its tenant (msf_<tenant>_<secret>), so the shared
-- app host finds the row under that tenant's row-level security.
CREATE TABLE mobile_refresh_tokens (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    session_id uuid NOT NULL REFERENCES user_sessions (id) ON DELETE CASCADE,
    token_hash bytea NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at    timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX mobile_refresh_tokens_session_idx ON mobile_refresh_tokens (session_id);
ALTER TABLE mobile_refresh_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE mobile_refresh_tokens FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON mobile_refresh_tokens USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Mobile push shows the notification's words only when the person allows
-- previews; otherwise a neutral line ("New notification") and IDs.
ALTER TABLE notification_preferences ADD COLUMN mobile_previews boolean NOT NULL DEFAULT false;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE notification_preferences DROP COLUMN IF EXISTS mobile_previews;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS mobile_refresh_tokens;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS user_sessions_device_idx;
-- squawk-ignore ban-drop-column
ALTER TABLE user_sessions DROP COLUMN IF EXISTS access_expires_at;
-- squawk-ignore ban-drop-column
ALTER TABLE user_sessions DROP COLUMN IF EXISTS device_id;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS mobile_devices;
