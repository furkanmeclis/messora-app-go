-- Campaign analytics (docs/CAMPAIGN_ANALYTICS.md).

-- name: GetCampaignCounters :one
SELECT campaign_id, recipients, r_pending, r_queued, r_skipped, r_cancelled, r_retry,
    o_pending, o_sent, o_delivered, o_read, o_failed, o_unknown, o_blocked, o_cancelled,
    sent, delivered, read, rejected, replied, positive, negative, neutral, opted_out,
    m_pending, m_sending, m_unknown, m_sent, m_delivered, m_read, m_failed, m_held, m_cancelled, m_deferred, m_skipped,
    err_131048, err_131049, err_131050, priced, unpriced, cost::text AS cost, reconciled_at, updated_at
FROM campaign_counter_totals WHERE campaign_id = @campaign_id;

-- name: ListCampaignCounters :many
-- The counters of a page of campaigns in one read.
SELECT campaign_id, recipients, r_pending, r_queued, r_skipped, r_cancelled, r_retry,
    o_pending, o_sent, o_delivered, o_read, o_failed, o_unknown, o_blocked, o_cancelled,
    sent, delivered, read, rejected, replied, positive, negative, neutral, opted_out,
    m_pending, m_sending, m_unknown, m_sent, m_delivered, m_read, m_failed, m_held, m_cancelled, m_deferred, m_skipped,
    err_131048, err_131049, err_131050, priced, unpriced, cost::text AS cost, reconciled_at, updated_at
FROM campaign_counter_totals WHERE campaign_id = ANY(@campaign_ids::uuid[]);

-- name: RecomputeCampaignCounters :one
SELECT campaign_counters_recompute(@campaign_id::uuid)::boolean AS drifted;

-- name: UnfoldedCampaigns :many
-- Campaigns whose counters have changes that are not in their row yet.
SELECT DISTINCT campaign_id FROM campaign_counter_deltas;

-- name: FoldCampaignCounters :exec
SELECT campaign_counters_fold(@campaign_id::uuid);

-- name: CampaignsToReconcile :many
-- Active campaigns and those finished within the attribution horizon
-- (replies and opt-outs still arrive).
SELECT id FROM campaigns
WHERE status IN ('preparing', 'running') OR status LIKE 'paused%'
   OR (finished_at IS NOT NULL AND finished_at > now() - make_interval(days => @horizon_days::integer))
ORDER BY id LIMIT 500;

-- name: LatestReachedRecipient :one
-- The contact's most recent campaign recipient reached (sent) at or before
-- at, with its campaign's number and reaction map: the only campaign an
-- inbound message or opt-out at that moment may be attributed to.
SELECT r.id, r.campaign_id, r.sent_at, r.replied_at, r.reaction_source, r.opted_out_at,
    c.phone_number_id, c.reaction_map
FROM campaign_recipients r JOIN campaigns c ON c.id = r.campaign_id
WHERE r.contact_id = @contact_id AND r.sent_at IS NOT NULL AND r.sent_at <= @at
ORDER BY r.sent_at DESC, r.id DESC LIMIT 1;

-- name: CampaignMessageOf :one
-- The message a campaign recipient got, with the campaign's name.
SELECT c.name, m.id AS message_id, m.body FROM campaign_recipients r
JOIN campaigns c ON c.id = r.campaign_id JOIN messages m ON m.id = r.message_id
WHERE r.id = @id;

-- name: SetRecipientReplied :execrows
UPDATE campaign_recipients SET replied_at = @at, reply_message_id = @message_id, updated_at = now()
WHERE id = @id AND replied_at IS NULL;

-- name: SetRecipientReplyPayload :exec
UPDATE campaign_recipients SET reply_payload = @payload, updated_at = now() WHERE id = @id;

