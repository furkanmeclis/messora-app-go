-- Link previews of chat messages (docs/WHATSAPP.md, "Link previews").

-- name: GetLinkPreviewByHash :one
SELECT * FROM link_previews WHERE url_hash = @url_hash;

-- name: GetLinkPreview :one
SELECT * FROM link_previews WHERE id = @id;

-- name: ListLinkPreviews :many
-- The usable previews of a page of messages.
SELECT * FROM link_previews WHERE url_hash = ANY (@url_hashes::text[]) AND status = 'ready';

-- name: UpsertLinkPreview :one
INSERT INTO link_previews (url_hash, status, title, description, site_name, image_key, image_width, image_height)
VALUES (@url_hash, @status, @title, @description, @site_name, sqlc.narg(image_key), @image_width, @image_height)
ON CONFLICT (tenant_id, url_hash) DO UPDATE SET
    status = EXCLUDED.status, title = EXCLUDED.title, description = EXCLUDED.description, site_name = EXCLUDED.site_name,
    image_key = EXCLUDED.image_key, image_width = EXCLUDED.image_width, image_height = EXCLUDED.image_height, fetched_at = now()
RETURNING *;
