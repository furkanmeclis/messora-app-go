-- İYS exemptions (docs/IYS.md): written by the platform admin
-- (messora_platform), read by the app.

-- name: IsIysExempt :one
SELECT EXISTS (SELECT 1 FROM iys_exemptions WHERE tenant_id = @tenant_id);

-- name: ListIysExemptions :many
SELECT e.tenant_id, e.reason, e.created_by, e.created_at,
       t.name AS tenant_name, t.slug AS tenant_slug,
       coalesce(u.name, '')::text AS created_by_name
FROM iys_exemptions e
JOIN tenants t ON t.id = e.tenant_id
LEFT JOIN users u ON u.id = e.created_by
ORDER BY e.created_at DESC
LIMIT 1000;

-- name: CountIysExemptions :one
SELECT count(*)::bigint FROM iys_exemptions;

-- name: InsertIysExemption :one
INSERT INTO iys_exemptions (tenant_id, reason, created_by)
VALUES (@tenant_id, @reason, sqlc.narg(created_by))
ON CONFLICT (tenant_id) DO UPDATE SET reason = EXCLUDED.reason, created_by = EXCLUDED.created_by
RETURNING *;

-- name: DeleteIysExemption :execrows
DELETE FROM iys_exemptions WHERE tenant_id = @tenant_id;
