-- name: OpsCampaignStatusCounts :one
-- Operations center (GET /ops/overview): campaigns by state; completed and
-- failed since day_start (the viewer's midnight). Every ops list is bounded;
-- the conversation queries apply the visibility rule of ListConversations.
SELECT
    count(*) FILTER (WHERE status = 'running')::bigint AS running,
    count(*) FILTER (WHERE status = 'preparing')::bigint AS preparing,
    count(*) FILTER (WHERE status = 'scheduled')::bigint AS scheduled,
    count(*) FILTER (WHERE status IN ('paused', 'paused_limit'))::bigint AS paused,
    count(*) FILTER (WHERE status = 'paused_limit')::bigint AS paused_limit,
    count(*) FILTER (WHERE status = 'paused' AND paused_reason = 'spam_protection')::bigint AS paused_spam,
    count(*) FILTER (WHERE status = 'paused' AND paused_reason = 'offer_expired')::bigint AS paused_offer,
    count(*) FILTER (WHERE status = 'completed' AND finished_at >= @day_start::timestamptz)::bigint AS completed_today,
    count(*) FILTER (WHERE status = 'failed' AND coalesce(finished_at, updated_at) >= @day_start::timestamptz)::bigint AS failed_today
FROM campaigns
WHERE status IN ('running', 'preparing', 'scheduled', 'paused', 'paused_limit')
   OR (status IN ('completed', 'failed') AND coalesce(finished_at, updated_at) >= @day_start::timestamptz);

-- name: OpsActiveCampaigns :many
-- Campaigns sending, waiting or scheduled: sending first, then paused,
-- then the next scheduled; with the sender's currency for the cost.
SELECT c.*, coalesce(wa.currency, '')::text AS currency, pn.display_phone_number
FROM campaigns c
JOIN phone_numbers pn ON pn.id = c.phone_number_id
JOIN whatsapp_accounts wa ON wa.id = pn.account_id
WHERE c.status IN ('running', 'preparing', 'paused', 'paused_limit', 'scheduled')
ORDER BY CASE c.status WHEN 'running' THEN 0 WHEN 'preparing' THEN 1 WHEN 'paused_limit' THEN 2 WHEN 'paused' THEN 3 ELSE 4 END,
    c.scheduled_at NULLS LAST, c.id
LIMIT @lim;

-- name: OpsAwaitingHuman :many
-- Open conversations whose escalation no person accepted yet and that need an
-- answer, oldest first: the inbox's filter ai=waiting_human.
SELECT c.id, c.contact_id, c.assignee_id, c.owner_type, c.ai_mode, c.last_message_at,
    h.id AS handoff_id, h.reason, h.reason_detail, h.created_at AS escalated_at, h.to_user_id,
    coalesce(ct.phone_e164, '')::text AS phone_e164, contact_wa_username(ct.id)::text AS wa_username, coalesce(nullif(ct.name, ''), ct.profile_name, '')::text AS contact_name,
    count(*) OVER ()::bigint AS total
FROM conversations c
JOIN conversation_handoffs h ON h.id = c.pending_handoff_id
JOIN contacts ct ON ct.id = c.contact_id
WHERE c.pending_handoff_id IS NOT NULL AND c.status = 'open' AND c.no_reply_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
  AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
           OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
ORDER BY h.created_at, c.id
LIMIT @lim;

-- name: OpsUnassignedWaiting :many
-- Open conversations nobody is assigned to, not answered by the AI, whose
-- last message is the customer's; longest waiting first.
SELECT c.id, c.contact_id, c.waiting_since::timestamptz AS waiting_since, c.unread_count, c.owner_type,
    coalesce(ct.phone_e164, '')::text AS phone_e164, contact_wa_username(ct.id)::text AS wa_username, coalesce(nullif(ct.name, ''), ct.profile_name, '')::text AS contact_name,
    count(*) OVER ()::bigint AS total
FROM conversations c
JOIN contacts ct ON ct.id = c.contact_id
WHERE c.status = 'open' AND c.assignee_id IS NULL AND c.owner_type <> 'ai' AND c.pending_handoff_id IS NULL
  AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
           OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
  AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
  AND c.waiting_since IS NOT NULL
ORDER BY c.waiting_since, c.id
LIMIT @lim;

-- name: OpsWaitingReply :many
-- Open conversations visible to the viewer whose last message is the
-- customer's (waiting for an answer), longest waiting first.
SELECT c.id, c.contact_id, c.assignee_id, c.waiting_since::timestamptz AS waiting_since, c.unread_count, c.owner_type,
    coalesce(ct.phone_e164, '')::text AS phone_e164, contact_wa_username(ct.id)::text AS wa_username, coalesce(nullif(ct.name, ''), ct.profile_name, '')::text AS contact_name,
    u.name AS assignee_name,
    count(*) OVER ()::bigint AS total
FROM conversations c
JOIN contacts ct ON ct.id = c.contact_id
LEFT JOIN users u ON u.id = c.assignee_id
WHERE c.status = 'open' AND c.waiting_since IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM phone_numbers pn WHERE pn.id = c.phone_number_id AND pn.notification_only)
  AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
           OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))
