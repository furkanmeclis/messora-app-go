-- Discount and bonus codes (docs/BILLING.md "Discount and bonus codes").
-- Codes and batches are platform tables; redemptions are tenant rows
-- written by the billing service's platform transactions scoped to the
-- company (the platform role also sees every company's rows, so tenant
-- queries name app_tenant_id() explicitly).

-- ── Codes ───────────────────────────────────────────────────────────────────

-- name: InsertPromoCode :one
-- A taken code inserts nothing.
INSERT INTO promo_codes (code, batch_id, kind, percent_bp, amount_cents, credits, days, feature, duration, duration_periods,
                         plan_keys, cycles, starts_at, ends_at, max_redemptions, per_company_limit, first_purchase_only,
                         min_amount_cents, active, note, created_by, extension_key, extension_benefit, extension_value, extension_months)
VALUES (@code, sqlc.narg(batch_id), @kind, sqlc.narg(percent_bp), sqlc.narg(amount_cents), sqlc.narg(credits), sqlc.narg(days),
        sqlc.narg(feature), sqlc.narg(duration), sqlc.narg(duration_periods), @plan_keys, @cycles, sqlc.narg(starts_at),
        sqlc.narg(ends_at), sqlc.narg(max_redemptions), @per_company_limit, @first_purchase_only, sqlc.narg(min_amount_cents),
        @active, @note, sqlc.narg(created_by), sqlc.narg(extension_key), sqlc.narg(extension_benefit), sqlc.narg(extension_value),
        sqlc.narg(extension_months))
ON CONFLICT (code) DO NOTHING
RETURNING *;

-- name: InsertPromoBatchCodes :many
-- One code per element of codes with the batch's rules; taken codes
-- insert nothing (the caller generates others for them).
INSERT INTO promo_codes (code, batch_id, kind, percent_bp, amount_cents, credits, days, feature, duration, duration_periods,
                         plan_keys, cycles, starts_at, ends_at, max_redemptions, per_company_limit, first_purchase_only,
                         min_amount_cents, active, note, created_by, extension_key, extension_benefit, extension_value, extension_months)
SELECT c, @batch_id::uuid, @kind::text, sqlc.narg(percent_bp)::bigint, sqlc.narg(amount_cents)::bigint, sqlc.narg(credits)::bigint,
       sqlc.narg(days)::bigint, sqlc.narg(feature)::text, sqlc.narg(duration)::text, sqlc.narg(duration_periods)::bigint,
       @plan_keys::text[], @cycles::text[], sqlc.narg(starts_at)::timestamptz, sqlc.narg(ends_at)::timestamptz,
       sqlc.narg(max_redemptions)::bigint, @per_company_limit::bigint, @first_purchase_only::boolean, sqlc.narg(min_amount_cents)::bigint,
       true, @note::text, sqlc.narg(created_by)::uuid, sqlc.narg(extension_key)::text, sqlc.narg(extension_benefit)::text,
       sqlc.narg(extension_value)::bigint, sqlc.narg(extension_months)::bigint
FROM unnest(@codes::text[]) AS c
ON CONFLICT (code) DO NOTHING
RETURNING code;

-- name: GetPromoCodeByCode :one
SELECT c.*, coalesce(b.active, true)::boolean AS batch_active
FROM promo_codes c LEFT JOIN promo_batches b ON b.id = c.batch_id
WHERE c.code = @code;

-- name: LockPromoCode :one
-- Redeeming takes the code's lock first: concurrent redemptions of one
-- code count one after the other.
SELECT * FROM promo_codes WHERE id = @id FOR UPDATE;

-- name: GetPromoCode :one
SELECT * FROM promo_codes WHERE id = @id;

-- name: AddPromoRedemptionCount :one
UPDATE promo_codes SET redemption_count = redemption_count + @delta::bigint, updated_at = now()
WHERE id = @id
RETURNING redemption_count;

-- name: UpdatePromoCode :one
UPDATE promo_codes SET plan_keys = @plan_keys, cycles = @cycles, starts_at = sqlc.narg(starts_at), ends_at = sqlc.narg(ends_at),
    max_redemptions = sqlc.narg(max_redemptions), per_company_limit = @per_company_limit, first_purchase_only = @first_purchase_only,
    min_amount_cents = sqlc.narg(min_amount_cents), active = @active, note = @note, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: ListPromoCodes :many
