package channels

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Numbers of Messora's own business (docs/TECH_PROVIDER.md). Meta's popup
// refuses a number of the portfolio that owns Messora's app, so a platform
// admin connects it for a company with the system user token of the Tech
// Provider settings. The steps are the onboarding's (onboarding.go) without
// the code exchange, and the result is an ordinary Tech Provider account.
//
// Such an account (platform_managed) has no token of its own: it reads the
// one in the platform settings (openToken), so replacing that one there is
// enough. Its access_token_enc holds only managedMarker.

// managedMarker is sealed in place of a managed account's token: an empty
// one means that the account was retired or erased.
const managedMarker = "platform-managed"

const (
	ownNumbersTimeout   = 40 * time.Second
	ownPreflightTimeout = 10 * time.Second
	recheckTimeout      = 10 * time.Minute
)

// What connecting a number takes it away from.
const (
	TakeoverNone      = "none"
	TakeoverInApp     = "in_app"
	TakeoverElsewhere = "connected_elsewhere"
)

func errManagedByMessora() error {
	return apperr.Conflict("NUMBER_MANAGED_BY_MESSORA", "Messora connected this number for you; it is not connected through Meta's popup.")
}

func noAccessMsg(wabaID string) string {
	return fmt.Sprintf("Messora's system user has no access to WhatsApp Business Account %s; assign the account to it in Meta Business Settings.", wabaID)
}

// systemTokenProblem is why the system user token cannot connect a number
// ("" when it can).
func systemTokenProblem(cfg TechProviderConfig, info whatsapp.TokenInfo) string {
	if !info.Valid {
		return "Meta says the system user token is not valid: " + info.Error
	}
	if info.AppID != "" && info.AppID != cfg.AppID {
		return "The system user token was created for another Meta app, not for Messora's."
	}
	var missing []string
	for _, sc := range requiredScopes {
		if !slices.Contains(info.Scopes, sc) {
			missing = append(missing, sc)
		}
	}
	if len(missing) > 0 {
		return "The system user token lacks the permission " + strings.Join(missing, " and ") + "."
	}
	return ""
}

// refusesAccess reports Meta's answer about an object the token may not
// see: it does not exist for it, or a permission on it is missing.
func refusesAccess(err error) bool {
	var api *whatsapp.APIError
	return errors.As(err, &api) && !api.NoCode && (api.Code == 100 || api.Code == 10 || api.Code == 3 || api.Code >= 200 && api.Code < 300)
}

// systemToken checks the stored system user token with Meta.
func (s *Service) systemToken(ctx context.Context) (TechProviderConfig, whatsapp.TokenInfo, error) {
	var info whatsapp.TokenInfo
	cfg, err := s.TechProvider(ctx)
	switch {
	case err != nil:
		return cfg, info, err
	case !cfg.Enabled || !cfg.Ready():
		return cfg, info, apperr.Conflict("TECH_PROVIDER_OFF", "Complete Messora's Tech Provider set-up and turn it on first.")
	case cfg.SystemUserToken == "":
		return cfg, info, apperr.Conflict("SYSTEM_TOKEN_MISSING", "No system user token is stored in Messora's Tech Provider settings.")
	}
	info, err = s.tpClient(cfg).DebugToken(ctx, cfg.SystemUserToken, cfg.appToken())
	if err != nil {
		return cfg, info, metaFailure(err)
	}
	if p := systemTokenProblem(cfg, info); p != "" {
		return cfg, info, apperr.Conflict("SYSTEM_TOKEN_INVALID", p)
	}
	return cfg, info, nil
}

// OwnNumber is a phone number of a WhatsApp Business Account the system
// user token reaches.
type OwnNumber struct {
	whatsapp.PhoneNumber
	Workspace *db.PlatformNumbersByMetaIDRow // the company that has it
	Takeover  string
}

// OwnAccount is such an account.
type OwnAccount struct {
	WABAID, Name string
	Workspace    *db.PlatformAccountsByWABARow
	Numbers      []OwnNumber
	Error        string // why its numbers could not be read
}

// OwnAccounts is what the system user token reaches.
type OwnAccounts struct {
	Accounts []OwnAccount
	// Incomplete: Meta refused one of the lists, so an account may be
	// missing; it can still be named by its ID.
	Incomplete bool
	// NoBusiness: Messora's business portfolio is not known (neither in the
	// settings nor from Meta), so the accounts it owns are not listed.
	NoBusiness bool
}

