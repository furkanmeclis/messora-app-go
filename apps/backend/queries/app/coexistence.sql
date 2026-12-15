-- What the WhatsApp Business app of a coexistence number sent: kept events
-- (coexistence_events) and their import (docs/WHATSAPP.md "Phone app data").

-- name: InsertCoexistenceEvent :exec
-- The same value delivered again is one row. last_error and retry_at are
-- set for one that was tried already.
INSERT INTO coexistence_events (waba_id, phone_number_id, field, value, value_sha256, phase, chunk_order, last_error, attempts, retry_at)
VALUES (@waba_id, @phone_number_id, @field, @value, @value_sha256, sqlc.narg(phase), sqlc.narg(chunk_order), sqlc.narg(last_error),
        CASE WHEN sqlc.narg(last_error)::text IS NULL THEN 0 ELSE 1 END, now() + make_interval(secs => sqlc.narg(retry_seconds)::float8))
ON CONFLICT ON CONSTRAINT coexistence_events_value_key DO NOTHING;

-- name: EnsureCoexistenceImport :exec
INSERT INTO coexistence_imports (phone_number_id) VALUES (@phone_number_id) ON CONFLICT DO NOTHING;

-- name: LockCoexistenceImport :one
-- No row: somebody else is importing this number now.
SELECT * FROM coexistence_imports WHERE phone_number_id = @phone_number_id FOR UPDATE SKIP LOCKED;

