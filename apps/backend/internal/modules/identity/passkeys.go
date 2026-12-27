package identity

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"
	"github.com/google/uuid"
	goredis "github.com/redis/go-redis/v9"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Passkeys (WebAuthn) ──────────────────────────────────────────────────
//
// Relying party: the RP ID is the base domain (TENANT_BASE_DOMAIN), so one
// passkey works at app.<base>, admin.<base> and every Kurumsal
// <slug>.<base>. Each ceremony is bound to the single origin it began at
// (scheme, host and port of the request). Custom domains are not under the
// base domain and cannot use its RP ID; they keep password + TOTP (and the
// external providers through the shared host). WebAuthn Related Origin
// Requests (/.well-known/webauthn) would allow them, but browsers cap the
// list at five registrable domains and Firefox does not support it, so it
// is not used.
//
// Passkeys belong to the global account. User verification is required:
// a passkey sign-in counts as both factors and asks no TOTP code. TOTP stays
// the recovery path: a role that requires two-factor authentication (and
// every platform admin) must still enrol TOTP, and the admin panel adds
// passkeys only after it.
//
// Ceremonies (the challenge and its options) live in Redis under a
// platform-global key for five minutes and are consumed on first use
// (GETDEL), whatever the outcome.

const (
	ceremonyTokenPrefix = "msw_"
	passkeyCeremonyTTL  = 5 * time.Minute
	maxPasskeys         = 20
	rpDisplayName       = "Messora"
)

var (
	errPasskeysUnavailable = &apperr.Error{Status: 404, Code: "PASSKEYS_UNAVAILABLE", Message: "Passkeys are not available at this address. Sign in with your password."}
	errPasskeyInvalid      = apperr.Unauthorized("PASSKEY_INVALID", "This passkey could not be verified. Try again, or sign in with your password.")
	errCeremonyExpired     = apperr.Validation("ceremony_token", "The passkey request expired. Try again.")
)

// ceremony is a pending WebAuthn registration or sign-in.
type ceremony struct {
	Kind    string               `json:"kind"`  // "register" | "login" | "app-register" | "app-login"
	Scope   string               `json:"scope"` // scopeOf / "shared" / "platform"
	UserID  uuid.UUID            `json:"user_id,omitzero"`
	Origin  string               `json:"origin"`
	Session webauthn.SessionData `json:"session"`
}

func ceremonyKey(token string) string {
	return tenant.GlobalRedisKey(fmt.Sprintf("webauthn:%x", crypto.HashToken(token)))
}

// PasskeyHost reports whether passkeys work at the request's host: one of
// the platform's own addresses under the base domain.
func (s *Service) PasskeyHost(ctx context.Context) bool {
	_, err := s.relyingParty(ctx)
	return err == nil
}

// relyingParty is the WebAuthn configuration of the request: RP ID = the
// base domain, the only origin the request's own.
func (s *Service) relyingParty(ctx context.Context) (*webauthn.WebAuthn, error) {
	base, host := s.o.Hosts.Base, tenant.RequestHostOf(ctx)
	if base == "" || host == "" || (host != base && !strings.HasSuffix(host, "."+base)) {
		return nil, errPasskeysUnavailable
	}
	return newRelyingParty(base, []string{s.o.Hosts.URL(host)}, nil)
}

// newRelyingParty is the configuration every ceremony shares; opaque are
// the origins of native Android apps (passkeys_app.go).
func newRelyingParty(rpID string, origins, opaque []string) (*webauthn.WebAuthn, error) {
	return webauthn.New(&webauthn.Config{
		RPID:            rpID,
		RPDisplayName:   rpDisplayName,
		RPOrigins:       origins,
		RPOpaqueOrigins: opaque,
		// Discoverable credentials with user verification: a passkey.
		AuthenticatorSelection: protocol.AuthenticatorSelection{
			ResidentKey:        protocol.ResidentKeyRequirementRequired,
			RequireResidentKey: protocol.ResidentKeyRequired(),
			UserVerification:   protocol.VerificationRequired,
		},
		AttestationPreference: protocol.PreferNoAttestation,
		Timeouts: webauthn.TimeoutsConfig{
			Login:        webauthn.TimeoutConfig{Enforce: true, Timeout: passkeyCeremonyTTL, TimeoutUVD: passkeyCeremonyTTL},
			Registration: webauthn.TimeoutConfig{Enforce: true, Timeout: passkeyCeremonyTTL, TimeoutUVD: passkeyCeremonyTTL},
		},
	})
}

