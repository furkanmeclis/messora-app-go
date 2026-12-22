package iys

import (
	"log/slog"
	"net/http"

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
