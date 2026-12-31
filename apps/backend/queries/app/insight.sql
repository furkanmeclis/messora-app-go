-- The platform admin panel's overview and a company's insight
-- (internal/modules/platform: overview.go, insight.go). Days are calendar
-- days in Europe/Istanbul. A time that may be missing comes as 'epoch' (sqlc
-- cannot tell that a subquery's value is null).

-- ── Activity per day (worker, system role) ──────────────────────────────────

-- name: ActivityLastDay :one
SELECT coalesce(max(day), '0001-01-01')::date FROM tenant_activity_daily;

-- name: RecountActivity :execrows
-- Counts every company's messages since a day again. Message ids are UUIDv7,
-- so from_id (the first possible id of the day before) keeps it on the
-- primary key instead of the whole table.
INSERT INTO tenant_activity_daily (tenant_id, day, inbound, outbound, failed)
SELECT m.tenant_id, (m.created_at AT TIME ZONE 'Europe/Istanbul')::date,
    count(*) FILTER (WHERE m.direction = 'inbound'),
    count(*) FILTER (WHERE m.direction = 'outbound'),
    count(*) FILTER (WHERE m.direction = 'outbound' AND m.status = 'failed')
FROM messages m
WHERE m.id >= @from_id::uuid AND m.created_at >= @from_time::timestamptz AND m.source NOT IN ('phone', 'history')
GROUP BY 1, 2
ON CONFLICT (tenant_id, day) DO UPDATE
SET inbound = excluded.inbound, outbound = excluded.outbound, failed = excluded.failed, updated_at = now();

-- ── Overview (platform role) ────────────────────────────────────────────────

-- name: OverviewAttention :one
-- What waits for the platform's team, each with a list in the panel (the
-- platform's own workspace, @excluded, is no customer whose subscription
-- waits); my_tickets are the open tickets assigned to the admin who asks.
SELECT
    (SELECT count(*) FROM tenants WHERE status = 'active' AND subscription_status = 'past_due' AND id <> @excluded::uuid) AS past_due,
    (SELECT count(*) FROM tenants WHERE status = 'active' AND subscription_status = 'read_only' AND id <> @excluded::uuid) AS read_only,
    (SELECT count(*) FROM tenants WHERE status = 'active' AND subscription_status = 'trial'
        AND trial_ends_at BETWEEN now() AND now() + interval '7 days' AND id <> @excluded::uuid) AS trials_ending,
    (SELECT coalesce(min(trial_ends_at), 'epoch') FROM tenants WHERE status = 'active' AND subscription_status = 'trial'
        AND trial_ends_at BETWEEN now() AND now() + interval '7 days' AND id <> @excluded::uuid)::timestamptz AS next_trial_end,
    (SELECT count(*) FROM proformas p WHERE p.status IN ('open', 'partially_paid') AND EXISTS (
        SELECT 1 FROM card_payments c WHERE c.tenant_id = p.tenant_id AND c.proforma_id = p.id AND c.status = 'failed')) AS failed_cards,
    (SELECT coalesce(sum(total_kurus - paid_kurus) FILTER (WHERE currency = 'USD'), 0) FROM proformas p WHERE p.status IN ('open', 'partially_paid') AND EXISTS (
        SELECT 1 FROM card_payments c WHERE c.tenant_id = p.tenant_id AND c.proforma_id = p.id AND c.status = 'failed'))::bigint AS failed_cards_cents,
    (SELECT coalesce(sum(total_kurus - paid_kurus) FILTER (WHERE currency = 'TRY'), 0) FROM proformas p WHERE p.status IN ('open', 'partially_paid') AND EXISTS (
        SELECT 1 FROM card_payments c WHERE c.tenant_id = p.tenant_id AND c.proforma_id = p.id AND c.status = 'failed'))::bigint AS failed_cards_kurus,
    (SELECT count(*) FROM proformas WHERE status IN ('open', 'partially_paid') AND due_at < now()) AS overdue_proformas,
    (SELECT coalesce(sum(total_kurus - paid_kurus) FILTER (WHERE currency = 'USD'), 0) FROM proformas
        WHERE status IN ('open', 'partially_paid') AND due_at < now())::bigint AS overdue_cents,
    (SELECT coalesce(sum(total_kurus - paid_kurus) FILTER (WHERE currency = 'TRY'), 0) FROM proformas
        WHERE status IN ('open', 'partially_paid') AND due_at < now())::bigint AS overdue_kurus,
    (SELECT count(*) FROM bank_transfers WHERE status = 'unmatched') AS unmatched_transfers,
    (SELECT coalesce(sum(amount_kurus) FILTER (WHERE currency = 'USD'), 0) FROM bank_transfers WHERE status = 'unmatched')::bigint AS unmatched_cents,
    (SELECT coalesce(sum(amount_kurus) FILTER (WHERE currency = 'TRY'), 0) FROM bank_transfers WHERE status = 'unmatched')::bigint AS unmatched_kurus,
    (SELECT count(*) FROM invoices WHERE status = 'pending') AS pending_invoices,
    (SELECT count(*) FROM support_tickets WHERE status = 'open') AS open_tickets,
    (SELECT count(*) FROM support_tickets WHERE status = 'open'
        AND ((first_responded_at IS NULL AND first_response_due_at < now()) OR resolution_due_at < now())) AS overdue_tickets,
    (SELECT count(*) FROM plan_change_requests WHERE status = 'open') AS plan_requests,
    (SELECT count(*) FROM data_requests WHERE status = 'pending_approval') AS data_requests,
    (SELECT coalesce(min(due_at), 'epoch') FROM data_requests WHERE status = 'pending_approval')::timestamptz AS data_request_due,
    (SELECT count(*) FROM data_requests WHERE status = 'failed') AS failed_data_requests,
    (SELECT count(*) FROM workspace_deletions d JOIN tenants t ON t.id = d.tenant_id JOIN subscriptions s ON s.tenant_id = d.tenant_id
        WHERE t.status IN ('active', 'deleted') AND t.subscription_status IN ('read_only', 'canceled')
          AND s.read_only_since = d.read_only_since AND d.delete_after <= now()) AS workspace_deletions,
    (SELECT count(*) FROM partner_applications WHERE status = 'pending') AS provider_applications,
    (SELECT count(*) FROM feedback_items WHERE status = 'new') AS new_feedback,
    (SELECT count(*) FROM feedback_responses WHERE status = 'new') AS new_feedback_answers,
    ((SELECT count(*) FROM feedback_publications WHERE withdrawn_at IS NOT NULL AND published_at IS NOT NULL AND removed_at IS NULL)
        + (SELECT count(*) FROM feedback_takedowns))::bigint AS feedback_to_remove,
    (SELECT count(*) FROM error_events WHERE status = 'open') AS open_errors,
    (SELECT coalesce(max(last_seen), 'epoch') FROM error_events WHERE status = 'open')::timestamptz AS last_error_at,
    (SELECT count(*) FROM meta_onboardings WHERE status = 'failed') AS failed_onboardings,
    (SELECT count(*) FROM support_tickets WHERE status = 'open' AND assignee_id = @admin_id::uuid) AS my_tickets,
    (SELECT count(*) FROM support_tickets WHERE status = 'open' AND assignee_id = @admin_id::uuid
        AND ((first_responded_at IS NULL AND first_response_due_at < now()) OR resolution_due_at < now())) AS my_tickets_overdue,
    (SELECT count(*) FROM mobile_error_issues WHERE status = 'open') AS open_mobile_errors,
    (SELECT coalesce(max(last_seen), 'epoch') FROM mobile_error_issues WHERE status = 'open')::timestamptz AS last_mobile_error_at;

