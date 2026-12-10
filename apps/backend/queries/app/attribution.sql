-- Sign-up attribution (migration 00038). Platform role only:
-- written by the sign-up, read by the platform admin panel.

-- name: InsertTenantAttribution :exec
INSERT INTO tenant_attribution (
    tenant_id,
    ft_source, ft_medium, ft_campaign, ft_term, ft_content,
    ft_gclid, ft_gbraid, ft_wbraid, ft_fbclid, ft_landing_page, ft_referrer, ft_at,
    lt_source, lt_medium, lt_campaign, lt_term, lt_content,
    lt_gclid, lt_gbraid, lt_wbraid, lt_fbclid, lt_landing_page, lt_referrer, lt_at,
    signup_at, marketing_consent, ga_client_id, ga_session_id
) VALUES (
    @tenant_id,
    sqlc.narg(ft_source), sqlc.narg(ft_medium), sqlc.narg(ft_campaign), sqlc.narg(ft_term), sqlc.narg(ft_content),
    sqlc.narg(ft_gclid), sqlc.narg(ft_gbraid), sqlc.narg(ft_wbraid), sqlc.narg(ft_fbclid), sqlc.narg(ft_landing_page), sqlc.narg(ft_referrer), sqlc.narg(ft_at),
    sqlc.narg(lt_source), sqlc.narg(lt_medium), sqlc.narg(lt_campaign), sqlc.narg(lt_term), sqlc.narg(lt_content),
    sqlc.narg(lt_gclid), sqlc.narg(lt_gbraid), sqlc.narg(lt_wbraid), sqlc.narg(lt_fbclid), sqlc.narg(lt_landing_page), sqlc.narg(lt_referrer), sqlc.narg(lt_at),
    @signup_at, @marketing_consent, sqlc.narg(ga_client_id), sqlc.narg(ga_session_id)
);

-- name: MarkTenantAttributionVerified :exec
UPDATE tenant_attribution SET verified_at = now() WHERE tenant_id = @tenant_id AND verified_at IS NULL;

-- name: GetTenantAttribution :one
SELECT * FROM tenant_attribution WHERE tenant_id = @tenant_id;

-- name: ListAcquisition :many
-- Workspaces opened in [from, to): self sign-ups with their attribution,
-- workspaces the platform admin opened (no attribution row) too. A company
-- pays once a payment was applied to one of its proformas.
SELECT t.id, t.slug, t.name, t.plan_key, t.status, t.subscription_status, t.created_at,
       (a.tenant_id IS NOT NULL)::bool AS self_signup,
       a.ft_source, a.ft_medium, a.ft_campaign, a.ft_term, a.ft_content,
       a.ft_gclid, a.ft_gbraid, a.ft_wbraid, a.ft_fbclid, a.ft_landing_page, a.ft_referrer, a.ft_at,
       a.lt_source, a.lt_medium, a.lt_campaign, a.lt_term, a.lt_content,
       a.lt_gclid, a.lt_gbraid, a.lt_wbraid, a.lt_fbclid, a.lt_landing_page, a.lt_referrer, a.lt_at,
       a.verified_at,
       (p.first_paid_at IS NOT NULL)::boolean AS has_paid,
       coalesce(p.first_paid_at, '1970-01-01T00:00:00Z')::timestamptz AS first_paid_at
FROM tenants t
LEFT JOIN tenant_attribution a ON a.tenant_id = t.id
LEFT JOIN (SELECT bp.tenant_id, min(bp.created_at) AS first_paid_at FROM billing_payments bp GROUP BY bp.tenant_id) p ON p.tenant_id = t.id
WHERE t.created_at >= @from_at AND t.created_at < @to_at
  AND t.id <> @excluded
  AND t.status <> 'deleted'
ORDER BY t.created_at DESC
LIMIT @lim;

