-- Contact listing with filters and segments is built in Go (contacts/list.go)
-- because segment conditions are dynamic; everything else lives here.

-- name: InsertContact :one
INSERT INTO contacts (phone_e164, name, email, var1, var2, var3, var4, var5, attributes, source)
VALUES (@phone_e164::text, @name, sqlc.narg(email), sqlc.narg(var1), sqlc.narg(var2), sqlc.narg(var3), sqlc.narg(var4),
        sqlc.narg(var5), @attributes, @source)
RETURNING *;

-- name: UpdateContact :one
UPDATE contacts SET
    name       = coalesce(sqlc.narg(name), name),
    email      = CASE WHEN @set_email::boolean THEN sqlc.narg(email) ELSE email END,
    var1       = CASE WHEN @set_var1::boolean THEN sqlc.narg(var1) ELSE var1 END,
    var2       = CASE WHEN @set_var2::boolean THEN sqlc.narg(var2) ELSE var2 END,
    var3       = CASE WHEN @set_var3::boolean THEN sqlc.narg(var3) ELSE var3 END,
    var4       = CASE WHEN @set_var4::boolean THEN sqlc.narg(var4) ELSE var4 END,
    var5       = CASE WHEN @set_var5::boolean THEN sqlc.narg(var5) ELSE var5 END,
    attributes = coalesce(sqlc.narg(attributes), attributes),
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: DeleteContact :execrows
DELETE FROM contacts WHERE id = @id;

-- ── Trash ───────────────────────────────────────────────────────────────────
-- Contacts in the trash are hidden from every query (policy trash, migration
-- 00265) but those of a transaction that called ShowTrash.

-- name: ShowTrash :exec
SELECT set_config('app.trash', CASE WHEN @visible::bool THEN 'on' ELSE 'off' END, true);

-- name: TrashContacts :many
UPDATE contacts SET deleted_at = now(), deleted_by = sqlc.narg(deleted_by), updated_at = now()
WHERE id = ANY (@ids::uuid[]) AND deleted_at IS NULL
RETURNING id;

-- name: TrashConversationsOf :many
UPDATE conversations SET trashed_at = now() WHERE contact_id = ANY (@contact_ids::uuid[]) AND trashed_at IS NULL
RETURNING id;

-- name: TrashTicketsOf :many
UPDATE tickets SET trashed_at = now() WHERE contact_id = ANY (@contact_ids::uuid[]) AND trashed_at IS NULL
RETURNING id;

-- name: StopSLAClocksOf :exec
-- Nobody is late for what is in the trash.
UPDATE sla_clocks SET state = 'stopped', running_since = NULL, due_at = NULL
WHERE state IN ('running', 'paused') AND subject_id = ANY (@subject_ids::uuid[]) AND subject_kind IN ('conversation', 'ticket');

-- name: CancelRunsOfContacts :execrows
UPDATE automation_runs SET status = 'cancelled', finished_at = now(), updated_at = now(), resume_at = NULL
WHERE contact_id = ANY (@contact_ids::uuid[]) AND status IN ('queued', 'running', 'waiting');

-- name: RestoreContacts :many
UPDATE contacts SET deleted_at = NULL, deleted_by = NULL, updated_at = now()
WHERE id = ANY (@ids::uuid[]) AND deleted_at IS NOT NULL
RETURNING id;

-- name: RestoreConversationsOf :exec
UPDATE conversations SET trashed_at = NULL, updated_at = now() WHERE contact_id = ANY (@contact_ids::uuid[]) AND trashed_at IS NOT NULL;

-- name: RestoreTicketsOf :exec
UPDATE tickets SET trashed_at = NULL, updated_at = now() WHERE contact_id = ANY (@contact_ids::uuid[]) AND trashed_at IS NOT NULL;

-- name: LockTrashedContacts :many
SELECT * FROM contacts WHERE id = ANY (@ids::uuid[]) AND deleted_at IS NOT NULL ORDER BY id FOR UPDATE;

