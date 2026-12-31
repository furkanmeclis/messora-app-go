package presence

import (
	"log/slog"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves a member's own status.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) write(w http.ResponseWriter, r *http.Request, m db.MemberStatus, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.MemberStatus{UserId: m.UserID, Status: api.MemberStatusValue(m.Status), BackAt: m.BackAt, Auto: m.Auto,
		UpdatedAt: m.UpdatedAt})
}

// GetMyStatus implements api.ServerInterface.
func (h *Handler) GetMyStatus(w http.ResponseWriter, r *http.Request) {
	st, err := h.svc.Mine(r.Context(), principal.From(r.Context()))
	h.write(w, r, st, err)
}

// SetMyStatus implements api.ServerInterface.
func (h *Handler) SetMyStatus(w http.ResponseWriter, r *http.Request) {
	var req api.MemberStatusInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	st, err := h.svc.SetMine(r.Context(), principal.From(r.Context()), string(req.Status), req.BackAt)
	h.write(w, r, st, err)
}
