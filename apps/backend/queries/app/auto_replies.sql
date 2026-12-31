-- Automatic greeting and away messages (docs/AUTO_REPLIES.md).

-- name: AutoReplyThreads :many
-- The latest messages of contacts, newest first, as the detector reads them:
-- times, text and whether an earlier message was itself taken as automatic.
SELECT m.id, m.contact_id, m.phone_number_id, m.direction, m.type, m.body, m.source, m.status, m.occurred_at,
    coalesce(m.sent_at, m.created_at)::timestamptz AS sent_at,
    m.delivered_at, m.read_at,
    (m.direction = 'inbound' AND (coalesce(jsonb_typeof(m.payload -> 'context') = 'object', false)
        OR coalesce(jsonb_typeof(m.payload -> 'referral') = 'object', false) OR m.reply_to_wamid IS NOT NULL))::bool AS quoted,
    coalesce(k.verdict, '')::text AS verdict
FROM unnest(@contact_ids::uuid[]) AS c (id)
CROSS JOIN LATERAL (
    SELECT x.* FROM messages x WHERE x.contact_id = c.id AND x.occurred_at > @since::timestamptz
      AND x.type <> 'reaction'
    ORDER BY x.id DESC LIMIT @per_contact
) m
LEFT JOIN auto_reply_checks k ON k.message_id = m.id
ORDER BY m.contact_id, m.occurred_at DESC, m.id DESC;

-- name: InsertAutoReplyCheck :one
INSERT INTO auto_reply_checks (message_id, contact_id, phone_number_id, verdict, decided_by, signals, phrase, delay_seconds,
    reference_message_id, awaiting, held, due_at, skipped, new_contact, ai_state, text_hash)
VALUES (@message_id, @contact_id, @phone_number_id, @verdict, @decided_by, @signals, sqlc.narg(phrase), sqlc.narg(delay_seconds),
    sqlc.narg(reference_message_id), @awaiting, @held, sqlc.narg(due_at), @skipped, @new_contact, @ai_state, @text_hash)
ON CONFLICT (message_id) DO NOTHING
RETURNING *;

-- name: GetAutoReplyCheck :one
SELECT * FROM auto_reply_checks WHERE message_id = @message_id;

-- name: LockAutoReplyCheck :one
SELECT * FROM auto_reply_checks WHERE message_id = @message_id FOR UPDATE;

-- name: ListAutoReplyChecks :many
SELECT * FROM auto_reply_checks WHERE message_id = ANY (@message_ids::uuid[]);

-- name: SaveAutoReplyCheck :one
UPDATE auto_reply_checks SET verdict = @verdict, decided_by = @decided_by, signals = @signals, phrase = sqlc.narg(phrase),
    delay_seconds = sqlc.narg(delay_seconds), reference_message_id = sqlc.narg(reference_message_id), awaiting = @awaiting,
    held = @held, due_at = sqlc.narg(due_at), skipped = @skipped, campaign_id = sqlc.narg(campaign_id),
    recipient_id = sqlc.narg(recipient_id), tag_id = sqlc.narg(tag_id), ai_state = @ai_state, ai_usage_id = sqlc.narg(ai_usage_id),
    corrected_by = sqlc.narg(corrected_by), corrected_at = sqlc.narg(corrected_at), updated_at = now()
WHERE message_id = @message_id
RETURNING *;

-- name: ClaimAutoReplyAI :execrows
-- One question to the AI per message, however often its task runs.
UPDATE auto_reply_checks SET ai_state = 'asked', updated_at = now()
WHERE message_id = @message_id AND ai_state = 'queued';

-- name: AutoRepliesMeasuredBy :many
-- Recent replies whose decision used (or still waits for) the delivery
-- state of this message of ours.
SELECT message_id FROM auto_reply_checks
WHERE reference_message_id = @reference_message_id AND corrected_at IS NULL AND decided_by <> 'same_text'
  AND created_at > now() - interval '1 hour';

-- name: AutoRepliesDue :many
-- Undecided messages whose time is up (their task was lost).
SELECT message_id FROM auto_reply_checks WHERE due_at IS NOT NULL AND due_at < @before::timestamptz ORDER BY due_at LIMIT 200;

-- name: GetAutoReplyCorrection :one
SELECT automatic FROM auto_reply_corrections WHERE contact_id = @contact_id AND text_hash = @text_hash;

-- name: UpsertAutoReplyCorrection :exec
INSERT INTO auto_reply_corrections (contact_id, text_hash, automatic, created_by)
VALUES (@contact_id, @text_hash, @automatic, sqlc.narg(created_by))
ON CONFLICT (tenant_id, contact_id, text_hash) DO UPDATE SET automatic = excluded.automatic, created_by = excluded.created_by, updated_at = now();

-- name: TakeAutoReplyAIUse :execrows
-- Counts one question of the month unless the cap is reached.
INSERT INTO auto_reply_ai_months AS k (month, used)
SELECT @month::date, 1 WHERE @lim::bigint > 0
ON CONFLICT (tenant_id, month) DO UPDATE SET used = k.used + 1 WHERE k.used < @lim::bigint;

