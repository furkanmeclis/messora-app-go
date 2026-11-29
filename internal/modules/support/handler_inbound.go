package support

import (
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Inbound e-mail and the signature (Phase 18 P15).

// GetPlatformSupportInbound implements api.ServerInterface.
func (h *Handler) GetPlatformSupportInbound(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.InboundStatus(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformSupportInbound implements api.ServerInterface.
func (h *Handler) UpdatePlatformSupportInbound(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.SupportInboundSecrets](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SaveInboundSecrets(r.Context(), req)
	respond(h, w, r, http.StatusOK, v, err)
}

// PreviewPlatformSupportSignature implements api.ServerInterface.
func (h *Handler) PreviewPlatformSupportSignature(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.SupportSignaturePreviewRequest](h, w, r)
	if !ok {
		return
	}
	subject, html, text, err := h.svc.PreviewSignature(r.Context(), req)
	var v api.SupportSignaturePreviewResponse
	v.Data.Subject, v.Data.Html, v.Data.Text = subject, html, text
	respond(h, w, r, http.StatusOK, v.Data, err)
}

// GetPlatformSupportMessageHTML implements api.ServerInterface.
func (h *Handler) GetPlatformSupportMessageHTML(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	if err := h.svc.ServeMessageHTML(w, r, id); err != nil {
		httpx.WriteError(w, r, err, h.log)
	}
}
