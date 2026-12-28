package identity

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/region"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/conversionswitch"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Platform setting keys (platform_settings).
const (
	// SettingSignupEnabled holds a JSON boolean; missing means enabled.
	SettingSignupEnabled = "signup_enabled"
	// SettingReplyTo holds the Reply-To address of the platform's e-mail
	// (a JSON string; missing means none).
	SettingReplyTo = "email.reply_to"
)

var (
	errSignupDisabled = apperr.Forbidden("SIGNUP_DISABLED", "Sign-up is closed at the moment.")
	errSlugTaken      = &apperr.Error{Status: http.StatusConflict, Code: "SLUG_TAKEN", Message: "This address is already taken", Field: "workspace_slug"}
	errSlugReserved   = &apperr.Error{Status: http.StatusUnprocessableEntity, Code: "SLUG_RESERVED", Message: "This address is reserved", Field: "workspace_slug"}
	errCountry        = apperr.Validation("country", "Choose a country.")
	errEmailTaken     = &apperr.Error{Status: http.StatusConflict, Code: "EMAIL_TAKEN", Message: "An account with this e-mail address already exists. Sign in, or reset your password.", Field: "email"}

	errVerifyInvalid = &apperr.Error{Status: http.StatusBadRequest, Code: "VERIFICATION_TOKEN_INVALID", Message: "This verification link is invalid or was already used."}
	errVerifyExpired = &apperr.Error{Status: http.StatusGone, Code: "VERIFICATION_TOKEN_EXPIRED", Message: "This verification link has expired. Request a new one."}
	errVerified      = apperr.Conflict("EMAIL_ALREADY_VERIFIED", "This e-mail address is already confirmed. Sign in.")
)

// Sign-up budgets per client address.
var (
	signupPerIP = ratelimit.Limit{Rate: 5, Period: 10 * time.Minute, Burst: 5}
	resendPerIP = ratelimit.PerMinute(10)
	// One verification e-mail per address and minute (burst 1).
	resendPerEmail = ratelimit.Limit{Rate: 1, Period: resendVerifyInterval, Burst: 1}
)

// SignupEnabled reports the platform setting signup_enabled (default on).
func (s *Service) SignupEnabled(ctx context.Context) (bool, error) {
	raw, err := s.q.GetPlatformSetting(tenant.System(ctx), SettingSignupEnabled)
	if isNoRows(err) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	var on bool
	if err := json.Unmarshal(raw, &on); err != nil {
		return false, nil
	}
	return on, nil
}

// validateNewSlug applies the slug rules to a new workspace address.
func validateNewSlug(slug string) error {
	switch err := tenant.ValidateSlug(slug); {
	case errors.Is(err, tenant.ErrSlugReserved):
		return errSlugReserved
	case err != nil:
		return apperr.Validation("workspace_slug", "Use 3–30 lowercase letters, digits or single hyphens inside")
	}
	return nil
}

// SlugAvailability says whether slug can be a new workspace's address.
func (s *Service) SlugAvailability(ctx context.Context, raw string) (api.SlugAvailability, error) {
	slug := strings.ToLower(strings.TrimSpace(raw))
	out := api.SlugAvailability{Slug: slug}
	if err := validateNewSlug(slug); err != nil {
		if errors.Is(err, errSlugReserved) {
			r := api.SlugAvailabilityReasonReserved
			out.Reason = &r
			return out, nil
		}
		return out, err
	}
	if ip := principal.Meta(ctx).IP; ip.IsValid() {
		if err := s.rateLimit(ctx, "slug:ip:"+ip.String(), ratelimit.PerMinute(60)); err != nil {
			return out, err
		}
	}
	taken, err := s.q.SlugInUse(tenant.System(ctx), db.SlugInUseParams{Slug: slug, Hostname: s.o.Hosts.TenantHost(slug)})
	if err != nil {
		return out, err
	}
	out.Available = !taken
	if taken {
		r := api.SlugAvailabilityReasonTaken
		out.Reason = &r
	}
	return out, nil
}

