package iys

import (
	"log/slog"
	"net/http"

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
