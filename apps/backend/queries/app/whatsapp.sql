-- ── Accounts ────────────────────────────────────────────────────────────────

-- name: InsertWhatsAppAccount :one
INSERT INTO whatsapp_accounts (id, name, waba_id, app_id, access_token_enc, app_secret_enc, created_by)
VALUES (@id, @name, @waba_id, sqlc.narg(app_id), @access_token_enc, sqlc.narg(app_secret_enc), sqlc.narg(created_by))
RETURNING *;

-- name: GetWhatsAppAccount :one
SELECT * FROM whatsapp_accounts WHERE id = @id;

-- name: GetWhatsAppAccountByWABA :one
SELECT * FROM whatsapp_accounts WHERE waba_id = @waba_id;

-- name: ListWhatsAppAccounts :many
SELECT * FROM whatsapp_accounts ORDER BY created_at;

-- name: ListAppSecrets :many
-- The app secrets the tenant's own webhook address accepts: those of its
-- own-app accounts (Tech Provider accounts are signed by Messora's app).
SELECT id, app_secret_enc FROM whatsapp_accounts
WHERE app_secret_enc IS NOT NULL AND status <> 'disabled' AND connection_method = 'own_app';

-- name: UpdateWhatsAppAccount :one
UPDATE whatsapp_accounts SET
    name             = coalesce(sqlc.narg(name), name),
    access_token_enc = coalesce(sqlc.narg(access_token_enc), access_token_enc),
    app_secret_enc   = coalesce(sqlc.narg(app_secret_enc), app_secret_enc),
    app_id           = coalesce(sqlc.narg(app_id), app_id),
    status           = coalesce(sqlc.narg(status), status),
    last_error       = CASE WHEN sqlc.narg(status)::text = 'active' THEN NULL ELSE last_error END,
    -- Switching an account on or off ends a disconnect and what was counted
    -- against its token; so does a new token for the count.
    disconnect_reason = CASE WHEN sqlc.narg(status)::text IS NULL THEN disconnect_reason END,
    disconnected_at   = CASE WHEN sqlc.narg(status)::text IS NULL THEN disconnected_at END,
    token_error_at    = CASE WHEN sqlc.narg(status)::text IS NULL AND sqlc.narg(access_token_enc)::bytea IS NULL THEN token_error_at END,
    updated_at       = now()
WHERE id = @id
RETURNING *;

-- name: SetWhatsAppTokenInfo :one
-- Records what Meta's debug_token said about the stored token.
UPDATE whatsapp_accounts SET
    token_type                   = sqlc.narg(token_type),
    token_expires_at             = sqlc.narg(token_expires_at),
    token_data_access_expires_at = sqlc.narg(token_data_access_expires_at),
    token_scopes                 = sqlc.narg(token_scopes)::text[],
    token_warning                = sqlc.narg(token_warning),
    token_checked_at             = now(),
    updated_at                   = now()
WHERE id = @id
RETURNING *;

-- name: ReactivateWhatsAppAccount :exec
-- A working token was stored: an account flagged by Meta errors is usable again.
UPDATE whatsapp_accounts SET status = 'active', last_error = NULL, last_error_code = NULL, token_error_at = NULL,
    token_notified_at = NULL, updated_at = now()
WHERE id = @id AND status = 'error';

-- name: LockWhatsAppAccount :one
-- Taken first by every change between connected and disconnected.
SELECT * FROM whatsapp_accounts WHERE id = @id FOR NO KEY UPDATE;

-- name: ShareWhatsAppAccountStatus :one
-- The account's status, kept as it is until the transaction ends: a message
-- held under it is seen by the reconnect that releases held messages.
SELECT status FROM whatsapp_accounts WHERE id = @id FOR SHARE;

-- name: WhatsAppAccountStatus :one
SELECT status FROM whatsapp_accounts WHERE id = @id;

-- name: SetWhatsAppAccountDisconnected :one
UPDATE whatsapp_accounts SET status = 'disconnected', disconnect_reason = @reason, disconnected_at = @at, last_error = @last_error,
    last_error_code = NULL, token_error_at = NULL, updated_at = now()
WHERE id = @id AND status IN ('active', 'error')
RETURNING *;

-- name: SetWhatsAppDisconnectReason :exec
-- What ended the connection, learned after the token had already failed.
UPDATE whatsapp_accounts SET disconnect_reason = @reason, last_error = @last_error, updated_at = now()
WHERE id = @id AND status = 'disconnected' AND disconnect_reason = 'token_lost';

-- name: SetWhatsAppAccountReconnected :one
UPDATE whatsapp_accounts SET status = 'active', disconnect_reason = NULL, disconnected_at = NULL, reconnected_at = @at,
    last_error = NULL, last_error_code = NULL, token_error_at = NULL, token_notified_at = NULL, updated_at = now()
WHERE id = @id AND status = 'disconnected'
RETURNING *;

-- name: NoteWhatsAppReconnect :exec
-- A reconnect of an account that is not disconnected: a disconnect from
-- before it may still arrive.
UPDATE whatsapp_accounts SET reconnected_at = @at WHERE id = @id AND (reconnected_at IS NULL OR reconnected_at < @at);

-- name: SetWhatsAppTokenError :exec
UPDATE whatsapp_accounts SET token_error_at = @at, updated_at = now() WHERE id = @id;

-- name: StartWhatsAppTokenProbe :execrows
-- Only one worker at a time asks Meta about the account's token, and not
-- again before gap_seconds have passed.
UPDATE whatsapp_accounts SET token_probe_at = now()
WHERE id = @id AND (token_probe_at IS NULL OR token_probe_at < now() - make_interval(secs => @gap_seconds::double precision));

-- name: ClearWhatsAppTokenError :exec
-- A send that began after the counted refusal worked: the token is good.
UPDATE whatsapp_accounts SET token_error_at = NULL, updated_at = now() WHERE id = @id AND token_error_at < @before;

-- name: MarkWhatsAppTokenNotified :exec
UPDATE whatsapp_accounts SET token_notified_at = now() WHERE id = @id;

-- name: ListWhatsAppAccountsToCheck :many
SELECT * FROM whatsapp_accounts WHERE status <> 'disabled' ORDER BY created_at;

-- name: MarkWhatsAppAccountError :exec
-- about_token: the problem is the token. One given less than grace_seconds
-- ago is not judged yet.
UPDATE whatsapp_accounts SET status = 'error', last_error = @last_error, last_error_code = sqlc.narg(last_error_code), updated_at = now()
WHERE id = @id AND status = 'active'
  AND NOT (@about_token::boolean AND coalesce(reconnected_at > now() - make_interval(secs => @grace_seconds::double precision), false));

-- name: RetireWhatsAppAccount :one
-- A disconnected account whose last number was connected again under
-- another account: it is switched off and its token forgotten. With a
-- number left it stays as it is, since that number still needs the token.
UPDATE whatsapp_accounts a SET access_token_enc = '', status = 'disabled', last_error = @reason,
    disconnect_reason = NULL, disconnected_at = NULL, token_error_at = NULL, updated_at = now()
WHERE a.id = @id AND a.status = 'disconnected' AND NOT EXISTS (SELECT 1 FROM phone_numbers p WHERE p.account_id = a.id)
RETURNING a.waba_id, a.connection_method;

-- name: DeleteTemplatesOfAccount :exec
DELETE FROM message_templates WHERE account_id = @account_id;

-- name: ListPhoneNumberIDsOfAccount :many
-- The account's numbers by Meta's id.
SELECT phone_number_id FROM phone_numbers WHERE account_id = @account_id ORDER BY created_at;

-- name: MarkWhatsAppAccountSynced :exec
UPDATE whatsapp_accounts SET last_synced_at = now(), updated_at = now(),
    status = CASE WHEN status = 'error' THEN 'active' ELSE status END,
    last_error = CASE WHEN status = 'error' THEN NULL ELSE last_error END
WHERE id = @id;

-- name: DeleteWhatsAppAccount :execrows
DELETE FROM whatsapp_accounts WHERE id = @id;

-- name: CountMessagesForAccount :one
SELECT count(*) FROM messages m JOIN phone_numbers p ON p.id = m.phone_number_id WHERE p.account_id = @account_id;

-- ── Phone numbers ───────────────────────────────────────────────────────────

-- name: UpsertPhoneNumber :one
-- Called with Meta's current values (connect, sync and the hourly signal
-- sync); a throughput Meta did not report keeps the stored one, and so do
-- is_on_biz_app and the messaging limit (Meta sometimes leaves it empty). coexistence and throughput_cap_mps are not Meta's to change.
-- A display name that is approved now has the number registered again
-- (DueNameRegistrations).
INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name, quality_rating,
                           messaging_limit, throughput_level, throughput_mps, code_verification_status, meta_status,
                           is_on_biz_app, name_status, new_name_status, signals_checked_at)
