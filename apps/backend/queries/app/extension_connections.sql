-- name: InsertExtensionConnection :one
-- Connections of installed integrations (migration 00100, docs/EXTENSIONS.md §13).
INSERT INTO extension_connections (installation_id, extension_key, name, external_url, method, status,
                                   connect_state_hash, connect_expires_at, created_by, workspace_url, return_url)
VALUES (@installation_id, @extension_key, @name, @external_url, @method, @status,
        sqlc.narg(connect_state_hash), sqlc.narg(connect_expires_at), sqlc.narg(created_by),
        @workspace_url, '')
RETURNING *;

-- name: ListExtensionConnections :many
-- A workspace's connections of one extension (not those being removed).
SELECT * FROM extension_connections
WHERE extension_key = @extension_key AND status <> 'removing'
ORDER BY created_at, id;

-- name: ListAllExtensionConnections :many
-- Every connection of the workspace that is not being removed (the
-- automation editor's store choices).
SELECT * FROM extension_connections WHERE status <> 'removing' AND extension_key <> 'clickfix' ORDER BY extension_key, created_at, id;

-- name: GetExtensionConnection :one
SELECT * FROM extension_connections WHERE id = @id;

-- name: LockExtensionConnection :one
SELECT * FROM extension_connections WHERE id = @id FOR UPDATE;

-- name: RenameExtensionConnection :one
UPDATE extension_connections SET name = @name, updated_at = now()
WHERE id = @id AND status <> 'removing'
RETURNING *;

-- name: SetExtensionConnectionStatus :one
-- The extensions service's verdict after connecting or a health check.
UPDATE extension_connections
SET status = @status, error_code = @error_code, error_message = @error_message,
    consecutive_failures = CASE WHEN @status::text = 'failing' THEN consecutive_failures + 1 ELSE 0 END,
    last_checked_at = now(),
    last_ok_at = CASE WHEN @status::text = 'active' THEN now() ELSE last_ok_at END,
    updated_at = now()
WHERE id = @id AND status <> 'removing'
RETURNING *;

-- name: SetExtensionConnectionRemote :exec
UPDATE extension_connections SET remote = @remote, updated_at = now() WHERE id = @id;

-- name: CompleteExtensionConnect :one
-- The third party approved: the state is used up, the service connects.
UPDATE extension_connections
SET status = 'connecting', connect_state_hash = NULL, connect_expires_at = NULL, updated_at = now()
WHERE connect_state_hash = @connect_state_hash AND status = 'pending' AND connect_expires_at > now()
RETURNING *;

-- name: MarkExtensionConnectionRemoving :one
UPDATE extension_connections
SET status = 'removing', connect_state_hash = NULL, connect_expires_at = NULL, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: ListInstallationConnections :many
SELECT * FROM extension_connections WHERE installation_id = @installation_id ORDER BY created_at, id;

-- name: DeleteExtensionConnection :execrows
DELETE FROM extension_connections WHERE id = @id;

-- name: DeleteExpiredExtensionConnects :execrows
-- Authorizations nobody finished within their time.
DELETE FROM extension_connections WHERE status = 'pending' AND connect_expires_at < now() - interval '1 day';

-- name: ListProbeDueExtensionConnections :many
-- (ClickFix's connections are the main app's: internal/modules/clickfix.)
-- Connections whose health check is due (the 5-minute probe).
SELECT * FROM extension_connections
WHERE status IN ('active', 'failing') AND extension_key <> 'clickfix'
  AND (last_checked_at IS NULL OR last_checked_at < now() - make_interval(secs => @every_seconds::float8))
ORDER BY last_checked_at NULLS FIRST
LIMIT 100;

-- name: ConnectionTenant :one
-- The tenant of a connection (for a webhook arriving without one).
SELECT extension_connection_tenant(@id::uuid)::uuid AS tenant_id;

-- name: ConnectStateTenant :one
-- The tenant of an authorization in progress (its callback).
SELECT extension_connect_state_tenant(@state_hash::bytea)::uuid AS tenant_id;

-- name: UpsertExtensionCredential :exec
INSERT INTO extension_credentials (connection_id, field, sealed, hint)
VALUES (@connection_id, @field, @sealed, @hint)
ON CONFLICT (connection_id, field) DO UPDATE SET sealed = excluded.sealed, hint = excluded.hint, updated_at = now();

-- name: ListExtensionCredentials :many
SELECT * FROM extension_credentials WHERE connection_id = @connection_id ORDER BY field;

-- name: InsertExtensionDelivery :one
-- An inbound webhook, once per dedup key: no row when it was seen already.
INSERT INTO extension_deliveries (connection_id, topic, dedup_key, payload)
VALUES (@connection_id, @topic, @dedup_key, @payload)
ON CONFLICT (connection_id, dedup_key) DO NOTHING
RETURNING id;

-- name: GetExtensionDelivery :one
SELECT * FROM extension_deliveries WHERE id = @id;

-- name: FinishExtensionDelivery :exec
-- The payload is not kept after processing.
UPDATE extension_deliveries
SET status = @status, error = @error, attempts = attempts + 1, processed_at = now(),
    payload = CASE WHEN @status::text = 'failed' THEN payload ELSE NULL END
WHERE id = @id;

-- name: FailExtensionDeliveryAttempt :exec
UPDATE extension_deliveries SET attempts = attempts + 1, error = @error WHERE id = @id;

-- name: DeleteOldExtensionDeliveries :execrows
DELETE FROM extension_deliveries WHERE received_at < now() - interval '30 days';

-- name: GetExtensionRecord :one
SELECT * FROM extension_records WHERE connection_id = @connection_id AND kind = @kind AND external_id = @external_id;

-- name: UpsertExtensionRecord :exec
INSERT INTO extension_records (connection_id, kind, external_id, data)
VALUES (@connection_id, @kind, @external_id, @data)
ON CONFLICT (connection_id, kind, external_id) DO UPDATE SET data = excluded.data, updated_at = now();

-- name: ExtensionDeliveryStats :one
-- The last day's webhooks of a connection (the panel's health card).
SELECT count(*) FILTER (WHERE status = 'processed')::bigint AS processed,
       count(*) FILTER (WHERE status = 'failed')::bigint AS failed,
       coalesce(max(received_at), 'epoch'::timestamptz)::timestamptz AS last_received_at
FROM extension_deliveries
WHERE connection_id = @connection_id AND received_at > now() - interval '1 day';

-- name: ConnectionTenants :many
-- The workspaces with connections (the extensions service's minute tick).
SELECT t::uuid AS tenant_id FROM extension_connection_tenants() AS t;

-- name: ListRemovingExtensionConnections :many
-- Connections whose clean-up did not finish (the tick queues it again, and
-- deletes them after two days whatever the third party answers).
SELECT * FROM extension_connections WHERE status = 'removing' AND extension_key <> 'clickfix' AND updated_at < now() - interval '1 hour' ORDER BY updated_at LIMIT 100;

-- name: DeleteStaleRemovingExtensionConnections :execrows
DELETE FROM extension_connections WHERE status = 'removing' AND extension_key <> 'clickfix' AND updated_at < now() - interval '2 days';

-- name: TouchExtensionConnection :exec
UPDATE extension_connections SET updated_at = now() WHERE id = @id;
