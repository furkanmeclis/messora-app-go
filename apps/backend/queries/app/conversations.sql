-- ── Conversations (inbox) ───────────────────────────────────────────────────

-- name: LockConversationByThread :one
SELECT * FROM conversations WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id FOR UPDATE;

-- name: GetConversationByThread :one
SELECT * FROM conversations WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id;

-- name: TouchConversation :one
-- Records a new message in its thread. A customer message (inbound) counts
-- as unread (unread) and reopens a closed conversation; opens_window extends the
-- 24-hour customer service window, awaits starts the wait for an answer. Late (out of order) messages never move
-- the recency backwards. The contact counts towards the plan's contacts from
-- now on, unless uncounted (a message that did not go through Messora).
WITH c AS (
    UPDATE contacts SET counted = true WHERE id = @contact_id AND NOT counted AND NOT @uncounted::bool
)
INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, unread_count, waiting_since)
VALUES (@contact_id, @phone_number_id, @message_id, @at,
        CASE WHEN @opens_window::bool THEN @at::timestamptz END,
        CASE WHEN @unread::bool THEN 1 ELSE 0 END,
        CASE WHEN @awaits::bool THEN @at::timestamptz END)
ON CONFLICT (contact_id, phone_number_id) DO UPDATE SET
    last_message_id = CASE WHEN excluded.last_message_at >= conversations.last_message_at
                           THEN excluded.last_message_id ELSE conversations.last_message_id END,
    last_message_at = greatest(conversations.last_message_at, excluded.last_message_at),
    last_inbound_at = CASE WHEN excluded.last_inbound_at IS NULL THEN conversations.last_inbound_at
                           ELSE greatest(conversations.last_inbound_at, excluded.last_inbound_at) END,
    unread_count    = conversations.unread_count + excluded.unread_count,
    -- The first unanswered customer message starts the wait, ours ends it.
    waiting_since   = CASE WHEN excluded.waiting_since IS NOT NULL
                                THEN coalesce(conversations.waiting_since, excluded.waiting_since)
                           WHEN NOT @inbound::bool AND excluded.last_message_at >= conversations.last_message_at THEN NULL
                           ELSE conversations.waiting_since END,
    -- "No reply needed" was about what they had written until then.
    no_reply_at     = CASE WHEN excluded.waiting_since IS NOT NULL
                                OR (NOT @inbound::bool AND excluded.last_message_at >= conversations.last_message_at) THEN NULL
                           ELSE conversations.no_reply_at END,
    no_reply_from   = CASE WHEN excluded.waiting_since IS NOT NULL
                                OR (NOT @inbound::bool AND excluded.last_message_at >= conversations.last_message_at) THEN NULL
                           ELSE conversations.no_reply_from END,
    status          = CASE WHEN @inbound::bool THEN 'open' ELSE conversations.status END,
    closed_at       = CASE WHEN @inbound::bool THEN NULL ELSE conversations.closed_at END,
    updated_at      = now()
RETURNING *;

-- name: RestoreWaiting :execrows
-- An answer that did not reach the customer is none: they wait again, since
-- their last message, unless another message of ours after it went through
-- or a member said that they need no answer.
UPDATE conversations c SET waiting_since = c.last_inbound_at, updated_at = now()
WHERE c.contact_id = @contact_id AND c.phone_number_id = @phone_number_id
  AND c.waiting_since IS NULL AND c.last_inbound_at IS NOT NULL AND c.no_reply_at IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM messages m
      WHERE m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id
        AND m.direction = 'outbound' AND m.status <> 'failed' AND m.campaign_id IS NULL
        AND m.created_at >= c.last_inbound_at);

-- name: RecordCampaignMessage :exec
-- A campaign message in its thread. It never moves an existing conversation:
-- a customer waiting for an answer would lose their place (and their
-- question in the list) to our own advertising. A thread it starts is
-- listed once the customer answers (ListConversations).
WITH c AS (
    UPDATE contacts SET counted = true WHERE id = @contact_id AND NOT counted
)
INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at)
VALUES (@contact_id, @phone_number_id, @message_id, @at)
ON CONFLICT (contact_id, phone_number_id) DO UPDATE SET updated_at = now();

-- name: GetConversation :one
SELECT * FROM conversations WHERE id = @id;

-- name: GetConversationRow :one
SELECT c.*, coalesce(ct.phone_e164, '')::text AS phone_e164, contact_wa_user_id(ct.id)::text AS wa_user_id, contact_wa_username(ct.id)::text AS wa_username, ct.name AS contact_name, ct.profile_name, ct.opted_out_at, ct.ai_disabled AS contact_ai_disabled,
       pn.display_phone_number, pn.verified_name, pn.account_id AS phone_account_id, (wa.status = 'disconnected')::bool AS phone_disconnected,
       m.direction AS last_direction, m.type AS last_type, coalesce(message_unsupported_kind(m.type, m.payload), '')::text AS last_unsupported_kind, m.body AS last_body, m.status AS last_status, m.source AS last_source, m.sent_by AS last_sent_by, m.created_by AS last_author_id, mu.name AS last_author_name,
       u.name AS assignee_name, d.name AS department_name, d.code AS department_code,
       (c.status = 'open' AND c.waiting_since IS NOT NULL AND conversation_overdue(c.id, c.waiting_since, @late_before::timestamptz, @sla::bool))::bool AS overdue
FROM conversations c
JOIN contacts ct ON ct.id = c.contact_id
JOIN phone_numbers pn ON pn.id = c.phone_number_id
JOIN whatsapp_accounts wa ON wa.id = pn.account_id
LEFT JOIN messages m ON m.id = c.last_message_id
LEFT JOIN users mu ON mu.id = m.created_by
LEFT JOIN users u ON u.id = c.assignee_id
LEFT JOIN departments d ON d.id = c.department_id
WHERE c.id = @id;

-- name: ListConversations :many
-- What the viewer may read: the one visibility rule (migration 00183).
-- ListWaitingConversations, ListHandedOverConversations and
-- ListUnreadConversationIDs repeat its filters, CountInboxTab its rule:
-- change them together.
SELECT c.*, coalesce(ct.phone_e164, '')::text AS phone_e164, contact_wa_user_id(ct.id)::text AS wa_user_id, contact_wa_username(ct.id)::text AS wa_username, ct.name AS contact_name, ct.profile_name, ct.opted_out_at, ct.ai_disabled AS contact_ai_disabled,
       pn.display_phone_number, pn.verified_name, pn.account_id AS phone_account_id, (wa.status = 'disconnected')::bool AS phone_disconnected,
       m.direction AS last_direction, m.type AS last_type, coalesce(message_unsupported_kind(m.type, m.payload), '')::text AS last_unsupported_kind, m.body AS last_body, m.status AS last_status, m.source AS last_source, m.sent_by AS last_sent_by, m.created_by AS last_author_id, mu.name AS last_author_name,
       u.name AS assignee_name, d.name AS department_name, d.code AS department_code,
       (c.status = 'open' AND c.waiting_since IS NOT NULL AND conversation_overdue(c.id, c.waiting_since, @late_before::timestamptz, @sla::bool))::bool AS overdue
