package referrals

import (
	"log/slog"
	"net/http"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Handler serves the referral operations of workspaces, the sign-up page
// and the platform admin panel.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func respond[T any](h *Handler, w http.ResponseWriter, r *http.Request, status int, v T, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, v)
}

func decode[T any](h *Handler, w http.ResponseWriter, r *http.Request) (T, bool) {
	var v T
	if err := httpx.Decode(r, &v); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return v, false
	}
	return v, true
}

// GetReferrals implements api.ServerInterface.
func (h *Handler) GetReferrals(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Overview(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// GetSignupInvite implements api.ServerInterface.
func (h *Handler) GetSignupInvite(w http.ResponseWriter, r *http.Request, p api.GetSignupInviteParams) {
	v, err := h.svc.Invite(r.Context(), p.Code)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformReferrals implements api.ServerInterface.
func (h *Handler) ListPlatformReferrals(w http.ResponseWriter, r *http.Request, p api.ListPlatformReferralsParams) {
	v, err := h.svc.PlatformReferrals(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// ApprovePlatformReferral implements api.ServerInterface.
func (h *Handler) ApprovePlatformReferral(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	req, ok := decode[api.ReferralDecisionRequest](h, w, r)
	if !ok {
		return
	}
	reason := ""
	if req.Reason != nil {
		reason = *req.Reason
	}
	v, err := h.svc.Approve(r.Context(), id, reason)
	respond(h, w, r, http.StatusOK, v, err)
}

// RejectPlatformReferral implements api.ServerInterface.
func (h *Handler) RejectPlatformReferral(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	req, ok := decode[api.BillingReasonRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Reject(r.Context(), id, req.Reason)
	respond(h, w, r, http.StatusOK, v, err)
}

// RevokePlatformReferral implements api.ServerInterface.
func (h *Handler) RevokePlatformReferral(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	req, ok := decode[api.BillingReasonRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Revoke(r.Context(), id, req.Reason)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformReferralRewards implements api.ServerInterface.
func (h *Handler) ListPlatformReferralRewards(w http.ResponseWriter, r *http.Request, p api.ListPlatformReferralRewardsParams) {
	v, err := h.svc.PlatformRewards(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// RevokePlatformReferralReward implements api.ServerInterface.
func (h *Handler) RevokePlatformReferralReward(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	req, ok := decode[api.BillingReasonRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.RevokeReward(r.Context(), id, req.Reason)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformReferralSettings implements api.ServerInterface.
func (h *Handler) GetPlatformReferralSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.PlatformSettings(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformReferralSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformReferralSettings(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.ReferralSettings](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SaveSettings(r.Context(), req)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformReferralStats implements api.ServerInterface.
func (h *Handler) GetPlatformReferralStats(w http.ResponseWriter, r *http.Request, p api.GetPlatformReferralStatsParams) {
	v, err := h.svc.Stats(r.Context(), p.Days)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformReferralCodes implements api.ServerInterface.
func (h *Handler) ListPlatformReferralCodes(w http.ResponseWriter, r *http.Request, p api.ListPlatformReferralCodesParams) {
	v, err := h.svc.PlatformCodes(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformReferralCode implements api.ServerInterface.
func (h *Handler) UpdatePlatformReferralCode(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	req, ok := decode[api.ReferralCodeUpdate](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SetCodeActive(r.Context(), id, req)
	respond(h, w, r, http.StatusOK, v, err)
}
