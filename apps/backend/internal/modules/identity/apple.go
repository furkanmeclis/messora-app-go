package identity

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	jose "github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
	"github.com/google/uuid"
	"golang.org/x/oauth2"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ── Sign in with Apple ─────────────────────────────────────────────────────
//
// Apple is OpenID Connect with differences (docs/MOBILE.md "Apple"):
//
//   - The client secret is a short JWT (ES256) signed with the team's private
//     key, made for every call. Its subject is the client: the Services ID on
//     the web, the app's bundle ID for native sign-in.
//   - Apple documents no PKCE. The nonce of the stored state ties the code to
//     the sign-in (a code from elsewhere yields an ID token with another
//     nonce).
//   - Asking for name and e-mail means response_mode=form_post: the callback
//     is a cross-site POST without SameSite=Lax cookies. The state is bound to
//     the browser with a value the panel keeps in a SameSite=None cookie.
//   - The name reaches the browser once, at the first consent, unsigned: it
//     only prefills the sign-up form.
//   - People may hide their address behind a relay address, which Apple
//     verifies like any other. It is matched exactly, never guessed at.

// AppleNotificationPath receives Apple's server-to-server notifications
// (hooks.<base>).
const AppleNotificationPath = "/webhooks/apple/sign-in"

const (
	appleAudience = "https://appleid.apple.com"
	// appleSecretTTL is the client secret's lifetime; Apple allows up to six
	// months, but each one is used at once.
	appleSecretTTL = 5 * time.Minute
	// appleSideCall bounds calls a person waits for that may also fail.
	appleSideCall = 8 * time.Second
)

// errOAuthRelay is errOAuthNoAccount for a hidden address: an invitation or
// account under the person's real address cannot be found from it.
var errOAuthRelay = apperr.Forbidden("OAUTH_RELAY_NO_ACCOUNT", "Apple hides your e-mail address, so Messora cannot find the account or invitation it belongs to. "+
	"Sign in with the address you were invited with, then link Apple under Account → Security.")

func noAccount(ident externalIdentity) error {
	if ident.PrivateEmail {
		return errOAuthRelay
	}
	return errOAuthNoAccount
}

// appleID is Apple's format of team and key IDs.
var appleID = regexp.MustCompile(`^[A-Z0-9]{10}$`)

// bundleID is a reverse-DNS app identifier.
var bundleID = regexp.MustCompile(`^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$`)

// parseAppleKey reads the .p8 file's content.
func parseAppleKey(p8 string) (*ecdsa.PrivateKey, error) {
	block, _ := pem.Decode([]byte(p8))
	if block == nil {
		return nil, errors.New("not a PEM file")
	}
	k, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		return nil, err
	}
	key, ok := k.(*ecdsa.PrivateKey)
	if !ok || key.Curve != elliptic.P256() {
		return nil, errors.New("not a P-256 key")
	}
	return key, nil
}

// appleClientSecret signs the client secret for clientID.
func (s *Service) appleClientSecret(c oauthProviderConfig, clientID string) (string, error) {
	key, err := parseAppleKey(c.ClientSecret)
	if err != nil {
		return "", err
	}
	signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.ES256, Key: jose.JSONWebKey{Key: key, KeyID: c.KeyID}}, nil)
	if err != nil {
		return "", err
	}
	now := s.now()
	return jwt.Signed(signer).Claims(map[string]any{"iss": c.TeamID, "sub": clientID, "aud": appleAudience,
		"iat": now.Unix(), "exp": now.Add(appleSecretTTL).Unix()}).Serialize()
}

// appleOAuth2 is the OAuth client clientID with a fresh secret.
func (s *Service) appleOAuth2(ctx context.Context, c oauthProviderConfig, clientID string) (*oauth2.Config, error) {
	ep, _ := s.oauthHTTP()
	p, err := s.oidcProvider(ctx, ep.AppleIssuer)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "discover the Apple OpenID configuration", "err", err)
		return nil, errOAuthFailed
	}
	secret, err := s.appleClientSecret(c, clientID)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "sign the Apple client secret", "err", err)
		return nil, errOAuthFailed
	}
	oc := &oauth2.Config{ClientID: clientID, ClientSecret: secret, Endpoint: p.Endpoint(), Scopes: []string{"name", "email"}}
	oc.Endpoint.AuthStyle = oauth2.AuthStyleInParams
	return oc, nil
}

// appleBool is a boolean claim, which Apple sends as true or "true".
type appleBool bool

// UnmarshalJSON implements json.Unmarshaler.
func (b *appleBool) UnmarshalJSON(raw []byte) error {
	*b = appleBool(strings.Trim(string(raw), `"`) == "true")
	return nil
}

