-- name: InsertCampaign :one
INSERT INTO campaigns (name, phone_number_id, template_name, template_language, template_params, audience, window_size, created_by, offer_id, priority, max_mps,
    created_by_api_key, suggested_start_at)
VALUES (@name, @phone_number_id, @template_name, @template_language, @template_params, @audience, @window_size, sqlc.narg(created_by), sqlc.narg(offer_id), @priority, sqlc.narg(max_mps),
    sqlc.narg(created_by_api_key), sqlc.narg(suggested_start_at))
RETURNING *;

-- name: CampaignWroteToSomebody :one
-- Whether the campaign has a message, sent or not.
SELECT EXISTS (SELECT 1 FROM messages WHERE campaign_id = @campaign_id);

-- name: APIKeyNames :many
-- The names of API keys, revoked ones included.
SELECT id, name FROM api_keys WHERE id = ANY(@ids::uuid[]);

-- name: GetCampaign :one
SELECT * FROM campaigns WHERE id = @id;

-- name: LockCampaign :one
-- NO KEY: whoever writes a row that refers to the campaign (a message) does
-- not wait for it.
SELECT * FROM campaigns WHERE id = @id FOR NO KEY UPDATE;

-- name: ListCampaigns :many
SELECT * FROM campaigns
WHERE (sqlc.narg(status)::text IS NULL OR status = sqlc.narg(status)::text)
  AND (sqlc.narg(before_id)::uuid IS NULL OR id < sqlc.narg(before_id)::uuid)
  AND (coalesce(cardinality(@label_ids::uuid[]), 0) = 0 OR (SELECT count(*) FROM campaign_label_links k
       WHERE k.campaign_id = campaigns.id AND k.label_id = ANY(@label_ids::uuid[]))
       >= CASE WHEN @all_labels::boolean THEN cardinality(@label_ids::uuid[]) ELSE 1 END)
  AND (NOT @unlabelled::boolean OR NOT EXISTS (SELECT 1 FROM campaign_label_links k WHERE k.campaign_id = campaigns.id))
  AND (sqlc.narg(query)::text IS NULL OR fold_text(campaigns.name) LIKE sqlc.narg(query)::text OR fold_text(campaigns.template_name) LIKE sqlc.narg(query)::text
       OR EXISTS (SELECT 1 FROM campaign_label_links k JOIN campaign_labels l ON l.id = k.label_id
                  WHERE k.campaign_id = campaigns.id AND fold_text(l.name || ' ' || l.group_name) LIKE sqlc.narg(query)::text))
ORDER BY id DESC LIMIT @lim;

-- name: ListCampaignsByActivity :many
-- The panel's list: what is going on first (sending or paused), then by the
-- campaign's own date: when it finished, else started, else was created.
SELECT c.* FROM campaigns c
WHERE (sqlc.narg(status)::text IS NULL OR c.status = sqlc.narg(status)::text)
  AND (sqlc.narg(before_id)::uuid IS NULL
       OR (CASE WHEN c.status IN ('preparing', 'running') OR c.status LIKE 'paused%' THEN 1 ELSE 0 END,
           coalesce(c.finished_at, c.started_at, c.created_at), c.id)
          < (SELECT CASE WHEN b.status IN ('preparing', 'running') OR b.status LIKE 'paused%' THEN 1 ELSE 0 END,
                    coalesce(b.finished_at, b.started_at, b.created_at), b.id
             FROM campaigns b WHERE b.id = sqlc.narg(before_id)::uuid))
  AND (coalesce(cardinality(@label_ids::uuid[]), 0) = 0 OR (SELECT count(*) FROM campaign_label_links k
       WHERE k.campaign_id = c.id AND k.label_id = ANY(@label_ids::uuid[]))
       >= CASE WHEN @all_labels::boolean THEN cardinality(@label_ids::uuid[]) ELSE 1 END)
  AND (NOT @unlabelled::boolean OR NOT EXISTS (SELECT 1 FROM campaign_label_links k WHERE k.campaign_id = c.id))
  AND (sqlc.narg(query)::text IS NULL OR fold_text(c.name) LIKE sqlc.narg(query)::text OR fold_text(c.template_name) LIKE sqlc.narg(query)::text
       OR EXISTS (SELECT 1 FROM campaign_label_links k JOIN campaign_labels l ON l.id = k.label_id
                  WHERE k.campaign_id = c.id AND fold_text(l.name || ' ' || l.group_name) LIKE sqlc.narg(query)::text))
ORDER BY CASE WHEN c.status IN ('preparing', 'running') OR c.status LIKE 'paused%' THEN 1 ELSE 0 END DESC,
    coalesce(c.finished_at, c.started_at, c.created_at) DESC, c.id DESC LIMIT @lim;

