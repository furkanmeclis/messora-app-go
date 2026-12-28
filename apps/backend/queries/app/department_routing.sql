-- Routing of Departments mode (internal/modules/departments, migration
-- 00186).

-- name: ListRoutingMethods :many
SELECT method, position, enabled FROM department_routing_methods ORDER BY position, method;

-- name: DeleteRoutingMethods :exec
DELETE FROM department_routing_methods;

-- name: InsertRoutingMethod :exec
INSERT INTO department_routing_methods (method, position, enabled) VALUES (@method, sqlc.arg(pos)::int, @enabled);

-- name: ListNumberRules :many
SELECT phone_number_id, department_id FROM department_number_rules ORDER BY phone_number_id;

-- name: DeleteNumberRules :exec
DELETE FROM department_number_rules;

-- name: InsertNumberRule :exec
INSERT INTO department_number_rules (phone_number_id, department_id) VALUES (@phone_number_id, @department_id);

-- name: ListTagRules :many
SELECT tag_id, department_id, position FROM department_tag_rules ORDER BY position, tag_id;

-- name: DeleteTagRules :exec
DELETE FROM department_tag_rules;

-- name: InsertTagRule :exec
INSERT INTO department_tag_rules (tag_id, department_id, position) VALUES (@tag_id, @department_id, sqlc.arg(pos)::int);

-- name: DepartmentForNumber :one
SELECT r.department_id FROM department_number_rules r JOIN departments d ON d.id = r.department_id
WHERE r.phone_number_id = @phone_number_id AND d.status = 'active';

-- name: DepartmentForContactTags :one
-- The department of the contact's first tag rule (by position).
SELECT r.department_id FROM department_tag_rules r
JOIN contact_tags ct ON ct.tag_id = r.tag_id
JOIN departments d ON d.id = r.department_id
WHERE ct.contact_id = @contact_id AND d.status = 'active'
ORDER BY r.position, r.tag_id
LIMIT 1;

-- name: LatestCampaignReplyDepartment :one
-- The reply department of the latest campaign message that reached the
-- contact on the number, while its reply window runs (D21).
SELECT c.reply_department_id::uuid AS department_id FROM messages m
JOIN campaigns c ON c.id = m.campaign_id
JOIN departments d ON d.id = c.reply_department_id
WHERE m.contact_id = @contact_id AND m.phone_number_id = @phone_number_id AND m.direction = 'outbound'
  AND m.campaign_id IS NOT NULL AND m.sent_at IS NOT NULL
  AND m.status IN ('sent', 'delivered', 'read')
  AND m.sent_at > sqlc.arg(now)::timestamptz - (c.reply_window_hours * interval '1 hour')
  AND d.status = 'active'
ORDER BY m.sent_at DESC, m.id DESC
LIMIT 1;

-- name: SetCampaignReplyDepartment :exec
UPDATE campaigns SET reply_department_id = sqlc.narg(reply_department_id), reply_window_hours = sqlc.arg(window_hours)::int
WHERE id = @id;

-- name: LockConversationForRouting :one
SELECT * FROM conversations WHERE id = @id FOR UPDATE;

-- name: ActiveDepartments :many
SELECT * FROM departments WHERE status = 'active' ORDER BY is_default DESC, name, id;

-- name: ListUnplacedOpenConversations :many
-- The setup's backfill: open conversations without a department (not
-- being routed), in id order after after_id.
SELECT * FROM conversations
WHERE status <> 'closed' AND department_id IS NULL AND routing_state <> 'pending' AND id > @after_id::uuid
ORDER BY id
LIMIT sqlc.arg(lim)::int;

-- name: CountUnplacedOpenConversations :one
SELECT count(*) FROM conversations
WHERE status <> 'closed' AND department_id IS NULL AND routing_state <> 'pending';

-- name: CountBackfilledConversations :one
SELECT count(*) FROM conversation_transfers WHERE kind = 'route' AND detail @> '{"backfill": true}';

-- name: RoutingMessages :many
-- The customer's messages of a conversation being routed (the AI and the
-- external classifier read them), oldest first.
SELECT m.id, m.type, coalesce(m.body, '')::text AS body, coalesce(m.payload -> m.type ->> 'mime_type', '')::text AS media_type, m.created_at
FROM messages m JOIN conversations c ON c.id = @conversation_id
WHERE m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id AND m.direction = 'inbound'
  AND NOT message_is_notice(m.type, m.payload)
  AND m.created_at >= coalesce(c.routing_started_at, c.last_message_at, now()) - interval '1 minute'
ORDER BY m.created_at, m.id
LIMIT sqlc.arg(lim)::int;

-- name: PendingConversationIDs :many
-- Conversations waiting for routing (Departments uninstalled: released).
SELECT id FROM conversations WHERE routing_state = 'pending' ORDER BY id LIMIT 1000;

-- name: ReleasePendingConversation :one
-- A pending conversation leaves routing (Departments uninstalled).
UPDATE conversations SET routing_state = 'none', routing_resumed_at = coalesce(routing_resumed_at, now()), updated_at = now()
WHERE id = @id AND routing_state = 'pending'
RETURNING *;
