-- Lead capture, field provenance, campaign attribution of AI
-- usage, usage metrics, the AI budget and campaign reply classification.

-- ── Lead capture ────────────────────────────────────────────────────────────

-- name: UpsertInboundContact :one
-- Like UpsertContactByPhone, for the sender of an inbound message: a
-- contact created here is an unknown number (created_by_inbound_at, profile
-- status new). An existing contact keeps its marks.
INSERT INTO contacts (phone_e164, wa_id, profile_name, created_by_inbound_at, profile_status)
VALUES (@phone_e164::text, sqlc.narg(wa_id), @profile_name, now(), 'new')
ON CONFLICT (tenant_id, phone_e164) WHERE phone_e164 IS NOT NULL DO UPDATE SET
    wa_id        = coalesce(excluded.wa_id, contacts.wa_id),
    profile_name = CASE WHEN excluded.profile_name <> '' THEN excluded.profile_name ELSE contacts.profile_name END,
    updated_at   = now()
RETURNING *;

-- name: SetContactProfile :exec
UPDATE contacts SET profile_status = @profile_status, profile_progress = @profile_progress, updated_at = now()
WHERE id = @id;

-- name: ListContactFieldSources :many
SELECT * FROM contact_field_sources WHERE contact_id = @contact_id ORDER BY field;

-- name: UpsertContactFieldSource :exec
INSERT INTO contact_field_sources (contact_id, field, source, verified, collected_at, ai_usage_id, conversation_id, verified_by, verified_at)
VALUES (@contact_id, @field, @source, @verified, now(), sqlc.narg(ai_usage_id), sqlc.narg(conversation_id), sqlc.narg(verified_by),
        CASE WHEN @verified::boolean THEN now() END)
ON CONFLICT (contact_id, field) DO UPDATE SET
    source = excluded.source, verified = excluded.verified, collected_at = excluded.collected_at,
    ai_usage_id = excluded.ai_usage_id, conversation_id = excluded.conversation_id,
    verified_by = excluded.verified_by, verified_at = excluded.verified_at;

-- name: DeleteContactFieldSource :exec
DELETE FROM contact_field_sources WHERE contact_id = @contact_id AND field = @field;

-- name: VerifyContactFieldSources :many
UPDATE contact_field_sources SET verified = true, verified_by = sqlc.narg(verified_by), verified_at = now()
WHERE contact_id = @contact_id AND field = ANY(@fields::text[]) AND NOT verified
RETURNING field;

-- ── Campaign attribution ────────────────────────────────────────────────────

-- name: LatestCampaignSend :one
-- The latest campaign message that reached the contact on the number at or
-- before @at (accepted by Meta, not failed). Attribution then applies the
-- window (internal/modules/ai/attribution.go).
SELECT m.campaign_id::uuid AS campaign_id, m.sent_at::timestamptz AS sent_at FROM messages m
WHERE m.contact_id = @contact_id AND m.phone_number_id = @phone_number_id AND m.direction = 'outbound'
  AND m.campaign_id IS NOT NULL AND m.sent_at IS NOT NULL AND m.sent_at <= @at
  AND m.status IN ('sent', 'delivered', 'read')
ORDER BY m.sent_at DESC, m.id DESC
LIMIT 1;

-- name: ConversationThreadOf :one
SELECT contact_id, phone_number_id FROM conversations WHERE id = @id;

-- name: SetAIUsageCampaign :execrows
-- Fills the campaign of a usage row once; a row already attributed keeps
-- its campaign (a request is never counted for two campaigns).
UPDATE ai_usage SET campaign_id = @campaign_id WHERE id = @id AND campaign_id IS NULL;

-- name: ListUnattributedAIUsage :many
-- Usage rows of conversations without a campaign since @since (the
-- reconcile job retries them for late-arriving campaign data).
SELECT id, conversation_id::uuid AS conversation_id, created_at FROM ai_usage
WHERE campaign_id IS NULL AND conversation_id IS NOT NULL AND created_at >= @since AND id > @after
ORDER BY id
LIMIT @lim;

-- ── Usage metrics ───────────────────────────────────────────────────────────

