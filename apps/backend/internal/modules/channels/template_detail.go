package channels

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// maxTimeline is how many entries a template's timeline shows.
const maxTimeline = 200

// maxStatsPeriod is the longest period of a template's figures.
const maxStatsPeriod = 366 * 24 * time.Hour

func templateToAPI(t db.MessageTemplate, account, submittedBy string, tags map[templateKey][]api.TemplateTagRef) api.Template {
	comps := []map[string]any{}
	if json.Unmarshal(t.Components, &comps) != nil || comps == nil {
		comps = []map[string]any{}
	}
	carried := tags[templateKey{t.AccountID, t.Name}]
	if carried == nil {
		carried = []api.TemplateTagRef{}
	}
	out := api.Template{Id: t.ID, AccountId: t.AccountID, AccountName: nonEmpty(account), MetaTemplateId: &t.MetaTemplateID, Name: t.Name,
		Language: t.Language, Category: t.Category, Status: t.Status, ParameterFormat: t.ParameterFormat, Components: comps,
		RejectedReason: t.RejectedReason, QualityScore: &t.QualityScore, QualityAt: t.QualityAt, SyncedAt: &t.SyncedAt, Tags: &carried,
		SubmittedAt: t.SubmittedAt, StatusAt: t.StatusAt, StatusTitle: nonEmpty(t.StatusTitle), StatusDetail: nonEmpty(t.StatusDetail),
		DisableAt: t.DisableAt, RejectionDetail: nonEmpty(t.RejectionDetail), RejectionRecommendation: nonEmpty(t.RejectionRecommendation),
		SubCategory: nonEmpty(t.SubCategory), PreviousCategory: nonEmpty(t.PreviousCategory),
		AnnouncedCategory: nonEmpty(t.AnnouncedCategory), AnnouncedCategoryAt: t.AnnouncedCategoryAt, MetaUpdatedAt: t.MetaUpdatedAt}
	if len(t.QualityReasons) > 0 {
		out.QualityReasons = &t.QualityReasons
	}
	out.SubmittedBy = memberRef(t.SubmittedBy, submittedBy)
	return out
}

func memberRef(id *uuid.UUID, name string) *api.TemplateMember {
	if id == nil {
		return nil
	}
	return &api.TemplateMember{Id: *id, Name: name}
}

func nameOf(p *principal.Principal) string {
	if p == nil {
		return ""
	}
	return p.Name
}

// templateDetail is one template as the detail shows it.
func (h *Handler) templateDetail(ctx context.Context, id uuid.UUID) (api.Template, error) {
	row, err := h.svc.q.GetTemplateWithAccount(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return api.Template{}, apperr.NotFound("Template not found.")
	}
	if err != nil {
		return api.Template{}, err
	}
	tags, err := h.svc.templateTags(ctx, &row.MessageTemplate)
	if err != nil {
		return api.Template{}, err
	}
	out := templateToAPI(row.MessageTemplate, row.AccountName, row.SubmittedByName, tags)
	extras, err := h.svc.templateExtras(ctx, &row.MessageTemplate)
	if err != nil {
		return api.Template{}, err
	}
	extras.add(row.MessageTemplate, &out)
	if h.templateView != nil { // its departments
		list, err := h.templateView(ctx, principal.From(ctx), nil, []api.Template{out})
		if err != nil {
			return out, err
		}
		if len(list) == 1 {
			out = list[0]
		}
	}
	return out, nil
}

func (h *Handler) template(w http.ResponseWriter, r *http.Request, id uuid.UUID) (db.MessageTemplate, bool) {
	t, err := h.svc.q.GetTemplate(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		err = apperr.NotFound("Template not found.")
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return t, false
	}
	return t, true
}

