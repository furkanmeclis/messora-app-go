-- name: ListTemplateDepartments :many
SELECT td.template_id, d.id, d.code, d.name
FROM template_departments td JOIN departments d ON d.id = td.department_id
WHERE td.template_id = ANY (@template_ids::uuid[])
ORDER BY td.template_id, lower(d.name), d.id;

-- name: TemplateDepartmentIDs :one
SELECT coalesce(array_agg(department_id ORDER BY department_id), '{}')::uuid[] FROM template_departments WHERE template_id = @template_id;

-- name: DeleteTemplateDepartments :exec
DELETE FROM template_departments WHERE template_id = @template_id;

-- name: InsertTemplateDepartment :exec
INSERT INTO template_departments (template_id, department_id, created_by) VALUES (@template_id, @department_id, sqlc.narg(created_by)) ON CONFLICT DO NOTHING;

-- name: TemplateInDepartment :one
SELECT EXISTS (SELECT 1 FROM template_departments WHERE template_id = @template_id AND department_id = @department_id)::bool;

-- name: DepartmentTemplateIDs :one
SELECT coalesce(array_agg(template_id), '{}')::uuid[] FROM template_departments WHERE department_id = @department_id;

-- name: LedDepartmentIDs :one
-- The active departments @user_id leads.
SELECT coalesce(array_agg(m.department_id ORDER BY m.department_id), '{}')::uuid[]
FROM department_members m JOIN departments d ON d.id = m.department_id
WHERE m.user_id = @user_id AND m.role = 'lead' AND d.status = 'active';