-- name: SetRecipientReaction :execrows
-- A manual label is never overwritten by the system (quick reply mapping
-- or AI); a manual label replaces anything. An AI label never replaces a
-- tapped quick reply (the customer's own choice; an AI result may finish
-- after a later tap). reaction NULL clears.
UPDATE campaign_recipients SET reaction = sqlc.narg(reaction),
    reaction_source = CASE WHEN sqlc.narg(reaction)::text IS NULL THEN NULL ELSE @source::text END,
    reaction_at = CASE WHEN sqlc.narg(reaction)::text IS NULL THEN NULL ELSE now() END, updated_at = now()
WHERE id = @id AND campaign_id = @campaign_id AND (@source::text = 'manual' OR reaction_source IS DISTINCT FROM 'manual')
    AND (@source::text <> 'ai' OR reaction_source IS DISTINCT FROM 'quick_reply');

-- name: SetRecipientOptedOut :execrows
UPDATE campaign_recipients SET opted_out_at = @at, updated_at = now() WHERE id = @id AND opted_out_at IS NULL;

-- name: SetCampaignReactionMap :one
UPDATE campaigns SET reaction_map = @reaction_map, updated_at = now() WHERE id = @id RETURNING *;

-- name: RemapQuickReplyReactions :execrows
-- After the mapping changed: recipients who tapped a quick reply take its
-- label (none when unmapped); AI labels give way, manual ones stay.
UPDATE campaign_recipients SET
    reaction = CASE WHEN (@reaction_map::jsonb ->> reply_payload) IN ('positive', 'negative', 'neutral') THEN @reaction_map::jsonb ->> reply_payload END,
    reaction_source = CASE WHEN (@reaction_map::jsonb ->> reply_payload) IN ('positive', 'negative', 'neutral') THEN 'quick_reply' END,
    reaction_at = CASE WHEN (@reaction_map::jsonb ->> reply_payload) IN ('positive', 'negative', 'neutral') THEN coalesce(reaction_at, replied_at, now()) END,
    updated_at = now()
WHERE campaign_id = @campaign_id AND reply_payload IS NOT NULL AND reaction_source IS DISTINCT FROM 'manual'
  AND reaction IS DISTINCT FROM CASE WHEN (@reaction_map::jsonb ->> reply_payload) IN ('positive', 'negative', 'neutral') THEN @reaction_map::jsonb ->> reply_payload END;

-- name: SpamWindow :one
-- The campaign's last n attempts (people whose message reached Meta) since
-- it last restarted, and each signal among them: put off by Meta (131049),
-- marketing turned off before (131050), the number limited (131048), and who
-- opted out after the campaign.
SELECT count(*)::bigint AS attempts, count(w.deferred_at)::bigint AS deferred, count(w.marketing_off_at)::bigint AS marketing_off,
    count(w.spam_limited_at)::bigint AS spam_limited, count(w.opted_out_at)::bigint AS opted_out
FROM (SELECT r.deferred_at, r.marketing_off_at, r.spam_limited_at, r.opted_out_at FROM campaign_recipients r
      WHERE r.campaign_id = @campaign_id AND r.attempted_at IS NOT NULL
        AND (sqlc.narg(since)::timestamptz IS NULL OR r.attempted_at > sqlc.narg(since)::timestamptz)
      ORDER BY r.attempted_at DESC LIMIT @n) w;

-- name: SpamTotals :one
-- SpamWindow over every attempt since the campaign last restarted.
SELECT count(*)::bigint AS attempts, count(r.deferred_at)::bigint AS deferred, count(r.marketing_off_at)::bigint AS marketing_off,
    count(r.spam_limited_at)::bigint AS spam_limited, count(r.opted_out_at)::bigint AS opted_out
FROM campaign_recipients r
WHERE r.campaign_id = @campaign_id AND r.attempted_at IS NOT NULL
  AND (sqlc.narg(since)::timestamptz IS NULL OR r.attempted_at > sqlc.narg(since)::timestamptz);

-- name: CampaignSignalTotals :many
-- The signals of several campaigns, for comparisons.
SELECT r.campaign_id, count(*)::bigint AS attempts, count(r.deferred_at)::bigint AS deferred, count(r.marketing_off_at)::bigint AS marketing_off,
    count(r.spam_limited_at)::bigint AS spam_limited, count(r.opted_out_at)::bigint AS opted_out
