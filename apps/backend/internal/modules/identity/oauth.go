package identity

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/google/uuid"
	goredis "github.com/redis/go-redis/v9"
	"golang.org/x/oauth2"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Sign-in with GitHub and Google ───────────────────────────────────────
//
// Groundwork, off by default: the platform admin turns each provider on in
// the admin panel (client ID and secret, sealed in platform_settings.oauth)
// and decides whether a person without an account may start sign-up with
// one. Google is OpenID Connect (ID token signature, audience, issuer and
// nonce checked); GitHub is OAuth 2.0 with the primary, verified address
// of /user/emails. Both use PKCE (S256) and a one-time state (Redis, 10
// minutes).
//
// The callback is always the shared app host (one redirect URI per
// provider). A sign-in started at a Kurumsal address returns there through
// the existing hand-over token (or its TOTP step continues there).
//
// Accounts are linked by the provider's stable subject. A first sign-in
// links an account only when the provider says the address is verified and
// the Messora account's address is verified too; an unverified side never
// links (it would let whoever registered the address first take over the
// other). Linking by hand (Account → Security) and unlinking need a recent
// re-authentication. A provider sign-in is one factor: TOTP is asked as
// after a password.

// SettingOAuth is the platform_settings key of the providers.
const SettingOAuth = "oauth"

// OAuth providers.
const (
	ProviderGitHub = "github"
	ProviderGoogle = "google"
)

// OAuthProviders lists the providers in display order.
var OAuthProviders = []string{ProviderGitHub, ProviderGoogle}

const (
	oauthStatePrefix  = "mso_"
	oauthTicketPrefix = "mst_"
	oauthStateTTL     = 10 * time.Minute
	oauthTicketTTL    = 30 * time.Minute
)

var (
	errOAuthDisabled   = &apperr.Error{Status: http.StatusNotFound, Code: "OAUTH_PROVIDER_DISABLED", Message: "This sign-in method is not available."}
	errOAuthState      = &apperr.Error{Status: http.StatusBadRequest, Code: "OAUTH_STATE_INVALID", Message: "This sign-in attempt expired or was already used. Start again."}
	errOAuthFailed     = &apperr.Error{Status: http.StatusBadGateway, Code: "OAUTH_FAILED", Message: "The provider did not confirm the sign-in. Try again."}
	errOAuthUnverified = apperr.Forbidden("OAUTH_EMAIL_UNVERIFIED", "The provider has no verified e-mail address for this account. Verify it there first.")
	errOAuthNoAccount  = apperr.Forbidden("OAUTH_NO_ACCOUNT", "There is no Messora account for this address. Sign in with your password, or ask for an invitation.")
	errOAuthAccountNew = apperr.Forbidden("OAUTH_ACCOUNT_UNVERIFIED", "Confirm your Messora e-mail address first (sign in with your password), then link this account.")
	errOAuthTaken      = apperr.Conflict("OAUTH_IDENTITY_TAKEN", "This account is already linked to another Messora account.")
	errOAuthLinked     = apperr.Conflict("OAUTH_ALREADY_LINKED", "An account of this provider is already linked. Unlink it first.")
)

// OAuthEndpoints are the providers' addresses; tests point them at fakes.
type OAuthEndpoints struct {
	GitHubAuthURL, GitHubTokenURL, GitHubAPIURL string
	GoogleIssuer                                string
}

// DefaultOAuthEndpoints are the real providers.
func DefaultOAuthEndpoints() OAuthEndpoints {
	return OAuthEndpoints{ //nolint:gosec // public provider addresses, no credentials
		GitHubAuthURL: "https://github.com/login/oauth/authorize", GitHubTokenURL: "https://github.com/login/oauth/access_token",
		GitHubAPIURL: "https://api.github.com", GoogleIssuer: "https://accounts.google.com",
	}
}

// oauthClient holds the provider endpoints, the HTTP client that reaches
// them and the discovered OpenID providers.
type oauthClient struct {
	mu   sync.Mutex
	ep   OAuthEndpoints
	http *http.Client
	oidc map[string]*oidc.Provider
}

// SetOAuthEndpoints replaces the provider endpoints and HTTP client.
func (s *Service) SetOAuthEndpoints(ep OAuthEndpoints, client *http.Client) {
	s.oauth.mu.Lock()
	defer s.oauth.mu.Unlock()
	s.oauth.ep, s.oauth.http, s.oauth.oidc = ep, client, nil
}

func (s *Service) oauthHTTP() (OAuthEndpoints, *http.Client) {
	s.oauth.mu.Lock()
	defer s.oauth.mu.Unlock()
	if s.oauth.ep == (OAuthEndpoints{}) {
		s.oauth.ep = DefaultOAuthEndpoints()
	}
	if s.oauth.http == nil {
		s.oauth.http = &http.Client{Timeout: 15 * time.Second}
	}
	return s.oauth.ep, s.oauth.http
}

