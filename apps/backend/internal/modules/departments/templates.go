package departments

import (
	"context"
	"errors"
	"slices"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// SeesAllTemplates reports whether p is exempt from the department
// template rule: owners, admins and integrations (API keys).
func SeesAllTemplates(p *principal.Principal) bool {
	if p == nil || p.Kind != principal.KindUser {
		return true
	}
	return p.RoleKey == "owner" || p.RoleKey == "admin"
}

// templateVisible is the rule in a department's conversation: p sees
// everything, or the template is opened to the department.
func templateVisible(p *principal.Principal, departmentOf func() (bool, error)) (bool, error) {
	if SeesAllTemplates(p) {
		return true, nil
	}
	return departmentOf()
}

// TemplateAllowed reports whether p may send the template in c: outside
// Departments mode, in a conversation without department, or for owners
// and admins always; otherwise only a template opened to c's department.
func (s *Service) TemplateAllowed(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation, templateID uuid.UUID) (bool, error) {
	if c.DepartmentID == nil {
		return true, nil
	}
	if mode, err := s.modeTx(ctx, q); err != nil || !mode {
		return err == nil, err
	}
	return templateVisible(p, func() (bool, error) {
		return q.TemplateInDepartment(ctx, db.TemplateInDepartmentParams{TemplateID: templateID, DepartmentID: *c.DepartmentID})
	})
}

// TemplateView is what the template list shows in Departments mode.
type TemplateView struct {
	// Departments are each template's departments (nil outside the mode).
	Departments map[uuid.UUID][]db.ListTemplateDepartmentsRow
	// Keep limits the list to a department's templates (nil: all).
	Keep map[uuid.UUID]bool
}

// TemplatesFor decorates a template list: the departments of each
// template in Departments mode and, for a conversation of a department
// and a caller who does not see everything, only that department's.
func (s *Service) TemplatesFor(ctx context.Context, p *principal.Principal, conversationID *uuid.UUID, ids []uuid.UUID) (TemplateView, error) {
	mode, err := s.Mode(ctx)
	if err != nil || !mode {
		return TemplateView{}, err
	}
	q := db.New(s.pool)
	rows, err := q.ListTemplateDepartments(ctx, ids)
	if err != nil {
		return TemplateView{}, err
	}
	v := TemplateView{Departments: map[uuid.UUID][]db.ListTemplateDepartmentsRow{}}
	for _, r := range rows {
		v.Departments[r.TemplateID] = append(v.Departments[r.TemplateID], r)
	}
	if conversationID == nil || SeesAllTemplates(p) {
		return v, nil
	}
	c, err := q.GetConversation(ctx, *conversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return TemplateView{}, apperr.NotFound("Conversation not found")
	}
	if err != nil {
		return TemplateView{}, err
	}
	if c.DepartmentID == nil {
		return v, nil
	}
	v.Keep = map[uuid.UUID]bool{}
	for id, ds := range v.Departments {
		if slices.ContainsFunc(ds, func(d db.ListTemplateDepartmentsRow) bool { return d.ID == *c.DepartmentID }) {
			v.Keep[id] = true
		}
	}
	return v, nil
}

// sortedDepartments is ids sorted, without repeats, at most 100.
func sortedDepartments(ids []uuid.UUID) ([]uuid.UUID, error) {
	ids = slices.Clone(ids)
	slices.SortFunc(ids, func(a, b uuid.UUID) int { return slices.Compare(a[:], b[:]) })
	ids = slices.Compact(ids)
	if len(ids) > 100 {
		return nil, apperr.Validation("department_ids", "At most 100 departments.")
	}
	return ids, nil
}

// templateDepartments is what a template opened to current is opened to
// after p asks for ids: every one must be an active department; managers
// set the whole list, a lead changes only the departments they lead (the
// others stay as they are).
func templateDepartments(ctx context.Context, q *db.Queries, p *principal.Principal, current, ids []uuid.UUID) ([]uuid.UUID, error) {
	for _, id := range ids {
		d, err := q.GetDepartment(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && d.Status != StatusActive) {
			return nil, apperr.Validation("department_ids", "Choose active departments.")
		}
		if err != nil {
			return nil, err
		}
	}
	if p != nil && p.Has(PermManage) {
		return ids, nil
	}
	if p == nil || p.Kind != principal.KindUser {
		return nil, apperr.Forbidden("FORBIDDEN", "Only managers and department leads open templates to departments.")
	}
	led, err := q.LedDepartmentIDs(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	if len(led) == 0 {
		return nil, apperr.Forbidden("FORBIDDEN", "Only managers and department leads open templates to departments.")
	}
	var final []uuid.UUID
	for _, id := range current {
		if !slices.Contains(led, id) {
			final = append(final, id)
		}
	}
	for _, id := range ids {
		if !slices.Contains(led, id) {
			if !slices.Contains(current, id) {
				return nil, apperr.Forbidden("FORBIDDEN", "A lead opens templates only to the departments they lead.")
			}
			continue
		}
		final = append(final, id)
	}
	return final, nil
}

// CheckTemplateDepartments reports whether p may open a new template to
// ids, before the template is submitted to Meta.
func (s *Service) CheckTemplateDepartments(ctx context.Context, p *principal.Principal, ids []uuid.UUID) error {
	if err := s.Require(ctx); err != nil {
		return err
	}
	ids, err := sortedDepartments(ids)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		_, err := templateDepartments(ctx, q, p, nil, ids)
		return err
	})
}

// SetTemplateDepartments opens a template to departments (see
// templateDepartments for who may choose which).
func (s *Service) SetTemplateDepartments(ctx context.Context, p *principal.Principal, templateID uuid.UUID, ids []uuid.UUID) ([]db.ListTemplateDepartmentsRow, error) {
	if err := s.Require(ctx); err != nil {
		return nil, err
	}
	ids, err := sortedDepartments(ids)
	if err != nil {
		return nil, err
	}
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if _, err := q.GetTemplate(ctx, templateID); errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Template not found")
		} else if err != nil {
			return err
		}
		current, err := q.TemplateDepartmentIDs(ctx, templateID)
		if err != nil {
			return err
		}
		final, err := templateDepartments(ctx, q, p, current, ids)
		if err != nil {
			return err
		}
		if err := q.DeleteTemplateDepartments(ctx, templateID); err != nil {
			return err
		}
		var by *uuid.UUID
		if p != nil && p.Kind == principal.KindUser {
			by = &p.ID
		}
		for _, id := range final {
			if err := q.InsertTemplateDepartment(ctx, db.InsertTemplateDepartmentParams{TemplateID: templateID, DepartmentID: id, CreatedBy: by}); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "template.departments", EntityType: "template", EntityID: &templateID,
			Changes: map[string]any{"department_ids": []any{current, final}}})
	})
	if err != nil {
		return nil, err
	}
	return db.New(s.pool).ListTemplateDepartments(ctx, []uuid.UUID{templateID})
}
