package identity

import (
	"context"
	"encoding/json"
	"fmt"
	"net/mail"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/region"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

var (
	errInvalidCredentials = apperr.Unauthorized("INVALID_CREDENTIALS", "E-mail or password is incorrect")
	errNotVerified        = apperr.Forbidden("EMAIL_NOT_VERIFIED", "Confirm your e-mail address first: open the link we sent you, or request a new one.")
	errPasswordFirst      = apperr.Forbidden("PASSWORD_SIGN_IN_REQUIRED", "Sign in with your password once to set up two-factor sign-in again.")
	errResetRequired      = apperr.Forbidden("PASSWORD_RESET_REQUIRED", "Choose a new password with \"Forgot password\" to continue.")
)

func normalizeEmail(field, raw string) (string, error) {
	a, err := mail.ParseAddress(strings.TrimSpace(raw))
	if err != nil || a.Name != "" || !strings.Contains(a.Address, ".") {
		return "", apperr.Validation(field, "Enter a valid e-mail address")
	}
	return strings.ToLower(a.Address), nil
}

// ── Login ──────────────────────────────────────────────────────────────────

// Login rate limits. Per address they are global: an account is one
// person, so guessing its password on several workspaces shares a budget.
var (
	loginPerIP    = ratelimit.PerMinute(30)
	loginPerEmail = ratelimit.PerMinute(10)
)

// checkPassword verifies the password of the account at email, with the
// rate limits and lockout every sign-in shares (workspaces and the admin
// panel). It returns the account; any failure looks like a wrong password.
func (s *Service) checkPassword(ctx context.Context, rawEmail, password string) (db.User, error) {
	email, err := normalizeEmail("email", rawEmail)
	if err != nil {
		return db.User{}, errInvalidCredentials
	}
	if err := s.rateLimit(ctx, "login:email:"+email, loginPerEmail); err != nil {
		return db.User{}, err
	}
	if ip := principal.Meta(ctx).IP; ip.IsValid() {
		if err := s.rateLimit(ctx, "login:ip:"+ip.String(), loginPerIP); err != nil {
			return db.User{}, err
		}
	}
	u, err := s.q.GetUserByEmail(ctx, email)
	if isNoRows(err) {
		crypto.BurnVerify(password) // same timing as a real check
		return db.User{}, errInvalidCredentials
	}
	if err != nil {
		return db.User{}, err
	}
	if u.LockedUntil != nil && s.now().Before(*u.LockedUntil) {
		crypto.BurnVerify(password)
		return db.User{}, apperr.RateLimited("ACCOUNT_LOCKED", "Too many failed attempts. Try again later or reset your password.", u.LockedUntil.Sub(s.now()))
	}
	needsRehash, verr := crypto.VerifyPassword(password, u.PasswordHash, s.o.Argon2)
	if verr != nil {
		return db.User{}, s.loginFailed(ctx, u, "password")
	}
	if u.Status != "active" {
		return db.User{}, errInvalidCredentials
	}
	if needsRehash {
		if h, err := crypto.HashPassword(password, s.o.Argon2); err == nil {
			if s.q.RehashPassword(ctx, db.RehashPasswordParams{ID: u.ID, PasswordHash: h}) == nil {
				u.PasswordHash = h
			}
		}
	}
	_ = s.rdb.Del(ctx, rateKey("login:email:"+email)).Err()
	return u, nil
}

// Login verifies credentials for the request's workspace. With two-factor
// authentication enabled it returns an MFA challenge token (valid only at
// this workspace) instead of a session; without it, on a device the account
// has not used, a code sent by e-mail (emailcode.go). At the shared app host the
// workspace is the person's: the one a workspace link names when they
// belong to it, else the one they used last (sharedLogin).
func (s *Service) Login(ctx context.Context, req api.LoginRequest) (api.LoginResult, error) {
	u, err := s.checkPassword(ctx, string(req.Email), req.Password)
	if err != nil {
		return api.LoginResult{}, err
	}
	if onSharedHost(ctx) {
		if ctx, err = s.sharedLogin(ctx, u.ID); err != nil {
			return api.LoginResult{}, err
		}
	}
	// An account that is not a member here fails like a wrong password,
	// so a workspace's address reveals nothing about other workspaces.
	// What follows (the password was right) only tells its owner why they
	// cannot get in.
	role, err := s.q.GetUserRole(ctx, u.ID)
	if isNoRows(err) {
		return api.LoginResult{}, errInvalidCredentials
	}
	if err != nil {
		return api.LoginResult{}, err
	}
	if role.MembershipStatus != "active" {
		return api.LoginResult{}, errInvalidCredentials
	}
	if u.EmailVerifiedAt == nil {
		return api.LoginResult{}, errNotVerified
	}
	if u.PasswordResetRequired {
		return api.LoginResult{}, errResetRequired
	}
	if u.TotpConfirmedAt != nil {
		scope := scopeOf(ctx)
		if onSharedHost(ctx) {
			scope = sharedMFAScope
		}
		token, err := s.newMFAChallenge(ctx, u.ID, scope)
		if err != nil {
			return api.LoginResult{}, err
		}
		return api.LoginResult{Status: api.LoginResultStatusMfaRequired, MfaToken: &token}, nil
	}
	dev := webDevice(ctx)
	if need, err := s.needsEmailCode(ctx, u, dev); err != nil {
		return api.LoginResult{}, err
	} else if need {
		ch, err := s.startEmailCode(ctx, u, dev)
		if err != nil {
			return api.LoginResult{}, err
		}
		return api.LoginResult{Status: api.LoginResultStatusEmailCodeRequired, EmailCode: &ch}, nil
	}
	sess, err := s.memberSession(ctx, u, passwordProof(u, dev))
	if err != nil {
		return api.LoginResult{}, err
	}
	return api.LoginResult{Status: api.LoginResultStatusAuthenticated, Session: &sess}, nil
}

func (s *Service) loginFailed(ctx context.Context, u db.User, reason string) error {
	var res db.RecordLoginFailureRow
	err := s.tx(ctx, func(q *db.Queries) error {
		var err error
		res, err = q.RecordLoginFailure(ctx, db.RecordLoginFailureParams{ID: u.ID, MaxFailures: maxLoginFailures, LockMinutes: lockMinutes})
		if err != nil {
			return err
		}
		if tenant.ID(ctx) == uuid.Nil && !tenant.IsPlatform(ctx) {
			return nil // no audit log to write to
		}
		return audit.Record(ctx, q, audit.Entry{
			Action: "user.login_failed", EntityType: "user", EntityID: uuidPtr(u.ID),
			Changes: map[string]any{"reason": reason, "consecutive_failures": res.FailedLogins, "locked": res.LockedUntil != nil},
		})
	})
	if err != nil {
		return err
	}
	if res.LockedUntil != nil && s.now().Before(*res.LockedUntil) {
		return apperr.RateLimited("ACCOUNT_LOCKED", "Too many failed attempts. Try again later or reset your password.", res.LockedUntil.Sub(s.now()))
	}
	return errInvalidCredentials
}

// rateKey is the Redis key of an identity rate limit. Every one of them
// is person- or address-global (tenant.GlobalRedisKey): an account signs in
// to several workspaces, so guessing its password, resetting it or probing
// sign-up shares one budget whatever address is used.
func rateKey(key string) string { return tenant.GlobalRedisKey("rl:" + key) }

func (s *Service) rateLimit(ctx context.Context, key string, lim ratelimit.Limit) error {
	r, err := s.limiter.AllowRaw(ctx, rateKey(key), lim)
	if err != nil {
		return err
	}
	if !r.Allowed {
		return apperr.RateLimited("RATE_LIMITED", "Too many attempts. Please wait and try again.", r.RetryAfter)
	}
	return nil
}

// ── Second factor ──────────────────────────────────────────────────────────

// mfaChallenge is a pending sign-in between the password and the code. It
// is bound to where it started: one workspace, or the admin panel.
type mfaChallenge struct {
	UserID   uuid.UUID `json:"user_id"`
	Scope    string    `json:"scope"`
	Attempts int       `json:"attempts"`
	// TenantID is the workspace a challenge of the shared app host signs
	// in to.
	TenantID uuid.UUID `json:"tenant_id,omitzero"`
}

// scopeOf names where a sign-in happens: "tenant:<id>" (a workspace's own
// address, or the shared app host once the workspace is chosen) or
// "platform".
func scopeOf(ctx context.Context) string {
	if id, ok := tenant.FromCtx(ctx); ok {
		return "tenant:" + id.String()
	}
	return "platform"
}

// sharedLogin moves a sign-in at the shared app host into the workspace it
// opens (signInTenant). An account without an active membership fails
// like a wrong password, as at a workspace's address.
func (s *Service) sharedLogin(ctx context.Context, userID uuid.UUID) (context.Context, error) {
	id, ok, err := s.signInTenant(ctx, userID, tenant.ID(ctx))
	if err != nil {
		return ctx, err
	}
	if !ok {
		return ctx, errInvalidCredentials
	}
	return tenant.Enter(ctx, id), nil
}

// sharedMFAScope is the scope of second-factor challenges started at the
// shared app host: the code step names no workspace, so the challenge
// (under its own global key) carries the workspace it signs in to.
const sharedMFAScope = "shared"

// mfaKey is the Redis key of a pending sign-in: under the workspace's
// prefix (tenant.RedisKey) for a workspace sign-in, platform-global for the
// admin panel. A challenge is never found from another scope.
func mfaKey(scope, token string) string {
	hash := fmt.Sprintf("%x", crypto.HashToken(token))
	if id, ok := strings.CutPrefix(scope, "tenant:"); ok {
		if tid, err := uuid.Parse(id); err == nil {
			return tenant.RedisPrefix(tid) + "mfa:" + hash
		}
	}
	if scope == sharedMFAScope {
		return tenant.GlobalRedisKey("mfa:shared:" + hash)
	}
	return tenant.GlobalRedisKey("mfa:platform:" + hash)
}

func (s *Service) newMFAChallenge(ctx context.Context, userID uuid.UUID, scope string) (string, error) {
	token, err := crypto.NewToken(mfaTokenPrefix)
	if err != nil {
		return "", err
	}
	ch := mfaChallenge{UserID: userID, Scope: scope}
	if scope == sharedMFAScope {
		ch.TenantID = tenant.ID(ctx)
	}
	b, _ := json.Marshal(ch)
	return token, s.rdb.Set(ctx, mfaKey(scope, token), b, mfaChallengeTTL).Err()
}

var (
	errMFAInvalid = apperr.Unauthorized("MFA_INVALID", "The code is incorrect or expired")
	errMFAExpired = apperr.Unauthorized("MFA_EXPIRED", "The sign-in attempt expired. Sign in again.")
)

// passMFA checks the second factor of a pending sign-in of scope and
// consumes the challenge. It returns the account.
func (s *Service) passMFA(ctx context.Context, scope string, req api.LoginMfaRequest) (db.User, error) {
	u, _, err := s.passMFAChallenge(ctx, scope, req)
	return u, err
}

// passMFAChallenge is passMFA that also returns the challenge.
func (s *Service) passMFAChallenge(ctx context.Context, scope string, req api.LoginMfaRequest) (db.User, mfaChallenge, error) {
	if (req.Code == nil) == (req.RecoveryCode == nil) {
		return db.User{}, mfaChallenge{}, apperr.Validation("code", "Enter either an authenticator code or a recovery code")
	}
	key := mfaKey(scope, req.MfaToken)
	raw, err := s.rdb.Get(ctx, key).Bytes()
	if err != nil {
		return db.User{}, mfaChallenge{}, errMFAExpired
	}
	var ch mfaChallenge
	if err := json.Unmarshal(raw, &ch); err != nil || ch.Scope != scope {
		return db.User{}, mfaChallenge{}, errMFAExpired
	}
	u, err := s.q.GetUserByID(ctx, ch.UserID)
	if err != nil {
		return db.User{}, mfaChallenge{}, err
	}
	ok, err := s.checkSecondFactor(ctx, s.q, u, req.Code, req.RecoveryCode)
	if err != nil {
		return db.User{}, mfaChallenge{}, err
	}
	if !ok {
		ch.Attempts++
		if ch.Attempts >= mfaMaxAttempts {
			s.rdb.Del(ctx, key)
			return db.User{}, mfaChallenge{}, s.loginFailed(ctx, u, "mfa")
		}
		b, _ := json.Marshal(ch)
		s.rdb.Set(ctx, key, b, goredisKeepTTL)
		return db.User{}, mfaChallenge{}, errMFAInvalid
	}
	if req.RecoveryCode != nil {
		// Used up, whatever happens to the sign-in from here on.
		nctx := ctx
		if ch.TenantID != uuid.Nil {
			nctx = tenant.Enter(ctx, ch.TenantID)
		}
		s.notifyRecoveryCodeUsed(nctx, u)
	}
	// Single use: a concurrent second request with the same token fails.
	if n, err := s.rdb.Del(ctx, key).Result(); err != nil || n == 0 {
		return db.User{}, mfaChallenge{}, errMFAExpired
	}
	return u, ch, nil
}

// LoginMFA completes a workspace sign-in that required a second factor.
// At the shared app host the challenge names the workspace; the membership
// is checked again, since it may have ended in the meantime.
func (s *Service) LoginMFA(ctx context.Context, req api.LoginMfaRequest) (api.SessionCreated, error) {
	if onSharedHost(ctx) {
		u, ch, err := s.passMFAChallenge(ctx, sharedMFAScope, req)
		if err != nil {
			return api.SessionCreated{}, err
		}
		ctx = tenant.Enter(ctx, ch.TenantID)
		if role, err := s.q.GetUserRole(ctx, u.ID); err != nil || role.MembershipStatus != "active" || ch.TenantID == uuid.Nil {
			return api.SessionCreated{}, errMFAExpired
		}
		return s.memberSession(ctx, u, provenProof(ctx))
	}
	u, err := s.passMFA(ctx, scopeOf(ctx), req)
	if err != nil {
		return api.SessionCreated{}, err
	}
	return s.memberSession(ctx, u, provenProof(ctx))
}

// checkSecondFactor validates a TOTP code (rejecting reuse) or consumes a
// recovery code.
func (s *Service) checkSecondFactor(ctx context.Context, q *db.Queries, u db.User, code, recovery *string) (bool, error) {
	if u.TotpConfirmedAt == nil || u.TotpSecretEnc == nil {
		return false, nil
	}
	if recovery != nil {
		c := normalizeRecoveryCode(*recovery)
		n, err := q.UseRecoveryCode(ctx, db.UseRecoveryCodeParams{UserID: u.ID, CodeHash: crypto.HashToken(c)})
		if err != nil {
			return false, err
		}
		if n == 1 && (tenant.ID(ctx) != uuid.Nil || tenant.IsPlatform(ctx)) {
			_ = audit.Record(ctx, q, audit.Entry{Action: "user.recovery_code_used", EntityType: "user", EntityID: uuidPtr(u.ID),
				Actor: &principal.Principal{Kind: principal.KindUser, ID: u.ID, Email: u.Email}})
		}
		return n == 1, nil
	}
	secret, err := s.sealer.Open(u.TotpSecretEnc, totpAD(u.ID))
	if err != nil {
		return false, err
	}
	return s.validateTOTP(ctx, u.ID, string(secret), *code)
}

// ── Re-authentication ──────────────────────────────────────────────────────

// Reauthenticate confirms the user's identity with their password or, when
// two-factor authentication is enabled, alternatively a TOTP code.
func (s *Service) Reauthenticate(ctx context.Context, p *principal.Principal, req api.ReauthRequest) (time.Time, error) {
	if p.Support != nil {
		return time.Time{}, apperr.Forbidden("SUPPORT_SESSION", "Support sessions cannot confirm sensitive actions")
	}
	if err := s.rateLimit(ctx, "reauth:"+p.ID.String(), ratelimit.PerMinute(10)); err != nil {
		return time.Time{}, err
	}
	u, err := s.q.GetUserByID(ctx, p.ID)
	if err != nil {
		return time.Time{}, err
	}
	switch {
	case req.Password != nil:
		if _, err := crypto.VerifyPassword(*req.Password, u.PasswordHash, s.o.Argon2); err != nil {
			return time.Time{}, apperr.Unauthorized("INVALID_CREDENTIALS", "Password is incorrect")
		}
	case req.Code != nil:
		ok, err := s.checkSecondFactor(ctx, s.q, u, req.Code, nil)
		if err != nil {
			return time.Time{}, err
		}
		if !ok {
			return time.Time{}, errMFAInvalid
		}
	default:
		return time.Time{}, apperr.Validation("password", "Enter your password")
	}
	var at *time.Time
	err = s.tx(ctx, func(q *db.Queries) error {
		var err error
		if at, err = q.MarkSessionReauthenticated(ctx, p.SessionID); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.reauth", EntityType: "user", EntityID: uuidPtr(p.ID)})
	})
	if err != nil || at == nil {
		return time.Time{}, err
	}
	return at.Add(ReauthWindow), nil
}

// HasTwoFactor reports whether the user uses two-factor authentication
// (a confirmed TOTP).
func (s *Service) HasTwoFactor(ctx context.Context, userID uuid.UUID) (bool, error) {
	u, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return false, err
	}
	return u.TotpConfirmedAt != nil && u.TotpSecretEnc != nil, nil
}

