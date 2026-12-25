-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- The link shown to the inviter has a token of its own: it opens the
-- invitation like the e-mailed one (token_hash), but only the e-mailed one
-- proves the address. NULL: the shown link is the only one.
ALTER TABLE user_invitations ADD COLUMN link_token_hash bytea;
-- A few open invitations per company: the index is built at once.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX user_invitations_link_token_idx ON user_invitations (link_token_hash);

-- Since when the TXT record of a verified custom domain is missing; the
-- domain stops being served after some days (docs/SECURITY.md).
ALTER TABLE tenant_domains ADD COLUMN check_failing_since timestamptz;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-column
ALTER TABLE tenant_domains DROP COLUMN IF EXISTS check_failing_since;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS user_invitations_link_token_idx;
-- squawk-ignore ban-drop-column
ALTER TABLE user_invitations DROP COLUMN IF EXISTS link_token_hash;