// passkeyUser adapts an account and its passkeys to the library.
type passkeyUser struct {
	u     db.User
	creds []webauthn.Credential
}

func (p *passkeyUser) WebAuthnID() []byte                         { return p.u.ID[:] }
func (p *passkeyUser) WebAuthnName() string                       { return p.u.Email }
func (p *passkeyUser) WebAuthnDisplayName() string                { return p.u.Name }
func (p *passkeyUser) WebAuthnCredentials() []webauthn.Credential { return p.creds }

func decodeCredential(row db.WebauthnCredential) (webauthn.Credential, error) {
	var c webauthn.Credential
	err := json.Unmarshal(row.Credential, &c)
	return c, err
}

func passkeyView(row db.WebauthnCredential) api.Passkey {
	v := api.Passkey{Id: row.ID, Name: row.Name, CreatedAt: row.CreatedAt, LastUsedAt: row.LastUsedAt}
	if c, err := decodeCredential(row); err == nil {
		v.Synced = c.Flags.BackupState
	}
	return v
}

// passkeyCtx is the context passkey queries run in: platform work for
// platform admins (the admin host), else the request's own.
func (s *Service) passkeyCtx(ctx context.Context, p *principal.Principal) context.Context {
	if p != nil && p.Platform {
		return tenant.Platform(ctx)
	}
	return ctx
}

func (s *Service) newCeremony(ctx context.Context, c ceremony) (string, error) {
	token, err := crypto.NewToken(ceremonyTokenPrefix)
	if err != nil {
		return "", err
	}
	b, err := json.Marshal(c)
	if err != nil {
		return "", err
	}
	return token, s.rdb.Set(ctx, ceremonyKey(token), b, passkeyCeremonyTTL).Err()
}

// takeCeremony consumes a ceremony: it is gone after this call whatever
// the outcome, so an answer (or a replay of it) is checked once.
func (s *Service) takeCeremony(ctx context.Context, token, kind, scope string) (ceremony, error) {
	if !strings.HasPrefix(token, ceremonyTokenPrefix) {
		return ceremony{}, errCeremonyExpired
	}
	raw, err := s.rdb.GetDel(ctx, ceremonyKey(token)).Bytes()
	if errors.Is(err, goredis.Nil) {
		return ceremony{}, errCeremonyExpired
	}
	if err != nil {
		return ceremony{}, err
	}
	var c ceremony
	if err := json.Unmarshal(raw, &c); err != nil || c.Kind != kind || c.Scope != scope {
		return ceremony{}, errCeremonyExpired
	}
	return c, nil
}

// options turns the library's options into the JSON object the browser
// parses (PublicKeyCredential.parse*OptionsFromJSON).
func options(v any) (map[string]any, error) {
	b, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	var m map[string]any
	return m, json.Unmarshal(b, &m)
}

// ceremonyScope names where a ceremony happens: the admin panel, the
// shared app host or one workspace's address.
func ceremonyScope(ctx context.Context) string {
	switch tenant.HostKindOf(ctx) {
	case tenant.HostAdmin:
		return "platform"
	case tenant.HostShared:
		return sharedMFAScope
	}
	return scopeOf(ctx)
}

// ── Registration ───────────────────────────────────────────────────────────