// googleProvider discovers (once) the OpenID configuration of Google.
func (s *Service) googleProvider(ctx context.Context) (*oidc.Provider, error) {
	ep, client := s.oauthHTTP()
	s.oauth.mu.Lock()
	p := s.oauth.oidc[ep.GoogleIssuer]
	s.oauth.mu.Unlock()
	if p != nil {
		return p, nil
	}
	p, err := oidc.NewProvider(oidc.ClientContext(ctx, client), ep.GoogleIssuer)
	if err != nil {
		return nil, err
	}
	s.oauth.mu.Lock()
	if s.oauth.oidc == nil {
		s.oauth.oidc = map[string]*oidc.Provider{}
	}
	s.oauth.oidc[ep.GoogleIssuer] = p
	s.oauth.mu.Unlock()
	return p, nil
}

// ── Platform settings ──────────────────────────────────────────────────────

type oauthStored struct {
	AllowSignup bool                           `json:"allow_signup"`
	Providers   map[string]oauthProviderStored `json:"providers,omitempty"`
}

type oauthProviderStored struct {
	Enabled         bool       `json:"enabled"`
	ClientID        string     `json:"client_id,omitempty"`
	ClientSecretEnc []byte     `json:"client_secret_enc,omitempty"`
	UpdatedAt       *time.Time `json:"updated_at,omitempty"`
	// The mobile app's client IDs (Google: ID token audiences).
	AndroidClientIDs []string `json:"android_client_ids,omitempty"`
	IOSClientIDs     []string `json:"ios_client_ids,omitempty"`
}

func oauthSecretAD(provider string) string { return "platform.oauth." + provider + ".client_secret" }

// oauthProviderConfig is one provider with its secret opened.
type oauthProviderConfig struct {
	Enabled      bool
	ClientID     string
	ClientSecret string
	UpdatedAt    *time.Time
	// AndroidClientIDs and IOSClientIDs are the mobile app's (Google).
	AndroidClientIDs, IOSClientIDs []string
}

func (c oauthProviderConfig) ready() bool { return c.ClientID != "" && c.ClientSecret != "" }

type oauthSettings struct {
	AllowSignup bool
	Providers   map[string]oauthProviderConfig
}

// on returns the provider's configuration when it is on and complete.
func (o oauthSettings) on(provider string) (oauthProviderConfig, bool) {
	c, ok := o.Providers[provider]
	return c, ok && c.Enabled && c.ready()
}

func (s *Service) readOAuth(ctx context.Context, q *db.Queries) (oauthStored, error) {
	raw, err := q.GetPlatformSetting(ctx, SettingOAuth)
	if isNoRows(err) {
		return oauthStored{}, nil
	}
	if err != nil {
		return oauthStored{}, err
	}
	var st oauthStored
	if err := json.Unmarshal(raw, &st); err != nil {
		return oauthStored{}, fmt.Errorf("oauth settings: %w", err)
	}
	return st, nil
}

func (s *Service) openOAuth(st oauthStored) (oauthSettings, error) {
	out := oauthSettings{AllowSignup: st.AllowSignup, Providers: map[string]oauthProviderConfig{}}
	for _, p := range OAuthProviders {
		ps := st.Providers[p]
		c := oauthProviderConfig{Enabled: ps.Enabled, ClientID: ps.ClientID, UpdatedAt: ps.UpdatedAt,
			AndroidClientIDs: ps.AndroidClientIDs, IOSClientIDs: ps.IOSClientIDs}
		if len(ps.ClientSecretEnc) > 0 {
			b, err := s.sealer.Open(ps.ClientSecretEnc, oauthSecretAD(p))
			if err != nil {
				return oauthSettings{}, fmt.Errorf("decrypt %s client secret: %w", p, err)
			}
			c.ClientSecret = string(b)
		}
		out.Providers[p] = c
	}
	return out, nil
}

// oauthConfig reads the providers' settings (every call: switching one off
// takes effect at once). A broken configuration counts as all off.
func (s *Service) oauthConfig(ctx context.Context) oauthSettings {
	st, err := s.readOAuth(tenant.System(ctx), s.q)
	if err == nil {
		var o oauthSettings
		if o, err = s.openOAuth(st); err == nil {
			return o
		}
	}
	s.o.Logger.WarnContext(ctx, "read the sign-in provider settings", "err", err)
	return oauthSettings{}
}

// EnabledOAuthProviders lists the providers turned on, and whether sign-up
// may start with one (for the sign-in pages).
func (s *Service) EnabledOAuthProviders(ctx context.Context) ([]api.OAuthProviderName, bool) {
	o := s.oauthConfig(ctx)
	out := []api.OAuthProviderName{}
	for _, p := range OAuthProviders {
		if _, ok := o.on(p); ok {
			out = append(out, api.OAuthProviderName(p))
		}
	}
	return out, o.AllowSignup && len(out) > 0
}

