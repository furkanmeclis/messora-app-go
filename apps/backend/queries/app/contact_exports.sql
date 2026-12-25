-- ── One person's data (docs/OPERATIONS.md) ──────────────────────────────────

-- name: InsertContactExport :one
INSERT INTO contact_exports (contact_id, locale, requested_by) VALUES (@contact_id::uuid, @locale, @requested_by) RETURNING *;

-- name: GetContactExport :one
SELECT sqlc.embed(e), c.name AS contact_name, c.profile_name, c.phone_e164, u.name AS requested_by_name,
    (c.id IS NOT NULL)::bool AS contact_live -- not deleted and not in the trash
FROM contact_exports e LEFT JOIN contacts c ON c.id = e.contact_id LEFT JOIN users u ON u.id = e.requested_by
WHERE e.id = @id;

-- name: ListContactExports :many
SELECT sqlc.embed(e), c.name AS contact_name, c.profile_name, c.phone_e164, u.name AS requested_by_name,
    (c.id IS NOT NULL)::bool AS contact_live -- not deleted and not in the trash
FROM contact_exports e LEFT JOIN contacts c ON c.id = e.contact_id LEFT JOIN users u ON u.id = e.requested_by
ORDER BY e.id DESC LIMIT 50;

-- name: CountOpenContactExports :one
SELECT count(*) FROM contact_exports WHERE status IN ('queued', 'running');

-- name: ClaimContactExport :one
-- The key is kept from the start, so that the file of a run that stops
-- half-way is found and removed.
UPDATE contact_exports SET status = 'running', started_at = now(), file_key = coalesce(file_key, @file_key::text) WHERE id = @id AND status = 'queued' RETURNING *;

-- name: RequeueContactExport :exec
UPDATE contact_exports SET status = 'queued', started_at = NULL WHERE id = @id AND status = 'running';

-- name: FinishContactExport :execrows
-- Only while the contact still exists.
UPDATE contact_exports SET status = 'ready', file_size = @file_size::bigint, finished_at = now(), expires_at = @expires_at::timestamptz
WHERE id = @id AND status = 'running' AND contact_id IS NOT NULL;

-- name: FailContactExport :execrows
UPDATE contact_exports SET status = 'failed', finished_at = now() WHERE id = @id AND status IN ('queued', 'running');

-- name: CountContactExportDownload :exec
UPDATE contact_exports SET download_count = download_count + 1 WHERE id = @id;

-- name: LapsedContactExports :many
-- Files past their end, those of deleted contacts and of failed runs
-- (platform role).
SELECT * FROM contact_exports
WHERE (status = 'ready' AND (expires_at <= @now::timestamptz OR contact_id IS NULL))
   OR (status = 'failed' AND file_key IS NOT NULL) ORDER BY id LIMIT 200;

-- name: ExpireContactExport :execrows
UPDATE contact_exports SET status = CASE WHEN status = 'ready' THEN 'expired' ELSE status END, file_key = NULL
WHERE id = @id AND status IN ('ready', 'failed');

-- name: FailLostContactExports :execrows
-- Jobs that never finished (platform role).
UPDATE contact_exports SET status = 'failed', finished_at = now()
WHERE status IN ('queued', 'running') AND coalesce(started_at, created_at) < @before::timestamptz;