-- name: ListConversions :many
-- Self sign-ups whose address was confirmed, with their first payment: the
-- first proforma paid in full with money received (a transfer or a card,
-- also by way of the account credit; not credit an admin or the referral
-- programme gave, and not a card in test mode). A card payment refunded in
-- full does not count. Rows with the sign-up or the payment in [from, to).
WITH first_payment AS (
    SELECT DISTINCT ON (p.tenant_id) p.id, p.tenant_id, p.paid_at, p.net_kurus, p.currency
    FROM proformas p
    WHERE p.status = 'paid' AND p.paid_at IS NOT NULL
      AND (EXISTS (SELECT 1 FROM billing_payments b LEFT JOIN card_payments c ON c.tenant_id = b.tenant_id AND c.id = b.card_payment_id
                   WHERE b.tenant_id = p.tenant_id AND b.proforma_id = p.id AND b.source IN ('transfer', 'card') AND c.test_mode IS NOT TRUE)
        OR EXISTS (SELECT 1 FROM billing_account_entries e WHERE e.tenant_id = p.tenant_id AND e.amount_kurus > 0
                   AND e.reason IN ('overpayment', 'unallocated', 'card') AND e.created_at <= p.paid_at))
    ORDER BY p.tenant_id, p.paid_at, p.id
), kept AS (
    SELECT f.* FROM first_payment f
    WHERE NOT EXISTS (SELECT 1 FROM billing_payments b JOIN card_payments c ON c.tenant_id = b.tenant_id AND c.id = b.card_payment_id
                      WHERE b.tenant_id = f.tenant_id AND b.proforma_id = f.id
                        AND c.refunded_kurus >= coalesce(c.collected_kurus, c.amount_kurus))
)
SELECT a.ft_source, a.ft_medium, a.ft_campaign, a.ft_gclid, a.ft_gbraid, a.ft_wbraid, a.ft_fbclid, a.ft_referrer, a.ft_at,
       a.lt_source, a.lt_medium, a.lt_campaign, a.lt_gclid, a.lt_gbraid, a.lt_wbraid, a.lt_fbclid, a.lt_referrer, a.lt_at,
       a.signup_at, a.marketing_consent, a.ga_sent_at,
       (k.tenant_id IS NOT NULL)::boolean AS has_paid,
       coalesce(k.paid_at, '1970-01-01T00:00:00Z')::timestamptz AS paid_at,
       coalesce(k.net_kurus, 0)::bigint AS net_kurus,
       coalesce(k.currency, '')::text AS currency
FROM tenant_attribution a
JOIN tenants t ON t.id = a.tenant_id
LEFT JOIN kept k ON k.tenant_id = a.tenant_id
WHERE a.verified_at IS NOT NULL AND t.status <> 'deleted' AND t.id <> @excluded
  AND ((a.signup_at >= @from_at AND a.signup_at < @to_at) OR (k.paid_at >= @from_at AND k.paid_at < @to_at))
ORDER BY a.signup_at, a.tenant_id;

-- name: ListPendingSignupEvents :many
-- Confirmed sign-ups whose sign_up event Google Analytics has not got yet.
SELECT a.tenant_id, a.ga_client_id, a.ga_session_id, a.marketing_consent, a.signup_at
FROM tenant_attribution a
WHERE a.ga_client_id IS NOT NULL AND a.ga_sent_at IS NULL AND a.verified_at IS NOT NULL AND a.signup_at > @since
ORDER BY a.signup_at
LIMIT @lim;

-- name: ClaimSignupEvent :execrows
UPDATE tenant_attribution SET ga_sent_at = now() WHERE tenant_id = @tenant_id AND ga_sent_at IS NULL AND ga_client_id IS NOT NULL;

-- name: ReleaseSignupEvent :exec
UPDATE tenant_attribution SET ga_sent_at = NULL WHERE tenant_id = @tenant_id;

-- name: ClearSignupEvent :exec
UPDATE tenant_attribution SET ga_client_id = NULL, ga_session_id = NULL WHERE tenant_id = @tenant_id;

-- name: ClearOldSignupEvents :exec
UPDATE tenant_attribution SET ga_client_id = NULL, ga_session_id = NULL WHERE ga_client_id IS NOT NULL AND signup_at <= @before;