VALUES (@account_id, @phone_number_id, @display_phone_number, @verified_name, @quality_rating,
        @messaging_limit, @throughput_level, sqlc.narg(throughput_mps), @code_verification_status, @meta_status,
        sqlc.narg(is_on_biz_app), @name_status, @new_name_status, now())
ON CONFLICT (phone_number_id) DO UPDATE SET
    display_phone_number     = excluded.display_phone_number,
    verified_name            = excluded.verified_name,
    quality_rating           = excluded.quality_rating,
    messaging_limit          = coalesce(nullif(excluded.messaging_limit, ''), phone_numbers.messaging_limit),
    throughput_level         = excluded.throughput_level,
    throughput_mps           = coalesce(excluded.throughput_mps, phone_numbers.throughput_mps),
    is_on_biz_app            = coalesce(excluded.is_on_biz_app, phone_numbers.is_on_biz_app),
    name_approved_at         = CASE WHEN (excluded.name_status = 'APPROVED' AND NOT phone_numbers.coexistence
        AND (phone_numbers.name_status NOT IN ('', 'APPROVED')
             OR (phone_numbers.new_name_status = 'PENDING_REVIEW' AND excluded.new_name_status NOT IN ('PENDING_REVIEW', 'DECLINED', 'EXPIRED')))) THEN now() ELSE phone_numbers.name_approved_at END,
    name_registration_at     = CASE WHEN (excluded.name_status = 'APPROVED' AND NOT phone_numbers.coexistence
        AND (phone_numbers.name_status NOT IN ('', 'APPROVED')
             OR (phone_numbers.new_name_status = 'PENDING_REVIEW' AND excluded.new_name_status NOT IN ('PENDING_REVIEW', 'DECLINED', 'EXPIRED')))) THEN now() ELSE phone_numbers.name_registration_at END,
    name_status              = coalesce(nullif(excluded.name_status, ''), phone_numbers.name_status),
    new_name_status          = excluded.new_name_status,
    signals_checked_at       = excluded.signals_checked_at,
    code_verification_status = excluded.code_verification_status,
    meta_status              = excluded.meta_status,
    updated_at               = now()
