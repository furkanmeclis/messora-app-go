-- What integrations with people, options and a contact card store
-- (migration 00402, docs/EXTENSIONS.md §13.8).

-- name: GetPendingExtensionConnect :one
SELECT * FROM extension_connections
WHERE connect_state_hash = @connect_state_hash AND status = 'pending' AND connect_expires_at > now();

-- name: DeleteExtensionCredential :exec
DELETE FROM extension_credentials WHERE connection_id = @connection_id AND field = @field;

-- name: SetExtensionConnectionReturn :exec
UPDATE extension_connections SET return_url = @return_url WHERE id = @id;

-- name: TenantName :one
SELECT name FROM tenants WHERE id = app_tenant_id();

-- name: InsertConnectionApiKey :one
-- A key made for a connection (never with campaigns.start, also a CHECK).
INSERT INTO api_keys (name, prefix, key_hash, scopes, created_by, connection_id)
VALUES (@name, @prefix, @key_hash, @scopes, sqlc.narg(created_by), @connection_id::uuid)
RETURNING *;

-- name: ListConnectionApiKeys :many
SELECT * FROM api_keys WHERE connection_id = @connection_id::uuid ORDER BY created_at DESC;

-- name: RevokeConnectionApiKeys :execrows
UPDATE api_keys SET revoked_at = now() WHERE connection_id = @connection_id::uuid AND revoked_at IS NULL;

-- name: DeleteConnectionWebhookEndpoints :execrows
DELETE FROM webhook_endpoints WHERE connection_id = @connection_id::uuid;

-- name: InsertExtensionOperation :one
INSERT INTO extension_operations (id, connection_id, kind, action, source, user_id, contact_id, run_id, step_id, params, event)
VALUES (@id, @connection_id, @kind, @action, @source, sqlc.narg(user_id), sqlc.narg(contact_id), sqlc.narg(run_id), @step_id, @params, @event)
RETURNING *;

-- name: InsertExtensionRefresh :one
-- A refresh of a contact's record, unless one is waiting already (no row).
INSERT INTO extension_operations (connection_id, kind, source, contact_id)
SELECT @connection_id::uuid, 'refresh', 'system', @contact_id::uuid
WHERE NOT EXISTS (SELECT 1 FROM extension_operations o WHERE o.connection_id = @connection_id::uuid
    AND o.contact_id = @contact_id::uuid AND o.kind = 'refresh' AND o.status = 'pending' AND o.queued_at > now() - interval '1 minute')
RETURNING *;

-- name: PendingExtensionRefresh :one
SELECT id FROM extension_operations
WHERE connection_id = @connection_id AND contact_id = @contact_id::uuid AND kind = 'refresh' AND status = 'pending'
ORDER BY id DESC LIMIT 1;

-- name: GetExtensionOperation :one
SELECT * FROM extension_operations WHERE id = @id;

-- name: ExtensionOperationWaits :one
-- An earlier piece of work for the same contact is not finished: they are
-- done in order (a customer is created before the note on it).
SELECT EXISTS (SELECT 1 FROM extension_operations p JOIN extension_operations o ON o.id = @id
    WHERE p.connection_id = o.connection_id AND p.contact_id = o.contact_id AND p.status = 'pending' AND p.id < o.id
      AND p.kind = 'action' AND p.queued_at > now() - interval '2 minutes')::bool AS waits;

-- name: AttemptExtensionOperation :exec
UPDATE extension_operations SET attempts = attempts + 1, error_code = @error_code, error = @error WHERE id = @id AND status = 'pending';

-- name: FinishExtensionOperation :exec
-- What the work needed is not kept once it is done.
UPDATE extension_operations
SET status = @status, error_code = @error_code, error = @error, attempts = attempts + 1, finished_at = now(),
    params = CASE WHEN @status::text = 'done' THEN '{}'::jsonb ELSE params END,
    event = CASE WHEN @status::text = 'done' THEN '{}'::jsonb ELSE event END
WHERE id = @id AND status = 'pending';

-- name: RetryExtensionOperation :one
-- By hand, after a failure. A refusal is asked again under a new
-- idempotency key; after an unclear end the key stays, so nothing is done
-- twice.
UPDATE extension_operations
SET status = 'pending', queued_at = now(), finished_at = NULL,
    retry_seq = retry_seq + CASE WHEN error_code IN ('unreachable', 'remote_error', 'rate_limited') THEN 0 ELSE 1 END
WHERE id = @id AND status = 'failed'
RETURNING *;

-- name: RetryExtensionDelivery :one
UPDATE extension_deliveries SET status = 'received', processed_at = NULL
WHERE id = @id AND status = 'failed' AND payload IS NOT NULL
RETURNING *;