// callbackOrigin is where providers send the browser back: the shared app
// host (PUBLIC_APP_URL without a base domain).
func (s *Service) callbackOrigin() string {
	if u := s.o.Hosts.SharedURL(); u != "" {
		return u
	}
	return strings.TrimRight(s.o.PublicAppURL, "/")
}

// OAuthCallbackURL is the redirect URI to register at provider.
func (s *Service) OAuthCallbackURL(provider string) string {
	return s.callbackOrigin() + "/auth/oauth/callback/" + provider
}

func (s *Service) signInSettingsView(o oauthSettings) api.PlatformSignInSettings {
	out := api.PlatformSignInSettings{AllowSignup: o.AllowSignup, Providers: []api.PlatformSignInProvider{}}
	for _, p := range OAuthProviders {
		c := o.Providers[p]
		v := api.PlatformSignInProvider{Provider: api.OAuthProviderName(p), Enabled: c.Enabled && c.ready(), ClientSecretSet: c.ClientSecret != "",
			CallbackUrl: s.OAuthCallbackURL(p), UpdatedAt: c.UpdatedAt}
		if c.ClientID != "" {
			id := c.ClientID
			v.ClientId = &id
		}
		if p == ProviderGoogle {
			android, ios := append([]string{}, c.AndroidClientIDs...), append([]string{}, c.IOSClientIDs...)
			v.AndroidClientIds, v.IosClientIds = &android, &ios
		}
		out.Providers = append(out.Providers, v)
	}
	return out
}

// SignInSettings returns the providers' settings (the admin panel).
func (s *Service) SignInSettings(ctx context.Context) (api.PlatformSignInSettings, error) {
	st, err := s.readOAuth(tenant.Platform(ctx), s.q)
	if err != nil {
		return api.PlatformSignInSettings{}, err
	}
	o, err := s.openOAuth(st)
	if err != nil {
		return api.PlatformSignInSettings{}, err
	}
	return s.signInSettingsView(o), nil
}

// UpdateSignInSettings changes the providers' settings (the admin panel).
// Secrets are write-only; turning a provider on needs its client ID and
// secret.
func (s *Service) UpdateSignInSettings(ctx context.Context, req api.UpdatePlatformSignInSettingsRequest) (api.PlatformSignInSettings, error) {
	var out api.PlatformSignInSettings
	err := s.platformTx(ctx, func(q *db.Queries) error {
		pctx := tenant.Platform(ctx)
		st, err := s.readOAuth(pctx, q)
		if err != nil {
			return err
		}
		if st.Providers == nil {
			st.Providers = map[string]oauthProviderStored{}
		}
		changed := []string{}
		if req.AllowSignup != nil {
			st.AllowSignup = *req.AllowSignup
			changed = append(changed, "allow_signup")
		}
		now := s.now().UTC()
		for p, patch := range map[string]*api.PlatformSignInProviderPatch{ProviderGitHub: req.Github, ProviderGoogle: req.Google} {
			if patch == nil {
				continue
			}
			ps := st.Providers[p]
			if patch.ClientId != nil {
				id := strings.TrimSpace(*patch.ClientId)
				if strings.ContainsAny(id, " \t\r\n") {
					return apperr.Validation(p+".client_id", "The client ID has no spaces.")
				}
				ps.ClientID = id
				changed = append(changed, p+".client_id")
			}
			if patch.ClearSecret != nil && *patch.ClearSecret {
				ps.ClientSecretEnc = nil
				changed = append(changed, p+".client_secret")
			} else if patch.ClientSecret != nil {
				v := strings.TrimSpace(*patch.ClientSecret)
				if len(v) < 8 || strings.ContainsAny(v, " \t\r\n") {
					return apperr.Validation(p+".client_secret", "This secret looks too short (at least 8 characters, no spaces).")
				}
				if ps.ClientSecretEnc, err = s.sealer.Seal([]byte(v), oauthSecretAD(p)); err != nil {
					return err
				}
				changed = append(changed, p+".client_secret")
			}
			if patch.Enabled != nil {
				ps.Enabled = *patch.Enabled
				changed = append(changed, p+".enabled")
			}
			for _, ids := range []struct {
				in    *[]string
				out   *[]string
				field string
			}{{patch.AndroidClientIds, &ps.AndroidClientIDs, "android_client_ids"}, {patch.IosClientIds, &ps.IOSClientIDs, "ios_client_ids"}} {
				if ids.in == nil {
					continue
				}
				if p != ProviderGoogle {
					return apperr.Validation(p+"."+ids.field, "Mobile client IDs are for Google only.")
				}
				clean := []string{}
				for _, id := range *ids.in {
					id = strings.TrimSpace(id)
					if id == "" || strings.ContainsAny(id, " \t\r\n") {
						return apperr.Validation(p+"."+ids.field, "A client ID has no spaces.")
					}
					if !slices.Contains(clean, id) {
						clean = append(clean, id)
					}
				}
				*ids.out = clean
				changed = append(changed, p+"."+ids.field)
			}
			ps.UpdatedAt = &now
			st.Providers[p] = ps
		}
		o, err := s.openOAuth(st)
		if err != nil {
			return err
		}
		for _, p := range OAuthProviders {
			if c := o.Providers[p]; c.Enabled && !c.ready() {
				return apperr.Validation(p+".enabled", "Turning a provider on needs its client ID and client secret.")
			}
		}
		raw, err := json.Marshal(st)
		if err != nil {
			return err
		}
		if err := q.UpsertPlatformSetting(pctx, db.UpsertPlatformSettingParams{Key: SettingOAuth, Value: raw}); err != nil {
			return err
		}
		slices.Sort(changed)
		enabled := []string{}
		for _, p := range OAuthProviders {
			if _, ok := o.on(p); ok {
				enabled = append(enabled, p)
			}
		}
		out = s.signInSettingsView(o)
		return audit.Record(pctx, q, audit.Entry{Action: "platform.sign_in_settings_update", EntityType: "platform_settings",
			Changes: map[string]any{"fields": changed, "enabled": enabled, "allow_signup": st.AllowSignup}})
	})
	return out, err
}