-- The figures of a range of days, both ends included. The platform's own
-- workspace (@excluded) is not a customer and never counts.

-- name: SignupsByDay :many
SELECT (created_at AT TIME ZONE 'Europe/Istanbul')::date AS day, count(*) AS companies
FROM tenants WHERE created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz AND id <> @excluded::uuid GROUP BY 1;

-- name: RevenueByDay :many
-- Money received, by card and by transfer; an account credit is none, a
-- payment in test mode neither. Lira is counted apart from dollars.
SELECT b.received_on AS day, coalesce(sum(b.amount_kurus) FILTER (WHERE b.currency = 'USD'), 0)::bigint AS cents,
    coalesce(sum(b.amount_kurus) FILTER (WHERE b.currency = 'TRY'), 0)::bigint AS kurus
FROM billing_payments b LEFT JOIN card_payments c ON c.tenant_id = b.tenant_id AND c.id = b.card_payment_id
WHERE b.received_on BETWEEN @from_day::date AND @to_day::date AND b.source IN ('card', 'transfer') AND c.test_mode IS NOT TRUE
  AND b.tenant_id <> @excluded::uuid
GROUP BY 1;

-- name: MessagesByDay :many
SELECT day, sum(inbound)::bigint AS inbound, sum(outbound)::bigint AS outbound, sum(failed)::bigint AS failed
FROM tenant_activity_daily WHERE day BETWEEN @from_day::date AND @to_day::date AND tenant_id <> @excluded::uuid GROUP BY 1;

-- name: CompaniesWithMessages :one
-- Companies that sent or received a message in the period (from @since) and
-- in the one before it.
SELECT count(DISTINCT tenant_id) FILTER (WHERE day >= @since::date) AS companies,
    count(DISTINCT tenant_id) FILTER (WHERE day < @since::date) AS before