// StartPasskeyRegistration begins adding a passkey for the signed-in
// person. Workspace sessions need a recent re-authentication; platform
// admins confirm with a current TOTP code (totpCode, the admin panel has no
// re-authentication step).
func (s *Service) StartPasskeyRegistration(ctx context.Context, p *principal.Principal, totpCode *string) (api.PasskeyOptions, error) {
	if p.Support != nil {
		return api.PasskeyOptions{}, errSupportForbidden
	}
	ctx = s.passkeyCtx(ctx, p)
	u, err := s.q.GetUserByID(ctx, p.ID)
	if err != nil {
		return api.PasskeyOptions{}, err
	}
	if p.Platform {
		if err := s.platformStepUp(ctx, u, totpCode); err != nil {
			return api.PasskeyOptions{}, err
		}
	} else if err := s.requireReauth(p); err != nil {
		return api.PasskeyOptions{}, err
	}
	rp, err := s.partyOf(ctx, p)
	if err != nil {
		return api.PasskeyOptions{}, err
	}
	wa := rp.wa
	rows, err := s.q.ListPasskeysOfUser(ctx, u.ID)
	if err != nil {
		return api.PasskeyOptions{}, err
	}
	if len(rows) >= maxPasskeys {
		return api.PasskeyOptions{}, apperr.Conflict("PASSKEY_LIMIT", fmt.Sprintf("You can keep at most %d passkeys. Remove one first.", maxPasskeys))
	}
	user := &passkeyUser{u: u}
	for _, r := range rows {
		if c, err := decodeCredential(r); err == nil {
			user.creds = append(user.creds, c)
		}
	}
	creation, session, err := wa.BeginRegistration(user,
		webauthn.WithExclusions(webauthn.Credentials(user.creds).CredentialDescriptors()),
		webauthn.WithResidentKeyRequirement(protocol.ResidentKeyRequirementRequired),
		webauthn.WithAuthenticatorSelection(wa.Config.AuthenticatorSelection))
	if err != nil {
		return api.PasskeyOptions{}, err
	}
	token, err := s.newCeremony(ctx, ceremony{Kind: rp.register, Scope: ceremonyScope(ctx), UserID: u.ID,
		Origin: rp.origin, Session: *session})
	if err != nil {
		return api.PasskeyOptions{}, err
	}
	opts, err := options(creation.Response)
	return api.PasskeyOptions{CeremonyToken: token, Options: opts}, err
}

// RegisterPasskey verifies the authenticator's answer and saves the
// passkey (with user verification; attestation "none" is accepted). A
// security notice (login_alert) goes to the account's address.
func (s *Service) RegisterPasskey(ctx context.Context, p *principal.Principal, req api.PasskeyRegistrationRequest) (api.Passkey, error) {
	if p.Support != nil {
		return api.Passkey{}, errSupportForbidden
	}
	ctx = s.passkeyCtx(ctx, p)
	name := strings.TrimSpace(req.Name)
	if name == "" || len([]rune(name)) > 64 {
		return api.Passkey{}, apperr.Validation("name", "Name the passkey (at most 64 characters)")
	}
	rp, err := s.partyOf(ctx, p)
	if err != nil {
		return api.Passkey{}, err
	}
	c, err := s.takeCeremony(ctx, req.CeremonyToken, rp.register, ceremonyScope(ctx))
	if err != nil {
		return api.Passkey{}, err
	}
	if c.UserID != p.ID {
		return api.Passkey{}, errCeremonyExpired
	}
	if rp.origin != c.Origin {
		return api.Passkey{}, errCeremonyExpired
	}
	u, err := s.q.GetUserByID(ctx, p.ID)
	if err != nil {
		return api.Passkey{}, err
	}
	body, err := json.Marshal(req.Credential)
	if err != nil {
		return api.Passkey{}, errPasskeyInvalid
	}
	parsed, err := protocol.ParseCredentialCreationResponseBytes(body)
	if err != nil {
		return api.Passkey{}, apperr.Validation("credential", "The authenticator's answer could not be read. Try again.")
	}
	if !rp.accepts(parsed.Response.CollectedClientData.Origin) {
		s.o.Logger.InfoContext(ctx, "passkey registration rejected", "user_id", u.ID, "err", "origin of another client")
		return api.Passkey{}, apperr.Validation("credential", "The passkey could not be verified. Try again.")
	}
	cred, err := rp.wa.CreateCredential(&passkeyUser{u: u}, c.Session, parsed)
	if err != nil {
		s.o.Logger.InfoContext(ctx, "passkey registration rejected", "user_id", u.ID, "err", err)
		return api.Passkey{}, apperr.Validation("credential", "The passkey could not be verified. Try again.")
	}
	if !cred.Flags.UserVerified {
		return api.Passkey{}, apperr.Validation("credential", "The passkey must verify you (PIN, fingerprint or face).")
	}
	data, err := json.Marshal(cred)
	if err != nil {
		return api.Passkey{}, err
	}
	var row db.WebauthnCredential
	err = s.tx(ctx, func(q *db.Queries) error {
		var err error
		row, err = q.CreatePasskey(ctx, db.CreatePasskeyParams{UserID: u.ID, CredentialID: cred.ID, Name: name, Credential: data})
		if err != nil {
			if strings.Contains(err.Error(), "webauthn_credentials_credential_id_key") {
				return apperr.Conflict("PASSKEY_EXISTS", "This passkey is already registered.")
			}
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.passkey_add", EntityType: "user", EntityID: uuidPtr(u.ID),
			Changes: map[string]any{"passkey_id": row.ID, "name": name, "synced": cred.Flags.BackupState}})
	})
	if err != nil {
		return api.Passkey{}, err
	}
	s.notifySecurity(ctx, u, templates.AccountSecurityData{Event: templates.SecurityPasskeyAdded, Passkey: name})
	return passkeyView(row), nil
}