FROM campaign_recipients r
WHERE r.campaign_id = ANY(@campaign_ids::uuid[]) AND r.attempted_at IS NOT NULL
GROUP BY r.campaign_id;

-- name: CampaignsWithSignals :many
-- The newest started campaigns of a template category with their signals. A
-- campaign whose template is gone counts for every category.
SELECT c.id, c.name, c.status, c.started_at, c.finished_at, c.phone_number_id, c.template_name, c.template_language, p.account_id,
    w.attempts, w.deferred, w.marketing_off, w.spam_limited, w.opted_out
FROM (SELECT k.* FROM campaigns k
      JOIN phone_numbers kp ON kp.id = k.phone_number_id
      LEFT JOIN message_templates t ON t.account_id = kp.account_id AND t.name = k.template_name AND t.language = k.template_language
      WHERE k.started_at IS NOT NULL AND k.status = ANY(@statuses::text[])
        AND (sqlc.narg(before)::timestamptz IS NULL OR k.started_at < sqlc.narg(before)::timestamptz)
        AND (t.category IS NULL OR @category::text = '' OR upper(t.category) = upper(@category::text))
      ORDER BY k.started_at DESC, k.id DESC LIMIT @n) c
JOIN phone_numbers p ON p.id = c.phone_number_id
CROSS JOIN LATERAL (
    SELECT count(*)::bigint AS attempts, count(r.deferred_at)::bigint AS deferred, count(r.marketing_off_at)::bigint AS marketing_off,
        count(r.spam_limited_at)::bigint AS spam_limited, count(r.opted_out_at)::bigint AS opted_out
    FROM campaign_recipients r WHERE r.campaign_id = c.id AND r.attempted_at IS NOT NULL) w
ORDER BY c.started_at DESC, c.id DESC;

-- name: CampaignAttempts :many
-- Every attempt with the time of its signals (milliseconds, 0 = none), in
-- order: the protection preview replays them.
SELECT (extract(epoch FROM r.attempted_at) * 1000)::bigint AS attempted,
    coalesce(extract(epoch FROM r.deferred_at) * 1000, 0)::bigint AS deferred,
    coalesce(extract(epoch FROM r.spam_limited_at) * 1000, 0)::bigint AS spam_limited,
    coalesce(extract(epoch FROM r.opted_out_at) * 1000, 0)::bigint AS opted_out
FROM campaign_recipients r WHERE r.campaign_id = @campaign_id AND r.attempted_at IS NOT NULL
ORDER BY r.attempted_at LIMIT @n;

-- name: CampaignSignalTimeline :many
-- Attempts and signals per hour or day, each at the time it happened.
SELECT date_trunc(@unit::text, e.at)::timestamptz AS at,
    count(*) FILTER (WHERE e.kind = 'attempt')::bigint AS attempts,
    count(*) FILTER (WHERE e.kind = 'deferred')::bigint AS deferred,
    count(*) FILTER (WHERE e.kind = 'marketing_off')::bigint AS marketing_off,
    count(*) FILTER (WHERE e.kind = 'spam_limited')::bigint AS spam_limited,
    count(*) FILTER (WHERE e.kind = 'opted_out')::bigint AS opted_out
FROM campaign_recipients r CROSS JOIN LATERAL (VALUES ('attempt', r.attempted_at), ('deferred', r.deferred_at),
    ('marketing_off', r.marketing_off_at), ('spam_limited', r.spam_limited_at), ('opted_out', r.opted_out_at)) e (kind, at)
WHERE r.campaign_id = @campaign_id AND r.attempted_at IS NOT NULL AND e.at IS NOT NULL
GROUP BY 1 ORDER BY 1 LIMIT 1000;

