-- Departments (internal/modules/departments): departments, members and
-- leads, the package's settings, the department and routing state of
-- conversations, the transfer log and read-only access grants.

-- name: CreateDepartment :one
INSERT INTO departments (name, code, description, assignment_mode, member_cap, business_hours, reopen_rule, reopen_days, ai_profile_id)
VALUES (@name, @code, @description, @assignment_mode, sqlc.narg(member_cap), sqlc.narg(business_hours), @reopen_rule, @reopen_days,
        sqlc.narg(ai_profile_id))
RETURNING *;

-- name: UpdateDepartment :one
-- Replaces every editable field (the service merges the request first).
UPDATE departments SET
    name            = @name,
    code            = @code,
    description     = @description,
    assignment_mode = @assignment_mode,
    member_cap      = sqlc.narg(member_cap),
    business_hours  = sqlc.narg(business_hours),
    reopen_rule     = @reopen_rule,
    reopen_days     = @reopen_days,
    ai_profile_id   = sqlc.narg(ai_profile_id),
    updated_at      = now()
WHERE id = @id
RETURNING *;

-- name: GetDepartment :one
SELECT * FROM departments WHERE id = @id;

-- name: GetDepartmentForUpdate :one
SELECT * FROM departments WHERE id = @id FOR UPDATE;

-- name: GetDepartmentByCode :one
SELECT * FROM departments WHERE code = @code;

-- name: ListDepartments :many
-- The default first, then by name; with their member counts.
SELECT d.*, (SELECT count(*) FROM department_members m WHERE m.department_id = d.id)::int AS member_count
FROM departments d
WHERE @include_archived::bool OR d.status = 'active'
ORDER BY d.is_default DESC, lower(d.name), d.id;

-- name: CountDepartmentMembers :one
SELECT count(*)::int FROM department_members WHERE department_id = @department_id;

-- name: ClearDefaultDepartment :exec
-- Run before SetDefaultDepartment in the same transaction (one default per
-- workspace; the unique index is checked row by row).
UPDATE departments SET is_default = false, updated_at = now() WHERE is_default AND id <> @id;

-- name: SetDefaultDepartment :one
UPDATE departments SET is_default = true, updated_at = now()
WHERE id = @id AND status = 'active'
RETURNING *;

-- name: GetDefaultDepartment :one
SELECT * FROM departments WHERE is_default;

-- name: ArchiveDepartment :one
-- The default department is never archived (another becomes default
-- first).
UPDATE departments SET status = 'archived', archived_at = now(), updated_at = now()
WHERE id = @id AND status = 'active' AND NOT is_default
RETURNING *;

-- name: RestoreDepartment :one
UPDATE departments SET status = 'active', archived_at = NULL, updated_at = now()
WHERE id = @id AND status = 'archived'
RETURNING *;

-- name: DeleteDepartmentIfUnused :execrows
-- Only a department that never held anything goes for good: no
-- conversation, transfer or message names it (D19).
DELETE FROM departments d
WHERE d.id = @id
  AND NOT EXISTS (SELECT 1 FROM conversations c WHERE c.department_id = d.id)
  AND NOT EXISTS (SELECT 1 FROM conversation_transfers t WHERE t.from_department_id = d.id OR t.to_department_id = d.id)
  AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.department_id = d.id)
  AND NOT EXISTS (SELECT 1 FROM conversation_access_grants g WHERE g.department_id = d.id)
  AND NOT EXISTS (SELECT 1 FROM tickets k WHERE k.department_id = d.id);

-- name: ReplaceDepartmentMembers :exec
-- The department's members become exactly @members, a JSON array of
-- {"user_id", "role"}: members not listed leave, listed ones join or keep
-- and change their role.
WITH wanted AS (
    SELECT (e.value ->> 'user_id')::uuid AS user_id, e.value ->> 'role' AS role
    FROM jsonb_array_elements(@members::jsonb) AS e
), gone AS (
    DELETE FROM department_members m
    WHERE m.department_id = @department_id AND m.user_id NOT IN (SELECT w.user_id FROM wanted w)
)
INSERT INTO department_members (department_id, user_id, role)
SELECT @department_id, w.user_id, w.role FROM wanted w
ON CONFLICT (department_id, user_id) DO UPDATE SET role = EXCLUDED.role;

