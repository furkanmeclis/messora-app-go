-- The ClickFix connection (migration 00405, docs/CLICKFIX.md).

-- name: InsertClickfixConnectionRow :one
-- The extension_connections row of a new connection. It names no
-- installation: the clickfix module ends it itself, in the transaction that
-- removes the extension, so that ClickFix still hears about it.
INSERT INTO extension_connections (extension_key, name, method, status, created_by)
VALUES ('clickfix', @name, 'oauth2', 'pending', sqlc.narg(created_by))
RETURNING *;

-- name: InsertClickfixConnection :one
INSERT INTO clickfix_connections (connection_id, client_id, organization_id, organization_name, activate_before)
VALUES (@connection_id, @client_id, @organization_id, @organization_name, @activate_before)
RETURNING *;

-- name: InsertClickfixNumber :exec
INSERT INTO clickfix_numbers (connection_id, phone_number_id, ai_replies, automations, active)
VALUES (@connection_id, @phone_number_id, @ai_replies, @automations, @active);

-- name: UpdateClickfixNumber :exec
UPDATE clickfix_numbers SET ai_replies = @ai_replies, automations = @automations
WHERE connection_id = @connection_id AND phone_number_id = @phone_number_id;

-- name: DeleteClickfixNumbersExcept :exec
DELETE FROM clickfix_numbers WHERE connection_id = @connection_id AND NOT (phone_number_id = ANY (@keep::uuid[]));

-- name: GetClickfixConnection :one
SELECT * FROM clickfix_connections WHERE connection_id = @connection_id;

-- name: LockClickfixConnection :one
SELECT * FROM clickfix_connections WHERE connection_id = @connection_id FOR UPDATE;

-- name: LockLiveClickfixConnections :many
-- Every connection of the workspace that has not ended, in a fixed order (uninstall).
SELECT * FROM clickfix_connections WHERE status <> 'revoked' ORDER BY connection_id FOR UPDATE;

-- name: ListClickfixConnections :many
SELECT * FROM clickfix_connections WHERE status = 'active' ORDER BY created_at, connection_id;

-- name: ActiveClickfixConnectionOf :one
SELECT * FROM clickfix_connections
WHERE organization_id = @organization_id AND status = 'active' AND connection_id <> @except_id
FOR UPDATE;

-- name: ListClickfixNumbers :many
SELECT n.*, p.display_phone_number, p.verified_name
FROM clickfix_numbers n JOIN phone_numbers p ON p.id = n.phone_number_id
WHERE n.connection_id = @connection_id
ORDER BY p.is_default DESC, p.created_at, p.id;

-- name: ClickfixNumberHolders :many
-- Which numbers are open to an active connection, and for which
-- organisation.
SELECT n.phone_number_id, n.connection_id, c.organization_id
FROM clickfix_numbers n JOIN clickfix_connections c ON c.connection_id = n.connection_id
WHERE n.active;

-- name: ActivateClickfixConnection :one
UPDATE clickfix_connections SET status = 'active', activated_at = now(), updated_at = now()
WHERE connection_id = @connection_id AND status = 'pending'
RETURNING *;

-- name: SetClickfixNumbersActive :exec
UPDATE clickfix_numbers SET active = @active WHERE connection_id = @connection_id;

-- name: BumpClickfixSettings :one
UPDATE clickfix_connections SET settings_version = settings_version + 1, updated_at = now()
WHERE connection_id = @connection_id
RETURNING *;

-- name: RevokeClickfixConnection :one
UPDATE clickfix_connections
SET status = 'revoked', revoked_at = now(), revoke_reason = @reason::text, purge_after = @purge_after::timestamptz, updated_at = now()
WHERE connection_id = @connection_id AND status <> 'revoked'
RETURNING *;

-- name: SetClickfixRowStatus :exec
UPDATE extension_connections SET status = @status, updated_at = now() WHERE id = @id;

-- name: DeleteClickfixConnection :execrows
-- With its endpoint, its deliveries and its numbers.
DELETE FROM extension_connections WHERE id = @id AND extension_key = 'clickfix';

-- name: ListEndedClickfixConnections :many
-- Not activated in time, or revoked and past the time its last event had.
SELECT connection_id FROM clickfix_connections
WHERE (status = 'pending' AND activate_before < now()) OR (status = 'revoked' AND purge_after < now())
LIMIT 100;

-- name: ClickfixEndpointHears :one
-- Whether an active endpoint of the connection waits for this event.
SELECT EXISTS (SELECT 1 FROM webhook_endpoints
    WHERE connection_id = @connection_id::uuid AND active AND event_types @> ARRAY[@event_type::text]) AS hears;