// verifyApple checks an ID token: signature (Apple's keys), issuer, audience,
// expiry and nonce, then the verified address.
func (s *Service) verifyApple(ctx context.Context, raw, audience, nonce string) (externalIdentity, error) {
	ep, client := s.oauthHTTP()
	p, err := s.oidcProvider(ctx, ep.AppleIssuer)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "discover the Apple OpenID configuration", "err", err)
		return externalIdentity{}, errOAuthFailed
	}
	idt, err := p.VerifierContext(oidc.ClientContext(context.WithoutCancel(ctx), client), &oidc.Config{ClientID: audience}).Verify(ctx, raw)
	if err != nil {
		s.o.Logger.InfoContext(ctx, "Apple ID token rejected", "err", err)
		return externalIdentity{}, errOAuthFailed
	}
	if nonce == "" || idt.Nonce != nonce {
		s.o.Logger.InfoContext(ctx, "Apple ID token for another nonce")
		return externalIdentity{}, errOAuthFailed
	}
	var claims struct {
		Email         string    `json:"email"`
		EmailVerified appleBool `json:"email_verified"`
		Private       appleBool `json:"is_private_email"`
	}
	if err := idt.Claims(&claims); err != nil || idt.Subject == "" {
		return externalIdentity{}, errOAuthFailed
	}
	if !claims.EmailVerified || claims.Email == "" {
		return externalIdentity{}, errOAuthUnverified
	}
	email, err := normalizeEmail("email", claims.Email)
	if err != nil {
		return externalIdentity{}, errOAuthUnverified
	}
	return externalIdentity{Provider: ProviderApple, Subject: idt.Subject, Email: email, PrivateEmail: bool(claims.Private)}, nil
}

// cleanName makes a name from the browser safe to show in a form: no control
// characters, at most 100 characters.
func cleanName(v string) string {
	return clip(strings.Join(strings.FieldsFunc(v, func(r rune) bool { return r < ' ' || r == 0x7f || r == '<' || r == '>' }), " "), 100)
}

// ── Native (iOS) ───────────────────────────────────────────────────────────

// mobileApple returns the Apple provider when the app may use it: on, with
// the app's bundle ID.
func (s *Service) mobileApple(ctx context.Context) (oauthProviderConfig, bool) {
	c, ok := s.oauthConfig(ctx).on(ProviderApple)
	return c, ok && c.BundleID != ""
}

// NewMobileAppleNonce hands out a one-time nonce for iOS's Apple sign-in.
func (s *Service) NewMobileAppleNonce(ctx context.Context) (api.MobileAppleNonce, error) {
	if _, ok := s.mobileApple(ctx); !ok {
		return api.MobileAppleNonce{}, errOAuthDisabled
	}
	nonce, exp, err := s.newMobileNonce(ctx, ProviderApple)
	return api.MobileAppleNonce{Nonce: nonce, ExpiresAt: exp}, err
}

// MobileAppleLogin signs the app in with an Apple identity token.
func (s *Service) MobileAppleLogin(ctx context.Context, req api.MobileAppleLoginRequest) (api.MobileLoginResult, error) {
	c, ok := s.mobileApple(ctx)
	if !ok {
		return api.MobileLoginResult{}, errOAuthDisabled
	}
	if err := s.useMobileNonce(ctx, ProviderApple, req.Nonce); err != nil {
		return api.MobileLoginResult{}, err
	}
	ident, err := s.verifyApple(ctx, req.IdToken, c.BundleID, req.Nonce)
	if err != nil {
		return api.MobileLoginResult{}, err
	}
	if req.AuthorizationCode != nil && *req.AuthorizationCode != "" {
		s.appleNativeToken(ctx, c, *req.AuthorizationCode, &ident)
	}
	u, err := s.mobileOAuthAccount(ctx, ident, req.Workspace)
	if err != nil {
		return api.MobileLoginResult{}, err
	}
	return s.mobileSignIn(ctx, u, req.Workspace, deviceFrom(req.Device), mobileExternal)
}

// appleNativeToken exchanges the app's authorization code for the refresh
// token that revokes the authorization later. The identity token already
// proved who the person is, so a failure here does not stop the sign-in.
func (s *Service) appleNativeToken(ctx context.Context, c oauthProviderConfig, code string, ident *externalIdentity) {
	ctx, cancel := context.WithTimeout(ctx, appleSideCall)
	defer cancel()
	oc, err := s.appleOAuth2(ctx, c, c.BundleID)
	if err != nil {
		return
	}
	_, client := s.oauthHTTP()
	tok, err := oc.Exchange(context.WithValue(ctx, oauth2.HTTPClient, client), code)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "Apple authorization code exchange failed", "err", err)
		return
	}
	ident.RefreshToken, ident.TokenClient = tok.RefreshToken, c.BundleID
}

// ── Revoking ───────────────────────────────────────────────────────────────

func identityTokenAD(provider, subject string) string {
	return "identity.oauth_token." + provider + "." + subject
}