-- name: ListExtensionLog :many
-- What went out (operations) and came in (webhooks) of an extension's
-- connections, newest first. Refreshes are listed only when they failed.
SELECT l.id, l.direction, l.connection_id, l.kind, l.name, l.source, l.status, l.attempts, l.error_code, l.error,
       l.contact_id, l.created_at, l.finished_at, l.retryable, l.user_id,
       coalesce(nullif(c.name, ''), c.profile_name, '')::text AS contact_name, coalesce(u.name, '')::text AS user_name
FROM (
    SELECT o.id, 'out'::text AS direction, o.connection_id, o.kind, o.action AS name, o.source, o.status, o.attempts, o.error_code, o.error,
           o.contact_id, o.created_at, o.finished_at, (o.status = 'failed')::bool AS retryable, o.user_id
    FROM extension_operations o
    WHERE o.kind = 'action' OR o.status = 'failed'
    UNION ALL
    SELECT d.id, 'in'::text, d.connection_id, 'event'::text, d.topic, 'system'::text,
           CASE d.status WHEN 'received' THEN 'pending' WHEN 'processed' THEN 'done' ELSE d.status END,
           d.attempts, ''::text, d.error, NULL::uuid, d.received_at, d.processed_at,
           (d.status = 'failed' AND d.payload IS NOT NULL)::bool, NULL::uuid
    FROM extension_deliveries d
) l
JOIN extension_connections conn ON conn.id = l.connection_id AND conn.extension_key = @extension_key AND conn.status <> 'removing'
LEFT JOIN contacts c ON c.id = l.contact_id
LEFT JOIN users u ON u.id = l.user_id
WHERE (sqlc.narg(status)::text IS NULL OR l.status = sqlc.narg(status)::text)
  AND (sqlc.narg(direction)::text IS NULL OR l.direction = sqlc.narg(direction)::text)
  AND (sqlc.narg(before)::uuid IS NULL OR l.id < sqlc.narg(before)::uuid)
ORDER BY l.id DESC
LIMIT @max;

-- name: CountFailedExtensionWork :one
SELECT ((SELECT count(*) FROM extension_operations o WHERE o.connection_id = @connection_id AND o.status = 'failed')
      + (SELECT count(*) FROM extension_deliveries d WHERE d.connection_id = @connection_id AND d.status = 'failed'))::bigint AS failed;

-- name: DeleteOldExtensionOperations :execrows
DELETE FROM extension_operations WHERE tenant_id = app_tenant_id()
  AND (created_at < now() - interval '30 days' OR (kind = 'refresh' AND status = 'done' AND created_at < now() - interval '1 day'));

-- name: FailLostExtensionOperations :execrows
-- Work whose task is gone (given up by the queue): it can be retried by hand.
UPDATE extension_operations SET status = 'failed', finished_at = now(),
    error_code = CASE WHEN error_code = '' THEN 'unreachable' ELSE error_code END
WHERE status = 'pending' AND queued_at < now() - interval '2 days';

-- name: UpsertExtensionContact :one
-- previous_person: who looked after the contact before this copy.
WITH old AS (SELECT e.person_id FROM extension_contacts e WHERE e.connection_id = @connection_id AND e.contact_id = @contact_id)
INSERT INTO extension_contacts (connection_id, contact_id, external_id, external_url, person_id, ambiguous, card)
VALUES (@connection_id, @contact_id, @external_id, @external_url, @person_id, @ambiguous, @card)
ON CONFLICT (connection_id, contact_id) DO UPDATE SET external_id = excluded.external_id, external_url = excluded.external_url,
    person_id = excluded.person_id, ambiguous = excluded.ambiguous, card = excluded.card, synced_at = now()
RETURNING coalesce((SELECT person_id FROM old), '')::text AS previous_person;

-- name: GetExtensionContact :one
SELECT * FROM extension_contacts WHERE connection_id = @connection_id AND contact_id = @contact_id;

-- name: ExtensionContactByExternal :one
SELECT * FROM extension_contacts WHERE connection_id = @connection_id AND external_id = @external_id::text
ORDER BY synced_at DESC LIMIT 1;

-- name: UpsertExtensionOptions :exec
INSERT INTO extension_options (connection_id, source, options) VALUES (@connection_id, @source, @options)
ON CONFLICT (connection_id, source) DO UPDATE SET options = excluded.options, synced_at = now();

-- name: ListExtensionOptions :many
SELECT * FROM extension_options WHERE connection_id = @connection_id ORDER BY source;

-- name: ListAllExtensionOptions :many
SELECT * FROM extension_options ORDER BY connection_id, source;

