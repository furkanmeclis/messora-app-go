package identity

import (
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Passkeys ───────────────────────────────────────────────────────────────

// StartPasskeyLogin implements api.ServerInterface.
func (h *Handler) StartPasskeyLogin(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.StartPasskeyLogin(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// PasskeyLogin implements api.ServerInterface.
func (h *Handler) PasskeyLogin(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.PasskeyAssertionRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.PasskeyLogin(r.Context(), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListMyPasskeys implements api.ServerInterface.
func (h *Handler) ListMyPasskeys(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.ListPasskeys(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// StartPasskeyRegistration implements api.ServerInterface.
func (h *Handler) StartPasskeyRegistration(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.StartPasskeyRegistration(r.Context(), principal.From(r.Context()), nil)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// RegisterPasskey implements api.ServerInterface.
func (h *Handler) RegisterPasskey(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.PasskeyRegistrationRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.RegisterPasskey(r.Context(), principal.From(r.Context()), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, out)
}

// RenameMyPasskey implements api.ServerInterface.
func (h *Handler) RenameMyPasskey(w http.ResponseWriter, r *http.Request, id api.PasskeyId) {
	req, ok := decode[api.PasskeyRenameRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.RenamePasskey(r.Context(), principal.From(r.Context()), id, req.Name)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// DeleteMyPasskey implements api.ServerInterface.
func (h *Handler) DeleteMyPasskey(w http.ResponseWriter, r *http.Request, id api.PasskeyId) {
	if err := h.svc.DeletePasskey(r.Context(), principal.From(r.Context()), id, nil); err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}

// StartPlatformPasskeyLogin implements api.ServerInterface.
func (h *Handler) StartPlatformPasskeyLogin(w http.ResponseWriter, r *http.Request) {
	h.StartPasskeyLogin(w, r)
}

// PlatformPasskeyLogin implements api.ServerInterface.
func (h *Handler) PlatformPasskeyLogin(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.PasskeyAssertionRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.PlatformPasskeyLogin(r.Context(), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListPlatformPasskeys implements api.ServerInterface.
func (h *Handler) ListPlatformPasskeys(w http.ResponseWriter, r *http.Request) {
	h.ListMyPasskeys(w, r)
}

// StartPlatformPasskeyRegistration implements api.ServerInterface.
func (h *Handler) StartPlatformPasskeyRegistration(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.TotpConfirmRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.StartPasskeyRegistration(r.Context(), principal.From(r.Context()), &req.Code)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// RegisterPlatformPasskey implements api.ServerInterface.
func (h *Handler) RegisterPlatformPasskey(w http.ResponseWriter, r *http.Request) {
	h.RegisterPasskey(w, r)
}

// RenamePlatformPasskey implements api.ServerInterface.
func (h *Handler) RenamePlatformPasskey(w http.ResponseWriter, r *http.Request, id api.PasskeyId) {
	h.RenameMyPasskey(w, r, id)
}

// DeletePlatformPasskey implements api.ServerInterface.
func (h *Handler) DeletePlatformPasskey(w http.ResponseWriter, r *http.Request, id api.PasskeyId) {
	req, ok := decode[api.TotpConfirmRequest](h, w, r)
	if !ok {
		return
	}
	if err := h.svc.DeletePasskey(r.Context(), principal.From(r.Context()), id, &req.Code); err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}

// ── GitHub and Google ──────────────────────────────────────────────────────

// StartOAuthLogin implements api.ServerInterface.
func (h *Handler) StartOAuthLogin(w http.ResponseWriter, r *http.Request, provider api.OAuthProvider) {
	req, ok := decode[api.OAuthStartRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.StartOAuth(r.Context(), string(provider), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CompleteOAuth implements api.ServerInterface.
func (h *Handler) CompleteOAuth(w http.ResponseWriter, r *http.Request, provider api.OAuthProvider) {
	req, ok := decode[api.OAuthCallbackRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.CompleteOAuth(r.Context(), string(provider), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListMyIdentities implements api.ServerInterface.
func (h *Handler) ListMyIdentities(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.ListIdentities(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// LinkMyIdentity implements api.ServerInterface.
func (h *Handler) LinkMyIdentity(w http.ResponseWriter, r *http.Request, provider api.OAuthProvider) {
	out, err := h.svc.LinkIdentity(r.Context(), principal.From(r.Context()), string(provider))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UnlinkMyIdentity implements api.ServerInterface.
func (h *Handler) UnlinkMyIdentity(w http.ResponseWriter, r *http.Request, provider api.OAuthProvider) {
	if err := h.svc.UnlinkIdentity(r.Context(), principal.From(r.Context()), string(provider)); err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}

// GetPlatformSignInSettings implements api.ServerInterface.
func (h *Handler) GetPlatformSignInSettings(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.SignInSettings(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdatePlatformSignInSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformSignInSettings(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.UpdatePlatformSignInSettingsRequest](h, w, r)
	if !ok {
		return
	}
	out, err := h.svc.UpdateSignInSettings(r.Context(), req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