ORDER BY c.waiting_since, c.id
LIMIT @lim;

-- name: OpsAIActiveCount :one
-- Open conversations the AI answers, visible to the viewer.
SELECT count(*)::bigint FROM conversations c
WHERE c.owner_type = 'ai' AND c.status = 'open'
  AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
           OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))));

-- name: OpsRecentMessages :many
-- The newest messages of one direction since since_id (a UUIDv7 bound,
-- so the primary key limits the scan), visible to the viewer: messages
-- without a conversation only with see_all, as their realtime events.
SELECT m.id, m.contact_id, m.direction, m.type, m.status, m.source, m.created_at, m.error_code,
    left(m.body, 120)::text AS preview, c.id AS conversation_id,
    coalesce(ct.phone_e164, '')::text AS phone_e164, contact_wa_username(ct.id)::text AS wa_username, coalesce(nullif(ct.name, ''), ct.profile_name, '')::text AS contact_name
FROM messages m
JOIN contacts ct ON ct.id = m.contact_id
LEFT JOIN conversations c ON c.contact_id = m.contact_id AND c.phone_number_id = m.phone_number_id
WHERE m.direction = @direction AND m.id >= @since_id::uuid AND m.source NOT IN ('phone', 'history')
  AND (@see_all::bool OR (c.id IS NOT NULL AND (@see_all::bool OR c.assignee_id = @viewer_id::uuid
       OR (NOT @dept_mode::bool AND c.assignee_id IS NULL)
       OR (@dept_mode::bool AND c.routing_state <> 'pending' AND (c.department_id = ANY (@my_departments::uuid[])
           OR (cardinality(@my_departments::uuid[]) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL)
           OR conversation_granted(c.id, @viewer_id::uuid, @my_departments::uuid[]))))))
ORDER BY m.id DESC
LIMIT @lim;

-- name: OpsMessageHours :many
-- Messages per hour since since_id (sparkline of the last 24 hours).
-- Those written on a phone are counted apart, imported ones not at all.
SELECT date_trunc('hour', created_at)::timestamptz AS hour,
    count(*) FILTER (WHERE direction = 'outbound' AND source <> 'phone')::bigint AS outbound,
    count(*) FILTER (WHERE direction = 'inbound')::bigint AS inbound,
    count(*) FILTER (WHERE source = 'phone')::bigint AS from_phone
FROM messages
WHERE id >= @since_id::uuid AND source <> 'history'
GROUP BY 1
ORDER BY 1;

-- name: OpsActiveRuns :many
-- Automation runs in progress, newest first.
SELECT r.id, r.automation_id, a.name AS automation_name, r.status, r.started_by, r.steps_executed, r.created_at,
    r.conversation_id, c.assignee_id AS conversation_assignee_id, c.department_id AS conversation_department_id,
    c.routing_state AS conversation_routing_state,
    count(*) OVER ()::bigint AS total
FROM automation_runs r
JOIN automations a ON a.id = r.automation_id
LEFT JOIN conversations c ON c.id = r.conversation_id
WHERE r.status IN ('queued', 'running', 'waiting')
ORDER BY r.created_at DESC
LIMIT @lim;