-- name: NextCoexistenceEvent :one
-- The number's next event to import: echoes that could not be applied when
-- they came (a person's answer does not wait for a long history), the
-- address book (so that people have their names), then the history in
-- Meta's order (phase, chunk_order).
SELECT * FROM coexistence_events
WHERE phone_number_id = @phone_number_id AND processed_at IS NULL AND (retry_at IS NULL OR retry_at <= now())
ORDER BY CASE field WHEN 'smb_message_echoes' THEN 0 WHEN 'smb_app_state_sync' THEN 1 ELSE 2 END, phase NULLS LAST, chunk_order NULLS LAST, id
LIMIT 1
FOR UPDATE;

-- name: AdvanceCoexistenceEvent :exec
UPDATE coexistence_events SET next_item = @next_item, last_error = sqlc.narg(last_error) WHERE id = @id;

-- name: DeleteCoexistenceEvent :exec
DELETE FROM coexistence_events WHERE id = @id;

-- name: FailCoexistenceEvent :exec
-- Kept with the reason and tried again from its start: after a minute, then
-- four times as long each time, at most a day, or after retry_seconds. What
-- a try imported is recognised.
UPDATE coexistence_events SET attempts = attempts + 1, next_item = 0, last_error = @last_error,
    retry_at = now() + coalesce(make_interval(secs => sqlc.narg(retry_seconds)::float8), least(interval '1 minute' * power(4, least(attempts, 8)), interval '24 hours'))
WHERE id = @id;

-- name: CountCoexistenceError :one
-- An error that is not about the event's data undid its batch.
UPDATE coexistence_events SET attempts = attempts + 1 WHERE id = @id AND processed_at IS NULL RETURNING *;

-- name: PutOffCoexistenceEvent :exec
-- Tried again from its start after retry_seconds.
UPDATE coexistence_events SET next_item = 0, last_error = @last_error, retry_at = now() + make_interval(secs => @retry_seconds::float8)
WHERE id = @id;

-- name: HistoryLeft :one
-- Whether a part of the number's history was not tried yet: one that was
-- and failed waits for its next try.
SELECT EXISTS (SELECT 1 FROM coexistence_events WHERE phone_number_id = @phone_number_id AND field = 'history'
    AND processed_at IS NULL AND retry_at IS NULL);

-- name: SaveCoexistenceImport :exec
-- The caller holds the row's lock.
UPDATE coexistence_imports SET history = sqlc.narg(history), progress = @progress, contacts = @contacts, messages = @messages, skipped = @skipped,
    finished_at = sqlc.narg(finished_at), updated_at = now()
WHERE phone_number_id = @phone_number_id;

-- name: NumbersWithCoexistenceWork :many
-- Connected numbers with events to import and no import in the last minute:
-- one that was lost, whose events waited for a retry or for the number to
-- be connected, or that an older version stored.
SELECT DISTINCT e.phone_number_id FROM coexistence_events e
JOIN phone_numbers p ON p.phone_number_id = e.phone_number_id
LEFT JOIN coexistence_imports i ON i.phone_number_id = e.phone_number_id
WHERE e.processed_at IS NULL AND (e.retry_at IS NULL OR e.retry_at <= now())
  AND (i.updated_at IS NULL OR i.updated_at < now() - interval '1 minute');

-- name: ExpireCoexistenceEvents :execrows
-- What could not be imported for a month goes.
DELETE FROM coexistence_events WHERE received_at < now() - interval '30 days';

-- name: CoexistenceSince :one
-- When the number came to the Cloud API as far as Messora knows (the signup
-- of its latest coexistence onboarding), and when its history was last
-- requested. 'epoch' when unknown.
SELECT coalesce(max(created_at), 'epoch'::timestamptz)::timestamptz AS onboarded_at,
       coalesce(max(history_sync_requested_at), 'epoch'::timestamptz)::timestamptz AS requested_at
FROM meta_onboardings WHERE phone_number_id = @phone_number_id AND coexistence;

-- name: ListHistoryImports :many
-- The history import of every coexistence number whose history was asked
-- for or arrived: waiting until Meta sends the first part (finished_at is
-- of an earlier import then).
SELECT p.id, (CASE WHEN i.history IS NULL OR i.finished_at < r.at THEN 'waiting' ELSE i.history END)::text AS status,
       (CASE WHEN i.history IS NULL OR i.finished_at < r.at THEN 0 ELSE i.progress END)::int AS progress,
       coalesce(i.contacts, 0)::bigint AS contacts, coalesce(i.messages, 0)::bigint AS messages,
       i.finished_at
FROM phone_numbers p
LEFT JOIN coexistence_imports i ON i.phone_number_id = p.phone_number_id
LEFT JOIN LATERAL (SELECT max(o.history_sync_requested_at) AS at FROM meta_onboardings o
                   WHERE o.phone_number_id = p.phone_number_id AND o.coexistence AND NOT o.history_sync_elsewhere) r ON true
WHERE p.coexistence AND (i.history IS NOT NULL OR r.at IS NOT NULL);

-- name: ListNumberOnboardings :many
-- The onboarding each coexistence number is connected with. It has the
-- state of both syncs, those of earlier onboardings included.
SELECT DISTINCT ON (o.phone_number_id) o.phone_number_id, o.contacts_sync_requested_at, o.contacts_sync_elsewhere,
       o.history_sync_requested_at, o.history_sync_elsewhere, o.sync_until, o.sync_failed_at, o.created_at
FROM meta_onboardings o
WHERE o.coexistence AND o.status = 'completed'
  AND EXISTS (SELECT 1 FROM phone_numbers p WHERE p.phone_number_id = o.phone_number_id AND p.coexistence)
ORDER BY o.phone_number_id, o.id DESC;

-- name: CreateImportedContact :one
-- A person of the phone's address book or chats Messora did not know: both
-- consents are off (as of since, so that a message they write afterwards
-- can be answered), and they do not count towards the plan's contacts. No
-- row: the phone got a contact meanwhile.
INSERT INTO contacts (phone_e164, wa_id, counted, opted_out_at, marketing_consent, marketing_consent_at, marketing_consent_source,
                      service_consent, service_consent_at, service_consent_source)
VALUES (sqlc.narg(phone_e164), sqlc.narg(wa_id), false, @since::timestamptz, 'opted_out', @since::timestamptz, 'imported_from_phone',
        'opted_out', @since::timestamptz, 'imported_from_phone')
ON CONFLICT (tenant_id, phone_e164) WHERE phone_e164 IS NOT NULL DO NOTHING
RETURNING id;

-- name: AddOldContactIdentity :one
-- An identity named by old information: added behind the ones of its kind
-- the contact has, so it is not the one shown or sent to. Returns the
-- contact that has it.
WITH ins AS (
    INSERT INTO contact_identities (contact_id, kind, value, business_portfolio_id, created_at)
    SELECT @contact_id, @kind, @value, sqlc.narg(business_portfolio_id),
        least(@at::timestamptz, (SELECT min(least(n.created_at, n.last_seen_at)) - interval '1 second' FROM contact_identities n
            WHERE n.contact_id = @contact_id AND n.kind = @kind
              AND coalesce(n.business_portfolio_id, '') = coalesce(sqlc.narg(business_portfolio_id)::text, '')))
    ON CONFLICT (tenant_id, kind, value, coalesce(business_portfolio_id, '')) DO NOTHING
    RETURNING contact_id
)
SELECT contact_id FROM ins
UNION ALL
SELECT ci.contact_id FROM contact_identities ci
WHERE NOT EXISTS (SELECT 1 FROM ins) AND ci.kind = @kind AND ci.value = @value
  AND coalesce(ci.business_portfolio_id, '') = coalesce(sqlc.narg(business_portfolio_id)::text, '');

-- name: SetAddressBookName :exec
-- An older change never replaces a newer one.
UPDATE contacts SET address_book_name = @name, address_book_at = @at::timestamptz, updated_at = now()
WHERE id = @id AND (address_book_at IS NULL OR address_book_at <= @at::timestamptz);

-- name: UpsertHistoryConversation :one
-- The thread of imported messages: a new one is closed with its real last
-- message; one that exists only moves forward. Its status and unread count
-- stay. last_inbound_at is set only when the message opened a window.
INSERT INTO conversations (contact_id, phone_number_id, status, closed_at, last_message_id, last_message_at, last_inbound_at, unread_count, created_at)
VALUES (@contact_id, @phone_number_id, 'closed', @at::timestamptz, @message_id, @at::timestamptz, sqlc.narg(last_inbound_at), 0, @first_at)
ON CONFLICT (contact_id, phone_number_id) DO UPDATE SET
    last_message_id = CASE WHEN excluded.last_message_at >= conversations.last_message_at
                           THEN excluded.last_message_id ELSE conversations.last_message_id END,
    last_message_at = greatest(conversations.last_message_at, excluded.last_message_at),
    last_inbound_at = greatest(conversations.last_inbound_at, excluded.last_inbound_at),
    updated_at      = now()
RETURNING *;

-- name: InsertPhoneMessage :one
-- A message written on the phone. No row: it is known already.
INSERT INTO messages (id, phone_number_id, contact_id, direction, wamid, type, body, payload, status, status_rank,
                      reply_to_wamid, source, sent_by, occurred_at, sent_at, created_at)
VALUES (@id, @phone_number_id, @contact_id, 'outbound', @wamid, @type, @body, @payload, 'sent', 3,
        sqlc.narg(reply_to_wamid), 'phone', 'phone', @occurred_at, @occurred_at, @created_at)
ON CONFLICT (tenant_id, wamid) DO NOTHING
RETURNING *;

-- name: InsertHistoryMessage :execrows
-- A message from before the number was here. Its id is made of its own time
-- (the thread is read in the order of ids). No row: it is known already.
INSERT INTO messages (id, phone_number_id, contact_id, direction, wamid, type, body, payload, status, status_rank,
                      reply_to_wamid, source, sent_by, occurred_at, sent_at, created_at)
VALUES (@id, @phone_number_id, @contact_id, @direction, @wamid, @type, @body, @payload, @status, @status_rank,
        sqlc.narg(reply_to_wamid), 'history', sqlc.narg(sent_by), @occurred_at,
        CASE WHEN @direction::text = 'outbound' THEN @occurred_at::timestamptz END, @occurred_at)
ON CONFLICT (tenant_id, wamid) DO NOTHING;

-- name: FillHistoryMedia :one
-- The media webhook of an imported message: what its placeholder stood for.
UPDATE messages SET type = @type, body = @body, payload = @payload, updated_at = now()
WHERE id = @id AND source = 'history' AND type = 'media_placeholder'
RETURNING *;

-- name: EditPhoneMessage :one
-- Edited on the phone. An older edit never replaces a newer one, and a
-- deleted message stays deleted.
UPDATE messages SET body = @body, payload = @payload, edited_at = @at, updated_at = now()
WHERE id = @id AND direction = 'outbound' AND revoked_at IS NULL AND (edited_at IS NULL OR edited_at <= @at)
RETURNING *;

-- name: RevokePhoneMessage :one
-- Deleted for everyone on the phone: its content goes here too.
UPDATE messages SET type = 'revoked', body = '', payload = '{}'::jsonb, template_snapshot = NULL, revoked_at = @at, updated_at = now()
WHERE id = @id AND direction = 'outbound' AND revoked_at IS NULL
RETURNING *;

-- name: ThreadSendInFlight :one
-- Whether a message of Messora's with this text to this person is being
-- sent right now and has no wamid yet: an echo may be that one.
SELECT EXISTS (SELECT 1 FROM messages WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id
    AND direction = 'outbound' AND body = @body AND wamid IS NULL AND status = 'sending' AND updated_at > now() - interval '2 minutes');

-- name: RepliedFromPhone :one
-- Whether somebody answered in the thread from the phone at or after since
-- (NULL: ever). WhatsApp's times have whole seconds. from_id bounds the rows
-- that are read: an id is never from before its message (NULL: all).
SELECT EXISTS (SELECT 1 FROM messages WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id AND source = 'phone'
    AND type <> 'reaction' AND (sqlc.narg(since)::timestamptz IS NULL OR occurred_at >= date_trunc('second', sqlc.narg(since)::timestamptz))
    AND (sqlc.narg(from_id)::uuid IS NULL OR id >= sqlc.narg(from_id)::uuid));

-- name: AutoReplyToSend :one
-- An answer of the AI, or of an automation a customer message started, that
-- still has to be sent, and since when an answer from the phone takes its
-- place: since the customer's last message before it, or for a follow-up
-- after a delay step since it was written. No row: it is no such answer.
SELECT m.contact_id, m.phone_number_id, coalesce(i.occurred_at, m.created_at)::timestamptz AS since
FROM messages m
LEFT JOIN automation_sends s ON s.message_id = m.id
LEFT JOIN automation_runs r ON r.id = s.run_id
LEFT JOIN LATERAL (SELECT occurred_at FROM messages x WHERE x.contact_id = m.contact_id AND x.phone_number_id = m.phone_number_id
    AND x.direction = 'inbound' AND x.type <> 'reaction' AND x.id < m.id
    AND NOT EXISTS (SELECT 1 FROM automation_run_steps t WHERE t.run_id = s.run_id AND t.action = 'delay')
    ORDER BY x.id DESC LIMIT 1) i ON true
WHERE m.id = @id AND m.direction = 'outbound' AND m.status IN ('pending', 'deferred') AND m.type <> 'template'
  AND m.source IN ('ai', 'automation') AND (m.source = 'ai' OR (r.event->>'type' = 'message_received'));

-- name: SkipAutoReply :one
UPDATE messages SET status = 'skipped', status_rank = 6, error_code = 'replied_from_phone',
    error_title = 'Somebody answered from the phone first.', next_attempt_at = NULL, updated_at = now()
WHERE id = @id AND status IN ('pending', 'deferred')
RETURNING *;

-- name: ContactRepliedFromPhone :one
-- Whether the person's latest message in one of their conversations was
-- answered from the phone.
SELECT EXISTS (SELECT 1 FROM conversations v JOIN messages m ON m.contact_id = v.contact_id AND m.phone_number_id = v.phone_number_id
    WHERE v.contact_id = @contact_id AND m.source = 'phone' AND m.type <> 'reaction'
      AND (v.last_inbound_at IS NULL OR m.occurred_at >= date_trunc('second', v.last_inbound_at)));

-- name: AutoReplyAnswered :one
-- RepliedFromPhone for an automatic answer to the message since: not for a
-- run that got past a delay step, whose later messages are follow-ups.
SELECT (EXISTS (SELECT 1 FROM messages WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id AND source = 'phone'
    AND type <> 'reaction' AND occurred_at >= date_trunc('second', @since::timestamptz) AND id >= @from_id::uuid)
   AND NOT EXISTS (SELECT 1 FROM automation_run_steps WHERE run_id = @run_id AND action = 'delay'))::boolean;

-- name: DeleteMediaOfMessage :many
DELETE FROM media_files WHERE message_id = @message_id RETURNING storage_key;

-- name: SkipAutoReplies :many
-- Answers of the AI, and of automations a customer message started, that
-- are still waiting to be sent (or for the account to be connected again)
-- in a thread a person just answered.
UPDATE messages m SET status = 'skipped', status_rank = 6, error_code = 'replied_from_phone',
    error_title = 'Somebody answered from the phone first.', next_attempt_at = NULL, updated_at = now()
WHERE m.contact_id = @contact_id AND m.phone_number_id = @phone_number_id AND m.direction = 'outbound'
  AND m.status IN ('pending', 'deferred', 'held') AND m.type <> 'template'
  AND m.source IN ('ai', 'automation')
  AND (m.source = 'ai' OR (m.source = 'automation' AND EXISTS (SELECT 1 FROM automation_sends s JOIN automation_runs r ON r.id = s.run_id
       WHERE s.message_id = m.id AND r.event->>'type' = 'message_received')))
RETURNING *;

-- name: CoexistenceEventIDs :many
SELECT id FROM coexistence_events ORDER BY id;

-- name: LockCoexistenceEvent :one
SELECT * FROM coexistence_events WHERE id = @id FOR UPDATE;

-- name: SetCoexistenceEventValue :exec
-- A person was taken out of the event; what is left is imported from its
-- start.
UPDATE coexistence_events SET value = @value, next_item = 0 WHERE id = @id;

-- name: NumbersBeingImported :many
-- Numbers whose import is not over: what Meta sends for one can still come
-- (it takes the requests for a day after the signup and delivers a webhook
-- again for up to 7 days), or something of it is kept for another try.
SELECT o.phone_number_id FROM meta_onboardings o
WHERE o.coexistence AND o.phone_number_id <> '' AND (o.status <> 'cancelled' OR o.sync_until IS NOT NULL)
  AND greatest(o.created_at, o.contacts_sync_requested_at, o.history_sync_requested_at) > now() - interval '8 days'
UNION
SELECT e.phone_number_id FROM coexistence_events e WHERE e.phone_number_id <> ''
UNION
SELECT i.phone_number_id FROM coexistence_imports i WHERE i.history = 'running' AND i.updated_at > now() - interval '8 days'
ORDER BY 1;

-- name: HoldCoexistenceImport :exec
-- Waits for the batch that is being imported and keeps the next one back
-- until the caller's transaction ends.
SELECT 1 FROM coexistence_imports WHERE phone_number_id = @phone_number_id FOR UPDATE;

-- name: IdentitiesOfContacts :many
-- Every name WhatsApp may use for these contacts: phones, user ids and
-- usernames.
SELECT contact_id, kind, value FROM contact_identities WHERE contact_id = ANY(@ids::uuid[])
UNION
SELECT id, 'phone', phone_e164 FROM contacts WHERE id = ANY(@ids::uuid[]) AND phone_e164 IS NOT NULL
UNION
SELECT id, 'phone', wa_id FROM contacts WHERE id = ANY(@ids::uuid[]) AND wa_id IS NOT NULL;

-- name: BusinessNames :many
-- How WhatsApp names the workspace itself: its numbers and their Meta ids.
SELECT display_phone_number FROM phone_numbers WHERE display_phone_number <> ''
UNION
SELECT phone_number_id FROM phone_numbers;

-- name: ForgetInImport :exec
INSERT INTO coexistence_forgotten (phone_number_id, identity_hash) SELECT @phone_number_id, h FROM (SELECT DISTINCT unnest(@hashes::bytea[]) AS h) x
ON CONFLICT (tenant_id, phone_number_id, identity_hash) DO UPDATE SET forgotten_at = now();

-- name: ForgottenInImport :one
-- Whether a person with one of these identities was deleted during the
-- number's import, after the given moment (NULL: whenever).
SELECT EXISTS (SELECT 1 FROM coexistence_forgotten WHERE phone_number_id = @phone_number_id AND identity_hash = ANY(@hashes::bytea[])
    AND (sqlc.narg(after)::timestamptz IS NULL OR forgotten_at > sqlc.narg(after)::timestamptz));

-- name: ExtendForgotten :exec
-- A payload named a deleted person by some of @hashes (@matching) and so
-- gave their other names (@hashes): those are remembered too, as of the
-- deletion.
INSERT INTO coexistence_forgotten AS t (phone_number_id, identity_hash, forgotten_at)
SELECT f.phone_number_id, h.hash, f.at
FROM (SELECT c.phone_number_id, max(c.forgotten_at)::timestamptz AS at FROM coexistence_forgotten c
      WHERE c.phone_number_id = @phone_number_id AND c.identity_hash = ANY(@matching::bytea[]) GROUP BY 1) f
CROSS JOIN (SELECT DISTINCT unnest(@hashes::bytea[]) AS hash) h
ORDER BY h.hash
ON CONFLICT (tenant_id, phone_number_id, identity_hash) DO UPDATE SET forgotten_at = excluded.forgotten_at
    WHERE t.forgotten_at < excluded.forgotten_at;

-- name: EndForgotten :execrows
-- 38 days: 8 in which a part of the import can still come, 30 in which one
-- that failed is tried again.
DELETE FROM coexistence_forgotten WHERE forgotten_at < now() - interval '38 days' OR NOT (phone_number_id = ANY(@importing::text[]));
