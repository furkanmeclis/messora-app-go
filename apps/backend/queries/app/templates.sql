-- ── Template tags ───────────────────────────────────────────────────────────

-- name: ListTemplateTags :many
-- With how many templates (names on an account) carry each.
SELECT sqlc.embed(t), (SELECT count(*) FROM template_tag_links l WHERE l.tag_id = t.id AND EXISTS (
    SELECT 1 FROM message_templates m WHERE m.account_id = l.account_id AND m.name = l.template_name)) AS template_count
FROM template_tags t ORDER BY lower(t.name), t.id;

-- name: CountTemplateTags :one
SELECT count(*) FROM template_tags;

-- name: FindTemplateTagByName :one
-- Tags are matched without regard to case and accents (fold_text).
SELECT * FROM template_tags WHERE fold_text(name) = fold_text(@name::text)
ORDER BY lower(name) = lower(@name::text) DESC, id LIMIT 1;

-- name: InsertTemplateTag :one
INSERT INTO template_tags (name, color, created_by) VALUES (@name, @color, sqlc.narg(created_by))
ON CONFLICT (tenant_id, lower(name)) DO UPDATE SET name = template_tags.name
RETURNING *;

-- name: UpdateTemplateTag :one
UPDATE template_tags SET name = coalesce(sqlc.narg(name), name), color = coalesce(sqlc.narg(color), color)
WHERE id = @id RETURNING *;

-- name: DeleteTemplateTag :one
DELETE FROM template_tags WHERE id = @id RETURNING *;

-- name: CountTemplateTagsAmong :one
SELECT count(*) FROM template_tags WHERE id = ANY(@ids::uuid[]);

-- name: TemplateTagLinks :many
-- Every tag of every template, or of one name on one account.
SELECT l.account_id, l.template_name, t.id, t.name, t.color
FROM template_tag_links l JOIN template_tags t ON t.id = l.tag_id
WHERE (sqlc.narg(account_id)::uuid IS NULL OR l.account_id = sqlc.narg(account_id)::uuid)
  AND (sqlc.narg(template_name)::text IS NULL OR l.template_name = sqlc.narg(template_name)::text)
ORDER BY lower(t.name), t.id;

-- name: RemoveTemplateTagLinks :exec
-- Those not in @keep (every one with an empty list).
DELETE FROM template_tag_links
WHERE account_id = @account_id AND template_name = @template_name AND NOT (tag_id = ANY(@keep::uuid[]));

-- name: AddTemplateTagLinks :exec
INSERT INTO template_tag_links (account_id, template_name, tag_id)
SELECT @account_id, @template_name, unnest(@tag_ids::uuid[])
ON CONFLICT DO NOTHING;

-- name: CountTemplateLanguages :one
SELECT count(*) FROM message_templates WHERE account_id = @account_id AND name = @name;

-- ── Editing a submitted template ────────────────────────────────────────────

-- name: InsertTemplateEdit :one
INSERT INTO template_edits (account_id, template_id, meta_template_id, template_name, language, status_before,
                            category_from, category_to, changed, previous_components, submitted_by)
VALUES (@account_id, @template_id, @meta_template_id, @template_name, @language, @status_before,
        @category_from, @category_to, @changed::text[], @previous_components, sqlc.narg(submitted_by))
RETURNING id;

-- name: DeleteTemplateEdit :exec
DELETE FROM template_edits WHERE id = @id;

-- name: SetTemplateEditSubmitted :exec
UPDATE template_edits SET state = 'submitted' WHERE id = @id;

