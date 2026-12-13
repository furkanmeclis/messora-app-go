-- ── The mobile app (docs/MOBILE.md) ────────────────────────────────────────

-- name: UpsertMobileDevice :one
-- The device of a sign-in; inserted reports a device the person never
-- used in this workspace (the new-device e-mail).
INSERT INTO mobile_devices (user_id, installation_id, platform, name, os_version, app_version, locale)
VALUES (@user_id, @installation_id, @platform, @name, @os_version, @app_version, @locale)
ON CONFLICT (tenant_id, user_id, installation_id) DO UPDATE
SET platform = EXCLUDED.platform, name = EXCLUDED.name, os_version = EXCLUDED.os_version,
    app_version = EXCLUDED.app_version, locale = EXCLUDED.locale, last_seen_at = now()
RETURNING id, (xmax = 0)::boolean AS inserted;

-- name: GetMobileDevice :one
SELECT * FROM mobile_devices WHERE id = @id;

-- name: UpdateMobileDevice :one
UPDATE mobile_devices SET
    push_token = CASE WHEN @set_push_token::boolean THEN sqlc.narg(push_token)::text ELSE push_token END,
    push_token_updated_at = CASE WHEN @set_push_token::boolean THEN now() ELSE push_token_updated_at END,
    push_failures = CASE WHEN @set_push_token::boolean THEN 0 ELSE push_failures END,
    name = coalesce(sqlc.narg(name)::text, name),
    os_version = coalesce(sqlc.narg(os_version)::text, os_version),
    app_version = coalesce(sqlc.narg(app_version)::text, app_version),
    locale = coalesce(sqlc.narg(locale)::text, locale),
    widgets_enabled = coalesce(sqlc.narg(widgets_enabled)::boolean, widgets_enabled),
    last_seen_at = now()
WHERE id = @id AND user_id = @user_id
RETURNING *;

-- name: ClearPushTokenElsewhere :exec
-- A push token belongs to one installation: another person's device row
-- of this workspace that still holds it (a handed-over phone) lets go.
UPDATE mobile_devices SET push_token = NULL, push_token_updated_at = now()
WHERE push_token = @push_token AND id <> @id;

-- name: ListMobileDevices :many
-- The person's devices that are signed in (a live session).
SELECT d.* FROM mobile_devices d
WHERE d.user_id = @user_id AND EXISTS (
    SELECT 1 FROM user_sessions s WHERE s.device_id = d.id AND s.revoked_at IS NULL AND s.expires_at > now())
ORDER BY d.last_seen_at DESC;

-- name: DeleteMobileDevice :execrows
-- Its sessions and refresh tokens go with it (ON DELETE CASCADE).
DELETE FROM mobile_devices WHERE id = @id AND user_id = @user_id;

-- name: DeleteStaleMobileDevices :execrows
DELETE FROM mobile_devices d
WHERE d.last_seen_at < now() - interval '90 days' AND NOT EXISTS (
    SELECT 1 FROM user_sessions s WHERE s.device_id = d.id AND s.revoked_at IS NULL AND s.expires_at > now());

-- name: CreateMobileSession :one
INSERT INTO user_sessions (user_id, token_hash, ip, user_agent, reauth_at, expires_at, device_id, access_expires_at)
VALUES (@user_id, @token_hash, sqlc.narg(ip), sqlc.narg(user_agent), now(), @expires_at, @device_id, @access_expires_at)
RETURNING *;

-- name: RotateMobileAccessToken :one
UPDATE user_sessions SET token_hash = @token_hash, access_expires_at = @access_expires_at, last_seen_at = now(),
    ip = coalesce(sqlc.narg(ip), ip)
WHERE id = @id AND revoked_at IS NULL AND expires_at > now()
RETURNING *;

-- name: GetMobileSession :one
SELECT * FROM user_sessions WHERE id = @id AND device_id IS NOT NULL;

-- name: RevokeSessionByID :execrows
UPDATE user_sessions SET revoked_at = now() WHERE id = @id AND revoked_at IS NULL;

-- name: CreateMobileRefreshToken :one
INSERT INTO mobile_refresh_tokens (session_id, token_hash, expires_at)
VALUES (@session_id, @token_hash, @expires_at)
RETURNING *;

-- name: GetMobileRefreshTokenForUpdate :one
SELECT r.id, r.session_id, r.expires_at, r.used_at,
       s.user_id, s.revoked_at AS session_revoked_at, s.expires_at AS session_expires_at,
       d.id AS device_id, d.installation_id
FROM mobile_refresh_tokens r
JOIN user_sessions s ON s.id = r.session_id
JOIN mobile_devices d ON d.id = s.device_id
WHERE r.token_hash = @token_hash
FOR UPDATE OF r;

-- name: MarkMobileRefreshTokenUsed :exec
UPDATE mobile_refresh_tokens SET used_at = now() WHERE id = @id;

-- name: TouchMobileDevice :exec
UPDATE mobile_devices SET last_seen_at = now() WHERE id = @id;

-- name: ListMobilePushTargets :many
-- The person's signed-in devices with a push token.
SELECT d.id, d.push_token::text AS push_token, d.platform, d.locale FROM mobile_devices d
WHERE d.user_id = @user_id AND d.push_token IS NOT NULL AND EXISTS (
    SELECT 1 FROM user_sessions s WHERE s.device_id = d.id AND s.revoked_at IS NULL AND s.expires_at > now())
ORDER BY d.id;

-- name: ClaimWidgetRefreshTargets :many
-- The workspace's signed-in devices with widgets and a push token that got
-- no widget_refresh push within the interval; claimed (widget_push_at) so
-- the next change in the interval sends nothing to them.
UPDATE mobile_devices d SET widget_push_at = now()
WHERE d.widgets_enabled AND d.push_token IS NOT NULL
  AND (d.widget_push_at IS NULL OR d.widget_push_at <= now() - make_interval(secs => @interval_seconds::float8))
  AND EXISTS (SELECT 1 FROM user_sessions s WHERE s.device_id = d.id AND s.revoked_at IS NULL AND s.expires_at > now())
RETURNING d.id, d.push_token::text AS push_token, d.platform;

-- name: MarkMobilePushSent :exec
UPDATE mobile_devices SET push_failures = 0 WHERE id = @id;

-- name: MarkMobilePushFailed :one
UPDATE mobile_devices SET push_failures = push_failures + 1 WHERE id = @id RETURNING push_failures;

-- name: ClearMobilePushToken :exec
-- Expo said the token is gone (DeviceNotRegistered); only if unchanged.
UPDATE mobile_devices SET push_token = NULL, push_token_updated_at = now()
WHERE id = @id AND push_token = @push_token;

-- name: GetMobilePreviews :one
SELECT mobile_previews FROM notification_preferences WHERE user_id = @user_id;

-- name: SetMobilePreviews :exec
INSERT INTO notification_preferences (user_id, mobile_previews) VALUES (@user_id, @mobile_previews)
ON CONFLICT (tenant_id, user_id) DO UPDATE SET mobile_previews = EXCLUDED.mobile_previews, updated_at = now();