// ── Flows ──────────────────────────────────────────────────────────────────

// oauthState is a pending provider sign-in (Redis, single use).
type oauthState struct {
	Provider string `json:"provider"`
	Intent   string `json:"intent"` // login | signup | link
	Verifier string `json:"verifier"`
	Nonce    string `json:"nonce,omitempty"`
	Next     string `json:"next,omitempty"`
	// Workspace is the workspace a link into the shared host named.
	Workspace uuid.UUID `json:"workspace,omitzero"`
	// ReturnTenant is the Kurumsal workspace whose own address started
	// the sign-in; ReturnOrigin that address.
	ReturnTenant uuid.UUID `json:"return_tenant,omitzero"`
	ReturnOrigin string    `json:"return_origin,omitempty"`
	// UserID and LinkTenant: a link started from a session.
	UserID     uuid.UUID `json:"user_id,omitzero"`
	LinkTenant uuid.UUID `json:"link_tenant,omitzero"`
	// Attribution is how a person who signs up reached the sign-up page;
	// the provider's round trip drops its address.
	Attribution *api.SignupAttribution `json:"attribution,omitempty"`
}

func oauthStateKey(token string) string {
	return tenant.GlobalRedisKey(fmt.Sprintf("oauth:%x", crypto.HashToken(token)))
}

func oauthTicketKey(token string) string {
	return tenant.GlobalRedisKey(fmt.Sprintf("oauth-signup:%x", crypto.HashToken(token)))
}

func (s *Service) oauth2Config(ctx context.Context, provider string, c oauthProviderConfig) (*oauth2.Config, error) {
	ep, _ := s.oauthHTTP()
	oc := &oauth2.Config{ClientID: c.ClientID, ClientSecret: c.ClientSecret, RedirectURL: s.OAuthCallbackURL(provider)}
	switch provider {
	case ProviderGitHub:
		oc.Endpoint = oauth2.Endpoint{AuthURL: ep.GitHubAuthURL, TokenURL: ep.GitHubTokenURL, AuthStyle: oauth2.AuthStyleInParams}
		oc.Scopes = []string{"read:user", "user:email"}
	case ProviderGoogle:
		p, err := s.googleProvider(ctx)
		if err != nil {
			s.o.Logger.WarnContext(ctx, "discover the Google OpenID configuration", "err", err)
			return nil, errOAuthFailed
		}
		oc.Endpoint = p.Endpoint()
		oc.Scopes = []string{oidc.ScopeOpenID, "email", "profile"}
	default:
		return nil, errOAuthDisabled
	}
	return oc, nil
}

// safeNext keeps a panel path ("/…", not "//…"); anything else is "/".
func safeNext(next string) string {
	if strings.HasPrefix(next, "/") && !strings.HasPrefix(next, "//") && !strings.Contains(next, "\\") && len(next) <= 512 {
		return next
	}
	return "/"
}

func (s *Service) authorizeURL(ctx context.Context, provider string, c oauthProviderConfig, st oauthState) (api.OAuthStart, error) {
	oc, err := s.oauth2Config(ctx, provider, c)
	if err != nil {
		return api.OAuthStart{}, err
	}
	token, err := crypto.NewToken(oauthStatePrefix)
	if err != nil {
		return api.OAuthStart{}, err
	}
	st.Provider, st.Verifier = provider, oauth2.GenerateVerifier()
	opts := []oauth2.AuthCodeOption{oauth2.S256ChallengeOption(st.Verifier)}
	if provider == ProviderGoogle {
		if st.Nonce, err = crypto.NewToken(""); err != nil {
			return api.OAuthStart{}, err
		}
		opts = append(opts, oidc.Nonce(st.Nonce))
	}
	b, _ := json.Marshal(st)
	if err := s.rdb.Set(ctx, oauthStateKey(token), b, oauthStateTTL).Err(); err != nil {
		return api.OAuthStart{}, err
	}
	return api.OAuthStart{AuthorizeUrl: oc.AuthCodeURL(token, opts...)}, nil
}