-- name: UpdateCampaignDraft :one
UPDATE campaigns SET
    name              = coalesce(sqlc.narg(name), name),
    phone_number_id   = coalesce(sqlc.narg(phone_number_id), phone_number_id),
    template_name     = coalesce(sqlc.narg(template_name), template_name),
    template_language = coalesce(sqlc.narg(template_language), template_language),
    template_params   = coalesce(sqlc.narg(template_params), template_params),
    audience          = coalesce(sqlc.narg(audience), audience),
    window_size       = coalesce(sqlc.narg(window_size), window_size),
    priority          = coalesce(sqlc.narg(priority), priority),
    max_mps           = CASE WHEN @clear_max_mps::boolean THEN NULL ELSE coalesce(sqlc.narg(max_mps), max_mps) END,
    suggested_start_at = CASE WHEN @clear_suggested_start_at::boolean THEN NULL ELSE coalesce(sqlc.narg(suggested_start_at), suggested_start_at) END,
    updated_at        = now()
WHERE id = @id AND status IN ('draft', 'scheduled')
RETURNING *;

-- name: DeleteCampaign :execrows
DELETE FROM campaigns WHERE id = @id AND status IN ('draft', 'scheduled', 'completed', 'cancelled', 'failed');

-- name: SetCampaignStatus :one
-- Generic transition guarded by the allowed source states.
UPDATE campaigns SET status = @status,
    scheduled_at = CASE @status::text WHEN 'scheduled' THEN sqlc.narg(scheduled_at) WHEN 'draft' THEN NULL ELSE scheduled_at END,
    started_at   = CASE WHEN @status::text IN ('preparing', 'running') THEN coalesce(started_at, now()) ELSE started_at END,
    finished_at  = CASE WHEN @status::text IN ('completed', 'cancelled', 'failed') THEN now() ELSE finished_at END,
    dispatch_gen = CASE WHEN @status::text = 'running' THEN dispatch_gen + 1 ELSE dispatch_gen END,
    last_error   = CASE WHEN @status::text = 'failed' THEN sqlc.narg(last_error) ELSE last_error END,
    updated_at   = now()
WHERE id = @id AND status = ANY(@from_states::text[])
RETURNING *;

-- name: DueScheduledCampaigns :many
SELECT id FROM campaigns WHERE status = 'scheduled' AND scheduled_at <= now() ORDER BY scheduled_at, id LIMIT 500;

-- name: SetMaterializeCursor :exec
UPDATE campaigns SET materialize_cursor = @cursor, total_recipients = total_recipients + @added, updated_at = now()
WHERE id = @id;

-- name: InsertCampaignEvent :exec
INSERT INTO campaign_events (campaign_id, kind, detail, actor_id) VALUES (@campaign_id, @kind, @detail, sqlc.narg(actor_id));

-- name: ListCampaignEvents :many
SELECT e.*, coalesce(u.name, '')::text AS actor_name FROM campaign_events e LEFT JOIN users u ON u.id = e.actor_id
WHERE e.campaign_id = @campaign_id ORDER BY e.id DESC LIMIT 200;

-- name: CampaignCollected :one
-- Whether the campaign's audience was stored to the end (the event is
-- written in the transaction that ends it). A campaign paused before that
-- has only a part of its recipients.
SELECT EXISTS (SELECT 1 FROM campaign_events WHERE campaign_id = @campaign_id AND kind = 'materialized');

-- name: InsertRecipient :execrows
-- Each phone once per campaign; a contact without a phone (NULL) once too.
INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state, skip_reason)
SELECT @campaign_id::uuid, @contact_id::uuid, sqlc.narg(phone_e164)::text, @state::text, sqlc.narg(skip_reason)::text
WHERE sqlc.narg(phone_e164)::text IS NOT NULL OR NOT EXISTS (SELECT 1 FROM campaign_recipients r
    WHERE r.campaign_id = @campaign_id::uuid AND r.contact_id = @contact_id::uuid AND r.phone_e164 IS NULL)
ON CONFLICT (campaign_id, phone_e164) DO NOTHING;

-- name: ClaimPendingRecipients :many
-- counted_only: without people who do not count towards the plan's contacts
-- yet (there is no room for them).
SELECT r.id, r.contact_id, r.message_id, r.state FROM campaign_recipients r
WHERE r.campaign_id = @campaign_id AND r.state = 'pending'
  AND (NOT @counted_only::boolean OR NOT EXISTS (SELECT 1 FROM contacts c WHERE c.id = r.contact_id AND NOT c.counted))
ORDER BY r.id LIMIT @lim
FOR UPDATE SKIP LOCKED;

-- name: ClaimDueRetries :many
-- Recipients whose withheld (131049) message may be sent again: a new
-- message replaces message_id. Only what the campaign's plan allows.
SELECT r.id, r.contact_id, r.message_id, r.state FROM campaign_recipients r JOIN campaigns c ON c.id = r.campaign_id
WHERE r.campaign_id = @campaign_id AND r.state = 'retry' AND r.next_attempt_at <= now()
  AND c.resend_mode <> 'off' AND (c.resend_at IS NULL OR c.resend_at <= now()) AND r.resends < c.resend_attempts