// notifySignInMethodAdded sends the login_alert notice for a new way to
// sign in (a linked account).
func (s *Service) notifySignInMethodAdded(ctx context.Context, u db.User, method string) {
	ip, ua := requestOrigin(ctx)
	build := func(w workspace) templates.Data {
		d := templates.LoginAlertData{Common: w.common(u.Name), At: s.now(), Added: method, IP: "-", SecureURL: w.accountLink("/forgot-password")}
		if ip != nil {
			d.IP = ip.String()
		}
		if ua != nil {
			d.Device = deviceOf(*ua)
		}
		return d
	}
	s.sendToUser(ctx, tenant.ID(ctx), u, templates.LoginAlert, build)
}

// ListPasskeys returns the person's passkeys.
func (s *Service) ListPasskeys(ctx context.Context, p *principal.Principal) ([]api.Passkey, error) {
	rows, err := s.q.ListPasskeysOfUser(s.passkeyCtx(ctx, p), p.ID)
	if err != nil {
		return nil, err
	}
	out := make([]api.Passkey, 0, len(rows))
	for _, r := range rows {
		out = append(out, passkeyView(r))
	}
	return out, nil
}

// RenamePasskey changes a passkey's name.
func (s *Service) RenamePasskey(ctx context.Context, p *principal.Principal, id uuid.UUID, name string) (api.Passkey, error) {
	if p.Support != nil {
		return api.Passkey{}, errSupportForbidden
	}
	ctx = s.passkeyCtx(ctx, p)
	name = strings.TrimSpace(name)
	if name == "" || len([]rune(name)) > 64 {
		return api.Passkey{}, apperr.Validation("name", "Name the passkey (at most 64 characters)")
	}
	var row db.WebauthnCredential
	err := s.tx(ctx, func(q *db.Queries) error {
		var err error
		row, err = q.RenamePasskey(ctx, db.RenamePasskeyParams{ID: id, UserID: p.ID, Name: name})
		if isNoRows(err) {
			return apperr.NotFound("Passkey not found")
		}
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.passkey_rename", EntityType: "user", EntityID: uuidPtr(p.ID),
			Changes: map[string]any{"passkey_id": id, "name": name}})
	})
	return passkeyView(row), err
}

// DeletePasskey removes a passkey (re-authentication, or a TOTP code for a
// platform admin, as when adding one).
func (s *Service) DeletePasskey(ctx context.Context, p *principal.Principal, id uuid.UUID, totpCode *string) error {
	if p.Support != nil {
		return errSupportForbidden
	}
	ctx = s.passkeyCtx(ctx, p)
	if p.Platform {
		if err := s.ConfirmPlatformStepUp(ctx, p, totpCode); err != nil {
			return err
		}
	} else if err := s.requireReauth(p); err != nil {
		return err
	}
	u, err := s.q.GetUserByID(ctx, p.ID)
	if err != nil {
		return err
	}
	name := ""
	err = s.tx(ctx, func(q *db.Queries) error {
		var err error
		name, err = q.DeletePasskey(ctx, db.DeletePasskeyParams{ID: id, UserID: p.ID})
		if isNoRows(err) {
			return apperr.NotFound("Passkey not found")
		}
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.passkey_delete", EntityType: "user", EntityID: uuidPtr(p.ID),
			Changes: map[string]any{"passkey_id": id}})
	})
	if err != nil {
		return err
	}
	s.notifySecurity(ctx, u, templates.AccountSecurityData{Event: templates.SecurityPasskeyRemoved, Passkey: name})
	return nil
}