-- name: TrashedContactIDsByPhone :many
SELECT id FROM contacts WHERE phone_e164 = ANY (@phones::text[]) AND deleted_at IS NOT NULL ORDER BY id FOR UPDATE;

-- name: ListTrashedContacts :many
SELECT c.id, coalesce(c.phone_e164, '')::text AS phone_e164, contact_wa_username(c.id)::text AS wa_username, c.name, c.profile_name,
    c.deleted_at::timestamptz AS deleted_at, c.deleted_by, u.name AS deleted_by_name
FROM contacts c LEFT JOIN users u ON u.id = c.deleted_by
WHERE c.deleted_at IS NOT NULL
  AND (sqlc.narg(q)::text IS NULL OR fold_text(c.name) LIKE fold_text(sqlc.narg(q)::text) OR fold_text(c.profile_name) LIKE fold_text(sqlc.narg(q)::text)
       OR c.phone_e164 LIKE sqlc.narg(phone_q)::text)
ORDER BY c.deleted_at DESC, c.id DESC
LIMIT @lim OFFSET @off;

-- name: CountTrashedContacts :one
SELECT count(*) FROM contacts c
WHERE c.deleted_at IS NOT NULL
  AND (sqlc.narg(q)::text IS NULL OR fold_text(c.name) LIKE fold_text(sqlc.narg(q)::text) OR fold_text(c.profile_name) LIKE fold_text(sqlc.narg(q)::text)
       OR c.phone_e164 LIKE sqlc.narg(phone_q)::text);

-- name: ExpiredTrash :many
-- Contacts whose time in the trash is over, oldest first.
SELECT id FROM contacts WHERE deleted_at IS NOT NULL AND deleted_at < @before::timestamptz
ORDER BY deleted_at, id LIMIT @lim FOR UPDATE SKIP LOCKED;

-- name: KeepErasedOptOuts :exec
-- What contacts about to be erased had refused stays, without the number
-- (migration 00279). Contacts taken over from a phone refused nothing.
INSERT INTO erased_opt_outs (phone_digest, marketing_at, marketing_source, service_at, service_source, meta_stopped_at)
SELECT erased_phone_digest(tenant_id, phone_e164),
    CASE WHEN m THEN coalesce(marketing_consent_at, opted_out_at, now()) END, CASE WHEN m THEN coalesce(marketing_consent_source, 'manual') END,
    CASE WHEN s THEN coalesce(service_consent_at, opted_out_at, now()) END, CASE WHEN s THEN coalesce(service_consent_source, 'manual') END,
    meta_marketing_stopped_at
FROM (SELECT c.*,
        (c.opted_out_at IS NOT NULL OR c.marketing_consent IN ('opted_out', 'opt_out_requested'))
            AND c.marketing_consent_source IS DISTINCT FROM 'imported_from_phone' AS m,
        (c.opted_out_at IS NOT NULL OR c.service_consent IN ('opted_out', 'opt_out_requested'))
            AND c.service_consent_source IS DISTINCT FROM 'imported_from_phone' AS s
    FROM contacts c WHERE c.id = ANY (@ids::uuid[]) AND c.phone_e164 IS NOT NULL) c
WHERE m OR s OR meta_marketing_stopped_at IS NOT NULL
ON CONFLICT (tenant_id, phone_digest) DO UPDATE SET marketing_at = excluded.marketing_at, marketing_source = excluded.marketing_source,
    service_at = excluded.service_at, service_source = excluded.service_source, meta_stopped_at = excluded.meta_stopped_at;

-- name: ForgetCampaignRecipients :exec
-- Campaigns keep the recipient, for their totals, without the number.
UPDATE campaign_recipients SET phone_e164 = NULL, updated_at = now() WHERE contact_id = ANY (@ids::uuid[]) AND phone_e164 IS NOT NULL;

