-- Sign-up attribution (Phase 18 P13, migration 00038). Platform role only:
-- written by the sign-up, read by the platform admin panel.

-- name: InsertTenantAttribution :exec
INSERT INTO tenant_attribution (
    tenant_id,
    ft_source, ft_medium, ft_campaign, ft_term, ft_content,
    ft_gclid, ft_gbraid, ft_wbraid, ft_fbclid, ft_landing_page, ft_referrer, ft_at,
    lt_source, lt_medium, lt_campaign, lt_term, lt_content,
    lt_gclid, lt_gbraid, lt_wbraid, lt_fbclid, lt_landing_page, lt_referrer, lt_at,
    signup_at
) VALUES (
    @tenant_id,
    sqlc.narg(ft_source), sqlc.narg(ft_medium), sqlc.narg(ft_campaign), sqlc.narg(ft_term), sqlc.narg(ft_content),
    sqlc.narg(ft_gclid), sqlc.narg(ft_gbraid), sqlc.narg(ft_wbraid), sqlc.narg(ft_fbclid), sqlc.narg(ft_landing_page), sqlc.narg(ft_referrer), sqlc.narg(ft_at),
    sqlc.narg(lt_source), sqlc.narg(lt_medium), sqlc.narg(lt_campaign), sqlc.narg(lt_term), sqlc.narg(lt_content),
    sqlc.narg(lt_gclid), sqlc.narg(lt_gbraid), sqlc.narg(lt_wbraid), sqlc.narg(lt_fbclid), sqlc.narg(lt_landing_page), sqlc.narg(lt_referrer), sqlc.narg(lt_at),
    @signup_at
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
