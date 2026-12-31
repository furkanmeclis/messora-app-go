package feedback

import (
	"log/slog"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Handler serves the feedback engine's operations.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func respond[T any](h *Handler, w http.ResponseWriter, r *http.Request, status int, v T, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, v)
}

func done(h *Handler, w http.ResponseWriter, r *http.Request, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

func decode[T any](h *Handler, w http.ResponseWriter, r *http.Request) (T, bool) {
	var v T
	if err := httpx.Decode(r, &v); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return v, false
	}
	return v, true
}

// ── Workspace ──────────────────────────────────────────────────────────────

// GetFeedbackState implements api.ServerInterface.
func (h *Handler) GetFeedbackState(w http.ResponseWriter, r *http.Request, p api.GetFeedbackStateParams) {
	v, err := h.svc.State(r.Context(), p.Locale)
	respond(h, w, r, http.StatusOK, v, err)
}

// SetFeedbackFrequency implements api.ServerInterface.
func (h *Handler) SetFeedbackFrequency(w http.ResponseWriter, r *http.Request, p api.SetFeedbackFrequencyParams) {
	if req, ok := decode[api.FeedbackFrequencyRequest](h, w, r); ok {
		v, err := h.svc.SetFrequency(r.Context(), p.Locale, req)
		respond(h, w, r, http.StatusOK, v, err)
	}
}

// ClaimFeedbackInvitation implements api.ServerInterface.
func (h *Handler) ClaimFeedbackInvitation(w http.ResponseWriter, r *http.Request, p api.ClaimFeedbackInvitationParams) {
	v, err := h.svc.Claim(r.Context(), p.Locale)
	respond(h, w, r, http.StatusOK, v, err)
}

// PostponeFeedbackInvitation implements api.ServerInterface.
func (h *Handler) PostponeFeedbackInvitation(w http.ResponseWriter, r *http.Request, p api.PostponeFeedbackInvitationParams) {
	v, err := h.svc.Later(r.Context(), p.Locale)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetFeedbackForm implements api.ServerInterface.
func (h *Handler) GetFeedbackForm(w http.ResponseWriter, r *http.Request, p api.GetFeedbackFormParams) {
	v, err := h.svc.Form(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// SubmitFeedbackResponse implements api.ServerInterface.
func (h *Handler) SubmitFeedbackResponse(w http.ResponseWriter, r *http.Request, p api.SubmitFeedbackResponseParams) {
	if req, ok := decode[api.FeedbackResponseRequest](h, w, r); ok {
		v, err := h.svc.Submit(r.Context(), p.Locale, req)
		respond(h, w, r, http.StatusCreated, v, err)
	}
}

// AllowFeedbackListing implements api.ServerInterface.
func (h *Handler) AllowFeedbackListing(w http.ResponseWriter, r *http.Request, p api.AllowFeedbackListingParams) {
	if req, ok := decode[api.FeedbackListingRequest](h, w, r); ok {
		v, err := h.svc.AllowListing(r.Context(), p.Locale, req)
		respond(h, w, r, http.StatusCreated, v, err)
	}
}

// ListFeedbackPermissions implements api.ServerInterface.
func (h *Handler) ListFeedbackPermissions(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Permissions(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// WithdrawFeedbackPermission implements api.ServerInterface.
func (h *Handler) WithdrawFeedbackPermission(w http.ResponseWriter, r *http.Request, id api.FeedbackPermissionId) {
	v, err := h.svc.Withdraw(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// ReportModuleUsage implements api.ServerInterface.
func (h *Handler) ReportModuleUsage(w http.ResponseWriter, r *http.Request) {
	if req, ok := decode[api.ModuleUsageRequest](h, w, r); ok {
		done(h, w, r, h.svc.CountUsage(r.Context(), req))
	}
}

// ── Platform ───────────────────────────────────────────────────────────────

// GetPlatformFeedbackSettings implements api.ServerInterface.
func (h *Handler) GetPlatformFeedbackSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Settings(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformFeedbackSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformFeedbackSettings(w http.ResponseWriter, r *http.Request) {
	if req, ok := decode[api.PlatformFeedbackSettings](h, w, r); ok {
		v, err := h.svc.SaveSettings(r.Context(), req)
		respond(h, w, r, http.StatusOK, v, err)
	}
}

// ListPlatformFeedbackQuestionSets implements api.ServerInterface.
func (h *Handler) ListPlatformFeedbackQuestionSets(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.QuestionSets(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformFeedbackQuestionSet implements api.ServerInterface.
func (h *Handler) UpdatePlatformFeedbackQuestionSet(w http.ResponseWriter, r *http.Request, key api.FeedbackQuestionSetKey) {
	if req, ok := decode[api.PlatformFeedbackQuestionSetInput](h, w, r); ok {
		v, err := h.svc.SaveQuestionSet(r.Context(), string(key), req)
		respond(h, w, r, http.StatusOK, v, err)
	}
}

// ListPlatformFeedbackResponses implements api.ServerInterface.
func (h *Handler) ListPlatformFeedbackResponses(w http.ResponseWriter, r *http.Request, p api.ListPlatformFeedbackResponsesParams) {
	v, err := h.svc.Responses(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformFeedbackResponse implements api.ServerInterface.
func (h *Handler) UpdatePlatformFeedbackResponse(w http.ResponseWriter, r *http.Request, id api.FeedbackResponseId) {
	if req, ok := decode[api.PlatformFeedbackPatch](h, w, r); ok {
		v, err := h.svc.UpdateResponse(r.Context(), id, req)
		respond(h, w, r, http.StatusOK, v, err)
	}
}

// GetPlatformFeedbackStats implements api.ServerInterface.
func (h *Handler) GetPlatformFeedbackStats(w http.ResponseWriter, r *http.Request, p api.GetPlatformFeedbackStatsParams) {
	v, err := h.svc.Stats(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformFeedbackPublications implements api.ServerInterface.
func (h *Handler) ListPlatformFeedbackPublications(w http.ResponseWriter, r *http.Request, p api.ListPlatformFeedbackPublicationsParams) {
	v, err := h.svc.Publications(r.Context(), p.State)
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformFeedbackPublication implements api.ServerInterface.
func (h *Handler) UpdatePlatformFeedbackPublication(w http.ResponseWriter, r *http.Request, id api.FeedbackPublicationId) {
	if req, ok := decode[api.PlatformFeedbackPublicationPatch](h, w, r); ok {
		done(h, w, r, h.svc.Mark(r.Context(), id, req))
	}
}
