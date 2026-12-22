-- The company's approval requests and "always allow" policies
-- (internal/modules/approvals).

-- name: InsertApprovalRequest :one
INSERT INTO approval_requests (action_type, requester_id, requester_role, payload, summary)
VALUES (@action_type, sqlc.narg(requester_id), @requester_role, @payload, @summary)
RETURNING *;

-- name: GetApprovalRequest :one
SELECT * FROM approval_requests WHERE id = @id;

-- name: GetApprovalRequestForUpdate :one
SELECT * FROM approval_requests WHERE id = @id FOR UPDATE;

-- name: ListApprovalRequests :many
-- Newest first, keyset on (created_at, id); status and requester narrow it.
SELECT * FROM approval_requests
WHERE (sqlc.narg(status)::text IS NULL OR status = sqlc.narg(status))
  AND (sqlc.narg(requester_id)::uuid IS NULL OR requester_id = sqlc.narg(requester_id))
  AND (sqlc.narg(before_created_at)::timestamptz IS NULL
       OR (created_at, id) < (sqlc.narg(before_created_at)::timestamptz, sqlc.narg(before_id)::uuid))
ORDER BY created_at DESC, id DESC
LIMIT @lim;

-- name: CountPendingApprovalRequests :one
SELECT count(*) FROM approval_requests WHERE status = 'pending';

-- name: DecideApprovalRequest :one
-- Records the decision of a pending request (approved or rejected).
UPDATE approval_requests SET status = @status, decided_by = sqlc.narg(decided_by), decided_at = now(),
    reason = sqlc.narg(reason), updated_at = now()
WHERE id = @id AND status = 'pending'
RETURNING *;

-- name: SetApprovalRequestResult :one
-- The outcome of an approved request's action (status failed on an error).
UPDATE approval_requests SET status = @status, result = @result, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: CancelApprovalRequest :one
UPDATE approval_requests SET status = 'cancelled', updated_at = now()
WHERE id = @id AND status = 'pending' AND requester_id = @requester_id
RETURNING *;

-- name: ListApprovalPolicies :many
SELECT * FROM approval_policies
WHERE (sqlc.narg(action_type)::text IS NULL OR action_type = sqlc.narg(action_type))
ORDER BY created_at, id;

-- name: GetApprovalPolicy :one
SELECT * FROM approval_policies WHERE id = @id;

-- name: InsertApprovalPolicy :one
INSERT INTO approval_policies (action_type, subject_type, user_id, role_key, created_by)
VALUES (@action_type, @subject_type, sqlc.narg(user_id), sqlc.narg(role_key), sqlc.narg(created_by))
RETURNING *;

-- name: DeleteApprovalPolicy :execrows
DELETE FROM approval_policies WHERE id = @id;

-- name: ApprovalPolicyMatches :one
SELECT EXISTS (
    SELECT 1 FROM approval_policies
    WHERE action_type = @action_type
      AND (user_id = sqlc.narg(user_id) OR role_key = sqlc.narg(role_key))
)::bool;
