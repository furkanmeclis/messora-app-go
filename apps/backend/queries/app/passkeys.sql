-- Passkeys and linked sign-in accounts (Phase 18 P7). Global, like users.

-- name: ListPasskeysOfUser :many
SELECT * FROM webauthn_credentials WHERE user_id = @user_id ORDER BY created_at;

-- name: CountPasskeysOfUser :one
SELECT count(*) FROM webauthn_credentials WHERE user_id = @user_id;

-- name: GetPasskeyByCredentialID :one
SELECT * FROM webauthn_credentials WHERE credential_id = @credential_id;

-- name: CreatePasskey :one
INSERT INTO webauthn_credentials (user_id, credential_id, name, credential)
VALUES (@user_id, @credential_id, @name, @credential)
RETURNING *;

-- name: TouchPasskey :exec
-- After a sign-in: the new sign counter and flags, when and from where.
UPDATE webauthn_credentials
SET credential = @credential, last_used_at = now(), last_used_ip = sqlc.narg(ip)::inet
WHERE id = @id;

-- name: RenamePasskey :one
UPDATE webauthn_credentials SET name = @name WHERE id = @id AND user_id = @user_id RETURNING *;

-- name: DeletePasskey :execrows
DELETE FROM webauthn_credentials WHERE id = @id AND user_id = @user_id;

-- name: ListIdentitiesOfUser :many
SELECT * FROM user_identities WHERE user_id = @user_id ORDER BY provider;

-- name: GetIdentity :one
SELECT * FROM user_identities WHERE provider = @provider AND subject = @subject;

-- name: CreateIdentity :one
INSERT INTO user_identities (user_id, provider, subject, email)
VALUES (@user_id, @provider, @subject, @email)
RETURNING *;

-- name: TouchIdentity :exec
UPDATE user_identities SET email = @email, last_used_at = now() WHERE id = @id;

-- name: DeleteIdentity :execrows
DELETE FROM user_identities WHERE user_id = @user_id AND provider = @provider;
