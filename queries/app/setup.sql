-- Phase 18 P4: the setup wizard's sector and the template drafts of the
-- sector guide (migration 00040).

-- name: GetTenantIndustry :one
-- The company's own sector (the application role may read the registry).
SELECT industry FROM tenants WHERE id = @id;

-- name: SetTenantIndustry :execrows
-- Platform transaction (messora_app cannot write the registry): the
-- settings handler names the company of the request.
UPDATE tenants SET industry = sqlc.narg(industry), updated_at = now() WHERE id = @id;

-- name: ListTemplateDrafts :many
SELECT * FROM template_drafts ORDER BY created_at DESC, id DESC LIMIT 200;

-- name: GetTemplateDraft :one
SELECT * FROM template_drafts WHERE id = @id;

-- name: InsertTemplateDraft :one
INSERT INTO template_drafts (name, language, category, components, source, created_by)
VALUES (@name, @language, @category, @components, @source, sqlc.narg(created_by))
RETURNING *;

-- name: CountTemplateDrafts :one
SELECT count(*) FROM template_drafts;

-- name: DeleteTemplateDraft :execrows
DELETE FROM template_drafts WHERE id = @id;