WHERE phone_numbers.account_id = excluded.account_id
RETURNING *;

-- name: MarkNameApproved :exec
-- Meta approved the number's display name. A number that stays in the
-- WhatsApp Business app is never registered: that would take it out of it.
UPDATE phone_numbers SET name_approved_at = now(), name_registration_at = now(), updated_at = now()
WHERE id = @id AND NOT coexistence;

-- name: DueNameRegistrations :many
-- The account's numbers to register again for an approved name. The next
-- attempt is set first: Meta allows ten registrations in 72 hours, and the
-- name must be registered within 14 days.
UPDATE phone_numbers SET name_registration_at = now() + interval '12 hours', updated_at = now()
WHERE account_id = @account_id AND name_registration_at <= now() AND name_approved_at > now() - interval '14 days'
  AND NOT coexistence AND is_on_biz_app IS NOT TRUE
RETURNING *;

-- name: ClearNameRegistration :exec
UPDATE phone_numbers SET name_registration_at = NULL, updated_at = now() WHERE id = @id;

-- name: MovePhoneNumber :execrows
-- A number stored under another account of the same workspace moves to the
-- account Meta now lists it under (the owner reconnected it through a new
-- WABA, app or connection method). Its id stays, so its conversations,
-- messages and campaigns stay with it. A row of another workspace is never
-- moved: the account must belong to the number's workspace.
UPDATE phone_numbers p SET account_id = a.id, updated_at = now()
FROM whatsapp_accounts a
WHERE p.id = @id AND a.id = @account_id AND a.tenant_id = p.tenant_id;

-- name: ListPhoneNumbers :many
SELECT p.*, a.name AS account_name, a.waba_id
FROM phone_numbers p JOIN whatsapp_accounts a ON a.id = p.account_id
ORDER BY p.is_default DESC, p.created_at;

-- name: InboundRoutingSignals :many
-- The connection test's routing hint, per number of the account: how many
-- outbound messages Meta reported delivered or read since @since_id (a
-- UUIDv7 bound on the message id, so the primary key bounds the scan),
-- counted up to 5, and the last customer message ('epoch' when none).
SELECT p.id, p.display_phone_number,
       (SELECT count(*) FROM (SELECT 1 FROM messages m
                              WHERE m.id >= @since_id::uuid AND m.phone_number_id = p.id AND m.direction = 'outbound' AND m.source NOT IN ('phone', 'history')
                                AND (m.delivered_at IS NOT NULL OR m.read_at IS NOT NULL)
                              LIMIT 5) d)::int AS delivered,
       coalesce((SELECT max(c.last_inbound_at) FROM conversations c WHERE c.phone_number_id = p.id), 'epoch'::timestamptz)::timestamptz AS last_inbound_at
FROM phone_numbers p
WHERE p.account_id = @account_id
ORDER BY p.created_at;

-- name: GetPhoneNumber :one
SELECT * FROM phone_numbers WHERE id = @id;

-- name: AccountMessagingLimits :many
-- What Meta reported for the account's numbers; they share one limit. A
-- number Meta no longer lists keeps its row and its last tier, and is read
-- here too. That is acceptable: the limit is the portfolio's, not the
-- number's, and a webhook that reports a new one updates every row of the
-- account (SetAccountMessagingLimit).
SELECT DISTINCT messaging_limit FROM phone_numbers WHERE account_id = @account_id AND messaging_limit <> '';

-- name: GetPhoneNumberByMetaID :one
SELECT * FROM phone_numbers WHERE phone_number_id = @phone_number_id;

-- name: GetDefaultPhoneNumber :one
SELECT * FROM phone_numbers ORDER BY is_default DESC, created_at LIMIT 1;

-- name: ClearDefaultPhoneNumber :exec
UPDATE phone_numbers SET is_default = false, updated_at = now() WHERE is_default;

-- name: SetDefaultPhoneNumber :execrows
UPDATE phone_numbers SET is_default = true, updated_at = now() WHERE id = @id;

-- ── Contacts ────────────────────────────────────────────────────────────────

-- name: UpsertContactByPhone :one
INSERT INTO contacts (phone_e164, wa_id, profile_name)
VALUES (@phone_e164::text, sqlc.narg(wa_id), @profile_name)
ON CONFLICT (tenant_id, phone_e164) WHERE phone_e164 IS NOT NULL DO UPDATE SET
    wa_id        = coalesce(excluded.wa_id, contacts.wa_id),
    profile_name = CASE WHEN excluded.profile_name <> '' THEN excluded.profile_name ELSE contacts.profile_name END,
    updated_at   = now()