-- name: QualityChanges :many
-- How the quality of a number and the status and quality of a template
-- changed since a moment, oldest first.
SELECT e.kind, e.payload, e.occurred_at FROM whatsapp_account_events e
WHERE e.account_id = @account_id AND e.occurred_at > @since
  AND ((e.kind = 'quality_rating_change' AND e.phone_number_id = @phone_number_id::uuid)
    OR (e.kind = 'template_change' AND e.payload ->> 'template' = @template_name::text AND e.payload ->> 'language' = @template_language::text))
ORDER BY e.occurred_at, e.id LIMIT 500;

-- name: ProtectionStops :many
-- How often campaign protection really stopped these campaigns.
SELECT campaign_id, count(*)::bigint AS n FROM campaign_pauses
WHERE campaign_id = ANY(@campaign_ids::uuid[]) AND reason = 'spam_protection' GROUP BY campaign_id;

-- name: ActiveCampaignsOfAccount :many
-- Campaigns that are sending (or about to) through the account's numbers, in
-- the order their rows are locked.
SELECT c.id, c.phone_number_id, c.template_name, c.template_language, c.status FROM campaigns c
JOIN phone_numbers p ON p.id = c.phone_number_id
WHERE p.account_id = @account_id AND c.status IN ('preparing', 'running', 'paused_limit') ORDER BY c.id;

-- name: ActiveCampaignIDs :many
SELECT id FROM campaigns WHERE status IN ('preparing', 'running', 'paused_limit') ORDER BY id;

-- name: CampaignTemplate :one
-- The campaign's template on its sender's account (category, status,
-- quality, buttons).
SELECT t.* FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id
JOIN message_templates t ON t.account_id = p.account_id AND t.name = c.template_name AND t.language = c.template_language
WHERE c.id = @campaign_id;

-- name: CampaignAccountEvents :many
-- Account events of the campaign's account in a period: quality and
-- template changes, restrictions (the spam and quality section).
SELECT e.* FROM whatsapp_account_events e
WHERE e.account_id = @account_id AND e.occurred_at >= @from_at AND e.occurred_at <= @to_at
  AND (e.phone_number_id IS NULL OR e.phone_number_id = @phone_number_id)
  AND e.kind <> 'template_category' -- on the template's own timeline
ORDER BY e.occurred_at, e.id LIMIT 500;

-- name: CampaignHourly :many
-- Sends, deliveries, reads and replies per hour, from the recipient rows.
SELECT date_trunc('hour', t.at)::timestamptz AS hour, t.kind::text AS kind, count(*)::bigint AS n
FROM (
    SELECT r.sent_at AS at, 'sent' AS kind FROM campaign_recipients r WHERE r.campaign_id = @campaign_id AND r.sent_at IS NOT NULL
    UNION ALL SELECT r.delivered_at, 'delivered' FROM campaign_recipients r WHERE r.campaign_id = @campaign_id AND r.delivered_at IS NOT NULL
    UNION ALL SELECT r.read_at, 'read' FROM campaign_recipients r WHERE r.campaign_id = @campaign_id AND r.read_at IS NOT NULL
    UNION ALL SELECT r.replied_at, 'replied' FROM campaign_recipients r WHERE r.campaign_id = @campaign_id AND r.replied_at IS NOT NULL
    UNION ALL SELECT r.failed_at, 'failed' FROM campaign_recipients r WHERE r.campaign_id = @campaign_id AND r.failed_at IS NOT NULL
) t
GROUP BY 1, 2 ORDER BY 1, 2;

-- name: CampaignActivity :one
-- The first and the last event of the campaign's recipients (events 0: none).
SELECT count(least(r.sent_at, r.delivered_at, r.read_at, r.replied_at, r.failed_at))::bigint AS events,
    coalesce(min(least(r.sent_at, r.delivered_at, r.read_at, r.replied_at, r.failed_at)), 'epoch')::timestamptz AS first_at,
    coalesce(max(greatest(r.sent_at, r.delivered_at, r.read_at, r.replied_at, r.failed_at)), 'epoch')::timestamptz AS last_at
FROM campaign_recipients r WHERE r.campaign_id = @campaign_id;

