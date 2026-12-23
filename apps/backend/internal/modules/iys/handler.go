package iys

import (
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"

	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Handler serves the İYS endpoints (company and platform admin).
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) respond(w http.ResponseWriter, r *http.Request, status int, v any, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, v)
}

// GetIysStatus implements api.ServerInterface.
func (h *Handler) GetIysStatus(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Status(r.Context())
	h.respond(w, r, http.StatusOK, v, err)
}

// GetIysSettings implements api.ServerInterface.
func (h *Handler) GetIysSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Settings(r.Context())
	h.respond(w, r, http.StatusOK, v, err)
}

// UpdateIysSettings implements api.ServerInterface.
func (h *Handler) UpdateIysSettings(w http.ResponseWriter, r *http.Request) {
	var in api.IysSettingsInput
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.UpdateSettings(r.Context(), in)
	h.respond(w, r, http.StatusOK, v, err)
}

// TestIysConnection implements api.ServerInterface.
func (h *Handler) TestIysConnection(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.TestConnection(r.Context())
	h.respond(w, r, http.StatusOK, v, err)
}

// RecordIysGateChoice implements api.ServerInterface.
func (h *Handler) RecordIysGateChoice(w http.ResponseWriter, r *http.Request) {
	var in api.IysGateChoiceRequest
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if err := h.svc.RecordGateChoice(r.Context(), in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ListIysReports implements api.ServerInterface.
func (h *Handler) ListIysReports(w http.ResponseWriter, r *http.Request, params api.ListIysReportsParams) {
	var state *string
	if params.State != nil {
		v := string(*params.State)
		state = &v
	}
	limit := 0
	if params.Limit != nil {
		limit = *params.Limit
	}
	out, next, err := h.svc.Reports(r.Context(), state, params.Cursor, limit)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}

// ApproveIysReport implements api.ServerInterface.
func (h *Handler) ApproveIysReport(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	v, err := h.svc.Decide(r.Context(), id, true, "")
	h.respond(w, r, http.StatusOK, v, err)
}

// CancelIysReport implements api.ServerInterface.
func (h *Handler) CancelIysReport(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var in api.CancelIysReportJSONBody
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.Decide(r.Context(), id, false, in.Reason)
	h.respond(w, r, http.StatusOK, v, err)
}

// ListIysTemplateChecks implements api.ServerInterface.
func (h *Handler) ListIysTemplateChecks(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.TemplateChecks(r.Context())
	h.respond(w, r, http.StatusOK, v, err)
}

// ExportIysEvidence implements api.ServerInterface.
func (h *Handler) ExportIysEvidence(w http.ResponseWriter, r *http.Request, params api.ExportIysEvidenceParams) {
	from, to, err := h.svc.CheckEvidence(r.Context(), params.From.String(), params.To.String())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="messora-iys-evidence.csv"`)
	if err := h.svc.WriteEvidence(r.Context(), w, from, to); err != nil {
		h.log.ErrorContext(r.Context(), "iys evidence export", "err", err)
	}
}