// NewTenant describes a workspace to open (sign-up or the admin panel).
type NewTenant struct {
	// Locale "" takes the region's default language.
	Name, Slug, Locale string
	// Country is the company's region (it decides how the company is
	// billed); CountrySource who chose it (signup, derived, admin).
	Country, CountrySource string
	// Timezone is where the person signs up from; it counts when it lies in
	// Country.
	Timezone string
	// Trial is the trial length; 0 opens the workspace with an active
	// subscription.
	Trial time.Duration
	// TrialPlan is the plan the person chose on the website ("" or one that
	// is not offered: entitlements.TrialPlan). Only for a trial.
	TrialPlan string
}

// trialPlan is the plan a trial starts with: key when the public can
// choose it (active, public and with a price of its own; the website's
// plan cards), else the default. A sign-up never fails over it.
func trialPlan(ctx context.Context, q *db.Queries, key string) (string, error) {
	if key == "" {
		return entitlements.TrialPlan, nil
	}
	p, err := q.GetPlan(ctx, key)
	if isNoRows(err) || (err == nil && (!p.Active || !p.Public || p.CustomPricing)) {
		return entitlements.TrialPlan, nil
	}
	return p.Key, err
}

// createTenant opens a workspace in a platform transaction: the tenant and
// its first settings. It gets no sub-domain: workspaces are used at the
// shared app host, and only a Kurumsal workspace's sub-domain is turned on
// by the platform admin. The transaction is left
// scoped to the new tenant (app.tenant_id), so the caller can write its
// rows.
func (s *Service) createTenant(ctx context.Context, q *db.Queries, nt NewTenant, by *uuid.UUID) (db.Tenant, error) {
	if s.o.Hosts.Base == "" {
		return db.Tenant{}, apperr.Unavailable("NO_BASE_DOMAIN", "Workspaces need TENANT_BASE_DOMAIN to be set")
	}
	if err := validateNewSlug(nt.Slug); err != nil {
		return db.Tenant{}, err
	}
	if !region.Valid(nt.Country) {
		return db.Tenant{}, errCountry
	}
	host := s.o.Hosts.TenantHost(nt.Slug)
	taken, err := q.SlugInUse(ctx, db.SlugInUseParams{Slug: nt.Slug, Hostname: host})
	if err != nil {
		return db.Tenant{}, err
	}
	if taken {
		return db.Tenant{}, errSlugTaken
	}
	// A new company's plan: during its trial the trial plan
	// (the one chosen on the website, growth otherwise); without a trial the starter plan until the platform admin
	// assigns another. What happens when the trial ends is billing's.
	plan := entitlements.PlanStarter
	params := db.CreateTenantParams{Slug: nt.Slug, Name: nt.Name, SubscriptionStatus: "active", PlanKey: &plan, Country: nt.Country, CountrySource: nt.CountrySource}
	if nt.Trial > 0 {
		end := s.now().Add(nt.Trial)
		trial, err := trialPlan(ctx, q, nt.TrialPlan)
		if err != nil {
			return db.Tenant{}, err
		}
		params.SubscriptionStatus, params.TrialEndsAt, params.PlanKey = "trial", &end, &trial
	}
	t, err := q.CreateTenant(ctx, params)
	if err != nil {
		if strings.Contains(err.Error(), "tenants_slug_key") {
			return db.Tenant{}, errSlugTaken
		}
		return db.Tenant{}, err
	}
	// From here on the transaction writes the new tenant's own rows.
	if err := q.SetTenantLocal(ctx, t.ID.String()); err != nil {
		return db.Tenant{}, err
	}
	// The workspace's language, time zone and formats follow the region unless a
	// language was chosen.
	d := region.DefaultsFor(nt.Country)
	locale := d.Locale
	if nt.Locale != "" {
		locale = settings.Locale(nt.Locale)
	}
	tz := region.TimezoneIn(nt.Country, nt.Timezone)
	dateFormat, timeFormat := region.Formats(nt.Country)
	if _, _, err := s.settings.Update(ctx, q, settings.Patch{OrganizationName: &nt.Name, DefaultLocale: &locale, DefaultTimezone: &tz,
		DateFormat: &dateFormat, TimeFormat: &timeFormat}, by); err != nil {
		return db.Tenant{}, err
	}
	return t, nil
}