ORDER BY r.next_attempt_at, r.id LIMIT @lim
FOR UPDATE OF r SKIP LOCKED;

-- name: DueRetryContacts :many
-- The people ClaimDueRetries is about to take whose numbers İYS may know
-- (+90): it is asked again before a later try.
SELECT sqlc.embed(k) FROM campaign_recipients r JOIN campaigns c ON c.id = r.campaign_id JOIN contacts k ON k.id = r.contact_id
WHERE r.campaign_id = @campaign_id AND r.state = 'retry' AND r.next_attempt_at <= now() AND c.status = 'running'
  AND c.resend_mode <> 'off' AND (c.resend_at IS NULL OR c.resend_at <= now()) AND r.resends < c.resend_attempts
  AND k.phone_e164 LIKE '+90%'
ORDER BY r.next_attempt_at, r.id LIMIT @lim;

-- name: MarkRecipientQueued :exec
-- The recipient now mirrors the new message (pending).
UPDATE campaign_recipients SET state = 'queued', message_id = @message_id,
    resends = resends + CASE WHEN state = 'retry' THEN 1 ELSE 0 END, next_attempt_at = NULL,
    msg_status = 'pending', error_code = NULL, failure_class = NULL, failed_at = NULL, updated_at = now()
WHERE id = @id;

-- name: ScheduleRecipientResend :execrows
-- Meta withheld a campaign message (131049): its recipient gets a new one no
-- earlier than after_seconds, once. The caller holds the campaign's row and
-- checked its plan.
UPDATE campaign_recipients r SET state = 'retry',
    next_attempt_at = now() + make_interval(secs => @after_seconds::double precision), updated_at = now()
WHERE r.message_id = @message_id AND r.state = 'queued' AND r.resends < @max_resends::integer;

-- name: GiveUpResends :execrows
-- Nobody of these is written to again: they show the withheld message, failed
-- for the ecosystem limit, so a later campaign can take them as its audience.
-- all: everybody who waits; otherwise only who has no try left.
UPDATE campaign_recipients r SET state = 'queued', next_attempt_at = NULL, updated_at = now()
WHERE r.campaign_id = @campaign_id AND r.state = 'retry' AND (@all_waiting::boolean OR r.resends >= @max_resends::integer);

-- name: AdoptDeferredMessages :execrows
-- Until later tries could be planned, a campaign message Meta withheld in
-- its answer to the request waited itself (status deferred). One that still
-- waits joins the plan with the time it had.
WITH m AS (
    SELECT x.id, x.next_attempt_at FROM messages x WHERE x.campaign_id = @campaign_id AND x.status = 'deferred' FOR UPDATE
), f AS (
    UPDATE messages u SET status = 'failed', status_rank = 6, failure_class = 'ecosystem_limit',
        failed_at = coalesce(u.failed_at, now()), next_attempt_at = NULL, updated_at = now()
    FROM m WHERE u.id = m.id
)
UPDATE campaign_recipients r SET state = 'retry', next_attempt_at = coalesce(m.next_attempt_at, now()), updated_at = now()
FROM m WHERE r.message_id = m.id AND r.state = 'queued';

-- name: SetCampaignResendPlan :one
UPDATE campaigns SET resend_mode = @mode, resend_at = sqlc.narg(at), resend_attempts = @attempts, resend_until = sqlc.narg(until), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: AwaitingFate :one
-- Whether Meta accepted a marketing message of the campaign a moment ago and
-- has not said yet what became of it: it may still withhold it.
SELECT EXISTS (SELECT 1 FROM messages WHERE campaign_id = @campaign_id AND status = 'sent' AND consent_category = 'marketing'
    AND sent_at > now() - make_interval(secs => @within_seconds::double precision))::boolean;

-- name: CountRetries :one
SELECT count(*) FILTER (WHERE r.next_attempt_at <= now() AND (c.resend_at IS NULL OR c.resend_at <= now())) AS due, count(*) AS total
FROM campaign_recipients r JOIN campaigns c ON c.id = r.campaign_id WHERE r.campaign_id = @campaign_id AND r.state = 'retry';

