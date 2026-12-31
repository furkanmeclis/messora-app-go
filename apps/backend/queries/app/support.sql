-- Support tickets and feedback (docs/SUPPORT.md). Workspace
-- queries run as the company (row-level security; internal notes are
-- hidden by the hide_internal policies); Platform* queries run with the
-- platform role across companies.

-- ── Tickets ────────────────────────────────────────────────────────────────

-- name: InsertSupportTicket :one
INSERT INTO support_tickets (category, priority, subject, description, context, source, created_by,
    first_response_due_at, resolution_due_at)
VALUES (@category, @priority, @subject, @description, @context, @source, sqlc.narg(created_by),
    sqlc.narg(first_response_due_at), sqlc.narg(resolution_due_at))
RETURNING *;

-- name: ListSupportTickets :many
-- The workspace's tickets, latest activity first.
SELECT sqlc.embed(s), u.name AS creator_name, u.email AS creator_email,
    (SELECT count(*) FROM support_messages m WHERE m.ticket_id = s.id AND m.event IS NULL)::bigint AS reply_count
FROM support_tickets s
LEFT JOIN users u ON u.id = s.created_by
WHERE (sqlc.narg(status)::text IS NULL OR s.status = sqlc.narg(status)::text)
  AND (sqlc.narg(created_by)::uuid IS NULL OR s.created_by = sqlc.narg(created_by)::uuid)
ORDER BY s.last_activity_at DESC, s.id DESC
LIMIT @lim;

-- name: GetSupportTicket :one
SELECT * FROM support_tickets WHERE id = @id;

-- name: GetSupportTicketForUpdate :one
SELECT * FROM support_tickets WHERE id = @id FOR UPDATE;

-- name: CountUnreadSupportTickets :one
-- Tickets of @user with a support reply the person has not opened yet.
SELECT count(*)::bigint FROM support_tickets
WHERE created_by = @user_id AND last_support_reply_at IS NOT NULL
  AND last_support_reply_at > coalesce(customer_seen_at, '-infinity'::timestamptz);

-- name: CountOpenSupportTickets :one
SELECT count(*)::bigint FROM support_tickets WHERE status IN ('open', 'pending');

-- name: MarkSupportTicketSeen :exec
UPDATE support_tickets SET customer_seen_at = now() WHERE id = @id;

-- name: SetSupportTicketStatus :one
-- A status change (by either side); resolved_at and closed_at follow it.
UPDATE support_tickets SET
    status = @status,
    resolved_at = CASE WHEN @status = 'resolved' THEN now() WHEN @status IN ('open', 'pending') THEN NULL ELSE resolved_at END,
    closed_at = CASE WHEN @status = 'closed' THEN now() ELSE NULL END,
    last_activity_at = now(),
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: TouchSupportTicket :exec
UPDATE support_tickets SET last_activity_at = now(), updated_at = now() WHERE id = @id;

-- name: RecordSupportReply :one
-- A public reply of the support team: the first response, the reply the
-- customer has not seen yet, and the ticket's new status.
UPDATE support_tickets SET
    status = @status,
    first_responded_at = coalesce(first_responded_at, now()),
    last_support_reply_at = now(),
    resolved_at = CASE WHEN @status = 'resolved' THEN now() WHEN @status IN ('open', 'pending') THEN NULL ELSE resolved_at END,
    closed_at = CASE WHEN @status = 'closed' THEN now() ELSE NULL END,
    last_activity_at = now(),
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: UpdateSupportTicketFields :one
UPDATE support_tickets SET
    priority = coalesce(sqlc.narg(priority), priority),
    category = coalesce(sqlc.narg(category), category),
    assignee_id = CASE WHEN @set_assignee::boolean THEN sqlc.narg(assignee_id) ELSE assignee_id END,
    first_response_due_at = CASE WHEN @set_due::boolean THEN sqlc.narg(first_response_due_at) ELSE first_response_due_at END,
    resolution_due_at = CASE WHEN @set_due::boolean THEN sqlc.narg(resolution_due_at) ELSE resolution_due_at END,
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: RateSupportTicket :one
UPDATE support_tickets SET rating = @rating, rating_comment = @rating_comment, rated_at = now(), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: MergeSupportTicket :one
UPDATE support_tickets SET merged_into = @merged_into, status = 'closed', closed_at = now(),
    last_activity_at = now(), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: AutoCloseSupportTickets :many
-- Tickets waiting for the customer (or resolved) without activity since
-- @before are closed.
UPDATE support_tickets SET status = 'closed', closed_at = now(), last_activity_at = now(), updated_at = now()
WHERE status IN ('pending', 'resolved') AND last_activity_at < @before AND tenant_id IS NOT NULL
RETURNING *;