-- name: ForgetMetaUserPreferences :exec
DELETE FROM meta_user_preferences p USING contact_identities i
WHERE i.contact_id = ANY (@ids::uuid[])
  AND ((i.kind = 'phone' AND (p.phone_e164 = i.value OR p.wa_id = ltrim(i.value, '+'))) OR (i.kind IN ('bsuid', 'parent_bsuid') AND p.user_id = i.value));

-- name: DeleteContacts :execrows
DELETE FROM contacts WHERE id = ANY (@ids::uuid[]);

-- name: GetContactByPhone :one
SELECT * FROM contacts WHERE phone_e164 = @phone_e164::text;

-- name: LockContactsByPhone :many
-- The contacts of a batch, in the order every batch takes them.
SELECT * FROM contacts WHERE phone_e164 = ANY (@phones::text[]) ORDER BY phone_e164 FOR NO KEY UPDATE;

-- name: CountContact :exec
-- A contact only imported from a phone counts from now on.
UPDATE contacts SET counted = true WHERE id = @id AND NOT counted;

-- name: LockContact :one
-- NO KEY: whoever writes a row that refers to the contact (the dispatcher a
-- campaign's message) does not wait for it.
SELECT * FROM contacts WHERE id = @id FOR NO KEY UPDATE;

-- name: SetContactConsent :one
-- Sets the consent status of the chosen categories and keeps the legacy
-- opted_out_at flag equal to "both categories opted out". at is when the
-- choice was made, for one that is carried over (null: now).
UPDATE contacts SET
    marketing_consent        = CASE WHEN @marketing::boolean THEN @status::text ELSE marketing_consent END,
    marketing_consent_at     = CASE WHEN @marketing::boolean THEN coalesce(sqlc.narg(at)::timestamptz, now()) ELSE marketing_consent_at END,
    marketing_consent_source = CASE WHEN @marketing::boolean THEN @source::text ELSE marketing_consent_source END,
    marketing_consent_reason = CASE WHEN @marketing::boolean THEN sqlc.narg(reason)::text ELSE marketing_consent_reason END,
    service_consent          = CASE WHEN @service::boolean THEN @status::text ELSE service_consent END,
    service_consent_at       = CASE WHEN @service::boolean THEN coalesce(sqlc.narg(at)::timestamptz, now()) ELSE service_consent_at END,
    service_consent_source   = CASE WHEN @service::boolean THEN @source::text ELSE service_consent_source END,
    service_consent_reason   = CASE WHEN @service::boolean THEN sqlc.narg(reason)::text ELSE service_consent_reason END,
    opted_out_at             = CASE WHEN (CASE WHEN @marketing::boolean THEN @status::text ELSE marketing_consent END) = 'opted_out'
                                     AND (CASE WHEN @service::boolean THEN @status::text ELSE service_consent END) = 'opted_out'
                                    THEN coalesce(opted_out_at, sqlc.narg(at)::timestamptz, now()) ELSE NULL END,
    opt_out_reason           = CASE WHEN (CASE WHEN @marketing::boolean THEN @status::text ELSE marketing_consent END) = 'opted_out'
                                     AND (CASE WHEN @service::boolean THEN @status::text ELSE service_consent END) = 'opted_out'
                                    THEN coalesce(sqlc.narg(reason)::text, opt_out_reason) ELSE NULL END,
    updated_at               = now()
WHERE id = @id
RETURNING *;

-- name: SetMetaMarketingStopped :execrows
-- Only an actual change touches the row (and returns 1).
UPDATE contacts SET
    meta_marketing_stopped_at = CASE WHEN @stopped::boolean THEN @at::timestamptz ELSE NULL END,
    updated_at = now()
WHERE id = @id AND (meta_marketing_stopped_at IS NULL) = @stopped::boolean;

-- name: SetContactUndeliverable :execrows
UPDATE contacts SET undeliverable_at = now(), undeliverable_code = @code, updated_at = now()
WHERE id = @id AND undeliverable_at IS NULL;

-- name: ClearContactUndeliverable :execrows
UPDATE contacts SET undeliverable_at = NULL, undeliverable_code = NULL, updated_at = now()
WHERE id = @id AND undeliverable_at IS NOT NULL;

-- name: InsertConsentEvent :one
INSERT INTO consent_events (contact_id, kind, source, note, actor_id, category, status)
VALUES (@contact_id, @kind, @source, @note, sqlc.narg(actor_id), sqlc.narg(category), sqlc.narg(status))
RETURNING *;

-- name: ListConsentEvents :many
SELECT e.*, coalesce(u.name, k.name, '')::text AS actor_name
FROM consent_events e
LEFT JOIN users u ON u.id = e.actor_id
LEFT JOIN api_keys k ON k.id = e.actor_id
WHERE e.contact_id = @contact_id ORDER BY e.id DESC LIMIT 100;

-- ── Tags ────────────────────────────────────────────────────────────────────

-- name: ListTags :many
-- Without those in the trash.
SELECT t.*, (SELECT count(*) FROM contact_tags ct WHERE ct.tag_id = t.id
    AND ct.contact_id NOT IN (SELECT trashed_contacts())) AS contact_count
FROM tags t ORDER BY lower(t.name);

-- name: UpsertTag :one
-- Tags are matched without regard to case and accents (fold_text); the
-- first spelling wins, one that differs in case only before the others.
INSERT INTO tags (name, color)
VALUES (coalesce((SELECT t.name FROM tags t WHERE fold_text(t.name) = fold_text(@name::text)
                  ORDER BY lower(t.name) = lower(@name::text) DESC, t.id LIMIT 1), @name::text), @color)
ON CONFLICT (tenant_id, lower(name)) DO UPDATE SET name = tags.name
RETURNING *;

-- name: UpdateTag :one
UPDATE tags SET name = coalesce(sqlc.narg(name), name), color = coalesce(sqlc.narg(color), color)
WHERE id = @id RETURNING *;

-- name: LockTags :many
-- Both tags of a merge, locked in id order.
SELECT * FROM tags WHERE id = ANY(@ids::uuid[]) ORDER BY id FOR UPDATE;

-- name: MoveContactTags :execrows
INSERT INTO contact_tags (contact_id, tag_id, created_at)
SELECT ct.contact_id, @into_id::uuid, ct.created_at FROM contact_tags ct WHERE ct.tag_id = @tag_id
ON CONFLICT DO NOTHING;

-- name: MoveDepartmentTagRules :exec
-- The kept tag's own rule wins.
INSERT INTO department_tag_rules (tag_id, department_id, position)
SELECT @into_id::uuid, r.department_id, r.position FROM department_tag_rules r WHERE r.tag_id = @tag_id
ON CONFLICT DO NOTHING;

-- name: MoveCampaignTagAudiences :exec
-- Also sent campaigns: their audience still names the tag it was.
UPDATE campaigns SET audience = audience || jsonb_build_object('tag_id', @into_id::text)
WHERE audience->>'tag_id' = @tag_id::text;

-- name: SegmentsForTagMerge :many
SELECT id, definition FROM segments ORDER BY id FOR UPDATE;

-- name: SetSegmentDefinition :exec
UPDATE segments SET definition = @definition, updated_at = now() WHERE id = @id;

-- name: AutomationsForTagMerge :many
SELECT id, trigger, steps, program FROM automations ORDER BY id FOR UPDATE;

-- name: SetAutomationTags :exec
-- Only a tag's name changed: the version stays, so waiting runs go on.
UPDATE automations SET trigger = @trigger, steps = @steps, program = @program, updated_at = now() WHERE id = @id;

-- name: DeleteTag :execrows
DELETE FROM tags WHERE id = @id;

-- name: ContactTags :many
SELECT t.* FROM tags t JOIN contact_tags ct ON ct.tag_id = t.id WHERE ct.contact_id = @contact_id ORDER BY lower(t.name);

-- name: TagsForContacts :many
SELECT ct.contact_id, t.id, t.name, t.color
FROM contact_tags ct JOIN tags t ON t.id = ct.tag_id
WHERE ct.contact_id = ANY(@contact_ids::uuid[])
ORDER BY lower(t.name);

-- name: GroupNamesForContacts :many
SELECT gm.contact_id, g.name
FROM contact_group_members gm JOIN contact_groups g ON g.id = gm.group_id
WHERE gm.contact_id = ANY(@contact_ids::uuid[])
ORDER BY lower(g.name);

-- name: ContactNamesByPhone :many
-- Who has one of the numbers, by the name the team sees.
SELECT id, coalesce(phone_e164, '')::text AS phone_e164, coalesce(nullif(name, ''), profile_name)::text AS name
FROM contacts WHERE phone_e164 = ANY(@phones::text[]);

-- name: AddContactTag :exec
-- A tag an automatic reply had given is the giver's from now on.
WITH theirs AS (
    DELETE FROM auto_reply_tags WHERE contact_id = @contact_id AND tag_id = @tag_id
)
INSERT INTO contact_tags (contact_id, tag_id) VALUES (@contact_id, @tag_id) ON CONFLICT DO NOTHING;

-- name: KeepContactTags :exec
-- Takes away every tag but these.
DELETE FROM contact_tags WHERE contact_id = @contact_id AND NOT (tag_id = ANY (@tag_ids::uuid[]));

-- ── Groups ──────────────────────────────────────────────────────────────────

-- name: ListContactGroups :many
-- Without those in the trash.
SELECT g.*, (SELECT count(*) FROM contact_group_members m WHERE m.group_id = g.id
    AND m.contact_id NOT IN (SELECT trashed_contacts())) AS member_count
FROM contact_groups g ORDER BY lower(g.name);

-- name: GetContactGroup :one
SELECT * FROM contact_groups WHERE id = @id;

-- name: InsertContactGroup :one
INSERT INTO contact_groups (name, description, created_by) VALUES (@name, @description, sqlc.narg(created_by))
RETURNING *;

-- name: UpdateContactGroup :one
UPDATE contact_groups SET name = coalesce(sqlc.narg(name), name),
    description = coalesce(sqlc.narg(description), description), updated_at = now()
WHERE id = @id RETURNING *;

-- name: DeleteContactGroup :execrows
DELETE FROM contact_groups WHERE id = @id;

-- name: AddGroupMembers :execrows
INSERT INTO contact_group_members (group_id, contact_id)
SELECT @group_id, c.id FROM contacts c WHERE c.id = ANY(@contact_ids::uuid[])
ON CONFLICT DO NOTHING;

-- name: RemoveGroupMembers :execrows
DELETE FROM contact_group_members WHERE group_id = @group_id AND contact_id = ANY(@contact_ids::uuid[]);

-- name: ContactGroupIDs :many
SELECT group_id FROM contact_group_members WHERE contact_id = @contact_id;

-- ── Notes ───────────────────────────────────────────────────────────────────

-- name: InsertContactNote :one
INSERT INTO contact_notes (contact_id, author_id, body) VALUES (@contact_id, sqlc.narg(author_id), @body)
RETURNING *;

-- name: ListContactNotes :many
SELECT n.*, coalesce(u.name, '')::text AS author_name
FROM contact_notes n LEFT JOIN users u ON u.id = n.author_id
WHERE n.contact_id = @contact_id ORDER BY n.id DESC LIMIT 200;

-- name: DeleteContactNote :execrows
DELETE FROM contact_notes WHERE id = @id AND contact_id = @contact_id;

-- ── Segments ────────────────────────────────────────────────────────────────

-- name: ListSegments :many
SELECT * FROM segments ORDER BY lower(name);

-- name: GetSegment :one
SELECT * FROM segments WHERE id = @id;

-- name: InsertSegment :one
INSERT INTO segments (name, description, definition, created_by)
VALUES (@name, @description, @definition, sqlc.narg(created_by))
RETURNING *;

-- name: UpdateSegment :one
UPDATE segments SET name = coalesce(sqlc.narg(name), name),
    description = coalesce(sqlc.narg(description), description),
    definition = coalesce(sqlc.narg(definition), definition), updated_at = now()
WHERE id = @id RETURNING *;

-- name: DeleteSegment :execrows
DELETE FROM segments WHERE id = @id;

-- ── Imports ─────────────────────────────────────────────────────────────────

-- name: InsertContactImport :one
INSERT INTO contact_imports (filename, storage_key, size_bytes, headers, preview, total_rows, created_by)
VALUES (@filename, @storage_key, @size_bytes, @headers, @preview, @total_rows, sqlc.narg(created_by))
RETURNING *;

-- name: GetContactImport :one
SELECT * FROM contact_imports WHERE id = @id;

-- name: ListContactImports :many
SELECT * FROM contact_imports ORDER BY id DESC LIMIT 50;

-- name: QueueContactImport :one
UPDATE contact_imports SET status = 'queued', mapping = @mapping, duplicate_policy = @duplicate_policy,
    add_tags = @add_tags, group_id = sqlc.narg(group_id), updated_at = now()
WHERE id = @id AND status = 'uploaded'
RETURNING *;

-- name: StartContactImport :one
UPDATE contact_imports SET status = 'running', started_at = coalesce(started_at, now()), updated_at = now()
WHERE id = @id AND status IN ('queued', 'running') AND NOT cancel_requested
RETURNING *;

-- name: ProgressContactImport :one
-- Counters are absolute (the worker keeps the totals), so a retried batch
-- cannot double-count. Returns whether a cancel was requested.
UPDATE contact_imports SET processed_rows = @processed_rows, created_count = @created_count,
    updated_count = @updated_count, skipped_count = @skipped_count, failed_count = @failed_count, updated_at = now()
WHERE id = @id
RETURNING cancel_requested;

-- name: FinishContactImport :exec
UPDATE contact_imports SET status = @status, error_report_key = sqlc.narg(error_report_key),
    skipped_report_key = sqlc.narg(skipped_report_key),
    last_error = sqlc.narg(last_error), finished_at = now(), updated_at = now()
WHERE id = @id;

-- name: ExpiredContactImports :many
-- Imports past the retention period (finished, or uploaded and never
-- started), oldest first; their files and the rows are removed
-- (contacts.ExpireImports). Running and queued imports are left alone.
SELECT id, storage_key, error_report_key, skipped_report_key FROM contact_imports
WHERE status IN ('uploaded', 'completed', 'failed', 'cancelled')
  AND coalesce(finished_at, created_at) < sqlc.arg(before)::timestamptz
ORDER BY id
LIMIT @max_rows;

-- name: DeleteContactImport :exec
DELETE FROM contact_imports WHERE id = @id;

-- name: RequestImportCancel :one
UPDATE contact_imports SET cancel_requested = true,
    status = CASE WHEN status IN ('uploaded', 'queued') THEN 'cancelled' ELSE status END,
    finished_at = CASE WHEN status IN ('uploaded', 'queued') THEN now() ELSE finished_at END,
    updated_at = now()
WHERE id = @id AND status IN ('uploaded', 'queued', 'running')
RETURNING *;

-- name: GetTag :one
SELECT * FROM tags WHERE id = @id;

-- name: ListContactAttributeKeys :many
SELECT k::text AS key
FROM contacts, jsonb_object_keys(attributes) AS k
WHERE jsonb_typeof(attributes) = 'object'
GROUP BY k
ORDER BY count(*) DESC, k
LIMIT 200;
