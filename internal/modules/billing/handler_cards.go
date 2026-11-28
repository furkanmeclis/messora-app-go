package billing

import (
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// PaytrCallbackPath is PayTR's Bildirim URL below the webhook host
// (https://hooks.<base>/webhooks/paytr); every host answers it.
const PaytrCallbackPath = "/webhooks/paytr"

// MaxCallbackBody bounds a callback form.
const MaxCallbackBody = 64 << 10

// CallbackHandler serves PayTR's callbacks: a form POST answered with the
// plain text "OK" once it is recorded and applied (or known already), and
// with an error otherwise so that PayTR sends it again. Wrong hashes and
// senders outside the allowlist are recorded and refused.
func (h *Handler) CallbackHandler() http.Handler {
	return httpx.ClientMeta(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		body, err := io.ReadAll(io.LimitReader(r.Body, MaxCallbackBody+1))
		if err != nil || len(body) > MaxCallbackBody {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		form, err := url.ParseQuery(string(body))
		if err != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		res := h.svc.HandleCallback(r.Context(), form, principal.Meta(r.Context()).IP)
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(res.Status)
		_, _ = io.WriteString(w, res.Message)
	}))
}

// ── Workspace ──────────────────────────────────────────────────────────────

// CreateBillingCardCheckout implements api.ServerInterface.
func (h *Handler) CreateBillingCardCheckout(w http.ResponseWriter, r *http.Request, id api.ProformaId) {
	req, ok := decode[api.CardCheckoutRequest](h, w, r)
	if !ok {
		return
	}
	lang := "tr"
	if req.Lang != nil {
		lang = string(*req.Lang)
	}
	v, err := h.svc.Checkout(r.Context(), principal.From(r.Context()), id, req.StoreCard != nil && *req.StoreCard, lang)
	respond(h, w, r, http.StatusCreated, v, err)
}

// GetBillingCardPayment implements api.ServerInterface.
func (h *Handler) GetBillingCardPayment(w http.ResponseWriter, r *http.Request, oid string) {
	v, err := h.svc.CardPayment(r.Context(), oid)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListBillingCards implements api.ServerInterface.
func (h *Handler) ListBillingCards(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Cards(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// SetDefaultBillingCard implements api.ServerInterface.
func (h *Handler) SetDefaultBillingCard(w http.ResponseWriter, r *http.Request, id api.CardId) {
	v, err := h.svc.SetDefaultCard(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// DeleteBillingCard implements api.ServerInterface.
func (h *Handler) DeleteBillingCard(w http.ResponseWriter, r *http.Request, id api.CardId) {
	v, err := h.svc.DeleteCard(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// SetBillingAutoRenew implements api.ServerInterface.
func (h *Handler) SetBillingAutoRenew(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.AutoRenewRequest](h, w, r)
	if !ok {
		return
	}
	if err := h.svc.SetAutoRenew(r.Context(), req.Enabled); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.Subscription(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// ── Platform ───────────────────────────────────────────────────────────────

// GetPlatformPaytrSettings implements api.ServerInterface.
func (h *Handler) GetPlatformPaytrSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.PaytrSettings(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformPaytrSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformPaytrSettings(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.UpdatePaytrSettingsRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.UpdatePaytrSettings(r.Context(), req)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformPaytrCallbacks implements api.ServerInterface.
func (h *Handler) ListPlatformPaytrCallbacks(w http.ResponseWriter, r *http.Request, p api.ListPlatformPaytrCallbacksParams) {
	var outcome *string
	if p.Outcome != nil {
		o := string(*p.Outcome)
		outcome = &o
	}
	var oid *string
	if p.MerchantOid != nil && strings.TrimSpace(*p.MerchantOid) != "" {
		v := strings.TrimSpace(*p.MerchantOid)
		oid = &v
	}
	rows, err := h.svc.Callbacks(r.Context(), outcome, oid)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.PaytrCallback, len(rows))
	for i, c := range rows {
		out[i] = CallbackToAPI(c)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ReprocessPlatformPaytrCallback implements api.ServerInterface.
func (h *Handler) ReprocessPlatformPaytrCallback(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	row, err := h.svc.Reprocess(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, CallbackToAPI(row))
}

// ListPlatformCardPayments implements api.ServerInterface.
func (h *Handler) ListPlatformCardPayments(w http.ResponseWriter, r *http.Request, p api.ListPlatformCardPaymentsParams) {
	var status *string
	if p.Status != nil {
		s := string(*p.Status)
		status = &s
	}
	v, err := h.svc.PlatformCardPayments(r.Context(), status, p.TenantId)
	respond(h, w, r, http.StatusOK, v, err)
}

// RefundPlatformCardPayment implements api.ServerInterface.
func (h *Handler) RefundPlatformCardPayment(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	req, ok := decode[api.CardRefundRequest](h, w, r)
	if !ok {
		return
	}
	k, err := ParseKurus(req.Amount)
	if err != nil {
		httpx.WriteError(w, r, apperr.Validation("amount", err.Error()), h.log)
		return
	}
	cp, err := h.svc.Refund(r.Context(), principal.From(r.Context()), uuid.UUID(id), k, req.Reason)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.PlatformCardPayment(r.Context(), cp)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformCardPaymentStatus implements api.ServerInterface.
func (h *Handler) GetPlatformCardPaymentStatus(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	v, err := h.svc.Inquiry(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformFX implements api.ServerInterface.
func (h *Handler) GetPlatformFX(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.FXOverview(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformFXSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformFXSettings(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.FXSettings](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.UpdateFXSettings(r.Context(), req)
	respond(h, w, r, http.StatusOK, v, err)
}

// FetchPlatformFX implements api.ServerInterface.
func (h *Handler) FetchPlatformFX(w http.ResponseWriter, r *http.Request) {
	if _, err := h.svc.FetchFX(r.Context()); err != nil {
		h.log.WarnContext(r.Context(), "TCMB fetch from the panel", "err", err)
	}
	v, err := h.svc.FXOverview(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// SetPlatformFXManual implements api.ServerInterface.
func (h *Handler) SetPlatformFXManual(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.ManualFXRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SetManualFX(r.Context(), principal.From(r.Context()), req.UsdTry)
	respond(h, w, r, http.StatusOK, v, err)
}