-- Codes with their batch and the discount given with them (platform
-- panel), newest first.
SELECT c.*, b.name AS batch_name, coalesce(b.active, true)::boolean AS batch_active,
       coalesce((SELECT sum(r.discount_cents) FROM promo_redemptions r WHERE r.code_id = c.id), 0)::bigint AS discount_total_cents,
       coalesce((SELECT sum(r.discount_kurus) FROM promo_redemptions r WHERE r.code_id = c.id), 0)::bigint AS discount_total_kurus
FROM promo_codes c LEFT JOIN promo_batches b ON b.id = c.batch_id
WHERE (sqlc.narg(batch_id)::uuid IS NULL OR c.batch_id = sqlc.narg(batch_id)::uuid)
  AND (sqlc.narg(kind)::text IS NULL OR c.kind = sqlc.narg(kind)::text)
  AND (sqlc.narg(active)::boolean IS NULL OR (c.active AND coalesce(b.active, true)) = sqlc.narg(active)::boolean)
  AND (sqlc.narg(q)::text IS NULL OR c.code ILIKE '%' || sqlc.narg(q)::text || '%' OR c.note ILIKE '%' || sqlc.narg(q)::text || '%')
ORDER BY c.created_at DESC, c.code
LIMIT @lim;

-- name: ListPromoCodesForExport :many
SELECT c.*, b.name AS batch_name
FROM promo_codes c LEFT JOIN promo_batches b ON b.id = c.batch_id
WHERE (sqlc.narg(batch_id)::uuid IS NULL OR c.batch_id = sqlc.narg(batch_id)::uuid)
ORDER BY c.created_at, c.code
LIMIT 100000;

-- ── Batches ─────────────────────────────────────────────────────────────────

-- name: InsertPromoBatch :one
INSERT INTO promo_batches (name, prefix, code_count, note, created_by)
VALUES (@name, @prefix, @code_count, @note, sqlc.narg(created_by))
RETURNING *;

-- name: GetPromoBatch :one
SELECT * FROM promo_batches WHERE id = @id;

-- name: SetPromoBatchActive :one
UPDATE promo_batches SET active = @active, updated_at = now() WHERE id = @id RETURNING *;

-- name: ListPromoBatches :many
SELECT b.*,
       (SELECT count(*) FROM promo_codes c WHERE c.batch_id = b.id)::bigint AS codes,
       (SELECT coalesce(sum(c.redemption_count), 0) FROM promo_codes c WHERE c.batch_id = b.id)::bigint AS redemptions
FROM promo_batches b
ORDER BY b.created_at DESC
LIMIT @lim;

-- ── Redemptions ─────────────────────────────────────────────────────────────

-- name: CountTenantCodeRedemptions :one
SELECT count(*) FROM promo_redemptions
WHERE tenant_id = app_tenant_id() AND code_id = @code_id AND status <> 'released';

-- name: HasPaidSubscription :one
-- Whether the company ever paid a plan period (first-purchase codes).
SELECT EXISTS (SELECT 1 FROM proformas WHERE tenant_id = app_tenant_id() AND kind = 'subscription' AND status = 'paid')::boolean;

-- name: InsertPromoRedemption :one
INSERT INTO promo_redemptions (code_id, code, kind, status, periods_total, reward, redeemed_by)
VALUES (@code_id, @code, @kind, @status, sqlc.narg(periods_total), @reward, sqlc.narg(redeemed_by))
RETURNING *;

-- name: GetLiveDiscount :one
-- The company's reserved or active discount (at most one), locked.
SELECT * FROM promo_redemptions
WHERE tenant_id = app_tenant_id() AND kind IN ('percent', 'fixed') AND status IN ('reserved', 'active')
FOR UPDATE;

-- name: GetPromoRedemptionForUpdate :one
SELECT * FROM promo_redemptions WHERE tenant_id = app_tenant_id() AND id = @id FOR UPDATE;

-- name: GetPlatformPromoRedemption :one
SELECT * FROM promo_redemptions WHERE id = @id;

-- name: SetPromoRedemptionProforma :exec
UPDATE promo_redemptions SET proforma_id = @proforma_id, updated_at = now()
WHERE tenant_id = app_tenant_id() AND id = @id;

-- name: UpdatePromoRedemption :one
UPDATE promo_redemptions SET status = @status, periods_used = @periods_used, discount_kurus = @discount_kurus, discount_cents = @discount_cents,
    reward = @reward, released_at = sqlc.narg(released_at), release_reason = @release_reason, updated_at = now()
WHERE tenant_id = app_tenant_id() AND id = @id
RETURNING *;