-- name: ListDepartmentMembers :many
SELECT m.user_id, m.role, m.created_at, u.name, u.email
FROM department_members m JOIN users u ON u.id = m.user_id
WHERE m.department_id = @department_id
ORDER BY m.role, lower(u.name), m.user_id;

-- name: ListDepartmentMemberCandidates :many
-- The workspace's active members that are not in the department yet.
SELECT u.id AS user_id, u.name
FROM tenant_memberships t JOIN users u ON u.id = t.user_id
WHERE t.status = 'active'
  AND NOT EXISTS (SELECT 1 FROM department_members m WHERE m.department_id = @department_id AND m.user_id = t.user_id)
ORDER BY lower(u.name), u.id;

-- name: ListUserDepartmentIDs :one
-- The active departments the user is a member of (any role).
SELECT coalesce(array_agg(m.department_id ORDER BY m.department_id), '{}')::uuid[]
FROM department_members m JOIN departments d ON d.id = m.department_id
WHERE m.user_id = @user_id AND d.status = 'active';

-- name: ListUserDepartmentRoles :many
-- The user's memberships of active departments, with their role.
SELECT m.department_id, m.role FROM department_members m JOIN departments d ON d.id = m.department_id
WHERE m.user_id = @user_id AND d.status = 'active';

-- name: IsDepartmentLead :one
SELECT EXISTS (SELECT 1 FROM department_members WHERE department_id = @department_id AND user_id = @user_id AND role = 'lead')::bool;

-- name: IsDepartmentMember :one
SELECT EXISTS (SELECT 1 FROM department_members WHERE department_id = @department_id AND user_id = @user_id)::bool;

-- name: PreferredDepartmentOfMember :one
-- An active department of a member: the given one if it is theirs, else
-- the one they joined first.
SELECT d.id FROM department_members m JOIN departments d ON d.id = m.department_id
WHERE m.user_id = @user_id AND d.status = 'active'
ORDER BY (d.id = @preferred_id) DESC, m.created_at, d.id
LIMIT 1;

-- name: UserIsAnyLead :one
SELECT EXISTS (
    SELECT 1 FROM department_members m JOIN departments d ON d.id = m.department_id
    WHERE m.user_id = @user_id AND m.role = 'lead' AND d.status = 'active'
)::bool;

-- name: GetDepartmentSettings :one
SELECT transfer_visibility, ai_threshold::float8 AS ai_threshold, setup_completed_at, ai_reply_choice, updated_at
FROM department_settings;

-- name: UpsertDepartmentSettings :one
INSERT INTO department_settings (transfer_visibility, ai_threshold, setup_completed_at, ai_reply_choice)
VALUES (@transfer_visibility, @ai_threshold::float8, sqlc.narg(setup_completed_at), sqlc.narg(ai_reply_choice))
ON CONFLICT (tenant_id) DO UPDATE SET
    transfer_visibility = EXCLUDED.transfer_visibility,
    ai_threshold        = EXCLUDED.ai_threshold,
    setup_completed_at  = EXCLUDED.setup_completed_at,
    ai_reply_choice     = EXCLUDED.ai_reply_choice,
    updated_at          = now()
RETURNING transfer_visibility, ai_threshold::float8 AS ai_threshold, setup_completed_at, ai_reply_choice, updated_at;

-- name: SetConversationDepartment :one
-- Places the conversation (routed_at when placed).
UPDATE conversations SET
    department_id  = sqlc.narg(department_id),
    routing_state  = @routing_state,
    routing_reason = sqlc.narg(routing_reason),
    routed_at      = CASE WHEN @routing_state = 'placed' THEN now() ELSE routed_at END,
    updated_at     = now()
