-- The referral programme (migration 00070, docs/BILLING.md "Referral
-- programme"). Written by the referral service's platform transactions,
-- which reach across the inviting and the invited company: every query
-- names the company it is about.

-- ── Codes ───────────────────────────────────────────────────────────────────

-- name: GetReferralCode :one
SELECT * FROM referral_codes WHERE tenant_id = @tenant_id;

-- name: InsertReferralCode :one
-- A taken code (or a company that has one) inserts nothing.
INSERT INTO referral_codes (tenant_id, code) VALUES (@tenant_id, @code)
ON CONFLICT DO NOTHING
RETURNING *;

-- name: GetReferralCodeByCode :one
SELECT rc.*, t.status AS tenant_status, t.name AS tenant_name
FROM referral_codes rc JOIN tenants t ON t.id = rc.tenant_id
WHERE rc.code = @code;

-- name: SetReferralCodeActive :one
UPDATE referral_codes SET active = @active, disabled_reason = @disabled_reason, updated_at = now()
WHERE tenant_id = @tenant_id
RETURNING *;

-- name: PlatformListReferralCodes :many
-- Every company's code with its referrals, most referrals first.
SELECT rc.*, t.name AS tenant_name, t.slug AS tenant_slug,
       (SELECT count(*) FROM referrals r WHERE r.tenant_id = rc.tenant_id)::bigint AS referral_count,
       (SELECT count(*) FROM referrals r WHERE r.tenant_id = rc.tenant_id AND r.status = 'qualified')::bigint AS qualified_count
FROM referral_codes rc JOIN tenants t ON t.id = rc.tenant_id
WHERE (sqlc.narg(search)::text IS NULL OR rc.code ILIKE '%' || sqlc.narg(search)::text || '%'
       OR t.name ILIKE '%' || sqlc.narg(search)::text || '%' OR t.slug ILIKE '%' || sqlc.narg(search)::text || '%')
ORDER BY referral_count DESC, rc.created_at DESC
LIMIT @lim;

-- ── Anti-abuse inputs ──────────────────────────────────────────────────────

-- name: ListTenantMemberEmails :many
-- The e-mail addresses of a company's members (self-referral checks).
SELECT u.email::text AS email
FROM tenant_memberships m JOIN users u ON u.id = m.user_id
WHERE m.tenant_id = @tenant_id;

-- name: CountTenantSessionsFromIP :one
-- Sessions of a company's members from ip since since (the inviting
-- company's own address).
SELECT count(*)::bigint FROM user_sessions
WHERE tenant_id = @tenant_id AND ip = @ip AND (created_at >= @since OR last_seen_at >= @since);

-- name: CountReferralsFromIP :one
SELECT count(*)::bigint FROM referrals
WHERE tenant_id = @tenant_id AND signup_ip = @ip AND created_at >= @since;

-- name: CountReferralsSince :one
SELECT count(*)::bigint FROM referrals WHERE tenant_id = @tenant_id AND created_at >= @since;

-- name: ListCardMarks :many
-- The stored cards of the company the transaction is scoped to, as last
-- digits, expiry and issuing bank: PayTR gives no card fingerprint that
-- holds across customers, so two companies with the same marks are
-- treated as paying with the same card (saved_cards is read under
-- row-level security, one company at a time).
SELECT last4, expiry_month, expiry_year, bank FROM saved_cards
WHERE tenant_id = app_tenant_id() AND deleted_at IS NULL;

-- name: HasCardRefundSince :one
SELECT EXISTS (
    SELECT 1 FROM card_refunds WHERE tenant_id = @tenant_id AND status = 'succeeded' AND created_at >= @since
)::boolean;

-- ── Referrals ───────────────────────────────────────────────────────────────

-- name: InsertReferral :one
INSERT INTO referrals (tenant_id, referee_tenant_id, code, status, flags, reason, signup_ip, email_domain, referee_trial_days)
VALUES (@tenant_id, @referee_tenant_id, @code, @status, @flags, @reason, sqlc.narg(signup_ip), @email_domain, @referee_trial_days)
ON CONFLICT (referee_tenant_id) DO NOTHING
RETURNING *;

-- name: GetReferralByReferee :one
SELECT * FROM referrals WHERE referee_tenant_id = @referee_tenant_id;

-- name: GetReferralByRefereeForUpdate :one
SELECT * FROM referrals WHERE referee_tenant_id = @referee_tenant_id FOR UPDATE;

-- name: GetReferralForUpdate :one
SELECT * FROM referrals WHERE id = @id FOR UPDATE;

-- name: UpdateReferral :one
UPDATE referrals SET status = @status, flags = @flags, reason = @reason, first_paid_at = sqlc.narg(first_paid_at),
    first_proforma_id = sqlc.narg(first_proforma_id), hold_until = sqlc.narg(hold_until), qualified_at = sqlc.narg(qualified_at),
    decided_at = sqlc.narg(decided_at), decided_by = sqlc.narg(decided_by), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: CountQualifiedReferrals :one
SELECT count(*)::bigint FROM referrals WHERE tenant_id = @tenant_id AND status = 'qualified';

-- name: CountQualifiedReferralsSince :one
SELECT count(*)::bigint FROM referrals WHERE tenant_id = @tenant_id AND status = 'qualified' AND qualified_at >= @since;

-- name: ListDueReferrals :many
-- Referrals whose hold ended.
SELECT id FROM referrals WHERE status = 'on_hold' AND hold_until <= @now ORDER BY hold_until LIMIT @lim;

-- name: ListTenantReferrals :many
SELECT r.*, t.name AS referee_name
FROM referrals r JOIN tenants t ON t.id = r.referee_tenant_id
WHERE r.tenant_id = @tenant_id
ORDER BY r.created_at DESC
LIMIT @lim;

-- name: PlatformListReferrals :many
SELECT r.*, rt.name AS referrer_name, rt.slug AS referrer_slug, et.name AS referee_name, et.slug AS referee_slug
FROM referrals r
JOIN tenants rt ON rt.id = r.tenant_id
JOIN tenants et ON et.id = r.referee_tenant_id
WHERE (sqlc.narg(status)::text IS NULL OR r.status = sqlc.narg(status)::text)
  AND (sqlc.narg(tenant_id)::uuid IS NULL OR r.tenant_id = sqlc.narg(tenant_id)::uuid OR r.referee_tenant_id = sqlc.narg(tenant_id)::uuid)
  AND (NOT @flagged::boolean OR cardinality(r.flags) > 0)
  AND (sqlc.narg(search)::text IS NULL OR r.code ILIKE '%' || sqlc.narg(search)::text || '%'
       OR rt.name ILIKE '%' || sqlc.narg(search)::text || '%' OR et.name ILIKE '%' || sqlc.narg(search)::text || '%'
       OR rt.slug ILIKE '%' || sqlc.narg(search)::text || '%' OR et.slug ILIKE '%' || sqlc.narg(search)::text || '%')
ORDER BY r.created_at DESC
LIMIT @lim;

-- name: PlatformGetReferral :one
SELECT r.*, rt.name AS referrer_name, rt.slug AS referrer_slug, et.name AS referee_name, et.slug AS referee_slug
FROM referrals r
JOIN tenants rt ON rt.id = r.tenant_id
JOIN tenants et ON et.id = r.referee_tenant_id
WHERE r.id = @id;

-- name: ReferralStatusCounts :many
SELECT status, count(*)::bigint AS n FROM referrals
WHERE created_at >= @since
GROUP BY status;

-- ── Rewards ─────────────────────────────────────────────────────────────────

-- name: InsertReferralReward :one
-- A tier is rewarded once: a reached tier inserts nothing again.
INSERT INTO referral_rewards (tenant_id, tier, referral_id, kind, spec, status)
VALUES (@tenant_id, @tier, sqlc.narg(referral_id), @kind, @spec, 'pending')
ON CONFLICT (tenant_id, tier) DO NOTHING
RETURNING *;

-- name: ListTenantReferralRewards :many
SELECT * FROM referral_rewards WHERE tenant_id = @tenant_id ORDER BY tier;

-- name: ListPendingReferralRewards :many
SELECT id, tenant_id FROM referral_rewards
WHERE status = 'pending' AND (sqlc.narg(tenant_id)::uuid IS NULL OR tenant_id = sqlc.narg(tenant_id)::uuid)
ORDER BY created_at
LIMIT @lim;

-- name: GetReferralRewardForUpdate :one
SELECT * FROM referral_rewards WHERE id = @id FOR UPDATE;

-- name: UpdateReferralReward :one
UPDATE referral_rewards SET status = @status, granted = @granted, attempts = @attempts, last_error = @last_error,
    granted_at = sqlc.narg(granted_at), revoked_at = sqlc.narg(revoked_at), revoke_reason = @revoke_reason, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: PlatformListReferralRewards :many
SELECT w.*, t.name AS tenant_name, t.slug AS tenant_slug
FROM referral_rewards w JOIN tenants t ON t.id = w.tenant_id
WHERE (sqlc.narg(status)::text IS NULL OR w.status = sqlc.narg(status)::text)
  AND (sqlc.narg(tenant_id)::uuid IS NULL OR w.tenant_id = sqlc.narg(tenant_id)::uuid)
ORDER BY w.created_at DESC
LIMIT @lim;

-- name: ReferralRewardCounts :many
SELECT kind, status, count(*)::bigint AS n,
       coalesce(sum((granted->>'credits')::bigint), 0)::bigint AS credits
FROM referral_rewards
WHERE created_at >= @since
GROUP BY kind, status;
