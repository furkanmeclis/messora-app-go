-- name: GetExtensionVersion :one
-- The Messora Market (migration 00098, docs/EXTENSIONS.md): one published
-- version of an extension.
SELECT * FROM extension_versions WHERE key = @key AND version = @version;

-- name: InsertExtensionVersion :exec
-- The messora-extensions service publishes a registry folder (platform role).
INSERT INTO extension_versions (key, version, kind, runtime, categories, content_hash, manifest, privacy, privacy_version,
                                content, locales, guides, icon, state)
VALUES (@key, @version, @kind, @runtime, @categories::text[], @content_hash, @manifest, @privacy, @privacy_version,
        @content, @locales, @guides, @icon, @state);

-- name: EnsureExtensionSettings :exec
-- The first published version of an extension seeds its settings: the
-- manifest's price model, trial length and rollout (workspaces: only those
-- the platform admin names, none at first). From then on the platform
-- admin's price is the source of truth (migration 00129) and a later
-- version's manifest changes nothing.
INSERT INTO extension_settings (key, price_model, trial_days, rollout) VALUES (@key, @price_model, @trial_days, @rollout)
ON CONFLICT (key) DO NOTHING;

-- name: ListExtensionVersions :many
-- Every published version, newest first per extension (the admin panel).
SELECT * FROM extension_versions ORDER BY key, published_at DESC;

-- name: ListLiveExtensionVersions :many
-- The versions in the market; the workspace sees the newest one its rollout
-- includes.
SELECT * FROM extension_versions WHERE state = 'live' ORDER BY key, published_at DESC;