// StartOAuth begins a provider sign-in (or sign-up) at the request's host.
func (s *Service) StartOAuth(ctx context.Context, provider string, req api.OAuthStartRequest) (api.OAuthStart, error) {
	o := s.oauthConfig(ctx)
	c, ok := o.on(provider)
	if !ok || tenant.HostKindOf(ctx) == tenant.HostAdmin {
		return api.OAuthStart{}, errOAuthDisabled
	}
	if ip := principal.Meta(ctx).IP; ip.IsValid() {
		if err := s.rateLimit(ctx, "oauth:ip:"+ip.String(), ratelimit.PerMinute(20)); err != nil {
			return api.OAuthStart{}, err
		}
	}
	st := oauthState{Intent: string(req.Intent), Attribution: req.Attribution}
	if req.Next != nil {
		st.Next = safeNext(*req.Next)
	}
	if st.Intent != "signup" {
		st.Intent = "login"
	}
	if id, ok := tenant.FromCtx(ctx); ok && tenant.HostKindOf(ctx) == tenant.HostTenant {
		// A Kurumsal address: the callback is the shared host, and the
		// sign-in comes back here afterwards. Sign-up lives on the
		// platform address.
		st.ReturnTenant, st.ReturnOrigin, st.Intent = id, s.o.Hosts.URL(tenant.RequestHostOf(ctx)), "login"
	} else if req.Workspace != nil {
		st.Workspace = *req.Workspace
	}
	return s.authorizeURL(ctx, provider, c, st)
}

// LinkIdentity begins linking a provider account to the signed-in person
// (recent re-authentication required).
func (s *Service) LinkIdentity(ctx context.Context, p *principal.Principal, provider string) (api.OAuthStart, error) {
	if p.Support != nil {
		return api.OAuthStart{}, errSupportForbidden
	}
	c, ok := s.oauthConfig(ctx).on(provider)
	if !ok {
		return api.OAuthStart{}, errOAuthDisabled
	}
	if err := s.requireReauth(p); err != nil {
		return api.OAuthStart{}, err
	}
	st := oauthState{Intent: "link", UserID: p.ID, LinkTenant: p.TenantID, ReturnOrigin: s.o.Hosts.URL(tenant.RequestHostOf(ctx))}
	if s.o.Hosts.Base == "" {
		st.ReturnOrigin = strings.TrimRight(s.o.PublicAppURL, "/")
	}
	return s.authorizeURL(ctx, provider, c, st)
}

// externalIdentity is what a provider confirmed about the person.
type externalIdentity struct {
	Provider, Subject, Email, Name string
}

// CompleteOAuth finishes a provider sign-in at the shared app host: the
// state is consumed first (single use), then the code is exchanged with
// the PKCE verifier and the person's verified address read.
func (s *Service) CompleteOAuth(ctx context.Context, provider string, req api.OAuthCallbackRequest) (api.OAuthResult, error) {
	if s.o.Hosts.Base != "" && !onSharedHost(ctx) {
		return api.OAuthResult{}, &apperr.Error{Status: http.StatusNotFound, Code: "NOT_FOUND", Message: "Not found"}
	}
	c, ok := s.oauthConfig(ctx).on(provider)
	if !ok {
		return api.OAuthResult{}, errOAuthDisabled
	}
	if !strings.HasPrefix(req.State, oauthStatePrefix) {
		return api.OAuthResult{}, errOAuthState
	}
	raw, err := s.rdb.GetDel(ctx, oauthStateKey(req.State)).Bytes()
	if errors.Is(err, goredis.Nil) {
		return api.OAuthResult{}, errOAuthState
	}
	if err != nil {
		return api.OAuthResult{}, err
	}
	var st oauthState
	if err := json.Unmarshal(raw, &st); err != nil || st.Provider != provider {
		return api.OAuthResult{}, errOAuthState
	}
	ident, err := s.fetchIdentity(ctx, provider, c, req.Code, st)
	if err != nil {
		return api.OAuthResult{}, err
	}
	if st.Intent == "link" {
		return s.finishLink(ctx, st, ident)
	}
	return s.finishOAuthLogin(ctx, st, ident)
}

func (s *Service) fetchIdentity(ctx context.Context, provider string, c oauthProviderConfig, code string, st oauthState) (externalIdentity, error) {
	_, client := s.oauthHTTP()
	hctx := context.WithValue(ctx, oauth2.HTTPClient, client)
	oc, err := s.oauth2Config(ctx, provider, c)
	if err != nil {
		return externalIdentity{}, err
	}
	tok, err := oc.Exchange(hctx, code, oauth2.VerifierOption(st.Verifier))
	if err != nil {
		s.o.Logger.InfoContext(ctx, "provider code exchange failed", "provider", provider, "err", err)
		return externalIdentity{}, errOAuthFailed
	}
	if provider == ProviderGoogle {
		return s.googleIdentity(ctx, c, tok, st.Nonce)
	}
	return s.githubIdentity(ctx, client, tok)
}