RETURNING *;

-- name: TouchContactInbound :exec
UPDATE contacts SET last_inbound_at = greatest(coalesce(last_inbound_at, @at), @at), updated_at = now()
WHERE id = @id;

-- name: GetContact :one
SELECT * FROM contacts WHERE id = @id;

-- ── Messages ────────────────────────────────────────────────────────────────

-- name: InsertOutboundMessage :one
INSERT INTO messages (id, phone_number_id, contact_id, direction, type, body, payload, status, status_rank,
                      reply_to_wamid, source, created_by, consent_category, sent_by, ai_usage_id, template_snapshot,
                      connection_id, sender_kind, sender_id, sender_name)
VALUES (@id, @phone_number_id, @contact_id, 'outbound', @type, @body, @payload, 'pending', 0,
        sqlc.narg(reply_to_wamid), @source, sqlc.narg(created_by), sqlc.narg(consent_category),
        sqlc.narg(sent_by), sqlc.narg(ai_usage_id), sqlc.narg(template_snapshot),
        sqlc.narg(connection_id), sqlc.narg(sender_kind), sqlc.narg(sender_id), sqlc.narg(sender_name))
RETURNING *;

-- name: InsertInboundMessage :one
-- Duplicate deliveries of the same wamid insert nothing (no row returned).
INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, payload, status, status_rank,
                      reply_to_wamid, source, occurred_at)
VALUES (@phone_number_id, @contact_id, 'inbound', @wamid, @type, @body, @payload, 'received', 0,
        sqlc.narg(reply_to_wamid), 'webhook', @occurred_at)
ON CONFLICT (tenant_id, wamid) DO NOTHING
RETURNING *;

-- name: TakeHistoryMessage :one
-- The message of @wamid came with the chat history before it came live: the
-- row is the live one from now on (source webhook, or phone for an echo).
-- No row: it is live already, or the other side wrote it. What was edited
-- or deleted since stays so.
UPDATE messages SET source = @source, contact_id = @contact_id, occurred_at = @occurred_at,
    type    = CASE WHEN edited_at IS NULL AND revoked_at IS NULL THEN @type ELSE type END,
    body    = CASE WHEN edited_at IS NULL AND revoked_at IS NULL THEN @body ELSE body END,
    payload = CASE WHEN edited_at IS NULL AND revoked_at IS NULL THEN @payload ELSE payload END,
    reply_to_wamid = coalesce(sqlc.narg(reply_to_wamid), reply_to_wamid), updated_at = now()
WHERE wamid = @wamid AND source = 'history' AND direction = @direction
RETURNING *;

-- name: GetMessage :one
SELECT * FROM messages WHERE id = @id;

-- name: GetMessageByWAMID :one
SELECT * FROM messages WHERE wamid = @wamid;

-- name: ListReactionsToWAMIDs :many
-- The current reaction of each side (direction) to each of the given
-- messages: the side's latest reaction that was not refused or failed. An
-- empty emoji means the side removed its reaction. member_name is set for
-- reactions a person sent from the panel; contact_name for the customer's.
SELECT DISTINCT ON (m.payload -> 'reaction' ->> 'message_id', m.direction)
    (m.payload -> 'reaction' ->> 'message_id')::text AS target_wamid,
    m.id, m.direction, coalesce(m.payload -> 'reaction' ->> 'emoji', '')::text AS emoji,
    m.occurred_at, m.created_by, u.name AS member_name,
    coalesce(nullif(c.name, ''), nullif(c.profile_name, ''), c.phone_e164,
        '@' || nullif(contact_wa_username(c.id), ''), '')::text AS contact_name
FROM messages m
JOIN contacts c ON c.id = m.contact_id
LEFT JOIN users u ON u.id = m.created_by
WHERE m.type = 'reaction' AND (m.payload -> 'reaction' ->> 'message_id') = ANY(@wamids::text[])
  AND m.status NOT IN ('failed', 'cancelled', 'skipped')
ORDER BY m.payload -> 'reaction' ->> 'message_id', m.direction, m.occurred_at DESC, m.id DESC;

-- name: ClaimMessageForSend :one
-- Only a pending message, or a deferred one whose time has come, can be
-- sent. A message left in "sending" means a previous attempt died
-- mid-request; it must not be sent again.
UPDATE messages SET status = 'sending', status_rank = 1, attempts = attempts + 1, next_attempt_at = NULL, updated_at = now()
WHERE id = @id AND (status = 'pending' OR (status = 'deferred' AND next_attempt_at <= now()))
RETURNING *;

-- name: DeferMessage :exec
-- Meta withheld the message for ecosystem health (131049): it waits outside
-- any campaign window until next_attempt_at.
UPDATE messages SET status = 'deferred', status_rank = 0, error_code = sqlc.narg(error_code),
    error_title = sqlc.narg(error_title),
    next_attempt_at = now() + make_interval(secs => @after_seconds::double precision), updated_at = now()
WHERE id = @id AND status = 'sending';