// ConfirmIdentity checks the signed-in person's account password and, with
// withCode, also a TOTP code when they use two-factor authentication: the
// confirmation of one sensitive action (a company data request, an
// export's password), not a re-authentication window. Support sessions
// cannot confirm; attempts share the re-authentication rate limit.
func (s *Service) ConfirmIdentity(ctx context.Context, p *principal.Principal, password string, code *string, withCode bool) error {
	if p == nil || p.Kind != principal.KindUser {
		return apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	if p.Support != nil {
		return apperr.Forbidden("SUPPORT_SESSION", "Support sessions cannot confirm sensitive actions")
	}
	if err := s.rateLimit(ctx, "reauth:"+p.ID.String(), ratelimit.PerMinute(10)); err != nil {
		return err
	}
	u, err := s.q.GetUserByID(ctx, p.ID)
	if err != nil {
		return err
	}
	if password == "" {
		return apperr.Validation("password", "Enter your password")
	}
	if _, err := crypto.VerifyPassword(password, u.PasswordHash, s.o.Argon2); err != nil {
		return apperr.Unauthorized("INVALID_CREDENTIALS", "Password is incorrect")
	}
	if !withCode || u.TotpConfirmedAt == nil || u.TotpSecretEnc == nil {
		return nil
	}
	if code == nil || strings.TrimSpace(*code) == "" {
		return apperr.Validation("code", "Enter the code from your authenticator app")
	}
	c := strings.TrimSpace(*code)
	ok, err := s.checkSecondFactor(ctx, s.q, u, &c, nil)
	if err != nil {
		return err
	}
	if !ok {
		return errMFAInvalid
	}
	return nil
}

// ── Profile and password ───────────────────────────────────────────────────

// Me returns the signed-in user's view in this workspace.
func (s *Service) Me(ctx context.Context, p *principal.Principal) (api.Me, error) {
	u, err := s.q.GetUserByID(ctx, p.ID)
	if err != nil {
		return api.Me{}, err
	}
	var view api.User
	if p.Support != nil {
		view = toAPIUser(u, p.RoleKey, "Messora Support")
	} else if view, err = s.userView(ctx, s.q, u); err != nil {
		return api.Me{}, err
	}
	perms := make([]api.Permission, len(p.Permissions))
	copy(perms, p.Permissions)
	me := api.Me{User: view, Permissions: perms, MfaRequired: p.MFAPending}
	me.Session.Id = p.SessionID
	me.Session.ExpiresAt = p.ExpiresAt
	if p.ReauthValid(ReauthWindow, s.now()) {
		until := p.ReauthAt.Add(ReauthWindow)
		me.Session.ReauthValidUntil = &until
	}
	if t, err := s.q.GetTenant(ctx, p.TenantID); err == nil {
		me.Tenant = &struct {
			ApiBaseUrl *string     `json:"api_base_url,omitempty"`
			Country    *string     `json:"country,omitempty"`
			Id         uuid.UUID   `json:"id"`
			Name       string      `json:"name"`
			Plan       *api.MePlan `json:"plan,omitempty"`
			Slug       string      `json:"slug"`
			Url        *string     `json:"url,omitempty"`
		}{Id: t.ID, Name: t.Name, Slug: t.Slug, Country: &t.Country}
		if s.mePlan != nil {
			me.Tenant.Plan = s.mePlan(ctx, t.ID)
		}
		// The API address the workspace's keys are shown with: its own
		// address on the Kurumsal plan, else the shared app host (keys
		// name their workspace).
		if origin := s.tenantOrigin(ctx, t.ID); origin != "" {
			apiBase := origin + "/api/v1"
			me.Tenant.Url, me.Tenant.ApiBaseUrl = &origin, &apiBase
		}
	}
	if sp := p.Support; sp != nil {
		me.Support = &api.SupportInfo{GrantId: sp.GrantID, AdminName: sp.AdminName, Reason: sp.Reason, ReadOnly: sp.ReadOnly, ExpiresAt: sp.ExpiresAt}
	}
	return me, nil
}

// UpdateMe changes profile fields (they belong to the person: every
// workspace shows the same name and language).
func (s *Service) UpdateMe(ctx context.Context, p *principal.Principal, req api.UpdateMeRequest) (api.Me, error) {
	if p.Support != nil {
		return api.Me{}, errSupportForbidden
	}
	if req.Timezone != nil {
		if _, err := time.LoadLocation(*req.Timezone); err != nil {
			return api.Me{}, apperr.Validation("timezone", "Unknown time zone")
		}
	}
	if req.Name != nil {
		n := strings.TrimSpace(*req.Name)
		if n == "" {
			return api.Me{}, apperr.Validation("name", "Enter your name")
		}
		req.Name = &n
	}
	// The region only suggests a language and time zone (the clients offer
	// them); nothing else of the profile changes with it.
	if req.Country != nil && !region.Valid(*req.Country) {
		return api.Me{}, errCountry
	}
	err := s.tx(ctx, func(q *db.Queries) error {
		before, err := q.GetUserByID(ctx, p.ID)
		if err != nil {
			return err
		}
		after, err := q.UpdateProfile(ctx, db.UpdateProfileParams{ID: p.ID, Name: req.Name, Locale: req.Locale, Timezone: req.Timezone,
			Country: req.Country})
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.profile_update", EntityType: "user", EntityID: uuidPtr(p.ID),
			Changes: diff(map[string][2]any{"name": {before.Name, after.Name}, "locale": {before.Locale, after.Locale}, "timezone": {before.Timezone, after.Timezone},
				"country": {before.Country, after.Country}})})
	})
	if err != nil {
		return api.Me{}, err
	}
	return s.Me(ctx, p)
}