-- name: CampaignSeries :many
-- The recipients' events sorted into the buckets between the ascending
-- bounds, in one pass over the rows: bucket 0 is before the first bound,
-- bucket cardinality(bounds) from the last one on. As the a_* counters:
-- failed are the people whose message failed for good.
SELECT width_bucket(v.at, @bounds::timestamptz[])::int AS bucket,
    count(*) FILTER (WHERE v.kind = 1)::bigint AS sent,
    count(*) FILTER (WHERE v.kind = 2)::bigint AS delivered,
    count(*) FILTER (WHERE v.kind = 3)::bigint AS read,
    count(*) FILTER (WHERE v.kind = 4)::bigint AS replied,
    count(*) FILTER (WHERE v.kind = 5)::bigint AS failed
FROM campaign_recipients r CROSS JOIN LATERAL (VALUES
    (1, r.sent_at), (2, r.delivered_at), (3, r.read_at), (4, r.replied_at),
    (5, CASE WHEN campaign_recipient_outcome(r.state, r.msg_status) = 'failed' THEN r.failed_at END)) v (kind, at)
WHERE r.campaign_id = @campaign_id AND v.at IS NOT NULL
GROUP BY 1 ORDER BY 1;

-- name: CampaignFailures :many
-- Why recipients were not reached for good: the failed ones (the a_failed
-- counter) by Meta's error code, most frequent first.
SELECT coalesce(r.error_code, '')::text AS code, coalesce(r.failure_class, '')::text AS class,
    coalesce(max(m.error_title), '')::text AS title, count(*)::bigint AS n
FROM campaign_recipients r LEFT JOIN messages m ON m.id = r.message_id
WHERE r.campaign_id = @campaign_id AND campaign_recipient_outcome(r.state, r.msg_status) = 'failed'
GROUP BY 1, 2 ORDER BY n DESC, 1, 2 LIMIT 20;

-- name: InsertCampaignForecast :execrows
INSERT INTO campaign_forecasts (campaign_id, forecast) VALUES (@campaign_id, @forecast) ON CONFLICT (campaign_id) DO NOTHING;

-- name: GetCampaignForecast :one
SELECT * FROM campaign_forecasts WHERE campaign_id = @campaign_id;

-- name: ForecastHistory :many
-- Completed campaigns whose template has the given category, newest first,
-- with their counters: the basis of forecast rates.
SELECT c.id, c.finished_at, k.recipients, k.o_blocked, k.sent, k.delivered, k.read, k.replied, k.positive, k.negative, k.opted_out
FROM campaigns c
JOIN campaign_counter_totals k ON k.campaign_id = c.id
JOIN phone_numbers p ON p.id = c.phone_number_id
JOIN message_templates t ON t.account_id = p.account_id AND t.name = c.template_name AND t.language = c.template_language
WHERE c.status = 'completed' AND upper(t.category) = upper(@category::text)
  AND (sqlc.narg(exclude_id)::uuid IS NULL OR c.id <> sqlc.narg(exclude_id)::uuid)
ORDER BY c.finished_at DESC NULLS LAST LIMIT 20;

-- name: CampaignCostDaily :many
-- Meta's own (approximate) cost for the campaign's number and days: the
-- reconciled total, which covers every message of the number on those
-- days, not only the campaign's.
SELECT d.day, d.pricing_category, sum(d.volume)::bigint AS volume, coalesce(sum(d.cost), 0)::text AS cost, coalesce(max(d.currency), '')::text AS currency
FROM meta_cost_daily d JOIN phone_numbers p ON p.account_id = d.account_id
WHERE p.id = @phone_number_id AND d.day BETWEEN @from_day AND @to_day
  AND (d.phone_number = '' OR regexp_replace(d.phone_number, '[^0-9]', '', 'g') = regexp_replace(p.display_phone_number, '[^0-9]', '', 'g'))
GROUP BY d.day, d.pricing_category ORDER BY d.day, d.pricing_category;

