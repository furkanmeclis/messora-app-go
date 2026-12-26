package channels

import (
	"context"
	"net/http"
	"slices"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Company side: Embedded Signup ──────────────────────────────────────────

func onboardingToAPI(o Onboarding, holding []uuid.UUID, acceptLanguage string) api.TechProviderOnboarding {
	r := o.Row
	out := api.TechProviderOnboarding{Id: r.ID, WabaId: r.WabaID, PhoneNumberId: r.PhoneNumberID, BusinessId: r.BusinessID,
		Name: r.Name, Status: api.TechProviderOnboardingStatus(r.Status), Step: api.TechProviderOnboardingStep(r.Step),
		AccountId: r.AccountID, Attempts: int(r.Attempts), ErrorCode: r.ErrorCode, ErrorMessage: r.ErrorMessage,
		PlatformManaged: &r.PlatformManaged, PinGenerated: r.PinGenerated, Coexistence: r.Coexistence, CoexistenceSync: syncToAPI(r), CancelLosesData: slices.Contains(holding, r.ID), CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, CompletedAt: r.CompletedAt}
	if r.Status == OnboardingFailed {
		out.Explanation = onboardingExplanation(r.ErrorCode, r.ErrorMeta, acceptLanguage)
	}
	if o.PIN != "" {
		pin := o.PIN
		out.Pin = &pin
	}
	return out
}

// syncToAPI is the state of a coexistence onboarding's syncs, nil for
// another onboarding.
func syncToAPI(r db.MetaOnboarding) *api.CoexistenceSync {
	if !r.Coexistence {
		return nil
	}
	state := func(requestedAt *time.Time, elsewhere bool) api.CoexistenceSyncState {
		switch {
		case elsewhere:
			return api.CoexistenceSyncStateRequestedElsewhere
		case requestedAt != nil && requestedAt.Before(r.CreatedAt):
			return api.CoexistenceSyncStateTransferredEarlier
		case requestedAt != nil:
			return api.CoexistenceSyncStateRequested
		case r.SyncFailedAt != nil:
			return api.CoexistenceSyncStateFailed
		}
		return api.CoexistenceSyncStatePending
	}
	return &api.CoexistenceSync{Contacts: state(r.ContactsSyncRequestedAt, r.ContactsSyncElsewhere), History: state(r.HistorySyncRequestedAt, r.HistorySyncElsewhere), Until: r.SyncUntil}
}

// GetTechProvider implements api.ServerInterface.
func (h *Handler) GetTechProvider(w http.ResponseWriter, r *http.Request) {
	cfg, err := h.svc.enabledTechProvider(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	rows, err := h.svc.Onboardings(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	inApp, err := h.svc.q.ListCoexistenceAccounts(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	holding, err := h.svc.q.ListOnboardingsHoldingData(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	managed, err := h.svc.q.ListPlatformManagedAccountIDs(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	list := make([]api.TechProviderOnboarding, len(rows))
	for i, row := range rows {
		list[i] = onboardingToAPI(Onboarding{Row: row}, holding, r.Header.Get("Accept-Language"))
	}
	version := cfg.GraphAPIVersion
	if version == "" {
		version = h.svc.wa.Version()
	}
	httpx.JSON(w, r, http.StatusOK, api.TechProvider{AppId: cfg.AppID, ConfigurationId: cfg.ConfigurationID, GraphApiVersion: version,
		Scopes: append([]string(nil), TechProviderScopes...), CoexistenceEnabled: cfg.CoexistenceFor(tenant.ID(r.Context())),
		CoexistenceAccountIds: append([]uuid.UUID{}, inApp...), ManagedAccountIds: ptrTo(append([]uuid.UUID{}, managed...)), Onboardings: list})
}

// StartTechProviderOnboarding implements api.ServerInterface.
func (h *Handler) StartTechProviderOnboarding(w http.ResponseWriter, r *http.Request) {
	var req api.StartTechProviderOnboardingRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	actor := principal.From(r.Context())
	o, err := h.svc.StartOnboarding(r.Context(), OnboardingInput{Code: req.Code, WABAID: req.WabaId, PhoneNumberID: deref(req.PhoneNumberId),
		Coexistence: req.Coexistence != nil && *req.Coexistence, KVKKConfirmed: req.KvkkConfirmed != nil && *req.KvkkConfirmed,
		BusinessID: deref(req.BusinessId), Name: deref(req.Name), PIN: deref(req.Pin),
		ReconnectAccountID: req.ReconnectAccountId}, &actor.ID)
	h.writeOnboarding(w, r, o, err)
}

// RetryTechProviderOnboarding implements api.ServerInterface.
func (h *Handler) RetryTechProviderOnboarding(w http.ResponseWriter, r *http.Request, id api.OnboardingId) {
	var req api.RetryTechProviderOnboardingRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	actor := principal.From(r.Context())
	o, err := h.svc.RetryOnboarding(r.Context(), id, RetryInput{Code: deref(req.Code), PIN: deref(req.Pin),
		KVKKConfirmed: req.KvkkConfirmed != nil && *req.KvkkConfirmed, LeftAppConfirmed: req.LeftAppConfirmed != nil && *req.LeftAppConfirmed}, &actor.ID)
	h.writeOnboarding(w, r, o, err)
}

// CancelTechProviderOnboarding implements api.ServerInterface.
func (h *Handler) CancelTechProviderOnboarding(w http.ResponseWriter, r *http.Request, id api.OnboardingId) {
	o, err := h.svc.CancelOnboarding(r.Context(), id)
	h.writeOnboarding(w, r, o, err)
}

func (h *Handler) writeOnboarding(w http.ResponseWriter, r *http.Request, o Onboarding, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	holding, err := h.svc.q.ListOnboardingsHoldingData(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, onboardingToAPI(o, holding, r.Header.Get("Accept-Language")))
}

// DisconnectTechProviderAccount implements api.ServerInterface.
func (h *Handler) DisconnectTechProviderAccount(w http.ResponseWriter, r *http.Request, id api.AccountId) {
	acc, warning, err := h.svc.DisconnectTechProvider(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.TechProviderDisconnect{Account: accountToAPI(acc)}
	if warning != "" {
		out.Warning = &warning
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ── Platform side ──────────────────────────────────────────────────────────

// tpCallbackURL is the platform webhook address shown to the platform
// admin and checked by the test.
func (h *Handler) tpCallbackURL() string { return h.opts.WebhookBaseURL + TechProviderWebhookPath }

func (h *Handler) writePlatformTechProvider(w http.ResponseWriter, r *http.Request, c TechProviderConfig) {
	out := h.platformTechProviderToAPI(c)
	type workspace = struct {
		Id   uuid.UUID `json:"id"`
		Name string    `json:"name"`
	}
	out.CoexistenceWorkspaces = []workspace{}
	if len(c.CoexistenceWorkspaces) > 0 {
		rows, err := h.svc.q.ExtensionRolloutTenants(tenant.Platform(r.Context()), c.CoexistenceWorkspaces)
		if err != nil {
			httpx.WriteError(w, r, err, h.log)
			return
		}
		for _, t := range rows {
			out.CoexistenceWorkspaces = append(out.CoexistenceWorkspaces, workspace{t.ID, t.Name})
		}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func (h *Handler) platformTechProviderToAPI(c TechProviderConfig) api.PlatformTechProvider {
	n, last := Unrouted()
	out := api.PlatformTechProvider{Enabled: c.Enabled, Ready: c.Ready(), AppId: nonEmpty(c.AppID), ConfigurationId: nonEmpty(c.ConfigurationID),
		BusinessId: nonEmpty(c.BusinessID), GraphApiVersion: nonEmpty(c.GraphAPIVersion), DefaultGraphApiVersion: h.svc.wa.Version(),
		AppSecretConfigured: c.AppSecret != "", SystemUserTokenConfigured: c.SystemUserToken != "",
		VerifyToken: nonEmpty(c.VerifyToken), CallbackUrl: h.tpCallbackURL(), Scopes: append([]string(nil), TechProviderScopes...),
		UnroutedEntries: n, LastUnroutedWabaId: nonEmpty(last), UpdatedAt: c.UpdatedAt,
		OwnAppEnabled: c.OwnAppEnabled, CoexistenceEnabled: c.CoexistenceEnabled, CoexistenceRollout: api.PlatformTechProviderCoexistenceRollout(c.CoexistenceRollout)}
	return out
}

// GetPlatformTechProvider implements api.ServerInterface (admin host,
// platform session; the admin panel's Meta / Tech Provider page).
func (h *Handler) GetPlatformTechProvider(w http.ResponseWriter, r *http.Request) {
	c, err := h.svc.TechProvider(tenant.Platform(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.writePlatformTechProvider(w, r, c)
}

// UpdatePlatformTechProvider implements api.ServerInterface. Platform work
// runs as messora_platform (tenant.Platform), which may write
// platform_settings, and is audited in platform_audit_logs.
func (h *Handler) UpdatePlatformTechProvider(w http.ResponseWriter, r *http.Request) {
	var req api.UpdatePlatformTechProviderRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	ctx := tenant.Platform(r.Context())
	p := TechProviderPatch{Enabled: req.Enabled, AppID: req.AppId, ConfigurationID: req.ConfigurationId, BusinessID: req.BusinessId, GraphAPIVersion: req.GraphApiVersion,
		AppSecret: req.AppSecret, SystemUserToken: req.SystemUserToken, RotateVerifyToken: req.RotateVerifyToken != nil && *req.RotateVerifyToken,
		CoexistenceEnabled: req.CoexistenceEnabled, CoexistenceWorkspaces: req.CoexistenceWorkspaceIds, OwnAppEnabled: req.OwnAppEnabled}
	if req.CoexistenceRollout != nil {
		p.CoexistenceRollout = ptrTo(string(*req.CoexistenceRollout))
	}
	c, changed, err := h.svc.UpdateTechProvider(ctx, h.svc.pool, p)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if slices.Contains(changed, "system_user_token") {
		go h.svc.recheckManaged(context.WithoutCancel(r.Context()))
	}
	h.writePlatformTechProvider(w, r, c)
}

// TestPlatformTechProvider implements api.ServerInterface.
func (h *Handler) TestPlatformTechProvider(w http.ResponseWriter, r *http.Request) {
	checks, err := h.svc.TestTechProvider(tenant.Platform(r.Context()), h.tpCallbackURL())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.PlatformTechProviderTest{Ok: true, Checks: make([]api.PlatformTechProviderCheck, len(checks))}
	for i, c := range checks {
		params := c.Params
		if params == nil {
			params = map[string]string{}
		}
		out.Checks[i] = api.PlatformTechProviderCheck{Key: api.PlatformTechProviderCheckKey(c.Key), Status: api.PlatformTechProviderCheckStatus(c.Status),
			Code: c.Code, Params: params, Message: c.Message}
		out.Ok = out.Ok && c.Status != CheckError
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// noBusinessHint tells the platform admin what the list needs.
const noBusinessHint = "Messora's business portfolio is not set, so its WhatsApp accounts are not listed. Enter the business portfolio ID in the Tech Provider settings, or name the account by its ID."

// ownAccountsHint tells the platform admin why Meta lists nothing.
const ownAccountsHint = "The system user reaches no WhatsApp Business Account. In Meta Business Settings open Users → System users, choose Messora's system user, press Assign assets → WhatsApp accounts and give it full control of the account."

func ownAccountsToAPI(o OwnAccounts) api.PlatformOwnWhatsAppAccounts {
	out := api.PlatformOwnWhatsAppAccounts{Accounts: []api.PlatformOwnWhatsAppAccount{}, Incomplete: o.Incomplete, BusinessMissing: o.NoBusiness}
	switch {
	case len(o.Accounts) > 0:
	case o.NoBusiness:
		out.Hint = ptrS(noBusinessHint)
	default:
		out.Hint = ptrS(ownAccountsHint)
	}
	for _, a := range o.Accounts {
		x := api.PlatformOwnWhatsAppAccount{WabaId: a.WABAID, Name: a.Name, Error: nonEmpty(a.Error), PhoneNumbers: []api.PlatformOwnPhoneNumber{}}
		if t := a.Workspace; t != nil {
			x.Workspace = &api.TenantRef{Id: t.TenantID, Slug: t.Slug, Name: t.Name}
		}
		for _, n := range a.Numbers {
			y := api.PlatformOwnPhoneNumber{Id: n.ID, DisplayPhoneNumber: n.DisplayPhoneNumber, VerifiedName: n.VerifiedName, Status: n.Status,
				OnBusinessApp: n.OnBizApp(), Takeover: api.PlatformOwnPhoneNumberTakeover(n.Takeover)}
			if t := n.Workspace; t != nil {
				y.Workspace, y.Connected = &api.TenantRef{Id: t.TenantID, Slug: t.Slug, Name: t.Name}, t.Status == "active"
			}
			x.PhoneNumbers = append(x.PhoneNumbers, y)
		}
		out.Accounts = append(out.Accounts, x)
	}
	return out
}

// ListPlatformOwnWhatsAppAccounts implements api.ServerInterface.
func (h *Handler) ListPlatformOwnWhatsAppAccounts(w http.ResponseWriter, r *http.Request, p api.ListPlatformOwnWhatsAppAccountsParams) {
	list, err := h.svc.ListOwnAccounts(tenant.Platform(r.Context()), deref(p.WabaId))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, ownAccountsToAPI(list))
}

// ConnectPlatformOwnNumber implements api.ServerInterface.
func (h *Handler) ConnectPlatformOwnNumber(w http.ResponseWriter, r *http.Request, id api.TenantId) {
	var req api.ConnectPlatformOwnNumberRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	o, err := h.svc.ConnectOwnNumber(tenant.Platform(r.Context()), id, OwnNumberInput{WABAID: req.WabaId, PhoneNumberID: req.PhoneNumberId,
		Name: deref(req.Name), PIN: deref(req.Pin), ConfirmTakeover: req.ConfirmTakeover != nil && *req.ConfirmTakeover})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, onboardingToAPI(o, nil, r.Header.Get("Accept-Language")))
}

// ReconnectManagedAccount implements api.ServerInterface.
func (h *Handler) ReconnectManagedAccount(w http.ResponseWriter, r *http.Request, id api.AccountId) {
	actor := principal.From(r.Context())
	o, err := h.svc.ReconnectOwnNumber(r.Context(), id, &actor.ID)
	h.writeOnboarding(w, r, o, err)
}