func (s *Service) googleIdentity(ctx context.Context, c oauthProviderConfig, tok *oauth2.Token, nonce string) (externalIdentity, error) {
	raw, _ := tok.Extra("id_token").(string)
	if raw == "" {
		return externalIdentity{}, errOAuthFailed
	}
	p, err := s.googleProvider(ctx)
	if err != nil {
		return externalIdentity{}, errOAuthFailed
	}
	_, client := s.oauthHTTP()
	idt, err := p.VerifierContext(oidc.ClientContext(context.WithoutCancel(ctx), client), &oidc.Config{ClientID: c.ClientID}).Verify(ctx, raw)
	if err != nil {
		s.o.Logger.InfoContext(ctx, "Google ID token rejected", "err", err)
		return externalIdentity{}, errOAuthFailed
	}
	if nonce == "" || idt.Nonce != nonce {
		return externalIdentity{}, errOAuthFailed
	}
	var claims struct {
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
		Name          string `json:"name"`
	}
	if err := idt.Claims(&claims); err != nil {
		return externalIdentity{}, errOAuthFailed
	}
	if !claims.EmailVerified || claims.Email == "" {
		return externalIdentity{}, errOAuthUnverified
	}
	email, err := normalizeEmail("email", claims.Email)
	if err != nil {
		return externalIdentity{}, errOAuthUnverified
	}
	return externalIdentity{Provider: ProviderGoogle, Subject: idt.Subject, Email: email, Name: claims.Name}, nil
}

func (s *Service) githubIdentity(ctx context.Context, client *http.Client, tok *oauth2.Token) (externalIdentity, error) {
	ep, _ := s.oauthHTTP()
	get := func(path string, v any) error {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(ep.GitHubAPIURL, "/")+path, nil)
		if err != nil {
			return err
		}
		req.Header.Set("Authorization", "Bearer "+tok.AccessToken)
		req.Header.Set("Accept", "application/vnd.github+json")
		req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
		res, err := client.Do(req)
		if err != nil {
			return err
		}
		defer func() { _ = res.Body.Close() }()
		if res.StatusCode != http.StatusOK {
			return fmt.Errorf("github %s: %s", path, res.Status)
		}
		return json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(v)
	}
	var user struct {
		ID    int64  `json:"id"`
		Login string `json:"login"`
		Name  string `json:"name"`
	}
	if err := get("/user", &user); err != nil || user.ID == 0 {
		s.o.Logger.InfoContext(ctx, "GitHub user", "err", err)
		return externalIdentity{}, errOAuthFailed
	}
	var emails []struct {
		Email    string `json:"email"`
		Primary  bool   `json:"primary"`
		Verified bool   `json:"verified"`
	}
	if err := get("/user/emails", &emails); err != nil {
		s.o.Logger.InfoContext(ctx, "GitHub e-mails", "err", err)
		return externalIdentity{}, errOAuthFailed
	}
	for _, e := range emails {
		if e.Primary && e.Verified {
			email, err := normalizeEmail("email", e.Email)
			if err != nil {
				break
			}
			name := user.Name
			if name == "" {
				name = user.Login
			}
			return externalIdentity{Provider: ProviderGitHub, Subject: strconv.FormatInt(user.ID, 10), Email: email, Name: name}, nil
		}
	}
	return externalIdentity{}, errOAuthUnverified
}

// oauthSignup is a pending sign-up with a provider's verified address.
type oauthSignup struct {
	Provider string `json:"provider"`
	Subject  string `json:"subject"`
	Email    string `json:"email"`
	Name     string `json:"name"`
	// Attribution comes from the sign-in's start (oauthState).
	Attribution *api.SignupAttribution `json:"attribution,omitempty"`
}

