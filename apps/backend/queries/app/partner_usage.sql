-- Usage reports of the Partner API (docs/PARTNERS.md "Usage"), the
-- partners job's seven-day release and the platform panel's provider
-- report. Every tenant-scoped query runs in the provider's own
-- transaction (row-level security).
--
-- A send counts in the period it was created in; its status is the
-- message's current one. Ledger entries count in the period they were
-- written in. The customer filter (customer_id, status, q) applies to
-- every figure. unlimited_credits is what the sends of customers with
-- unlimited credits would have cost; they have no ledger entries.

-- name: PartnerUsageMessagePeriods :many
SELECT date_trunc(@unit::text, pm.created_at AT TIME ZONE @tz::text)::date AS period,
    count(*)::bigint AS total,
    count(*) FILTER (WHERE m.status NOT IN ('sent', 'delivered', 'read', 'failed', 'cancelled', 'unknown'))::bigint AS queued,
    count(*) FILTER (WHERE m.status = 'sent')::bigint AS sent,
    count(*) FILTER (WHERE m.status = 'delivered')::bigint AS delivered,
    count(*) FILTER (WHERE m.status = 'read')::bigint AS read,
    count(*) FILTER (WHERE m.status IN ('failed', 'cancelled'))::bigint AS failed,
    count(*) FILTER (WHERE m.status = 'unknown')::bigint AS unknown,
    coalesce(sum(pm.credits) FILTER (WHERE pm.unlimited AND pm.settlement = 'consumed'), 0)::bigint AS unlimited_credits
FROM partner_messages pm
JOIN messages m ON m.id = pm.message_id
JOIN partner_customers pc ON pc.id = pm.customer_id
WHERE pm.created_at >= @from_at AND pm.created_at < @to_at
  AND (sqlc.narg(customer_id)::uuid IS NULL OR pc.id = sqlc.narg(customer_id)::uuid)
  AND (sqlc.narg(status)::text IS NULL OR pc.status = sqlc.narg(status)::text)
  AND (sqlc.narg(q)::text IS NULL OR pc.external_id ILIKE '%' || sqlc.narg(q)::text || '%'
       OR pc.name ILIKE '%' || sqlc.narg(q)::text || '%' OR pc.display_name ILIKE '%' || sqlc.narg(q)::text || '%')
GROUP BY 1
ORDER BY 1;

-- name: PartnerUsageCreditPeriods :many
SELECT date_trunc(@unit::text, e.created_at AT TIME ZONE @tz::text)::date AS period,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'grant'), 0)::bigint AS granted,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'consume'), 0)::bigint AS consumed,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'release'), 0)::bigint AS released,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'reserve'), 0)::bigint AS reserved,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'expire'), 0)::bigint AS expired,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'adjust'), 0)::bigint AS adjusted
FROM partner_credit_entries e
JOIN partner_customers pc ON pc.id = e.customer_id
WHERE e.created_at >= @from_at AND e.created_at < @to_at
  AND (sqlc.narg(customer_id)::uuid IS NULL OR pc.id = sqlc.narg(customer_id)::uuid)
  AND (sqlc.narg(status)::text IS NULL OR pc.status = sqlc.narg(status)::text)
  AND (sqlc.narg(q)::text IS NULL OR pc.external_id ILIKE '%' || sqlc.narg(q)::text || '%'
       OR pc.name ILIKE '%' || sqlc.narg(q)::text || '%' OR pc.display_name ILIKE '%' || sqlc.narg(q)::text || '%')
GROUP BY 1
ORDER BY 1;

-- name: PartnerUsageCostPeriods :many
-- Meta's cost of the sends: the per-message estimate (Meta's pricing
-- category × the imported rate card, messages.cost_amount) per currency.
-- unpriced: sends Meta took without a stored cost (no rate, no pricing
-- reported yet).
SELECT date_trunc(@unit::text, pm.created_at AT TIME ZONE @tz::text)::date AS period,
    m.cost_currency AS currency,
    coalesce(sum(m.cost_amount), 0)::text AS cost,
    count(m.cost_amount)::bigint AS priced,
    count(*) FILTER (WHERE m.cost_amount IS NULL AND m.status IN ('sent', 'delivered', 'read'))::bigint AS unpriced
