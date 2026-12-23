package plans

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Limit templates: reusable sets of a company's own limits and features. The
// admin panel fills a company's custom limits from one; the company keeps its
// own copy, so changing or deleting a template changes no company.

func limitTemplateToAPI(r db.PlanLimitTemplate) api.PlatformLimitTemplate {
	out := api.PlatformLimitTemplate{Id: r.ID, Name: r.Name, Overrides: map[string]any{}, UpdatedAt: r.UpdatedAt}
	_ = json.Unmarshal(r.Overrides, &out.Overrides)
	return out
}

// limitTemplate checks a template's name and limits.
func limitTemplate(in api.PlatformLimitTemplateInput) (string, []byte, error) {
	name := strings.TrimSpace(in.Name)
	if n := len([]rune(name)); n < 1 || n > 60 {
		return "", nil, apperr.Validation("name", "Use 1–60 characters")
	}
	if len(in.Overrides) == 0 {
		return "", nil, apperr.Validation("overrides", "Set at least one limit or feature")
	}
	raw, err := validOverrides(in.Overrides)
	return name, raw, err
}

// ListLimitTemplates lists the templates by name.
func (s *Service) ListLimitTemplates(ctx context.Context) ([]api.PlatformLimitTemplate, error) {
	rows, err := s.q.ListLimitTemplates(pctx(ctx))
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformLimitTemplate, 0, len(rows))
	for _, r := range rows {
		out = append(out, limitTemplateToAPI(r))
	}
	return out, nil
}

// SaveLimitTemplate creates a template (id nil) or replaces one.
func (s *Service) SaveLimitTemplate(ctx context.Context, id *uuid.UUID, in api.PlatformLimitTemplateInput) (api.PlatformLimitTemplate, error) {
	name, raw, err := limitTemplate(in)
	if err != nil {
		return api.PlatformLimitTemplate{}, err
	}
	var row db.PlanLimitTemplate
	err = s.platformTx(ctx, func(q *db.Queries) error {
		action := "limit_template.create"
		if id == nil {
			row, err = q.CreateLimitTemplate(pctx(ctx), db.CreateLimitTemplateParams{Name: name, Overrides: raw})
		} else {
			action = "limit_template.update"
			row, err = q.UpdateLimitTemplate(pctx(ctx), db.UpdateLimitTemplateParams{ID: *id, Name: name, Overrides: raw})
		}
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			return apperr.NotFound("Template not found")
		case isUnique(err, "plan_limit_templates_name_idx"):
			return apperr.Conflict("TEMPLATE_EXISTS", "A template with this name exists already")
		case err != nil:
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: action, EntityType: "limit_template", EntityID: &row.ID,
			Changes: map[string]any{"name": name, "overrides": json.RawMessage(raw)}})
	})
	if err != nil {
		return api.PlatformLimitTemplate{}, err
	}
	return limitTemplateToAPI(row), nil
}

// DeleteLimitTemplate removes a template; companies filled from it keep
// their limits.
func (s *Service) DeleteLimitTemplate(ctx context.Context, id uuid.UUID) error {
	return s.platformTx(ctx, func(q *db.Queries) error {
		row, err := q.DeleteLimitTemplate(pctx(ctx), id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Template not found")
		}
		if err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "limit_template.delete", EntityType: "limit_template", EntityID: &id,
			Changes: map[string]any{"name": row.Name}})
	})
}

// ListPlatformLimitTemplates implements api.ServerInterface.
func (h *Handler) ListPlatformLimitTemplates(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.ListLimitTemplates(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// CreatePlatformLimitTemplate implements api.ServerInterface.
func (h *Handler) CreatePlatformLimitTemplate(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.PlatformLimitTemplateInput](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SaveLimitTemplate(r.Context(), nil, req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// UpdatePlatformLimitTemplate implements api.ServerInterface.
func (h *Handler) UpdatePlatformLimitTemplate(w http.ResponseWriter, r *http.Request, id api.LimitTemplateId) {
	req, ok := decode[api.PlatformLimitTemplateInput](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SaveLimitTemplate(r.Context(), &id, req)
	respond(h, w, r, http.StatusOK, v, err)
}

// DeletePlatformLimitTemplate implements api.ServerInterface.
func (h *Handler) DeletePlatformLimitTemplate(w http.ResponseWriter, r *http.Request, id api.LimitTemplateId) {
	if err := h.svc.DeleteLimitTemplate(r.Context(), id); err != nil {
		h.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