-- name: ListLiveExtensionKeys :many
-- The same versions in the same order, without their texts: the search asks
-- at every keystroke. visible_plans is the manifest's plans.visible.
SELECT key, version, content_hash, categories,
       coalesce(nullif(manifest #> '{plans,visible}', 'null'::jsonb), '[]'::jsonb)::jsonb AS visible_plans
FROM extension_versions WHERE state = 'live' ORDER BY key, published_at DESC;

-- name: ListExtensionSettings :many
SELECT * FROM extension_settings ORDER BY key;

-- name: GetExtensionSettings :one
SELECT * FROM extension_settings WHERE key = @key;

-- name: SetExtensionVersionState :one
UPDATE extension_versions SET state = @state, state_changed_at = now(), state_changed_by = sqlc.narg(changed_by)
WHERE key = @key AND version = @version
RETURNING *;

-- name: PromoteExtensionVersion :execrows
-- A built-in version stored as a draft that no admin ever touched goes
-- live (messora migrate). An admin's draft or disabled stays: the guard
-- is in the statement, so a concurrent admin change wins.
UPDATE extension_versions SET state = 'live', state_changed_at = now()
WHERE key = @key AND version = @version AND state = 'draft' AND state_changed_at IS NULL;

-- name: UpdateExtensionSettings :one
-- The platform admin's settings, prices (US cents, migration 00129) and
-- trial length of an extension.
UPDATE extension_settings
SET featured = @featured, rollout = @rollout, workspace_ids = @workspace_ids::uuid[],
    price_model = @price_model, price_month_cents = sqlc.narg(price_month_cents), price_year_cents = sqlc.narg(price_year_cents),
    price_once_cents = sqlc.narg(price_once_cents), trial_days = @trial_days,
    updated_at = now(), updated_by = sqlc.narg(updated_by)
WHERE key = @key
RETURNING *;

-- name: CountExtensionInstallations :many
-- Installations per version in every workspace (platform role, read-only
-- policy).
SELECT extension_key, version, count(*)::bigint AS installs FROM extension_installations GROUP BY extension_key, version;

-- name: ExtensionRolloutTenants :many
SELECT id, name FROM tenants WHERE id = ANY (@ids::uuid[]) ORDER BY name;

-- name: ListExtensionInstallations :many
SELECT * FROM extension_installations ORDER BY installed_at DESC, id DESC;

-- name: ListInstalledExtensionRequires :many
-- What each installed extension's installed version requires (the
-- manifest's requires, a JSON array; [] when absent): removing a main
-- extension is refused while one of them names it.
SELECT i.extension_key, i.version,
       coalesce(nullif(v.manifest -> 'requires', 'null'::jsonb), '[]'::jsonb)::jsonb AS requires
FROM extension_installations i
JOIN extension_versions v ON v.key = i.extension_key AND v.version = i.version
ORDER BY i.extension_key;

-- name: GetExtensionInstallation :one
SELECT * FROM extension_installations WHERE extension_key = @extension_key;

-- name: InsertExtensionInstallation :one
INSERT INTO extension_installations (extension_key, version, language, installed_by)
VALUES (@extension_key, @version, @language, sqlc.narg(installed_by))
RETURNING *;

-- name: UpdateExtensionInstallationSettings :one
-- An installation's settings (the manifest's settings, values only); its
-- state, version and everything else stay.
UPDATE extension_installations SET settings = @settings, updated_at = now() WHERE id = @id
RETURNING *;

-- name: DeleteExtensionInstallation :execrows
DELETE FROM extension_installations WHERE id = @id;

-- name: InsertExtensionInstalledItem :exec
INSERT INTO extension_installed_items (installation_id, kind, item_key, item_id, name, created, fingerprint)
VALUES (@installation_id, @kind, @item_key, @item_id, @name, @created, @fingerprint);

-- name: ListExtensionInstalledItems :many
SELECT * FROM extension_installed_items WHERE installation_id = @installation_id ORDER BY id;

-- name: InsertExtensionConsent :exec
INSERT INTO extension_consents (extension_key, version, privacy_version, language, text_hash, user_id, ip, user_agent)
VALUES (@extension_key, @version, @privacy_version, @language, @text_hash, sqlc.narg(user_id), sqlc.narg(ip), @user_agent);

-- name: FindTagByName :one
-- Items of a content pack reuse a workspace's own tag, group or segment of
-- the same name (names are unique regardless of case).
SELECT * FROM tags WHERE lower(name) = lower(@name);

-- name: FindContactGroupByName :one
SELECT * FROM contact_groups WHERE lower(name) = lower(@name);

-- name: FindSegmentByName :one
SELECT * FROM segments WHERE lower(name) = lower(@name);

-- name: CountTagContacts :one
SELECT count(*) FROM contact_tags WHERE tag_id = @tag_id;

-- name: CountGroupMembers :one
SELECT count(*) FROM contact_group_members WHERE group_id = @group_id;

-- name: CountCampaignsWithSegment :one
SELECT count(*) FROM campaigns WHERE audience ->> 'segment_id' = @segment_id::text;

-- name: CountAutomationRuns :one
SELECT count(*) FROM automation_runs WHERE automation_id = @automation_id;

-- name: UpdateExtensionInstalledItem :exec
-- A restored item: the row it is now, its name and the fingerprint of its
-- restored state.
UPDATE extension_installed_items SET item_id = @item_id, name = @name, created = @created, fingerprint = @fingerprint
WHERE id = @id;

-- name: ListPackMetaTemplates :many
-- Meta templates of a pack's draft: its name, any account, its language or
-- a regional variant of it (en, en_US).
SELECT * FROM message_templates
WHERE name = @name AND (language = @language::text OR language LIKE @language::text || '\_%')
ORDER BY language, account_id;

-- name: FindPackTemplateDraft :one
-- A template draft an earlier installation of the same pack left behind.
SELECT d.* FROM template_drafts d
WHERE d.source = @source AND d.name = @name AND d.language = @language
  AND NOT EXISTS (SELECT 1 FROM extension_installed_items i WHERE i.kind = 'template_draft' AND i.item_id = d.id)
ORDER BY d.created_at LIMIT 1;

-- name: FindPackAutomation :one
-- An automation an earlier installation of the same pack left behind: the
-- same name and trigger type, not linked to another installation.
SELECT a.* FROM automations a
WHERE a.name = @name AND a.trigger_type = @trigger_type
  AND NOT EXISTS (SELECT 1 FROM extension_installed_items i WHERE i.kind = 'automation' AND i.item_id = a.id)
ORDER BY a.created_at LIMIT 1;

-- name: UpdateTemplateDraftContent :one
-- A restored draft gets the pack's name, category and components again.
UPDATE template_drafts SET name = @name, language = @language, category = @category, components = @components, updated_at = now()
WHERE id = @id
RETURNING *;
