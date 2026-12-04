-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Sign in with Apple (docs/MOBILE.md, docs/SECURITY.md): a third external
-- account next to GitHub and Google.

-- The constraint stays valid for every row: the new one allows more.
-- squawk-ignore ban-drop-constraint
ALTER TABLE user_identities DROP CONSTRAINT user_identities_provider_check;
ALTER TABLE user_identities ADD CONSTRAINT user_identities_provider_check
    CHECK (provider IN ('github', 'google', 'apple')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE user_identities VALIDATE CONSTRAINT user_identities_provider_check;

-- Apple only. private_email: Apple hides the person's address behind a relay
-- address; email_disabled_at: the person stopped Apple's forwarding to it.
-- refresh_token_enc (sealed) and token_client_id (the client it was issued
-- to) exist to revoke the authorization when the link or the account goes.
ALTER TABLE user_identities
    ADD COLUMN private_email     boolean NOT NULL DEFAULT false,
    ADD COLUMN email_disabled_at timestamptz,
    ADD COLUMN refresh_token_enc bytea,
    ADD COLUMN token_client_id   text;

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DELETE FROM user_identities WHERE provider = 'apple';
-- squawk-ignore ban-drop-column
ALTER TABLE user_identities DROP COLUMN IF EXISTS token_client_id;
-- squawk-ignore ban-drop-column
ALTER TABLE user_identities DROP COLUMN IF EXISTS refresh_token_enc;
-- squawk-ignore ban-drop-column
ALTER TABLE user_identities DROP COLUMN IF EXISTS email_disabled_at;
-- squawk-ignore ban-drop-column
ALTER TABLE user_identities DROP COLUMN IF EXISTS private_email;
-- squawk-ignore ban-drop-constraint
ALTER TABLE user_identities DROP CONSTRAINT IF EXISTS user_identities_provider_check;
ALTER TABLE user_identities ADD CONSTRAINT user_identities_provider_check
    CHECK (provider IN ('github', 'google')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE user_identities VALIDATE CONSTRAINT user_identities_provider_check;
