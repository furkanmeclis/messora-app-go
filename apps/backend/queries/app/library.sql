-- Media library. Every read takes the viewer: a private
-- asset is visible to its owner only, a team asset to the workspace.

-- name: InsertMediaAsset :one
INSERT INTO media_assets (id, owner_id, visibility, name, kind, mime_type, size_bytes, width, height, duration_ms,
                          checksum, storage_key, thumb_key, thumb_bytes, folder, tags)
VALUES (@id, @owner_id, @visibility, @name, @kind, @mime_type, @size_bytes, sqlc.narg(width), sqlc.narg(height),
        sqlc.narg(duration_ms), @checksum, @storage_key, sqlc.narg(thumb_key), @thumb_bytes, @folder, @tags)
RETURNING *;

-- name: MediaAssetsByChecksum :many
-- Every row of the tenant with this content (any owner): the caller
-- returns a visible one or reuses the stored object for a new row.
SELECT * FROM media_assets WHERE checksum = @checksum ORDER BY id;

-- name: LockMediaChecksum :exec
-- Serialises two uploads of the same content in one tenant.
SELECT pg_advisory_xact_lock(hashtextextended('messora.library:' || app_tenant_id()::text || ':' || @checksum::text, 0));

-- name: GetMediaAsset :one
SELECT * FROM media_assets
WHERE id = @id AND (visibility = 'team' OR owner_id = @viewer::uuid);

-- name: GetMediaAssetAny :one
-- An asset regardless of the viewer: sends from campaigns and automations
-- (the asset was checked when it was chosen).
SELECT * FROM media_assets WHERE id = @id;

-- name: ListMediaAssetsAny :many
-- Files by id regardless of the viewer: the media of sent messages.
SELECT * FROM media_assets WHERE id = ANY (@ids::uuid[]);

-- name: ListMediaAssets :many
SELECT * FROM media_assets
WHERE (visibility = 'team' OR owner_id = @viewer::uuid)
  AND (sqlc.narg(kind)::text IS NULL OR kind = sqlc.narg(kind))
  AND (sqlc.narg(visibility)::text IS NULL OR visibility = sqlc.narg(visibility))
  AND (sqlc.narg(folder)::text IS NULL OR folder = sqlc.narg(folder))
  AND (sqlc.narg(owner)::uuid IS NULL OR owner_id = sqlc.narg(owner))
  AND (sqlc.narg(tag)::text IS NULL OR sqlc.narg(tag)::text = ANY (tags))
  AND (sqlc.narg(q)::text IS NULL OR name ILIKE '%' || sqlc.narg(q) || '%'
       OR EXISTS (SELECT 1 FROM unnest(tags) t WHERE t ILIKE '%' || sqlc.narg(q) || '%'))
  AND (sqlc.narg(cursor)::uuid IS NULL OR id < sqlc.narg(cursor))
ORDER BY id DESC
LIMIT @lim;

-- name: MediaLibraryFacets :one
-- The folders and tags the viewer's assets use (filters of the page).
SELECT coalesce((SELECT array_agg(DISTINCT folder ORDER BY folder) FROM media_assets
                  WHERE folder <> '' AND (visibility = 'team' OR owner_id = @viewer::uuid)), '{}')::text[] AS folders,
       coalesce((SELECT array_agg(DISTINCT t ORDER BY t) FROM media_assets, unnest(tags) t
                  WHERE visibility = 'team' OR owner_id = @viewer::uuid), '{}')::text[] AS tags;

-- name: UpdateMediaAsset :one
UPDATE media_assets SET
    name       = coalesce(sqlc.narg(name), name),
    folder     = coalesce(sqlc.narg(folder), folder),
    tags       = coalesce(sqlc.narg(tags)::text[], tags),
    visibility = coalesce(sqlc.narg(visibility), visibility),
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: DeleteMediaAsset :one
DELETE FROM media_assets WHERE id = @id RETURNING *;

-- name: MediaObjectInUse :one
-- Whether another row still stores its file under this key.
SELECT EXISTS (SELECT 1 FROM media_assets WHERE storage_key = @storage_key AND id <> @id);