FROM partner_messages pm
JOIN messages m ON m.id = pm.message_id
JOIN partner_customers pc ON pc.id = pm.customer_id
WHERE pm.created_at >= @from_at AND pm.created_at < @to_at
  AND (sqlc.narg(customer_id)::uuid IS NULL OR pc.id = sqlc.narg(customer_id)::uuid)
  AND (sqlc.narg(status)::text IS NULL OR pc.status = sqlc.narg(status)::text)
  AND (sqlc.narg(q)::text IS NULL OR pc.external_id ILIKE '%' || sqlc.narg(q)::text || '%'
       OR pc.name ILIKE '%' || sqlc.narg(q)::text || '%' OR pc.display_name ILIKE '%' || sqlc.narg(q)::text || '%')
GROUP BY 1, 2
ORDER BY 1, 2;

-- name: CountPartnerUsageCustomers :one
-- The customers the filter matches and those of them with sends in the
-- range.
SELECT count(*)::bigint AS total,
    count(*) FILTER (WHERE EXISTS (SELECT 1 FROM partner_messages pm
        WHERE pm.customer_id = pc.id AND pm.created_at >= @from_at AND pm.created_at < @to_at))::bigint AS active
FROM partner_customers pc
WHERE (sqlc.narg(customer_id)::uuid IS NULL OR pc.id = sqlc.narg(customer_id)::uuid)
  AND (sqlc.narg(status)::text IS NULL OR pc.status = sqlc.narg(status)::text)
  AND (sqlc.narg(q)::text IS NULL OR pc.external_id ILIKE '%' || sqlc.narg(q)::text || '%'
       OR pc.name ILIKE '%' || sqlc.narg(q)::text || '%' OR pc.display_name ILIKE '%' || sqlc.narg(q)::text || '%');

-- name: PartnerUsageMessagesByCustomer :many
SELECT pm.customer_id,
    count(*)::bigint AS total,
    count(*) FILTER (WHERE m.status NOT IN ('sent', 'delivered', 'read', 'failed', 'cancelled', 'unknown'))::bigint AS queued,
    count(*) FILTER (WHERE m.status = 'sent')::bigint AS sent,
    count(*) FILTER (WHERE m.status = 'delivered')::bigint AS delivered,
    count(*) FILTER (WHERE m.status = 'read')::bigint AS read,
    count(*) FILTER (WHERE m.status IN ('failed', 'cancelled'))::bigint AS failed,
    count(*) FILTER (WHERE m.status = 'unknown')::bigint AS unknown,
    coalesce(sum(pm.credits) FILTER (WHERE pm.unlimited AND pm.settlement = 'consumed'), 0)::bigint AS unlimited_credits
FROM partner_messages pm
JOIN messages m ON m.id = pm.message_id
WHERE pm.customer_id = ANY(@ids::uuid[]) AND pm.created_at >= @from_at AND pm.created_at < @to_at
GROUP BY pm.customer_id;

-- name: PartnerUsageCreditsByCustomer :many
SELECT e.customer_id,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'grant'), 0)::bigint AS granted,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'consume'), 0)::bigint AS consumed,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'release'), 0)::bigint AS released,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'reserve'), 0)::bigint AS reserved,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'expire'), 0)::bigint AS expired,
    coalesce(sum(e.amount) FILTER (WHERE e.kind = 'adjust'), 0)::bigint AS adjusted
FROM partner_credit_entries e
WHERE e.customer_id = ANY(@ids::uuid[]) AND e.created_at >= @from_at AND e.created_at < @to_at
GROUP BY e.customer_id;

-- name: PartnerUsageCostByCustomer :many
SELECT pm.customer_id,
    m.cost_currency AS currency,
    coalesce(sum(m.cost_amount), 0)::text AS cost,
    count(m.cost_amount)::bigint AS priced,
    count(*) FILTER (WHERE m.cost_amount IS NULL AND m.status IN ('sent', 'delivered', 'read'))::bigint AS unpriced
FROM partner_messages pm
JOIN messages m ON m.id = pm.message_id
WHERE pm.customer_id = ANY(@ids::uuid[]) AND pm.created_at >= @from_at AND pm.created_at < @to_at
GROUP BY 1, 2
ORDER BY 1, 2;

