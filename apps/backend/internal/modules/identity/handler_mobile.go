package identity

import (
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── The mobile app (docs/MOBILE.md) ────────────────────────────────────────

// GetMobileAuthCapabilities implements api.ServerInterface.
func (h *Handler) GetMobileAuthCapabilities(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.MobileCapabilities(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// MobileLogin implements api.ServerInterface.
func (h *Handler) MobileLogin(w http.ResponseWriter, r *http.Request, p api.MobileLoginParams) {
	req, ok := decode[api.MobileLoginRequest](h, w, r)
	if !ok {
		return
	}
	supports := ""
	if p.XAppSupports != nil {
		supports = *p.XAppSupports
	}
	out, err := h.svc.MobileLogin(r.Context(), req, supports)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// MobileLoginMfa implements api.ServerInterface.
func (h *Handler) MobileLoginMfa(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.MobileLoginMfaRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.MobileLoginMFA(r.Context(), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// MobileLoginEmailCode implements api.ServerInterface.
func (h *Handler) MobileLoginEmailCode(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.MobileLoginEmailCodeRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.MobileLoginEmailCode(r.Context(), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ResendMobileLoginEmailCode implements api.ServerInterface.
func (h *Handler) ResendMobileLoginEmailCode(w http.ResponseWriter, r *http.Request) {
	h.resendEmailCode(w, r, deviceMobile)
}

// StartMobilePasskeyLogin implements api.ServerInterface.
func (h *Handler) StartMobilePasskeyLogin(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.MobilePasskeyOptionsRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.StartMobilePasskeyLogin(r.Context(), string(req.Platform))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// MobilePasskeyLogin implements api.ServerInterface.
func (h *Handler) MobilePasskeyLogin(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.MobilePasskeyLoginRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.MobilePasskeyLogin(r.Context(), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateMobileGoogleNonce implements api.ServerInterface.
func (h *Handler) CreateMobileGoogleNonce(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.NewMobileGoogleNonce(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// MobileGoogleLogin implements api.ServerInterface.
func (h *Handler) MobileGoogleLogin(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.MobileGoogleLoginRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.MobileGoogleLogin(r.Context(), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateMobileAppleNonce implements api.ServerInterface.
func (h *Handler) CreateMobileAppleNonce(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.NewMobileAppleNonce(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// MobileAppleLogin implements api.ServerInterface.
func (h *Handler) MobileAppleLogin(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.MobileAppleLoginRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.MobileAppleLogin(r.Context(), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// RefreshMobileSession implements api.ServerInterface.
func (h *Handler) RefreshMobileSession(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.MobileRefreshRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.RefreshMobile(r.Context(), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// SwitchMobileWorkspace implements api.ServerInterface.
func (h *Handler) SwitchMobileWorkspace(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.MobileSwitchRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.SwitchMobileWorkspace(r.Context(), principal.From(r.Context()), req.TenantId)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetMobileDevice implements api.ServerInterface.
func (h *Handler) GetMobileDevice(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.MobileDevice(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdateMobileDevice implements api.ServerInterface.
func (h *Handler) UpdateMobileDevice(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.MobileDeviceUpdate](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.UpdateMobileDevice(r.Context(), principal.From(r.Context()), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListMyDevices implements api.ServerInterface.
func (h *Handler) ListMyDevices(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.ListMobileDevices(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// RevokeMyDevice implements api.ServerInterface.
func (h *Handler) RevokeMyDevice(w http.ResponseWriter, r *http.Request, id api.DeviceId) {
	if err := h.svc.RevokeMobileDevice(r.Context(), principal.From(r.Context()), id); err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}
