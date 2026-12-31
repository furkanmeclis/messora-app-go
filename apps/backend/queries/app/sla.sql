-- name: ListSLAPolicies :many
SELECT * FROM sla_policies WHERE department_id = @department_id ORDER BY ticket_priority NULLS FIRST;

-- name: DeleteSLAPolicies :exec
DELETE FROM sla_policies WHERE department_id = @department_id;

-- name: InsertSLAPolicy :one
INSERT INTO sla_policies (department_id, ticket_priority, first_response_minutes, next_response_minutes, resolution_minutes,
    warn_before_minutes)
VALUES (@department_id, sqlc.narg(ticket_priority), sqlc.narg(first_response_minutes), sqlc.narg(next_response_minutes),
    sqlc.narg(resolution_minutes), @warn_before_minutes)
RETURNING *;

-- name: SLAPolicyFor :one
-- The department's policy for a ticket priority, else its conversation
-- policy (priority NULL also asks for the conversation policy).
SELECT * FROM sla_policies
WHERE department_id = @department_id AND (ticket_priority = sqlc.narg(ticket_priority) OR ticket_priority IS NULL)
ORDER BY ticket_priority NULLS LAST
LIMIT 1;

-- name: InsertSLAClock :one
INSERT INTO sla_clocks (subject_kind, subject_id, kind, department_id, target_minutes, warn_before_minutes, started_at,
    running_since, due_at)
VALUES (@subject_kind, @subject_id, @kind, @department_id, @target_minutes, @warn_before_minutes, @started_at, @started_at, @due_at)
RETURNING *;

-- name: ClocksOf :many
SELECT * FROM sla_clocks WHERE subject_kind = @subject_kind AND subject_id = @subject_id ORDER BY id;

-- name: SaveSLAClock :one
UPDATE sla_clocks SET
    state = @state, business_elapsed_seconds = @business_elapsed_seconds, running_since = sqlc.narg(running_since),
    due_at = sqlc.narg(due_at), warned_assignee_at = sqlc.narg(warned_assignee_at), warned_lead_at = sqlc.narg(warned_lead_at),
    met_at = sqlc.narg(met_at), breached_at = sqlc.narg(breached_at)
WHERE id = @id
RETURNING *;

-- name: RunningSLAClocks :many
-- Not of a conversation or ticket that was deleted, or is in the trash.
SELECT k.* FROM sla_clocks k WHERE k.state = 'running'
  AND (EXISTS (SELECT 1 FROM conversations c WHERE k.subject_kind = 'conversation' AND c.id = k.subject_id)
    OR EXISTS (SELECT 1 FROM tickets t WHERE k.subject_kind = 'ticket' AND t.id = k.subject_id))
ORDER BY k.due_at NULLS LAST LIMIT 1000;

-- name: ConversationClocksToPause :many
-- Running clocks of conversations that are closed now, with when they
-- closed.
SELECT k.*, c.closed_at AS conversation_closed_at FROM sla_clocks k JOIN conversations c ON c.id = k.subject_id
WHERE k.subject_kind = 'conversation' AND k.state = 'running' AND c.status = 'closed';

-- name: ConversationClocksToResume :many
-- Paused clocks of conversations that are open again.
SELECT k.* FROM sla_clocks k JOIN conversations c ON c.id = k.subject_id
WHERE k.subject_kind = 'conversation' AND k.state = 'paused' AND c.status = 'open';

-- name: InsertSLAEvent :exec
INSERT INTO sla_events (clock_id, kind, at, data) VALUES (@clock_id, @kind, @at, @data);

-- name: WindowsClosing :many
-- Open, assigned conversations whose customer's 24-hour window closes
-- within two hours and whose assignee was not told yet since the
-- customer's last message. With inbox, those whose customer waits for an
-- answer are left to the inbox's own warning (ClaimWindowsClosing).
SELECT * FROM conversations
WHERE status = 'open' AND assignee_id IS NOT NULL AND last_inbound_at IS NOT NULL
  AND last_inbound_at <= @closing_from AND last_inbound_at > @expired_before
  AND (window_warned_at IS NULL OR window_warned_at < last_inbound_at)
  AND NOT (@inbox::bool AND (waiting_since IS NOT NULL OR pending_handoff_id IS NOT NULL) AND no_reply_at IS NULL
       AND owner_type <> 'ai' AND routing_state <> 'pending')
LIMIT 500 FOR UPDATE SKIP LOCKED;

-- name: SetWindowWarned :exec
UPDATE conversations SET window_warned_at = @at WHERE id = @id;

-- name: SLABreachReport :many
-- Breached clocks per day (in the time zone), department and the
-- subject's current assignee.
SELECT to_char(k.breached_at AT TIME ZONE @time_zone::text, 'YYYY-MM-DD')::text AS day, k.department_id,
    coalesce(c.assignee_id, t.assignee_id) AS assignee_id, count(*)::bigint AS breaches
FROM sla_clocks k
LEFT JOIN conversations c ON k.subject_kind = 'conversation' AND c.id = k.subject_id
LEFT JOIN tickets t ON k.subject_kind = 'ticket' AND t.id = k.subject_id
WHERE k.breached_at >= @from_at AND k.breached_at < @until_at
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3;

-- name: DepartmentLeadIDs :many
SELECT user_id FROM department_members WHERE department_id = @department_id AND role = 'lead' ORDER BY user_id;

-- name: PausedSLAClocks :many
SELECT * FROM sla_clocks WHERE state = 'paused' ORDER BY id;
