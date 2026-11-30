package billing

import (
	"net/http"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Codes: workspace ───────────────────────────────────────────────────────

// ListBillingCodes implements api.ServerInterface.
func (h *Handler) ListBillingCodes(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Codes(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// PreviewBillingCode implements api.ServerInterface.
func (h *Handler) PreviewBillingCode(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.PromoCodePreviewRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Preview(r.Context(), req)
	respond(h, w, r, http.StatusOK, v, err)
}

// RedeemBillingCode implements api.ServerInterface.
func (h *Handler) RedeemBillingCode(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.PromoCodeRedeemRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Redeem(r.Context(), principal.From(r.Context()), req.Code)
	respond(h, w, r, http.StatusCreated, v, err)
}

// ── Codes: platform admin ──────────────────────────────────────────────────

// ListPlatformPromoCodes implements api.ServerInterface.
func (h *Handler) ListPlatformPromoCodes(w http.ResponseWriter, r *http.Request, p api.ListPlatformPromoCodesParams) {
	v, err := h.svc.ListCodes(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// CreatePlatformPromoCode implements api.ServerInterface.
func (h *Handler) CreatePlatformPromoCode(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.PromoCodeInput](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.CreateCode(r.Context(), principal.From(r.Context()), req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// UpdatePlatformPromoCode implements api.ServerInterface.
func (h *Handler) UpdatePlatformPromoCode(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	req, ok := decode[api.PromoCodeUpdate](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.UpdateCode(r.Context(), principal.From(r.Context()), id, req)
	respond(h, w, r, http.StatusOK, v, err)
}

// ExportPlatformPromoCodes implements api.ServerInterface.
func (h *Handler) ExportPlatformPromoCodes(w http.ResponseWriter, r *http.Request, p api.ExportPlatformPromoCodesParams) {
	if err := h.svc.WriteCodesCSV(r.Context(), w, p.BatchId); err != nil {
		httpx.WriteError(w, r, err, h.log)
	}
}

// GetPlatformPromoStats implements api.ServerInterface.
func (h *Handler) GetPlatformPromoStats(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Stats(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformPromoBatches implements api.ServerInterface.
func (h *Handler) ListPlatformPromoBatches(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Batches(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// CreatePlatformPromoBatch implements api.ServerInterface.
func (h *Handler) CreatePlatformPromoBatch(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.PromoBatchInput](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.CreateBatch(r.Context(), principal.From(r.Context()), req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// UpdatePlatformPromoBatch implements api.ServerInterface.
func (h *Handler) UpdatePlatformPromoBatch(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	req, ok := decode[api.PromoBatchUpdate](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SetBatchActive(r.Context(), id, req.Active)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformPromoRedemptions implements api.ServerInterface.
func (h *Handler) ListPlatformPromoRedemptions(w http.ResponseWriter, r *http.Request, p api.ListPlatformPromoRedemptionsParams) {
	v, err := h.svc.PlatformRedemptions(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// ReleasePlatformPromoRedemption implements api.ServerInterface.
func (h *Handler) ReleasePlatformPromoRedemption(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	req, ok := decode[api.BillingReasonRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.ReleaseRedemption(r.Context(), id, req.Reason)
	respond(h, w, r, http.StatusOK, v, err)
}