-- name: MarkMessageSkipped :exec
-- Right before it was sent, consent blocked the message (or its contact was
-- deleted: failure_class says which).
UPDATE messages SET status = 'skipped', status_rank = 6, failure_class = @failure_class,
    error_code = @error_code, error_title = sqlc.narg(error_title), next_attempt_at = NULL, updated_at = now()
WHERE id = @id AND status IN ('pending', 'sending', 'deferred');

-- name: MarkMessageAccepted :exec
UPDATE messages SET wamid = coalesce(wamid, @wamid),
    status = CASE WHEN status_rank < 3 THEN 'sent' ELSE status END,
    status_rank = greatest(status_rank, 3),
    sent_at = coalesce(sent_at, now()), updated_at = now()
WHERE id = @id;

-- name: MessageOnDisconnectedAccount :one
-- Whether the message would go out through a disconnected account.
SELECT p.account_id, m.source FROM messages m
JOIN phone_numbers p ON p.id = m.phone_number_id
JOIN whatsapp_accounts a ON a.id = p.account_id
WHERE m.id = @id AND m.status IN ('pending', 'deferred') AND a.status = 'disconnected';

-- name: HoldDisconnectedMessage :one
-- The message waits for the account to be connected again. Its earlier
-- error (a retry, the refused token) is over.
-- The number may have moved to another account since account_id was read
-- and locked: then it goes out through that one.
UPDATE messages m SET status = 'held', status_rank = 0, next_attempt_at = NULL, error_code = NULL, error_title = NULL, updated_at = now()
FROM phone_numbers p
WHERE m.id = @id AND (m.status = @from_status OR (m.status = 'deferred' AND m.next_attempt_at <= now()))
  AND p.id = m.phone_number_id AND p.account_id = @account_id
RETURNING m.*;

-- name: FailDisconnectedMessage :one
-- API and partner messages do not wait: their sender is told now.
UPDATE messages m SET status = 'failed', status_rank = 6, next_attempt_at = NULL, error_code = @error_code, error_title = @error_title,
    failure_class = 'permanent', failed_at = coalesce(m.failed_at, now()), updated_at = now()
FROM phone_numbers p
WHERE m.id = @id AND m.status IN (@from_status, 'deferred')
  AND p.id = m.phone_number_id AND p.account_id = @account_id
RETURNING m.*;

-- name: UnsentAPIMessagesOfAccount :many
SELECT m.id FROM messages m JOIN phone_numbers p ON p.id = m.phone_number_id
WHERE p.account_id = @account_id AND m.status IN ('pending', 'deferred') AND m.source IN ('api', 'partner')
ORDER BY m.id;

-- name: ReleaseHeldOfAccount :many
-- The messages that waited for the account. A paused campaign's stay: its
-- resume releases them.
UPDATE messages m SET status = 'pending', status_rank = 0, updated_at = now()
FROM phone_numbers p
WHERE p.account_id = @account_id AND m.phone_number_id = p.id AND m.status = 'held'
  AND NOT EXISTS (SELECT 1 FROM campaigns c WHERE c.id = m.campaign_id AND c.status LIKE 'paused%')
RETURNING m.id, m.campaign_id;

-- name: ReleaseStrandedMessages :many
-- Messages still held although nothing holds them: their number's account
-- is connected and their campaign, if any, is not paused. A number that
-- moved to another account just as they were held leaves them behind.
UPDATE messages SET status = 'pending', status_rank = 0, updated_at = now()
WHERE status = 'held' AND id IN (
    SELECT m.id FROM messages m
    JOIN phone_numbers p ON p.id = m.phone_number_id
    JOIN whatsapp_accounts a ON a.id = p.account_id
    LEFT JOIN campaigns c ON c.id = m.campaign_id
    WHERE m.status = 'held' AND a.status <> 'disconnected' AND (c.status IS NULL OR c.status NOT LIKE 'paused%')
    ORDER BY m.id LIMIT @max_rows
    FOR UPDATE OF m SKIP LOCKED)
RETURNING id, campaign_id;

-- name: ReleaseRefusedMessage :exec
-- Meta refused the account's token for this send, so the message was not
-- sent and waits. Waiting for an answer about the token is not an attempt.
UPDATE messages SET status = 'pending', status_rank = 0, error_code = sqlc.narg(error_code), error_title = sqlc.narg(error_title),
    attempts = CASE WHEN @uncounted::boolean THEN greatest(attempts - 1, 0) ELSE attempts END, updated_at = now()
WHERE id = @id AND status = 'sending';

-- name: FailRefusedMessage :one
-- The token works, so the refusal was about this message.
UPDATE messages SET status = 'failed', status_rank = 6, error_code = sqlc.narg(error_code), error_title = sqlc.narg(error_title),
    failure_class = sqlc.narg(failure_class), failed_at = coalesce(failed_at, now()), updated_at = now()
WHERE id = @id AND status = @from_status
RETURNING *;

-- name: ReleaseMessageForRetry :exec
UPDATE messages SET status = 'pending', status_rank = 0, error_code = sqlc.narg(error_code),
    error_title = sqlc.narg(error_title), updated_at = now()