var errSupportForbidden = apperr.Forbidden("SUPPORT_SESSION", "Support sessions cannot change the account of the person signed in")

// ChangePassword verifies the current password, sets a new one and ends
// every other session in every workspace and every connected app.
func (s *Service) ChangePassword(ctx context.Context, p *principal.Principal, req api.ChangePasswordRequest) error {
	if p.Support != nil {
		return errSupportForbidden
	}
	if err := s.rateLimit(ctx, "password:"+p.ID.String(), ratelimit.PerMinute(6)); err != nil {
		return err
	}
	u, err := s.q.GetUserByID(ctx, p.ID)
	if err != nil {
		return err
	}
	if _, err := crypto.VerifyPassword(req.CurrentPassword, u.PasswordHash, s.o.Argon2); err != nil {
		return apperr.Validation("current_password", "Current password is incorrect")
	}
	if err := validatePassword("new_password", req.NewPassword, u.Email); err != nil {
		return err
	}
	hash, err := crypto.HashPassword(req.NewPassword, s.o.Argon2)
	if err != nil {
		return err
	}
	if err := s.tx(ctx, func(q *db.Queries) error {
		if err := q.UpdatePasswordHash(ctx, db.UpdatePasswordHashParams{ID: u.ID, PasswordHash: hash}); err != nil {
			return err
		}
		if err := q.InvalidatePasswordResets(ctx, u.ID); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.password_change", EntityType: "user", EntityID: uuidPtr(u.ID)})
	}); err != nil {
		return err
	}
	apps, err := s.revokeEverywhere(ctx, u.ID, uuidPtr(p.SessionID), "user")
	if err != nil {
		return err
	}
	s.notifyPasswordChanged(ctx, u, apps)
	return nil
}