-- name: CampaignNextResends :many
-- When the first person Meta put off is tried again, per campaign, and from
-- when everybody who waits may be (ready_at: Meta's day is over for all).
SELECT t.campaign_id, greatest(t.next_at, t.resend_at)::timestamptz AS next_at, t.ready_at::timestamptz AS ready_at FROM (
    SELECT c.id AS campaign_id, c.resend_at, least(
        (SELECT min(r.next_attempt_at) FROM campaign_recipients r WHERE r.campaign_id = c.id AND r.state = 'retry'),
        (SELECT min(m.next_attempt_at) FROM messages m WHERE m.campaign_id = c.id AND m.status = 'deferred')) AS next_at,
    greatest(
        (SELECT max(r.next_attempt_at) FROM campaign_recipients r WHERE r.campaign_id = c.id AND r.state = 'retry'),
        (SELECT max(m.next_attempt_at) FROM messages m WHERE m.campaign_id = c.id AND m.status = 'deferred')) AS ready_at
    FROM campaigns c WHERE c.id = ANY (@ids::uuid[])) t
WHERE t.next_at IS NOT NULL;

-- name: MarkRecipientSkipped :exec
UPDATE campaign_recipients SET state = 'skipped', skip_reason = @skip_reason, updated_at = now() WHERE id = @id;

-- name: CancelPendingRecipients :execrows
UPDATE campaign_recipients SET state = 'cancelled', next_attempt_at = NULL, updated_at = now()
WHERE campaign_id = @campaign_id AND state IN ('pending', 'retry');

-- name: CountInFlight :one
SELECT count(*) FROM messages WHERE campaign_id = @campaign_id AND status IN ('pending', 'sending');

-- name: CountPendingRecipients :one
SELECT count(*) FROM campaign_recipients WHERE campaign_id = @campaign_id AND state = 'pending';

-- name: OnlyNewRecipientsLeft :one
-- Whether everybody a campaign still has to write to would be a new contact
-- of the plan: the rule for pausing at the contact limit and for staying
-- paused. Who waits for another try, and a message on its way, deferred or
-- held, is somebody to go on for.
SELECT (EXISTS (SELECT 1 FROM campaign_recipients p WHERE p.campaign_id = @campaign_id AND p.state IN ('pending', 'retry'))
    AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.campaign_id = @campaign_id AND m.status IN ('pending', 'sending', 'deferred', 'held'))
    AND NOT EXISTS (SELECT 1 FROM campaign_recipients r WHERE r.campaign_id = @campaign_id AND r.state IN ('pending', 'retry')
        AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.id = r.contact_id AND NOT c.counted)))::boolean;

-- name: CountHeld :one
SELECT count(*) FROM messages WHERE campaign_id = @campaign_id AND status = 'held';

-- name: ReleaseHeldMessages :many
UPDATE messages SET status = 'pending', status_rank = 0, updated_at = now()
WHERE campaign_id = @campaign_id AND status = 'held'
RETURNING id;

-- name: CancelUnsentMessages :execrows
UPDATE messages SET status = 'cancelled', failure_class = 'cancelled', next_attempt_at = NULL, updated_at = now()
WHERE campaign_id = @campaign_id AND status IN ('pending', 'held', 'deferred');

-- name: CountDeferred :one
SELECT count(*) FROM messages WHERE campaign_id = @campaign_id AND status = 'deferred';

-- name: DueDeferredMessages :many
-- Deferred messages whose retry time passed a while ago: their send task
-- may have been lost.
SELECT id, campaign_id FROM messages
WHERE status = 'deferred' AND next_attempt_at < now() - make_interval(secs => @older_than_seconds::double precision)
ORDER BY next_attempt_at LIMIT 1000;

-- name: HoldIfCampaignStopped :one
-- Called before a campaign message is claimed: a paused campaign holds it,
-- a cancelled or failed one cancels it.
-- Every pause holds (paused, and later pause kinds such as an expired
-- offer) except paused_limit: messages queued before the portfolio limit
-- was reached were within it and still go out. After the campaign's last
-- date nobody gets a message.
UPDATE messages m SET status = CASE WHEN c.status LIKE 'paused%' AND c.status <> 'paused_limit' THEN 'held' ELSE 'cancelled' END,
    failure_class = CASE WHEN c.status LIKE 'paused%' AND c.status <> 'paused_limit' THEN m.failure_class ELSE 'cancelled' END,
    next_attempt_at = NULL, updated_at = now()
FROM campaigns c
WHERE m.id = @id AND m.campaign_id = c.id
  AND (m.status = 'pending' OR (m.status = 'deferred' AND m.next_attempt_at <= now()))
  AND ((c.status LIKE 'paused%' AND c.status <> 'paused_limit') OR c.status IN ('cancelled', 'failed') OR c.resend_until <= now())
RETURNING m.status;

-- name: CampaignRecipientStats :many
SELECT state, count(*) AS n FROM campaign_recipients WHERE campaign_id = @campaign_id GROUP BY state;

-- name: CampaignMessageStats :many
SELECT status, count(*) AS n FROM messages WHERE campaign_id = @campaign_id GROUP BY status;

-- name: ListRecipients :many
SELECT r.*, m.status AS message_status, m.error_code, m.error_title, m.failure_class,
    coalesce(campaign_recipient_class(r.state, r.skip_reason, m.status, m.failure_class), '')::text AS unreached_class,
    coalesce(contact_wa_user_id(r.contact_id), '')::text AS wa_user_id, coalesce(contact_wa_username(r.contact_id), '')::text AS wa_username