WHERE id = @id
RETURNING *;

-- name: StartConversationRouting :one
UPDATE conversations SET routing_state = 'pending', routing_started_at = now(), routing_resumed_at = NULL, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: MarkRoutingResumed :one
-- The reply cap let the held messages go on (still pending).
UPDATE conversations SET routing_resumed_at = now()
WHERE id = @id AND routing_state = 'pending' AND routing_resumed_at IS NULL
RETURNING *;

-- name: InsertConversationTransfer :one
INSERT INTO conversation_transfers (conversation_id, contact_id, kind, from_department_id, to_department_id, reason, actor_type,
    actor_id, note, result, error_code, detail)
VALUES (@conversation_id, @contact_id, @kind, sqlc.narg(from_department_id), sqlc.narg(to_department_id), @reason, @actor_type,
    sqlc.narg(actor_id), sqlc.narg(note), @result, sqlc.narg(error_code), @detail)
RETURNING *;

-- name: ListConversationTransfers :many
SELECT * FROM conversation_transfers WHERE conversation_id = @conversation_id ORDER BY created_at, id;

-- name: ListContactDepartmentHistory :many
-- The departments a contact's conversations went to, newest first.
SELECT t.to_department_id, d.code, d.name, t.kind, t.reason, t.created_at
FROM conversation_transfers t JOIN departments d ON d.id = t.to_department_id
WHERE t.contact_id = @contact_id AND t.result = 'done'
ORDER BY t.created_at DESC, t.id DESC
LIMIT @lim;

-- name: InsertAccessGrant :one
INSERT INTO conversation_access_grants (conversation_id, user_id, department_id, transfer_id)
VALUES (@conversation_id, sqlc.narg(user_id), sqlc.narg(department_id), @transfer_id)
RETURNING *;

-- name: RevokeAccessGrants :execrows
UPDATE conversation_access_grants SET revoked_at = now()
WHERE conversation_id = @conversation_id AND revoked_at IS NULL;

-- name: HasLiveAccessGrant :one
SELECT EXISTS (
    SELECT 1 FROM conversation_access_grants g
    WHERE g.conversation_id = @conversation_id AND g.revoked_at IS NULL
      AND (g.user_id = @user_id OR g.department_id = ANY (@department_ids::uuid[]))
)::bool;

-- name: ListGrantUserIDs :one
-- Who holds live read-only access: users of user grants and the members
-- of department grants.
SELECT coalesce(array_agg(DISTINCT x.user_id), '{}')::uuid[] FROM (
    SELECT g.user_id FROM conversation_access_grants g
    WHERE g.conversation_id = @conversation_id AND g.revoked_at IS NULL AND g.user_id IS NOT NULL
    UNION
    SELECT m.user_id FROM conversation_access_grants g JOIN department_members m ON m.department_id = g.department_id
    WHERE g.conversation_id = @conversation_id AND g.revoked_at IS NULL
) x;

-- name: BackfillMessageDepartments :execrows
-- Messages of the conversation since a time take its department (those
-- that arrived while it was being routed).
UPDATE messages m SET department_id = c.department_id
FROM conversations c
WHERE c.id = @conversation_id AND m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id
  AND m.created_at >= @since AND m.department_id IS DISTINCT FROM c.department_id;

-- name: ListActiveMemberIDs :many
-- The users of user_ids that are active members of the workspace.
SELECT user_id FROM tenant_memberships WHERE user_id = ANY (@user_ids::uuid[]) AND status = 'active';

-- name: CountOpenDepartmentConversations :one
SELECT count(*)::int FROM conversations WHERE department_id = @department_id AND status = 'open';

-- name: SetConversationAIProfile :one
UPDATE conversations SET ai_profile_id = sqlc.narg(ai_profile_id), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: ListDepartmentLeadIDs :many
SELECT m.user_id FROM department_members m JOIN tenant_memberships t ON t.user_id = m.user_id AND t.status = 'active'
WHERE m.department_id = @department_id AND m.role = 'lead'
ORDER BY m.user_id;

