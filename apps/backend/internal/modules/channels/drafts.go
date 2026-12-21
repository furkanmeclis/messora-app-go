package channels

import (
	"encoding/json"
	"errors"
	"net/http"
	"reflect"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// MaxTemplateDrafts caps the drafts of one workspace.
const MaxTemplateDrafts = 200

func draftToAPI(d db.TemplateDraft) api.TemplateDraft {
	comps := []map[string]any{}
	_ = json.Unmarshal(d.Components, &comps)
	return api.TemplateDraft{Id: d.ID, Name: d.Name, Language: d.Language, Category: api.TemplateDraftCategory(d.Category),
		Components: comps, Source: d.Source, CreatedAt: d.CreatedAt, UpdatedAt: d.UpdatedAt}
}

// ListTemplateDrafts implements api.ServerInterface.
func (h *Handler) ListTemplateDrafts(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.q.ListTemplateDrafts(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.TemplateDraft, len(rows))
	for i, d := range rows {
		out[i] = draftToAPI(d)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateTemplateDraft implements api.ServerInterface.
func (h *Handler) CreateTemplateDraft(w http.ResponseWriter, r *http.Request) {
	var req api.CreateTemplateDraftRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	n, err := h.svc.q.CountTemplateDrafts(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if n >= MaxTemplateDrafts {
		httpx.WriteError(w, r, apperr.Conflict("TOO_MANY_DRAFTS", "Delete some template drafts first (at most 200)."), h.log)
		return
	}
	comps, _ := json.Marshal(req.Components)
	src := ""
	if req.Source != nil {
		src = *req.Source
	}
	pr := principal.From(r.Context())
	d, err := h.svc.q.InsertTemplateDraft(r.Context(), db.InsertTemplateDraftParams{Name: req.Name, Language: req.Language,
		Category: string(req.Category), Components: comps, Source: src, CreatedBy: &pr.ID})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	_ = audit.Record(r.Context(), h.svc.q, audit.Entry{Action: "template_draft.create", EntityType: "template_draft", EntityID: &d.ID,
		Changes: map[string]any{"name": d.Name, "language": d.Language, "source": d.Source}})
	httpx.JSON(w, r, http.StatusCreated, draftToAPI(d))
}

// GetTemplateDraft implements api.ServerInterface.
func (h *Handler) GetTemplateDraft(w http.ResponseWriter, r *http.Request, id api.TemplateDraftId) {
	d, err := h.svc.q.GetTemplateDraft(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		err = apperr.NotFound("Template draft not found.")
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, draftToAPI(d))
}

// UpdateTemplateDraft implements api.ServerInterface. Nothing reaches Meta:
// only submitting the template does, and a member does that in the panel.
func (h *Handler) UpdateTemplateDraft(w http.ResponseWriter, r *http.Request, id api.TemplateDraftId) {
	var req api.UpdateTemplateDraftRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	before, err := h.svc.q.GetTemplateDraft(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		err = apperr.NotFound("Template draft not found.")
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	in := db.UpdateTemplateDraftParams{ID: id, Name: req.Name, Language: req.Language}
	if req.Category != nil {
		c := string(*req.Category)
		in.Category = &c
	}
	if req.Components != nil {
		in.Components, _ = json.Marshal(*req.Components)
	}
	d, err := h.svc.q.UpdateTemplateDraft(r.Context(), in)
	if errors.Is(err, pgx.ErrNoRows) {
		err = apperr.NotFound("Template draft not found.")
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	_ = audit.Record(r.Context(), h.svc.q, audit.Entry{Action: "template_draft.update", EntityType: "template_draft", EntityID: &d.ID,
		Changes: map[string]any{"name": d.Name, "language": d.Language, "category": d.Category, "fields": changedDraftFields(before, d)}})
	httpx.JSON(w, r, http.StatusOK, draftToAPI(d))
}

// changedDraftFields names the fields a change gave another value, in the
// order of the draft; components count as equal when they hold the same
// JSON, whatever the order of its keys.
func changedDraftFields(before, after db.TemplateDraft) []string {
	out := []string{}
	if before.Name != after.Name {
		out = append(out, "name")
	}
	if before.Language != after.Language {
		out = append(out, "language")
	}
	if before.Category != after.Category {
		out = append(out, "category")
	}
	var a, b any
	_ = json.Unmarshal(before.Components, &a)
	_ = json.Unmarshal(after.Components, &b)
	if !reflect.DeepEqual(a, b) {
		out = append(out, "components")
	}
	return out
}

// DeleteTemplateDraft implements api.ServerInterface.
func (h *Handler) DeleteTemplateDraft(w http.ResponseWriter, r *http.Request, id api.TemplateDraftId) {
	n, err := h.svc.q.DeleteTemplateDraft(r.Context(), id)
	if err == nil && n == 0 {
		err = apperr.NotFound("Template draft not found.")
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}
