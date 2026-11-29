package platform

import (
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// writePage writes a list page: with the total for numbered pages, with the
// next cursor otherwise.
func writePage[T any](h *Handler, w http.ResponseWriter, r *http.Request, p Page[T], err error) {
	if err != nil {
		h.fail(w, r, err)
		return
	}
	rows := p.Rows
	if rows == nil {
		rows = []T{}
	}
	if p.Total != nil {
		httpx.JSONTotal(w, r, http.StatusOK, rows, *p.Total)
		return
	}
	httpx.JSONPage(w, r, http.StatusOK, rows, p.Next)
}

// GetPlatformRuntimeSettings implements api.ServerInterface.
func (h *Handler) GetPlatformRuntimeSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.RuntimeSettings(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformRuntimeSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformRuntimeSettings(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.UpdatePlatformRuntimeSettingsRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.UpdateRuntimeSettings(r.Context(), req)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformEntitlementCatalogue implements api.ServerInterface.
func (h *Handler) GetPlatformEntitlementCatalogue(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, r, http.StatusOK, h.svc.EntitlementCatalogue())
}

// ListPlatformOnboardings implements api.ServerInterface.
func (h *Handler) ListPlatformOnboardings(w http.ResponseWriter, r *http.Request, p api.ListPlatformOnboardingsParams) {
	page, err := h.svc.OnboardingPage(r.Context(), p)
	writePage(h, w, r, page, err)
}

// GetPlatformOnboardingStats implements api.ServerInterface.
func (h *Handler) GetPlatformOnboardingStats(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.OnboardingStats(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformOnboarding implements api.ServerInterface.
func (h *Handler) GetPlatformOnboarding(w http.ResponseWriter, r *http.Request, id api.OnboardingId) {
	v, err := h.svc.Onboarding(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// RetryPlatformOnboarding implements api.ServerInterface.
func (h *Handler) RetryPlatformOnboarding(w http.ResponseWriter, r *http.Request, id api.OnboardingId) {
	v, err := h.svc.RetryOnboarding(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// AbandonPlatformOnboarding implements api.ServerInterface.
func (h *Handler) AbandonPlatformOnboarding(w http.ResponseWriter, r *http.Request, id api.OnboardingId) {
	reason := ""
	if r.ContentLength != 0 {
		req, ok := decode[api.AbandonOnboardingRequest](h, w, r)
		if !ok {
			return
		}
		if req.Reason != nil {
			reason = *req.Reason
		}
	}
	v, err := h.svc.AbandonOnboarding(r.Context(), id, reason)
	respond(h, w, r, http.StatusOK, v, err)
}