-- name: MarkMediaAssetUsed :exec
UPDATE media_assets SET use_count = use_count + 1, last_used_at = now() WHERE id = @id;

-- name: MediaLibraryUsage :one
-- Bytes the library stores (each object once) and how many files it lists.
SELECT coalesce((SELECT sum(o.size_bytes + o.thumb_bytes) FROM (SELECT DISTINCT ON (storage_key) size_bytes, thumb_bytes
                   FROM media_assets ORDER BY storage_key) o), 0)::bigint AS bytes,
       (SELECT count(*) FROM media_assets)::bigint AS assets;

-- ── Uses ─────────────────────────────────────────────────────────────────────

-- name: ClearMediaAssetUses :exec
DELETE FROM media_asset_uses WHERE ref_kind = @ref_kind AND ref_id = @ref_id;

-- name: InsertMediaAssetUse :execrows
-- Only existing assets of the tenant are recorded (a typo'd id is
-- refused earlier; a deleted one is skipped).
INSERT INTO media_asset_uses (asset_id, ref_kind, ref_id, label)
SELECT a.id, @ref_kind, @ref_id, @label FROM media_assets a WHERE a.id = @asset_id
ON CONFLICT (asset_id, ref_kind, ref_id) DO UPDATE SET label = EXCLUDED.label, used_at = now();

-- name: MediaAssetUses :many
-- Where an asset is used, with whether that use is live: a campaign that
-- has not finished, an active automation, an offer that has not expired.
-- A template keeps its own copy at Meta (never live).
SELECT u.ref_kind, u.ref_id, u.used_at,
       coalesce(c.name, au.name, o.title, u.label)::text AS label,
       coalesce(c.status, CASE WHEN au.active THEN 'active' WHEN au.id IS NOT NULL THEN 'inactive' END, o.status, '')::text AS status,
       -- coalesce: a template use (no campaign, no offer) makes the IN
       -- checks NULL, and NULL OR false is NULL.
       coalesce(c.status IN ('draft', 'scheduled', 'preparing', 'running', 'paused', 'paused_limit')
        OR coalesce(au.active, false)
        OR o.status IN ('draft', 'scheduled', 'active'), false)::boolean AS active
FROM media_asset_uses u
LEFT JOIN campaigns c ON u.ref_kind = 'campaign' AND c.id = u.ref_id
LEFT JOIN automations au ON u.ref_kind = 'automation' AND au.id = u.ref_id
LEFT JOIN offers o ON u.ref_kind = 'offer' AND o.id = u.ref_id
WHERE u.asset_id = @asset_id
  AND (u.ref_kind = 'template' OR c.id IS NOT NULL OR au.id IS NOT NULL OR o.id IS NOT NULL)
ORDER BY u.used_at DESC
LIMIT 100;

-- ── Meta media ids ───────────────────────────────────────────────────────────

-- name: GetMediaAssetMeta :one
-- A Meta id of the asset for the number that is still valid for at least
-- @margin_seconds.
SELECT * FROM media_asset_meta
WHERE asset_id = @asset_id AND phone_number_id = @phone_number_id
  AND expires_at > now() + make_interval(secs => @margin_seconds::double precision);

-- name: UpsertMediaAssetMeta :exec
INSERT INTO media_asset_meta (asset_id, phone_number_id, meta_media_id, uploaded_at, expires_at)
VALUES (@asset_id, @phone_number_id, @meta_media_id, now(), @expires_at)
ON CONFLICT (asset_id, phone_number_id) DO UPDATE
SET meta_media_id = EXCLUDED.meta_media_id, uploaded_at = now(), expires_at = EXCLUDED.expires_at;

-- name: DeleteMediaAssetMeta :exec
DELETE FROM media_asset_meta WHERE asset_id = @asset_id AND phone_number_id = @phone_number_id;

-- name: MediaOwnerNames :many
-- Names of the tenant's members among @ids (the owners of listed files).
SELECT u.id, u.name FROM tenant_memberships m JOIN users u ON u.id = m.user_id
WHERE m.user_id = ANY (@ids::uuid[]);

-- name: MediaAssetIDsOfRef :many
SELECT asset_id FROM media_asset_uses WHERE ref_kind = @ref_kind AND ref_id = @ref_id;