// notifyPasswordChanged sends the password_changed security notice; apps is
// how many connected apps the change disconnected.
func (s *Service) notifyPasswordChanged(ctx context.Context, u db.User, apps int64) {
	ip, ua := requestOrigin(ctx)
	s.sendToUser(ctx, tenant.ID(ctx), u, templates.PasswordChanged, func(w workspace) templates.Data {
		d := templates.PasswordChangedData{Common: w.common(u.Name), ChangedAt: s.now(), AppsDisconnected: apps > 0,
			SecureURL: w.accountLink("/forgot-password")}
		if ip != nil {
			d.IP = ip.String()
		}
		if ua != nil {
			d.Device = deviceOf(*ua)
		}
		return d
	})
}

// ── Password reset ─────────────────────────────────────────────────────────

// PasswordResetEnabled reports whether e-mail delivery is configured.
func (s *Service) PasswordResetEnabled(ctx context.Context) bool { return s.mail.Enabled(ctx) }

// RequestPasswordReset e-mails a reset link for this workspace. It never
// reveals whether the address exists or belongs to the workspace; errors
// after validation are logged, not returned.
func (s *Service) RequestPasswordReset(ctx context.Context, req api.ForgotPasswordRequest) error {
	if !s.mail.Enabled(ctx) {
		return apperr.Unavailable("EMAIL_NOT_CONFIGURED", "Password reset by e-mail is not available. Ask an administrator.")
	}
	email, err := normalizeEmail("email", string(req.Email))
	if err != nil {
		return err
	}
	if ip := principal.Meta(ctx).IP; ip.IsValid() {
		if err := s.rateLimit(ctx, "reset:ip:"+ip.String(), ratelimit.PerMinute(5)); err != nil {
			return err
		}
	}
	u, err := s.q.GetUserByEmail(ctx, email)
	if isNoRows(err) || (err == nil && u.Status != "active") {
		return nil
	}
	if err != nil {
		return err
	}
	// At the shared app host the link goes to a workspace of the person's
	// (the one a workspace link names, else the last used); the password
	// is the account's, wherever it is reset.
	if onSharedHost(ctx) {
		if ctx, err = s.sharedLogin(ctx, u.ID); err != nil {
			return nil // no workspace: nothing to reset here
		}
	}
	if role, err := s.q.GetUserRole(ctx, u.ID); err != nil || role.MembershipStatus != "active" {
		if isNoRows(err) {
			return nil // not a member here: nothing to reset at this address
		}
		return err
	}
	// Silently dropped beyond the limit.
	if n, err := s.q.CountRecentPasswordResets(ctx, u.ID); err != nil || n >= maxResetsPerHour {
		return err
	}
	_, err = s.sendPasswordReset(ctx, u)
	return err
}

