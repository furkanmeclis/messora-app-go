-- Ended workspaces whose data is to be deleted (docs/PURGE.md).

-- name: GetWorkspaceDeletion :one
SELECT * FROM workspace_deletions WHERE tenant_id = app_tenant_id();

-- name: SaveWorkspaceDeletion :exec
-- The first warning of an end; a row of an earlier end is replaced.
INSERT INTO workspace_deletions (reason, ended_at, read_only_since, delete_after, warned_at)
VALUES (@reason, @ended_at, @read_only_since, @delete_after, @warned_at)
ON CONFLICT (tenant_id) DO UPDATE SET reason = excluded.reason, ended_at = excluded.ended_at, read_only_since = excluded.read_only_since,
    delete_after = excluded.delete_after, warned_at = excluded.warned_at, reminded_at = NULL;

-- name: PostponeWorkspaceDeletion :exec
UPDATE workspace_deletions SET delete_after = @delete_after, reminded_at = NULL WHERE tenant_id = app_tenant_id();

-- name: MarkWorkspaceDeletionReminded :exec
UPDATE workspace_deletions SET reminded_at = @reminded_at WHERE tenant_id = app_tenant_id();

-- name: CancelWorkspaceDeletion :execrows
DELETE FROM workspace_deletions WHERE tenant_id = app_tenant_id();

-- name: ListWorkspaceDeletions :many
-- Every ended workspace that was warned, the next one first, with its last
-- approved deletion that did not finish.
SELECT d.tenant_id, d.reason, d.ended_at, d.delete_after, d.warned_at, d.reminded_at, t.name, t.slug,
    (d.delete_after <= @now::timestamptz)::boolean AS due,
    (EXISTS (SELECT 1 FROM invoices i WHERE i.tenant_id = d.tenant_id)
        OR EXISTS (SELECT 1 FROM billing_payments p WHERE p.tenant_id = d.tenant_id)
        OR EXISTS (SELECT 1 FROM contract_acceptances c WHERE c.tenant_id = d.tenant_id))::boolean AS keeps_records,
    coalesce((SELECT r.status FROM purge_runs r WHERE r.target_id = d.tenant_id AND r.ended AND r.execute ORDER BY r.id DESC LIMIT 1), '')::text AS run_status
FROM workspace_deletions d
JOIN tenants t ON t.id = d.tenant_id
JOIN subscriptions s ON s.tenant_id = d.tenant_id
WHERE t.status IN ('active', 'deleted') AND t.subscription_status IN ('read_only', 'canceled') AND s.read_only_since = d.read_only_since
ORDER BY d.delete_after, d.tenant_id
LIMIT 500;

-- name: EndedWorkspaceDue :one
-- Whether the workspace can be deleted now: it was warned about this end,
-- its date passed and nothing was bought since ('deleted' is an approved
-- deletion that did not finish).
SELECT EXISTS (SELECT 1 FROM workspace_deletions d
    JOIN tenants t ON t.id = d.tenant_id
    JOIN subscriptions s ON s.tenant_id = d.tenant_id
    WHERE d.tenant_id = @tenant_id AND d.delete_after <= @now::timestamptz AND t.status IN ('active', 'deleted')
      AND t.subscription_status IN ('read_only', 'canceled') AND s.read_only_since = d.read_only_since)::boolean AS due;
