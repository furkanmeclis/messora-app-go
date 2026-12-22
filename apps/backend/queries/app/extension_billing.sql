-- Modules as extensions, Stage 2 (docs/superpowers/specs/2026-12-13-
-- modules-as-extensions-design.md §5.4–5.6): buying extensions. Billing
-- writes as the platform role scoped to one company (app.tenant_id).

-- name: GetExtensionBilling :one
-- An extension as billing sells it to a company on @plan_key: the platform
-- admin's price (US cents), the newest live version's name and locales
-- (the proforma line's texts), plans (the offer without a matrix row) and
-- requires, the plan's matrix cell ('': none, the manifest's default) and
-- the context company's plan_overrides (its feature switches).
SELECT s.key, s.price_model, s.price_month_cents, s.price_year_cents, s.price_once_cents,
       v.locales, coalesce(v.manifest ->> 'name', '')::text AS name_key,
       coalesce(nullif(v.manifest -> 'plans', 'null'::jsonb), '{}'::jsonb)::jsonb AS plans,
       coalesce(nullif(v.manifest -> 'pricing', 'null'::jsonb), '[]'::jsonb)::jsonb AS pricing,
       coalesce(nullif(v.manifest -> 'requires', 'null'::jsonb), '[]'::jsonb)::jsonb AS requires,
       coalesce((SELECT t.plan_overrides FROM tenants t WHERE t.id = app_tenant_id()), '{}'::jsonb)::jsonb AS overrides,
       coalesce((SELECT r.state FROM extension_plan_rules r WHERE r.plan_key = @plan_key::text AND r.extension_key = s.key), '')::text AS rule_state
FROM extension_settings s
JOIN (
    SELECT DISTINCT ON (key) key, locales, manifest
    FROM extension_versions
    WHERE state = 'live'
    ORDER BY key, published_at DESC, version DESC
) v ON v.key = s.key
WHERE s.key = @key;

-- name: ListBoughtRightsAt :many
-- The context company's bought rights (source purchase) valid at @at.
SELECT * FROM tenant_extension_rights
WHERE tenant_id = app_tenant_id() AND source = 'purchase' AND starts_at <= @at AND (ends_at IS NULL OR ends_at > @at)
ORDER BY extension_key, starts_at, id;

-- name: ListRenewingRights :many
-- The context company's bought subscriptions that run to @period_end and
-- are not cancelled: each is a line of the renewal of the period after.
SELECT * FROM tenant_extension_rights
WHERE tenant_id = app_tenant_id() AND source = 'purchase' AND model = 'subscription' AND NOT cancel_at_period_end
  AND starts_at < @period_end AND ends_at >= @period_end
ORDER BY extension_key, id;

-- name: ExtendBoughtRights :execrows
-- Paying the period after @from (or entering the grace after it) extends
-- the context company's bought subscriptions of @keys that reach @from to
-- @to.
UPDATE tenant_extension_rights SET ends_at = @to_at
WHERE tenant_id = app_tenant_id() AND source = 'purchase' AND model = 'subscription' AND extension_key = ANY(@keys::text[])
  AND starts_at <= @from_at AND ends_at >= @from_at AND ends_at < @to_at;

-- name: ExtendRenewingRights :execrows
-- A renewal unpaid at the period's end (past due): the bought
-- subscriptions not cancelled that end at @from run on to the grace's end.
UPDATE tenant_extension_rights SET ends_at = @to_at
WHERE tenant_id = app_tenant_id() AND source = 'purchase' AND model = 'subscription' AND NOT cancel_at_period_end
  AND ends_at = @from_at AND ends_at < @to_at;

-- name: MoveRenewingRights :execrows
-- The period's end moved forward (a period_extension reward, the admin's
-- extend_days or comp_months): the bought subscriptions not cancelled
-- that end at one of @ends (the old period end, the grace's end) move to
-- @to_at with the period.
UPDATE tenant_extension_rights SET ends_at = @to_at
WHERE tenant_id = app_tenant_id() AND source = 'purchase' AND model = 'subscription' AND NOT cancel_at_period_end
  AND ends_at = ANY(@ends::timestamptz[]) AND ends_at < @to_at;

-- name: SetBoughtRightCancel :execrows
-- The company cancels (or keeps) the renewal of a bought subscription
-- valid at @at.
UPDATE tenant_extension_rights SET cancel_at_period_end = @cancel
WHERE tenant_id = app_tenant_id() AND source = 'purchase' AND model = 'subscription' AND extension_key = @extension_key
  AND starts_at <= @at AND ends_at > @at;

-- name: EndRightAt :exec
-- A bought subscription ends at @at (an upgrade to a plan that includes
-- it: the unused days became account credit).
UPDATE tenant_extension_rights SET ends_at = greatest(@at::timestamptz, starts_at + interval '1 second')
WHERE tenant_id = app_tenant_id() AND id = @id;

-- name: SetPendingExtensions :exec
-- Extensions bought without a paid period: lines of the next plan proforma.
UPDATE subscriptions SET pending_extensions = @keys::text[], updated_at = now() WHERE tenant_id = app_tenant_id();

-- name: ListOpenExtensionProformas :many
-- The context company's open proformas of kind extension for @extension_key.
SELECT * FROM proformas
WHERE tenant_id = app_tenant_id() AND kind = 'extension' AND status IN ('open', 'partially_paid')
  AND lines @> jsonb_build_array(jsonb_build_object('extension', @extension_key::text))
ORDER BY created_at;

-- name: ExtensionKnown :one
-- Whether @key is an extension with settings (an extension benefit names
-- one).
SELECT EXISTS (SELECT 1 FROM extension_settings WHERE key = @key)::boolean AS known;

-- name: GetExtensionTrialDays :one
-- The platform admin's trial length of @key (0: no trial).
SELECT trial_days FROM extension_settings WHERE key = @key;

-- name: InsertExtensionDiscount :one
-- A discount on the context company's extension line (a code's or a
-- referral reward's benefit; platform role).
INSERT INTO tenant_extension_discounts (extension_key, percent_bp, amount_cents, source, starts_at, ends_at, note)
VALUES (@extension_key, sqlc.narg(percent_bp), sqlc.narg(amount_cents), @source, @starts_at, sqlc.narg(ends_at), @note)
RETURNING *;

-- name: GetExtensionDiscountAt :one
-- The context company's newest discount on @extension_key running at @at.
SELECT * FROM tenant_extension_discounts
WHERE tenant_id = app_tenant_id() AND extension_key = @extension_key AND starts_at <= @at AND (ends_at IS NULL OR ends_at > @at)
ORDER BY created_at DESC, id DESC
LIMIT 1;

-- name: ListPlanGraceEnding :many
-- The context company's grace rights of a matrix edit (note "plan …") that
-- end after @from_at and by @to_at: the extension pauses then unless
-- something else gives it.
SELECT * FROM tenant_extension_rights
WHERE tenant_id = app_tenant_id() AND source = 'grace' AND note LIKE 'plan %'
  AND ends_at > @from_at AND ends_at <= @to_at
ORDER BY ends_at, extension_key;