WHERE id = @id AND status = 'sending';

-- name: MarkMessageUnknown :exec
UPDATE messages SET status = 'unknown', status_rank = 2, error_title = sqlc.narg(error_title), updated_at = now()
WHERE id = @id AND status IN ('pending', 'sending');

-- name: MarkMessageFailed :exec
UPDATE messages SET status = 'failed', status_rank = 6, error_code = sqlc.narg(error_code),
    error_title = sqlc.narg(error_title), failure_class = sqlc.narg(failure_class),
    failed_at = coalesce(failed_at, now()), updated_at = now()
WHERE id = @id AND status IN ('pending', 'sending', 'unknown');

-- name: ApplyMessageStatus :one
-- Monotonic status transition from a webhook; see the messages table comment.
-- "read" implies a delivery; when the delivery's own report comes after it,
-- its earlier time is the delivery's.
UPDATE messages SET
    wamid        = coalesce(wamid, @wamid),
    status       = CASE WHEN @rank::smallint > status_rank AND NOT (@status::text = 'failed' AND status_rank >= 4)
                        THEN @status::text ELSE status END,
    status_rank  = CASE WHEN @rank::smallint > status_rank AND NOT (@status::text = 'failed' AND status_rank >= 4)
                        THEN @rank::smallint ELSE status_rank END,
    sent_at      = CASE WHEN @status::text IN ('sent', 'delivered', 'read') THEN coalesce(sent_at, @at) ELSE sent_at END,
    delivered_at = CASE @status::text WHEN 'delivered' THEN least(delivered_at, @at) WHEN 'read' THEN coalesce(delivered_at, @at) ELSE delivered_at END,
    read_at      = CASE WHEN @status::text = 'read' THEN coalesce(read_at, @at) ELSE read_at END,
    failed_at    = CASE WHEN @status::text = 'failed' AND status_rank < 4 THEN coalesce(failed_at, @at) ELSE failed_at END,
    error_code   = CASE WHEN @status::text = 'failed' AND status_rank < 4 THEN sqlc.narg(error_code) ELSE error_code END,
    error_title  = CASE WHEN @status::text = 'failed' AND status_rank < 4 THEN sqlc.narg(error_title) ELSE error_title END,
    failure_class = CASE WHEN @status::text = 'failed' AND status_rank < 4 THEN sqlc.narg(failure_class) ELSE failure_class END,
    updated_at   = now()
WHERE id = @id AND direction = 'outbound'
RETURNING *;

-- name: ListMessagesByContact :many
SELECT * FROM messages
WHERE contact_id = @contact_id AND (sqlc.narg(before_id)::uuid IS NULL OR id < sqlc.narg(before_id)::uuid)
ORDER BY id DESC
LIMIT @lim;

-- ── Media ───────────────────────────────────────────────────────────────────

-- name: InsertMediaFile :one
INSERT INTO media_files (message_id, meta_media_id, mime_type, filename, sha256)
VALUES (sqlc.narg(message_id), sqlc.narg(meta_media_id), @mime_type, @filename, @sha256)
RETURNING *;

-- name: GetMediaFile :one
SELECT * FROM media_files WHERE id = @id;

-- name: MarkMediaStored :execrows
-- Files we sent are recorded without a type: it is Meta's answer. No row:
-- the message or its contact was deleted during the download.
UPDATE media_files SET status = 'stored', storage_key = @storage_key, size_bytes = @size_bytes,
    mime_type = coalesce(nullif(mime_type, ''), @mime_type::text), last_error = NULL, updated_at = now()
WHERE id = @id;

-- name: MarkMediaFailed :exec
UPDATE media_files SET status = 'failed', last_error = @last_error, updated_at = now() WHERE id = @id;

-- name: ListMediaForMessage :many
SELECT * FROM media_files WHERE message_id = @message_id ORDER BY created_at;

-- ── Webhook events ──────────────────────────────────────────────────────────

-- name: InsertWebhookEvent :one
-- Returns no row when the identical body was already received.
INSERT INTO webhook_events (payload_sha256, body) VALUES (@payload_sha256, @body)
ON CONFLICT (tenant_id, payload_sha256) DO NOTHING
RETURNING id;

-- name: GetWebhookEvent :one
SELECT * FROM webhook_events WHERE id = @id;

-- name: MarkWebhookProcessed :exec
UPDATE webhook_events SET status = 'processed', processed_at = now(), attempts = attempts + 1, last_error = NULL
WHERE id = @id;

-- name: MarkWebhookAttempt :exec
UPDATE webhook_events SET attempts = attempts + 1, last_error = @last_error,
    status = CASE WHEN @final::boolean THEN 'failed' ELSE status END
WHERE id = @id;

-- name: SetWebhookEventBody :exec
UPDATE webhook_events SET body = @body WHERE id = @id;

-- name: DeleteOldWebhookEvents :execrows
-- One batch of the raw webhooks that are old enough to go, those that were
-- never processed later. One that a worker has at this moment stays.
DELETE FROM webhook_events d WHERE d.id IN (
    SELECT e.id FROM webhook_events e
    WHERE e.tenant_id = app_tenant_id() AND e.received_at < @processed_before
      AND (e.status = 'processed' OR e.received_at < @others_before)
    ORDER BY e.received_at LIMIT @batch_size
    FOR UPDATE SKIP LOCKED);