// keepIdentityToken stores the provider's refresh token, sealed.
func (s *Service) keepIdentityToken(ctx context.Context, q *db.Queries, id uuid.UUID, ident externalIdentity) error {
	if ident.RefreshToken == "" || s.sealer == nil {
		return nil
	}
	enc, err := s.sealer.Seal([]byte(ident.RefreshToken), identityTokenAD(ident.Provider, ident.Subject))
	if err != nil {
		return err
	}
	client := ident.TokenClient
	return q.SetIdentityToken(ctx, db.SetIdentityTokenParams{ID: id, RefreshTokenEnc: enc, TokenClientID: &client})
}

// revokeIdentity ends the authorization at Apple after the link is gone. Best
// effort: the person can also end it in their Apple Account settings.
func (s *Service) revokeIdentity(ctx context.Context, row db.UserIdentity) {
	if row.Provider != ProviderApple || len(row.RefreshTokenEnc) == 0 || row.TokenClientID == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), appleSideCall)
	defer cancel()
	if err := s.appleRevoke(ctx, row); err != nil {
		s.o.Logger.WarnContext(ctx, "revoke the Apple authorization", "user_id", row.UserID, "err", err)
	}
}

func (s *Service) appleRevoke(ctx context.Context, row db.UserIdentity) error {
	c := s.oauthConfig(ctx).Providers[ProviderApple]
	if !c.ready() {
		return errors.New("the Apple key is no longer stored")
	}
	token, err := s.sealer.Open(row.RefreshTokenEnc, identityTokenAD(row.Provider, row.Subject))
	if err != nil {
		return err
	}
	ep, _ := s.oauthHTTP()
	p, err := s.oidcProvider(ctx, ep.AppleIssuer)
	if err != nil {
		return err
	}
	var meta struct {
		Revocation string `json:"revocation_endpoint"`
	}
	if err := p.Claims(&meta); err != nil || meta.Revocation == "" {
		return errors.New("no revocation endpoint")
	}
	secret, err := s.appleClientSecret(c, *row.TokenClientID)
	if err != nil {
		return err
	}
	status, code, err := s.applePost(ctx, meta.Revocation, url.Values{"client_id": {*row.TokenClientID}, "client_secret": {secret},
		"token": {string(token)}, "token_type_hint": {"refresh_token"}})
	if err == nil && status != http.StatusOK {
		err = errors.New("apple answered " + http.StatusText(status) + " " + code)
	}
	return err
}

// applePost posts a form to Apple and returns the status and error code.
func (s *Service) applePost(ctx context.Context, to string, form url.Values) (int, string, error) {
	_, client := s.oauthHTTP()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, to, strings.NewReader(form.Encode()))
	if err != nil {
		return 0, "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := client.Do(req)
	if err != nil {
		return 0, "", err
	}
	defer func() { _ = res.Body.Close() }()
	var body struct {
		Error string `json:"error"`
	}
	_ = json.NewDecoder(io.LimitReader(res.Body, 1<<16)).Decode(&body)
	return res.StatusCode, body.Error, nil
}

// IdentityRevocations reads what is needed to end these people's
// authorizations at their providers; the returned function does it, after the
// accounts were erased.
func (s *Service) IdentityRevocations(ctx context.Context, userIDs []uuid.UUID) (func(ctx context.Context), error) {
	rows, err := s.q.ListIdentityTokens(tenant.System(ctx), userIDs)
	if err != nil {
		return nil, err
	}
	return func(ctx context.Context) {
		for _, r := range rows {
			s.revokeIdentity(ctx, r)
		}
	}, nil
}

// ── The admin's test ───────────────────────────────────────────────────────

// TestAppleSignIn signs a client secret with the stored key and asks Apple
// whether it accepts it for the Services ID and the bundle ID.
func (s *Service) TestAppleSignIn(ctx context.Context) (api.PlatformAppleSignInTest, error) {
	st, err := s.readOAuth(tenant.Platform(ctx), s.q)
	if err != nil {
		return api.PlatformAppleSignInTest{}, err
	}
	o, err := s.openOAuth(st)
	if err != nil {
		return api.PlatformAppleSignInTest{}, err
	}
	c := o.Providers[ProviderApple]
	if !c.ready() {
		return api.PlatformAppleSignInTest{}, apperr.Validation("apple", "Save the Services ID, team ID, key ID and private key first.")
	}
	out := api.PlatformAppleSignInTest{ServicesId: api.PlatformAppleSignInCheckUnknown}
	if _, err := s.appleClientSecret(c, c.ClientID); err != nil {
		return out, nil //nolint:nilerr // the answer says the key does not sign
	}
	out.Signed = true
	out.ServicesId = s.appleAccepts(ctx, c, c.ClientID)
	if c.BundleID != "" {
		b := s.appleAccepts(ctx, c, c.BundleID)
		out.BundleId = &b
	}
	return out, nil
}