-- name: OpsFailedRuns :many
-- Automation runs that failed since since, newest first.
SELECT r.id, r.automation_id, a.name AS automation_name, coalesce(r.error, '')::text AS error, r.error_code, r.attempt, r.finished_at, r.created_at,
    r.conversation_id, c.assignee_id AS conversation_assignee_id, c.department_id AS conversation_department_id,
    c.routing_state AS conversation_routing_state,
    count(*) OVER ()::bigint AS total
FROM automation_runs r
JOIN automations a ON a.id = r.automation_id
LEFT JOIN conversations c ON c.id = r.conversation_id
WHERE r.status = 'failed' AND r.finished_at >= @since::timestamptz
ORDER BY r.finished_at DESC
LIMIT @lim;

-- name: OpsAccountProblems :many
-- Connected accounts in error, disabled, or with a token warning.
SELECT id, name, status, last_error, token_warning, token_expires_at
FROM whatsapp_accounts
WHERE status <> 'active' OR token_warning IS NOT NULL
   OR (token_expires_at IS NOT NULL AND token_expires_at < now() + interval '14 days')
ORDER BY name, id
LIMIT 20;

-- name: OpsLowQualityNumbers :many
-- Numbers whose quality Meta rates medium (YELLOW) or low (RED).
SELECT id, account_id, display_phone_number, verified_name, quality_rating
FROM phone_numbers
WHERE quality_rating IN ('RED', 'YELLOW')
ORDER BY quality_rating, display_phone_number
LIMIT 20;

-- name: OpsAccountEvents :many
-- Meta's account alerts since since (restrictions, quality changes, …),
-- newest first.
SELECT e.id, e.account_id, wa.name AS account_name, e.phone_number_id, pn.display_phone_number, e.kind, e.occurred_at,
       COALESCE(e.payload->>'template', e.payload->>'message_template_name', '')::text AS template,
       COALESCE(CASE WHEN e.payload->>'status_to' IS DISTINCT FROM e.payload->>'status_from' THEN e.payload->>'status_to' END, '')::text AS status,
       COALESCE(e.payload->>'to', e.payload->>'quality_to', e.payload->>'new_quality_score', '')::text AS quality
FROM whatsapp_account_events e
JOIN whatsapp_accounts wa ON wa.id = e.account_id
LEFT JOIN phone_numbers pn ON pn.id = e.phone_number_id
WHERE e.occurred_at >= @since AND e.kind NOT IN ('template_category', 'template_category_update')
ORDER BY e.occurred_at DESC
LIMIT @lim;

-- name: OpsPulseInbound :one
-- Pulse (the overview's trend figures): every query counts the last 7 days
-- [mid_at, to_at) as value and the 7 before [from_at, mid_at) as previous.
-- since_id is the UUIDv7 bound of from_at; with tenant_id = app_tenant_id()
-- the index messages_tenant_id_id_key limits a message scan to the
-- tenant's window (as InsightFailures); imported history never counts. Here: messages from
-- customers, reactions and system notices left out.
SELECT count(*) FILTER (WHERE created_at >= @mid_at::timestamptz)::bigint AS value,
    count(*) FILTER (WHERE created_at < @mid_at::timestamptz)::bigint AS previous
FROM messages
WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND direction = 'inbound' AND source <> 'history'
  AND type NOT IN ('reaction', 'unsupported', 'system')
  AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz;

-- name: OpsPulseFirstResponse :one
-- Median seconds (rounded) from a customer's message that opens a wait (the
-- conversation's previous message is ours, or there is none in the window)
-- to the next reply; *_waits count the answered waits (0: no median). A
-- reply is any outbound message that is not a campaign's (one written on
-- the phone counts: a person answered); failed messages never reached the
-- customer. Waits over 7 days are ignored; a wait belongs to the period it
-- opened in.
WITH m AS (
    SELECT direction, created_at,
        lag(direction) OVER w AS prev_direction,
        min(CASE WHEN direction = 'outbound' AND source <> 'campaign' THEN created_at END)
            OVER (w ROWS BETWEEN 1 FOLLOWING AND UNBOUNDED FOLLOWING) AS answered_at
    FROM messages
    WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND source <> 'history'
      AND type NOT IN ('reaction', 'unsupported', 'system')
      AND NOT (direction = 'outbound' AND status = 'failed')
      AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz
    WINDOW w AS (PARTITION BY contact_id, phone_number_id ORDER BY created_at, id)
), waits AS (
    SELECT created_at AS opened_at, extract(epoch FROM answered_at - created_at)::float8 AS seconds
    FROM m
    WHERE direction = 'inbound' AND prev_direction IS DISTINCT FROM 'inbound'
      AND answered_at IS NOT NULL AND answered_at - created_at <= interval '7 days'
)
SELECT
    coalesce(round(percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds) FILTER (WHERE opened_at >= @mid_at::timestamptz)), 0)::bigint AS value,
    coalesce(round(percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds) FILTER (WHERE opened_at < @mid_at::timestamptz)), 0)::bigint AS previous,
    count(*) FILTER (WHERE opened_at >= @mid_at::timestamptz)::bigint AS value_waits,
    count(*) FILTER (WHERE opened_at < @mid_at::timestamptz)::bigint AS previous_waits
