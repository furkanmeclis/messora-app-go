-- name: NextTicketNumber :one
-- The company's next ticket number (#1001 first), under the counter's row
-- lock until the transaction ends.
INSERT INTO ticket_counters (last_number) VALUES (1001)
ON CONFLICT (tenant_id) DO UPDATE SET last_number = ticket_counters.last_number + 1
RETURNING last_number;

-- name: InsertTicket :one
INSERT INTO tickets (number, subject, status, priority, department_id, assignee_id, contact_id, conversation_id, created_by)
VALUES (@number, @subject, @status, @priority, sqlc.narg(department_id), sqlc.narg(assignee_id), @contact_id,
    sqlc.narg(conversation_id), sqlc.narg(created_by))
RETURNING *;

-- name: GetTicket :one
SELECT * FROM tickets WHERE id = @id;

-- name: GetTicketForUpdate :one
SELECT * FROM tickets WHERE id = @id FOR UPDATE;

-- name: UpdateTicket :one
UPDATE tickets SET subject = @subject, status = @status, priority = @priority, department_id = sqlc.narg(department_id),
    assignee_id = sqlc.narg(assignee_id), conversation_id = sqlc.narg(conversation_id), updated_at = now(),
    resolved_at = CASE WHEN @status = 'resolved' THEN coalesce(resolved_at, now()) WHEN @status IN ('open', 'waiting_customer', 'waiting_internal') THEN NULL ELSE resolved_at END,
    closed_at = CASE WHEN @status = 'closed' THEN coalesce(closed_at, now()) ELSE NULL END
WHERE id = @id
RETURNING *;

-- name: ListTickets :many
-- A page of tickets, newest first, that the viewer may read: everything
-- with sees_all; else assigned to them, in one of their departments, or
-- (without a department) created by them.
SELECT t.*, coalesce(nullif(c.name, ''), c.profile_name, '')::text AS contact_name, c.phone_e164 AS contact_phone, d.code AS department_code, d.name AS department_name,
    u.name AS assignee_name,
    (t.status NOT IN ('resolved', 'closed') AND EXISTS (SELECT 1 FROM sla_clocks k WHERE k.subject_kind = 'ticket' AND k.subject_id = t.id
        AND k.state = 'breached' AND k.met_at IS NULL))::bool AS overdue
FROM tickets t
JOIN contacts c ON c.id = t.contact_id
LEFT JOIN departments d ON d.id = t.department_id
LEFT JOIN users u ON u.id = t.assignee_id
WHERE (sqlc.narg(cursor)::uuid IS NULL OR t.id < sqlc.narg(cursor))
  AND (@sees_all::boolean OR t.assignee_id = @viewer
       OR t.department_id = ANY (@departments::uuid[])
       OR (t.department_id IS NULL AND t.created_by = @viewer))
  AND (sqlc.narg(status)::text IS NULL OR t.status = sqlc.narg(status))
  AND (sqlc.narg(priority)::text IS NULL OR t.priority = sqlc.narg(priority))
  AND (sqlc.narg(department_id)::uuid IS NULL OR t.department_id = sqlc.narg(department_id))
  AND (sqlc.narg(assignee_id)::uuid IS NULL OR t.assignee_id = sqlc.narg(assignee_id))
  AND (NOT @unassigned::boolean OR t.assignee_id IS NULL)
  AND (NOT @only_overdue::boolean OR (t.status NOT IN ('resolved', 'closed') AND EXISTS (SELECT 1 FROM sla_clocks k
       WHERE k.subject_kind = 'ticket' AND k.subject_id = t.id AND k.state = 'breached' AND k.met_at IS NULL)))
  AND (sqlc.narg(contact_id)::uuid IS NULL OR t.contact_id = sqlc.narg(contact_id))
  AND (sqlc.narg(conversation_id)::uuid IS NULL OR t.conversation_id = sqlc.narg(conversation_id))
  AND (sqlc.narg(q)::text IS NULL OR t.subject ILIKE '%' || sqlc.narg(q) || '%' OR t.number::text = sqlc.narg(q)
       OR c.name ILIKE '%' || sqlc.narg(q) || '%' OR c.profile_name ILIKE '%' || sqlc.narg(q) || '%'
       OR c.phone_e164 LIKE '%' || sqlc.narg(phone)::text || '%')
ORDER BY t.id DESC
LIMIT @lim;

-- name: GetTicketRow :one
SELECT t.*, coalesce(nullif(c.name, ''), c.profile_name, '')::text AS contact_name, c.phone_e164 AS contact_phone, d.code AS department_code, d.name AS department_name,
    u.name AS assignee_name,
    (t.status NOT IN ('resolved', 'closed') AND EXISTS (SELECT 1 FROM sla_clocks k WHERE k.subject_kind = 'ticket' AND k.subject_id = t.id
        AND k.state = 'breached' AND k.met_at IS NULL))::bool AS overdue
FROM tickets t
JOIN contacts c ON c.id = t.contact_id
LEFT JOIN departments d ON d.id = t.department_id
LEFT JOIN users u ON u.id = t.assignee_id
WHERE t.id = @id;

-- name: MessagesOfContact :many
-- The messages among ids that belong to the contact.
SELECT id FROM messages WHERE id = ANY (@ids::uuid[]) AND contact_id = @contact_id;

-- name: LinkTicketMessage :execrows
INSERT INTO ticket_messages (ticket_id, message_id, linked_by) VALUES (@ticket_id, @message_id, sqlc.narg(linked_by))
ON CONFLICT DO NOTHING;

-- name: TicketMessageIDs :many
SELECT message_id FROM ticket_messages WHERE ticket_id = @ticket_id ORDER BY message_id;

-- name: InsertTicketEvent :one
INSERT INTO ticket_events (ticket_id, kind, actor_type, actor_id, data)
VALUES (@ticket_id, @kind, @actor_type, sqlc.narg(actor_id), @data)
RETURNING *;

-- name: ListTicketEvents :many
SELECT e.*, u.name AS actor_name FROM ticket_events e LEFT JOIN users u ON u.id = e.actor_id
WHERE e.ticket_id = @ticket_id ORDER BY e.id LIMIT @lim;

-- name: IsWorkspaceMember :one
SELECT EXISTS (SELECT 1 FROM tenant_memberships WHERE user_id = @user_id AND status = 'active');

-- name: SetTicketConversation :one
UPDATE tickets SET conversation_id = @conversation_id, updated_at = now() WHERE id = @id RETURNING *;

-- name: InsertTicketNote :one
INSERT INTO ticket_notes (ticket_id, author_id, body, audience, department_id)
VALUES (@ticket_id, sqlc.narg(author_id), @body, @audience, sqlc.narg(department_id))
RETURNING *;

-- name: ListTicketNotes :many
SELECT n.*, u.name AS author_name, d.code AS department_code, d.name AS department_name
FROM ticket_notes n
LEFT JOIN users u ON u.id = n.author_id
LEFT JOIN departments d ON d.id = n.department_id
WHERE n.ticket_id = @ticket_id
ORDER BY n.id DESC
LIMIT @lim;

-- name: OpenTicketsOfConversation :many
-- The conversation's tickets that are not resolved or closed.
SELECT * FROM tickets WHERE conversation_id = @conversation_id AND status NOT IN ('resolved', 'closed') ORDER BY id;