// appleAccepts presents a made-up code: invalid_grant means Apple accepted
// the client and refused only the code, invalid_client that it refused the
// client.
func (s *Service) appleAccepts(ctx context.Context, c oauthProviderConfig, clientID string) api.PlatformAppleSignInCheck {
	ctx, cancel := context.WithTimeout(ctx, appleSideCall)
	defer cancel()
	oc, err := s.appleOAuth2(ctx, c, clientID)
	if err != nil {
		return api.PlatformAppleSignInCheckUnknown
	}
	_, code, err := s.applePost(ctx, oc.Endpoint.TokenURL, url.Values{"client_id": {clientID}, "client_secret": {oc.ClientSecret},
		"grant_type": {"authorization_code"}, "code": {"messora-settings-check"}})
	switch {
	case err != nil:
		return api.PlatformAppleSignInCheckUnknown
	case code == "invalid_grant":
		return api.PlatformAppleSignInCheckAccepted
	case code == "invalid_client":
		return api.PlatformAppleSignInCheckRefused
	}
	return api.PlatformAppleSignInCheckUnknown
}

// ── Server-to-server notifications ─────────────────────────────────────────

// appleEvent is the events claim, an object or the same as a JSON string.
type appleEvent struct {
	Type string `json:"type"`
	Sub  string `json:"sub"`
	Time int64  `json:"event_time"`
}

// at is the event's time, which Apple documents in seconds and also sends in
// milliseconds; seconds count to their end.
func (e appleEvent) at() time.Time {
	if e.Time > 1e11 {
		return time.UnixMilli(e.Time)
	}
	return time.Unix(e.Time+1, 0)
}

var errAppleNotification = apperr.Unauthorized("APPLE_NOTIFICATION_INVALID", "The notification is not signed by Apple for this app.")

// AppleNotification applies a change the person made at Apple: the end of the
// authorization or of the Apple Account removes the link (the password keeps
// working), and the relay address's forwarding is noted. Repeats and unknown
// people change nothing.
func (s *Service) AppleNotification(ctx context.Context, payload string) error {
	c := s.oauthConfig(ctx).Providers[ProviderApple]
	if c.ClientID == "" && c.BundleID == "" {
		return errOAuthDisabled
	}
	ep, client := s.oauthHTTP()
	p, err := s.oidcProvider(ctx, ep.AppleIssuer)
	if err != nil {
		return err
	}
	// Notifications carry no expiry; a late or repeated one is harmless.
	idt, err := p.VerifierContext(oidc.ClientContext(context.WithoutCancel(ctx), client),
		&oidc.Config{SkipClientIDCheck: true, SkipExpiryCheck: true}).Verify(ctx, payload)
	if err != nil {
		s.o.Logger.InfoContext(ctx, "Apple notification rejected", "err", err)
		return errAppleNotification
	}
	ours := false
	for _, a := range idt.Audience {
		ours = ours || a == c.ClientID || a == c.BundleID
	}
	var claims struct {
		Events json.RawMessage `json:"events"`
	}
	if err := idt.Claims(&claims); err != nil || !ours {
		return errAppleNotification
	}
	raw := []byte(claims.Events)
	var text string
	if json.Unmarshal(raw, &text) == nil {
		raw = []byte(text)
	}
	var ev appleEvent
	if err := json.Unmarshal(raw, &ev); err != nil || ev.Sub == "" {
		return errAppleNotification
	}
	pctx := tenant.Platform(ctx)
	switch ev.Type {
	case "consent-revoked", "account-delete", "account-deleted":
		return s.platformTx(ctx, func(q *db.Queries) error {
			uid, err := q.DeleteRevokedIdentity(pctx, db.DeleteRevokedIdentityParams{Provider: ProviderApple, Subject: ev.Sub, EndedAt: ev.at()})
			if isNoRows(err) {
				return nil
			}
			if err != nil {
				return err
			}
			return audit.Record(pctx, q, audit.Entry{Action: "user.identity_revoked", EntityType: "user", EntityID: &uid,
				Changes: map[string]any{"provider": ProviderApple, "reason": ev.Type}})
		})
	case "email-disabled", "email-enabled":
		var at *time.Time
		if ev.Type == "email-disabled" {
			t := ev.at()
			at = &t
		}
		return s.platformTx(ctx, func(q *db.Queries) error {
			_, err := q.SetIdentityEmailDisabled(pctx, db.SetIdentityEmailDisabledParams{Provider: ProviderApple, Subject: ev.Sub, EmailDisabledAt: at})
			return err
		})
	}
	s.o.Logger.InfoContext(ctx, "Apple notification ignored", "type", ev.Type)
	return nil
}