// ListOwnAccounts asks Meta for the WhatsApp Business Accounts of Messora's
// business, those shared with it and those assigned to the system user, and for wabaID when one
// is given. ctx is platform work.
func (s *Service) ListOwnAccounts(ctx context.Context, wabaID string) (OwnAccounts, error) {
	var out OwnAccounts
	wabaID = strings.TrimSpace(wabaID)
	if wabaID != "" && !digits.MatchString(wabaID) {
		return out, apperr.Validation("waba_id", "WhatsApp Business Account ID must be numeric.")
	}
	ctx, cancel := context.WithTimeout(ctx, ownNumbersTimeout)
	defer cancel()
	cfg, info, err := s.systemToken(ctx)
	if err != nil {
		return out, err
	}
	wa, token := s.tpClient(cfg), cfg.SystemUserToken
	add := func(list ...whatsapp.BusinessAccount) {
		for _, a := range list {
			if !digits.MatchString(a.ID) {
				continue
			}
			i := slices.IndexFunc(out.Accounts, func(o OwnAccount) bool { return o.WABAID == a.ID })
			switch {
			case i < 0:
				out.Accounts = append(out.Accounts, OwnAccount{WABAID: a.ID, Name: a.Name})
			case out.Accounts[i].Name == "":
				out.Accounts[i].Name = a.Name
			}
		}
	}
	if wabaID != "" {
		a, err := wa.GetBusinessAccount(ctx, wabaID, token)
		if refusesAccess(err) {
			return out, apperr.Conflict("WABA_NOT_REACHABLE", noAccessMsg(wabaID))
		}
		if err != nil {
			return out, metaFailure(err)
		}
		add(a)
	} else {
		note := func(list string, err error) {
			if err != nil {
				out.Incomplete = true
				s.log.WarnContext(ctx, "list the WhatsApp accounts of the platform's business", "list", list, "error", logger.SafeErr(err))
			}
		}
		assigned, err := wa.AssignedAccounts(ctx, token)
		note("assigned", err)
		add(assigned...)
		businesses, err := ownBusinesses(ctx, wa, cfg)
		note("businesses", err)
		out.NoBusiness = len(businesses) == 0
		for _, b := range businesses {
			owned, err := wa.OwnedAccounts(ctx, b, token)
			note("owned", err)
			add(owned...)
			shared, err := wa.ClientAccounts(ctx, b, token)
			note("client", err)
			add(shared...)
		}
		for _, id := range info.Targets["whatsapp_business_management"] {
			add(whatsapp.BusinessAccount{ID: id})
		}
	}
	g, gctx := errgroup.WithContext(ctx)
	g.SetLimit(5)
	for i := range out.Accounts {
		a := &out.Accounts[i]
		g.Go(func() error {
			if a.Name == "" {
				if got, err := wa.GetBusinessAccount(gctx, a.WABAID, token); err == nil {
					a.Name = got.Name
				}
			}
			numbers, err := wa.ListPhoneNumbers(gctx, a.WABAID, token)
			if err != nil {
				a.Error = metaFailure(err).Error()
			}
			for _, n := range numbers {
				a.Numbers = append(a.Numbers, OwnNumber{PhoneNumber: n})
			}
			return nil
		})
	}
	if err := g.Wait(); err != nil {
		return out, err
	}
	return out, s.ownWorkspaces(ctx, out.Accounts)
}

// ownBusinesses are the ids of Messora's business portfolio: the one in the
// settings, or those Meta lists for the system user. Meta lists none for
// some system users and has no field that names an app's owner.
func ownBusinesses(ctx context.Context, wa *whatsapp.Client, cfg TechProviderConfig) ([]string, error) {
	if cfg.BusinessID != "" {
		return []string{cfg.BusinessID}, nil
	}
	return wa.Businesses(ctx, cfg.SystemUserToken)
}

// ownWorkspaces adds which company has each account and number.
func (s *Service) ownWorkspaces(ctx context.Context, accounts []OwnAccount) error {
	ctx = tenant.Platform(ctx)
	var wabas, numbers []string
	for _, a := range accounts {
		wabas = append(wabas, a.WABAID)
		for _, n := range a.Numbers {
			numbers = append(numbers, n.ID)
		}
	}
	byWABA, err := s.q.PlatformAccountsByWABA(ctx, wabas)
	if err != nil {
		return err
	}
	byNumber, err := s.q.PlatformNumbersByMetaID(ctx, numbers)
	if err != nil {
		return err
	}
	for i := range accounts {
		a := &accounts[i]
		for j := range byWABA {
			if byWABA[j].WabaID == a.WABAID {
				a.Workspace = &byWABA[j]
			}
		}
		for k := range a.Numbers {
			n := &a.Numbers[k]
			for j := range byNumber {
				if byNumber[j].PhoneNumberID == n.ID {
					n.Workspace = &byNumber[j]
				}
			}
			n.Takeover = takeover(n.PhoneNumber, n.Workspace != nil)
		}
	}
	return nil
}

// takeover is what connecting n takes it away from. known: Messora has the
// number, so being connected already means connected here.
func takeover(n whatsapp.PhoneNumber, known bool) string {
	on := n.OnBizApp()
	switch {
	case on != nil && *on:
		return TakeoverInApp
	case n.Status == "CONNECTED" && !known:
		return TakeoverElsewhere
	}
	return TakeoverNone
}

