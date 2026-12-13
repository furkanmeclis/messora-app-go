package mcp

import (
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the panel's MCP operations: the consent screen, the
// connected apps and the platform admin panel's list.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func decode[T any](h *Handler, w http.ResponseWriter, r *http.Request) (T, bool) {
	var v T
	if err := httpx.Decode(r, &v); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return v, false
	}
	return v, true
}

func respond[T any](h *Handler, w http.ResponseWriter, r *http.Request, v T, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, v)
}

// PreviewOAuthConsent implements api.ServerInterface.
func (h *Handler) PreviewOAuthConsent(w http.ResponseWriter, r *http.Request) {
	in, ok := decode[api.OAuthAuthorizationRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Preview(r.Context(), principal.From(r.Context()), in)
	respond(h, w, r, v, err)
}

// DecideOAuthConsent implements api.ServerInterface.
func (h *Handler) DecideOAuthConsent(w http.ResponseWriter, r *http.Request) {
	in, ok := decode[api.OAuthConsentDecision](h, w, r)
	if !ok {
		return
	}
	to, err := h.svc.Decide(r.Context(), principal.From(r.Context()), in)
	respond(h, w, r, map[string]string{"redirect_url": to}, err)
}

// GetMCPInfo implements api.ServerInterface.
func (h *Handler) GetMCPInfo(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Info(r.Context(), principal.From(r.Context()))
	respond(h, w, r, v, err)
}

// ListMCPConnections implements api.ServerInterface.
func (h *Handler) ListMCPConnections(w http.ResponseWriter, r *http.Request, p api.ListMCPConnectionsParams) {
	all := p.Scope != nil && *p.Scope == api.ListMCPConnectionsParamsScopeWorkspace
	v, err := h.svc.Connections(r.Context(), principal.From(r.Context()), all)
	respond(h, w, r, v, err)
}

// RevokeMCPConnection implements api.ServerInterface.
func (h *Handler) RevokeMCPConnection(w http.ResponseWriter, r *http.Request, id api.ConnectionId) {
	if err := h.svc.RevokeConnection(r.Context(), principal.From(r.Context()), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// ListPlatformMCPConnections implements api.ServerInterface.
func (h *Handler) ListPlatformMCPConnections(w http.ResponseWriter, r *http.Request, p api.ListPlatformMCPConnectionsParams) {
	out, total, err := h.svc.PlatformConnections(r.Context(), p)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out.Meta = api.Meta{RequestId: httpx.RequestIDFrom(r.Context()), Total: &total}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_ = json.NewEncoder(w).Encode(out)
}

// RevokePlatformMCPConnection implements api.ServerInterface.
func (h *Handler) RevokePlatformMCPConnection(w http.ResponseWriter, r *http.Request, id api.ConnectionId) {
	if err := h.svc.PlatformRevoke(r.Context(), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// PreviewPlatformOAuthConsent implements api.ServerInterface.
func (h *Handler) PreviewPlatformOAuthConsent(w http.ResponseWriter, r *http.Request) {
	in, ok := decode[api.OAuthAuthorizationRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.AdminPreview(r.Context(), principal.From(r.Context()), in)
	respond(h, w, r, v, err)
}

// DecidePlatformOAuthConsent implements api.ServerInterface.
func (h *Handler) DecidePlatformOAuthConsent(w http.ResponseWriter, r *http.Request) {
	in, ok := decode[api.OAuthConsentDecision](h, w, r)
	if !ok {
		return
	}
	to, err := h.svc.AdminDecide(r.Context(), principal.From(r.Context()), in)
	respond(h, w, r, map[string]string{"redirect_url": to}, err)
}

// GetPlatformAdminMCPInfo implements api.ServerInterface.
func (h *Handler) GetPlatformAdminMCPInfo(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.AdminInfo(r.Context())
	respond(h, w, r, v, err)
}

// ListPlatformAdminMCPConnections implements api.ServerInterface.
func (h *Handler) ListPlatformAdminMCPConnections(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.AdminConnections(r.Context(), principal.From(r.Context()))
	respond(h, w, r, v, err)
}

// RevokePlatformAdminMCPConnection implements api.ServerInterface.
func (h *Handler) RevokePlatformAdminMCPConnection(w http.ResponseWriter, r *http.Request, id api.ConnectionId) {
	if err := h.svc.AdminRevokeConnection(r.Context(), principal.From(r.Context()), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}
