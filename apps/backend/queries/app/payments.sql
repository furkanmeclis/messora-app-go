-- Card payments through PayTR, stored cards, refunds, PayTR callbacks, the
-- TCMB exchange rates and the per-period contact quota
-- (docs/BILLING.md "Card payments", "Exchange rate", docs/ENTITLEMENTS.md
-- "Contact tiers and quota"). Card rows are tenant rows written by the
-- billing service's platform transactions; callbacks and rates are
-- platform tables.

-- ── Card payments ───────────────────────────────────────────────────────────

-- name: InsertCardPayment :one
INSERT INTO card_payments (proforma_id, merchant_oid, kind, amount_kurus, currency, store_card, card_id, attempt, test_mode, created_by)
VALUES (@proforma_id, @merchant_oid, @kind, @amount_kurus, @currency, @store_card, sqlc.narg(card_id), @attempt, @test_mode, sqlc.narg(created_by))
RETURNING *;

-- name: GetCardPaymentByOid :one
-- Any company's payment by its order number (platform: the callback).
SELECT * FROM card_payments WHERE merchant_oid = @merchant_oid;

-- name: GetCardPaymentForUpdate :one
SELECT * FROM card_payments WHERE id = @id AND tenant_id = app_tenant_id() FOR UPDATE;

-- name: GetPlatformCardPayment :one
SELECT * FROM card_payments WHERE id = @id;

-- name: MarkCardPaymentPaid :one
UPDATE card_payments SET status = 'paid', collected_kurus = @collected_kurus, paid_at = now(), next_attempt_at = NULL,
    failed_reason_code = '', failed_reason = '', card_id = coalesce(sqlc.narg(card_id), card_id), updated_at = now()
WHERE id = @id AND tenant_id = app_tenant_id() AND status IN ('pending', 'failed')
RETURNING *;

-- name: MarkCardPaymentFailed :one
UPDATE card_payments SET status = 'failed', failed_reason_code = @failed_reason_code, failed_reason = @failed_reason,
    next_attempt_at = sqlc.narg(next_attempt_at), failed_at = now(), updated_at = now()
WHERE id = @id AND tenant_id = app_tenant_id() AND status = 'pending'
RETURNING *;

-- name: ClearCardRetry :exec
-- A newer attempt took over (or the proforma no longer needs one).
UPDATE card_payments SET next_attempt_at = NULL, updated_at = now()
WHERE tenant_id = app_tenant_id() AND proforma_id = @proforma_id AND next_attempt_at IS NOT NULL;

-- name: AddCardRefund :one
UPDATE card_payments SET refunded_kurus = refunded_kurus + @amount, updated_at = now()
WHERE id = @id AND tenant_id = app_tenant_id() AND status = 'paid'
  AND refunded_kurus + @amount <= coalesce(collected_kurus, amount_kurus)
RETURNING *;

-- name: ListCardPayments :many
SELECT * FROM card_payments WHERE tenant_id = app_tenant_id() ORDER BY created_at DESC LIMIT @lim;

-- name: LastRecurringPayment :one
-- The newest automatic charge of a proforma (renewal retries).
SELECT * FROM card_payments WHERE tenant_id = app_tenant_id() AND proforma_id = @proforma_id AND kind = 'recurring'
ORDER BY created_at DESC LIMIT 1;

-- name: CountRecurringPayments :one
SELECT count(*) FROM card_payments WHERE tenant_id = app_tenant_id() AND proforma_id = @proforma_id AND kind = 'recurring';

-- name: ListPlatformCardPayments :many
SELECT c.*, t.slug AS tenant_slug, t.name AS tenant_name, f.number AS proforma_number
FROM card_payments c JOIN tenants t ON t.id = c.tenant_id JOIN proformas f ON f.id = c.proforma_id
WHERE (sqlc.narg(status)::text IS NULL OR c.status = sqlc.narg(status)::text)
  AND (sqlc.narg(tenant_id)::uuid IS NULL OR c.tenant_id = sqlc.narg(tenant_id)::uuid)
ORDER BY c.created_at DESC
LIMIT @lim;

-- ── Refunds ─────────────────────────────────────────────────────────────────

-- name: InsertCardRefund :one
INSERT INTO card_refunds (card_payment_id, amount_kurus, reason, status, reference_no, error, created_by)
VALUES (@card_payment_id, @amount_kurus, @reason, @status, @reference_no, @error, sqlc.narg(created_by))
RETURNING *;

-- name: ListCardRefunds :many
SELECT * FROM card_refunds WHERE tenant_id = app_tenant_id() AND card_payment_id = @card_payment_id ORDER BY created_at;

