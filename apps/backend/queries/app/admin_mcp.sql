-- The admin MCP gate (docs/MCP.md "Admin gate"): platform role only.

-- name: UpsertPlatformOAuthGrant :one
INSERT INTO platform_oauth_grants (user_id, client_id, scopes, resource)
VALUES (@user_id, @client_id, @scopes, @resource)
ON CONFLICT (user_id, client_id) WHERE revoked_at IS NULL
DO UPDATE SET scopes = EXCLUDED.scopes, resource = EXCLUDED.resource, updated_at = now()
RETURNING *;

-- name: GetPlatformOAuthGrant :one
SELECT g.*, c.client_id AS client_key, c.name AS client_name
FROM platform_oauth_grants g JOIN oauth_clients c ON c.id = g.client_id
WHERE g.id = @id;

-- name: GetLivePlatformOAuthGrant :one
SELECT * FROM platform_oauth_grants WHERE user_id = @user_id AND client_id = @client_id AND revoked_at IS NULL;

-- name: TouchPlatformOAuthGrant :exec
UPDATE platform_oauth_grants SET last_used_at = now(), last_used_ip = sqlc.narg(ip)
WHERE id = @id AND (last_used_at IS NULL OR last_used_at < now() - interval '1 minute');

-- name: CountPlatformOAuthGrantToolCall :exec
UPDATE platform_oauth_grants SET tool_calls = tool_calls + 1, last_used_at = now() WHERE id = @id;

-- name: ListPlatformOAuthAdminGrants :many
-- Every admin's connections: live ones first, newest first.
SELECT g.*, c.client_id AS client_key, c.name AS client_name, c.client_uri, c.redirect_uris,
       u.name AS user_name, u.email AS user_email
FROM platform_oauth_grants g
JOIN oauth_clients c ON c.id = g.client_id
JOIN users u ON u.id = g.user_id
WHERE g.revoked_at IS NULL OR g.revoked_at > now() - interval '30 days'
ORDER BY (g.revoked_at IS NULL) DESC, g.id DESC
LIMIT 200;

-- name: RevokePlatformOAuthGrant :one
UPDATE platform_oauth_grants SET revoked_at = now(), revoked_by = @revoked_by, updated_at = now()
WHERE id = @id AND revoked_at IS NULL
RETURNING *;

-- name: InsertPlatformOAuthCode :exec
INSERT INTO platform_oauth_codes (code_hash, grant_id, redirect_uri, code_challenge, scopes, resource, expires_at)
VALUES (@code_hash, @grant_id, @redirect_uri, @code_challenge, @scopes, @resource, @expires_at);

-- name: GetPlatformOAuthCodeForUpdate :one
SELECT * FROM platform_oauth_codes WHERE code_hash = @code_hash FOR UPDATE;

-- name: UsePlatformOAuthCode :exec
UPDATE platform_oauth_codes SET used_at = now() WHERE code_hash = @code_hash;

-- name: InsertPlatformOAuthToken :one
INSERT INTO platform_oauth_tokens (grant_id, kind, token_hash, scopes, expires_at)
VALUES (@grant_id, @kind, @token_hash, @scopes, @expires_at)
RETURNING id;

-- name: GetPlatformOAuthAccessToken :one
-- A live access token with its connection and client.
SELECT t.id, t.grant_id, t.scopes, t.expires_at, g.user_id, g.resource, g.client_id AS client_uuid,
       c.client_id AS client_key, c.name AS client_name
FROM platform_oauth_tokens t
JOIN platform_oauth_grants g ON g.id = t.grant_id
JOIN oauth_clients c ON c.id = g.client_id
WHERE t.token_hash = @token_hash AND t.kind = 'access' AND t.revoked_at IS NULL AND t.expires_at > now()
  AND g.revoked_at IS NULL;

-- name: GetPlatformOAuthTokenForUpdate :one
SELECT t.*, g.revoked_at AS grant_revoked_at, g.client_id AS client_uuid, g.user_id, g.resource
FROM platform_oauth_tokens t JOIN platform_oauth_grants g ON g.id = t.grant_id
WHERE t.token_hash = @token_hash
FOR UPDATE OF t;

-- name: UsePlatformOAuthRefreshToken :exec
UPDATE platform_oauth_tokens SET used_at = now() WHERE id = @id;

-- name: RevokePlatformOAuthGrantTokens :execrows
UPDATE platform_oauth_tokens SET revoked_at = now() WHERE grant_id = @grant_id AND revoked_at IS NULL;

-- name: DeletePlatformOAuthGrantCodes :exec
DELETE FROM platform_oauth_codes WHERE grant_id = @grant_id;

-- name: RevokePlatformOAuthToken :exec
UPDATE platform_oauth_tokens SET revoked_at = now() WHERE id = @id AND revoked_at IS NULL;

-- name: DeleteExpiredPlatformOAuthTokens :exec
DELETE FROM platform_oauth_tokens WHERE grant_id = @grant_id AND expires_at < now() - interval '1 day';

-- name: DeleteExpiredPlatformOAuthCodes :exec
DELETE FROM platform_oauth_codes WHERE grant_id = @grant_id AND expires_at < now() - interval '1 day';
