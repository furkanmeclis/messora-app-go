-- name: ListPlanRules :many
-- Modules as extensions (migration 00127): what one plan offers of each
-- extension with a row in the matrix (a missing row means the manifest's
-- default).
SELECT * FROM extension_plan_rules WHERE plan_key = @plan_key ORDER BY extension_key;

-- name: ListAllPlanRules :many
-- The whole matrix (cached by the entitlements provider for every company).
SELECT * FROM extension_plan_rules ORDER BY plan_key, extension_key;

-- name: UpsertPlanRule :one
-- The platform admin sets one cell of the matrix (platform role).
INSERT INTO extension_plan_rules (plan_key, extension_key, state, updated_by)
VALUES (@plan_key, @extension_key, @state, sqlc.narg(updated_by))
ON CONFLICT (plan_key, extension_key) DO UPDATE
SET state = EXCLUDED.state, updated_at = now(), updated_by = EXCLUDED.updated_by
RETURNING *;

-- name: ListRightsAt :many
-- The context company's extension rights valid at @at (the application
-- role): started, and not ended or permanent.
SELECT * FROM tenant_extension_rights
WHERE tenant_id = app_tenant_id() AND starts_at <= @at AND (ends_at IS NULL OR ends_at > @at)
ORDER BY extension_key, starts_at, id;

-- name: InsertRight :one
-- A right for the context company (platform role: billing, codes, the admin
-- panel). A second trial of the same extension violates
-- tenant_extension_rights_one_trial.
INSERT INTO tenant_extension_rights (extension_key, source, starts_at, ends_at, cancel_at_period_end, model, proforma_id,
                                     discount, note, created_by)
VALUES (@extension_key, @source, @starts_at, sqlc.narg(ends_at), @cancel_at_period_end, sqlc.narg(model),
        sqlc.narg(proforma_id), @discount, @note, sqlc.narg(created_by))
RETURNING *;

-- name: TrialUsed :one
-- Whether the context company ever had a trial of the extension (one per
-- company and extension, even after it ended).
SELECT EXISTS (
    SELECT 1 FROM tenant_extension_rights
    WHERE tenant_id = app_tenant_id() AND extension_key = @extension_key AND source = 'trial'
)::boolean AS used;

-- name: ListTriedExtensions :many
-- The extensions the context company ever had a trial of (the Market's
-- trial_available).
SELECT DISTINCT extension_key FROM tenant_extension_rights
WHERE tenant_id = app_tenant_id() AND source = 'trial'
ORDER BY extension_key;

-- name: ListLiveExtensionRequires :many
-- The newest live version of every extension with what the entitlements
-- need of its manifest: requires, plans (included/visible) and pricing
-- (each a JSON array or object, empty when absent), and the platform
-- admin's price model (the source of truth; '' without a settings row,
-- then the manifest's pricing decides).
SELECT DISTINCT ON (v.key) v.key, v.version, v.runtime,
       coalesce(nullif(v.manifest -> 'requires', 'null'::jsonb), '[]'::jsonb)::jsonb AS requires,
       coalesce(nullif(v.manifest -> 'plans', 'null'::jsonb), '{}'::jsonb)::jsonb    AS plans,
       coalesce(nullif(v.manifest -> 'pricing', 'null'::jsonb), '[]'::jsonb)::jsonb  AS pricing,
       coalesce(s.price_model, '')::text AS price_model
FROM extension_versions v
LEFT JOIN extension_settings s ON s.key = v.key
WHERE v.state = 'live'
ORDER BY v.key, v.published_at DESC, v.version DESC;

-- name: ListTenantExtensionStatuses :many
-- The context company's installed extensions and their status (the
-- entitlements provider: which extensions are active).
SELECT extension_key, status FROM extension_installations
WHERE tenant_id = app_tenant_id()
ORDER BY extension_key;

-- name: ListRightsNotEndedAt :many
-- The context company's rights that have not ended at @at: valid now or
-- starting later (the entitlements provider; a later start ends its
-- cache early).
SELECT * FROM tenant_extension_rights
WHERE tenant_id = app_tenant_id() AND (ends_at IS NULL OR ends_at > @at::timestamptz)
ORDER BY extension_key, starts_at, id;

-- name: ListGraceCandidates :many
-- Modules as extensions (spec §5.6): the companies on @plan_key with
-- @extension_key installed, with the end of their paid period and of
-- Messora's trial (platform role: a matrix edit takes the extension out of
-- the plan and gives each a grace right until its period ends).
SELECT t.id, t.subscription_status, t.trial_ends_at, s.period_end, s.grace_ends_at
FROM tenants t
JOIN extension_installations i ON i.tenant_id = t.id AND i.extension_key = @extension_key
LEFT JOIN subscriptions s ON s.tenant_id = t.id
WHERE t.plan_key = @plan_key AND t.deleted_at IS NULL
ORDER BY t.id;

-- name: ListRightsOfExtensionAt :many
-- Every company's rights to @extension_key valid at @at (platform role).
SELECT tenant_id, ends_at FROM tenant_extension_rights
WHERE extension_key = @extension_key AND starts_at <= @at AND (ends_at IS NULL OR ends_at > @at)
ORDER BY tenant_id, id;

-- name: LockPlanMatrix :exec
-- Serialises the matrix edits of one plan (the platform admin's editor):
-- the requirement check and the grace rights see the cells the other
-- edit committed.
SELECT pg_advisory_xact_lock(hashtextextended(concat('messora.plan_matrix:', @plan_key::text), 0));

-- name: ListPublicExtensions :many
-- The public plan catalogue (GET /plans): the newest live version of every
-- extension rolled out to every workspace, with its name per language
-- (language → text; the manifest's name key looked up in its locales),
-- main extension, and what decides its offer without a matrix row (as
-- ListLiveExtensionRequires). Add-ons only: content packs (kind content,
-- the ready automations) are left out of the website's table.
SELECT DISTINCT ON (v.key) v.key,
       coalesce((SELECT jsonb_object_agg(l.key, l.value -> (v.manifest ->> 'name'))
                 FROM jsonb_each(v.locales) l
                 WHERE jsonb_typeof(l.value -> (v.manifest ->> 'name')) = 'string'), '{}'::jsonb)::jsonb AS names,
       coalesce(v.manifest ->> 'package', '')::text AS package,
       coalesce(nullif(v.manifest -> 'plans', 'null'::jsonb), '{}'::jsonb)::jsonb    AS plans,
       coalesce(nullif(v.manifest -> 'pricing', 'null'::jsonb), '[]'::jsonb)::jsonb  AS pricing,
       coalesce(s.price_model, '')::text AS price_model
FROM extension_versions v
LEFT JOIN extension_settings s ON s.key = v.key
WHERE v.state = 'live' AND v.kind <> 'content' AND coalesce(s.rollout, 'all') = 'all'
ORDER BY v.key, v.published_at DESC, v.version DESC;

-- name: ListTenantRightsPlatform :many
-- Every right of one company, newest first (platform role: the admin
-- panel's company page).
SELECT * FROM tenant_extension_rights
WHERE tenant_id = @tenant_id
ORDER BY created_at DESC, id DESC
LIMIT 200;

-- name: EndAdminRight :one
-- Ends a running right the platform admin gave the context company (the
-- platform role scoped to it); the row stays as history.
UPDATE tenant_extension_rights
SET ends_at = greatest(@at::timestamptz, starts_at + interval '1 millisecond')
WHERE id = @id AND tenant_id = app_tenant_id() AND source = 'admin' AND (ends_at IS NULL OR ends_at > @at::timestamptz)
RETURNING *;