-- name: AutoReplyAIUsed :one
SELECT coalesce((SELECT used FROM auto_reply_ai_months WHERE month = @month::date), 0)::bigint AS used;

-- name: AddAutoReplyTag :exec
-- Gives the contact the tag and remembers that nothing else did; a tag they
-- have already, or one that was deleted, changes nothing.
WITH added AS (
    INSERT INTO contact_tags (contact_id, tag_id)
    SELECT @contact_id::uuid, t.id FROM tags t WHERE t.id = @tag_id::uuid
    ON CONFLICT DO NOTHING RETURNING contact_id, tag_id
)
INSERT INTO auto_reply_tags (contact_id, tag_id) SELECT contact_id, tag_id FROM added;

-- name: RemoveAutoReplyTag :execrows
-- Takes back a tag only automatic replies gave, when no other automatic
-- reply of the contact stands for it.
DELETE FROM contact_tags ct USING auto_reply_tags p
WHERE p.contact_id = ct.contact_id AND p.tag_id = ct.tag_id AND ct.contact_id = @contact_id AND ct.tag_id = @tag_id
  AND NOT EXISTS (SELECT 1 FROM auto_reply_checks k
      WHERE k.contact_id = @contact_id AND k.tag_id = @tag_id AND k.verdict = 'automatic' AND k.message_id <> @message_id);

-- name: UncountUnread :execrows
-- Takes one message back from the unread count, unless somebody read the
-- conversation since: it is among the last unread_count counted ones.
UPDATE conversations c SET unread_count = c.unread_count - 1, updated_at = now()
WHERE c.id = @id AND c.unread_count > (
    SELECT count(*) FROM messages m LEFT JOIN auto_reply_checks k ON k.message_id = m.id
    WHERE m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id AND m.direction = 'inbound'
      AND m.id > @message_id::uuid AND NOT ('unread' = ANY (coalesce(k.skipped, '{}'))));

-- name: CountUnread :exec
UPDATE conversations SET unread_count = unread_count + 1, updated_at = now() WHERE id = @id;

-- name: RefreshWaiting :one
-- Since when the customer waits, after a message began or stopped to count:
-- since their first counted message after our last one and after a member
-- said that no answer is needed. One that was handed over and that nobody has
-- taken goes on waiting: a person was asked for.
WITH first AS (
    SELECT min(m.occurred_at) AS at
    FROM conversations c
    JOIN messages m ON m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id AND m.direction = 'inbound'
    LEFT JOIN auto_reply_checks k ON k.message_id = m.id
    WHERE c.id = @id AND m.type NOT IN ('reaction', 'system') AND m.source <> 'history'
      -- A poll or a GIF waits, an event or what is in the phone only does
      -- not (awaitsReply in messaging/conversation.go).
      AND NOT message_is_notice(m.type, m.payload)
      AND NOT (m.type = 'unsupported' AND m.payload @> '{"errors": [{"code": 131060}]}')
      -- What a member said, not the operator's tidying up: that went by the label.
      AND m.created_at > coalesce(CASE WHEN NOT EXISTS (SELECT 1 FROM no_reply_items i JOIN no_reply_batches b ON b.id = i.batch_id
          WHERE i.conversation_id = c.id AND i.no_reply_at = c.no_reply_at AND b.kind = 'cleanup') THEN c.no_reply_at END, '-infinity')
      AND NOT (coalesce(k.skipped, '{}') && ARRAY['unread', 'notifications']) AND coalesce(k.verdict, '') <> 'automatic'
      AND m.id > coalesce((SELECT o.id FROM messages o
          WHERE o.contact_id = c.contact_id AND o.phone_number_id = c.phone_number_id AND o.direction = 'outbound'
            AND o.type <> 'reaction' AND o.campaign_id IS NULL AND o.status NOT IN ('failed', 'cancelled')
          ORDER BY o.id DESC LIMIT 1), '00000000-0000-0000-0000-000000000000'::uuid)
)
UPDATE conversations c SET waiting_since = coalesce(first.at, CASE WHEN c.pending_handoff_id IS NOT NULL THEN c.waiting_since END),
    no_reply_at = CASE WHEN first.at IS NULL THEN c.no_reply_at END,
    no_reply_from = CASE WHEN first.at IS NULL THEN c.no_reply_from END, updated_at = now()
FROM first WHERE c.id = @id
RETURNING c.*;

-- name: InboundDeferred :one
SELECT EXISTS (SELECT 1 FROM deferred_inbound_messages WHERE message_id = @message_id);

-- name: QuietLastMessage :one
-- Whether the conversation's last message is one nobody is notified of.
SELECT EXISTS (SELECT 1 FROM conversations c JOIN auto_reply_checks k ON k.message_id = c.last_message_id
    WHERE c.id = @id AND 'notifications' = ANY (k.skipped));

-- name: UndoRecipientReplied :execrows
-- The reply that counted was automatic: it counts no more, nor does what
-- the AI read from it. A label a person or a tapped button gave stays.
UPDATE campaign_recipients SET replied_at = NULL, reply_message_id = NULL,
    reaction = CASE WHEN reaction_source = 'ai' THEN NULL ELSE reaction END,
    reaction_at = CASE WHEN reaction_source = 'ai' THEN NULL ELSE reaction_at END,
    reaction_source = CASE WHEN reaction_source = 'ai' THEN NULL ELSE reaction_source END, updated_at = now()