// GetTemplateTimeline implements api.ServerInterface.
func (h *Handler) GetTemplateTimeline(w http.ResponseWriter, r *http.Request, id api.TemplateId) {
	t, ok := h.template(w, r, id)
	if !ok {
		return
	}
	out, err := h.svc.timeline(r.Context(), t)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func (s *Service) timeline(ctx context.Context, t db.MessageTemplate) ([]api.TemplateTimelineEntry, error) {
	events, err := s.q.TemplateEvents(ctx, db.TemplateEventsParams{AccountID: t.AccountID, TemplateName: t.Name, Language: t.Language, Lim: maxTimeline})
	if err != nil {
		return nil, err
	}
	edits, err := s.q.ListTemplateEdits(ctx, db.ListTemplateEditsParams{AccountID: t.AccountID, TemplateName: t.Name, Language: t.Language, Lim: maxTimeline})
	if err != nil {
		return nil, err
	}
	out := []api.TemplateTimelineEntry{}
	for _, e := range events {
		out = append(out, eventEntries(e.Payload, e.OccurredAt)...)
	}
	for _, e := range edits {
		changed := e.Changed
		out = append(out, api.TemplateTimelineEntry{Type: "edited", At: e.CreatedAt, Changed: &changed, By: memberRef(e.SubmittedBy, e.SubmittedByName)})
	}
	// The row keeps who submitted it last: with edits, that is the edit's.
	if t.SubmittedAt != nil && len(edits) == 0 {
		name := ""
		if t.SubmittedBy != nil {
			if u, err := s.q.GetUserByID(ctx, *t.SubmittedBy); err == nil {
				name = u.Name
			}
		}
		out = append(out, api.TemplateTimelineEntry{Type: "submitted", At: *t.SubmittedAt, By: memberRef(t.SubmittedBy, name)})
	}
	slices.SortStableFunc(out, func(a, b api.TemplateTimelineEntry) int { return b.At.Compare(a.At) })
	return out[:min(len(out), maxTimeline)], nil
}

// eventEntries reads a stored template event; one may say two things.
func eventEntries(payload []byte, at time.Time) []api.TemplateTimelineEntry {
	var p struct {
		StatusFrom   string     `json:"status_from"`
		StatusTo     string     `json:"status_to"`
		QualityFrom  string     `json:"quality_from"`
		QualityTo    string     `json:"quality_to"`
		Reason       string     `json:"reason"`
		CategoryFrom string     `json:"category_from"`
		CategoryTo   string     `json:"category_to"`
		Announced    bool       `json:"announced"`
		EffectiveAt  *time.Time `json:"effective_at"`
	}
	if json.Unmarshal(payload, &p) != nil {
		return nil
	}
	var out []api.TemplateTimelineEntry
	add := func(kind, from, to string) *api.TemplateTimelineEntry {
		if from == to {
			return nil
		}
		out = append(out, api.TemplateTimelineEntry{Type: kind, At: at, From: nonEmpty(from), To: nonEmpty(to)})
		return &out[len(out)-1]
	}
	if e := add("status", p.StatusFrom, p.StatusTo); e != nil && p.Reason != "NONE" {
		e.Reason = nonEmpty(p.Reason)
	}
	add("quality", p.QualityFrom, p.QualityTo)
	kind := "category"
	if p.Announced {
		kind = "category_announced"
	}
	if e := add(kind, p.CategoryFrom, p.CategoryTo); e != nil {
		e.EffectiveAt = p.EffectiveAt
	}
	return out
}

// GetTemplateUsage implements api.ServerInterface.
func (h *Handler) GetTemplateUsage(w http.ResponseWriter, r *http.Request, id api.TemplateId) {
	t, ok := h.template(w, r, id)
	if !ok {
		return
	}
	out, err := h.svc.usage(r.Context(), principal.From(r.Context()), t)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func (s *Service) usage(ctx context.Context, p *principal.Principal, t db.MessageTemplate) (api.TemplateUsage, error) {
	out := api.TemplateUsage{Campaigns: []api.TemplateUse{}, Automations: []api.TemplateUse{}, Offers: []api.TemplateUse{}}
	may := func(perm string) bool { return p != nil && p.Has(perm) }
	st, err := s.editState(ctx, s.q, t, time.Now())
	if err != nil {
		return out, err
	}
	out.Edit = api.TemplateEditState{Allowed: st.Reason == "", Reason: nonEmpty(st.Reason), CategoryLocked: st.CategoryLocked,
		Limited: st.Limited, NextAt: st.NextAt}
	if st.Limited {
		out.Edit.Left24h, out.Edit.Left30d = &st.LeftDay, &st.LeftMonth
	}
	if out.CampaignCount, err = s.q.CountTemplateCampaigns(ctx, db.CountTemplateCampaignsParams{AccountID: t.AccountID, TemplateName: t.Name, Language: t.Language}); err != nil {
		return out, err
	}
	if may("campaigns.read") {
		rows, err := s.q.TemplateCampaigns(ctx, db.TemplateCampaignsParams{AccountID: t.AccountID, TemplateName: t.Name, Language: t.Language, Lim: 50})
		if err != nil {
			return out, err
		}
		for _, c := range rows {
			out.Campaigns = append(out.Campaigns, api.TemplateUse{Id: c.ID, Name: c.Name, Status: &c.Status})
		}
	}
	if len(st.Campaigns) > 0 && (may("campaigns.read") || may("templates.manage") || may("templates.create")) {
		blocking := make([]api.TemplateUse, len(st.Campaigns))
		for i, c := range st.Campaigns {
			blocking[i] = api.TemplateUse{Id: c.ID, Name: c.Name, Status: &c.Status}
		}
		out.Edit.Campaigns = &blocking
	}
	autos, err := s.q.AutomationsMentioning(ctx, t.Name)
	if err != nil {
		return out, err
	}
	for _, a := range autos {
		var steps any
		if json.Unmarshal(a.Steps, &steps) != nil || !sendsTemplate(steps, t.Name, t.Language) {
			continue
		}
		out.AutomationCount++
		if may("automations.read") {
			out.Automations = append(out.Automations, api.TemplateUse{Id: a.ID, Name: a.Name, Active: &a.Active})
		}
	}
	offers, err := s.q.TemplateOffers(ctx, &t.ID)
	if err != nil {
		return out, err
	}
	for _, o := range offers {
		out.Offers = append(out.Offers, api.TemplateUse{Id: o.ID, Name: o.Title})
	}
	out.CustomerMessages, err = s.q.TemplateUsedByCustomers(ctx, db.TemplateUsedByCustomersParams{TemplateName: t.Name, Language: t.Language})
	return out, err
}

// sendsTemplate finds a step {"template": {"name", "language"}} at any
// depth of an automation's steps.
func sendsTemplate(v any, name, language string) bool {
	switch x := v.(type) {
	case []any:
		return slices.ContainsFunc(x, func(e any) bool { return sendsTemplate(e, name, language) })
	case map[string]any:
		if t, ok := x["template"].(map[string]any); ok && t["name"] == name && t["language"] == language {
			return true
		}
		for _, e := range x {
			if sendsTemplate(e, name, language) {
				return true
			}
		}
	}
	return false
}

// GetTemplateStats implements api.ServerInterface.
func (h *Handler) GetTemplateStats(w http.ResponseWriter, r *http.Request, id api.TemplateId, p api.GetTemplateStatsParams) {
	t, ok := h.template(w, r, id)
	if !ok {
		return
	}
	to := time.Now().UTC()
	if p.To != nil {
		to = *p.To
	}
	from := to.Add(-30 * 24 * time.Hour)
	if p.From != nil {
		from = *p.From
	}
	if !from.Before(to) || to.Sub(from) > maxStatsPeriod {
		httpx.WriteError(w, r, apperr.Validation("from", "Choose a period of at most 366 days."), h.log)
		return
	}
	ctx := r.Context()
	c, err := h.svc.q.TemplateCampaignFigures(ctx, db.TemplateCampaignFiguresParams{AccountID: t.AccountID, TemplateName: t.Name, Language: t.Language, FromAt: &from, ToAt: &to})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	m, err := h.svc.q.TemplateMessageFigures(ctx, db.TemplateMessageFiguresParams{AccountID: t.AccountID, TemplateName: t.Name, Language: t.Language, FromAt: from, ToAt: to})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.TemplateStats{From: from, To: to, Sent: c.Sent + m.Sent, Delivered: c.Delivered + m.Delivered,
		Read: c.Read + m.Read, Replied: c.Replied + m.Replied, Failed: c.Failed + m.Failed})
}

// TemplateEditApproval is TemplateApproval for an edit of the submitted
// template t.
type TemplateEditApproval func(ctx context.Context, p *principal.Principal, t db.MessageTemplate, req api.UpdateTemplateRequest) (*api.ApprovalRequest, error)

// SetTemplateEditApproval installs the approval check of template edits.
func (h *Handler) SetTemplateEditApproval(f TemplateEditApproval) { h.editApproval = f }

func editInput(req api.UpdateTemplateRequest) TemplateEdit {
	comps, _ := json.Marshal(req.Components)
	e := TemplateEdit{Components: comps}
	if req.Category != nil {
		e.Category = string(*req.Category)
	}
	if req.ParameterFormat != nil {
		e.ParameterFormat = string(*req.ParameterFormat)
	}
	return e
}

// UpdateTemplate implements api.ServerInterface. Who may create a template
// with the company's approval edits one the same way (202).
func (h *Handler) UpdateTemplate(w http.ResponseWriter, r *http.Request, id api.TemplateId) {
	var req api.UpdateTemplateRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if p := principal.From(r.Context()); h.editApproval != nil && p != nil && !p.Has("templates.manage") {
		// Nobody should approve what Meta would refuse anyway.
		t, err := h.svc.CheckTemplateEdit(r.Context(), id, editInput(req))
		if err != nil {
			httpx.WriteError(w, r, err, h.log)
			return
		}
		ar, err := h.editApproval(r.Context(), p, t, req)
		if err != nil {
			httpx.WriteError(w, r, err, h.log)
			return
		}
		if ar != nil {
			httpx.JSON(w, r, http.StatusAccepted, ar)
			return
		}
	}
	t, err := h.ResubmitTemplate(r.Context(), id, req)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, t)
}

// ResubmitTemplate sends the edit to Meta as the context's caller (an
// approved request runs it as the requester).
func (h *Handler) ResubmitTemplate(ctx context.Context, id uuid.UUID, req api.UpdateTemplateRequest) (api.Template, error) {
	t, err := h.svc.EditTemplate(ctx, id, editInput(req))
	if err != nil {
		return api.Template{}, err
	}
	return h.templateDetail(ctx, t.ID)
}