-- ── Stored cards ────────────────────────────────────────────────────────────

-- name: ListSavedCards :many
SELECT * FROM saved_cards WHERE tenant_id = app_tenant_id() AND deleted_at IS NULL ORDER BY is_default DESC, created_at DESC;

-- name: GetSavedCard :one
SELECT * FROM saved_cards WHERE id = @id AND tenant_id = app_tenant_id() AND deleted_at IS NULL;

-- name: GetDefaultCard :one
SELECT * FROM saved_cards WHERE tenant_id = app_tenant_id() AND is_default AND deleted_at IS NULL;

-- name: UpsertSavedCard :one
-- A card PayTR stored (the same token updates its details). The first
-- card becomes the default.
INSERT INTO saved_cards (ctoken_enc, ctoken_hash, last4, brand, bank, card_type, expiry_month, expiry_year, require_cvv, is_default)
VALUES (@ctoken_enc, @ctoken_hash, @last4, @brand, @bank, @card_type, sqlc.narg(expiry_month), sqlc.narg(expiry_year), @require_cvv,
        NOT EXISTS (SELECT 1 FROM saved_cards d WHERE d.tenant_id = app_tenant_id() AND d.is_default AND d.deleted_at IS NULL))
ON CONFLICT (tenant_id, ctoken_hash) WHERE deleted_at IS NULL DO UPDATE SET
    last4 = EXCLUDED.last4, brand = EXCLUDED.brand, bank = EXCLUDED.bank, card_type = EXCLUDED.card_type,
    expiry_month = EXCLUDED.expiry_month, expiry_year = EXCLUDED.expiry_year, require_cvv = EXCLUDED.require_cvv, updated_at = now()
RETURNING *;

-- name: ClearDefaultCard :exec
UPDATE saved_cards SET is_default = false, updated_at = now() WHERE tenant_id = app_tenant_id() AND is_default;

-- name: SetDefaultCard :one
UPDATE saved_cards SET is_default = true, updated_at = now() WHERE id = @id AND tenant_id = app_tenant_id() AND deleted_at IS NULL
RETURNING *;

-- name: DeleteSavedCard :one
UPDATE saved_cards SET deleted_at = now(), is_default = false, updated_at = now()
WHERE id = @id AND tenant_id = app_tenant_id() AND deleted_at IS NULL
RETURNING *;

-- name: PromoteNewestCard :exec
-- After the default card is deleted the newest card becomes the default.
UPDATE saved_cards SET is_default = true, updated_at = now()
WHERE id = (SELECT c.id FROM saved_cards c WHERE c.tenant_id = app_tenant_id() AND c.deleted_at IS NULL ORDER BY c.created_at DESC LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM saved_cards d WHERE d.tenant_id = app_tenant_id() AND d.is_default AND d.deleted_at IS NULL);

-- name: SetSubscriptionUToken :exec
UPDATE subscriptions SET paytr_utoken_enc = @paytr_utoken_enc, updated_at = now() WHERE tenant_id = app_tenant_id();

-- name: SetSubscriptionAutoRenew :one
UPDATE subscriptions SET auto_renew = @auto_renew, updated_at = now() WHERE tenant_id = app_tenant_id() RETURNING *;

-- ── PayTR callbacks (platform) ──────────────────────────────────────────────

-- name: InsertPaytrCallback :one
INSERT INTO paytr_callbacks (merchant_oid, tenant_id, card_payment_id, status, total_kurus, hash_ok, remote_ip, ip_allowed, payload,
                             secrets_enc, outcome, error, processed_at)
VALUES (@merchant_oid, sqlc.narg(tenant_id), sqlc.narg(card_payment_id), @status, sqlc.narg(total_kurus), @hash_ok, @remote_ip, @ip_allowed,
        @payload, sqlc.narg(secrets_enc), @outcome, @error, sqlc.narg(processed_at))
RETURNING *;

-- name: GetPaytrCallbackForUpdate :one
SELECT * FROM paytr_callbacks WHERE id = @id FOR UPDATE;

-- name: SetPaytrCallbackOutcome :one
UPDATE paytr_callbacks SET outcome = @outcome, error = @error, attempts = attempts + 1, processed_at = now(),
    tenant_id = coalesce(sqlc.narg(tenant_id), tenant_id), card_payment_id = coalesce(sqlc.narg(card_payment_id), card_payment_id)
WHERE id = @id
RETURNING *;