-- name: CountClickfixEndpoints :one
SELECT count(*) FROM webhook_endpoints WHERE connection_id = @connection_id::uuid;

-- name: InsertClickfixRequest :one
INSERT INTO clickfix_requests (user_id, client_id, redirect_uri, state, code_challenge, organization_id, organization_name, expires_at)
VALUES (@user_id, @client_id, @redirect_uri, @state, @code_challenge, @organization_id, @organization_name, @expires_at)
RETURNING *;

-- name: DeleteOpenClickfixRequests :exec
-- A member has one request waiting: the newest.
DELETE FROM clickfix_requests WHERE user_id = @user_id AND code_hash IS NULL;

-- name: LatestClickfixRequest :one
SELECT * FROM clickfix_requests WHERE user_id = @user_id AND code_hash IS NULL AND expires_at > now()
ORDER BY created_at DESC LIMIT 1;

-- name: InsertClickfixCode :exec
INSERT INTO clickfix_requests (user_id, client_id, redirect_uri, state, code_challenge, organization_id, organization_name, choice, code_hash, expires_at)
VALUES (@user_id, @client_id, @redirect_uri, @state, @code_challenge, @organization_id, @organization_name, @choice, @code_hash, @expires_at);

-- name: LockClickfixCode :one
SELECT * FROM clickfix_requests WHERE code_hash = @code_hash FOR UPDATE;

-- name: UseClickfixCode :exec
UPDATE clickfix_requests SET used_at = now(), connection_id = @connection_id WHERE id = @id;

-- name: DeleteOldClickfixRequests :execrows
-- A used code is kept a day, so that its second use still ends the
-- connection it gave.
DELETE FROM clickfix_requests WHERE expires_at < now() - interval '1 day';

-- name: ClickfixNumberState :one
-- Who answers automatically on a number that is open to an active
-- connection (no row: the number has no connection and Messora does).
SELECT connection_id, ai_replies, automations FROM clickfix_numbers WHERE phone_number_id = @phone_number_id AND active;

-- name: ContactHasThreadOn :one
-- Whether the contact has a conversation on one of the numbers.
SELECT EXISTS (SELECT 1 FROM conversations WHERE contact_id = @contact_id AND phone_number_id = ANY (@numbers::uuid[]));

-- name: OpenClickfixNumbers :many
-- The numbers an active connection may see.
SELECT phone_number_id FROM clickfix_numbers WHERE connection_id = @connection_id AND active;

-- name: ListClickfixPhoneNumbers :many
-- The workspace's numbers with the active connection each is open to.
SELECT p.id, p.display_phone_number, p.verified_name, n.connection_id
FROM phone_numbers p LEFT JOIN clickfix_numbers n ON n.phone_number_id = p.id AND n.active
ORDER BY p.is_default DESC, p.created_at, p.id;

-- name: MessageAuthorName :one
-- The name of the member or API key that created a message ('': gone).
SELECT coalesce((SELECT u.name FROM users u WHERE u.id = @id::uuid), (SELECT k.name FROM api_keys k WHERE k.id = @id::uuid), '')::text;

-- name: AnswerAfter :one
-- The newest message somebody else wrote to the customer after the one the
-- writer saw last. Campaigns, reactions, what was not sent and the writer's
-- own messages do not count.
SELECT * FROM messages m
WHERE m.contact_id = @contact_id AND m.phone_number_id = @phone_number_id AND m.direction = 'outbound'
  AND m.campaign_id IS NULL AND m.type <> 'reaction' AND m.source <> 'history' AND m.status NOT IN ('failed', 'skipped', 'cancelled')
  AND (m.created_at, m.id) > (@seen_at::timestamptz, @seen_id::uuid)
  AND CASE WHEN sqlc.narg(connection_id)::uuid IS NOT NULL
           THEN m.connection_id IS DISTINCT FROM sqlc.narg(connection_id)::uuid OR m.sender_kind IS DISTINCT FROM sqlc.narg(sender_kind)::text
                OR m.sender_id IS DISTINCT FROM sqlc.narg(sender_id)::text
           ELSE m.connection_id IS NOT NULL OR m.created_by IS DISTINCT FROM sqlc.narg(created_by)::uuid
                OR m.source NOT IN ('panel', 'api') END
ORDER BY m.created_at DESC, m.id DESC
LIMIT 1;