-- name: HasWebhookEvents :one
SELECT EXISTS (SELECT 1 FROM webhook_events WHERE tenant_id = app_tenant_id());

-- name: ForgetInWebhooks :exec
INSERT INTO webhook_forget (identity_hash) SELECT DISTINCT unnest(@hashes::bytea[])
ON CONFLICT (tenant_id, identity_hash) DO UPDATE SET requested_at = now();

-- name: ListWebhookForget :many
-- The people to take out of the raw webhooks, and as of when. settled: all
-- webhooks from before that are processed, so one pass is enough.
SELECT identity_hash, requested_at, (requested_at < coalesce((SELECT min(e.received_at) FROM webhook_events e
    WHERE e.tenant_id = app_tenant_id() AND e.status = 'pending'), 'infinity'::timestamptz))::boolean AS settled
FROM webhook_forget ORDER BY requested_at;

-- name: ListWebhookBodies :many
-- The next settled webhooks received until @until, oldest first.
SELECT id, body, received_at FROM webhook_events
WHERE tenant_id = app_tenant_id() AND status <> 'pending' AND received_at <= @until
  AND (received_at, id) > (@after_at::timestamptz, @after_id::uuid)
ORDER BY received_at, id LIMIT @batch_size;

-- name: DeleteWebhookForget :exec
-- The people of one pass, unless one was deleted again since, or a webhook
-- from before the deletion is not processed yet.
DELETE FROM webhook_forget f USING (SELECT unnest(@hashes::bytea[]) AS hash, unnest(@requested::timestamptz[]) AS at) d
WHERE f.identity_hash = d.hash AND f.requested_at = d.at AND NOT EXISTS (SELECT 1 FROM webhook_events e
    WHERE e.tenant_id = app_tenant_id() AND e.status = 'pending' AND e.received_at <= f.requested_at);

-- ── Templates ───────────────────────────────────────────────────────────────

-- name: UpsertTemplate :one
-- A template a member just submitted.
INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, parameter_format,
                               components, submitted_by, submitted_at, status_at, change_seen_at, synced_at)
VALUES (@account_id, @meta_template_id, @name, @language, @category, @status, @parameter_format,
        @components, sqlc.narg(submitted_by), now(), now(), now(), now())
ON CONFLICT (account_id, name, language) DO UPDATE SET
    meta_template_id = excluded.meta_template_id,
    category         = excluded.category,
    status           = excluded.status,
    parameter_format = excluded.parameter_format,
    components       = excluded.components,
    submitted_by     = excluded.submitted_by,
    submitted_at     = now(),
    status_at        = now(),
    change_seen_at   = now(),
    synced_at        = now(),
    updated_at       = now()
RETURNING *;

-- name: SyncTemplate :one
-- What GET /{waba-id}/message_templates reported at @read_at. What Meta
-- says only in its webhooks (the words of a pause, a rejection's
-- recommendation, when an announced category change happens) stays while
-- it still fits.
INSERT INTO message_templates AS t (account_id, meta_template_id, name, language, category, status, parameter_format,
                               components, rejected_reason, quality_score, quality_reasons, quality_at, sub_category,
                               previous_category, announced_category, meta_updated_at, synced_at)
VALUES (@account_id, @meta_template_id, @name, @language, @category, @status, @parameter_format,
        @components, @rejected_reason, @quality_score, @quality_reasons::text[], sqlc.narg(quality_at), @sub_category,
        @previous_category, @correct_category, sqlc.narg(meta_updated_at), now())
ON CONFLICT (account_id, name, language) DO UPDATE SET
    meta_template_id = excluded.meta_template_id,
    category         = excluded.category,
    status           = excluded.status,
    parameter_format = excluded.parameter_format,
    components       = excluded.components,
    rejected_reason  = excluded.rejected_reason,
    status_at        = CASE WHEN t.status = excluded.status THEN t.status_at ELSE @read_at::timestamptz END,
    status_title     = CASE WHEN t.status = excluded.status THEN t.status_title ELSE '' END,
    status_detail    = CASE WHEN t.status = excluded.status THEN t.status_detail ELSE '' END,
    disable_at       = CASE WHEN t.status = excluded.status THEN t.disable_at END,
    rejection_detail = CASE WHEN excluded.status = 'REJECTED' THEN t.rejection_detail ELSE '' END,
    rejection_recommendation = CASE WHEN excluded.status = 'REJECTED' THEN t.rejection_recommendation ELSE '' END,
    quality_score    = CASE WHEN excluded.quality_score = '' THEN t.quality_score ELSE excluded.quality_score END,
    quality_reasons  = CASE WHEN excluded.quality_score = '' THEN t.quality_reasons ELSE excluded.quality_reasons END,
    quality_at       = coalesce(excluded.quality_at, CASE WHEN t.quality_score = excluded.quality_score THEN t.quality_at END),
    sub_category     = excluded.sub_category,
    previous_category = CASE WHEN excluded.previous_category <> '' THEN excluded.previous_category
                             WHEN t.category <> excluded.category THEN t.category ELSE t.previous_category END,
    announced_category = CASE WHEN excluded.announced_category <> '' THEN excluded.announced_category
                              WHEN t.announced_category <> excluded.category AND t.announced_category_at > now() THEN t.announced_category
                              ELSE '' END,
    announced_category_at = CASE WHEN t.announced_category = '' OR t.announced_category = excluded.category THEN NULL
                                 WHEN excluded.announced_category IN ('', t.announced_category) AND t.announced_category_at > now()
                                 THEN t.announced_category_at END,
    meta_updated_at  = excluded.meta_updated_at,
    synced_at        = now(),
    updated_at       = now()