FROM tenant_activity_daily WHERE day BETWEEN @from_day::date AND @to_day::date AND inbound + outbound > 0 AND tenant_id <> @excluded::uuid;

-- name: TopCompaniesByMessages :many
-- The companies with the most messages of the period (from @since), with
-- what they had in the one before.
SELECT t.id, t.name, t.slug, coalesce(sum(a.inbound + a.outbound) FILTER (WHERE a.day >= @since::date), 0)::bigint AS messages,
    coalesce(sum(a.inbound + a.outbound) FILTER (WHERE a.day < @since::date), 0)::bigint AS before
FROM tenant_activity_daily a JOIN tenants t ON t.id = a.tenant_id
WHERE a.day BETWEEN @from_day::date AND @to_day::date AND a.tenant_id <> @excluded::uuid
GROUP BY t.id HAVING sum(a.inbound + a.outbound) FILTER (WHERE a.day >= @since::date) > 0
ORDER BY messages DESC, t.name LIMIT @lim;

-- name: RevenueParts :many
-- Money received in the period (from @since) and in the one before it, per
-- currency, company, way of payment and kind of document.
SELECT b.currency, b.source, f.kind, t.id AS tenant_id, t.name AS tenant_name, t.slug AS tenant_slug,
    coalesce(sum(b.amount_kurus) FILTER (WHERE b.received_on >= @since::date), 0)::bigint AS amount,
    coalesce(sum(b.amount_kurus) FILTER (WHERE b.received_on < @since::date), 0)::bigint AS before,
    count(*) FILTER (WHERE b.received_on >= @since::date) AS payments,
    count(*) FILTER (WHERE b.received_on < @since::date) AS payments_before
FROM billing_payments b
JOIN proformas f ON f.tenant_id = b.tenant_id AND f.id = b.proforma_id
JOIN tenants t ON t.id = b.tenant_id
LEFT JOIN card_payments c ON c.tenant_id = b.tenant_id AND c.id = b.card_payment_id
WHERE b.received_on BETWEEN @from_day::date AND @to_day::date AND b.source IN ('card', 'transfer') AND c.test_mode IS NOT TRUE
  AND b.tenant_id <> @excluded::uuid
GROUP BY b.currency, b.source, f.kind, t.id;

-- name: RefundedAmounts :many
-- Card refunds made in the period (from @since) and in the one before it.
SELECT c.currency, coalesce(sum(r.amount_kurus) FILTER (WHERE r.created_at >= @since::timestamptz), 0)::bigint AS amount,
    coalesce(sum(r.amount_kurus) FILTER (WHERE r.created_at < @since::timestamptz), 0)::bigint AS before
FROM card_refunds r JOIN card_payments c ON c.tenant_id = r.tenant_id AND c.id = r.card_payment_id
WHERE r.status = 'succeeded' AND r.created_at >= @from_at::timestamptz AND r.created_at < @to_at::timestamptz AND NOT c.test_mode
  AND r.tenant_id <> @excluded::uuid
GROUP BY c.currency;

-- name: OverviewRecent :many
-- The latest events across companies (@excluded, the platform's own
-- workspace, is no new company). Each branch reads its newest rows.
SELECT e.kind::text AS kind, e.at::timestamptz AS at, coalesce(e.tenant_id, '00000000-0000-0000-0000-000000000000')::uuid AS tenant_id,
    coalesce(t.name, '')::text AS tenant_name, coalesce(t.slug, '')::text AS tenant_slug, e.title::text AS title,
    e.amount_minor::bigint AS amount_minor, e.currency::text AS currency, coalesce(e.ref_id, '00000000-0000-0000-0000-000000000000')::uuid AS ref_id
FROM (
    (SELECT 'company_created' AS kind, created_at AS at, id AS tenant_id, '' AS title, 0 AS amount_minor, '' AS currency, id AS ref_id
        FROM tenants WHERE id <> @excluded::uuid ORDER BY created_at DESC LIMIT @lim)
    UNION ALL
    (SELECT 'payment', created_at, tenant_id, source, amount_kurus, currency, proforma_id
        FROM billing_payments WHERE source IN ('card', 'transfer') ORDER BY created_at DESC LIMIT @lim)
    UNION ALL
    (SELECT 'card_failed', failed_at, tenant_id, failed_reason, amount_kurus, currency, proforma_id
        FROM card_payments WHERE status = 'failed' AND failed_at IS NOT NULL ORDER BY failed_at DESC LIMIT @lim)
    UNION ALL
    (SELECT 'ticket', created_at, tenant_id, subject, 0, '', id FROM support_tickets ORDER BY created_at DESC LIMIT @lim)
    UNION ALL
    (SELECT 'plan_request', created_at, tenant_id, requested_plan, 0, '', id FROM plan_change_requests ORDER BY created_at DESC LIMIT @lim)
    UNION ALL
    (SELECT 'data_request', created_at, tenant_id, kind, 0, '', id FROM data_requests ORDER BY created_at DESC LIMIT @lim)
    UNION ALL
    (SELECT 'provider_application', created_at, tenant_id, company, 0, '', id FROM partner_applications ORDER BY created_at DESC LIMIT @lim)
    UNION ALL
    (SELECT 'number_connected', completed_at, tenant_id, name, 0, '', id
        FROM meta_onboardings WHERE status = 'completed' AND completed_at IS NOT NULL ORDER BY completed_at DESC LIMIT @lim)
) e LEFT JOIN tenants t ON t.id = e.tenant_id
ORDER BY e.at DESC LIMIT @lim;

