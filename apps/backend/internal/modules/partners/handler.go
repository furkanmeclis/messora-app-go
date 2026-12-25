package partners

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Handler serves the Partner API, the public application form and the
// platform admin panel's applications.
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

func created(isNew bool) int {
	if isNew {
		return http.StatusCreated
	}
	return http.StatusOK
}

// CreatePartnerApplication implements api.ServerInterface. It is a public
// operation, served by its own route (internal/app) with a per-address
// limit; the guard never serves it.
func (h *Handler) CreatePartnerApplication(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 32*1024)
	req, ok := decode[api.PartnerApplicationRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Apply(r.Context(), req)
	respond(h, w, r, http.StatusAccepted, v, err)
}

// ListPartnerCustomers implements api.ServerInterface.
func (h *Handler) ListPartnerCustomers(w http.ResponseWriter, r *http.Request, p api.ListPartnerCustomersParams) {
	v, next, err := h.svc.ListCustomers(r.Context(), p)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSONPage(w, r, http.StatusOK, v, next)
}

// CreatePartnerCustomer implements api.ServerInterface.
func (h *Handler) CreatePartnerCustomer(w http.ResponseWriter, r *http.Request, _ api.CreatePartnerCustomerParams) {
	req, ok := decode[api.PartnerCustomerCreate](h, w, r)
	if !ok {
		return
	}
	v, isNew, err := h.svc.CreateCustomer(r.Context(), req)
	respond(h, w, r, created(isNew), v, err)
}