// opened finishes a new workspace after its transaction committed.
func (s *Service) opened(ctx context.Context, t db.Tenant) {
	if s.o.InvalidateHosts != nil {
		s.o.InvalidateHosts(s.o.Hosts.TenantHost(t.Slug))
	}
	if s.o.TenantOpened != nil {
		if err := s.o.TenantOpened(tenant.WithID(ctx, t.ID)); err != nil {
			s.o.Logger.ErrorContext(ctx, "prepare new workspace", "tenant_id", t.ID, "err", err)
		}
	}
}

// CreateTenant opens a workspace from the platform admin panel.
func (s *Service) CreateTenant(ctx context.Context, nt NewTenant, admin *principal.Principal) (db.Tenant, error) {
	nt.Slug = strings.ToLower(strings.TrimSpace(nt.Slug))
	nt.Name = strings.TrimSpace(nt.Name)
	var t db.Tenant
	err := s.platformTx(ctx, func(q *db.Queries) error {
		var err error
		if t, err = s.createTenant(tenant.Platform(ctx), q, nt, nil); err != nil {
			return err
		}
		pctx := tenant.Platform(ctx)
		if err := audit.RecordInTenant(pctx, q, audit.Entry{Action: "tenant.create", EntityType: "tenant", EntityID: &t.ID, Actor: admin,
			Changes: map[string]any{"slug": t.Slug, "name": t.Name, "by": "platform"}}); err != nil {
			return err
		}
		return audit.Record(pctx, q, audit.Entry{Action: "tenant.create", EntityType: "tenant", EntityID: &t.ID, Tenant: &t.ID,
			Changes: map[string]any{"slug": t.Slug, "name": t.Name, "subscription_status": t.SubscriptionStatus}})
	})
	if err == nil {
		s.opened(ctx, t)
	}
	return t, err
}