// ── Sign-in ────────────────────────────────────────────────────────────────

// StartPasskeyLogin begins a usernameless sign-in at the request's host
// (a workspace's address, the shared app host or the admin panel).
func (s *Service) StartPasskeyLogin(ctx context.Context) (api.PasskeyOptions, error) {
	rp, err := s.webParty(ctx)
	if err != nil {
		return api.PasskeyOptions{}, err
	}
	return s.startPasskeyLogin(ctx, rp)
}

func (s *Service) startPasskeyLogin(ctx context.Context, rp party) (api.PasskeyOptions, error) {
	if ip := principal.Meta(ctx).IP; ip.IsValid() {
		// Its own budget: the sign-in page starts one on every visit (the
		// autofill offer), which must not use up the password sign-ins.
		if err := s.rateLimit(ctx, "passkey:ip:"+ip.String(), ratelimit.PerMinute(60)); err != nil {
			return api.PasskeyOptions{}, err
		}
	}
	assertion, session, err := rp.wa.BeginDiscoverableLogin(webauthn.WithUserVerification(protocol.VerificationRequired))
	if err != nil {
		return api.PasskeyOptions{}, err
	}
	token, err := s.newCeremony(ctx, ceremony{Kind: rp.login, Scope: ceremonyScope(ctx), Origin: rp.origin, Session: *session})
	if err != nil {
		return api.PasskeyOptions{}, err
	}
	opts, err := options(assertion.Response)
	return api.PasskeyOptions{CeremonyToken: token, Options: opts}, err
}

// verifyPasskeyLogin checks a sign-in assertion of the ceremony and
// returns the account and the passkey it used (with its counter and flags
// stored). Every failure is PASSKEY_INVALID.
func (s *Service) verifyPasskeyLogin(ctx context.Context, rp party, token string, credential map[string]any) (db.User, db.WebauthnCredential, error) {
	c, err := s.takeCeremony(ctx, token, rp.login, ceremonyScope(ctx))
	if err != nil {
		return db.User{}, db.WebauthnCredential{}, err
	}
	if rp.origin != c.Origin {
		return db.User{}, db.WebauthnCredential{}, errPasskeyInvalid
	}
	body, err := json.Marshal(credential)
	if err != nil {
		return db.User{}, db.WebauthnCredential{}, errPasskeyInvalid
	}
	parsed, err := protocol.ParseCredentialRequestResponseBytes(body)
	if err != nil {
		return db.User{}, db.WebauthnCredential{}, errPasskeyInvalid
	}
	if !rp.accepts(parsed.Response.CollectedClientData.Origin) {
		s.o.Logger.InfoContext(ctx, "passkey sign-in rejected", "err", "origin of another client")
		return db.User{}, db.WebauthnCredential{}, errPasskeyInvalid
	}
	var row db.WebauthnCredential
	var user *passkeyUser
	_, cred, err := rp.wa.ValidatePasskeyLogin(func(rawID, userHandle []byte) (webauthn.User, error) {
		r, err := s.q.GetPasskeyByCredentialID(ctx, rawID)
		if err != nil {
			return nil, errors.New("unknown credential")
		}
		if !bytes.Equal(r.UserID[:], userHandle) {
			return nil, errors.New("user handle does not match")
		}
		u, err := s.q.GetUserByID(ctx, r.UserID)
		if err != nil {
			return nil, err
		}
		cr, err := decodeCredential(r)
		if err != nil {
			return nil, err
		}
		row, user = r, &passkeyUser{u: u, creds: []webauthn.Credential{cr}}
		return user, nil
	}, c.Session, parsed)
	if err != nil || user == nil {
		s.o.Logger.InfoContext(ctx, "passkey sign-in rejected", "err", err)
		return db.User{}, db.WebauthnCredential{}, errPasskeyInvalid
	}
	// A counter that went backwards means a cloned authenticator.
	if cred.Authenticator.CloneWarning {
		s.o.Logger.WarnContext(ctx, "passkey counter went backwards", "user_id", user.u.ID, "passkey_id", row.ID)
		return db.User{}, db.WebauthnCredential{}, errPasskeyInvalid
	}
	data, err := json.Marshal(cred)
	if err != nil {
		return db.User{}, db.WebauthnCredential{}, err
	}
	ip, _ := requestOrigin(ctx)
	if err := s.q.TouchPasskey(ctx, db.TouchPasskeyParams{ID: row.ID, Credential: data, Ip: ip}); err != nil {
		return db.User{}, db.WebauthnCredential{}, err
	}
	u := user.u
	if u.Status != "active" {
		return db.User{}, db.WebauthnCredential{}, errPasskeyInvalid
	}
	if u.EmailVerifiedAt == nil {
		return db.User{}, db.WebauthnCredential{}, errNotVerified
	}
	if u.PasswordResetRequired {
		return db.User{}, db.WebauthnCredential{}, errResetRequired
	}
	return u, row, nil
}

