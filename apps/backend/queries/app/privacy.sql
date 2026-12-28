-- Company data requests (internal/modules/privacy). The company reads and
-- writes its own requests (row-level security); the platform panel and the
-- scheduler read across companies with the platform role and scope their
-- writes to the request's company (SetTenantLocal).

-- name: InsertDataRequest :one
INSERT INTO data_requests (kind, status, note, requested_by, requester_email, requester_name, requester_locale,
    declarations, declaration_version, declared_ip, declared_user_agent, auto_approved, due_at, run_after, decided_at,
    account_deletion_id)
VALUES (@kind, @status, @note, @requested_by, @requester_email, @requester_name, @requester_locale,
    @declarations, @declaration_version, @declared_ip, @declared_user_agent, @auto_approved, @due_at,
    sqlc.narg(run_after), sqlc.narg(decided_at), sqlc.narg(account_deletion_id))
RETURNING *;

-- name: InsertDataRequestEvent :exec
INSERT INTO data_request_events (tenant_id, request_id, event, actor_kind, actor_id, actor_name, note)
VALUES (@tenant_id, @request_id, @event, @actor_kind, sqlc.narg(actor_id), @actor_name, @note);

-- name: ListDataRequests :many
SELECT * FROM data_requests ORDER BY created_at DESC, id DESC LIMIT 200;

-- name: GetDataRequest :one
SELECT * FROM data_requests WHERE id = @id;

-- name: ListDataRequestEvents :many
SELECT * FROM data_request_events WHERE request_id = ANY(@ids::uuid[]) ORDER BY created_at, id;

-- name: CancelDataRequest :one
UPDATE data_requests SET status = 'cancelled', cancelled_at = now(), updated_at = now()
WHERE id = @id AND status IN ('pending_approval', 'cooling_off')
RETURNING *;

-- name: CountDataRequestDownload :exec
UPDATE data_requests SET download_count = download_count + 1, updated_at = now() WHERE id = @id;

-- name: PlatformListDataRequests :many
SELECT sqlc.embed(r), t.name AS tenant_name, t.slug AS tenant_slug
FROM data_requests r
JOIN tenants t ON t.id = r.tenant_id
WHERE (sqlc.narg(status)::text IS NULL OR r.status = sqlc.narg(status)::text)
  AND (sqlc.narg(kind)::text IS NULL OR r.kind = sqlc.narg(kind)::text)
  AND (sqlc.narg(tenant_id)::uuid IS NULL OR r.tenant_id = sqlc.narg(tenant_id)::uuid)
ORDER BY r.created_at DESC, r.id DESC
LIMIT 500;

-- name: PlatformGetDataRequest :one
SELECT sqlc.embed(r), t.name AS tenant_name, t.slug AS tenant_slug
FROM data_requests r
JOIN tenants t ON t.id = r.tenant_id
WHERE r.id = @id;

-- name: DecideDataRequest :one
-- The platform's approval (status queued or cooling_off) or rejection.
UPDATE data_requests SET status = @status, decided_by = @decided_by, decided_at = now(), decision_reason = @decision_reason,
    run_after = sqlc.narg(run_after), updated_at = now()
WHERE id = @id AND status = 'pending_approval'
RETURNING *;

-- name: DueDataRequests :many
-- Requests whose job may start: approved exports and anonymizations or
-- deletions whose cooling-off period is over.
SELECT * FROM data_requests
WHERE status IN ('queued', 'cooling_off') AND (run_after IS NULL OR run_after <= @now)
ORDER BY run_after NULLS FIRST, created_at
LIMIT 100;

-- name: ClaimDataRequest :one
UPDATE data_requests SET status = 'running', started_at = now(), attempts = attempts + 1, error = '', updated_at = now()
WHERE id = @id AND status IN ('queued', 'cooling_off') AND (run_after IS NULL OR run_after <= @now)
RETURNING *;

-- name: FinishDataExport :one
UPDATE data_requests SET status = 'ready', file_key = @file_key, file_size = @file_size, password_enc = @password_enc,
    expires_at = @expires_at, completed_at = now(), updated_at = now()
WHERE id = @id AND status = 'running'
RETURNING *;

-- name: CompleteDataRequest :one
UPDATE data_requests SET status = 'completed', completed_at = now(), updated_at = now()
WHERE id = @id AND status = 'running'
RETURNING *;

-- name: FailDataRequest :one
UPDATE data_requests SET status = @status, error = @error, updated_at = now()
WHERE id = @id AND status = 'running'
RETURNING *;

-- name: StaleDataRequests :many
-- Jobs that did not finish (a worker stopped): retried or failed.
SELECT * FROM data_requests WHERE status = 'running' AND started_at < @before;

-- name: ExpiredDataExports :many
SELECT * FROM data_requests WHERE status = 'ready' AND expires_at <= @now;

-- name: ExpireDataExport :one
UPDATE data_requests SET status = 'expired', file_key = NULL, password_enc = NULL, updated_at = now()
WHERE id = @id AND status = 'ready'
RETURNING *;

-- name: DataRequestsToAlert :many
-- Open requests close to (or past) the legal deadline, not alerted yet.
SELECT sqlc.embed(r), t.name AS tenant_name
FROM data_requests r
JOIN tenants t ON t.id = r.tenant_id
WHERE r.status IN ('pending_approval', 'queued', 'running', 'cooling_off') AND r.due_at <= @before AND r.alerted_at IS NULL
ORDER BY r.due_at
LIMIT 100;

-- name: MarkDataRequestAlerted :exec
UPDATE data_requests SET alerted_at = now() WHERE id = @id;

-- name: InsertPurgeRun :one
INSERT INTO purge_runs (kind, execute, include_accounts, target_id, requested_by, ended)
VALUES (@kind, @execute, @include_accounts, @target_id, @requested_by, @ended)
RETURNING *;

-- name: GetPurgeRun :one
SELECT * FROM purge_runs WHERE id = $1;

-- name: PurgeTargetStatus :one
-- What a request to purge a company is checked against before the worker
-- takes it; confirm is what the admin types.
SELECT t.status, coalesce((SELECT d.hostname FROM tenant_domains d WHERE d.tenant_id = t.id AND d.is_primary), t.slug)::text AS confirm
FROM tenants t WHERE t.id = $1;

-- name: ClaimPurgeRun :one
UPDATE purge_runs SET status = 'running', started_at = now() WHERE id = $1 AND status = 'queued'
RETURNING *;

-- name: FinishPurgeRun :exec
UPDATE purge_runs SET status = @status, report = @report, error = @error, finished_at = now() WHERE id = @id;

-- name: QueuedPurgeRuns :many
SELECT id FROM purge_runs WHERE status = 'queued' ORDER BY created_at LIMIT 20;

-- name: FailLostPurgeRuns :execrows
UPDATE purge_runs SET status = 'failed', error = 'The job did not finish; start it again.', finished_at = now()
WHERE status = 'running' AND started_at < @before;

-- name: DeleteOldPurgeChecks :exec
-- A check names its target in the report; it is of no use after a day.
DELETE FROM purge_runs WHERE NOT execute AND created_at < @before;