-- name: ListPaytrCallbacks :many
SELECT c.*, t.slug AS tenant_slug, t.name AS tenant_name
FROM paytr_callbacks c LEFT JOIN tenants t ON t.id = c.tenant_id
WHERE (sqlc.narg(outcome)::text IS NULL OR c.outcome = sqlc.narg(outcome)::text)
  AND (sqlc.narg(merchant_oid)::text IS NULL OR c.merchant_oid = sqlc.narg(merchant_oid)::text)
ORDER BY c.received_at DESC
LIMIT @lim;

-- ── Exchange rates (platform) ───────────────────────────────────────────────

-- name: InsertTCMBRate :execrows
-- One row per bulletin day and currency: a bulletin fetched again adds nothing.
INSERT INTO fx_rates (day, currency, source, forex_buying, forex_selling, banknote_buying, banknote_selling, rate, bulletin)
VALUES (@day, @currency, 'tcmb', (sqlc.narg(forex_buying)::text)::numeric, (sqlc.narg(forex_selling)::text)::numeric,
        (sqlc.narg(banknote_buying)::text)::numeric, (sqlc.narg(banknote_selling)::text)::numeric, (@rate::text)::numeric, @bulletin)
ON CONFLICT (day, currency) WHERE source = 'tcmb' DO NOTHING;

-- name: InsertManualRate :exec
INSERT INTO fx_rates (day, currency, source, rate, applied, created_by)
VALUES (@day, @currency, 'manual', (@rate::text)::numeric, true, sqlc.narg(created_by));

-- name: LatestAppliedRate :one
-- The reference rate: the newest one applied (TCMB's or set by hand).
SELECT rate::text AS rate, created_at FROM fx_rates WHERE currency = @currency AND applied ORDER BY created_at DESC LIMIT 1;

-- name: LatestTCMBBuying :one
-- TCMB's newest stored forex buying rate of the dollar (döviz alış): what
-- the TL price rate is prefilled from.
SELECT day, forex_buying::text AS forex_buying, bulletin FROM fx_rates
WHERE currency = 'USD' AND source = 'tcmb' AND forex_buying > 0
ORDER BY day DESC LIMIT 1;

-- name: MarkRateApplied :exec
UPDATE fx_rates SET applied = true WHERE day = @day AND currency = @currency AND source = 'tcmb';

-- name: ListFXRates :many
SELECT id, day, currency, source, coalesce(forex_buying::text, '')::text AS forex_buying,
       coalesce(forex_selling::text, '')::text AS forex_selling, coalesce(banknote_buying::text, '')::text AS banknote_buying,
       coalesce(banknote_selling::text, '')::text AS banknote_selling, rate::text AS rate, bulletin, applied, created_by, created_at
FROM fx_rates
WHERE (sqlc.narg(currency)::text IS NULL OR currency = sqlc.narg(currency)::text)
ORDER BY created_at DESC
LIMIT @lim;

-- ── Contact quota (tenant) ──────────────────────────────────────────────────

-- name: OpenContactQuotaPeriod :execrows
INSERT INTO contact_quota_periods (period_start, period_end) VALUES (@period_start, @period_end)
ON CONFLICT DO NOTHING;

-- name: HasContactQuotaPeriod :one
SELECT EXISTS (SELECT 1 FROM contact_quota_periods WHERE tenant_id = app_tenant_id() AND period_start = @period_start)::boolean;

-- name: SeedContactQuota :exec
-- A new period starts with the contacts that exist now (one without a
-- phone by its id, as contact_quota_track counts it), but not with those
-- only imported from a phone.
INSERT INTO contact_quota_members (period_start, phone_hash)
SELECT @period_start::timestamptz, sha256(convert_to(coalesce(c.phone_e164, 'contact:' || c.id::text), 'UTF8')) FROM contacts c
WHERE c.counted
ON CONFLICT DO NOTHING;

-- name: DropOtherContactQuotaPeriods :exec
-- Only the current period is kept (the trigger adds to the newest one).
DELETE FROM contact_quota_periods WHERE tenant_id = app_tenant_id() AND period_start <> @keep;

-- name: CountContactQuota :one
SELECT count(*) FROM contact_quota_members WHERE tenant_id = app_tenant_id() AND period_start = @period_start;

-- name: KnownQuotaPhones :many
-- Which of phones count in the period already (existing, or created
-- before and deleted since).
SELECT p::text AS phone FROM unnest(@phones::text[]) AS p
WHERE EXISTS (SELECT 1 FROM contact_quota_members m WHERE m.tenant_id = app_tenant_id() AND m.period_start = @period_start
              AND m.phone_hash = sha256(convert_to(p, 'UTF8')));
