-- Team quick replies (docs/WHATSAPP.md, "Quick replies").

-- name: ListQuickReplies :many
SELECT * FROM quick_replies ORDER BY lower(shortcut), id LIMIT 1000;

-- name: GetQuickReply :one
SELECT * FROM quick_replies WHERE id = @id;

-- name: InsertQuickReply :one
INSERT INTO quick_replies (shortcut, title, body, media_asset_id, created_by)
VALUES (@shortcut, @title, @body, sqlc.narg(media_asset_id), sqlc.narg(created_by))
RETURNING *;

-- name: UpdateQuickReply :one
-- Replaces every editable field (the service merges the request first).
UPDATE quick_replies SET
    shortcut       = @shortcut,
    title          = @title,
    body           = @body,
    media_asset_id = sqlc.narg(media_asset_id),
    updated_at     = now()
WHERE id = @id
RETURNING *;

-- name: DeleteQuickReply :execrows
DELETE FROM quick_replies WHERE id = @id;