// finishOAuthLogin signs the person in (linking by verified address on the
// first use), or hands a sign-up ticket when there is no account and the
// platform allows sign-up with providers.
func (s *Service) finishOAuthLogin(ctx context.Context, st oauthState, ident externalIdentity) (api.OAuthResult, error) {
	var (
		u      db.User
		linked bool
	)
	row, err := s.q.GetIdentity(ctx, db.GetIdentityParams{Provider: ident.Provider, Subject: ident.Subject})
	switch {
	case err == nil:
		if u, err = s.q.GetUserByID(ctx, row.UserID); err != nil {
			return api.OAuthResult{}, err
		}
	case !isNoRows(err):
		return api.OAuthResult{}, err
	default:
		u, err = s.q.GetUserByEmail(ctx, ident.Email)
		if isNoRows(err) {
			if !s.oauthConfig(ctx).AllowSignup || st.ReturnTenant != uuid.Nil {
				return api.OAuthResult{}, errOAuthNoAccount
			}
			if on, err := s.SignupEnabled(ctx); err != nil || !on {
				return api.OAuthResult{}, errOAuthNoAccount
			}
			return s.signupTicket(ctx, ident, st.Attribution)
		}
		if err != nil {
			return api.OAuthResult{}, err
		}
		// Never link to an account whose own address is unconfirmed.
		if u.EmailVerifiedAt == nil {
			return api.OAuthResult{}, errOAuthAccountNew
		}
		if row, err = s.q.CreateIdentity(ctx, db.CreateIdentityParams{UserID: u.ID, Provider: ident.Provider, Subject: ident.Subject, Email: ident.Email}); err != nil {
			if strings.Contains(err.Error(), "user_identities_user_id_provider_key") {
				return api.OAuthResult{}, errOAuthLinked
			}
			return api.OAuthResult{}, err
		}
		linked = true
	}
	if u.Status != "active" {
		return api.OAuthResult{}, errInvalidCredentials
	}
	if u.PasswordResetRequired {
		return api.OAuthResult{}, errResetRequired
	}
	if u.EmailVerifiedAt == nil {
		return api.OAuthResult{}, errNotVerified
	}
	if err := s.q.TouchIdentity(ctx, db.TouchIdentityParams{ID: row.ID, Email: ident.Email}); err != nil {
		return api.OAuthResult{}, err
	}
	next := st.Next
	if next == "" {
		next = "/"
	}
	record := func(tctx context.Context) {
		if err := s.tx(tctx, func(q *db.Queries) error {
			actor := &principal.Principal{Kind: principal.KindUser, ID: u.ID, Name: u.Name, Email: u.Email}
			if linked {
				if err := audit.Record(tctx, q, audit.Entry{Action: "user.identity_link", EntityType: "user", EntityID: uuidPtr(u.ID), Actor: actor,
					Changes: map[string]any{"provider": ident.Provider, "email": ident.Email, "by": "verified_email"}}); err != nil {
					return err
				}
			}
			return audit.Record(tctx, q, audit.Entry{Action: "user.oauth_login", EntityType: "user", EntityID: uuidPtr(u.ID), Actor: actor,
				Changes: map[string]any{"provider": ident.Provider}})
		}); err != nil {
			s.o.Logger.WarnContext(ctx, "audit provider sign-in", "err", err)
		}
		if linked {
			s.notifySignInMethodAdded(tctx, nil, u, providerLabel(ident.Provider)+" · "+ident.Email)
		}
	}
	// Started at a Kurumsal address: the session opens there, through the
	// hand-over link (or its TOTP step continues there).
	if st.ReturnTenant != uuid.Nil {
		tctx := tenant.Enter(ctx, st.ReturnTenant)
		if role, err := s.q.GetUserRole(tctx, u.ID); err != nil || role.MembershipStatus != "active" {
			return api.OAuthResult{}, errInvalidCredentials
		}
		record(tctx)
		if u.TotpConfirmedAt != nil {
			token, err := s.newMFAChallenge(tctx, u.ID, "tenant:"+st.ReturnTenant.String())
			if err != nil {
				return api.OAuthResult{}, err
			}
			to := st.ReturnOrigin + "/auth/oauth/continue"
			return api.OAuthResult{Status: api.OAuthResultStatusMfaRequired, MfaToken: &token, RedirectUrl: &to, Next: &next}, nil
		}
		link, err := s.newHandoff(ctx, handoff{UserID: u.ID, TenantID: st.ReturnTenant})
		if err != nil {
			return api.OAuthResult{}, err
		}
		return api.OAuthResult{Status: api.OAuthResultStatusRedirect, RedirectUrl: &link, Next: &next}, nil
	}
	tctx := ctx
	if st.Workspace != uuid.Nil {
		tctx = tenant.Enter(ctx, st.Workspace)
	}
	if tctx, err = s.sharedLogin(tctx, u.ID); err != nil {
		return api.OAuthResult{}, err
	}
	record(tctx)
	if u.TotpConfirmedAt != nil {
		token, err := s.newMFAChallenge(tctx, u.ID, sharedMFAScope)
		if err != nil {
			return api.OAuthResult{}, err
		}
		return api.OAuthResult{Status: api.OAuthResultStatusMfaRequired, MfaToken: &token, Next: &next}, nil
	}
	sess, err := s.memberSession(tctx, u)
	if err != nil {
		return api.OAuthResult{}, err
	}
	return api.OAuthResult{Status: api.OAuthResultStatusAuthenticated, Session: &sess, Next: &next}, nil
}

func providerLabel(p string) string {
	if p == ProviderGoogle {
		return "Google"
	}
	return "GitHub"
}