// sendPasswordReset creates a reset token in the connection's workspace and
// e-mails its link. It reports whether the e-mail went out.
func (s *Service) sendPasswordReset(ctx context.Context, u db.User) (bool, error) {
	token, err := crypto.NewToken(resetTokenPrefix)
	if err != nil {
		return false, err
	}
	if err := s.tx(ctx, func(q *db.Queries) error {
		if err := q.CreatePasswordReset(ctx, db.CreatePasswordResetParams{UserID: u.ID, TokenHash: crypto.HashToken(token), ExpiresAt: s.now().Add(passwordResetTTL)}); err != nil {
			return err
		}
		return audit.RecordInTenant(ctx, q, audit.Entry{Action: "user.password_reset_request", EntityType: "user", EntityID: uuidPtr(u.ID),
			Actor: &principal.Principal{Kind: principal.KindUser, ID: u.ID}})
	}); err != nil {
		return false, err
	}
	ip, _ := requestOrigin(ctx)
	return s.sendToUser(ctx, tenant.ID(ctx), u, templates.PasswordReset, func(w workspace) templates.Data {
		d := templates.PasswordResetData{Common: w.common(u.Name), ResetURL: w.accountLink("/reset-password", "token", token), ExpiresIn: passwordResetTTL}
		if ip != nil && !tenant.IsPlatform(ctx) {
			d.IP = ip.String()
		}
		return d
	}), nil
}

