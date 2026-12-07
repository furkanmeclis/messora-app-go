package extensions

import (
	"log/slog"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Handler serves the market's operations (workspace and admin panel).
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

// langOf is the requested language, else the workspace language.
func (h *Handler) langOf(r *http.Request, l *api.Locale) string {
	if l != nil && *l != "" {
		return string(*l)
	}
	return consent.WorkspaceLocale(r.Context(), h.svc.q)
}

// ListExtensions implements api.ServerInterface.
func (h *Handler) ListExtensions(w http.ResponseWriter, r *http.Request, p api.ListExtensionsParams) {
	out, err := h.svc.List(r.Context(), h.langOf(r, p.Lang))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetExtension implements api.ServerInterface.
func (h *Handler) GetExtension(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, p api.GetExtensionParams) {
	out, err := h.svc.Detail(r.Context(), key, h.langOf(r, p.Lang))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListExtensionInstallations implements api.ServerInterface.
func (h *Handler) ListExtensionInstallations(w http.ResponseWriter, r *http.Request, p api.ListExtensionInstallationsParams) {
	out, err := h.svc.Installed(r.Context(), h.langOf(r, p.Lang))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// InstallExtension implements api.ServerInterface.
func (h *Handler) InstallExtension(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	var req api.InstallExtensionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if !req.AcceptPrivacy {
		httpx.WriteError(w, r, apperr.Validation("accept_privacy", "Accept the privacy declaration to install the extension."), h.log)
		return
	}
	in := Install{Key: key, PrivacyVersion: req.PrivacyVersion}
	if req.Lang != nil {
		in.Lang = string(*req.Lang)
	}
	out, created, err := h.svc.Install(r.Context(), in)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	httpx.JSON(w, r, status, out)
}

// UninstallExtension implements api.ServerInterface.
func (h *Handler) UninstallExtension(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	out, err := h.svc.Uninstall(r.Context(), key)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