-- name: ThreadAutomaticReplies :one
-- Who answers automatically in a thread of a number that is open to an
-- active connection, and whether the conversation is paused (no row: the
-- number has no connection).
SELECT n.ai_replies, n.automations, coalesce(c.automatic_replies_paused_at IS NOT NULL, false)::boolean AS paused
FROM clickfix_numbers n
LEFT JOIN conversations c ON c.phone_number_id = n.phone_number_id AND c.contact_id = @contact_id
WHERE n.phone_number_id = @phone_number_id AND n.active;

-- name: StopAutomaticReplies :many
-- The automatic replies of a number that wait to be sent and that their side
-- may not send any more: the number's owner changed, the conversation is
-- paused or the connection ended. Never stopped: what a person approved
-- (created_by), answers to consent keywords (they belong to no run) and the
-- automations of template buttons.
WITH waiting AS (
    SELECT m.id, m.contact_id, m.connection_id,
           CASE WHEN m.connection_id IS NOT NULL THEN 'clickfix' ELSE 'messora' END AS side,
           CASE WHEN m.connection_id IS NOT NULL THEN m.sender_kind
                WHEN r.id IS NOT NULL THEN CASE WHEN r.event->>'type' = 'template_button' THEN NULL ELSE 'automation' END
                -- The AI's answers, and what a profile says when it hands over.
                WHEN (m.source = 'ai' AND m.created_by IS NULL) OR (m.source = 'automation' AND m.sent_by = 'system') THEN 'ai' END AS kind
    FROM messages m
    LEFT JOIN automation_sends s ON s.message_id = m.id
    LEFT JOIN automation_runs r ON r.id = s.run_id
    WHERE m.phone_number_id = @phone_number_id AND m.direction = 'outbound' AND m.status IN ('pending', 'deferred', 'held')
      AND (sqlc.narg(contact_id)::uuid IS NULL OR m.contact_id = sqlc.narg(contact_id)::uuid)
      AND (sqlc.narg(id)::uuid IS NULL OR m.id = sqlc.narg(id)::uuid)
), stop AS (
    SELECT w.id FROM waiting w
    LEFT JOIN clickfix_numbers n ON n.phone_number_id = @phone_number_id AND n.active
    LEFT JOIN conversations c ON c.phone_number_id = @phone_number_id AND c.contact_id = w.contact_id
    WHERE w.kind IN ('ai', 'automation')
      AND (coalesce(CASE w.kind WHEN 'ai' THEN n.ai_replies ELSE n.automations END, 'messora') <> w.side
           OR (w.connection_id IS NOT NULL AND w.connection_id <> n.connection_id)
           OR (n.phone_number_id IS NOT NULL AND c.automatic_replies_paused_at IS NOT NULL))
)
UPDATE messages m SET status = 'skipped', status_rank = 6, error_code = 'automatic_replies_stopped',
    error_title = 'Automatic replies were switched off before it was sent.', next_attempt_at = NULL, updated_at = now()
FROM stop
WHERE m.id = stop.id AND m.status IN ('pending', 'deferred', 'held')
RETURNING m.*;

-- name: PauseAutomaticReplies :one
-- No row: paused already.
UPDATE conversations SET automatic_replies_paused_at = now(), updated_at = now()
WHERE id = @id AND automatic_replies_paused_at IS NULL
RETURNING *;

-- name: ResumeAutomaticReplies :one
-- The conversation starts afresh, whoever is responsible for it: the AI
-- decides anew whether it answers. One that waits for a person goes on
-- waiting.
UPDATE conversations SET automatic_replies_paused_at = NULL,
    owner_type = CASE WHEN pending_handoff_id IS NULL THEN 'none' ELSE owner_type END,
    ai_mode_set_at = CASE WHEN pending_handoff_id IS NULL THEN NULL ELSE ai_mode_set_at END, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: ReleaseFromAI :one
-- Somebody else answers in the AI's place, without taking the conversation
-- over: it belongs to nobody, and the AI decides anew when it may answer
-- again.
UPDATE conversations SET owner_type = 'none', ai_mode = 'off', ai_mode_set_at = NULL, ai_status = 'idle', ai_status_detail = NULL,
    updated_at = now()
WHERE id = @id AND owner_type = 'ai'
RETURNING *;

-- name: ForgetAutomaticRepliesPauses :exec
-- The number has no connection any more: a later one starts afresh.
UPDATE conversations SET automatic_replies_paused_at = NULL, updated_at = now()
WHERE phone_number_id = ANY (@numbers::uuid[]) AND automatic_replies_paused_at IS NOT NULL;
