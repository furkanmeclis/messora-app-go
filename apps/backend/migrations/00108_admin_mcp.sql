-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The admin MCP gate (docs/MCP.md "Admin gate"): platform admins connect
-- an AI client to https://admin.<base>/mcp. The client registry
-- (oauth_clients) is shared with the workspace gate; connections, codes
-- and tokens of the admin gate live in tables of their own, reachable by
-- the platform role only, so a workspace token and an admin token never
-- share a table or a row-level security policy.

CREATE TABLE platform_oauth_grants (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    client_id    uuid NOT NULL REFERENCES oauth_clients (id) ON DELETE CASCADE,
    scopes       text[] NOT NULL CHECK (cardinality(scopes) BETWEEN 1 AND 20),
    resource     text NOT NULL CHECK (length(resource) BETWEEN 1 AND 500),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    last_used_ip inet,
    tool_calls   bigint NOT NULL DEFAULT 0 CHECK (tool_calls >= 0),
    revoked_at   timestamptz,
    -- user (the admin themself), admin (another platform admin).
    revoked_by   text CHECK (revoked_by IN ('user', 'admin'))
);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX platform_oauth_grants_live_idx ON platform_oauth_grants (user_id, client_id) WHERE revoked_at IS NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX platform_oauth_grants_client_idx ON platform_oauth_grants (client_id);

CREATE TABLE platform_oauth_codes (
    code_hash      bytea PRIMARY KEY,
    grant_id       uuid NOT NULL REFERENCES platform_oauth_grants (id) ON DELETE CASCADE,
    redirect_uri   text NOT NULL,
    code_challenge text NOT NULL CHECK (length(code_challenge) BETWEEN 43 AND 128),
    scopes         text[] NOT NULL,
    resource       text NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    expires_at     timestamptz NOT NULL,
    used_at        timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX platform_oauth_codes_grant_idx ON platform_oauth_codes (grant_id);

CREATE TABLE platform_oauth_tokens (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    grant_id   uuid NOT NULL REFERENCES platform_oauth_grants (id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('access', 'refresh')),
    token_hash bytea NOT NULL UNIQUE,
    scopes     text[] NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at    timestamptz,
    revoked_at timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX platform_oauth_tokens_grant_idx ON platform_oauth_tokens (grant_id, kind);

ALTER TABLE platform_oauth_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_access ON platform_oauth_grants TO messora_platform USING (true) WITH CHECK (true);
ALTER TABLE platform_oauth_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_access ON platform_oauth_codes TO messora_platform USING (true) WITH CHECK (true);
ALTER TABLE platform_oauth_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_access ON platform_oauth_tokens TO messora_platform USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON platform_oauth_grants, platform_oauth_codes, platform_oauth_tokens TO messora_platform;

-- An admin gate connection ends for good when its admin loses what it was
-- allowed under: the admin role, an active account, the password (changed,
-- reset or a reset forced) or the confirmed authenticator. Getting them
-- back never revives it; the admin allows the app again. A trigger, so
-- that every path that changes the account (the admin panel, the panel's
-- own security settings, a password reset) is covered. It runs as the
-- owner (row-level security is enabled but not forced on these tables).
-- +goose StatementBegin
CREATE FUNCTION platform_oauth_end_on_account_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
    IF (OLD.is_platform_admin AND NOT NEW.is_platform_admin)
        OR (OLD.status = 'active' AND NEW.status <> 'active')
        OR (NEW.password_hash IS DISTINCT FROM OLD.password_hash)
        OR (NEW.password_reset_required AND NOT OLD.password_reset_required)
        OR (OLD.totp_confirmed_at IS NOT NULL AND NEW.totp_confirmed_at IS DISTINCT FROM OLD.totp_confirmed_at)
    THEN
        UPDATE platform_oauth_tokens t SET revoked_at = now()
        FROM platform_oauth_grants g
        WHERE t.grant_id = g.id AND g.user_id = NEW.id AND t.revoked_at IS NULL;
        DELETE FROM platform_oauth_codes c USING platform_oauth_grants g
        WHERE c.grant_id = g.id AND g.user_id = NEW.id;
        UPDATE platform_oauth_grants SET revoked_at = now(), revoked_by = 'admin', updated_at = now()
        WHERE user_id = NEW.id AND revoked_at IS NULL;
    END IF;
    RETURN NULL;
END
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION platform_oauth_end_on_account_change() FROM PUBLIC;
CREATE TRIGGER platform_oauth_end_on_account_change
    AFTER UPDATE OF is_platform_admin, status, password_hash, password_reset_required, totp_confirmed_at ON users
    FOR EACH ROW EXECUTE FUNCTION platform_oauth_end_on_account_change();
REVOKE ALL ON platform_oauth_grants, platform_oauth_codes, platform_oauth_tokens FROM messora_app;
-- Clients register and fetch their metadata documents at the admin host too.
GRANT INSERT, UPDATE ON oauth_clients TO messora_platform;

-- Platform actions taken through the admin gate say so; the copy a
-- platform action writes to a company's own audit log never does.
ALTER TABLE platform_audit_logs ADD COLUMN via text CHECK (via IN ('mcp'));
ALTER TABLE platform_audit_logs ADD COLUMN via_client text CHECK (length(via_client) <= 200);

-- +goose Down
DROP TRIGGER IF EXISTS platform_oauth_end_on_account_change ON users;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS platform_oauth_end_on_account_change();
-- squawk-ignore ban-drop-column
ALTER TABLE platform_audit_logs DROP COLUMN IF EXISTS via_client;
-- squawk-ignore ban-drop-column
ALTER TABLE platform_audit_logs DROP COLUMN IF EXISTS via;
REVOKE INSERT, UPDATE ON oauth_clients FROM messora_platform;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS platform_oauth_tokens;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS platform_oauth_codes;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS platform_oauth_grants;
