-- Passkeys and linked sign-in accounts. Global, like users.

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

-- name: DeletePasskey :one
DELETE FROM webauthn_credentials WHERE id = @id AND user_id = @user_id RETURNING name;

-- name: DeletePasskeysOfUser :execrows
DELETE FROM webauthn_credentials WHERE user_id = @user_id;

-- name: ListIdentitiesOfUser :many
SELECT * FROM user_identities WHERE user_id = @user_id ORDER BY provider;

-- name: GetIdentity :one
SELECT * FROM user_identities WHERE provider = @provider AND subject = @subject;

-- name: CreateIdentity :one
INSERT INTO user_identities (user_id, provider, subject, email, private_email)
VALUES (@user_id, @provider, @subject, @email, @private_email)
RETURNING *;

-- name: TouchIdentity :exec
UPDATE user_identities SET email = @email, private_email = @private_email, last_used_at = now() WHERE id = @id;

-- name: SetIdentityToken :exec
-- The provider's refresh token (sealed), kept to revoke the authorization
-- (Apple).
UPDATE user_identities SET refresh_token_enc = @refresh_token_enc, token_client_id = @token_client_id WHERE id = @id;

-- name: ListIdentityTokens :many
-- The stored refresh tokens of these people, to revoke them when their
-- accounts are erased.
SELECT * FROM user_identities
WHERE user_id = ANY(@user_ids::uuid[]) AND refresh_token_enc IS NOT NULL;

-- name: SetIdentityEmailDisabled :execrows
-- Apple: the person stopped (or resumed) the forwarding of their relay
-- address.
UPDATE user_identities SET email_disabled_at = sqlc.narg(email_disabled_at)::timestamptz
WHERE provider = @provider AND subject = @subject;

-- name: DeleteRevokedIdentity :one
-- The person ended the authorization at the provider. A link made after
-- that (they came back) stays.
DELETE FROM user_identities WHERE provider = @provider AND subject = @subject AND created_at <= @ended_at
RETURNING user_id;

-- name: DeleteIdentity :one
DELETE FROM user_identities WHERE user_id = @user_id AND provider = @provider RETURNING *;
