-- name: GetMemberStatus :one
SELECT * FROM member_status WHERE user_id = @user_id;

-- name: LastMemberActivity :one
-- When the member was last seen in the panel or the app ('epoch': never).
SELECT greatest(
    coalesce((SELECT max(s.last_seen_at) FROM user_sessions s WHERE s.user_id = @user_id AND s.support_grant_id IS NULL), 'epoch'),
    coalesce((SELECT max(d.last_seen_at) FROM mobile_devices d WHERE d.user_id = @user_id), 'epoch'))::timestamptz;

-- name: CurrentMemberStatus :one
SELECT current_member_status(@user_id::uuid)::text;

-- name: UpsertMemberStatus :one
INSERT INTO member_status (user_id, status, back_at, auto, chosen, chosen_back_at)
VALUES (@user_id, @status, sqlc.narg(back_at), @auto, sqlc.narg(chosen), sqlc.narg(chosen_back_at))
ON CONFLICT (tenant_id, user_id) DO UPDATE SET status = excluded.status, back_at = excluded.back_at, auto = excluded.auto,
    chosen = excluded.chosen, chosen_back_at = excluded.chosen_back_at, updated_at = now()
RETURNING *;

-- name: CloseMemberStatusHistory :exec
UPDATE member_status_history SET ended_at = now() WHERE user_id = @user_id AND ended_at IS NULL;

-- name: OpenMemberStatusHistory :exec
INSERT INTO member_status_history (user_id, status) VALUES (@user_id, @status);

-- name: StaleMemberStatuses :many
-- Members shown as present whose newest panel or app activity is older
-- than @before (the presence sweep marks them offline).
SELECT ms.user_id FROM member_status ms
WHERE ms.status <> 'offline'
  AND NOT EXISTS (SELECT 1 FROM user_sessions s WHERE s.user_id = ms.user_id AND s.revoked_at IS NULL AND s.last_seen_at >= @before)
  AND NOT EXISTS (SELECT 1 FROM mobile_devices d WHERE d.user_id = ms.user_id AND d.last_seen_at >= @before)
ORDER BY ms.user_id;

-- name: DepartmentPresence :many
-- A department's members with their status and their open conversations
-- in it.
SELECT m.user_id, u.name, m.role, coalesce(ms.status, 'offline')::text AS status, ms.back_at,
    (SELECT count(*) FROM conversations c WHERE c.department_id = m.department_id AND c.assignee_id = m.user_id AND c.status = 'open')::int AS open_count
FROM department_members m JOIN users u ON u.id = m.user_id
LEFT JOIN member_status ms ON ms.user_id = m.user_id
WHERE m.department_id = @department_id
ORDER BY lower(u.name), m.user_id;

-- name: PresenceReport :many
-- Seconds each member spent in each status between @from_at and @until_at (only
-- the members in @user_ids, all when empty).
SELECT h.user_id, u.name, h.status,
    sum(extract(epoch FROM (least(coalesce(h.ended_at, now()), @until_at::timestamptz) - greatest(h.started_at, @from_at::timestamptz))))::bigint AS seconds
FROM member_status_history h JOIN users u ON u.id = h.user_id
WHERE h.started_at < @until_at::timestamptz AND coalesce(h.ended_at, now()) > @from_at::timestamptz
  AND (cardinality(@user_ids::uuid[]) = 0 OR h.user_id = ANY (@user_ids::uuid[]))
GROUP BY h.user_id, u.name, h.status
ORDER BY lower(u.name), h.user_id, h.status;

-- name: LedDepartmentMemberIDs :one
-- The members of the departments @user_id leads.
SELECT coalesce(array_agg(DISTINCT m.user_id), '{}')::uuid[] FROM department_members m
WHERE m.department_id IN (SELECT l.department_id FROM department_members l WHERE l.user_id = @user_id AND l.role = 'lead');
