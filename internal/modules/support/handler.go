package support

import (
	"log/slog"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Handler serves the support operations of workspaces and of the platform
// admin panel.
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

func decode[T any](h *Handler, w http.ResponseWriter, r *http.Request) (T, bool) {
	var v T
	if err := httpx.Decode(r, &v); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return v, false
	}
	return v, true
}

// ── Workspace ──────────────────────────────────────────────────────────────

// GetSupportOptions implements api.ServerInterface.
func (h *Handler) GetSupportOptions(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Options(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// GetSupportSummary implements api.ServerInterface.
func (h *Handler) GetSupportSummary(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Summary(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// ListSupportTickets implements api.ServerInterface.
func (h *Handler) ListSupportTickets(w http.ResponseWriter, r *http.Request, p api.ListSupportTicketsParams) {
	v, err := h.svc.List(r.Context(), p.Status, p.Mine != nil && *p.Mine)
	respond(h, w, r, http.StatusOK, v, err)
}

// CreateSupportTicket implements api.ServerInterface.
func (h *Handler) CreateSupportTicket(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.CreateSupportTicketRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Create(r.Context(), req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// GetSupportTicket implements api.ServerInterface.
func (h *Handler) GetSupportTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	v, err := h.svc.Get(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// ReplySupportTicket implements api.ServerInterface.
func (h *Handler) ReplySupportTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	req, ok := decode[api.SupportReplyRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Reply(r.Context(), id, req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// CloseSupportTicket implements api.ServerInterface.
func (h *Handler) CloseSupportTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	v, err := h.svc.SetStatus(r.Context(), id, "closed")
	respond(h, w, r, http.StatusOK, v, err)
}

// ReopenSupportTicket implements api.ServerInterface.
func (h *Handler) ReopenSupportTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	v, err := h.svc.SetStatus(r.Context(), id, "open")
	respond(h, w, r, http.StatusOK, v, err)
}

// RateSupportTicket implements api.ServerInterface.
func (h *Handler) RateSupportTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	req, ok := decode[api.SupportRatingRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Rate(r.Context(), id, req)
	respond(h, w, r, http.StatusOK, v, err)
}

// UploadSupportAttachment implements api.ServerInterface.
func (h *Handler) UploadSupportAttachment(w http.ResponseWriter, r *http.Request, p api.UploadSupportAttachmentParams) {
	v, err := h.svc.Upload(r.Context(), p.Filename, r.Header.Get("Content-Type"), r.Body)
	respond(h, w, r, http.StatusCreated, v, err)
}

// DownloadSupportAttachment implements api.ServerInterface.
func (h *Handler) DownloadSupportAttachment(w http.ResponseWriter, r *http.Request, id api.AttachmentId) {
	if err := h.svc.Download(w, r, id); err != nil {
		httpx.WriteError(w, r, err, h.log)
	}
}

// CreateFeedback implements api.ServerInterface.
func (h *Handler) CreateFeedback(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.CreateFeedbackRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.CreateFeedback(r.Context(), req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// ── Platform ───────────────────────────────────────────────────────────────

// ListPlatformSupportTickets implements api.ServerInterface.
func (h *Handler) ListPlatformSupportTickets(w http.ResponseWriter, r *http.Request, p api.ListPlatformSupportTicketsParams) {
	v, err := h.svc.PlatformList(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformSupportTicket implements api.ServerInterface.
func (h *Handler) GetPlatformSupportTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	v, err := h.svc.PlatformGet(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformSupportTicket implements api.ServerInterface.
func (h *Handler) UpdatePlatformSupportTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	req, ok := decode[api.PlatformSupportTicketPatch](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.PlatformUpdate(r.Context(), id, req)
	respond(h, w, r, http.StatusOK, v, err)
}

// ReplyPlatformSupportTicket implements api.ServerInterface.
func (h *Handler) ReplyPlatformSupportTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	req, ok := decode[api.PlatformSupportReplyRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.PlatformReply(r.Context(), id, req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// UploadPlatformSupportAttachment implements api.ServerInterface.
func (h *Handler) UploadPlatformSupportAttachment(w http.ResponseWriter, r *http.Request, id api.TicketId, p api.UploadPlatformSupportAttachmentParams) {
	v, err := h.svc.PlatformUpload(r.Context(), id, p.Filename, r.Header.Get("Content-Type"), r.Body)
	respond(h, w, r, http.StatusCreated, v, err)
}

// DownloadPlatformSupportAttachment implements api.ServerInterface.
func (h *Handler) DownloadPlatformSupportAttachment(w http.ResponseWriter, r *http.Request, id api.AttachmentId) {
	if err := h.svc.PlatformDownload(w, r, id); err != nil {
		httpx.WriteError(w, r, err, h.log)
	}
}

// MergePlatformSupportTicket implements api.ServerInterface.
func (h *Handler) MergePlatformSupportTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	req, ok := decode[api.PlatformSupportMergeRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.PlatformMerge(r.Context(), id, req.IntoTicketId)
	respond(h, w, r, http.StatusOK, v, err)
}

// StartPlatformSupportTicketAccess implements api.ServerInterface.
func (h *Handler) StartPlatformSupportTicketAccess(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	req, ok := decode[api.PlatformSupportAccessRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.PlatformSupportAccess(r.Context(), id, req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// ListPlatformSupportAdmins implements api.ServerInterface.
func (h *Handler) ListPlatformSupportAdmins(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.PlatformAdmins(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformSupportSettings implements api.ServerInterface.
func (h *Handler) GetPlatformSupportSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Settings(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformSupportSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformSupportSettings(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.SupportSettings](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SaveSettings(r.Context(), req)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformCannedResponses implements api.ServerInterface.
func (h *Handler) ListPlatformCannedResponses(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Canned(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// CreatePlatformCannedResponse implements api.ServerInterface.
func (h *Handler) CreatePlatformCannedResponse(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.CannedResponseInput](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.CreateCanned(r.Context(), req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// UpdatePlatformCannedResponse implements api.ServerInterface.
func (h *Handler) UpdatePlatformCannedResponse(w http.ResponseWriter, r *http.Request, id api.CannedResponseId) {
	req, ok := decode[api.CannedResponsePatch](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.UpdateCanned(r.Context(), id, req)
	respond(h, w, r, http.StatusOK, v, err)
}

// DeletePlatformCannedResponse implements api.ServerInterface.
func (h *Handler) DeletePlatformCannedResponse(w http.ResponseWriter, r *http.Request, id api.CannedResponseId) {
	if err := h.svc.DeleteCanned(r.Context(), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// ListPlatformFeedback implements api.ServerInterface.
func (h *Handler) ListPlatformFeedback(w http.ResponseWriter, r *http.Request, p api.ListPlatformFeedbackParams) {
	v, err := h.svc.PlatformFeedback(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformFeedback implements api.ServerInterface.
func (h *Handler) UpdatePlatformFeedback(w http.ResponseWriter, r *http.Request, id api.FeedbackId) {
	req, ok := decode[api.PlatformFeedbackPatch](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.UpdateFeedback(r.Context(), id, req)
	respond(h, w, r, http.StatusOK, v, err)
}

// ConvertPlatformFeedback implements api.ServerInterface.
func (h *Handler) ConvertPlatformFeedback(w http.ResponseWriter, r *http.Request, id api.FeedbackId) {
	req, ok := decode[api.PlatformFeedbackConvertRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.ConvertFeedback(r.Context(), id, req)
	respond(h, w, r, http.StatusCreated, v, err)
}