// SendPasswordResetIn e-mails a reset link for workspace tenantID (the
// platform admin panel's "force password reset").
func (s *Service) SendPasswordResetIn(ctx context.Context, tenantID uuid.UUID, userID uuid.UUID) (bool, error) {
	ctx = tenant.WithID(ctx, tenantID)
	u, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return false, err
	}
	return s.sendPasswordReset(ctx, u)
}

// ResetPassword sets a new password with a reset token and ends every
// session in every workspace and every connected app.
func (s *Service) ResetPassword(ctx context.Context, req api.ResetPasswordRequest) error {
	invalid := apperr.Forbidden("RESET_TOKEN_INVALID", "This reset link is invalid or has expired. Request a new one.")
	if !strings.HasPrefix(req.Token, resetTokenPrefix) {
		return invalid
	}
	var u db.User
	err := s.tx(ctx, func(q *db.Queries) error {
		userID, err := q.ConsumePasswordReset(ctx, crypto.HashToken(req.Token))
		if isNoRows(err) {
			return invalid
		}
		if err != nil {
			return err
		}
		if u, err = q.GetUserByID(ctx, userID); err != nil {
			return err
		}
		if err := validatePassword("password", req.Password, u.Email); err != nil {
			return err
		}
		hash, err := crypto.HashPassword(req.Password, s.o.Argon2)
		if err != nil {
			return err
		}
		if err := q.UpdatePasswordHash(ctx, db.UpdatePasswordHashParams{ID: u.ID, PasswordHash: hash}); err != nil {
			return err
		}
		if err := q.InvalidatePasswordResets(ctx, u.ID); err != nil {
			return err
		}
		if err := q.RecordLoginSuccess(ctx, u.ID); err != nil { // clears a lockout
			return err
		}
		// Following the link proves the address too (an unverified
		// sign-up that forgot its password).
		if _, err := q.MarkEmailVerified(ctx, u.ID); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.password_reset", EntityType: "user", EntityID: uuidPtr(u.ID),
			Actor: &principal.Principal{Kind: principal.KindUser, ID: u.ID}})
	})
	if err != nil {
		return err
	}
	apps, err := s.revokeEverywhere(ctx, u.ID, nil, "user")
	if err != nil {
		return err
	}
	s.notifyPasswordChanged(ctx, u, apps)
	// Every device was forgotten; the link proves the mailbox to this one.
	s.recognizeBrowser(ctx, u.ID)
	return nil
}

// diff keeps only changed fields as [old, new].
func diff(fields map[string][2]any) map[string]any {
	out := map[string]any{}
	for k, v := range fields {
		if v[0] != v[1] {
			out[k] = []any{v[0], v[1]}
		}
	}
	return out
}