FROM campaign_recipients r LEFT JOIN messages m ON m.id = r.message_id
WHERE r.campaign_id = @campaign_id
  AND (sqlc.narg(state)::text IS NULL OR r.state = sqlc.narg(state)::text)
  AND (sqlc.narg(class)::text IS NULL OR campaign_recipient_class(r.state, r.skip_reason, m.status, m.failure_class) = sqlc.narg(class)::text)
  AND (sqlc.narg(before_id)::uuid IS NULL OR r.id < sqlc.narg(before_id)::uuid)
ORDER BY r.id DESC LIMIT @lim;

-- name: StuckSendingMessages :many
-- Claimed more than the given age ago and never settled: the worker died.
SELECT id FROM messages WHERE status = 'sending' AND updated_at < now() - make_interval(secs => @older_than_seconds::double precision)
LIMIT 500;

-- name: StalePendingMessages :many
-- Pending for longer than expected: its send task may have been lost.
SELECT id, campaign_id FROM messages WHERE status = 'pending' AND updated_at < now() - make_interval(secs => @older_than_seconds::double precision)
ORDER BY updated_at LIMIT 1000;

-- name: TouchMessage :exec
UPDATE messages SET updated_at = now() WHERE id = @id AND status = 'pending';

-- name: IdleRunningCampaigns :many
-- Running campaigns whose dispatcher has not moved for a while.
SELECT id FROM campaigns WHERE status = 'running' AND updated_at < now() - make_interval(secs => @older_than_seconds::double precision) ORDER BY id;

-- name: TouchCampaign :exec
UPDATE campaigns SET updated_at = now() WHERE id = @id;

-- name: StalePreparingCampaigns :many
SELECT id FROM campaigns WHERE status = 'preparing' AND updated_at < now() - make_interval(secs => @older_than_seconds::double precision) ORDER BY id;

-- name: InsertCampaignMessage :one
INSERT INTO messages (id, phone_number_id, contact_id, direction, type, body, payload, status, status_rank, source, campaign_id, consent_category, retry_of, template_snapshot)
VALUES (@id, @phone_number_id, @contact_id, 'outbound', 'template', @body, @payload, 'pending', 0, 'campaign', @campaign_id, @consent_category, sqlc.narg(retry_of), sqlc.narg(template_snapshot))
RETURNING *;

-- name: ClaimCampaignProgress :one
-- Returns the campaign when its progress may be published now; otherwise
-- marks it dirty for the reaper and returns no row.
WITH claim AS (
    UPDATE campaigns c SET progress_published_at = now(), progress_dirty = false
    WHERE c.id = @id AND (c.progress_published_at IS NULL OR c.progress_published_at < now() - interval '2 seconds')
    RETURNING c.*
), dirty AS (
    UPDATE campaigns d SET progress_dirty = true
    WHERE d.id = @id AND NOT EXISTS (SELECT 1 FROM claim)
)
SELECT * FROM claim;

-- name: TakeDirtyCampaigns :many
-- One that somebody is changing stays for the next time.
UPDATE campaigns SET progress_dirty = false, progress_published_at = now()
WHERE id IN (SELECT d.id FROM campaigns d WHERE d.progress_dirty ORDER BY d.id FOR NO KEY UPDATE SKIP LOCKED)
RETURNING *;

-- name: ListCampaignsChangedSince :many
-- Realtime re-sync after missed events: campaigns changed at or after since,
-- and every active one (their counters change without touching the row).
SELECT * FROM campaigns
WHERE (updated_at >= @since OR status IN ('preparing', 'running', 'paused_limit'))
  AND (sqlc.narg(id)::uuid IS NULL OR id = sqlc.narg(id)::uuid)
ORDER BY updated_at, id
LIMIT @lim;

-- name: DueResumes :many
-- Paused campaigns whose resume time has come: paused_limit when the
-- portfolio limit frees up, any pause with a resume scheduled by an
-- operator.
SELECT id FROM campaigns WHERE resume_at <= now() AND status LIKE 'paused%' ORDER BY resume_at LIMIT 100;

-- name: DisconnectPausesToResume :many
-- Campaigns paused by a disconnect whose number belongs to a connected
-- account now (of account_id, or any). One with a resume time waits for it:
-- a person chose it, or it is the end of quiet hours.
SELECT c.id FROM campaigns c
JOIN phone_numbers p ON p.id = c.phone_number_id
JOIN whatsapp_accounts a ON a.id = p.account_id
WHERE c.status = 'paused' AND c.paused_reason = 'channel_disconnected' AND c.resume_at IS NULL AND a.status = 'active'
  AND (sqlc.narg(account_id)::uuid IS NULL OR p.account_id = sqlc.narg(account_id)::uuid)
ORDER BY c.id LIMIT 500;