-- ── Messages ───────────────────────────────────────────────────────────────

-- name: InsertSupportMessage :one
INSERT INTO support_messages (ticket_id, author_kind, author_id, body, internal, event, event_data)
VALUES (@ticket_id, @author_kind, sqlc.narg(author_id), @body, @internal, sqlc.narg(event), @event_data)
RETURNING *;

-- name: ListSupportMessages :many
-- A ticket's thread, oldest first; internal notes only with @include_internal
-- (and only for the platform role: the application role never sees them).
SELECT sqlc.embed(m), u.name AS author_name, u.email AS author_email
FROM support_messages m
LEFT JOIN users u ON u.id = m.author_id
WHERE m.ticket_id = @ticket_id AND (@include_internal::boolean OR NOT m.internal)
ORDER BY m.created_at, m.id;

-- ── Attachments ────────────────────────────────────────────────────────────

-- name: InsertSupportAttachment :one
INSERT INTO support_attachments (storage_key, filename, content_type, size_bytes, uploader_kind, uploaded_by)
VALUES (@storage_key, @filename, @content_type, @size_bytes, @uploader_kind, sqlc.narg(uploaded_by))
RETURNING *;

-- name: GetSupportAttachment :one
SELECT * FROM support_attachments WHERE id = @id;

-- name: LinkSupportAttachments :many
-- Links @uploaded_by's unlinked uploads to a ticket (and a message) or a
-- feedback item.
UPDATE support_attachments SET
    ticket_id = sqlc.narg(ticket_id),
    message_id = sqlc.narg(message_id),
    feedback_id = sqlc.narg(feedback_id),
    internal = @internal
WHERE id = ANY(@ids::uuid[]) AND uploaded_by = @uploaded_by AND ticket_id IS NULL AND feedback_id IS NULL AND feedback_response_id IS NULL
RETURNING *;

-- name: ListSupportAttachments :many
-- A ticket's files (internal ones only for the platform role).
SELECT * FROM support_attachments WHERE ticket_id = @ticket_id ORDER BY created_at, id;

-- name: ListFeedbackAttachments :many
SELECT * FROM support_attachments WHERE feedback_id = ANY(@ids::uuid[]) ORDER BY created_at, id;

-- name: MoveFeedbackAttachments :exec
-- A feedback item turned into a ticket brings its files along.
UPDATE support_attachments SET ticket_id = @ticket_id WHERE feedback_id = @feedback_id;

-- name: ListStaleSupportAttachments :many
SELECT * FROM support_attachments WHERE ticket_id IS NULL AND feedback_id IS NULL AND feedback_response_id IS NULL AND created_at < @before
ORDER BY created_at LIMIT @lim;

-- name: DeleteSupportAttachment :exec
DELETE FROM support_attachments WHERE id = @id;

-- ── Feedback ───────────────────────────────────────────────────────────────

-- name: InsertFeedbackItem :one
INSERT INTO feedback_items (rating, message, page_url, context, created_by)
VALUES (@rating, @message, @page_url, @context, sqlc.narg(created_by))
RETURNING *;

-- name: GetFeedbackItem :one
SELECT * FROM feedback_items WHERE id = @id;

-- name: UpdateFeedbackItem :one
UPDATE feedback_items SET
    tags = coalesce(sqlc.narg(tags)::text[], tags),
    status = coalesce(sqlc.narg(status), status),
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: ConvertFeedbackItem :one
UPDATE feedback_items SET ticket_id = @ticket_id, status = 'converted', updated_at = now()
WHERE id = @id AND ticket_id IS NULL
RETURNING *;

-- ── Platform ───────────────────────────────────────────────────────────────

-- name: PlatformListSupportTickets :many
-- Every company's tickets for the support inbox (platform role).
SELECT sqlc.embed(s), t.name AS tenant_name, t.slug AS tenant_slug,
    u.name AS creator_name, u.email AS creator_email, a.name AS assignee_name,
    lt.name AS linked_tenant_name, lt.slug AS linked_tenant_slug
