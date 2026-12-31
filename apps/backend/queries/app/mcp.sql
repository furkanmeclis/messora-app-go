-- The MCP server's OAuth 2.1 authorization server
-- (docs/MCP.md). Clients are global; grants, codes and tokens belong to a
-- tenant (row-level security).

-- name: InsertOAuthClient :one
INSERT INTO oauth_clients (client_id, secret_hash, auth_method, name, client_uri, logo_uri, redirect_uris,
                           software_id, software_version, brand, registered_ip)
VALUES (@client_id, sqlc.narg(secret_hash), @auth_method, @name, sqlc.narg(client_uri), sqlc.narg(logo_uri),
        @redirect_uris, sqlc.narg(software_id), sqlc.narg(software_version), sqlc.narg(brand), sqlc.narg(registered_ip))
RETURNING *;

-- name: UpsertOAuthMetadataClient :one
-- A client by its Client ID Metadata Document (client_id is the document's
-- https URL): created on first use, refreshed from every fetch. Only such
-- public clients are ever updated here.
INSERT INTO oauth_clients (client_id, auth_method, name, client_uri, logo_uri, redirect_uris, software_id, software_version,
                           brand, metadata_fetched_at)
VALUES (@client_id, 'none', @name, sqlc.narg(client_uri), sqlc.narg(logo_uri), @redirect_uris, sqlc.narg(software_id),
        sqlc.narg(software_version), sqlc.narg(brand), now())
ON CONFLICT (client_id) DO UPDATE SET name = EXCLUDED.name, client_uri = EXCLUDED.client_uri, logo_uri = EXCLUDED.logo_uri,
    redirect_uris = EXCLUDED.redirect_uris, software_id = EXCLUDED.software_id, software_version = EXCLUDED.software_version,
    brand = EXCLUDED.brand, metadata_fetched_at = now()
WHERE oauth_clients.metadata_fetched_at IS NOT NULL AND oauth_clients.secret_hash IS NULL
RETURNING *;

-- name: GetOAuthClient :one
SELECT * FROM oauth_clients WHERE client_id = @client_id;

-- name: TouchOAuthClient :exec
UPDATE oauth_clients SET last_used_at = now()
WHERE id = @id AND (last_used_at IS NULL OR last_used_at < now() - interval '1 minute');

-- name: UpsertOAuthGrant :one
-- A member's consent: the live connection of the member and client is
-- updated (new categories, resource, today's tools), else a new one is
-- opened.
INSERT INTO oauth_grants (user_id, client_id, scopes, resource, tools_level)
VALUES (@user_id, @client_id, @scopes, @resource, @tools_level)
ON CONFLICT (tenant_id, user_id, client_id) WHERE revoked_at IS NULL
DO UPDATE SET scopes = EXCLUDED.scopes, resource = EXCLUDED.resource, tools_level = EXCLUDED.tools_level, updated_at = now()
RETURNING *;

-- name: GetOAuthGrant :one
SELECT g.*, c.client_id AS client_key, c.name AS client_name, c.brand AS client_brand
FROM oauth_grants g JOIN oauth_clients c ON c.id = g.client_id
WHERE g.id = @id;

-- name: TouchOAuthGrant :exec
UPDATE oauth_grants SET last_used_at = now(), last_used_ip = sqlc.narg(ip)
WHERE id = @id AND (last_used_at IS NULL OR last_used_at < now() - interval '1 minute');

-- name: CountOAuthGrantToolCall :exec
UPDATE oauth_grants SET tool_calls = tool_calls + 1, last_used_at = now() WHERE id = @id;

-- name: ListOAuthGrants :many
-- The workspace's connected apps (one member's with user_id); live ones
-- first, newest first.
SELECT g.*, c.client_id AS client_key, c.name AS client_name, c.brand AS client_brand, c.client_uri,
       c.redirect_uris, u.name AS user_name, u.email AS user_email
FROM oauth_grants g
JOIN oauth_clients c ON c.id = g.client_id
JOIN users u ON u.id = g.user_id
WHERE (sqlc.narg(user_id)::uuid IS NULL OR g.user_id = sqlc.narg(user_id)::uuid)
  AND (g.revoked_at IS NULL OR g.revoked_at > now() - interval '30 days')
ORDER BY (g.revoked_at IS NULL) DESC, g.id DESC
LIMIT 200;

-- name: RevokeOAuthGrant :one
UPDATE oauth_grants SET revoked_at = now(), revoked_by = @revoked_by, updated_at = now()
WHERE id = @id AND revoked_at IS NULL
  AND (sqlc.narg(user_id)::uuid IS NULL OR user_id = sqlc.narg(user_id)::uuid)
RETURNING *;

-- name: InsertOAuthCode :exec
INSERT INTO oauth_codes (code_hash, grant_id, redirect_uri, code_challenge, scopes, resource, expires_at)
VALUES (@code_hash, @grant_id, @redirect_uri, @code_challenge, @scopes, @resource, @expires_at);

-- name: GetOAuthCodeForUpdate :one
SELECT * FROM oauth_codes WHERE code_hash = @code_hash FOR UPDATE;

-- name: UseOAuthCode :exec
UPDATE oauth_codes SET used_at = now() WHERE code_hash = @code_hash;