-- name: CountUnsentRecipients :one
-- The people a paused campaign has not sent to yet, as far as it knows them.
SELECT count(*) FROM campaign_recipients r LEFT JOIN messages m ON m.id = r.message_id
WHERE r.campaign_id = @campaign_id
  AND (r.state IN ('pending', 'retry') OR (r.state = 'queued' AND m.status IN ('pending', 'held', 'deferred')));

-- name: CountNotSentRecipients :one
-- The people an ended campaign did not write to because it ended.
SELECT count(*) FROM campaign_recipients
WHERE campaign_id = @campaign_id AND (state = 'cancelled' OR (state = 'queued' AND msg_status = 'cancelled'));

-- name: CampaignSending :one
-- Whether a message of the campaign is on its way to Meta right now.
SELECT EXISTS (SELECT 1 FROM messages WHERE campaign_id = @campaign_id AND status = 'sending')::boolean;

-- name: LastAccountEvent :one
-- The newest of these account events that arrived since.
SELECT kind FROM whatsapp_account_events
WHERE account_id = @account_id AND kind = ANY(@kinds::text[]) AND received_at >= @since
  -- account_update.disabled_update also reports that a ban was lifted.
  AND coalesce(payload -> 'ban_info' ->> 'waba_ban_state', '') <> 'REINSTATE'
ORDER BY received_at DESC LIMIT 1;

-- name: SetCampaignEndReason :exec
UPDATE campaigns SET end_reason = @end_reason WHERE id = @id;

-- name: SetCampaignPauseInfo :one
UPDATE campaigns SET paused_reason = @reason, paused_at = now(), paused_by = sqlc.narg(paused_by), resume_at = sqlc.narg(resume_at), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: ClearCampaignPauseInfo :one
UPDATE campaigns SET paused_reason = NULL, paused_at = NULL, paused_by = NULL, resume_at = NULL, category_change = NULL, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: SetCampaignResumeAt :one
UPDATE campaigns SET resume_at = sqlc.narg(resume_at), updated_at = now()
WHERE id = @id AND status LIKE 'paused%'
RETURNING *;

-- name: InsertCampaignPause :one
-- paused_by names a member; an API key's id is not one.
INSERT INTO campaign_pauses (campaign_id, status, reason, detail, paused_by, resume_at, snapshot)
VALUES (@campaign_id, @status, @reason, @detail, (SELECT u.id FROM users u WHERE u.id = sqlc.narg(paused_by)::uuid), sqlc.narg(resume_at), @snapshot)
RETURNING *;

-- name: CloseCampaignPause :exec
-- The open pause of a campaign ends with its resume.
UPDATE campaign_pauses SET resumed_at = now(), resumed_by = (SELECT u.id FROM users u WHERE u.id = sqlc.narg(resumed_by)::uuid), changes = sqlc.narg(changes)
WHERE id = (SELECT p.id FROM campaign_pauses p WHERE p.campaign_id = @campaign_id AND p.resumed_at IS NULL ORDER BY p.id DESC LIMIT 1);

-- name: ListCampaignPauses :many
SELECT sqlc.embed(p), coalesce(pu.name, '')::text AS paused_by_name, coalesce(ru.name, '')::text AS resumed_by_name
FROM campaign_pauses p LEFT JOIN users pu ON pu.id = p.paused_by LEFT JOIN users ru ON ru.id = p.resumed_by
WHERE p.campaign_id = @campaign_id ORDER BY p.id DESC LIMIT 100;

-- name: UpdateCampaignSettings :one
-- What may change while a campaign is in progress (and when resuming).
UPDATE campaigns SET
    name     = coalesce(sqlc.narg(name), name),
    priority = coalesce(sqlc.narg(priority), priority),
    max_mps  = CASE WHEN @clear_max_mps::boolean THEN NULL ELSE coalesce(sqlc.narg(max_mps), max_mps) END,
    updated_at = now()
WHERE id = @id AND (status IN ('draft', 'scheduled', 'preparing', 'running') OR status LIKE 'paused%')
RETURNING *;

-- name: ContendingCampaigns :many
-- Running campaigns on a number that still have recipients to send to: the
-- contenders for the number's campaign capacity.
SELECT c.id, c.priority, c.max_mps FROM campaigns c
WHERE c.phone_number_id = @phone_number_id AND c.status = 'running'
  AND (EXISTS (SELECT 1 FROM campaign_recipients r WHERE r.campaign_id = c.id AND r.state = 'pending')
       OR EXISTS (SELECT 1 FROM campaign_recipients r WHERE r.campaign_id = c.id AND r.state = 'retry' AND r.next_attempt_at <= now()
           AND (c.resend_at IS NULL OR c.resend_at <= now())))
ORDER BY c.id;

