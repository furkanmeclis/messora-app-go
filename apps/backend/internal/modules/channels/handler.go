package channels

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// WebhookFields are the webhook fields Messora processes.
var WebhookFields = []string{"messages", "message_template_status_update", "message_template_quality_update",
	"phone_number_quality_update", "phone_number_name_update", "account_update", "business_capability_update", "user_preferences"}

// WebhookKeyPath is the path of a tenant's keyed webhook address below the
// webhook base URL: <base>/meta/<key>. The API also serves it under
// /webhooks, so <PUBLIC_APP_URL>/webhooks/meta/<key> works through the
// edge proxy's /webhooks route.
const WebhookKeyPath = "/meta/"

// HostWebhookPath is the webhook at a tenant's own address.
const HostWebhookPath = "/webhooks/whatsapp"

// HandlerOptions are the public addresses the handler shows.
type HandlerOptions struct {
	PublicURL      string // PUBLIC_APP_URL, for the scheme of host addresses
	WebhookBaseURL string // config.MetaConfig.WebhookBaseURL
}

// Handler serves the channel and template operations.
type Handler struct {
	svc  *Service
	log  *slog.Logger
	opts HandlerOptions
	// approval decides whether a template waits for the company's
	// approval (nil: never).
	approval TemplateApproval
	// templateView is Departments mode's view of template lists (nil:
	// none).
	templateView TemplateView
}

// NewHandler returns the handler.
func NewHandler(svc *Service, opts HandlerOptions, log *slog.Logger) *Handler {
	return &Handler{svc: svc, log: log, opts: opts}
}

func accountToAPI(a db.WhatsappAccount) api.WhatsAppAccount {
	out := api.WhatsAppAccount{Id: a.ID, Name: a.Name, WabaId: a.WabaID, AppId: a.AppID, ConnectionMethod: api.WhatsAppAccountConnectionMethod(a.ConnectionMethod),
		Status: api.WhatsAppAccountStatus(a.Status), LastError: a.LastError, AppSecretConfigured: len(a.AppSecretEnc) > 0,
		LastSyncedAt: a.LastSyncedAt, CreatedAt: a.CreatedAt, Token: tokenToAPI(a), Currency: a.Currency}
	if a.Status == StatusDisconnected {
		out.DisconnectReason, out.DisconnectedAt = a.DisconnectReason, a.DisconnectedAt
	}
	return out
}

func tokenToAPI(a db.WhatsappAccount) api.WhatsAppTokenHealth {
	scopes := a.TokenScopes
	if scopes == nil {
		scopes = []string{}
	}
	return api.WhatsAppTokenHealth{Type: a.TokenType, ExpiresAt: a.TokenExpiresAt, DataAccessExpiresAt: a.TokenDataAccessExpiresAt,
		Scopes: scopes, CheckedAt: a.TokenCheckedAt, Warning: a.TokenWarning}
}

// CheckWhatsAppAccount implements api.ServerInterface.
func (h *Handler) CheckWhatsAppAccount(w http.ResponseWriter, r *http.Request, id api.AccountId) {
	acc, err := h.svc.CheckToken(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, accountToAPI(acc))
}

func templateToAPI(t db.MessageTemplate, account string) api.Template {
	comps := []map[string]any{}
	if json.Unmarshal(t.Components, &comps) != nil || comps == nil {
		comps = []map[string]any{}
	}
	out := api.Template{Id: t.ID, AccountId: t.AccountID, MetaTemplateId: &t.MetaTemplateID, Name: t.Name, Language: t.Language,
		Category: t.Category, Status: t.Status, ParameterFormat: t.ParameterFormat, Components: comps,
		RejectedReason: t.RejectedReason, QualityScore: &t.QualityScore, SyncedAt: &t.SyncedAt}
	if account != "" {
		out.AccountName = &account
	}
	return out
}

// ListWhatsAppAccounts implements api.ServerInterface.
func (h *Handler) ListWhatsAppAccounts(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.q.ListWhatsAppAccounts(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.WhatsAppAccount, len(rows))
	for i, a := range rows {
		out[i] = accountToAPI(a)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ConnectWhatsAppAccount implements api.ServerInterface.
func (h *Handler) ConnectWhatsAppAccount(w http.ResponseWriter, r *http.Request, _ api.ConnectWhatsAppAccountParams) {
	var req api.ConnectWhatsAppAccountRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	actor := principal.From(r.Context())
	in := AccountInput{Name: req.Name, WABAID: req.WabaId, AccessToken: deref(req.AccessToken), AppID: req.AppId, AppSecret: deref(req.AppSecret)}
	acc, err := h.svc.Connect(r.Context(), in, &actor.ID)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, accountToAPI(acc))
}

// UpdateWhatsAppAccount implements api.ServerInterface.
func (h *Handler) UpdateWhatsAppAccount(w http.ResponseWriter, r *http.Request, id api.AccountId) {
	var req api.UpdateWhatsAppAccountRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	var status *string
	if req.Status != nil {
		s := string(*req.Status)
		status = &s
	}
	acc, err := h.svc.Update(r.Context(), id, UpdateInput{Name: req.Name, AccessToken: req.AccessToken, AppSecret: req.AppSecret, AppID: req.AppId, Status: status})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, accountToAPI(acc))
}