// OwnNumberInput is a platform admin connecting a number for a company.
type OwnNumberInput struct {
	WABAID, PhoneNumberID, Name, PIN string
	ConfirmTakeover                  bool
}

// ConnectOwnNumber connects a number of Messora's own business to a
// company. ctx is platform work; the onboarding runs as the company, with
// its row level security, and is recorded on both sides. What can be
// refused before anything changes is an error; a step that fails later
// leaves an onboarding to retry, by posting again or on its own page.
func (s *Service) ConnectOwnNumber(ctx context.Context, tenantID uuid.UUID, in OwnNumberInput) (Onboarding, error) {
	in.WABAID, in.PhoneNumberID, in.PIN = strings.TrimSpace(in.WABAID), strings.TrimSpace(in.PhoneNumberID), strings.TrimSpace(in.PIN)
	switch {
	case !digits.MatchString(in.WABAID):
		return Onboarding{}, apperr.Validation("waba_id", "WhatsApp Business Account ID must be numeric.")
	case !digits.MatchString(in.PhoneNumberID):
		return Onboarding{}, apperr.Validation("phone_number_id", "Phone number ID must be numeric.")
	case in.PIN != "" && !validPIN(in.PIN):
		return Onboarding{}, apperr.Validation("pin", "The PIN is 6 digits.")
	}
	t, err := s.q.GetTenant(tenant.Platform(ctx), tenantID)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return Onboarding{}, apperr.NotFound("Company not found.")
	case err != nil:
		return Onboarding{}, err
	case t.Status != "active":
		return Onboarding{}, apperr.Conflict("TENANT_NOT_ACTIVE", "This company is not active.")
	}
	company := tenant.Enter(ctx, tenantID)
	confirmed, err := s.checkOwnNumber(ctx, company, tenantID, in)
	if err != nil {
		return Onboarding{}, err
	}
	o, err := s.StartOnboarding(company, OnboardingInput{WABAID: in.WABAID, PhoneNumberID: in.PhoneNumberID, Name: in.Name, PIN: in.PIN,
		PlatformManaged: true, TakeoverConfirmed: confirmed}, nil)
	if o.Row.ID == uuid.Nil {
		return o, err
	}
	actx, cancel := afterwards(ctx)
	defer cancel()
	id := o.Row.ID
	return o, errors.Join(err, s.tx(tenant.Platform(actx), func(q *db.Queries) error {
		return audit.Record(tenant.Platform(actx), q, audit.Entry{Action: "tech_provider.number_connect", EntityType: "meta_onboarding", EntityID: &id, Tenant: &tenantID,
			Changes: map[string]any{"waba_id": in.WABAID, "phone_number_id": in.PhoneNumberID, "status": o.Row.Status, "step": o.Row.Step,
				"takeover_confirmed": confirmed}})
	}))
}