-- name: RecordDispatch :one
-- Counts messages a dispatcher tick queued and turns them into the measured
-- rate: every two seconds, or, while fewer than ten messages went out, once a
-- minute (a campaign held to three messages a minute has a rate of 0.05, not
-- 0 most of the time); rolled = true when a new rate was computed (live
-- progress is published then).
WITH cur AS (
    SELECT k.id, (k.rate_window_start IS NOT NULL AND now() - k.rate_window_start >=
               CASE WHEN k.rate_window_queued + @queued::bigint >= 10 THEN interval '2 seconds' ELSE interval '1 minute' END) AS roll,
           k.rate_window_start, k.rate_window_queued
    FROM campaigns k WHERE k.id = @id
)
UPDATE campaigns c SET
    send_rate = CASE WHEN cur.roll
                     THEN (cur.rate_window_queued + @queued::bigint)::double precision / extract(epoch FROM now() - cur.rate_window_start)::double precision
                     ELSE c.send_rate END,
    rate_window_queued = CASE WHEN cur.roll OR cur.rate_window_start IS NULL THEN 0 ELSE cur.rate_window_queued + @queued::bigint END,
    rate_window_start  = CASE WHEN cur.roll OR cur.rate_window_start IS NULL THEN now() ELSE cur.rate_window_start END,
    updated_at = now()
FROM cur WHERE c.id = cur.id
RETURNING c.send_rate, cur.roll AS rolled;

-- name: CampaignQueue :many
-- Campaigns that are sending or waiting for the portfolio limit, with what
-- is left (the queue view per number).
SELECT c.id, c.name, c.status, c.phone_number_id, c.priority, c.max_mps, c.send_rate, c.paused_reason, c.resume_at,
    c.total_recipients, c.started_at,
    (SELECT count(*) FROM campaign_recipients r WHERE r.campaign_id = c.id AND r.state IN ('pending', 'retry'))::bigint AS waiting,
    (SELECT count(*) FROM messages m WHERE m.campaign_id = c.id AND m.status IN ('pending', 'sending', 'held'))::bigint AS in_flight
FROM campaigns c
WHERE c.status IN ('preparing', 'running', 'paused_limit')
ORDER BY c.phone_number_id, c.id;

-- name: RemainingConsentGroups :many
-- The recipients a resume would still send to (pending, waiting for a
-- resend, and held messages) grouped by their contacts' consent, for the
-- pre-resume summary.
SELECT c.marketing_consent, c.service_consent, (c.opted_out_at IS NOT NULL)::boolean AS opted_out,
    (c.meta_marketing_stopped_at IS NOT NULL)::boolean AS stopped, (c.undeliverable_at IS NOT NULL)::boolean AS undeliverable,
    (c.phone_e164 IS NULL)::boolean AS no_phone,
    (c.phone_e164 IS NULL AND contact_send_user_id(c.id, a.business_portfolio_id) = '')::boolean AS no_address,
    count(*) AS n
FROM campaign_recipients r JOIN contacts c ON c.id = r.contact_id
JOIN campaigns cp ON cp.id = r.campaign_id
JOIN phone_numbers pn ON pn.id = cp.phone_number_id
JOIN whatsapp_accounts a ON a.id = pn.account_id
LEFT JOIN messages m ON m.id = r.message_id
WHERE r.campaign_id = @campaign_id
  AND (r.state IN ('pending', 'retry') OR (r.state = 'queued' AND m.status = 'held'))
GROUP BY 1, 2, 3, 4, 5, 6, 7;

-- name: CampaignClassCounts :many
-- Recipients of a campaign by why they were not reached (unique contacts;
-- class NULL = reached).
SELECT coalesce(campaign_recipient_class(r.state, r.skip_reason, m.status, m.failure_class), 'reached')::text AS class,
    count(DISTINCT r.contact_id) AS n
FROM campaign_recipients r LEFT JOIN messages m ON m.id = r.message_id
WHERE r.campaign_id = @campaign_id AND r.contact_id IS NOT NULL
GROUP BY 1;

-- name: RecordPortfolioReach :exec
-- A template reached a customer outside their service window: they count
-- against the portfolio's messaging limit for 24 hours.
INSERT INTO portfolio_reach (account_id, contact_id, last_at)
SELECT p.account_id, @contact_id, now() FROM phone_numbers p WHERE p.id = @phone_number_id
ON CONFLICT (account_id, contact_id) DO UPDATE SET last_at = greatest(portfolio_reach.last_at, excluded.last_at);

-- name: PortfolioUsage :one
-- Unique customers the account messaged outside their window in the last
-- 24 hours, and when the oldest of them stops counting.
SELECT count(*) AS used, coalesce(min(last_at) + interval '24 hours', now())::timestamptz AS frees_at
FROM portfolio_reach WHERE account_id = @account_id AND last_at > now() - interval '24 hours';

-- name: PortfolioInFlight :one
-- Campaign messages of the account that are queued or being sent: they
-- count once accepted.
SELECT count(*) FROM messages m JOIN phone_numbers p ON p.id = m.phone_number_id
WHERE p.account_id = @account_id AND m.campaign_id IS NOT NULL AND m.status IN ('pending', 'sending');