-- name: UpsertExtensionPerson :exec
-- Matched by the e-mail address of an active member until someone chooses.
INSERT INTO extension_people (connection_id, external_id, name, email, user_id)
VALUES (@connection_id, @external_id, @name, @email, (SELECT u.id FROM users u JOIN tenant_memberships m ON m.user_id = u.id
    WHERE @email::text <> '' AND lower(u.email::text) = lower(@email::text) AND u.status = 'active' AND m.status = 'active' AND m.tenant_id = app_tenant_id() LIMIT 1))
ON CONFLICT (connection_id, external_id) DO UPDATE SET name = excluded.name, email = excluded.email,
    user_id = CASE WHEN extension_people.manual THEN extension_people.user_id ELSE excluded.user_id END, updated_at = now();

-- name: KeepExtensionPeople :exec
DELETE FROM extension_people WHERE connection_id = @connection_id AND NOT (external_id = ANY (@external_ids::text[]));

-- name: ListExtensionPeople :many
SELECT p.*, coalesce(u.name, '')::text AS user_name FROM extension_people p LEFT JOIN users u ON u.id = p.user_id
WHERE p.connection_id = @connection_id ORDER BY lower(p.name), p.external_id;

-- name: GetExtensionPerson :one
SELECT * FROM extension_people WHERE connection_id = @connection_id AND external_id = @external_id;

-- name: SetExtensionPersonUser :one
-- manual false: matched by the e-mail address again.
UPDATE extension_people p SET manual = @manual, updated_at = now(),
    user_id = CASE WHEN @manual::bool THEN sqlc.narg(user_id)::uuid ELSE (SELECT u.id FROM users u JOIN tenant_memberships m ON m.user_id = u.id
        WHERE p.email <> '' AND lower(u.email::text) = lower(p.email) AND u.status = 'active' AND m.status = 'active' AND m.tenant_id = app_tenant_id() LIMIT 1) END
WHERE p.connection_id = @connection_id AND p.external_id = @external_id
RETURNING p.*;

-- name: ExtensionAssignee :one
-- The member who looks after a contact in a connected system, when the
-- extension's setting assign_representative is on.
SELECT p.user_id::uuid AS user_id
FROM extension_contacts e
JOIN extension_connections c ON c.id = e.connection_id AND c.status IN ('active', 'failing')
JOIN extension_installations i ON i.id = c.installation_id AND i.status = 'active' AND i.settings ->> 'assign_representative' = 'true'
JOIN extension_people p ON p.connection_id = e.connection_id AND p.external_id = e.person_id
WHERE e.contact_id = @contact_id AND e.person_id <> '' AND p.user_id IS NOT NULL
ORDER BY e.synced_at DESC LIMIT 1;

-- name: ListCardConnections :many
-- Connections that answer cards (the caller reads the manifests).
SELECT c.*, i.version FROM extension_connections c JOIN extension_installations i ON i.id = c.installation_id AND i.status = 'active'
WHERE c.status IN ('connecting', 'active', 'failing') ORDER BY c.created_at, c.id;

-- name: OpenConversationsOfContact :many
SELECT id, assignee_id FROM conversations WHERE contact_id = @contact_id AND status = 'open' ORDER BY id;

-- name: OnlyExtensionConnection :one
-- The connection an automation step means when it names none: that of an
-- extension that connects a single account.
SELECT c.* FROM extension_connections c
JOIN extension_installations i ON i.id = c.installation_id
JOIN extension_versions v ON v.key = i.extension_key AND v.version = i.version
WHERE c.extension_key = @extension_key AND c.status IN ('connecting', 'active', 'failing')
  AND coalesce((v.manifest #>> '{connection,multiple}')::bool, false) = false
ORDER BY c.created_at LIMIT 1;

-- name: ContactCardStates :many
-- When the card of each connection was asked for last and how it ended.
SELECT DISTINCT ON (o.connection_id) o.connection_id, o.status, o.error_code, o.finished_at, o.queued_at
FROM extension_operations o
WHERE o.contact_id = @contact_id::uuid AND o.kind = 'refresh'
ORDER BY o.connection_id, o.id DESC;

-- name: CountPendingExtensionOperations :one
SELECT count(*) FROM extension_operations WHERE id = ANY (@ids::uuid[]) AND status = 'pending';

-- name: ExtensionLogEntryConnection :one
SELECT c.id, c.extension_key FROM extension_connections c
WHERE c.id = coalesce((SELECT o.connection_id FROM extension_operations o WHERE o.id = @id), (SELECT d.connection_id FROM extension_deliveries d WHERE d.id = @id))
  AND c.status <> 'removing';