// GetPartnerCustomer implements api.ServerInterface.
func (h *Handler) GetPartnerCustomer(w http.ResponseWriter, r *http.Request, id api.PartnerCustomerId) {
	v, err := h.svc.GetCustomer(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePartnerCustomer implements api.ServerInterface. Contact fields
// sent as null are cleared, so the body's keys are read as well.
func (h *Handler) UpdatePartnerCustomer(w http.ResponseWriter, r *http.Request, id api.PartnerCustomerId) {
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	var keys map[string]json.RawMessage
	if json.Unmarshal(raw, &keys) != nil {
		httpx.WriteError(w, r, apperr.Validation("", "Request body is not valid JSON for this operation"), h.log)
		return
	}
	r.Body = io.NopCloser(bytes.NewReader(raw))
	req, ok := decode[api.PartnerCustomerUpdate](h, w, r)
	if !ok {
		return
	}
	_, name := keys["contact_name"]
	_, email := keys["contact_email"]
	_, phone := keys["contact_phone"]
	_, daily := keys["daily_limit"]
	_, threshold := keys["credit_low_threshold"]
	v, err := h.svc.UpdateCustomer(r.Context(), id, CustomerPatch{PartnerCustomerUpdate: req, SetContactName: name, SetContactEmail: email,
		SetContactPhone: phone, SetDailyLimit: daily, SetCreditLowThreshold: threshold})
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPartnerCustomerCredits implements api.ServerInterface.
func (h *Handler) GetPartnerCustomerCredits(w http.ResponseWriter, r *http.Request, id api.PartnerCustomerId, p api.GetPartnerCustomerCreditsParams) {
	v, next, err := h.svc.Statement(r.Context(), id, p.Cursor, p.Limit)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSONPage(w, r, http.StatusOK, v, next)
}

// GrantPartnerCredits implements api.ServerInterface.
func (h *Handler) GrantPartnerCredits(w http.ResponseWriter, r *http.Request, id api.PartnerCustomerId, p api.GrantPartnerCreditsParams) {
	req, ok := decode[api.PartnerCreditGrant](h, w, r)
	if !ok {
		return
	}
	v, isNew, err := h.svc.Grant(r.Context(), id, req, p.IdempotencyKey)
	respond(h, w, r, created(isNew), v, err)
}

// AdjustPartnerCredits implements api.ServerInterface.
func (h *Handler) AdjustPartnerCredits(w http.ResponseWriter, r *http.Request, id api.PartnerCustomerId, _ api.AdjustPartnerCreditsParams) {
	req, ok := decode[api.PartnerCreditAdjustment](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Adjust(r.Context(), id, req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// ListPartnerTemplates implements api.ServerInterface.
func (h *Handler) ListPartnerTemplates(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Templates(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// SetPartnerTemplateCost implements api.ServerInterface.
func (h *Handler) SetPartnerTemplateCost(w http.ResponseWriter, r *http.Request, name api.PartnerTemplateName) {
	req, ok := decode[api.PartnerTemplateCostRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SetTemplateCost(r.Context(), name, req)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformPartnerApplications implements api.ServerInterface.
func (h *Handler) ListPlatformPartnerApplications(w http.ResponseWriter, r *http.Request, p api.ListPlatformPartnerApplicationsParams) {
	v, err := h.svc.Applications(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformPartnerApplication implements api.ServerInterface.
func (h *Handler) GetPlatformPartnerApplication(w http.ResponseWriter, r *http.Request, id api.PartnerApplicationId) {
	v, err := h.svc.Application(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// ApprovePlatformPartnerApplication implements api.ServerInterface.
func (h *Handler) ApprovePlatformPartnerApplication(w http.ResponseWriter, r *http.Request, id api.PartnerApplicationId) {
	req, ok := decode[api.PartnerApplicationApproval](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Approve(r.Context(), id, req)
	respond(h, w, r, http.StatusOK, v, err)
}

// RejectPlatformPartnerApplication implements api.ServerInterface.
func (h *Handler) RejectPlatformPartnerApplication(w http.ResponseWriter, r *http.Request, id api.PartnerApplicationId) {
	req, ok := decode[api.PartnerApplicationRejection](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Reject(r.Context(), id, req.Reason)
	respond(h, w, r, http.StatusOK, v, err)
}

// SetPartnerTemplateCompanyName implements api.ServerInterface.
func (h *Handler) SetPartnerTemplateCompanyName(w http.ResponseWriter, r *http.Request, name api.PartnerTemplateName) {
	req, ok := decode[api.PartnerTemplateCompanyNameRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SetCompanyName(r.Context(), name, req.Variable)
	respond(h, w, r, http.StatusOK, v, err)
}

// SendPartnerMessage implements api.ServerInterface.
func (h *Handler) SendPartnerMessage(w http.ResponseWriter, r *http.Request, p api.SendPartnerMessageParams) {
	req, ok := decode[api.PartnerMessageCreate](h, w, r)
	if !ok {
		return
	}
	v, isNew, err := h.svc.Send(r.Context(), req, p.IdempotencyKey)
	status := http.StatusOK
	if isNew {
		status = http.StatusAccepted
	}
	respond(h, w, r, status, v, err)
}

// GetPartnerMessage implements api.ServerInterface.
func (h *Handler) GetPartnerMessage(w http.ResponseWriter, r *http.Request, id api.PartnerMessageId) {
	v, err := h.svc.Message(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPartnerOptOuts implements api.ServerInterface.
func (h *Handler) ListPartnerOptOuts(w http.ResponseWriter, r *http.Request, p api.ListPartnerOptOutsParams) {
	v, next, err := h.svc.OptOuts(r.Context(), p)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSONPage(w, r, http.StatusOK, v, next)
}

// CreatePartnerOptOut implements api.ServerInterface.
func (h *Handler) CreatePartnerOptOut(w http.ResponseWriter, r *http.Request, _ api.CreatePartnerOptOutParams) {
	req, ok := decode[api.PartnerOptOutCreate](h, w, r)
	if !ok {
		return
	}
	v, isNew, err := h.svc.CreateOptOut(r.Context(), req)
	respond(h, w, r, created(isNew), v, err)
}

// DeletePartnerOptOut implements api.ServerInterface.
func (h *Handler) DeletePartnerOptOut(w http.ResponseWriter, r *http.Request, p api.DeletePartnerOptOutParams) {
	if err := h.svc.DeleteOptOut(r.Context(), p.Phone, p.CustomerId); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// GetPartnerSettings implements api.ServerInterface.
func (h *Handler) GetPartnerSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Settings(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePartnerSettings implements api.ServerInterface.
func (h *Handler) UpdatePartnerSettings(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.UpdatePartnerSettings](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.UpdateSettings(r.Context(), req)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPartnerWarnings implements api.ServerInterface.
func (h *Handler) GetPartnerWarnings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Warnings(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPartnerNumbers implements api.ServerInterface.
func (h *Handler) ListPartnerNumbers(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Numbers(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// SetPartnerNumberNotificationMode implements api.ServerInterface.
func (h *Handler) SetPartnerNumberNotificationMode(w http.ResponseWriter, r *http.Request, id api.PhoneNumberId) {
	req, ok := decode[api.PartnerNotificationModeRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SetNotificationMode(r.Context(), id, req.Enabled)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPartnerUsage implements api.ServerInterface: JSON, or CSV with
// format=csv or Accept: text/csv (without format=json).
func (h *Handler) GetPartnerUsage(w http.ResponseWriter, r *http.Request, p api.GetPartnerUsageParams) {
	if wantsCSV(p.Format, r.Header.Get("Accept")) {
		if err := h.svc.WriteUsageCSV(r.Context(), w, p); err != nil {
			httpx.WriteError(w, r, err, h.log)
		}
		return
	}
	v, next, err := h.svc.Usage(r.Context(), p)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSONPage(w, r, http.StatusOK, v, next)
}

// wantsCSV reports whether a usage request asks for CSV.
func wantsCSV(format *api.GetPartnerUsageParamsFormat, accept string) bool {
	if format != nil {
		return *format == api.GetPartnerUsageParamsFormatCsv
	}
	return strings.Contains(strings.ToLower(accept), "text/csv")
}

// ListPartnerMessages implements api.ServerInterface.
func (h *Handler) ListPartnerMessages(w http.ResponseWriter, r *http.Request, p api.ListPartnerMessagesParams) {
	v, next, err := h.svc.Messages(r.Context(), p)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSONPage(w, r, http.StatusOK, v, next)
}

// GetPlatformPartnerReport implements api.ServerInterface.
func (h *Handler) GetPlatformPartnerReport(w http.ResponseWriter, r *http.Request, p api.GetPlatformPartnerReportParams) {
	v, err := h.svc.PlatformReport(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformPartnerProviderReport implements api.ServerInterface.
func (h *Handler) GetPlatformPartnerProviderReport(w http.ResponseWriter, r *http.Request, id api.TenantId, p api.GetPlatformPartnerProviderReportParams) {
	v, err := h.svc.PlatformProviderReport(r.Context(), id, p)
	respond(h, w, r, http.StatusOK, v, err)
}