FROM waits;

-- name: OpsPulseCampaignRead :one
-- Campaign messages sent (accepted by Meta) per period, how many of them
-- arrived and how many were read. The read rate is read of delivered, as on
-- the campaign's own page.
SELECT count(*) FILTER (WHERE created_at >= @mid_at::timestamptz)::bigint AS sent,
    count(*) FILTER (WHERE created_at >= @mid_at::timestamptz AND (status IN ('delivered', 'read') OR delivered_at IS NOT NULL OR read_at IS NOT NULL))::bigint AS delivered,
    count(*) FILTER (WHERE created_at >= @mid_at::timestamptz AND (status = 'read' OR read_at IS NOT NULL))::bigint AS read,
    count(*) FILTER (WHERE created_at < @mid_at::timestamptz)::bigint AS previous_sent,
    count(*) FILTER (WHERE created_at < @mid_at::timestamptz AND (status IN ('delivered', 'read') OR delivered_at IS NOT NULL OR read_at IS NOT NULL))::bigint AS previous_delivered,
    count(*) FILTER (WHERE created_at < @mid_at::timestamptz AND (status = 'read' OR read_at IS NOT NULL))::bigint AS previous_read
FROM messages
WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND direction = 'outbound' AND source = 'campaign'
  AND status IN ('sent', 'delivered', 'read')
  AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz;

-- name: OpsPulseAIOnly :one
-- Conversations answered only by the AI in a period: at least one outbound
-- message tied to an AI request that did not fail, none written by a person (in the panel or
-- on the phone; API keys and the system do not count), and no handoff
-- raised, all within that period. Only messages of the AI or a person are
-- grouped: a campaign's thousands decide nothing here.
WITH per AS (
    SELECT contact_id, phone_number_id, created_at >= @mid_at::timestamptz AS cur,
        coalesce(bool_or(ai_usage_id IS NOT NULL AND status <> 'failed'), false) AS ai,
        coalesce(bool_or(sent_by IN ('user', 'phone')), false) AS person
    FROM messages
    WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND direction = 'outbound' AND source <> 'history'
      AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz
      AND (ai_usage_id IS NOT NULL OR sent_by IN ('user', 'phone'))
    GROUP BY 1, 2, 3
)
SELECT count(*) FILTER (WHERE per.cur)::bigint AS value,
    count(*) FILTER (WHERE NOT per.cur)::bigint AS previous
FROM per
JOIN conversations c ON c.contact_id = per.contact_id AND c.phone_number_id = per.phone_number_id
WHERE per.ai AND NOT per.person
  AND NOT EXISTS (
    SELECT 1 FROM conversation_handoffs h
    WHERE h.conversation_id = c.id AND h.id >= @since_id::uuid
      AND h.created_at >= CASE WHEN per.cur THEN @mid_at::timestamptz ELSE @from_at::timestamptz END
      AND h.created_at < CASE WHEN per.cur THEN @to_at::timestamptz ELSE @mid_at::timestamptz END);

