-- Devices that need no e-mailed code (docs/SIGN_IN.md). Global, like users.

-- name: UpsertRecognizedDevice :one
INSERT INTO recognized_devices (user_id, kind, token_hash, label, expires_at)
VALUES (@user_id, @kind, @token_hash, @label, @expires_at)
ON CONFLICT (user_id, kind, token_hash) DO UPDATE
SET label = EXCLUDED.label, last_used_at = now(), expires_at = EXCLUDED.expires_at
RETURNING id;

-- name: TouchRecognizedDevice :one
-- A sign-in on a device that is (still) recognised.
UPDATE recognized_devices
SET last_used_at = now(), expires_at = @expires_at, label = @label
WHERE user_id = @user_id AND kind = @kind AND token_hash = @token_hash AND expires_at > now()
RETURNING id;

-- name: SetSessionRecognizedDevice :exec
UPDATE user_sessions SET recognized_device_id = @recognized_device_id WHERE id = @id AND user_id = @user_id;

-- name: IsRecognizedDevice :one
SELECT EXISTS (SELECT 1 FROM recognized_devices
    WHERE user_id = @user_id AND kind = @kind AND token_hash = @token_hash AND expires_at > now());

-- name: ListRecognizedDevices :many
SELECT * FROM recognized_devices WHERE user_id = @user_id AND expires_at > now() ORDER BY last_used_at DESC, id;

-- name: DeleteRecognizedDevice :execrows
DELETE FROM recognized_devices WHERE id = @id AND user_id = @user_id;

-- name: DeleteRecognizedDeviceByToken :execrows
DELETE FROM recognized_devices WHERE user_id = @user_id AND kind = @kind AND token_hash = @token_hash;

-- name: DeleteRecognizedDeviceOfSession :execrows
DELETE FROM recognized_devices d USING user_sessions s
WHERE s.id = @session_id AND s.user_id = @user_id AND d.id = s.recognized_device_id AND d.user_id = s.user_id;

-- name: DeleteRecognizedDevicesOfUser :execrows
DELETE FROM recognized_devices WHERE user_id = @user_id;

-- name: DeleteExpiredRecognizedDevices :execrows
DELETE FROM recognized_devices WHERE expires_at < now();

-- name: RotateRecognizedDeviceToken :exec
-- Another account of the same browser: they share its cookie, which gets a
-- new value when one more account is recognised there.
UPDATE recognized_devices SET token_hash = @new_hash WHERE kind = 'web' AND token_hash = @old_hash;

-- name: InstallationOfSession :one
-- The app installation a session belongs to.
SELECT d.installation_id FROM user_sessions s JOIN mobile_devices d ON d.id = s.device_id
WHERE s.id = @id AND s.user_id = @user_id;