FROM conversations c
JOIN contacts ct ON ct.id = c.contact_id
JOIN phone_numbers pn ON pn.id = c.phone_number_id
JOIN whatsapp_accounts wa ON wa.id = pn.account_id
LEFT JOIN messages m ON m.id = c.last_message_id
LEFT JOIN users mu ON mu.id = m.created_by
LEFT JOIN users u ON u.id = c.assignee_id
LEFT JOIN departments d ON d.id = c.department_id
WHERE (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
           OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
  -- Numbers in notification mode have no inbox (docs/PARTNERS.md).
  AND NOT pn.notification_only
  AND (sqlc.narg(status)::text IS NULL OR c.status = sqlc.narg(status)::text)
  AND (NOT @only_unassigned::bool OR c.assignee_id IS NULL)
  AND (sqlc.narg(assignee_id)::uuid IS NULL OR c.assignee_id = sqlc.narg(assignee_id)::uuid)
  AND (sqlc.narg(phone_number_id)::uuid IS NULL OR c.phone_number_id = sqlc.narg(phone_number_id)::uuid)
  AND (sqlc.narg(department_id)::uuid IS NULL OR c.department_id = sqlc.narg(department_id)::uuid)
  AND (NOT @only_routing::bool OR c.routing_state = 'pending')
  AND (sqlc.narg(contact_id)::uuid IS NULL OR c.contact_id = sqlc.narg(contact_id)::uuid)
  -- ids: only those of these which the list would show (live updates).
  AND (sqlc.narg(ids)::uuid[] IS NULL OR c.id = ANY (sqlc.narg(ids)::uuid[]))
  -- numbers: the only ones the viewer sees (a ClickFix connection's key).
  AND (sqlc.narg(numbers)::uuid[] IS NULL OR c.phone_number_id = ANY (sqlc.narg(numbers)::uuid[]))
  AND (NOT @only_unread::bool OR c.unread_count > 0)
  AND (sqlc.narg(owner_type)::text IS NULL OR c.owner_type = sqlc.narg(owner_type)::text)
  AND (NOT @only_pending_handoff::bool OR (c.pending_handoff_id IS NOT NULL AND c.status = 'open' AND c.no_reply_at IS NULL))
  AND (NOT @only_overdue::bool OR (c.status = 'open' AND c.waiting_since IS NOT NULL
       AND conversation_overdue(c.id, c.waiting_since, @late_before::timestamptz, @sla::bool)))
  AND (sqlc.narg(q)::text IS NULL OR fold_text(ct.name) LIKE (SELECT fold_text(sqlc.narg(q)::text)) OR fold_text(ct.profile_name) LIKE (SELECT fold_text(sqlc.narg(q)::text))
       OR ct.phone_e164 LIKE sqlc.narg(phone_q)::text
       -- username_q is the search without "@" ('' matches nobody).
       OR EXISTS (SELECT 1 FROM contact_identities i WHERE i.contact_id = ct.id AND i.kind = 'username' AND i.value ILIKE @username_q::text))
  -- Customer service window (all bounds computed in Go from one "now"):
  -- open = window_floor < last_inbound_at; closing = open and it ends within
  -- the closing threshold (last_inbound_at <= window_closing_ceil);
  -- closed = never wrote or window_floor >= last_inbound_at.
  AND (sqlc.narg(service_window)::text IS NULL
       OR (sqlc.narg(service_window)::text = 'open' AND c.last_inbound_at > @window_floor::timestamptz)
       OR (sqlc.narg(service_window)::text = 'closing' AND c.last_inbound_at > @window_floor::timestamptz
           AND c.last_inbound_at <= @window_closing_ceil::timestamptz)
       OR (sqlc.narg(service_window)::text = 'closed' AND (c.last_inbound_at IS NULL OR c.last_inbound_at <= @window_floor::timestamptz)))
  -- A thread with nothing but campaign messages is not a conversation yet;
  -- a search, a contact's own list and the closed window still find it.
  AND (@with_campaign_only::bool OR c.last_inbound_at IS NOT NULL OR m.campaign_id IS NULL)
  AND (sqlc.narg(before_at)::timestamptz IS NULL
       OR (c.last_message_at, c.id) < (sqlc.narg(before_at)::timestamptz, sqlc.narg(before_id)::uuid))
ORDER BY c.last_message_at DESC, c.id DESC
LIMIT @lim;

-- name: ListWaitingConversations :many
-- ListConversations, only those waiting for an answer (waiting_since),
-- longest wait first. Same columns, same filters.
SELECT c.*, coalesce(ct.phone_e164, '')::text AS phone_e164, contact_wa_user_id(ct.id)::text AS wa_user_id, contact_wa_username(ct.id)::text AS wa_username, ct.name AS contact_name, ct.profile_name, ct.opted_out_at, ct.ai_disabled AS contact_ai_disabled,
       pn.display_phone_number, pn.verified_name, pn.account_id AS phone_account_id, (wa.status = 'disconnected')::bool AS phone_disconnected,
       m.direction AS last_direction, m.type AS last_type, coalesce(message_unsupported_kind(m.type, m.payload), '')::text AS last_unsupported_kind, m.body AS last_body, m.status AS last_status, m.source AS last_source, m.sent_by AS last_sent_by, m.created_by AS last_author_id, mu.name AS last_author_name,
       u.name AS assignee_name, d.name AS department_name, d.code AS department_code,
       (c.status = 'open' AND c.waiting_since IS NOT NULL AND conversation_overdue(c.id, c.waiting_since, @late_before::timestamptz, @sla::bool))::bool AS overdue
FROM conversations c
JOIN contacts ct ON ct.id = c.contact_id
JOIN phone_numbers pn ON pn.id = c.phone_number_id
JOIN whatsapp_accounts wa ON wa.id = pn.account_id
LEFT JOIN messages m ON m.id = c.last_message_id
LEFT JOIN users mu ON mu.id = m.created_by
LEFT JOIN users u ON u.id = c.assignee_id
LEFT JOIN departments d ON d.id = c.department_id
WHERE (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
           OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
  -- Numbers in notification mode have no inbox (docs/PARTNERS.md).
  AND NOT pn.notification_only
  AND (sqlc.narg(status)::text IS NULL OR c.status = sqlc.narg(status)::text)
  AND (NOT @only_unassigned::bool OR c.assignee_id IS NULL)
  AND (sqlc.narg(assignee_id)::uuid IS NULL OR c.assignee_id = sqlc.narg(assignee_id)::uuid)
  AND (sqlc.narg(phone_number_id)::uuid IS NULL OR c.phone_number_id = sqlc.narg(phone_number_id)::uuid)
  AND (sqlc.narg(department_id)::uuid IS NULL OR c.department_id = sqlc.narg(department_id)::uuid)
  AND (NOT @only_routing::bool OR c.routing_state = 'pending')
  AND (sqlc.narg(contact_id)::uuid IS NULL OR c.contact_id = sqlc.narg(contact_id)::uuid)
  -- ids: only those of these which the list would show (live updates).
  AND (sqlc.narg(ids)::uuid[] IS NULL OR c.id = ANY (sqlc.narg(ids)::uuid[]))
  -- numbers: the only ones the viewer sees (a ClickFix connection's key).
  AND (sqlc.narg(numbers)::uuid[] IS NULL OR c.phone_number_id = ANY (sqlc.narg(numbers)::uuid[]))
  AND (NOT @only_unread::bool OR c.unread_count > 0)
  AND (sqlc.narg(owner_type)::text IS NULL OR c.owner_type = sqlc.narg(owner_type)::text)
  AND (NOT @only_pending_handoff::bool OR (c.pending_handoff_id IS NOT NULL AND c.status = 'open' AND c.no_reply_at IS NULL))
  AND (NOT @only_overdue::bool OR (c.status = 'open' AND c.waiting_since IS NOT NULL
       AND conversation_overdue(c.id, c.waiting_since, @late_before::timestamptz, @sla::bool)))
  AND (sqlc.narg(q)::text IS NULL OR fold_text(ct.name) LIKE (SELECT fold_text(sqlc.narg(q)::text)) OR fold_text(ct.profile_name) LIKE (SELECT fold_text(sqlc.narg(q)::text))
       OR ct.phone_e164 LIKE sqlc.narg(phone_q)::text
       -- username_q is the search without "@" ('' matches nobody).
       OR EXISTS (SELECT 1 FROM contact_identities i WHERE i.contact_id = ct.id AND i.kind = 'username' AND i.value ILIKE @username_q::text))
  -- Customer service window (all bounds computed in Go from one "now"):
  -- open = window_floor < last_inbound_at; closing = open and it ends within
  -- the closing threshold (last_inbound_at <= window_closing_ceil);
  -- closed = never wrote or window_floor >= last_inbound_at.
  AND (sqlc.narg(service_window)::text IS NULL
       OR (sqlc.narg(service_window)::text = 'open' AND c.last_inbound_at > @window_floor::timestamptz)
       OR (sqlc.narg(service_window)::text = 'closing' AND c.last_inbound_at > @window_floor::timestamptz
           AND c.last_inbound_at <= @window_closing_ceil::timestamptz)
       OR (sqlc.narg(service_window)::text = 'closed' AND (c.last_inbound_at IS NULL OR c.last_inbound_at <= @window_floor::timestamptz)))
  -- A thread with nothing but campaign messages is not a conversation yet;
  -- a search, a contact's own list and the closed window still find it.
  AND (@with_campaign_only::bool OR c.last_inbound_at IS NOT NULL OR m.campaign_id IS NULL)
  AND c.status = 'open' AND c.waiting_since IS NOT NULL
  AND (sqlc.narg(before_at)::timestamptz IS NULL
       OR (c.waiting_since, c.id) > (sqlc.narg(before_at)::timestamptz, sqlc.narg(before_id)::uuid))
ORDER BY c.waiting_since, c.id
LIMIT @lim;

-- name: ListHandedOverConversations :many
-- ListConversations, only those handed over that nobody has taken
-- (only_pending_handoff), longest wait first. Not all of them have a
-- customer who waits for an answer: the AI may have given one and handed
-- over after it. Same columns, same filters.
SELECT c.*, coalesce(ct.phone_e164, '')::text AS phone_e164, contact_wa_user_id(ct.id)::text AS wa_user_id, contact_wa_username(ct.id)::text AS wa_username, ct.name AS contact_name, ct.profile_name, ct.opted_out_at, ct.ai_disabled AS contact_ai_disabled,
       pn.display_phone_number, pn.verified_name, pn.account_id AS phone_account_id, (wa.status = 'disconnected')::bool AS phone_disconnected,
       m.direction AS last_direction, m.type AS last_type, coalesce(message_unsupported_kind(m.type, m.payload), '')::text AS last_unsupported_kind, m.body AS last_body, m.status AS last_status, m.source AS last_source, m.sent_by AS last_sent_by, m.created_by AS last_author_id, mu.name AS last_author_name,
       u.name AS assignee_name, d.name AS department_name, d.code AS department_code,
       (c.status = 'open' AND c.waiting_since IS NOT NULL AND conversation_overdue(c.id, c.waiting_since, @late_before::timestamptz, @sla::bool))::bool AS overdue
FROM conversations c
JOIN contacts ct ON ct.id = c.contact_id
JOIN phone_numbers pn ON pn.id = c.phone_number_id
JOIN whatsapp_accounts wa ON wa.id = pn.account_id
LEFT JOIN messages m ON m.id = c.last_message_id
LEFT JOIN users mu ON mu.id = m.created_by
LEFT JOIN users u ON u.id = c.assignee_id
LEFT JOIN departments d ON d.id = c.department_id
WHERE (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
           OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
  -- Numbers in notification mode have no inbox (docs/PARTNERS.md).
  AND NOT pn.notification_only
  AND (sqlc.narg(status)::text IS NULL OR c.status = sqlc.narg(status)::text)
  AND (NOT @only_unassigned::bool OR c.assignee_id IS NULL)
  AND (sqlc.narg(assignee_id)::uuid IS NULL OR c.assignee_id = sqlc.narg(assignee_id)::uuid)
  AND (sqlc.narg(phone_number_id)::uuid IS NULL OR c.phone_number_id = sqlc.narg(phone_number_id)::uuid)
  AND (sqlc.narg(department_id)::uuid IS NULL OR c.department_id = sqlc.narg(department_id)::uuid)
  AND (NOT @only_routing::bool OR c.routing_state = 'pending')
  AND (sqlc.narg(contact_id)::uuid IS NULL OR c.contact_id = sqlc.narg(contact_id)::uuid)
  -- ids: only those of these which the list would show (live updates).
  AND (sqlc.narg(ids)::uuid[] IS NULL OR c.id = ANY (sqlc.narg(ids)::uuid[]))
  -- numbers: the only ones the viewer sees (a ClickFix connection's key).
  AND (sqlc.narg(numbers)::uuid[] IS NULL OR c.phone_number_id = ANY (sqlc.narg(numbers)::uuid[]))
  AND (NOT @only_unread::bool OR c.unread_count > 0)
  AND (sqlc.narg(owner_type)::text IS NULL OR c.owner_type = sqlc.narg(owner_type)::text)
  AND (NOT @only_pending_handoff::bool OR (c.pending_handoff_id IS NOT NULL AND c.status = 'open' AND c.no_reply_at IS NULL))
  AND (NOT @only_overdue::bool OR (c.status = 'open' AND c.waiting_since IS NOT NULL
       AND conversation_overdue(c.id, c.waiting_since, @late_before::timestamptz, @sla::bool)))
  AND (sqlc.narg(q)::text IS NULL OR fold_text(ct.name) LIKE (SELECT fold_text(sqlc.narg(q)::text)) OR fold_text(ct.profile_name) LIKE (SELECT fold_text(sqlc.narg(q)::text))
       OR ct.phone_e164 LIKE sqlc.narg(phone_q)::text
       -- username_q is the search without "@" ('' matches nobody).
       OR EXISTS (SELECT 1 FROM contact_identities i WHERE i.contact_id = ct.id AND i.kind = 'username' AND i.value ILIKE @username_q::text))
  -- Customer service window (all bounds computed in Go from one "now"):
  -- open = window_floor < last_inbound_at; closing = open and it ends within
  -- the closing threshold (last_inbound_at <= window_closing_ceil);
  -- closed = never wrote or window_floor >= last_inbound_at.
  AND (sqlc.narg(service_window)::text IS NULL
       OR (sqlc.narg(service_window)::text = 'open' AND c.last_inbound_at > @window_floor::timestamptz)
       OR (sqlc.narg(service_window)::text = 'closing' AND c.last_inbound_at > @window_floor::timestamptz
           AND c.last_inbound_at <= @window_closing_ceil::timestamptz)
       OR (sqlc.narg(service_window)::text = 'closed' AND (c.last_inbound_at IS NULL OR c.last_inbound_at <= @window_floor::timestamptz)))
  -- A thread with nothing but campaign messages is not a conversation yet;
  -- a search, a contact's own list and the closed window still find it.
  AND (@with_campaign_only::bool OR c.last_inbound_at IS NOT NULL OR m.campaign_id IS NULL)
  AND c.status = 'open' AND c.pending_handoff_id IS NOT NULL AND c.no_reply_at IS NULL
  AND (sqlc.narg(before_at)::timestamptz IS NULL
       OR (coalesce(c.waiting_since, c.last_inbound_at, c.last_message_at), c.id) > (sqlc.narg(before_at)::timestamptz, sqlc.narg(before_id)::uuid))
ORDER BY coalesce(c.waiting_since, c.last_inbound_at, c.last_message_at), c.id
LIMIT @lim;

-- name: ListUnreadConversationIDs :many
-- The unread conversations of ListConversations (the same filters) that the
-- viewer may act on: not those they only read through a grant. Those with a
-- message newer than as_of stay out: nobody has seen it.
SELECT c.id
FROM conversations c
JOIN contacts ct ON ct.id = c.contact_id
JOIN phone_numbers pn ON pn.id = c.phone_number_id
LEFT JOIN messages m ON m.id = c.last_message_id
WHERE (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL))))
  -- Numbers in notification mode have no inbox (docs/PARTNERS.md).
  AND NOT pn.notification_only
  AND (sqlc.narg(status)::text IS NULL OR c.status = sqlc.narg(status)::text)
  AND (NOT @only_unassigned::bool OR c.assignee_id IS NULL)
  AND (sqlc.narg(assignee_id)::uuid IS NULL OR c.assignee_id = sqlc.narg(assignee_id)::uuid)
  AND (sqlc.narg(phone_number_id)::uuid IS NULL OR c.phone_number_id = sqlc.narg(phone_number_id)::uuid)
  AND (sqlc.narg(department_id)::uuid IS NULL OR c.department_id = sqlc.narg(department_id)::uuid)
  AND (NOT @only_routing::bool OR c.routing_state = 'pending')
  AND (sqlc.narg(contact_id)::uuid IS NULL OR c.contact_id = sqlc.narg(contact_id)::uuid)
  -- ids: only those of these which the list would show (live updates).
  AND (sqlc.narg(ids)::uuid[] IS NULL OR c.id = ANY (sqlc.narg(ids)::uuid[]))
  AND (sqlc.narg(owner_type)::text IS NULL OR c.owner_type = sqlc.narg(owner_type)::text)
  AND (NOT @only_pending_handoff::bool OR (c.pending_handoff_id IS NOT NULL AND c.status = 'open' AND c.no_reply_at IS NULL))
  AND (NOT @only_overdue::bool OR (c.status = 'open' AND c.waiting_since IS NOT NULL
       AND conversation_overdue(c.id, c.waiting_since, @late_before::timestamptz, @sla::bool)))
  AND (sqlc.narg(q)::text IS NULL OR fold_text(ct.name) LIKE (SELECT fold_text(sqlc.narg(q)::text)) OR fold_text(ct.profile_name) LIKE (SELECT fold_text(sqlc.narg(q)::text))
       OR ct.phone_e164 LIKE sqlc.narg(phone_q)::text
       -- username_q is the search without "@" ('' matches nobody).
       OR EXISTS (SELECT 1 FROM contact_identities i WHERE i.contact_id = ct.id AND i.kind = 'username' AND i.value ILIKE @username_q::text))
  -- Customer service window (all bounds computed in Go from one "now"):
  -- open = window_floor < last_inbound_at; closing = open and it ends within
  -- the closing threshold (last_inbound_at <= window_closing_ceil);
  -- closed = never wrote or window_floor >= last_inbound_at.
  AND (sqlc.narg(service_window)::text IS NULL
       OR (sqlc.narg(service_window)::text = 'open' AND c.last_inbound_at > @window_floor::timestamptz)
       OR (sqlc.narg(service_window)::text = 'closing' AND c.last_inbound_at > @window_floor::timestamptz
           AND c.last_inbound_at <= @window_closing_ceil::timestamptz)
       OR (sqlc.narg(service_window)::text = 'closed' AND (c.last_inbound_at IS NULL OR c.last_inbound_at <= @window_floor::timestamptz)))
  -- A thread with nothing but campaign messages is not a conversation yet;
  -- a search, a contact's own list and the closed window still find it.
  AND (@with_campaign_only::bool OR c.last_inbound_at IS NOT NULL OR m.campaign_id IS NULL)
  AND (NOT @only_waiting::bool OR (c.status = 'open' AND c.waiting_since IS NOT NULL))
  AND c.unread_count > 0
  AND (c.last_message_id IS NULL OR m.created_at <= @as_of::timestamptz)
ORDER BY c.id;

-- name: CountUnreadConversations :one
-- Open conversations with unread messages the viewer may read, the same
-- rows as ListConversations with status open and only_unread. It stops at
-- lim: the badge says 99+ from there.
SELECT count(*) FROM (
    SELECT 1 FROM conversations c
    WHERE c.status = 'open' AND c.unread_count > 0
      AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
           OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
           OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
               OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
               OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
      AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
    LIMIT @lim
) unread;

-- name: CountHandedOverConversations :one
-- The rows of ListHandedOverConversations the viewer may read, up to lim.
SELECT count(*) FROM (
    SELECT 1 FROM conversations c
    WHERE c.status = 'open' AND c.pending_handoff_id IS NOT NULL AND c.no_reply_at IS NULL
      AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
           OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
           OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
               OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
               OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
      AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
    LIMIT @lim
) handed_over;

-- name: CountInboxTab :one
-- How many open conversations one tab of the inbox holds for the viewer, up
-- to lim: the rows of ListConversations with status open and, for the other
-- tabs, assignee_id or only_unassigned. Each branch is one way to see a
-- conversation and reads an index; together they are the visibility rule of
-- ListConversations, and no conversation is in two of them. Called once for
-- threads the customer wrote in (written) and, if lim is not reached, once
-- for the others, where a campaign's own message is no conversation yet.
SELECT count(*) FROM (
    SELECT 1 FROM (
        SELECT * FROM conversations WHERE @see_all::bool
        UNION ALL
        SELECT * FROM conversations WHERE NOT @see_all::bool AND assignee_id = @viewer_id::uuid
        UNION ALL
        SELECT * FROM conversations WHERE NOT @see_all::bool AND NOT @dept_mode::bool AND assignee_id IS NULL
        UNION ALL
        SELECT * FROM conversations WHERE NOT @see_all::bool AND @dept_mode::bool AND routing_state <> 'pending'
            AND assignee_id IS DISTINCT FROM @viewer_id::uuid AND department_id = ANY (@my_departments::uuid[])
        UNION ALL
        SELECT * FROM conversations WHERE NOT @see_all::bool AND @dept_mode::bool AND routing_state <> 'pending'
            AND cardinality(@my_departments::uuid[]) = 0 AND assignee_id IS NULL AND department_id IS NULL
        UNION ALL
        -- conversation_granted, from the grants.
        SELECT * FROM conversations WHERE NOT @see_all::bool AND @dept_mode::bool AND routing_state <> 'pending'
            AND assignee_id IS DISTINCT FROM @viewer_id::uuid AND (department_id = ANY (@my_departments::uuid[])) IS NOT TRUE
            AND NOT (cardinality(@my_departments::uuid[]) = 0 AND assignee_id IS NULL AND department_id IS NULL)
            AND id IN (SELECT g.conversation_id FROM conversation_access_grants g
                WHERE g.revoked_at IS NULL AND (g.user_id = @viewer_id::uuid OR g.department_id = ANY (@my_departments::uuid[])))
    ) c
    WHERE c.status = 'open'
      AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
      AND (NOT @only_unassigned::bool OR c.assignee_id IS NULL)
      AND (sqlc.narg(assignee_id)::uuid IS NULL OR c.assignee_id = sqlc.narg(assignee_id)::uuid)
      AND (sqlc.narg(numbers)::uuid[] IS NULL OR c.phone_number_id = ANY (sqlc.narg(numbers)::uuid[]))
      AND ((@written::bool AND c.last_inbound_at IS NOT NULL)
           OR (NOT @written::bool AND c.last_inbound_at IS NULL
               AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.id = c.last_message_id AND m.campaign_id IS NOT NULL)))
    LIMIT @lim
) tab;

-- name: SetConversationAssignee :one
UPDATE conversations SET assignee_id = sqlc.narg(assignee_id), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: AssignUnowned :one
-- Whoever answers a conversation nobody is responsible for becomes
-- responsible, the first of two who answer at once: no row when somebody is
-- already, or the conversation belongs to the AI (TakeOver).
UPDATE conversations SET assignee_id = @assignee_id::uuid,
    owner_type = CASE WHEN owner_type = 'none' THEN 'human' ELSE owner_type END, updated_at = now()
WHERE id = @id AND assignee_id IS NULL
RETURNING *;

-- name: SetNoReplyNeeded :one
-- The customer's last message needs no answer: they wait no longer. Since
-- when they had waited is kept, to take it back.
UPDATE conversations SET no_reply_at = now(), no_reply_from = waiting_since, waiting_since = NULL, updated_at = now()
WHERE id = @id AND waiting_since IS NOT NULL
RETURNING *;

-- name: ClearNoReplyNeeded :one
-- Taking it back: they wait again, since when they did.
UPDATE conversations SET waiting_since = coalesce(no_reply_from, last_inbound_at), no_reply_at = NULL, no_reply_from = NULL, updated_at = now()
WHERE id = @id AND no_reply_at IS NOT NULL
RETURNING *;

-- name: LockOpenConversationsOf :many
-- Open conversations of a team member, for handing them over: a batch,
-- oldest wait first, without the numbers that have no inbox.
SELECT c.* FROM conversations c
WHERE c.assignee_id = @assignee_id::uuid AND c.status = 'open' AND c.id <> ALL (@done::uuid[])
  AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
ORDER BY c.waiting_since NULLS LAST, c.id
LIMIT @lim FOR UPDATE OF c;

-- name: OpenConversationIDsOf :many
SELECT c.id FROM conversations c
WHERE c.assignee_id = @assignee_id::uuid AND c.status = 'open'
  AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
ORDER BY c.waiting_since NULLS LAST, c.id
LIMIT @lim;

-- name: ConversationsToAnnounce :many
-- Customers who wait too long and whom nobody was told about for this wait:
-- those with a responsible person (late_before) and those nobody has taken
-- (pool_before). One a department's response target covers is announced by
-- that target (sla: departments-sla is active), one the AI handed over by
-- ClaimHandoffsToAnnounce. An old wait (floor) is not news.
SELECT c.*, (c.assignee_id IS NULL)::bool AS untaken
FROM conversations c JOIN phone_numbers pn ON pn.id = c.phone_number_id
WHERE c.status = 'open' AND c.waiting_since IS NOT NULL AND c.waiting_since > @floor::timestamptz
  AND c.waiting_since <= greatest(sqlc.narg(late_before)::timestamptz, sqlc.narg(pool_before)::timestamptz)
  AND NOT pn.notification_only AND c.owner_type <> 'ai' AND c.routing_state <> 'pending'
  AND ((c.assignee_id IS NULL AND c.waiting_since <= sqlc.narg(pool_before)::timestamptz AND c.pool_alerted_for IS DISTINCT FROM c.waiting_since
        AND NOT EXISTS (SELECT 1 FROM conversation_handoffs h WHERE h.id = c.pending_handoff_id AND h.actor_type = 'ai'))
    OR (c.assignee_id IS NOT NULL AND c.waiting_since <= sqlc.narg(late_before)::timestamptz AND c.wait_alerted_for IS DISTINCT FROM c.waiting_since
        AND NOT (@sla::bool AND EXISTS (SELECT 1 FROM sla_clocks k WHERE k.subject_kind = 'conversation' AND k.subject_id = c.id
            AND k.kind IN ('first_response', 'next_response') AND k.met_at IS NULL AND k.state IN ('running', 'breached')))))
ORDER BY c.waiting_since, c.id
LIMIT @lim FOR UPDATE OF c SKIP LOCKED;

-- name: SetWaitAnnounced :exec
UPDATE conversations SET wait_alerted_for = CASE WHEN assignee_id IS NOT NULL THEN waiting_since ELSE wait_alerted_for END,
    pool_alerted_for = CASE WHEN assignee_id IS NULL THEN waiting_since ELSE pool_alerted_for END
WHERE id = ANY (@ids::uuid[]);

-- name: ClaimHandoffsToAnnounce :many
-- Conversations the AI handed over that nobody has taken and the team was
-- not told about: a new handoff, a customer who waits anew since (before
-- wait_before), or one announced before remind_before and not yet reminded of
-- (reminder). They are marked as told. A handoff or wait before floor is not
-- news.
WITH news AS (
    SELECT c.id, h.id AS handoff_id, NOT (h.announced_at IS NULL OR coalesce(c.waiting_since > h.announced_at, false)) AS reminder
    FROM conversations c JOIN conversation_handoffs h ON h.id = c.pending_handoff_id
    JOIN phone_numbers pn ON pn.id = c.phone_number_id
    WHERE c.status = 'open' AND c.pending_handoff_id IS NOT NULL AND c.assignee_id IS NULL AND c.no_reply_at IS NULL
      AND h.actor_type = 'ai' AND c.owner_type <> 'ai' AND c.routing_state <> 'pending' AND NOT pn.notification_only
      AND ((h.announced_at IS NULL AND h.created_at > @floor::timestamptz)
        OR (c.waiting_since > h.announced_at AND c.waiting_since <= @wait_before::timestamptz AND c.waiting_since > @floor::timestamptz)
        OR (h.reminded_at IS NULL AND h.announced_at <= @remind_before::timestamptz AND h.announced_at > @floor::timestamptz))
    ORDER BY h.id LIMIT @lim FOR UPDATE OF c SKIP LOCKED
), told AS (
    UPDATE conversation_handoffs h SET announced_at = CASE WHEN n.reminder THEN h.announced_at ELSE @at::timestamptz END,
        reminded_at = CASE WHEN n.reminder THEN @at::timestamptz END
    FROM news n WHERE h.id = n.handoff_id
)
UPDATE conversations c SET pool_alerted_for = c.waiting_since FROM news n WHERE c.id = n.id
RETURNING c.id, c.department_id, n.reminder::bool AS reminder;

-- name: ClaimWindowsClosing :many
-- Customers who wait for an answer and whose 24-hour window closes soon
-- (their last message between expired_before and closing_from), once per
-- message; also those of departments-sla (WindowsClosing). They are marked
-- as told.
WITH closing AS (
    SELECT c.id FROM conversations c JOIN phone_numbers pn ON pn.id = c.phone_number_id
    WHERE c.status = 'open' AND (c.waiting_since IS NOT NULL OR c.pending_handoff_id IS NOT NULL) AND c.no_reply_at IS NULL
      AND c.last_inbound_at <= @closing_from::timestamptz AND c.last_inbound_at > @expired_before::timestamptz
      AND (c.window_warned_at IS NULL OR c.window_warned_at < c.last_inbound_at)
      AND c.owner_type <> 'ai' AND c.routing_state <> 'pending' AND NOT pn.notification_only
    ORDER BY c.last_inbound_at, c.id LIMIT @lim FOR UPDATE OF c SKIP LOCKED
)
UPDATE conversations c SET window_warned_at = @at::timestamptz FROM closing x WHERE c.id = x.id
RETURNING c.id, c.department_id, c.assignee_id;

-- name: CountWaits :many
-- Who waits now, counted by who may answer (assignee, else department) and
-- by what the team was told about them: handed_over (waits for somebody to
-- take it over), untaken (nobody has taken it, longer than pool_before),
-- late (the assignee's, longer than late_before, unless a response target
-- covers it) and closing (told that the 24-hour window ends). one is any of
-- the conversations.
SELECT w.assignee_id, w.department_id, w.handed_over::bool AS handed_over, w.untaken::bool AS untaken, w.late::bool AS late,
    w.closing::bool AS closing, count(*)::bigint AS n, ((array_agg(w.id))[1])::uuid AS one
FROM (
    SELECT c.id, c.assignee_id, c.department_id,
        (c.assignee_id IS NULL AND c.pending_handoff_id IS NOT NULL) AS handed_over,
        (c.assignee_id IS NULL AND coalesce(c.waiting_since <= @pool_before::timestamptz, false)
            AND NOT EXISTS (SELECT 1 FROM conversation_handoffs h WHERE h.id = c.pending_handoff_id AND h.actor_type = 'ai')) AS untaken,
        (c.assignee_id IS NOT NULL AND coalesce(c.waiting_since <= @late_before::timestamptz, false)
            AND NOT (@sla::bool AND EXISTS (SELECT 1 FROM sla_clocks k WHERE k.subject_kind = 'conversation' AND k.subject_id = c.id
                AND k.kind IN ('first_response', 'next_response') AND k.met_at IS NULL AND k.state IN ('running', 'breached')))) AS late,
        coalesce(c.window_warned_at >= c.last_inbound_at AND c.last_inbound_at <= @closing_from::timestamptz
            AND c.last_inbound_at > @expired_before::timestamptz, false) AS closing
    FROM conversations c JOIN phone_numbers pn ON pn.id = c.phone_number_id
    WHERE c.status = 'open' AND (c.waiting_since IS NOT NULL OR c.pending_handoff_id IS NOT NULL) AND c.no_reply_at IS NULL
      AND c.owner_type <> 'ai' AND c.routing_state <> 'pending' AND NOT pn.notification_only
) w
WHERE w.handed_over OR w.untaken OR w.late OR w.closing
GROUP BY 1, 2, 3, 4, 5, 6;

-- name: GetWait :one
-- What a notification about one customer who waits says.
SELECT c.contact_id, c.last_inbound_at, coalesce(h.reason, '')::text AS reason
FROM conversations c LEFT JOIN conversation_handoffs h ON h.id = c.pending_handoff_id
WHERE c.id = @id;

-- name: LockWaitNotices :exec
-- One run at a time tells a workspace who waits (Service.tellWaiting).
SELECT pg_advisory_xact_lock(hashtextextended('messora.waits:' || app_tenant_id()::text, 0));

-- name: SetConversationStatus :one
UPDATE conversations SET status = @status,
    closed_at = CASE WHEN @status::text = 'closed' THEN now() END,
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: MarkConversationRead :one
UPDATE conversations SET unread_count = 0, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: TryLockUnreadConversations :many
-- Of these conversations, the ones still unread without a message newer than
-- as_of. One that somebody else holds, for example because a message is just
-- arriving, is left out: waiting for it with others locked is how deadlocks
-- come about.
SELECT c.* FROM conversations c
LEFT JOIN messages m ON m.id = c.last_message_id
WHERE c.id = ANY (@ids::uuid[]) AND c.unread_count > 0
  AND (c.last_message_id IS NULL OR m.created_at <= @as_of::timestamptz)
FOR UPDATE OF c SKIP LOCKED;

-- name: LockUnreadConversation :many
-- TryLockUnreadConversations for one conversation, waiting for it.
SELECT c.* FROM conversations c
LEFT JOIN messages m ON m.id = c.last_message_id
WHERE c.id = @id AND c.unread_count > 0
  AND (c.last_message_id IS NULL OR m.created_at <= @as_of::timestamptz)
FOR UPDATE OF c;

-- name: MarkConversationsRead :many
UPDATE conversations SET unread_count = 0, updated_at = now()
WHERE id = ANY (@ids::uuid[])
RETURNING *;

-- name: DatabaseNow :one
-- The clock messages are stored with (created_at).
SELECT clock_timestamp()::timestamptz AS at;

-- name: InsertConversationEvent :one
INSERT INTO conversation_events (conversation_id, kind, actor_type, actor_id, assignee_id)
VALUES (@conversation_id, @kind, @actor_type, sqlc.narg(actor_id), sqlc.narg(assignee_id))
RETURNING *;

-- name: ListConversationEvents :many
SELECT e.*, actor.name AS actor_name, assignee.name AS assignee_name
FROM conversation_events e
LEFT JOIN users actor ON actor.id = e.actor_id AND e.actor_type = 'user'
LEFT JOIN users assignee ON assignee.id = e.assignee_id
WHERE e.conversation_id = @conversation_id
ORDER BY e.id DESC
LIMIT @lim;

-- name: ListThreadMessages :many
-- A conversation's messages, newest first, before the cursor message;
-- mere events (a message was deleted) left out, as the AI reads them.
SELECT * FROM messages
WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id AND NOT message_is_notice(type, payload)
  AND (sqlc.narg(before_id)::uuid IS NULL OR id < sqlc.narg(before_id)::uuid)
ORDER BY id DESC
LIMIT @lim;

-- name: ListInboxThreadMessages :many
-- ListThreadMessages for the inbox: a reaction whose target message is
-- stored is left out, it is shown on the target (ListReactionsToWAMIDs).
-- Reactions to messages older than our history stay as rows.
SELECT * FROM messages m
WHERE m.contact_id = @contact_id AND m.phone_number_id = @phone_number_id
  AND (sqlc.narg(before_id)::uuid IS NULL OR m.id < sqlc.narg(before_id)::uuid)
  AND NOT (m.type = 'reaction' AND EXISTS (
      SELECT 1 FROM messages t WHERE t.wamid = m.payload -> 'reaction' ->> 'message_id'))
ORDER BY m.id DESC
LIMIT @lim;

-- name: ListMediaForMessages :many
SELECT * FROM media_files WHERE message_id = ANY(@message_ids::uuid[]) ORDER BY id;

-- name: ListMessageAuthors :many
-- The people among those who created messages (an API key's id is none).
SELECT id, name FROM users WHERE id = ANY(@ids::uuid[]);

-- name: GetAssignableUser :one
-- Conversations can only be assigned to active users who can read them.
SELECT u.id, u.name FROM users u
WHERE u.id = @id AND u.status = 'active' AND EXISTS (
    SELECT 1 FROM tenant_memberships m JOIN role_permissions rp ON rp.role_id = m.role_id
    WHERE m.user_id = u.id AND m.status = 'active' AND rp.permission_key IN ('conversations.read', 'conversations.read_all'));

-- name: ListAssignees :many
-- Who a conversation can be given to: active members who can read
-- conversations, their status, their open conversations (how many of those
-- wait for an answer, and wait too long) and their open tickets (and those
-- past their target; sla: departments-sla is active). With include_inactive
-- also those who can no longer, but still have open conversations.
WITH conv AS (
    SELECT c.assignee_id, count(*) AS open_count, count(*) FILTER (WHERE c.waiting_since IS NOT NULL) AS waiting_count,
        count(*) FILTER (WHERE c.waiting_since IS NOT NULL
            AND conversation_overdue(c.id, c.waiting_since, @late_before::timestamptz, @sla::bool)) AS overdue_count
    FROM conversations c
    WHERE c.assignee_id IS NOT NULL AND c.status = 'open'
      AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
    GROUP BY c.assignee_id
), tick AS (
    SELECT t.assignee_id, count(*) AS open_count, count(*) FILTER (WHERE @sla::bool AND EXISTS (
            SELECT 1 FROM sla_clocks k WHERE k.subject_kind = 'ticket' AND k.subject_id = t.id
              AND k.state = 'breached' AND k.met_at IS NULL)) AS overdue_count
    FROM tickets t
    WHERE t.assignee_id IS NOT NULL AND t.status NOT IN ('resolved', 'closed')
    GROUP BY t.assignee_id
)
SELECT u.id, u.name, current_member_status(u.id)::text AS status,
    coalesce(conv.open_count, 0)::bigint AS open_count, coalesce(conv.waiting_count, 0)::bigint AS waiting_count,
    coalesce(conv.overdue_count, 0)::bigint AS overdue_count,
    coalesce(tick.open_count, 0)::bigint AS ticket_count, coalesce(tick.overdue_count, 0)::bigint AS overdue_ticket_count,
    can.assignable::bool AS active
FROM users u
CROSS JOIN LATERAL (SELECT u.status = 'active' AND EXISTS (
    SELECT 1 FROM tenant_memberships m JOIN role_permissions rp ON rp.role_id = m.role_id
    WHERE m.user_id = u.id AND m.status = 'active' AND rp.permission_key IN ('conversations.read', 'conversations.read_all')) AS assignable) can
LEFT JOIN conv ON conv.assignee_id = u.id
LEFT JOIN tick ON tick.assignee_id = u.id
WHERE can.assignable OR (@include_inactive::bool AND conv.open_count > 0)
ORDER BY lower(u.name), u.id;

-- name: ListConversationsChangedSince :many
-- Realtime re-sync after missed events: conversations changed at or after
-- since, oldest change first, limited to what the viewer may read (see
-- ListConversations) and to one channel's audience.
SELECT c.* FROM conversations c
WHERE c.updated_at >= @since
  AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
  AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
           OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
  AND (NOT @only_unassigned::bool OR c.assignee_id IS NULL)
  AND (sqlc.narg(assignee_id)::uuid IS NULL OR c.assignee_id = sqlc.narg(assignee_id)::uuid)
  AND (sqlc.narg(id)::uuid IS NULL OR c.id = sqlc.narg(id)::uuid)
  AND (sqlc.narg(department_id)::uuid IS NULL OR c.department_id = sqlc.narg(department_id)::uuid)
ORDER BY c.updated_at, c.id
LIMIT @lim;

-- name: ThreadHasTemplateAsset :one
-- Whether a template message of the thread showed the library file as its
-- header or a carousel card's (messages.template_snapshot).
SELECT EXISTS (
    SELECT 1 FROM messages
    WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id AND template_snapshot IS NOT NULL
      AND (template_snapshot @> jsonb_build_object('header', jsonb_build_object('media', jsonb_build_object('asset_id', @asset_id::text)))
        OR template_snapshot @> jsonb_build_object('cards', jsonb_build_array(
             jsonb_build_object('header', jsonb_build_object('media', jsonb_build_object('asset_id', @asset_id::text))))))
)::boolean AS found;

-- name: ThreadHasMediaAsset :one
-- Whether a message of the thread was sent with the library file as its
-- media (the stored payload keeps the file's id).
SELECT EXISTS (
    SELECT 1 FROM messages
    WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id AND direction = 'outbound'
      AND type IN ('image', 'video', 'audio', 'document')
      AND payload -> type ->> 'messora_asset_id' = @asset_id::text
)::boolean AS found;

-- name: LatestInboundForReceipt :one
-- The newest customer message of a conversation Meta knows by wamid: one
-- read receipt on it covers every earlier message. Imported ones are from
-- before the number was here.
SELECT * FROM messages
WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id
  AND direction = 'inbound' AND wamid IS NOT NULL AND source <> 'history'
ORDER BY occurred_at DESC, id DESC
LIMIT 1;

-- ── What customers asked for (requests.go) ─────────────────────────────────
-- Each reads only the conversations the viewer may read, by the rule of
-- ListConversations.

-- name: CountWritingCustomers :one
WITH seen AS (
    SELECT c.id, c.contact_id, c.phone_number_id FROM conversations c
    WHERE c.last_inbound_at >= @from_at::timestamptz
      AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
           OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
           OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
               OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
               OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
      AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
      AND (sqlc.narg(numbers)::uuid[] IS NULL OR c.phone_number_id = ANY (sqlc.narg(numbers)::uuid[]))
)
SELECT count(DISTINCT s.contact_id) FROM seen s
JOIN messages m ON m.contact_id = s.contact_id AND m.phone_number_id = s.phone_number_id
WHERE m.direction = 'inbound' AND m.type <> 'reaction' AND m.occurred_at >= @from_at::timestamptz AND m.occurred_at < @to_at::timestamptz;

-- name: CustomerChoices :many
-- The buttons and list options customers tapped, by their text.
WITH seen AS (
    SELECT c.id, c.contact_id, c.phone_number_id FROM conversations c
    WHERE c.last_inbound_at >= @from_at::timestamptz
      AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
           OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
           OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
               OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
               OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
      AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
      AND (sqlc.narg(numbers)::uuid[] IS NULL OR c.phone_number_id = ANY (sqlc.narg(numbers)::uuid[]))
)
SELECT btrim(m.body)::text AS text, count(*) AS taps, count(DISTINCT s.contact_id) AS customers, count(*) OVER () AS choices
FROM seen s JOIN messages m ON m.contact_id = s.contact_id AND m.phone_number_id = s.phone_number_id
WHERE m.direction = 'inbound' AND m.type IN ('button', 'interactive') AND btrim(m.body) <> ''
  AND m.occurred_at >= @from_at::timestamptz AND m.occurred_at < @to_at::timestamptz
GROUP BY btrim(m.body) ORDER BY count(*) DESC, 1 LIMIT @lim;

-- name: HandoverReasons :many
-- Why conversations went to a person, and how many of them have a need.
WITH seen AS (
    SELECT c.id, c.contact_id, c.phone_number_id FROM conversations c
    WHERE true
      AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
           OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
           OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
               OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
               OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
      AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
      AND (sqlc.narg(numbers)::uuid[] IS NULL OR c.phone_number_id = ANY (sqlc.narg(numbers)::uuid[]))
)
SELECT h.reason, count(*) AS handovers, count(*) FILTER (WHERE btrim(h.detected_need) <> '') AS needs
FROM seen s JOIN conversation_handoffs h ON h.conversation_id = s.id
WHERE h.to_type <> 'ai' AND h.created_at >= @from_at::timestamptz AND h.created_at < @to_at::timestamptz
GROUP BY h.reason ORDER BY count(*) DESC, h.reason;

-- name: CustomerNeeds :many
WITH seen AS (
    SELECT c.id, c.contact_id, c.phone_number_id FROM conversations c
    WHERE true
      AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
           OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
           OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
               OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
               OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
      AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
      AND (sqlc.narg(numbers)::uuid[] IS NULL OR c.phone_number_id = ANY (sqlc.narg(numbers)::uuid[]))
)
SELECT h.id, h.conversation_id, h.detected_need, h.reason, h.created_at
FROM seen s JOIN conversation_handoffs h ON h.conversation_id = s.id
WHERE h.to_type <> 'ai' AND btrim(h.detected_need) <> '' AND h.created_at >= @from_at::timestamptz AND h.created_at < @to_at::timestamptz
  AND (sqlc.narg(before_id)::uuid IS NULL OR h.id < sqlc.narg(before_id)::uuid)
ORDER BY h.id DESC LIMIT @lim;
