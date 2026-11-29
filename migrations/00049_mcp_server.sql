-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Phase 18 P10 — the MCP server and its OAuth 2.1 authorization server
-- (docs/MCP.md, docs/PHASE-18.md §13).
--
-- An AI client (Claude, ChatGPT, Cursor, VS Code …) registers itself
-- (RFC 7591, oauth_clients: global, like the account), a member of a
-- workspace approves it on the consent screen (oauth_grants: one
-- connection per member and client, tenant-bound) and the client then
-- holds short-lived access tokens and rotating refresh tokens
-- (oauth_tokens) for the workspace's /mcp endpoint. Codes and tokens are
-- stored as SHA-256 only; the plain value names its tenant
-- (<prefix><tenant>.<secret>) so the shared app host finds the row under
-- that tenant's row-level security without a cross-tenant lookup.

-- A registered client. Registration is open (MCP clients register
-- themselves); what a client may do is decided per workspace on consent.
CREATE TABLE oauth_clients (
    id               uuid PRIMARY KEY DEFAULT uuidv7(),
    -- The public client_id (mcp_<random>).
    client_id        text NOT NULL UNIQUE CHECK (length(client_id) BETWEEN 8 AND 100),
    -- SHA-256 of the client secret of confidential clients (NULL: public
    -- client, token_endpoint_auth_method none).
    secret_hash      bytea,
    auth_method      text NOT NULL CHECK (auth_method IN ('none', 'client_secret_post', 'client_secret_basic')),
    name             text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    client_uri       text CHECK (length(client_uri) <= 500),
    logo_uri         text CHECK (length(logo_uri) <= 500),
    redirect_uris    text[] NOT NULL CHECK (cardinality(redirect_uris) BETWEEN 1 AND 10),
    software_id      text CHECK (length(software_id) <= 200),
    software_version text CHECK (length(software_version) <= 100),
    -- A client Messora recognises by its redirect addresses (claude,
    -- chatgpt, cursor, vscode …; mcp.RecogniseClient), else NULL.
    brand            text CHECK (length(brand) <= 40),
    registered_ip    inet,
    created_at       timestamptz NOT NULL DEFAULT now(),
    last_used_at     timestamptz
);

-- A connected app: a member allowed a client into a workspace with these
-- tool categories (scopes). The member's role decides the tools at every
-- call; revoking ends every token at once.
CREATE TABLE oauth_grants (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    client_id    uuid NOT NULL REFERENCES oauth_clients (id) ON DELETE CASCADE,
    scopes       text[] NOT NULL CHECK (cardinality(scopes) BETWEEN 1 AND 20),
    -- The MCP endpoint the tokens are for (RFC 8707 resource).
    resource     text NOT NULL CHECK (length(resource) BETWEEN 1 AND 500),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    last_used_ip inet,
    tool_calls   bigint NOT NULL DEFAULT 0 CHECK (tool_calls >= 0),
    revoked_at   timestamptz,
    -- user (the member), admin (a workspace admin), platform (the platform
    -- admin panel), member_removed.
    revoked_by   text CHECK (revoked_by IN ('user', 'admin', 'platform', 'member_removed'))
);
-- One live connection per member and client.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX oauth_grants_live_idx ON oauth_grants (tenant_id, user_id, client_id) WHERE revoked_at IS NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX oauth_grants_tenant_idx ON oauth_grants (tenant_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX oauth_grants_client_idx ON oauth_grants (client_id);
ALTER TABLE oauth_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE oauth_grants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON oauth_grants USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- An authorization code: single use, ten minutes, bound to the client's
-- redirect address and PKCE challenge (S256).
CREATE TABLE oauth_codes (
    code_hash      bytea PRIMARY KEY,
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    grant_id       uuid NOT NULL REFERENCES oauth_grants (id) ON DELETE CASCADE,
    redirect_uri   text NOT NULL,
    code_challenge text NOT NULL CHECK (length(code_challenge) BETWEEN 43 AND 128),
    scopes         text[] NOT NULL,
    resource       text NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    expires_at     timestamptz NOT NULL,
    used_at        timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX oauth_codes_grant_idx ON oauth_codes (grant_id);
ALTER TABLE oauth_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE oauth_codes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON oauth_codes USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Access tokens (one hour) and refresh tokens (30 days, rotated on every
-- use: a refresh token presented twice revokes the grant's tokens).
CREATE TABLE oauth_tokens (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    grant_id   uuid NOT NULL REFERENCES oauth_grants (id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('access', 'refresh')),
    token_hash bytea NOT NULL UNIQUE,
    scopes     text[] NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    -- Refresh tokens: when it was exchanged (rotation).
    used_at    timestamptz,
    revoked_at timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX oauth_tokens_grant_idx ON oauth_tokens (grant_id, kind);
ALTER TABLE oauth_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE oauth_tokens FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON oauth_tokens USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The platform admin panel lists every workspace's connections and may
-- revoke them (platform_access, like the support tables).
GRANT SELECT ON oauth_clients TO messora_platform;
GRANT SELECT, UPDATE ON oauth_grants TO messora_platform;
CREATE POLICY platform_access ON oauth_grants TO messora_platform USING (true) WITH CHECK (true);

-- Audit entries of changes made through an MCP client: actor is still the
-- member; via and via_client say how (docs/MCP.md "Audit").
ALTER TABLE audit_logs ADD COLUMN via text CHECK (via IN ('mcp'));
ALTER TABLE audit_logs ADD COLUMN via_client text CHECK (length(via_client) <= 200);

-- The MCP server and its tool packs in the launch plans (the platform
-- admin edits them like every feature): Growth gets the everyday packs,
-- Pro and Enterprise every pack.
UPDATE plans SET features = features || '{"mcp_server": false}'::jsonb WHERE key = 'starter';
UPDATE plans SET features = features || '{"mcp_server": true, "mcp_contacts": true, "mcp_inbox": true, "mcp_messaging": true,
    "mcp_templates": true, "mcp_library": true, "mcp_insights": true}'::jsonb WHERE key = 'growth';
UPDATE plans SET features = features || '{"mcp_server": true, "mcp_contacts": true, "mcp_inbox": true, "mcp_messaging": true,
    "mcp_templates": true, "mcp_campaigns": true, "mcp_automations": true, "mcp_webhooks": true, "mcp_library": true,
    "mcp_insights": true}'::jsonb WHERE key IN ('pro', 'enterprise');

-- +goose Down
UPDATE plans SET features = features - ARRAY['mcp_server', 'mcp_contacts', 'mcp_inbox', 'mcp_messaging', 'mcp_templates',
    'mcp_campaigns', 'mcp_automations', 'mcp_webhooks', 'mcp_library', 'mcp_insights'];
-- squawk-ignore ban-drop-column
ALTER TABLE audit_logs DROP COLUMN IF EXISTS via_client;
-- squawk-ignore ban-drop-column
ALTER TABLE audit_logs DROP COLUMN IF EXISTS via;
DROP POLICY IF EXISTS platform_access ON oauth_grants;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS oauth_tokens;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS oauth_codes;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS oauth_grants;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS oauth_clients;
