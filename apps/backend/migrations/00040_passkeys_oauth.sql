-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 18 P7 — passkeys (WebAuthn) and GitHub/Google sign-in groundwork
-- (docs/PHASE-18.md §5).
--
-- Both belong to the global account, like the password and the second
-- factor (users, user_recovery_codes): one person signs in to every
-- workspace and the admin panel with the same passkeys and linked
-- accounts. No row-level security; the platform role reads and writes
-- them for platform admins (the admin panel runs as messora_platform).

-- A registered passkey. credential holds the library's credential record
-- (public key, sign counter, flags, transports, AAGUID) as JSON; the
-- credential ID is unique across all accounts.
CREATE TABLE webauthn_credentials (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    credential_id bytea NOT NULL UNIQUE,
    name          text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 64),
    credential    jsonb NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    last_used_at  timestamptz,
    last_used_ip  inet
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX webauthn_credentials_user_idx ON webauthn_credentials (user_id);

-- An external account (GitHub, Google) linked to a Messora account: the
-- provider's stable subject, never the e-mail address, identifies it.
CREATE TABLE user_identities (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    provider     text NOT NULL CHECK (provider IN ('github', 'google')),
    subject      text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 255),
    email        citext NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    UNIQUE (provider, subject),
    UNIQUE (user_id, provider)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON webauthn_credentials, user_identities TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS user_identities;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS webauthn_credentials;