-- name: OpsPulseClosed :one
-- Conversations closed per period. Served by conversation_activity_closed_idx
-- (tenant_id, created_at) WHERE kind = 'closed'.
SELECT count(DISTINCT conversation_id) FILTER (WHERE created_at >= @mid_at::timestamptz)::bigint AS value,
    count(DISTINCT conversation_id) FILTER (WHERE created_at < @mid_at::timestamptz)::bigint AS previous
FROM conversation_activity
WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND kind = 'closed'
  AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz;

-- name: OpsDashboardOutbound :one
-- Dashboard (GET /ops/dashboard): one period [from_at, to_at) per call, bounded
-- as the pulse above. Here: messages sent, campaigns included; failed ones
-- were not.
SELECT count(*)::bigint
FROM messages
WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND direction = 'outbound' AND source <> 'history'
  AND status <> 'failed' AND type NOT IN ('reaction', 'unsupported', 'system')
  AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz;

-- name: OpsDashboardDays :many
-- Messages per local day of the period; days without one are absent.
SELECT to_char(created_at AT TIME ZONE @tz::text, 'YYYY-MM-DD')::text AS day,
    count(*) FILTER (WHERE direction = 'inbound')::bigint AS inbound,
    count(*) FILTER (WHERE direction = 'outbound')::bigint AS outbound
FROM messages
WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND source <> 'history'
  AND NOT (direction = 'outbound' AND status = 'failed') AND type NOT IN ('reaction', 'unsupported', 'system')
  AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz
GROUP BY 1
ORDER BY 1;

-- name: OpsDashboardNumbers :many
-- Messages per number of the period, the busiest first.
SELECT pn.id, pn.display_phone_number, pn.verified_name, m.inbound, m.outbound
FROM (
    SELECT phone_number_id,
        count(*) FILTER (WHERE direction = 'inbound')::bigint AS inbound,
        count(*) FILTER (WHERE direction = 'outbound')::bigint AS outbound
    FROM messages
    WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND source <> 'history'
      AND NOT (direction = 'outbound' AND status = 'failed') AND type NOT IN ('reaction', 'unsupported', 'system')
      AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz
    GROUP BY 1
) m
JOIN phone_numbers pn ON pn.id = m.phone_number_id
ORDER BY m.inbound + m.outbound DESC, pn.id
LIMIT @lim;

-- name: OpsDashboardCampaigns :many
-- Campaigns by the messages they sent in the period, and how many were read
-- (counted as OpsPulseCampaignRead does).
SELECT c.id, c.name, m.sent, m.delivered, m.read
FROM (
    SELECT campaign_id, count(*)::bigint AS sent,
        count(*) FILTER (WHERE (status IN ('delivered', 'read') OR delivered_at IS NOT NULL OR read_at IS NOT NULL))::bigint AS delivered,
        count(*) FILTER (WHERE status = 'read' OR read_at IS NOT NULL)::bigint AS read
    FROM messages
    WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND direction = 'outbound' AND source = 'campaign'
      AND status IN ('sent', 'delivered', 'read')
      AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz
    GROUP BY 1
) m
JOIN campaigns c ON c.id = m.campaign_id
ORDER BY m.sent DESC, c.id
LIMIT @lim;

-- name: OpsDashboardPeople :many
-- Members by the messages they wrote in the panel in the period.
SELECT u.id, u.name, m.messages, m.conversations
FROM (
    SELECT created_by, count(*)::bigint AS messages,
        count(DISTINCT (contact_id, phone_number_id))::bigint AS conversations
    FROM messages
    WHERE tenant_id = app_tenant_id() AND id >= @since_id::uuid AND direction = 'outbound' AND source NOT IN ('history', 'campaign')
      AND sent_by = 'user' AND created_by IS NOT NULL
      AND status <> 'failed' AND type NOT IN ('reaction', 'unsupported', 'system')
      AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz
    GROUP BY 1
) m
JOIN users u ON u.id = m.created_by
ORDER BY m.messages DESC, u.id
LIMIT @lim;