// Signup opens a workspace and its owner's account (unverified) and
// e-mails the verification link. The cross-tenant steps (the registry,
// the global account, the membership) run as the platform role, in one
// transaction with the new tenant's first rows.
func (s *Service) Signup(ctx context.Context, req api.SignupRequest) (api.Signup, error) {
	on, err := s.SignupEnabled(ctx)
	if err != nil {
		return api.Signup{}, err
	}
	if !on || s.o.Hosts.Base == "" {
		return api.Signup{}, errSignupDisabled
	}
	if ip := principal.Meta(ctx).IP; ip.IsValid() {
		if err := s.rateLimit(ctx, "signup:ip:"+ip.String(), signupPerIP); err != nil {
			return api.Signup{}, err
		}
	}
	verr := &validationErrors{}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		verr.add("name", "Enter your name")
	}
	company := strings.TrimSpace(req.CompanyName)
	if company == "" {
		verr.add("company_name", "Enter your company's name")
	}
	email, err := normalizeEmail("email", string(req.Email))
	if err != nil {
		verr.add("email", "Enter a valid e-mail address")
	} else if err := validatePassword("password", req.Password, email); err != nil {
		if e, ok := apperr.As(err); ok {
			verr.add("password", e.Message)
		}
	}
	country, countrySource := region.Turkey, "derived"
	if req.Country != nil {
		if country, countrySource = *req.Country, "signup"; !region.Valid(country) {
			verr.add("country", errCountry.Message)
		}
	} else if c := region.FromLocale(string(req.Locale)); c != "" {
		country = c
	}
	// workspace_slug is ignored (deprecated): the workspace is used at the
	// shared app host and its slug is an internal handle, generated from
	// the company name (generateSlug).
	if !verr.empty() {
		return api.Signup{}, verr.err()
	}
	// A sign-up that started with GitHub, Google or Apple: the
	// provider verified the address, which is linked and needs no e-mail.
	var ticket *oauthSignup
	if req.OauthTicket != nil {
		t, err := s.signupTicketFor(ctx, *req.OauthTicket)
		if err != nil {
			return api.Signup{}, err
		}
		if !s.oauthConfig(ctx).AllowSignup {
			return api.Signup{}, errOAuthTicket
		}
		if t.Email != email {
			return api.Signup{}, apperr.Validation("email", "Use the address your "+providerLabel(t.Provider)+" account confirmed")
		}
		ticket = &t
	}
	// The provider's round trip comes back without the sign-up page's
	// address: what the start of it knew counts.
	if ticket != nil && ticket.Attribution != nil {
		req.Attribution = ticket.Attribution
	}
	// The platform admin's switches of the conversion measurement. When they
	// cannot be read, nothing they guard is kept: the sign-up goes on.
	switches, err := conversionswitch.Load(tenant.System(ctx), s.q)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "conversion switches unreadable, no click or analytics ids kept", "err", err)
		switches = conversionswitch.Switches{}
	}
	hash, err := crypto.HashPassword(req.Password, s.o.Argon2)
	if err != nil {
		return api.Signup{}, err
	}
	token, err := crypto.NewToken(verifyTokenPrefix)
	if err != nil {
		return api.Signup{}, err
	}
	locale := settings.Locale(string(req.Locale))
	timezone := ""
	if req.Timezone != nil {
		timezone = *req.Timezone
	}
	var (
		t db.Tenant
		u db.User
		// referralDone runs after the commit (the referral programme's
		// e-mail).
		referralDone func(ctx context.Context)
	)
	chosen := ""
	if req.Plan != nil {
		chosen = *req.Plan
	}
	pctx := tenant.Platform(ctx)
	signup := func(q *db.Queries) error {
		if _, err := q.GetUserByEmail(pctx, email); err == nil {
			return errEmailTaken
		} else if !isNoRows(err) {
			return err
		}
		params := db.CreateUserParams{Email: email, Name: name, PasswordHash: hash, Locale: locale,
			Timezone: region.TimezoneIn(country, timezone), Country: country}
		if ticket != nil {
			now := s.now()
			params.EmailVerifiedAt = &now
		}
		u, err = q.CreateUser(pctx, params)
		if err != nil {
			if strings.Contains(err.Error(), "users_email_key") {
				return errEmailTaken
			}
			return err
		}
		if ticket != nil {
			id, err := q.CreateIdentity(pctx, db.CreateIdentityParams{UserID: u.ID, Provider: ticket.Provider, Subject: ticket.Subject, Email: ticket.Email, PrivateEmail: ticket.Private})
			if err != nil {
				if strings.Contains(err.Error(), "user_identities_provider_subject_key") {
					return errOAuthTaken
				}
				return err
			}
			if len(ticket.TokenEnc) > 0 {
				if err := q.SetIdentityToken(pctx, db.SetIdentityTokenParams{ID: id.ID, RefreshTokenEnc: ticket.TokenEnc, TokenClientID: &ticket.TokenClient}); err != nil {
					return err
				}
			}
		}
		slug, err := s.generateSlug(pctx, q, company)
		if err != nil {
			return err
		}
		if t, err = s.createTenant(pctx, q, NewTenant{Name: company, Slug: slug, Locale: locale, Trial: s.trial(ctx), TrialPlan: chosen,
			Country: country, CountrySource: countrySource, Timezone: timezone}, &u.ID); err != nil {
			return err
		}
		if err := q.CreateMembershipIn(pctx, db.CreateMembershipInParams{TenantID: t.ID, UserID: u.ID, RoleKey: "owner"}); err != nil {
			return err
		}
		if err := q.CreateEmailVerification(pctx, db.CreateEmailVerificationParams{UserID: u.ID, TenantID: t.ID,
			TokenHash: crypto.HashToken(token), ExpiresAt: s.now().Add(verificationTTL)}); err != nil {
			return err
		}
		// How the sign-up reached us (first and last marketing touch).
		if err := q.InsertTenantAttribution(pctx, attributionParams(t.ID, req.Attribution, s.now(), switches)); err != nil {
			return err
		}
		// The provider verified the address: the sign-up counts as
		// verified at once.
		if ticket != nil {
			if err := q.MarkTenantAttributionVerified(pctx, t.ID); err != nil {
				return err
			}
		}
		// An invitation code: the referral programme records it.
		referralDone = nil
		if req.ReferralCode != nil && strings.TrimSpace(*req.ReferralCode) != "" && s.o.Referral != nil {
			code := strings.TrimSpace(*req.ReferralCode)
			after, err := s.o.Referral(pctx, q, ReferralSignup{Code: code, TenantID: t.ID, UserID: u.ID, Email: email, IP: principal.Meta(ctx).IP})
			if err != nil {
				return err
			}
			referralDone = after
		}
		actor := &principal.Principal{Kind: principal.KindUser, ID: u.ID, Name: u.Name, Email: u.Email}
		if err := audit.RecordInTenant(pctx, q, audit.Entry{Action: "tenant.signup", EntityType: "tenant", EntityID: &t.ID, Actor: actor,
			Changes: map[string]any{"slug": t.Slug, "name": t.Name, "email": email}}); err != nil {
			return err
		}
		return audit.Record(pctx, q, audit.Entry{Action: "tenant.signup", EntityType: "tenant", EntityID: &t.ID, Tenant: &t.ID, Actor: actor,
			Changes: map[string]any{"slug": t.Slug, "trial_ends_at": t.TrialEndsAt, "plan_key": t.PlanKey}})
	}
	// Two sign-ups racing for the same generated slug: the loser tries
	// again with another one.
	for range 3 {
		if err = s.platformTx(ctx, signup); !errors.Is(err, errSlugTaken) {
			break
		}
	}
	if err != nil {
		return api.Signup{}, err
	}
	s.opened(ctx, t)
	if referralDone != nil {
		referralDone(context.WithoutCancel(ctx))
	}
	if ticket != nil {
		_ = s.rdb.Del(ctx, oauthTicketKey(*req.OauthTicket)).Err()
		return api.Signup{Email: email, Tenant: api.TenantRef{Id: t.ID, Slug: t.Slug, Name: t.Name}}, nil
	}
	s.sendVerification(ctx, t.ID, u, token)
	return api.Signup{Email: email, Tenant: api.TenantRef{Id: t.ID, Slug: t.Slug, Name: t.Name}, VerificationRequired: true}, nil
}

