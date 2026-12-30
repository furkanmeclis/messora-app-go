package clickfix

import (
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Handler serves the connection's operations.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) respond(w http.ResponseWriter, r *http.Request, v any, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if v == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	httpx.JSON(w, r, http.StatusOK, v)
}

// ExchangeConnectCode implements api.ServerInterface. It is public, served
// outside the guard (internal/app), so it checks its input itself.
func (h *Handler) ExchangeConnectCode(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var in api.ConnectTokenRequest
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if in.GrantType != api.AuthorizationCode || len(in.Code) > 200 || len(in.CodeVerifier) < 43 || len(in.CodeVerifier) > 128 {
		httpx.WriteError(w, r, errInvalidGrant, h.log)
		return
	}
	out, err := h.svc.Exchange(r.Context(), in)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(out) //nolint:gosec // the key is shown once, to the client that proved itself
}

// RevokeConnect implements api.ServerInterface.
func (h *Handler) RevokeConnect(w http.ResponseWriter, r *http.Request) {
	var in api.ConnectRevokeRequest
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.respond(w, r, nil, h.svc.EndOwn(r.Context(), in.ConnectionId))
}

// GetConnection implements api.ServerInterface.
func (h *Handler) GetConnection(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.State(r.Context())
	h.respond(w, r, v, err)
}

// ActivateConnection implements api.ServerInterface.
func (h *Handler) ActivateConnection(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Activate(r.Context())
	h.respond(w, r, v, err)
}

// ListClickfixConnections implements api.ServerInterface.
func (h *Handler) ListClickfixConnections(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Overview(r.Context())
	h.respond(w, r, v, err)
}

// UpdateClickfixConnection implements api.ServerInterface.
func (h *Handler) UpdateClickfixConnection(w http.ResponseWriter, r *http.Request, connectionID uuid.UUID) {
	var in api.UpdateClickfixConnectionRequest
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.Update(r.Context(), connectionID, in)
	h.respond(w, r, v, err)
}

// DeleteClickfixConnection implements api.ServerInterface.
func (h *Handler) DeleteClickfixConnection(w http.ResponseWriter, r *http.Request, connectionID uuid.UUID) {
	h.respond(w, r, nil, h.svc.Disconnect(r.Context(), connectionID))
}

// PreviewClickfixConnect implements api.ServerInterface.
func (h *Handler) PreviewClickfixConnect(w http.ResponseWriter, r *http.Request) {
	var in api.ClickfixConnectRequest
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.Preview(r.Context(), in)
	h.respond(w, r, v, err)
}

// DecideClickfixConnect implements api.ServerInterface.
func (h *Handler) DecideClickfixConnect(w http.ResponseWriter, r *http.Request) {
	var in api.ClickfixConnectDecision
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	to, err := h.svc.Decide(r.Context(), in)
	h.respond(w, r, map[string]string{"redirect_url": to}, err)
}