-- name: PartnerLastSends :many
-- Each customer's latest send (whenever it was).
SELECT customer_id, max(created_at)::timestamptz AS last_sent_at
FROM partner_messages
WHERE customer_id = ANY(@ids::uuid[])
GROUP BY customer_id;

-- name: ListOpenPartnerCreditLotsFor :many
SELECT * FROM partner_credit_lots
WHERE customer_id = ANY(@ids::uuid[]) AND (remaining > 0 OR reserved > 0)
ORDER BY customer_id, expires_at, id;

-- name: TopPartnerCustomers :many
-- The customers with the most sends in the range.
SELECT customer_id, count(*)::bigint AS messages
FROM partner_messages
WHERE created_at >= @from_at AND created_at < @to_at
GROUP BY customer_id
ORDER BY count(*) DESC, customer_id DESC
LIMIT @lim;

-- name: PartnerUsageFailures :many
-- Why sends failed in the range, the most frequent first.
SELECT coalesce(m.error_code, '')::text AS code, coalesce(max(m.error_title), '')::text AS title, count(*)::bigint AS messages
FROM partner_messages pm
JOIN messages m ON m.id = pm.message_id
WHERE pm.created_at >= @from_at AND pm.created_at < @to_at AND m.status IN ('failed', 'cancelled')
GROUP BY 1
ORDER BY 3 DESC, 1
LIMIT @lim;

-- name: ListPartnerMessages :many
-- Sends, newest first (message ids are time-ordered).
SELECT sqlc.embed(pm), sqlc.embed(m)
FROM partner_messages pm
JOIN messages m ON m.id = pm.message_id
WHERE (sqlc.narg(customer_id)::uuid IS NULL OR pm.customer_id = sqlc.narg(customer_id)::uuid)
  AND (sqlc.narg(statuses)::text[] IS NULL OR m.status = ANY(sqlc.narg(statuses)::text[]))
  AND (sqlc.narg(reported)::boolean IS NULL OR (pm.events && ARRAY['sent', 'delivered', 'read']) = sqlc.narg(reported)::boolean)
  AND (sqlc.narg(from_at)::timestamptz IS NULL OR pm.created_at >= sqlc.narg(from_at)::timestamptz)
  AND (sqlc.narg(to_at)::timestamptz IS NULL OR pm.created_at < sqlc.narg(to_at)::timestamptz)
  AND (sqlc.narg(after)::uuid IS NULL OR pm.message_id < sqlc.narg(after)::uuid)
ORDER BY pm.message_id DESC
LIMIT @lim;

-- ── Unsettled sends (the partners job) ─────────────────────────────────────

-- name: ListTenantsWithStalePartnerSends :many
-- Platform role: companies with sends still reserved since before a time.
SELECT DISTINCT tenant_id FROM partner_messages WHERE settlement = 'reserved' AND created_at < @before LIMIT @lim;

-- name: ListStalePartnerSends :many
SELECT * FROM partner_messages WHERE settlement = 'reserved' AND created_at < @before ORDER BY created_at LIMIT @lim;

-- ── Platform panel ─────────────────────────────────────────────────────────

-- name: ListPartnerProviders :many
-- Platform role: the companies whose plan includes the partner feature or
-- that have sub-customers (a provider whose plan changed keeps its
-- history).
SELECT t.id, t.name, t.slug, t.status, t.plan_key
FROM tenants t
LEFT JOIN plans p ON p.key = t.plan_key
WHERE coalesce((p.features ->> 'partner')::boolean, false)
   OR EXISTS (SELECT 1 FROM partner_customers pc WHERE pc.tenant_id = t.id)
ORDER BY t.name, t.id
LIMIT 500;

-- name: GetPartnerProvider :one
SELECT t.id, t.name, t.slug, t.status, t.plan_key
FROM tenants t
LEFT JOIN plans p ON p.key = t.plan_key
WHERE t.id = @id
  AND (coalesce((p.features ->> 'partner')::boolean, false)
       OR EXISTS (SELECT 1 FROM partner_customers pc WHERE pc.tenant_id = t.id));

-- name: LastPartnerSend :one
SELECT created_at FROM partner_messages ORDER BY created_at DESC LIMIT 1;