RETURNING *;

-- name: LockAccountTemplates :many
SELECT * FROM message_templates WHERE account_id = @account_id ORDER BY id FOR NO KEY UPDATE;

-- name: LockTemplate :one
SELECT * FROM message_templates WHERE id = @id FOR NO KEY UPDATE;

-- name: LockTemplatesByMetaID :many
SELECT * FROM message_templates WHERE meta_template_id = @meta_template_id ORDER BY id FOR NO KEY UPDATE;

-- name: TouchTemplateSynced :exec
UPDATE message_templates SET synced_at = now() WHERE id = @id;

-- name: SetTemplateState :one
-- What a webhook or a member's edit changed on a locked row.
UPDATE message_templates SET
    category = @category, status = @status, status_at = sqlc.narg(status_at), status_title = @status_title,
    status_detail = @status_detail, disable_at = sqlc.narg(disable_at), rejected_reason = @rejected_reason,
    rejection_detail = @rejection_detail, rejection_recommendation = @rejection_recommendation,
    previous_category = @previous_category, announced_category = @announced_category,
    announced_category_at = sqlc.narg(announced_category_at), quality_score = @quality_score,
    quality_reasons = @quality_reasons::text[], quality_at = sqlc.narg(quality_at),
    parameter_format = @parameter_format, components = @components, submitted_by = sqlc.narg(submitted_by),
    submitted_at = sqlc.narg(submitted_at), change_seen_at = clock_timestamp(), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: DeleteTemplatesNotSynced :execrows
DELETE FROM message_templates WHERE account_id = @account_id AND synced_at < @since;

-- name: ListTemplates :many
SELECT sqlc.embed(t), a.name AS account_name, coalesce(u.name, '')::text AS submitted_by_name
FROM message_templates t JOIN whatsapp_accounts a ON a.id = t.account_id
LEFT JOIN users u ON u.id = t.submitted_by
WHERE (sqlc.narg(account_id)::uuid IS NULL OR t.account_id = sqlc.narg(account_id)::uuid)
  AND (sqlc.narg(status)::text IS NULL OR t.status = sqlc.narg(status)::text)
  AND (sqlc.narg(tag_id)::uuid IS NULL OR EXISTS (SELECT 1 FROM template_tag_links l
       WHERE l.tag_id = sqlc.narg(tag_id)::uuid AND l.account_id = t.account_id AND l.template_name = t.name))
  AND (sqlc.narg(phone_number_id)::uuid IS NULL
       OR t.account_id = (SELECT p.account_id FROM phone_numbers p WHERE p.id = sqlc.narg(phone_number_id)::uuid))
  -- numbers: only templates of their accounts (a ClickFix connection's key).
  AND (sqlc.narg(numbers)::uuid[] IS NULL
       OR t.account_id IN (SELECT p.account_id FROM phone_numbers p WHERE p.id = ANY (sqlc.narg(numbers)::uuid[])))
ORDER BY t.name, t.language;

-- name: GetTemplate :one
SELECT * FROM message_templates WHERE id = @id;

-- name: GetTemplateWithAccount :one
SELECT sqlc.embed(t), a.name AS account_name, coalesce(u.name, '')::text AS submitted_by_name
FROM message_templates t JOIN whatsapp_accounts a ON a.id = t.account_id
LEFT JOIN users u ON u.id = t.submitted_by
WHERE t.id = @id;

-- name: FindApprovedTemplate :one
SELECT * FROM message_templates
WHERE account_id = @account_id AND name = @name AND language = @language;

-- name: DeleteTemplate :execrows
DELETE FROM message_templates WHERE id = @id;

-- name: SetMessageMetaStatus :exec
-- Meta's own state for paced templates (accepted, held_for_quality_assessment, paused).
UPDATE messages SET meta_status = @meta_status, updated_at = now() WHERE id = @id;

-- name: ContactHasMessages :one
-- Whether there are messages with the contact besides @wamid. A first
-- message that was an automatic reply and started nothing does not count:
-- the first real one is the new contact's.
SELECT EXISTS (SELECT 1 FROM messages m WHERE m.contact_id = @contact_id AND m.wamid IS DISTINCT FROM @wamid::text
  AND NOT EXISTS (SELECT 1 FROM auto_reply_checks k WHERE k.message_id = m.id AND k.new_contact AND 'automation' = ANY (k.skipped)));

-- name: CountCampaignsForAccount :one
SELECT count(*) FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id WHERE p.account_id = @account_id;
