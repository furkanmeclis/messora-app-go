package extensions

import (
	"context"
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the market's operations (workspace and admin panel).
type Handler struct {
	svc     *Service
	contact ContactFunc
	log     *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, contact ContactFunc, log *slog.Logger) *Handler {
	return &Handler{svc: svc, contact: contact, log: log}
}

// ContactFunc returns the contact of a conversation the caller may read, else
// a not-found error.
type ContactFunc func(ctx context.Context, p *principal.Principal, conversation uuid.UUID) (uuid.UUID, error)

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
	if req.ContentLanguage != nil {
		in.ContentLanguage = string(*req.ContentLanguage)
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
func (h *Handler) UninstallExtension(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, p api.UninstallExtensionParams) {
	out, err := h.svc.Uninstall(r.Context(), key, p.DeleteMetaTemplates != nil && *p.DeleteMetaTemplates)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// RestoreExtensionItems implements api.ServerInterface.
func (h *Handler) RestoreExtensionItems(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	var req api.RestoreExtensionItemsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	var only []RestoreItem
	if req.Items != nil {
		for _, it := range *req.Items {
			only = append(only, RestoreItem{Kind: string(it.Kind), Key: it.Key})
		}
	}
	out, err := h.svc.Restore(r.Context(), key, only)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListExtensionConnections implements api.ServerInterface.
func (h *Handler) ListExtensionConnections(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	out, err := h.svc.Connections(r.Context(), key)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateExtensionConnection implements api.ServerInterface.
func (h *Handler) CreateExtensionConnection(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	var req api.CreateExtensionConnectionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	in := CreateConnection{Method: string(req.Method), Fields: req.Fields}
	if req.Name != nil {
		in.Name = *req.Name
	}
	out, err := h.svc.Connect(r.Context(), key, in)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, out)
}

// GetExtensionConnection implements api.ServerInterface.
func (h *Handler) GetExtensionConnection(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, id api.ExtensionConnectionId) {
	out, err := h.svc.Connection(r.Context(), key, id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdateExtensionConnection implements api.ServerInterface.
func (h *Handler) UpdateExtensionConnection(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, id api.ExtensionConnectionId) {
	var req api.UpdateExtensionConnectionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.svc.RenameConnection(r.Context(), key, id, req.Name)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// DeleteExtensionConnection implements api.ServerInterface.
func (h *Handler) DeleteExtensionConnection(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, id api.ExtensionConnectionId) {
	out, err := h.svc.Disconnect(r.Context(), key, id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CheckExtensionConnection implements api.ServerInterface.
func (h *Handler) CheckExtensionConnection(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, id api.ExtensionConnectionId) {
	out, err := h.svc.CheckConnection(r.Context(), key, id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusAccepted, out)
}

// ListExtensionAutomationPoints implements api.ServerInterface.
func (h *Handler) ListExtensionAutomationPoints(w http.ResponseWriter, r *http.Request, p api.ListExtensionAutomationPointsParams) {
	out, err := h.svc.AutomationPoints(r.Context(), h.langOf(r, p.Lang))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListExtensionsForAssistant implements api.ServerInterface.
func (h *Handler) ListExtensionsForAssistant(w http.ResponseWriter, r *http.Request, p api.ListExtensionsForAssistantParams) {
	out, err := h.svc.States(r.Context(), h.langOf(r, p.Lang))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// SuggestExtension implements api.ServerInterface.
func (h *Handler) SuggestExtension(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, p api.SuggestExtensionParams) {
	out, err := h.svc.Suggest(r.Context(), key, h.langOf(r, p.Lang))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetExtensionSettings implements api.ServerInterface.
func (h *Handler) GetExtensionSettings(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, p api.GetExtensionSettingsParams) {
	out, err := h.svc.InstalledSettings(r.Context(), key, h.langOf(r, p.Lang))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdateExtensionSettings implements api.ServerInterface.
func (h *Handler) UpdateExtensionSettings(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, p api.UpdateExtensionSettingsParams) {
	var req api.UpdateExtensionSettingsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if len(req.Values) == 0 {
		httpx.WriteError(w, r, apperr.Validation("values", "Name at least one setting."), h.log)
		return
	}
	out, err := h.svc.UpdateInstalledSettings(r.Context(), key, req.Values, h.langOf(r, p.Lang))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