-- name: ListTenantPromoRedemptions :many
SELECT r.*, c.percent_bp, c.amount_cents, c.credits, c.days, c.feature, c.duration, c.extension_key, c.extension_benefit, c.extension_value,
       c.extension_months
FROM promo_redemptions r JOIN promo_codes c ON c.id = r.code_id
WHERE r.tenant_id = app_tenant_id()
ORDER BY r.created_at DESC
LIMIT @lim;

-- name: ListPlatformPromoRedemptions :many
SELECT r.*, t.slug AS tenant_slug, t.name AS tenant_name, u.email AS redeemed_by_email, f.number AS proforma_number
FROM promo_redemptions r
JOIN tenants t ON t.id = r.tenant_id
LEFT JOIN users u ON u.id = r.redeemed_by
LEFT JOIN proformas f ON f.tenant_id = r.tenant_id AND f.id = r.proforma_id
WHERE (sqlc.narg(code_id)::uuid IS NULL OR r.code_id = sqlc.narg(code_id)::uuid)
  AND (sqlc.narg(tenant_id)::uuid IS NULL OR r.tenant_id = sqlc.narg(tenant_id)::uuid)
  AND (sqlc.narg(status)::text IS NULL OR r.status = sqlc.narg(status)::text)
ORDER BY r.created_at DESC
LIMIT @lim;

-- name: PromoStats :one
SELECT count(*) FILTER (WHERE status <> 'released')::bigint AS redemptions,
       count(*) FILTER (WHERE status = 'released')::bigint AS released,
       count(*) FILTER (WHERE kind IN ('percent', 'fixed') AND status IN ('reserved', 'active'))::bigint AS live_discounts,
       coalesce(sum(discount_cents), 0)::bigint AS discount_total_cents,
       coalesce(sum(discount_kurus), 0)::bigint AS discount_total_kurus,
       coalesce(sum((reward ->> 'credits')::bigint) FILTER (WHERE kind = 'ai_credits' AND status <> 'released'), 0)::bigint AS credits_total,
       coalesce(sum((reward ->> 'balance_cents')::bigint) FILTER (WHERE kind = 'message_balance' AND status <> 'released'), 0)::bigint AS balance_total_cents,
       coalesce(sum((reward ->> 'balance_kurus')::bigint) FILTER (WHERE kind = 'message_balance' AND status <> 'released'), 0)::bigint AS balance_total_kurus,
       count(*) FILTER (WHERE kind = 'trial_days' AND status <> 'released')::bigint AS trial_extensions,
       count(*) FILTER (WHERE kind = 'feature' AND status <> 'released')::bigint AS feature_unlocks
FROM promo_redemptions;

-- name: PromoStatsByCode :many
SELECT r.code_id, r.code, r.kind, count(*) FILTER (WHERE r.status <> 'released')::bigint AS redemptions,
       coalesce(sum(r.discount_cents), 0)::bigint AS discount_total_cents,
       coalesce(sum(r.discount_kurus), 0)::bigint AS discount_total_kurus
FROM promo_redemptions r
GROUP BY r.code_id, r.code, r.kind
ORDER BY 5 DESC, 6 DESC, 4 DESC
LIMIT @lim;

-- ── Rewards ─────────────────────────────────────────────────────────────────

-- name: InsertFeatureGrant :one
INSERT INTO tenant_feature_grants (feature, starts_at, expires_at, source, source_id, note)
VALUES (@feature, @starts_at, @expires_at, @source, sqlc.narg(source_id), @note)
RETURNING *;

-- name: LatestFeatureGrantEnd :one
-- When the company's grants of a feature end (to extend rather than
-- overlap a running one); no row without a running grant.
SELECT expires_at FROM tenant_feature_grants
WHERE tenant_id = app_tenant_id() AND feature = @feature AND expires_at > @now
ORDER BY expires_at DESC
LIMIT 1;

-- name: ListActiveFeatureGrants :many
-- The features granted to the context tenant at @now and when each ends
-- (the entitlements provider; the application role).
SELECT feature, max(expires_at)::timestamptz AS expires_at FROM tenant_feature_grants
WHERE tenant_id = app_tenant_id() AND starts_at <= @now AND expires_at > @now
GROUP BY feature
ORDER BY feature;

-- name: SetTenantTrialEnd :one
-- The platform role (the tenant registry).
UPDATE tenants SET trial_ends_at = @trial_ends_at, updated_at = now() WHERE id = @id RETURNING *;