-- ── One company (platform role) ─────────────────────────────────────────────

-- name: TenantPeople :many
-- The company's members with their last sign of life in it.
SELECT u.id, u.name, u.email, u.status AS user_status, u.last_login_at, (u.totp_confirmed_at IS NOT NULL)::boolean AS two_factor,
    m.status, m.created_at, r.key AS role_key, r.name AS role_name,
    (SELECT coalesce(max(s.last_seen_at), 'epoch') FROM user_sessions s
        WHERE s.user_id = u.id AND s.tenant_id = m.tenant_id AND s.support_grant_id IS NULL)::timestamptz AS last_seen_at
FROM tenant_memberships m JOIN users u ON u.id = m.user_id JOIN roles r ON r.id = m.role_id
WHERE m.tenant_id = @tenant_id
ORDER BY m.status, m.created_at LIMIT 200;

-- name: TenantActivity :many
SELECT day, inbound, outbound, failed FROM tenant_activity_daily
WHERE tenant_id = @tenant_id AND day >= @since::date ORDER BY day;

-- name: TenantLastMessageDay :one
SELECT coalesce(max(day), '0001-01-01')::date FROM tenant_activity_daily WHERE tenant_id = @tenant_id AND inbound + outbound > 0;

-- name: TenantMCPConnections :one
SELECT count(*) AS connections, coalesce(max(last_used_at), 'epoch')::timestamptz AS last_used_at
FROM oauth_grants WHERE tenant_id = @tenant_id AND revoked_at IS NULL;

-- name: TenantAttributionOf :one
SELECT * FROM tenant_attribution WHERE tenant_id = @tenant_id;

-- ── One company (its own scope: row-level security) ─────────────────────────

-- name: InsightAccounts :many
SELECT id, name, waba_id, status, last_error, last_synced_at, token_warning, token_expires_at, connection_method
FROM whatsapp_accounts ORDER BY created_at LIMIT 50;

-- name: InsightNumbers :many
SELECT id, account_id, display_phone_number, verified_name, quality_rating, messaging_limit, meta_status, is_default,
    notification_only, signals_checked_at
FROM phone_numbers ORDER BY is_default DESC, created_at LIMIT 100;

-- name: InsightFailures :many
-- Why messages of the last days were not delivered: Meta's codes, no texts.
SELECT coalesce(error_code, '') AS code, coalesce(max(error_title), '')::text AS title, count(*) AS messages
FROM messages
WHERE tenant_id = app_tenant_id() AND id >= @from_id::uuid AND direction = 'outbound' AND status = 'failed'
  AND source NOT IN ('phone', 'history')
GROUP BY 1 ORDER BY 3 DESC, 1 LIMIT 5;

-- name: InsightCounts :one
SELECT
    (SELECT count(*) FROM conversations WHERE status = 'open') AS open_conversations,
    (SELECT count(*) FROM campaigns WHERE created_at > now() - interval '30 days') AS campaigns,
    (SELECT count(*) FROM campaigns WHERE status IN ('preparing', 'running')) AS running_campaigns,
    (SELECT count(*) FROM automations WHERE active) AS automations,
    (SELECT count(*) FROM ai_usage WHERE created_at > now() - interval '30 days') AS ai_requests,
    (SELECT count(*) FROM ai_usage WHERE created_at > now() - interval '30 days' AND status <> 'ok') AS ai_failures,
    (SELECT count(*) FROM api_keys WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())) AS api_keys,
    (SELECT coalesce(max(last_used_at), 'epoch') FROM api_keys)::timestamptz AS api_last_used_at,
    (SELECT count(*) FROM ai_providers WHERE enabled) AS own_ai_keys;

-- name: InsightWebhooks :many
SELECT id, url, active, disabled_reason, failing_since, last_success_at, last_failure_at
FROM webhook_endpoints ORDER BY created_at LIMIT 50;
