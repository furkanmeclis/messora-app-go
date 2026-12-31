package answerreview

import (
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the answer reviews.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) write(w http.ResponseWriter, r *http.Request, v any, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, v)
}

func (h *Handler) done(w http.ResponseWriter, r *http.Request, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// toAPI leaves out whose review it is: the member knows, and nobody else is
// told.
func toAPI(v Review) api.AnswerReview {
	r := v.AnswerReview
	out := api.AnswerReview{Id: r.ID, Status: api.AnswerReviewStatus(r.Status), Answer: v.Answer, AnsweredAt: r.AnsweredAt, CustomerHidden: v.Hidden,
		Topic: api.AnswerReviewTopicName(r.Topic), Helped: api.AnswerReviewHelped(r.Helped), HelpedReason: r.HelpedReason,
		Tone: api.AnswerReviewTone(r.Tone), ToneReason: r.ToneReason, Facts: api.AnswerReviewFacts(r.Facts), FactsReason: r.FactsReason,
		FactsSources: append([]string{}, r.FactsSources...), Suggestion: r.Suggestion, SeenAt: r.SeenAt, Objection: r.Objection,
		ObjectedAt: r.ObjectedAt, DecidedAt: r.DecidedAt, DecisionNote: r.DecisionNote, CreatedAt: r.CreatedAt}
	if !v.Hidden {
		out.Conversation = &api.AnswerReviewConversation{Id: r.ConversationID, Customer: v.Customer}
	}
	return out
}

func list(in []Review) []api.AnswerReview {
	out := make([]api.AnswerReview, len(in))
	for i, v := range in {
		out[i] = toAPI(v)
	}
	return out
}

func (h *Handler) state(w http.ResponseWriter, r *http.Request, err error) {
	var s State
	p := principal.From(r.Context())
	if err == nil {
		s, err = h.svc.State(r.Context(), p)
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.AnswerReviewState{Available: s.Available(), NeedsPermit: s.Platform && s.NeedsPermit, Enabled: s.On(), Managers: s.Managers(),
		CanChange: p.Has(PermSettings), CanDecide: p.Has(PermDecide), RetentionDays: RetentionDays, Reviews: s.Reviews, Unseen: s.Unseen, Objections: s.Objections}
	if s.On() {
		out.EnabledAt = &s.Since
	}
	if s.Managers() {
		out.ManagersAt = s.ManagersAt
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetAnswerReviewState implements api.ServerInterface.
func (h *Handler) GetAnswerReviewState(w http.ResponseWriter, r *http.Request) { h.state(w, r, nil) }

// SetAnswerReviewSettings implements api.ServerInterface.
func (h *Handler) SetAnswerReviewSettings(w http.ResponseWriter, r *http.Request) {
	var req api.AnswerReviewSettings
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.state(w, r, h.svc.Set(r.Context(), principal.From(r.Context()), req.Enabled, req.Managers))
}

// ListMyAnswerReviews implements api.ServerInterface.
func (h *Handler) ListMyAnswerReviews(w http.ResponseWriter, r *http.Request, params api.ListMyAnswerReviewsParams) {
	var before *uuid.UUID
	if params.Cursor != nil && *params.Cursor != "" {
		id, err := uuid.Parse(*params.Cursor)
		if err != nil {
			httpx.WriteError(w, r, apperr.Validation("cursor", "Unknown cursor."), h.log)
			return
		}
		before = &id
	}
	rows, next, err := h.svc.Mine(r.Context(), principal.From(r.Context()), before)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	cursor := ""
	if next != nil {
		cursor = next.String()
	}
	httpx.JSONPage(w, r, http.StatusOK, list(rows), cursor)
}

// ExportMyAnswerReviews implements api.ServerInterface.
func (h *Handler) ExportMyAnswerReviews(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.All(r.Context(), principal.From(r.Context()))
	h.write(w, r, list(rows), err)
}

// SeeAnswerReviews implements api.ServerInterface.
func (h *Handler) SeeAnswerReviews(w http.ResponseWriter, r *http.Request) {
	var req api.SeeAnswerReviewsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.done(w, r, h.svc.See(r.Context(), principal.From(r.Context()), req.Ids))
}

// ListAnswerReviewTopics implements api.ServerInterface.
func (h *Handler) ListAnswerReviewTopics(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.Topics(r.Context(), principal.From(r.Context()))
	out := make([]api.AnswerReviewTopic, len(rows))
	for i, t := range rows {
		out[i] = api.AnswerReviewTopic{Topic: api.AnswerReviewTopicName(t.Topic), Issue: api.AnswerReviewTopicIssue(t.Issue), Conversations: t.Conversations,
			Examples: make([]api.AnswerReviewExample, len(t.Examples))}
		for j, e := range t.Examples {
			out[i].Examples[j] = api.AnswerReviewExample{Conversation: api.AnswerReviewConversation{Id: e.ConversationID, Customer: e.Customer}, Reason: e.Reason,
				AnsweredAt: e.At}
		}
	}
	h.write(w, r, out, err)
}

// ListAnswerReviewObjections implements api.ServerInterface.
func (h *Handler) ListAnswerReviewObjections(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.Objections(r.Context(), principal.From(r.Context()))
	h.write(w, r, list(rows), err)
}

// ObjectToAnswerReview implements api.ServerInterface.
func (h *Handler) ObjectToAnswerReview(w http.ResponseWriter, r *http.Request, id api.AnswerReviewId) {
	var req api.ObjectToAnswerReviewRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.Object(r.Context(), principal.From(r.Context()), id, req.Reason)
	h.write(w, r, toAPI(v), err)
}

// DecideAnswerReview implements api.ServerInterface.
func (h *Handler) DecideAnswerReview(w http.ResponseWriter, r *http.Request, id api.AnswerReviewId) {
	var req api.DecideAnswerReviewRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	note := ""
	if req.Note != nil {
		note = *req.Note
	}
	h.done(w, r, h.svc.Decide(r.Context(), principal.From(r.Context()), id, req.Accept, note))
}

// GetPlatformAnswerReviews implements api.ServerInterface.
func (h *Handler) GetPlatformAnswerReviews(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Platform(r.Context())
	h.write(w, r, v, err)
}

// UpdatePlatformAnswerReviews implements api.ServerInterface.
func (h *Handler) UpdatePlatformAnswerReviews(w http.ResponseWriter, r *http.Request) {
	var req api.UpdatePlatformAnswerReviewsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.SetPlatform(r.Context(), req.Enabled, req.Reason)
	h.write(w, r, v, err)
}

// GetPlatformTenantAnswerReviews implements api.ServerInterface.
func (h *Handler) GetPlatformTenantAnswerReviews(w http.ResponseWriter, r *http.Request, id api.TenantId) {
	v, err := h.svc.TenantState(r.Context(), id)
	h.write(w, r, v, err)
}

// PermitPlatformTenantAnswerReviews implements api.ServerInterface.
func (h *Handler) PermitPlatformTenantAnswerReviews(w http.ResponseWriter, r *http.Request, id api.TenantId) {
	var req api.PermitAnswerReviewsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.Permit(r.Context(), id, req.Permitted, req.Reason)
	h.write(w, r, v, err)
}