func (s *Service) sendVerification(ctx context.Context, tenantID uuid.UUID, u db.User, token string) {
	s.sendToUser(ctx, tenantID, u, templates.VerifyEmail, func(w workspace) templates.Data {
		return templates.VerifyEmailData{Common: w.common(u.Name), VerifyURL: w.accountLink("/verify-email", "token", token), ExpiresIn: verificationTTL}
	})
}

// newVerification makes a verification token for u; older ones stop working.
// The workspace is the one of an earlier token (their own sign-up's), else
// tenantID; without both (uuid.Nil) there is nothing to verify (no rows).
func (s *Service) newVerification(ctx context.Context, u db.User, tenantID uuid.UUID) (uuid.UUID, string, error) {
	pctx := tenant.Platform(ctx)
	token, err := crypto.NewToken(verifyTokenPrefix)
	if err != nil {
		return uuid.Nil, "", err
	}
	err = s.platformTx(ctx, func(q *db.Queries) error {
		latest, err := q.LatestVerificationTenant(pctx, u.ID)
		switch {
		case err == nil:
			tenantID = latest
		case !isNoRows(err) || tenantID == uuid.Nil:
			return err
		}
		if err := q.UseEmailVerification(pctx, u.ID); err != nil {
			return err
		}
		return q.CreateEmailVerification(pctx, db.CreateEmailVerificationParams{UserID: u.ID, TenantID: tenantID,
			TokenHash: crypto.HashToken(token), ExpiresAt: s.now().Add(verificationTTL)})
	})
	return tenantID, token, err
}