-- name: ReachedRecently :one
-- Whether a customer already counts against the limit (another template to
-- them within the day costs no extra capacity).
SELECT EXISTS (SELECT 1 FROM portfolio_reach WHERE account_id = @account_id AND contact_id = @contact_id
    AND last_at > now() - interval '24 hours');

-- name: LockPortfolio :exec
-- Serialises the limit checks of campaigns sharing an account. Advisory
-- locks are database-wide, so the key names the tenant too.
SELECT pg_advisory_xact_lock(hashtextextended(concat('messora.portfolio:', app_tenant_id(), ':', sqlc.arg(account_id)::uuid), 0));

-- name: SetCampaignSeenCategory :one
-- The category a campaign that has not started was made for.
UPDATE campaigns SET approved_category = sqlc.narg(category), approved_cost_micros = NULL, approved_currency = NULL, category_approved_at = NULL,
    billed_category = NULL
WHERE id = @id
RETURNING *;

-- name: KeepCampaignSeenCategory :exec
-- A start refused for another category: the next one is compared with what
-- the person saw, not with what Meta said meanwhile.
UPDATE campaigns SET approved_category = coalesce(approved_category, @category::text) WHERE id = @id;

-- name: ApproveCampaignCategory :one
-- Starting, scheduling or resuming a campaign for a category.
UPDATE campaigns SET approved_category = @category::text, approved_cost_micros = sqlc.narg(cost_micros), approved_currency = sqlc.narg(currency),
    category_approved_at = now(), category_unread_since = NULL
WHERE id = @id
RETURNING *;

-- name: AdoptCampaignCategory :exec
-- A campaign from before categories were approved.
UPDATE campaigns SET approved_category = @category::text WHERE id = @id AND approved_category IS NULL;

-- name: SetCampaignBilledCategory :exec
UPDATE campaigns SET billed_category = @category::text WHERE id = @id;

-- name: SetCampaignCategoryChange :one
UPDATE campaigns SET category_change = @change, updated_at = now() WHERE id = @id
RETURNING *;

-- name: SetCampaignCategoryRead :exec
-- Whether Meta could be asked for the template's category just now.
UPDATE campaigns SET category_checked_at = now(),
    category_unread_since = CASE WHEN @ok::boolean THEN NULL ELSE coalesce(category_unread_since, now()) END
WHERE id = @id;

-- name: CampaignApproval :one
-- What a status webhook compares Meta's pricing with; takes no lock.
SELECT status, approved_category, category_approved_at FROM campaigns WHERE id = @id;

-- name: CampaignsSendingTemplate :many
SELECT c.id FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id
WHERE p.account_id = @account_id AND c.template_name = @name AND c.template_language = @language
  AND c.status IN ('preparing', 'running', 'paused_limit')
ORDER BY c.id;

-- name: SetUnsentConsentCategory :execrows
-- The messages of a campaign that have not left yet follow the rules of the
-- category it goes on for.
UPDATE messages SET consent_category = @category, updated_at = now()
WHERE campaign_id = @campaign_id AND status IN ('pending', 'held', 'deferred') AND consent_category IS DISTINCT FROM @category;

-- name: CampaignAudience :one
SELECT audience FROM campaigns WHERE id = @id;

-- name: RemainingCostGroups :many
-- The people a stopped campaign has not written to yet (CountUnsentRecipients)
-- by consent, country prefix and open service window, for the estimate of
-- what going on costs (as contacts.ForecastGroups).
SELECT c.marketing_consent, c.service_consent, (c.opted_out_at IS NOT NULL)::boolean AS opted_out,
    (c.meta_marketing_stopped_at IS NOT NULL)::boolean AS stopped, (c.undeliverable_at IS NOT NULL)::boolean AS undeliverable,
    left(coalesce(c.phone_e164, contact_wa_user_id(c.id), ''), 5)::text AS prefix,
    (c.phone_e164 IS NULL)::boolean AS no_phone,
    (c.phone_e164 IS NULL AND contact_send_user_id(c.id, a.business_portfolio_id) = '')::boolean AS no_address,
    (EXISTS (SELECT 1 FROM conversations v WHERE v.contact_id = c.id AND v.phone_number_id = cp.phone_number_id
        AND v.last_inbound_at > now() - interval '24 hours'))::boolean AS window_open,
    count(*) AS n
FROM campaign_recipients r JOIN contacts c ON c.id = r.contact_id
JOIN campaigns cp ON cp.id = r.campaign_id
JOIN phone_numbers pn ON pn.id = cp.phone_number_id
JOIN whatsapp_accounts a ON a.id = pn.account_id
LEFT JOIN messages m ON m.id = r.message_id
WHERE r.campaign_id = @campaign_id
  AND (r.state IN ('pending', 'retry') OR (r.state = 'queued' AND m.status IN ('pending', 'held', 'deferred')))
GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9;
