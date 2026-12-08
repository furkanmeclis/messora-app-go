-- Self-service account deletion (internal/modules/privacy, account*.go).
-- The account is global: the API reads and writes these rows with the
-- platform role, the erasure runs on the system pool.

-- name: InsertAccountDeletion :one
INSERT INTO account_deletions (user_id, email, name, locale, reason, client, requested_ip, requested_user_agent,
    workspaces, scheduled_for)
VALUES (@user_id, @email, @name, @locale, @reason, @client, sqlc.narg(requested_ip), @requested_user_agent,
    @workspaces, @scheduled_for)
RETURNING *;

-- name: SetAccountDeletionWorkspaces :exec
UPDATE account_deletions SET workspaces = @workspaces, updated_at = now() WHERE id = @id;

-- name: OpenAccountDeletion :one
SELECT * FROM account_deletions WHERE user_id = @user_id AND status IN ('scheduled', 'running');

-- name: LatestAccountDeletion :one
SELECT * FROM account_deletions WHERE user_id = @user_id ORDER BY created_at DESC, id DESC LIMIT 1;

-- name: CancelAccountDeletion :one
UPDATE account_deletions SET status = 'cancelled', cancelled_at = now(), cancelled_by = @cancelled_by, updated_at = now()
WHERE user_id = @user_id AND status = 'scheduled'
RETURNING *;

-- name: CancelAccountDeletionRequests :many
-- The company deletions requested with the account deletion.
UPDATE data_requests SET status = 'cancelled', cancelled_at = now(), updated_at = now()
WHERE account_deletion_id = @account_deletion_id AND status = 'cooling_off'
RETURNING *;

-- name: DueAccountDeletions :many
SELECT * FROM account_deletions WHERE status = 'scheduled' AND scheduled_for <= @now ORDER BY scheduled_for LIMIT 50;

-- name: StaleAccountDeletions :many
-- Erasures that started and never finished (the worker stopped).
SELECT * FROM account_deletions WHERE status = 'running' AND started_at < @before ORDER BY started_at LIMIT 50;

-- name: ClaimAccountDeletion :one
UPDATE account_deletions SET status = 'running', started_at = now(), attempts = attempts + 1, updated_at = now()
WHERE id = @id AND (status = 'scheduled' OR (status = 'running' AND started_at < @stale_before))
RETURNING *;

-- name: CompleteAccountDeletion :one
-- The record keeps the former account ID only.
UPDATE account_deletions SET status = 'completed', completed_at = now(), email = NULL, name = '', requested_ip = NULL,
    requested_user_agent = '', reason = '', error = '', updated_at = now()
WHERE id = @id
RETURNING *;

-- name: FailAccountDeletion :one
UPDATE account_deletions SET status = @status, error = @error, updated_at = now()
WHERE id = @id AND status = 'running'
RETURNING *;

-- name: PlatformListAccountDeletions :many
SELECT * FROM account_deletions
WHERE (sqlc.narg(status)::text IS NULL OR status = sqlc.narg(status)::text)
ORDER BY created_at DESC, id DESC
LIMIT 500;

-- name: AccountDeletionMemberships :many
-- The person's workspaces (not deleted ones) with what the rules need:
-- the person's role and the other active owners and members.
SELECT m.tenant_id, t.name AS tenant_name, t.slug AS tenant_slug, r.key AS role_key,
    (SELECT count(*) FROM tenant_memberships o JOIN roles orl ON orl.id = o.role_id JOIN users ou ON ou.id = o.user_id
     WHERE o.tenant_id = m.tenant_id AND o.user_id <> m.user_id AND o.status = 'active' AND ou.status = 'active'
       AND orl.key = 'owner')::int AS other_owners
FROM tenant_memberships m
JOIN tenants t ON t.id = m.tenant_id
JOIN roles r ON r.id = m.role_id
WHERE m.user_id = @user_id AND t.status <> 'deleted' AND m.status = 'active'
ORDER BY t.name, t.id;

-- name: AccountDeletionCandidates :many
-- Who can take over a workspace: its other active members.
SELECT m.tenant_id, u.id, u.name, u.email
FROM tenant_memberships m
JOIN users u ON u.id = m.user_id
WHERE m.tenant_id = ANY(@tenant_ids::uuid[]) AND m.user_id <> @user_id AND m.status = 'active' AND u.status = 'active'
ORDER BY u.name, u.id;

-- name: MakeWorkspaceOwner :execrows
UPDATE tenant_memberships SET role_id = (SELECT id FROM roles WHERE key = 'owner'), updated_at = now()
WHERE tenant_id = @tenant_id AND user_id = @user_id AND status = 'active';