// checkOwnNumber refuses what cannot work before anything changes, here or
// at Meta, and reports whether the admin confirmed the takeover.
func (s *Service) checkOwnNumber(ctx, company context.Context, tenantID uuid.UUID, in OwnNumberInput) (confirmed bool, err error) {
	ctx, cancel := context.WithTimeout(ctx, ownPreflightTimeout)
	defer cancel()
	cfg, info, err := s.systemToken(ctx)
	if err != nil {
		return false, err
	}
	if ids := info.Targets["whatsapp_business_management"]; len(ids) > 0 && !slices.Contains(ids, in.WABAID) {
		return false, apperr.Conflict("WABA_NOT_REACHABLE", noAccessMsg(in.WABAID))
	}
	list, err := s.tpClient(cfg).ListPhoneNumbers(ctx, in.WABAID, cfg.SystemUserToken)
	if refusesAccess(err) {
		return false, apperr.Conflict("WABA_NOT_REACHABLE", noAccessMsg(in.WABAID))
	}
	if err != nil {
		return false, metaFailure(err)
	}
	acc := OwnAccount{WABAID: in.WABAID}
	for _, n := range list {
		acc.Numbers = append(acc.Numbers, OwnNumber{PhoneNumber: n})
	}
	accounts := []OwnAccount{acc}
	if err := s.ownWorkspaces(ctx, accounts); err != nil {
		return false, err
	}
	acc = accounts[0]
	i := slices.IndexFunc(acc.Numbers, func(n OwnNumber) bool { return n.ID == in.PhoneNumberID })
	if i < 0 {
		return false, apperr.Conflict("PHONE_NOT_IN_WABA", fmt.Sprintf("Phone number %s does not belong to WhatsApp Business Account %s.", in.PhoneNumberID, in.WABAID))
	}
	if w := acc.Workspace; w != nil && w.TenantID != tenantID {
		return false, apperr.Conflict("WABA_IN_USE", "This WhatsApp Business Account is connected to another Messora workspace.")
	}
	for _, n := range acc.Numbers { // all of them come with the account
		if n.Workspace != nil && n.Workspace.TenantID != tenantID {
			return false, apperr.Conflict("NUMBER_IN_USE", fmt.Sprintf("Phone number %s is connected to another Messora workspace.", n.DisplayPhoneNumber))
		}
	}
	number := acc.Numbers[i]
	if stored, err := s.q.GetWhatsAppAccountByWABA(company, in.WABAID); err == nil && stored.Status == "active" {
		if stored.ConnectionMethod == MethodOwnApp {
			return false, apperr.Conflict("WABA_CONNECTED_OWN_APP", "This WhatsApp Business Account is connected with the company's own Meta app; disable that account first.")
		}
		if number.Workspace != nil && number.Status == "CONNECTED" {
			return false, apperr.Conflict("NUMBER_ALREADY_CONNECTED", "This number is connected to the company already.")
		}
	} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return false, err
	}
	if err := s.checkNumbers(company, s.q, []string{in.PhoneNumberID}); err != nil {
		return false, err
	}
	need := number.Takeover
	if need == TakeoverNone { // it was in the app when it was connected
		inApp, err := s.q.GetCoexistenceOfNumber(company, in.PhoneNumberID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return false, err
		}
		if inApp {
			need = TakeoverInApp
		}
	}
	if need == TakeoverElsewhere {
		// Registered by this onboarding a moment ago, and stopped after it.
		open, err := s.q.GetOpenMetaOnboardingByWABA(company, in.WABAID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return false, err
		}
		if err == nil && open.PlatformManaged && open.PhoneNumberID == in.PhoneNumberID && open.Step == StepFinish {
			need = TakeoverNone
		}
	}
	switch {
	case need == TakeoverNone:
		return false, nil
	case in.ConfirmTakeover:
		return true, nil
	case need == TakeoverInApp:
		return false, apperr.Conflict("TAKEOVER_CONFIRMATION_REQUIRED", "The number is in the WhatsApp Business app; connecting it takes it out of the app. Confirm that.")
	}
	return false, apperr.Conflict("TAKEOVER_CONFIRMATION_REQUIRED", "The number is connected outside Messora already; connecting it may take it from its present provider. Confirm that.")
}

// ReconnectOwnNumber connects a managed account again for its company,
// without Meta's popup, which would refuse the number.
func (s *Service) ReconnectOwnNumber(ctx context.Context, account uuid.UUID, actor *uuid.UUID) (Onboarding, error) {
	acc, err := s.q.GetWhatsAppAccount(ctx, account)
	if errors.Is(err, pgx.ErrNoRows) {
		return Onboarding{}, apperr.NotFound("WhatsApp account not found.")
	}
	if err != nil {
		return Onboarding{}, err
	}
	if !acc.PlatformManaged {
		return Onboarding{}, apperr.Conflict("NOT_MANAGED_BY_MESSORA", "Connect this account again with Meta.")
	}
	phone, err := s.q.LastPlatformManagedNumber(ctx, &account)
	if errors.Is(err, pgx.ErrNoRows) {
		return Onboarding{}, errNeedsReconnect()
	}
	if err != nil {
		return Onboarding{}, err
	}
	return s.StartOnboarding(ctx, OnboardingInput{WABAID: acc.WabaID, PhoneNumberID: phone, Name: acc.Name,
		ReconnectAccountID: &account, PlatformManaged: true}, actor)
}

// recheckManaged follows a new system user token: every managed account is
// checked with it, so one that the old token had stopped goes on at once.
func (s *Service) recheckManaged(ctx context.Context) {
	ctx, cancel := context.WithTimeout(ctx, recheckTimeout)
	defer cancel()
	list, err := s.q.PlatformManagedAccounts(tenant.Platform(ctx))
	if err != nil {
		s.log.ErrorContext(ctx, "list the accounts of the system user token", "error", err)
		return
	}
	for _, a := range list {
		company := tenant.Enter(ctx, a.TenantID)
		// Sealed again, so what Meta is being asked about the old token is
		// not taken for an answer about the new one (TokenProbe.outdated).
		sealed, err := s.sealer.Seal([]byte(managedMarker), tokenAD(a.ID))
		if err == nil {
			_, err = s.q.UpdateWhatsAppAccount(company, db.UpdateWhatsAppAccountParams{ID: a.ID, AccessTokenEnc: sealed})
		}
		if err == nil {
			_, err = s.CheckToken(company, a.ID)
		}
		if err != nil {
			s.log.WarnContext(ctx, "check an account with the new system user token", "account_id", a.ID, "error", logger.SafeErr(err))
		}
	}
}