-- name: InsertOAuthToken :one
INSERT INTO oauth_tokens (grant_id, kind, token_hash, scopes, expires_at)
VALUES (@grant_id, @kind, @token_hash, @scopes, @expires_at)
RETURNING id;

-- name: GetOAuthAccessToken :one
-- A live access token with its connection, client and member. What it may
-- do is scopes AND grant_scopes: the member may have narrowed the
-- connection since the token was issued.
SELECT t.id, t.grant_id, t.scopes, g.scopes AS grant_scopes, g.tools_level, t.expires_at, g.user_id, g.resource, g.client_id AS client_uuid,
       c.client_id AS client_key, c.name AS client_name
FROM oauth_tokens t
JOIN oauth_grants g ON g.id = t.grant_id
JOIN oauth_clients c ON c.id = g.client_id
WHERE t.token_hash = @token_hash AND t.kind = 'access' AND t.revoked_at IS NULL AND t.expires_at > now()
  AND g.revoked_at IS NULL;

-- name: GetOAuthTokenForUpdate :one
SELECT t.*, g.revoked_at AS grant_revoked_at, g.client_id AS client_uuid, g.user_id, g.resource, g.scopes AS grant_scopes
FROM oauth_tokens t JOIN oauth_grants g ON g.id = t.grant_id
WHERE t.token_hash = @token_hash
FOR UPDATE OF t;

-- name: UseOAuthRefreshToken :exec
UPDATE oauth_tokens SET used_at = now() WHERE id = @id;

-- name: RevokeOAuthGrantTokens :execrows
UPDATE oauth_tokens SET revoked_at = now() WHERE grant_id = @grant_id AND revoked_at IS NULL;

-- name: RevokeOAuthToken :exec
UPDATE oauth_tokens SET revoked_at = now() WHERE id = @id AND revoked_at IS NULL;

-- name: DeleteExpiredOAuthTokens :exec
-- Housekeeping when a connection gets new tokens.
DELETE FROM oauth_tokens WHERE grant_id = @grant_id AND expires_at < now() - interval '1 day';

-- name: DeleteExpiredOAuthCodes :exec
DELETE FROM oauth_codes WHERE grant_id = @grant_id AND expires_at < now() - interval '1 day';

-- name: PlatformListOAuthGrants :many
-- Every workspace's connected apps for the platform admin panel (platform
-- role, platform_access policy).
SELECT g.id, g.tenant_id, g.scopes, g.created_at, g.last_used_at, g.tool_calls, g.revoked_at, g.revoked_by,
       c.client_id AS client_key, c.name AS client_name, c.brand AS client_brand,
       u.name AS user_name, u.email AS user_email, t.name AS tenant_name, t.slug AS tenant_slug
FROM oauth_grants g
JOIN oauth_clients c ON c.id = g.client_id
JOIN users u ON u.id = g.user_id
JOIN tenants t ON t.id = g.tenant_id
WHERE (sqlc.narg(tenant_id)::uuid IS NULL OR g.tenant_id = sqlc.narg(tenant_id)::uuid)
  AND (sqlc.narg(status)::text IS NULL
       OR (sqlc.narg(status)::text = 'active' AND g.revoked_at IS NULL)
       OR (sqlc.narg(status)::text = 'revoked' AND g.revoked_at IS NOT NULL))
  AND (sqlc.narg(q)::text IS NULL OR c.name ILIKE '%' || sqlc.narg(q)::text || '%'
       OR u.email::text ILIKE '%' || sqlc.narg(q)::text || '%' OR t.name ILIKE '%' || sqlc.narg(q)::text || '%')
ORDER BY g.id DESC
LIMIT @page_size OFFSET @page_offset;

-- name: PlatformCountOAuthGrants :one
SELECT count(*) AS total,
       count(*) FILTER (WHERE g.revoked_at IS NULL) AS active,
       count(DISTINCT g.tenant_id) FILTER (WHERE g.revoked_at IS NULL) AS tenants,
       coalesce(sum(g.tool_calls), 0)::bigint AS tool_calls
FROM oauth_grants g
JOIN oauth_clients c ON c.id = g.client_id
JOIN users u ON u.id = g.user_id
JOIN tenants t ON t.id = g.tenant_id
WHERE (sqlc.narg(tenant_id)::uuid IS NULL OR g.tenant_id = sqlc.narg(tenant_id)::uuid)
  AND (sqlc.narg(status)::text IS NULL
       OR (sqlc.narg(status)::text = 'active' AND g.revoked_at IS NULL)
       OR (sqlc.narg(status)::text = 'revoked' AND g.revoked_at IS NOT NULL))
  AND (sqlc.narg(q)::text IS NULL OR c.name ILIKE '%' || sqlc.narg(q)::text || '%'
       OR u.email::text ILIKE '%' || sqlc.narg(q)::text || '%' OR t.name ILIKE '%' || sqlc.narg(q)::text || '%');

-- name: PlatformRevokeOAuthGrant :one
UPDATE oauth_grants SET revoked_at = now(), revoked_by = 'platform', updated_at = now()
WHERE id = @id AND revoked_at IS NULL
RETURNING id, tenant_id;

-- name: GetLiveOAuthGrant :one
SELECT * FROM oauth_grants WHERE user_id = @user_id AND client_id = @client_id AND revoked_at IS NULL;