// PasskeyLogin signs in with a passkey at a workspace's address or the
// shared app host (where the workspace is chosen as for a password
// sign-in). The passkey is both factors: no TOTP step.
func (s *Service) PasskeyLogin(ctx context.Context, req api.PasskeyAssertionRequest) (api.SessionCreated, error) {
	rp, err := s.webParty(ctx)
	if err != nil {
		return api.SessionCreated{}, err
	}
	u, row, err := s.verifyPasskeyLogin(ctx, rp, req.CeremonyToken, req.Credential)
	if err != nil {
		return api.SessionCreated{}, err
	}
	if onSharedHost(ctx) {
		if req.Workspace != nil {
			ctx = tenant.Enter(ctx, *req.Workspace)
		}
		if ctx, err = s.sharedLogin(ctx, u.ID); err != nil {
			return api.SessionCreated{}, err
		}
	}
	role, err := s.q.GetUserRole(ctx, u.ID)
	if err != nil || role.MembershipStatus != "active" {
		if err != nil && !isNoRows(err) {
			return api.SessionCreated{}, err
		}
		return api.SessionCreated{}, errInvalidCredentials
	}
	sess, err := s.memberSession(ctx, u, provenProof(ctx))
	if err != nil {
		return api.SessionCreated{}, err
	}
	s.recordPasskeyUse(ctx, u, row)
	return sess, nil
}

// recordPasskeyUse writes the passkey sign-in to the audit log.
func (s *Service) recordPasskeyUse(ctx context.Context, u db.User, row db.WebauthnCredential) {
	if err := s.tx(ctx, func(q *db.Queries) error {
		return audit.Record(ctx, q, audit.Entry{Action: "user.passkey_login", EntityType: "user", EntityID: uuidPtr(u.ID),
			Actor: &principal.Principal{Kind: principal.KindUser, ID: u.ID, Name: u.Name, Email: u.Email}, Changes: map[string]any{"passkey_id": row.ID, "name": row.Name}})
	}); err != nil {
		s.o.Logger.WarnContext(ctx, "audit passkey sign-in", "err", err)
	}
}

// PlatformPasskeyLogin signs a platform admin in to the admin panel with a
// passkey. Only admins who set up TOTP can (passkeys are added after it).
func (s *Service) PlatformPasskeyLogin(ctx context.Context, req api.PasskeyAssertionRequest) (api.PlatformSessionCreated, error) {
	ctx = tenant.Platform(ctx)
	rp, err := s.webParty(ctx)
	if err != nil {
		return api.PlatformSessionCreated{}, err
	}
	u, row, err := s.verifyPasskeyLogin(ctx, rp, req.CeremonyToken, req.Credential)
	if err != nil {
		return api.PlatformSessionCreated{}, err
	}
	if !u.IsPlatformAdmin || u.TotpConfirmedAt == nil {
		return api.PlatformSessionCreated{}, errPasskeyInvalid
	}
	var sess api.PlatformSessionCreated
	err = s.tx(ctx, func(q *db.Queries) error {
		var err error
		if sess, err = s.createPlatformSession(ctx, q, u); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.passkey_login", EntityType: "user", EntityID: &u.ID,
			Actor: &principal.Principal{Kind: principal.KindUser, ID: u.ID, Email: u.Email}, Changes: map[string]any{"passkey_id": row.ID}})
	})
	return sess, err
}