// DisconnectWhatsAppAccount implements api.ServerInterface.
func (h *Handler) DisconnectWhatsAppAccount(w http.ResponseWriter, r *http.Request, id api.AccountId) {
	if err := h.svc.Disconnect(r.Context(), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// SyncWhatsAppAccount implements api.ServerInterface.
func (h *Handler) SyncWhatsAppAccount(w http.ResponseWriter, r *http.Request, id api.AccountId) {
	n, t, err := h.svc.Sync(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.SyncResult{PhoneNumbers: n, Templates: t})
}

// ListPhoneNumbers implements api.ServerInterface.
func (h *Handler) ListPhoneNumbers(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.q.ListPhoneNumbers(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	imports, err := h.svc.q.ListHistoryImports(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	byNumber := make(map[uuid.UUID]*api.HistoryImport, len(imports))
	for _, i := range imports {
		byNumber[i.ID] = &api.HistoryImport{Status: api.HistoryImportStatus(i.Status), Progress: int(i.Progress), Messages: i.Messages,
			Contacts: i.Contacts}
		if i.Status != "waiting" {
			byNumber[i.ID].FinishedAt = i.FinishedAt
		}
	}
	onboardings, err := h.svc.q.ListNumberOnboardings(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	syncs := make(map[string]*api.CoexistenceSync, len(onboardings))
	for _, o := range onboardings {
		syncs[o.PhoneNumberID] = syncToAPI(db.MetaOnboarding{Coexistence: true, CreatedAt: o.CreatedAt, SyncUntil: o.SyncUntil, SyncFailedAt: o.SyncFailedAt,
			ContactsSyncRequestedAt: o.ContactsSyncRequestedAt, ContactsSyncElsewhere: o.ContactsSyncElsewhere,
			HistorySyncRequestedAt: o.HistorySyncRequestedAt, HistorySyncElsewhere: o.HistorySyncElsewhere})
	}
	tiers := map[uuid.UUID][]string{}
	for _, p := range rows {
		tiers[p.AccountID] = append(tiers[p.AccountID], p.MessagingLimit)
	}
	out := make([]api.PhoneNumber, len(rows))
	for i, p := range rows {
		out[i] = api.PhoneNumber{Id: p.ID, AccountId: p.AccountID, AccountName: p.AccountName, PhoneNumberId: p.PhoneNumberID,
			DisplayPhoneNumber: p.DisplayPhoneNumber, VerifiedName: p.VerifiedName, QualityRating: p.QualityRating,
			MessagingLimit: p.MessagingLimit, CampaignLimit: CampaignLimit(p.MessagingLimit, tiers[p.AccountID]), ThroughputLevel: &p.ThroughputLevel, IsDefault: p.IsDefault,
			SignalsCheckedAt: p.SignalsCheckedAt, NameStatus: &p.NameStatus, NewNameStatus: &p.NewNameStatus, Coexistence: &p.Coexistence, IsOnBizApp: p.IsOnBizApp,
			ThroughputCapMps: ThroughputCap(p.ThroughputCapMps, p.IsOnBizApp), HistoryImport: byNumber[p.ID], CoexistenceSync: syncs[p.PhoneNumberID]}
		if p.ThroughputMps != nil {
			mps := int(*p.ThroughputMps)
			out[i].ThroughputMps = &mps
		}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CampaignLimit is the limit the campaigns of a number keep to, as the API
// returns it: own is its stored tier, account the tiers of its account.
func CampaignLimit(own string, account []string) *api.CampaignLimit {
	l := whatsapp.CampaignLimitOf(own, account...)
	return &api.CampaignLimit{Tier: l.Tier, Limit: l.Limit, Assumed: l.Assumed}
}

// SetDefaultPhoneNumber implements api.ServerInterface.
func (h *Handler) SetDefaultPhoneNumber(w http.ResponseWriter, r *http.Request, id api.PhoneNumberId) {
	if err := h.svc.SetDefaultNumber(r.Context(), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// hostCallbackURL is the webhook at the address of the request (the
// tenant's own host), with PUBLIC_APP_URL's scheme.
func (h *Handler) hostCallbackURL(r *http.Request) string {
	host := storage.RequestHost(r.Context())
	u, err := url.Parse(h.opts.PublicURL)
	if host == "" || err != nil || u.Scheme == "" {
		return h.opts.PublicURL + HostWebhookPath
	}
	return u.Scheme + "://" + host + HostWebhookPath
}

func (h *Handler) connectionToAPI(r *http.Request, c Connection) (api.MetaConnection, error) {
	secrets, err := h.svc.AppSecrets(r.Context())
	if err != nil {
		return api.MetaConnection{}, err
	}
	// Tech Provider numbers are signed with the platform's app secret.
	signed := len(secrets) > 0
	if !signed {
		if signed, err = h.svc.usesTechProvider(r.Context()); err != nil {
			return api.MetaConnection{}, err
		}
	}
	row := c.Row
	keyed := h.opts.WebhookBaseURL + WebhookKeyPath + c.WebhookKey
	host := h.hostCallbackURL(r)
	if tenant.HostKindOf(r.Context()) == tenant.HostShared {
		// The shared app host names no workspace: only the keyed address
		// reaches this one.
		host = keyed
	}
	return api.MetaConnection{
		Method:                api.MetaConnectionMethod(row.Method),
		CallbackUrl:           keyed,
		HostCallbackUrl:       host,
		VerifyToken:           c.VerifyToken,
		Fields:                append([]string(nil), WebhookFields...),
		SignatureVerification: signed,
		TechProviderEnabled:   h.svc.TechProviderEnabled(r.Context()),
		OwnAppEnabled:         h.svc.OwnAppEnabled(r.Context()),
		WebhookKeyRotatedAt:   row.WebhookKeyRotatedAt,
		PreviousKeyExpiresAt:  futureOrNil(row.PreviousKeyExpiresAt),
		VerifyTokenRotatedAt:  row.VerifyTokenRotatedAt,
		Health: api.MetaWebhookHealth{LastWebhookAt: row.LastWebhookAt, SignatureFailures: row.SignatureFailures,
			LastSignatureFailureAt: row.LastSignatureFailureAt, WabaMismatches: row.WabaMismatches,
			LastWabaMismatchAt: row.LastWabaMismatchAt, LastMismatchWabaId: row.LastMismatchWabaID},
	}, nil
}

func futureOrNil(t *time.Time) *time.Time {
	if t == nil || !t.After(time.Now()) {
		return nil
	}
	return t
}

func (h *Handler) writeConnection(w http.ResponseWriter, r *http.Request, c Connection, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.connectionToAPI(r, c)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetMetaConnection implements api.ServerInterface.
func (h *Handler) GetMetaConnection(w http.ResponseWriter, r *http.Request) {
	c, err := h.svc.Connection(r.Context())
	h.writeConnection(w, r, c, err)
}

// RotateMetaWebhookKey implements api.ServerInterface.
func (h *Handler) RotateMetaWebhookKey(w http.ResponseWriter, r *http.Request) {
	var req api.RotateMetaWebhookKeyRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	c, err := h.svc.RotateWebhookKey(r.Context(), time.Duration(req.GraceHours)*time.Hour)
	h.writeConnection(w, r, c, err)
}

// RotateMetaVerifyToken implements api.ServerInterface.
func (h *Handler) RotateMetaVerifyToken(w http.ResponseWriter, r *http.Request) {
	c, err := h.svc.RotateVerifyToken(r.Context())
	h.writeConnection(w, r, c, err)
}

// TestWhatsAppAccount implements api.ServerInterface.
func (h *Handler) TestWhatsAppAccount(w http.ResponseWriter, r *http.Request, id api.AccountId) {
	// Messora's addresses for this workspace: Meta may send the numbers'
	// webhooks to any of them.
	c, err := h.svc.Connection(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	known := []string{h.opts.WebhookBaseURL + WebhookKeyPath + c.WebhookKey, h.hostCallbackURL(r),
		h.opts.PublicURL + HostWebhookPath, h.tpCallbackURL()}
	res, err := h.svc.TestConnection(r.Context(), id, known)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	checks := make([]api.MetaConnectionCheck, len(res.Checks))
	for i, c := range res.Checks {
		params := c.Params
		if params == nil {
			params = map[string]string{}
		}
		checks[i] = api.MetaConnectionCheck{Key: api.MetaConnectionCheckKey(c.Key), Status: api.MetaConnectionCheckStatus(c.Status),
			Code: c.Code, Params: params, Message: c.Message}
		if c.Explanation != nil {
			checks[i].Explanation = explanationAPI(*c.Explanation, r.Header.Get("Accept-Language"))
		}
	}
	httpx.JSON(w, r, http.StatusOK, api.MetaConnectionTest{Ok: res.OK(), Checks: checks, PhoneNumbers: res.PhoneNumbers,
		Subscribed: res.Subscribed, SubscribedNow: res.SubscribedNow, Account: accountToAPI(res.Account)})
}

// ListTemplates implements api.ServerInterface.
func (h *Handler) ListTemplates(w http.ResponseWriter, r *http.Request, p api.ListTemplatesParams) {
	rows, err := h.svc.q.ListTemplates(r.Context(), db.ListTemplatesParams{AccountID: p.AccountId, Status: p.Status})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.Template, 0, len(rows))
	for _, t := range rows {
		out = append(out, templateToAPI(db.MessageTemplate{ID: t.ID, AccountID: t.AccountID, MetaTemplateID: t.MetaTemplateID, Name: t.Name,
			Language: t.Language, Category: t.Category, Status: t.Status, ParameterFormat: t.ParameterFormat, Components: t.Components,
			RejectedReason: t.RejectedReason, QualityScore: t.QualityScore, SyncedAt: t.SyncedAt}, t.AccountName))
	}
	if h.templateView != nil {
		if out, err = h.templateView(r.Context(), principal.From(r.Context()), p.ConversationId, out); err != nil {
			httpx.WriteError(w, r, err, h.log)
			return
		}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// TemplateApproval decides whether the caller's template must wait for
// the company's approval: it returns the recorded request when it must,
// nil when the template may be submitted now.
type TemplateApproval func(ctx context.Context, p *principal.Principal, req api.CreateTemplateRequest) (*api.ApprovalRequest, error)

// TemplateView decorates or narrows a template list (Departments mode).
type TemplateView func(ctx context.Context, p *principal.Principal, conversationID *uuid.UUID, list []api.Template) ([]api.Template, error)

// SetTemplateView installs the Departments mode view of template lists.
func (h *Handler) SetTemplateView(f TemplateView) { h.templateView = f }

// SetTemplateApproval installs the approval check of template creation.
func (h *Handler) SetTemplateApproval(f TemplateApproval) { h.approval = f }

// CreateTemplate implements api.ServerInterface. A member with
// templates.create (not templates.manage) may need the company's
// approval first: then nothing goes to Meta and the answer is 202.
func (h *Handler) CreateTemplate(w http.ResponseWriter, r *http.Request, _ api.CreateTemplateParams) {
	var req api.CreateTemplateRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if p := principal.From(r.Context()); h.approval != nil && p != nil && !p.Has("templates.manage") {
		ar, err := h.approval(r.Context(), p, req)
		if err != nil {
			httpx.WriteError(w, r, err, h.log)
			return
		}
		if ar != nil {
			httpx.JSON(w, r, http.StatusAccepted, ar)
			return
		}
	}
	t, err := h.SubmitTemplate(r.Context(), req)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, t)
}

// SubmitTemplate submits req to Meta's review as the context's caller
// (the approved action of a template creation runs it as the requester).
func (h *Handler) SubmitTemplate(ctx context.Context, req api.CreateTemplateRequest) (api.Template, error) {
	account, err := h.svc.templateAccount(ctx, req.AccountId)
	if err != nil {
		return api.Template{}, err
	}
	comps, _ := json.Marshal(req.Components)
	in := TemplateInput{AccountID: account, Name: req.Name, Language: req.Language, Category: string(req.Category), Components: comps}
	if req.ParameterFormat != nil {
		in.ParameterFormat = string(*req.ParameterFormat)
	}
	t, err := h.svc.CreateTemplate(ctx, in)
	if err != nil {
		return api.Template{}, err
	}
	return templateToAPI(t, ""), nil
}

// GetTemplate implements api.ServerInterface.
func (h *Handler) GetTemplate(w http.ResponseWriter, r *http.Request, id api.TemplateId) {
	t, err := h.svc.q.GetTemplateWithAccount(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		err = apperr.NotFound("Template not found.")
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, templateToAPI(db.MessageTemplate{ID: t.ID, AccountID: t.AccountID, MetaTemplateID: t.MetaTemplateID, Name: t.Name,
		Language: t.Language, Category: t.Category, Status: t.Status, ParameterFormat: t.ParameterFormat, Components: t.Components,
		RejectedReason: t.RejectedReason, QualityScore: t.QualityScore, SyncedAt: t.SyncedAt}, t.AccountName))
}

// DeleteTemplate implements api.ServerInterface.
func (h *Handler) DeleteTemplate(w http.ResponseWriter, r *http.Request, id api.TemplateId) {
	if err := h.svc.DeleteTemplate(r.Context(), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// UploadTemplateSample implements api.ServerInterface; the body is the file.
func (h *Handler) UploadTemplateSample(w http.ResponseWriter, r *http.Request, p api.UploadTemplateSampleParams) {
	account, err := h.svc.templateAccount(r.Context(), p.AccountId)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	handle, mime, size, err := h.svc.UploadTemplateSample(r.Context(), account, p.Filename, r.Header.Get("Content-Type"), r.Body)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, api.TemplateSample{Handle: handle, MimeType: mime, Size: size})
}