// VerifyEmail confirms the address of a sign-up and welcomes the owner.
func (s *Service) VerifyEmail(ctx context.Context, token string) (api.VerifyEmailResult, error) {
	if !strings.HasPrefix(token, verifyTokenPrefix) {
		return api.VerifyEmailResult{}, errVerifyInvalid
	}
	var row db.GetEmailVerificationRow
	pctx := tenant.Platform(ctx)
	err := s.platformTx(ctx, func(q *db.Queries) error {
		var err error
		row, err = q.GetEmailVerification(pctx, crypto.HashToken(token))
		switch {
		case isNoRows(err):
			return errVerifyInvalid
		case err != nil:
			return err
		case row.EmailVerifiedAt != nil:
			return errVerified
		case row.UsedAt != nil:
			return errVerifyInvalid
		case !s.now().Before(row.ExpiresAt):
			return errVerifyExpired
		}
		if _, err := q.MarkEmailVerified(pctx, row.UserID); err != nil {
			return err
		}
		if err := q.UseEmailVerification(pctx, row.UserID); err != nil {
			return err
		}
		// The sign-up funnel: the workspace's owner confirmed the address.
		if err := q.MarkTenantAttributionVerified(pctx, row.TenantID); err != nil {
			return err
		}
		return audit.Record(pctx, q, audit.Entry{Action: "user.email_verify", EntityType: "user", EntityID: &row.UserID, Tenant: &row.TenantID,
			Actor: &principal.Principal{Kind: principal.KindUser, ID: row.UserID, Email: row.Email}})
	})
	if err != nil {
		return api.VerifyEmailResult{}, err
	}
	// The link proves the mailbox: the first sign-in here asks no code.
	s.recognizeBrowser(ctx, row.UserID)
	w, err := s.workspaceOf(ctx, row.TenantID)
	if err != nil {
		return api.VerifyEmailResult{}, err
	}
	// A member who joined with an invitation's link has nothing to set up.
	role, err := s.q.GetUserRole(tenant.WithID(ctx, row.TenantID), row.UserID)
	owner := err == nil && role.RoleKey == "owner"
	if u, err := s.q.GetUserByID(pctx, row.UserID); err == nil && owner {
		s.sendTo(ctx, w, u.Email, u.Locale, templates.Welcome, templates.WelcomeData{Common: w.common(u.Name),
			DashboardURL: w.link("/"), ConnectWhatsAppURL: w.link("/settings/phone-numbers"), ImportContactsURL: w.link("/contacts"),
			NewCampaignURL: w.link("/campaigns/new")})
	}
	out := api.VerifyEmailResult{Email: row.Email, LoginUrl: w.accountLink("/login", "verified", "1")}
	out.Tenant.Slug, out.Tenant.Name = row.Slug, w.Name
	return out, nil
}

// ResendVerification sends a new verification link to an account that
// still waits for one. It answers the same whether or not the address is
// known; the per-address limit (one a minute) applies either way.
func (s *Service) ResendVerification(ctx context.Context, raw string) error {
	email, err := normalizeEmail("email", raw)
	if err != nil {
		return err
	}
	if ip := principal.Meta(ctx).IP; ip.IsValid() {
		if err := s.rateLimit(ctx, "resend:ip:"+ip.String(), resendPerIP); err != nil {
			return err
		}
	}
	if err := s.rateLimit(ctx, "resend:email:"+email, resendPerEmail); err != nil {
		return err
	}
	pctx := tenant.Platform(ctx)
	u, err := s.q.GetUserByEmail(pctx, email)
	if isNoRows(err) || (err == nil && (u.EmailVerifiedAt != nil || u.Status != "active")) {
		return nil
	}
	if err != nil {
		return err
	}
	tenantID, token, err := s.newVerification(ctx, u, uuid.Nil)
	if isNoRows(err) {
		return nil // never asked to confirm the address
	}
	if err != nil {
		return err
	}
	s.sendVerification(ctx, tenantID, u, token)
	return nil
}

// validationErrors collects field problems into one 422.
type validationErrors struct{ httpx.ValidationErrors }

func (v *validationErrors) add(field, msg string) { v.Add(field, msg) }
func (v *validationErrors) empty() bool           { return len(v.Details) == 0 }

func (v *validationErrors) err() error {
	if len(v.Details) == 1 {
		return apperr.Validation(v.Details[0].Field, v.Details[0].Msg)
	}
	return &v.ValidationErrors
}