-- name: CampaignCostByCategory :many
-- The campaign's per-message cost by pricing category and type.
SELECT coalesce(pricing_category, '')::text AS category, coalesce(pricing_type, '')::text AS type,
    count(*)::bigint AS messages, coalesce(sum(cost_amount), 0)::text AS cost,
    count(*) FILTER (WHERE pricing_type = 'regular' AND cost_amount IS NULL)::bigint AS unpriced,
    -- Unpriced messages have no currency yet: empty, not NULL.
    coalesce(max(cost_currency), '')::text AS currency
FROM messages WHERE campaign_id = @campaign_id AND (pricing_type IS NOT NULL OR pricing_category IS NOT NULL)
GROUP BY 1, 2 ORDER BY 1, 2;

-- name: InsertCampaignExport :one
INSERT INTO campaign_exports (campaign_id, kind, format, filters, requested_by)
VALUES (@campaign_id, @kind, @format, @filters, sqlc.narg(requested_by)) RETURNING *;

-- name: GetCampaignExport :one
SELECT * FROM campaign_exports WHERE id = @id;

-- name: ListCampaignExports :many
SELECT * FROM campaign_exports WHERE campaign_id = @campaign_id ORDER BY id DESC LIMIT 20;

-- name: ClaimCampaignExport :one
UPDATE campaign_exports SET status = 'running' WHERE id = @id AND status = 'queued' RETURNING *;

-- name: FinishCampaignExport :exec
UPDATE campaign_exports SET status = 'done', file_key = @file_key, filename = @filename, size_bytes = @size_bytes,
    rows_written = @rows_written, finished_at = now(), expires_at = @expires_at
WHERE id = @id;

-- name: FailCampaignExport :exec
UPDATE campaign_exports SET status = 'failed', error = @error, finished_at = now() WHERE id = @id;

-- name: ExpiredCampaignExports :many
UPDATE campaign_exports SET status = 'expired' WHERE status = 'done' AND expires_at < now() RETURNING id, file_key;

-- name: StaleCampaignExports :many
-- Exports whose job was lost (queued or running for long).
SELECT id FROM campaign_exports WHERE status IN ('queued', 'running') AND created_at < now() - interval '30 minutes';

-- name: SetContactType :exec
UPDATE contacts SET contact_type = sqlc.narg(contact_type), updated_at = now() WHERE id = @id;

-- name: ListContactTypes :many
SELECT contact_type::text AS contact_type, count(*)::bigint AS n FROM contacts WHERE contact_type IS NOT NULL
GROUP BY contact_type ORDER BY n DESC, contact_type LIMIT 100;

-- name: LastSpamResume :one
-- When an operator last resumed the campaign from a spam protection pause.
SELECT coalesce(max(resumed_at), 'epoch')::timestamptz AS resumed_at FROM campaign_pauses WHERE campaign_id = @campaign_id AND reason = 'spam_protection' AND resumed_at IS NOT NULL;

-- name: CampaignAICost :one
-- AI usage attributed to the campaign (ai_usage.campaign_id: each request
-- belongs to one campaign or none, docs/AI.md "Campaign attribution"):
-- requests and AI credits (millicredits), never the model, tokens or cost.
SELECT coalesce(sum(credits), 0)::bigint AS credits,
       count(*)::bigint AS requests,
       count(*) FILTER (WHERE status = 'error')::bigint AS failed,
       count(DISTINCT conversation_id)::bigint AS conversations
FROM ai_usage WHERE campaign_id = @campaign_id;

-- name: RecipientAutomationTarget :one
-- Who a recipient is, for the automation triggers about their response
-- (reaction, campaign_reply): contact, the campaign's number and the
-- conversation of that thread.
SELECT r.contact_id, c.phone_number_id, cv.id AS conversation_id, r.reply_message_id
FROM campaign_recipients r JOIN campaigns c ON c.id = r.campaign_id
LEFT JOIN conversations cv ON cv.contact_id = r.contact_id AND cv.phone_number_id = c.phone_number_id
WHERE r.id = @id;