-- name: LockConversationNoWait :one
-- The conversation for a transfer; another change holding it is a 409.
SELECT * FROM conversations WHERE id = @id FOR UPDATE NOWAIT;

-- name: ListConversationTransfersNamed :many
SELECT t.id, t.kind, t.from_department_id, fd.code AS from_code, fd.name AS from_name, t.to_department_id, td.code AS to_code,
    td.name AS to_name, t.reason, t.actor_type, t.actor_id, u.name AS actor_name, t.note, t.result, t.error_code, t.created_at
FROM conversation_transfers t
LEFT JOIN departments fd ON fd.id = t.from_department_id
LEFT JOIN departments td ON td.id = t.to_department_id
LEFT JOIN users u ON t.actor_type = 'user' AND u.id = t.actor_id
WHERE t.conversation_id = @conversation_id
ORDER BY t.created_at, t.id;

-- name: AssignCandidates :many
-- A department's members for automatic assignment: their status, their
-- open conversations in it and those not waiting on the customer (the
-- last message is the customer's), by user id.
SELECT m.user_id, coalesce(ms.status, 'offline')::text AS status,
    (SELECT count(*) FROM conversations c WHERE c.department_id = m.department_id AND c.assignee_id = m.user_id
        AND c.status = 'open')::bigint AS open_count,
    (SELECT count(*) FROM conversations c WHERE c.department_id = m.department_id AND c.assignee_id = m.user_id
        AND c.status = 'open' AND c.last_inbound_at IS NOT NULL AND c.last_inbound_at >= c.last_message_at)::bigint AS busy_count
FROM department_members m LEFT JOIN member_status ms ON ms.user_id = m.user_id
WHERE m.department_id = @department_id
ORDER BY m.user_id;

-- name: SetDepartmentRRCursor :exec
UPDATE departments SET rr_cursor = @rr_cursor WHERE id = @id;

-- name: PooledConversations :many
-- A department's open conversations nobody has, oldest first.
SELECT id FROM conversations
WHERE department_id = @department_id AND status = 'open' AND assignee_id IS NULL AND routing_state = 'placed'
ORDER BY created_at, id
LIMIT @max;

-- name: DepartmentsByCodes :many
-- Departments (active) named by their codes (department mentions).
SELECT id, code, name FROM departments WHERE code = ANY (@codes::text[]) AND status = 'active' ORDER BY code;

-- name: InsertNoteMention :exec
INSERT INTO note_mentions (note_kind, note_id, user_id, department_id) VALUES (@note_kind, @note_id, sqlc.narg(user_id), sqlc.narg(department_id));

-- name: DepartmentMemberIDs :one
SELECT coalesce(array_agg(user_id ORDER BY user_id), '{}')::uuid[] FROM department_members WHERE department_id = @department_id;

-- name: OpenConversationsOfDepartment :many
-- The open conversations of a department being archived, locked.
SELECT * FROM conversations WHERE department_id = @department_id AND status = 'open' ORDER BY id FOR UPDATE;

-- name: MoveConversationToDepartment :one
UPDATE conversations SET department_id = @department_id, routing_state = 'placed', routing_reason = @routing_reason
WHERE id = @id
RETURNING *;

-- name: OpenTicketsOfDepartment :many
SELECT * FROM tickets WHERE department_id = @department_id AND status <> 'closed' ORDER BY id FOR UPDATE;

-- name: MoveTicketToDepartment :exec
UPDATE tickets SET department_id = @department_id, updated_at = now() WHERE id = @id;

-- name: MoveDepartmentRules :exec
-- The number and tag rules of an archived department name its successor.
WITH n AS (
    UPDATE department_number_rules nr SET department_id = @target_id::uuid WHERE nr.department_id = @department_id::uuid
)
UPDATE department_tag_rules tr SET department_id = @target_id::uuid WHERE tr.department_id = @department_id::uuid;