func (s *Service) signupTicket(ctx context.Context, ident externalIdentity, from *api.SignupAttribution) (api.OAuthResult, error) {
	token, err := crypto.NewToken(oauthTicketPrefix)
	if err != nil {
		return api.OAuthResult{}, err
	}
	b, _ := json.Marshal(oauthSignup{Provider: ident.Provider, Subject: ident.Subject, Email: ident.Email, Name: ident.Name, Attribution: from})
	if err := s.rdb.Set(ctx, oauthTicketKey(token), b, oauthTicketTTL).Err(); err != nil {
		return api.OAuthResult{}, err
	}
	email, name := ident.Email, ident.Name
	return api.OAuthResult{Status: api.OAuthResultStatusSignupRequired, SignupTicket: &token, Email: &email, Name: &name}, nil
}

var errOAuthTicket = apperr.Validation("oauth_ticket", "This sign-up link expired. Start again with GitHub or Google.")

// signupTicketFor reads (without consuming) a sign-up ticket.
func (s *Service) signupTicketFor(ctx context.Context, token string) (oauthSignup, error) {
	if !strings.HasPrefix(token, oauthTicketPrefix) {
		return oauthSignup{}, errOAuthTicket
	}
	raw, err := s.rdb.Get(ctx, oauthTicketKey(token)).Bytes()
	if errors.Is(err, goredis.Nil) {
		return oauthSignup{}, errOAuthTicket
	}
	if err != nil {
		return oauthSignup{}, err
	}
	var t oauthSignup
	if err := json.Unmarshal(raw, &t); err != nil {
		return oauthSignup{}, errOAuthTicket
	}
	return t, nil
}

// finishLink links the provider account to the person who started it.
func (s *Service) finishLink(ctx context.Context, st oauthState, ident externalIdentity) (api.OAuthResult, error) {
	u, err := s.q.GetUserByID(ctx, st.UserID)
	if err != nil || u.Status != "active" {
		return api.OAuthResult{}, errOAuthState
	}
	row, err := s.q.GetIdentity(ctx, db.GetIdentityParams{Provider: ident.Provider, Subject: ident.Subject})
	switch {
	case err == nil && row.UserID != u.ID:
		return api.OAuthResult{}, errOAuthTaken
	case err == nil:
		// Already linked to this person: nothing changes.
	case !isNoRows(err):
		return api.OAuthResult{}, err
	default:
		if _, err := s.q.CreateIdentity(ctx, db.CreateIdentityParams{UserID: u.ID, Provider: ident.Provider, Subject: ident.Subject, Email: ident.Email}); err != nil {
			if strings.Contains(err.Error(), "user_identities_user_id_provider_key") {
				return api.OAuthResult{}, errOAuthLinked
			}
			return api.OAuthResult{}, err
		}
		tctx := tenant.Enter(ctx, st.LinkTenant)
		if err := s.tx(tctx, func(q *db.Queries) error {
			return audit.Record(tctx, q, audit.Entry{Action: "user.identity_link", EntityType: "user", EntityID: uuidPtr(u.ID),
				Actor:   &principal.Principal{Kind: principal.KindUser, ID: u.ID, Name: u.Name, Email: u.Email},
				Changes: map[string]any{"provider": ident.Provider, "email": ident.Email, "by": "account_security"}})
		}); err != nil {
			s.o.Logger.WarnContext(ctx, "audit identity link", "err", err)
		}
		s.notifySignInMethodAdded(tctx, nil, u, providerLabel(ident.Provider)+" · "+ident.Email)
	}
	to := st.ReturnOrigin + "/account/security?linked=" + ident.Provider
	return api.OAuthResult{Status: api.OAuthResultStatusLinked, RedirectUrl: &to}, nil
}

// ListIdentities returns the provider accounts linked to the person.
func (s *Service) ListIdentities(ctx context.Context, p *principal.Principal) ([]api.LinkedIdentity, error) {
	rows, err := s.q.ListIdentitiesOfUser(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	out := make([]api.LinkedIdentity, 0, len(rows))
	for _, r := range rows {
		out = append(out, api.LinkedIdentity{Provider: api.OAuthProviderName(r.Provider), Email: r.Email, CreatedAt: r.CreatedAt, LastUsedAt: r.LastUsedAt})
	}
	return out, nil
}

// UnlinkIdentity removes a linked provider account (recent
// re-authentication required). The password always remains, so no
// account is left without a way in.
func (s *Service) UnlinkIdentity(ctx context.Context, p *principal.Principal, provider string) error {
	if p.Support != nil {
		return errSupportForbidden
	}
	if err := s.requireReauth(p); err != nil {
		return err
	}
	return s.tx(ctx, func(q *db.Queries) error {
		n, err := q.DeleteIdentity(ctx, db.DeleteIdentityParams{UserID: p.ID, Provider: provider})
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.NotFound("No linked account of this provider")
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.identity_unlink", EntityType: "user", EntityID: uuidPtr(p.ID),
			Changes: map[string]any{"provider": provider}})
	})
}