-- name: AIUsageSummary :many
-- Usage between @from (inclusive) and @to (exclusive) grouped by @group_by
-- (model | provider | purpose | campaign | department | day | total),
-- of one purpose when @purpose is set. Costs are summed
-- per currency. Calls with Messora's keys are one group, 'messora_ai'
-- (ai.SystemKey): companies never see their provider or model. Calls
-- refused before a key was chosen (no provider kind) count there too. For
-- the same reason tokens and cost are those of the calls with the company's
-- own keys (own_requests) only; the others are paid with credits
-- (millicredits).
SELECT (CASE @group_by::text
            WHEN 'model' THEN CASE WHEN u.key_source = 'platform' OR u.provider_kind = '' THEN 'messora_ai'
                                   ELSE u.provider_kind || '/' || u.model END
            WHEN 'provider' THEN CASE WHEN u.key_source = 'platform' OR u.provider_kind = '' THEN 'messora_ai'
                                      ELSE coalesce(u.provider_id::text, u.provider_kind) END
            WHEN 'purpose' THEN u.purpose
            WHEN 'campaign' THEN coalesce(u.campaign_id::text, '')
            WHEN 'department' THEN coalesce(u.department_id::text, '')
            WHEN 'day' THEN to_char(u.created_at AT TIME ZONE @time_zone::text, 'YYYY-MM-DD')
            ELSE '' END)::text AS key,
       count(*)::bigint AS requests,
       count(*) FILTER (WHERE u.purpose IN ('reply', 'suggest') AND u.status = 'ok')::bigint AS replies,
       count(*) FILTER (WHERE u.status = 'error')::bigint AS failed,
       count(*) FILTER (WHERE u.provider_kind <> '' AND u.key_source IS DISTINCT FROM 'platform')::bigint AS own_requests,
       coalesce(sum(u.input_tokens) FILTER (WHERE u.provider_kind <> '' AND u.key_source IS DISTINCT FROM 'platform'), 0)::bigint AS input_tokens,
       coalesce(sum(u.output_tokens) FILTER (WHERE u.provider_kind <> '' AND u.key_source IS DISTINCT FROM 'platform'), 0)::bigint AS output_tokens,
       coalesce(sum(u.cached_tokens) FILTER (WHERE u.provider_kind <> '' AND u.key_source IS DISTINCT FROM 'platform'), 0)::bigint AS cached_tokens,
       coalesce(sum(u.cache_write_tokens + u.cache_write_1h_tokens)
                FILTER (WHERE u.provider_kind <> '' AND u.key_source IS DISTINCT FROM 'platform'), 0)::bigint AS cache_write_tokens,
       coalesce(sum(u.cost) FILTER (WHERE coalesce(u.currency, 'USD') = 'USD'
                                      AND u.provider_kind <> '' AND u.key_source IS DISTINCT FROM 'platform'), 0)::text AS cost,
       coalesce(sum(u.credits) FILTER (WHERE u.key_source = 'platform'), 0)::bigint AS credits,
       count(*) FILTER (WHERE u.cost IS NOT NULL AND u.currency <> 'USD'
                          AND u.provider_kind <> '' AND u.key_source IS DISTINCT FROM 'platform')::bigint AS other_currency,
       coalesce(avg(u.latency_ms) FILTER (WHERE u.status = 'ok'), 0)::float8 AS avg_latency_ms,
       count(DISTINCT u.conversation_id) FILTER (WHERE u.purpose = 'reply')::bigint AS ai_conversations,
       count(*) FILTER (WHERE u.route_outcome = 'unsure')::bigint AS unsure_count
FROM ai_usage u
WHERE u.created_at >= @from_at AND u.created_at < @to_at
  AND (sqlc.narg(purpose)::text IS NULL OR u.purpose = sqlc.narg(purpose)::text)
GROUP BY 1
ORDER BY 1;

-- name: OwnKeyAIUsage :many
-- Which of the usage rows were calls with the company's own keys.
SELECT id FROM ai_usage WHERE id = ANY(@ids::uuid[]) AND provider_kind <> '' AND key_source IS DISTINCT FROM 'platform';

-- name: OwnKeyAIRuns :many
-- Which of the automation runs made AI calls with the company's own keys
-- only (@since: the start of the oldest run).
SELECT automation_run_id::uuid AS run_id FROM ai_usage
WHERE automation_run_id = ANY(@run_ids::uuid[]) AND created_at >= @since
GROUP BY automation_run_id
HAVING bool_and(provider_kind <> '' AND key_source IS DISTINCT FROM 'platform');

-- name: CountAIEscalations :one
-- Handoffs from the AI to people between @from_at and @to_at.
SELECT count(*)::bigint FROM conversation_handoffs WHERE from_type = 'ai' AND created_at >= @from_at AND created_at < @to_at;

-- name: CampaignNames :many
SELECT id, name FROM campaigns WHERE id = ANY(@ids::uuid[]);

-- ── Budget ──────────────────────────────────────────────────────────────────

-- name: AICostSince :one
-- USD cost of AI requests since @since (the month's budget). Calls with the
-- platform's keys are paid with AI credits and not counted.
SELECT coalesce(sum(cost), 0)::text FROM ai_usage
WHERE created_at >= @since AND coalesce(currency, 'USD') = 'USD' AND key_source IS DISTINCT FROM 'platform';

-- name: ListAIManagers :many
-- Active users who manage AI (budget notices).
SELECT DISTINCT u.id FROM users u
JOIN tenant_memberships m ON m.user_id = u.id AND m.status = 'active'
JOIN role_permissions rp ON rp.role_id = m.role_id
WHERE u.status = 'active' AND rp.permission_key = 'ai.manage';

-- ── Campaign reply classification ───────────────────────────────────────────

-- name: InsertReplyClassification :one
-- The first reply of a contact to a campaign; later replies insert nothing.
INSERT INTO campaign_reply_classifications (campaign_id, contact_id, recipient_id, conversation_id, message_id)
VALUES (@campaign_id, @contact_id, sqlc.narg(recipient_id), sqlc.narg(conversation_id), sqlc.narg(message_id))
ON CONFLICT (campaign_id, contact_id) DO NOTHING
RETURNING id;

-- name: GetReplyClassification :one
SELECT * FROM campaign_reply_classifications WHERE id = @id;

-- name: FinishReplyClassification :exec
UPDATE campaign_reply_classifications SET status = @status, sentiment = sqlc.narg(sentiment), confidence = sqlc.narg(confidence),
    reason = @reason, error = @error, ai_usage_id = sqlc.narg(ai_usage_id), classified_at = now()
WHERE id = @id AND status = 'pending';

-- name: CountConversationClassifications :one
-- Classification requests of a conversation in the last hour.
SELECT count(*) FROM ai_usage
WHERE conversation_id = @conversation_id AND purpose = 'classify' AND created_at > now() - interval '1 hour';