-- name: ApprovedTemplateEdits :many
-- When an approved template was edited in the last 30 days, newest first
-- (Meta's limits).
SELECT created_at FROM template_edits
WHERE account_id = @account_id AND template_name = @template_name AND language = @language
  AND meta_template_id = @meta_template_id AND status_before = 'APPROVED'
  AND created_at > now() - interval '30 days'
ORDER BY created_at DESC;

-- ── The detail page ─────────────────────────────────────────────────────────

-- name: TemplateEvents :many
-- Status, quality and category changes, newest first.
SELECT e.id, e.kind, e.payload, e.occurred_at FROM whatsapp_account_events e
WHERE e.account_id = @account_id AND e.kind IN ('template_change', 'template_category')
  AND e.payload->>'template' = @template_name::text AND e.payload->>'language' = @language::text
ORDER BY e.occurred_at DESC, e.id DESC LIMIT @lim;

-- name: ListTemplateEdits :many
SELECT e.id, e.status_before, e.category_from, e.category_to, e.changed, e.created_at, e.submitted_by,
       coalesce(u.name, '')::text AS submitted_by_name
FROM template_edits e LEFT JOIN users u ON u.id = e.submitted_by
WHERE e.account_id = @account_id AND e.template_name = @template_name AND e.language = @language AND e.state = 'submitted'
ORDER BY e.created_at DESC, e.id DESC LIMIT @lim;

-- name: TemplateCampaigns :many
-- Campaigns that use the template, those that still send first.
SELECT c.id, c.name, c.status, c.created_at FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id
WHERE p.account_id = @account_id AND c.template_name = @template_name AND c.template_language = @language
ORDER BY c.status IN ('scheduled', 'preparing', 'running', 'paused', 'paused_limit') DESC, c.created_at DESC, c.id DESC
LIMIT @lim;

-- name: CountTemplateCampaigns :one
SELECT count(*) FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id
WHERE p.account_id = @account_id AND c.template_name = @template_name AND c.template_language = @language;

-- name: TemplateActiveCampaigns :many
-- Campaigns that would send the template after an edit: it is refused.
SELECT c.id, c.name, c.status FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id
WHERE p.account_id = @account_id AND c.template_name = @template_name AND c.template_language = @language
  AND c.status IN ('scheduled', 'preparing', 'running', 'paused', 'paused_limit')
ORDER BY c.created_at DESC, c.id DESC LIMIT 20;

-- name: AutomationsMentioning :many
-- Automations whose steps have @template_name somewhere; the caller reads
-- the steps.
SELECT id, name, active, steps FROM automations
WHERE position(to_jsonb(@template_name::text)::text IN steps::text) > 0
ORDER BY active DESC, lower(name), id LIMIT 500;

-- name: TemplateOffers :many
SELECT id, title, ends_at FROM offers WHERE template_id = @template_id ORDER BY ends_at DESC, id DESC LIMIT 50;

-- name: TemplateUsedByCustomers :one
-- Whether a provider set a price or a company name for sending it for
-- their customers (docs/PARTNERS.md).
SELECT (EXISTS (SELECT 1 FROM partner_template_costs c WHERE c.template_name = @template_name AND c.language IN ('', @language::text))
    OR EXISTS (SELECT 1 FROM partner_template_settings s WHERE s.template_name = @template_name))::bool;

-- name: TemplateCampaignFigures :one
-- Recipients of campaigns whose message was sent in the period; replied is
-- within the campaign's attribution window.
SELECT count(*) FILTER (WHERE r.sent_at IS NOT NULL)::bigint AS sent,
       count(*) FILTER (WHERE r.delivered_at IS NOT NULL OR r.read_at IS NOT NULL)::bigint AS delivered,
       count(*) FILTER (WHERE r.read_at IS NOT NULL)::bigint AS read,
       count(*) FILTER (WHERE r.replied_at IS NOT NULL)::bigint AS replied,
       count(*) FILTER (WHERE r.failed_at IS NOT NULL)::bigint AS failed
FROM campaign_recipients r
WHERE r.campaign_id IN (SELECT c.id FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id
        WHERE p.account_id = @account_id AND c.template_name = @template_name AND c.template_language = @language)
  AND coalesce(r.sent_at, r.failed_at) >= @from_at AND coalesce(r.sent_at, r.failed_at) < @to_at;

-- name: TemplateMessageFigures :one
-- The same for messages sent outside campaigns (inbox, API, automations);
-- replied is a message of the customer within 72 hours.
SELECT count(*) FILTER (WHERE m.sent_at IS NOT NULL)::bigint AS sent,
       count(*) FILTER (WHERE m.delivered_at IS NOT NULL OR m.read_at IS NOT NULL)::bigint AS delivered,
       count(*) FILTER (WHERE m.read_at IS NOT NULL)::bigint AS read,
       count(*) FILTER (WHERE m.sent_at IS NOT NULL AND EXISTS (SELECT 1 FROM messages i
           WHERE i.contact_id = m.contact_id AND i.phone_number_id = m.phone_number_id AND i.id > m.id
             AND i.direction = 'inbound' AND i.source <> 'history' AND i.type NOT IN ('unsupported', 'system')
             AND i.created_at <= m.sent_at + interval '72 hours'))::bigint AS replied,
       count(*) FILTER (WHERE m.failed_at IS NOT NULL)::bigint AS failed
FROM messages m
WHERE m.tenant_id = app_tenant_id() AND m.campaign_id IS NULL AND m.template_snapshot IS NOT NULL
  AND m.created_at >= @from_at AND m.created_at < @to_at AND m.direction = 'outbound'
  AND m.template_snapshot->>'name' = @template_name::text AND m.template_snapshot->>'language' = @language::text
  AND m.phone_number_id IN (SELECT p.id FROM phone_numbers p WHERE p.account_id = @account_id);

-- ── The library files behind templates ──────────────────────────────────────

-- name: ListTemplateFiles :many
-- The files the viewer sees, of one template or of all.
SELECT f.account_id, f.template_name, f.language, f.slot, a.id AS asset_id, a.kind, a.name
FROM template_files f JOIN media_assets a ON a.id = f.asset_id
WHERE (a.visibility = 'team' OR a.owner_id = @viewer::uuid)
  AND (sqlc.narg(account_id)::uuid IS NULL OR f.account_id = sqlc.narg(account_id)::uuid)
  AND (sqlc.narg(template_name)::text IS NULL OR f.template_name = sqlc.narg(template_name)::text)
ORDER BY f.account_id, f.template_name, f.language, f.slot;

-- name: AccountTemplateFiles :many
SELECT * FROM template_files WHERE account_id = @account_id ORDER BY template_name, language, slot;

-- name: PutTemplateFile :exec
INSERT INTO template_files (account_id, template_name, language, slot, asset_id, source, meta_path)
VALUES (@account_id, @template_name, @language, @slot, sqlc.narg(asset_id), @source, @meta_path)
ON CONFLICT (tenant_id, account_id, template_name, language, slot) DO UPDATE
SET asset_id = EXCLUDED.asset_id, source = EXCLUDED.source, meta_path = EXCLUDED.meta_path, checked_at = now();

-- name: SetTemplateFilePath :exec
UPDATE template_files SET meta_path = @meta_path
WHERE account_id = @account_id AND template_name = @template_name AND language = @language AND slot = @slot;

-- name: DeleteTemplateFiles :exec
DELETE FROM template_files WHERE account_id = @account_id AND template_name = @template_name AND language = @language;

-- name: PutTemplateSampleFile :exec
INSERT INTO template_sample_files (handle_hash, asset_id) VALUES (@handle_hash, @asset_id)
ON CONFLICT (tenant_id, handle_hash) DO UPDATE SET asset_id = EXCLUDED.asset_id, created_at = now();

-- name: DeleteOldTemplateSampleFiles :exec
DELETE FROM template_sample_files WHERE created_at < now() - interval '180 days';

-- name: TemplateSampleFile :one
SELECT asset_id FROM template_sample_files WHERE handle_hash = @handle_hash;

-- name: LastCampaignParams :one
-- What the last campaign with the template that chose library files sent.
SELECT c.template_params FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id
WHERE p.account_id = @account_id AND c.template_name = @template_name AND c.template_language = @language
  AND c.template_params::text LIKE '%asset_id%'
ORDER BY c.created_at DESC, c.id DESC LIMIT 1;

-- ── When templates were last used ───────────────────────────────────────────

-- name: TemplateCampaignUse :many
SELECT p.account_id, c.template_name, c.template_language, max(c.started_at)::timestamptz AS used_at
FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id
WHERE c.started_at IS NOT NULL
GROUP BY p.account_id, c.template_name, c.template_language;

-- name: TemplateMessageUse :many
-- Template messages sent outside campaigns since @since.
SELECT p.account_id, (m.template_snapshot->>'name')::text AS template_name, (m.template_snapshot->>'language')::text AS template_language,
       max(m.created_at)::timestamptz AS used_at
FROM messages m JOIN phone_numbers p ON p.id = m.phone_number_id
WHERE m.tenant_id = app_tenant_id() AND m.campaign_id IS NULL AND m.template_snapshot IS NOT NULL
  AND m.created_at >= @since AND m.direction = 'outbound'
  AND m.template_snapshot->>'name' IS NOT NULL AND m.template_snapshot->>'language' IS NOT NULL
GROUP BY 1, 2, 3;

-- name: TemplateUseCountedAt :one
-- Up to when every active account's template messages are counted.
SELECT coalesce(min(coalesce(template_use_counted_at, 'epoch')), 'epoch')::timestamptz AS counted_at FROM whatsapp_accounts
WHERE EXISTS (SELECT 1 FROM message_templates t WHERE t.account_id = whatsapp_accounts.id);

-- name: SetTemplateUsed :exec
UPDATE message_templates SET last_used_at = @used_at
WHERE account_id = @account_id AND name = @name AND language = @language AND (last_used_at IS NULL OR last_used_at < @used_at);

-- name: SetTemplateUseCounted :exec
UPDATE whatsapp_accounts SET template_use_counted_at = @counted_at WHERE id = @id;

-- name: AccountTemplateUseCountedAt :one
SELECT template_use_counted_at FROM whatsapp_accounts WHERE id = @id;