FROM support_tickets s
LEFT JOIN tenants t ON t.id = s.tenant_id
LEFT JOIN tenants lt ON lt.id = s.linked_tenant_id
LEFT JOIN users u ON u.id = s.created_by
LEFT JOIN users a ON a.id = s.assignee_id
WHERE (sqlc.narg(status)::text IS NULL OR s.status = sqlc.narg(status)::text)
  AND (sqlc.narg(source)::text IS NULL OR s.source = sqlc.narg(source)::text)
  AND (sqlc.narg(category)::text IS NULL OR s.category = sqlc.narg(category)::text)
  AND (sqlc.narg(priority)::text IS NULL OR s.priority = sqlc.narg(priority)::text)
  AND (sqlc.narg(tenant_id)::uuid IS NULL OR s.tenant_id = sqlc.narg(tenant_id)::uuid)
  AND (sqlc.narg(assignee_id)::uuid IS NULL OR s.assignee_id = sqlc.narg(assignee_id)::uuid)
  AND (NOT @unassigned::boolean OR s.assignee_id IS NULL)
  AND (sqlc.narg(q)::text IS NULL OR s.subject ILIKE '%' || sqlc.narg(q)::text || '%'
       OR s.number::text = ltrim(regexp_replace(sqlc.narg(q)::text, '(?i)^msr-t-', ''), '0')
       OR t.name ILIKE '%' || sqlc.narg(q)::text || '%'
       OR s.requester_email ILIKE '%' || sqlc.narg(q)::text || '%')
ORDER BY s.last_activity_at DESC, s.id DESC
LIMIT @lim;

-- name: PlatformGetSupportTicket :one
SELECT sqlc.embed(s), t.name AS tenant_name, t.slug AS tenant_slug,
    u.name AS creator_name, u.email AS creator_email, u.locale AS creator_locale, a.name AS assignee_name,
    lt.name AS linked_tenant_name, lt.slug AS linked_tenant_slug
FROM support_tickets s
LEFT JOIN tenants t ON t.id = s.tenant_id
LEFT JOIN tenants lt ON lt.id = s.linked_tenant_id
LEFT JOIN users u ON u.id = s.created_by
LEFT JOIN users a ON a.id = s.assignee_id
WHERE s.id = @id;

-- name: PlatformSupportStatusCounts :many
SELECT status, count(*)::bigint AS n FROM support_tickets GROUP BY status;

-- name: PlatformListFeedback :many
SELECT sqlc.embed(f), t.name AS tenant_name, t.slug AS tenant_slug, u.name AS creator_name, u.email AS creator_email
FROM feedback_items f
JOIN tenants t ON t.id = f.tenant_id
LEFT JOIN users u ON u.id = f.created_by
WHERE (sqlc.narg(status)::text IS NULL OR f.status = sqlc.narg(status)::text)
  AND (sqlc.narg(rating)::smallint IS NULL OR f.rating = sqlc.narg(rating)::smallint)
  AND (sqlc.narg(tag)::text IS NULL OR sqlc.narg(tag)::text = ANY(f.tags))
ORDER BY f.created_at DESC, f.id DESC
LIMIT @lim;

-- name: ListSupportCannedResponses :many
SELECT * FROM support_canned_responses ORDER BY title, id;

-- name: InsertSupportCannedResponse :one
INSERT INTO support_canned_responses (title, body, locale, created_by)
VALUES (@title, @body, @locale, sqlc.narg(created_by))
RETURNING *;

-- name: UpdateSupportCannedResponse :one
UPDATE support_canned_responses SET
    title = coalesce(sqlc.narg(title), title),
    body = coalesce(sqlc.narg(body), body),
    locale = coalesce(sqlc.narg(locale), locale),
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: DeleteSupportCannedResponse :execrows
DELETE FROM support_canned_responses WHERE id = @id;

-- name: GetPlatformAdmin :one
-- An active platform admin (ticket assignment).
SELECT id, email, name, locale FROM users WHERE id = @id AND is_platform_admin AND status = 'active';

-- name: GetFeedbackIDByTicket :one
SELECT id FROM feedback_items WHERE ticket_id = @ticket_id ORDER BY created_at LIMIT 1;

-- ── Inbound e-mail ─────────────────────────────────────────────────────────
-- Platform role: e-mail tickets have no company.

-- name: InsertEmailSupportTicket :one
INSERT INTO support_tickets (tenant_id, category, priority, subject, description, context, source,
    requester_email, requester_name, requester_locale, inbound_address, linked_user_id, linked_tenant_id,
    first_response_due_at, resolution_due_at)
VALUES (NULL, @category, @priority, @subject, @description, @context, 'email',
    @requester_email, @requester_name, @requester_locale, @inbound_address, sqlc.narg(linked_user_id),
    sqlc.narg(linked_tenant_id), sqlc.narg(first_response_due_at), sqlc.narg(resolution_due_at))
RETURNING *;

-- name: InsertEmailSupportMessage :one
-- A message that came or went by e-mail; its tenant follows the ticket's.
INSERT INTO support_messages (tenant_id, ticket_id, author_kind, author_id, body, internal, event, event_data,
    email_message_id, email_meta, body_html)