WHERE id = @id AND reply_message_id = @message_id;

-- name: DropReplyClassification :exec
DELETE FROM campaign_reply_classifications WHERE campaign_id = @campaign_id AND message_id = @message_id;

-- name: NextCountedReply :one
-- The contact's first message after @message_id that counts as a reply.
SELECT m.* FROM messages m LEFT JOIN auto_reply_checks k ON k.message_id = m.id
WHERE m.contact_id = @contact_id AND m.phone_number_id = @phone_number_id AND m.direction = 'inbound' AND m.source <> 'history'
  AND m.id > @message_id AND m.type NOT IN ('unsupported', 'system') AND NOT ('campaign' = ANY (coalesce(k.skipped, '{}')))
ORDER BY m.id LIMIT 1;

-- name: CampaignAutoReplies :many
-- Recipients whose automatic reply was kept out of the replies, by campaign.
-- Erased people have no decisions left, only the note on the recipient.
SELECT x.campaign_id::uuid AS campaign_id, count(DISTINCT x.recipient_id)::bigint AS recipients
FROM (
    SELECT k.campaign_id, k.recipient_id FROM auto_reply_checks k
    WHERE k.campaign_id = ANY (@campaign_ids::uuid[]) AND k.verdict = 'automatic' AND 'campaign' = ANY (k.skipped)
    UNION ALL
    SELECT r.campaign_id, r.id FROM campaign_recipients r
    WHERE r.campaign_id = ANY (@campaign_ids::uuid[]) AND r.erased_auto_reply
) x
GROUP BY x.campaign_id;

-- name: KeepErasedAutoReplies :exec
-- Before contacts are erased, and their decisions with them: the campaigns'
-- number of automatic replies stays.
UPDATE campaign_recipients r SET erased_auto_reply = true, updated_at = now()
FROM auto_reply_checks k
WHERE k.contact_id = ANY (@ids::uuid[]) AND k.recipient_id = r.id AND k.campaign_id = r.campaign_id
  AND k.verdict = 'automatic' AND 'campaign' = ANY (k.skipped);

-- name: AutoReplyPreviewMessages :many
-- Customer texts of the last days, newest first.
SELECT m.id, m.contact_id FROM messages m
JOIN phone_numbers pn ON pn.id = m.phone_number_id AND NOT pn.notification_only
WHERE m.direction = 'inbound' AND m.type = 'text' AND m.source <> 'history' AND m.occurred_at > @since::timestamptz
  AND m.id > @since_id::uuid
  AND (sqlc.narg(phone_number_id)::uuid IS NULL OR m.phone_number_id = sqlc.narg(phone_number_id)::uuid)
  AND m.contact_id NOT IN (SELECT trashed_contacts())
ORDER BY m.id DESC LIMIT @lim;

-- name: AutoReplyRecountCampaigns :many
-- Campaigns with counted text replies since then that were never looked at,
-- or were found automatic while the setting only labelled them,
-- and in how many of them our message's delivery time is known.
SELECT r.campaign_id, c.name, count(*)::bigint AS replies, count(o.delivered_at)::bigint AS measurable
FROM campaign_recipients r
JOIN campaigns c ON c.id = r.campaign_id
JOIN messages m ON m.id = r.reply_message_id AND m.type = 'text'
LEFT JOIN messages o ON o.id = r.message_id
WHERE r.replied_at > @since::timestamptz
  AND m.phone_number_id = ANY (@numbers::uuid[])
  AND NOT EXISTS (SELECT 1 FROM auto_reply_checks k WHERE k.message_id = m.id AND NOT (k.verdict = 'automatic' AND NOT 'campaign' = ANY (k.skipped)))
GROUP BY r.campaign_id, c.name ORDER BY r.campaign_id DESC;

-- name: AutoReplyRecountReplies :many
SELECT r.id AS recipient_id, m.id AS message_id, m.contact_id, m.phone_number_id
FROM campaign_recipients r JOIN messages m ON m.id = r.reply_message_id AND m.type = 'text'
WHERE r.campaign_id = @campaign_id AND r.replied_at > @since::timestamptz
  AND m.phone_number_id = ANY (@numbers::uuid[])
  AND NOT EXISTS (SELECT 1 FROM auto_reply_checks k WHERE k.message_id = m.id AND NOT (k.verdict = 'automatic' AND NOT 'campaign' = ANY (k.skipped)))
ORDER BY m.id LIMIT @lim;

-- name: RecipientHadAutoReply :one
SELECT EXISTS (SELECT 1 FROM auto_reply_checks WHERE recipient_id = @recipient_id AND campaign_id = @campaign_id);

-- name: AutoReplySettings :many
-- The workspace's settings and those of numbers that have their own.
SELECT key, value FROM settings WHERE key = 'auto_replies' OR key LIKE 'auto\_replies.%' ORDER BY key;