VALUES (sqlc.narg(tenant_id), @ticket_id, @author_kind, sqlc.narg(author_id), @body, false, sqlc.narg(event), '{}'::jsonb,
    sqlc.narg(email_message_id), sqlc.narg(email_meta), sqlc.narg(body_html))
RETURNING *;

-- name: InsertSupportAttachmentFor :one
-- An attachment of an e-mail, linked at once; its tenant follows the ticket's.
INSERT INTO support_attachments (tenant_id, ticket_id, message_id, storage_key, filename, content_type, size_bytes,
    uploader_kind, uploaded_by)
VALUES (sqlc.narg(tenant_id), @ticket_id, sqlc.narg(message_id), @storage_key, @filename, @content_type, @size_bytes,
    @uploader_kind, sqlc.narg(uploaded_by))
RETURNING *;

-- name: FindSupportTicketByEmailMessageID :one
-- The ticket of a thread one of @ids (Message-IDs of In-Reply-To and
-- References) belongs to, the latest message first.
SELECT ticket_id FROM support_messages
WHERE email_message_id = ANY(@ids::text[])
ORDER BY created_at DESC LIMIT 1;

-- name: GetSupportTicketByNumber :one
SELECT * FROM support_tickets WHERE number = @number;

-- name: ListSupportTicketEmailIDs :many
-- The Message-IDs of a ticket's e-mail thread, oldest first.
SELECT email_message_id::text FROM support_messages
WHERE ticket_id = @ticket_id AND email_message_id IS NOT NULL
ORDER BY created_at, id;

-- name: SetSupportMessageEmailID :exec
UPDATE support_messages SET email_message_id = @email_message_id, email_meta = @email_meta WHERE id = @id;

-- name: PlatformAutoCloseEmailTickets :many
-- E-mail tickets (no company) waiting for the requester (or resolved)
-- without activity since @before are closed.
UPDATE support_tickets SET status = 'closed', closed_at = now(), last_activity_at = now(), updated_at = now()
WHERE tenant_id IS NULL AND status IN ('pending', 'resolved') AND last_activity_at < @before
RETURNING *;

-- name: PlatformSupportTicketsToAlert :many
-- Open tickets of @categories whose resolution is due before @before and
-- that were not alerted yet (every company's and the e-mail tickets).
SELECT * FROM support_tickets
WHERE category = ANY(@categories::text[]) AND status IN ('open', 'pending')
  AND resolution_due_at IS NOT NULL AND resolution_due_at < @before AND sla_alerted_at IS NULL
ORDER BY resolution_due_at
LIMIT 100;

-- name: MarkSupportTicketAlerted :exec
UPDATE support_tickets SET sla_alerted_at = now() WHERE id = @id;

-- name: InsertSupportInboundEmail :one
-- Claims an inbound e-mail: a new id, or one whose earlier attempt failed
-- (or stalled in processing for 10 minutes); nothing when it was handled.
INSERT INTO support_inbound_emails (email_id, from_email, to_address, subject)
VALUES (@email_id, @from_email, @to_address, @subject)
ON CONFLICT (email_id) DO UPDATE SET status = 'processing', reason = '', updated_at = now()
    WHERE support_inbound_emails.status = 'failed'
       OR (support_inbound_emails.status = 'processing' AND support_inbound_emails.updated_at < now() - interval '10 minutes')
RETURNING *;

-- name: FinishSupportInboundEmail :exec
UPDATE support_inbound_emails SET status = @status, reason = @reason, ticket_id = sqlc.narg(ticket_id),
    to_address = coalesce(nullif(@to_address::text, ''), to_address), updated_at = now()
WHERE email_id = @email_id;

-- name: CountSupportInboundFromSender :one
-- Mail of @from_email since @since that became a ticket or a reply.
SELECT count(*)::bigint FROM support_inbound_emails
WHERE lower(from_email) = lower(@from_email) AND received_at >= @since AND status IN ('ticket', 'reply');

-- name: ListSupportInboundEmails :many
SELECT * FROM support_inbound_emails ORDER BY received_at DESC LIMIT @lim;

-- name: PlatformListStaleEmailAttachments :many
-- Unsent uploads of the support team for e-mail tickets (no company).
SELECT * FROM support_attachments
WHERE tenant_id IS NULL AND ticket_id IS NULL AND feedback_id IS NULL AND feedback_response_id IS NULL AND created_at < @before
ORDER BY created_at LIMIT @lim;

-- name: GetSupportMessage :one
SELECT * FROM support_messages WHERE id = @id;
