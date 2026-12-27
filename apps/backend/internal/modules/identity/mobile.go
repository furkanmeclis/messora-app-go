package identity

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/google/uuid"
	goredis "github.com/redis/go-redis/v9"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── The mobile app's sign-in (docs/MOBILE.md) ──────────────────────────────
//
// The panel signs in through its BFF; the app talks to the API directly,
// with its own operations (/mobile/auth/…). The rules are the panel's:
// checkPassword (rate limits, lockout), the second factor, the new-device
// login_alert, the workspace choice of the shared app host and the
// web's account linking for Google.
//
// A signed-in device holds a session (user_sessions with device_id) of one
// workspace: a one-hour access token (msa_, the session's token hash,
// replaced at every refresh) and a single-use refresh token (msf_, rotated;
// a used one presented again ends the session). Revoking the session or
// the device from the web ends the app at once.

// Token prefixes of the mobile app.
const (
	MobileAccessPrefix  = "msa_"
	mobileRefreshPrefix = "msf_"
	mobileNoncePrefix   = "msn_"
)

// Mobile token lifetimes.
const (
	mobileAccessTTL  = time.Hour
	mobileRefreshTTL = 30 * 24 * time.Hour
	mobileNonceTTL   = 10 * time.Minute
	// mobileRefreshGrace is how long the refresh token just used may be
	// presented again by the same installation and get the same new pair
	// (two requests that raced, a response lost on a flaky network)
	// instead of ending the session. Beyond it, reuse ends the session.
	mobileRefreshGrace = 10 * time.Second
)

var (
	errRefreshInvalid = apperr.Unauthorized("REFRESH_INVALID", "Your session has ended. Sign in again.")
	errNotMobile      = apperr.Forbidden("MOBILE_SESSION_REQUIRED", "This operation is for the mobile app's sessions.")
	errNonceInvalid   = apperr.Unauthorized("OAUTH_NONCE_INVALID", "This sign-in attempt expired. Start again.")
	pushTokenPattern  = regexp.MustCompile(`^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{10,180}\]$`)
)

// mobileDevice is the device of a sign-in, from the request.
type mobileDevice struct {
	InstallationID, Platform, Name, OSVersion, AppVersion, Locale string
}

func deviceFrom(in api.MobileDeviceInput) mobileDevice {
	d := mobileDevice{InstallationID: in.InstallationId, Platform: string(in.Platform)}
	if in.Name != nil {
		d.Name = clip(*in.Name, 100)
	}
	if in.OsVersion != nil {
		d.OSVersion = clip(*in.OsVersion, 40)
	}
	if in.AppVersion != nil {
		d.AppVersion = clip(*in.AppVersion, 40)
	}
	if in.Locale != nil {
		d.Locale = clip(*in.Locale, 20)
	}
	return d
}

func (d mobileDevice) label() string {
	label := "Messora app"
	switch d.Platform {
	case "ios":
		label += " · iOS"
	case "android":
		label += " · Android"
	}
	if d.Name != "" {
		label += " · " + d.Name
	}
	return label
}

func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

// refreshToken builds a refresh token that names its tenant, so the shared
// app host finds it under that tenant's row-level security.
func refreshToken(tenantID uuid.UUID) (string, error) {
	return crypto.NewToken(mobileRefreshPrefix + strings.ReplaceAll(tenantID.String(), "-", "") + "_")
}

// refreshTenant reads the tenant a refresh token names.
func refreshTenant(token string) (uuid.UUID, bool) {
	rest, ok := strings.CutPrefix(token, mobileRefreshPrefix)
	if !ok || len(rest) < 34 || rest[32] != '_' {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(rest[:32])
	return id, err == nil && id != uuid.Nil
}

// MobileCapabilities answers what the app may offer at this address.
func (s *Service) MobileCapabilities(ctx context.Context) (api.MobileAuthCapabilities, error) {
	out := api.MobileAuthCapabilities{PasswordReset: s.PasswordResetEnabled(ctx)}
	if g, ok := s.mobileGoogle(ctx); ok {
		out.Google.Enabled = true
		id := g.ClientID
		out.Google.WebClientId = &id
		android, ios := len(g.AndroidClientIDs) > 0, len(g.IOSClientIDs) > 0
		out.Google.Android, out.Google.Ios = &android, &ios
	}
	out.Passkeys = s.AppPasskeys(ctx)
	_, apple := s.mobileApple(ctx)
	out.Apple = &struct {
		Enabled bool `json:"enabled"`
	}{apple}
	if id, ok := tenant.FromCtx(ctx); ok && tenant.HostKindOf(ctx) == tenant.HostTenant {
		w, err := s.mobileWorkspace(ctx, id)
		if err != nil {
			return out, err
		}
		out.Workspace = &w
	}
	return out, nil
}

func (s *Service) mobileWorkspace(ctx context.Context, id uuid.UUID) (api.MobileWorkspace, error) {
	w, err := s.workspaceOf(ctx, id)
	if err != nil {
		return api.MobileWorkspace{}, err
	}
	out := api.MobileWorkspace{Id: id, Slug: w.Slug, Name: w.Name, Url: w.URL}
	if w.LogoURL != "" {
		logo := w.LogoURL
		out.LogoUrl = &logo
	}
	return out, nil
}

// mobileMethod is how the first factor of an app sign-in was shown.
type mobileMethod struct {
	password bool
	// passkey: both factors at once.
	passkey bool
	// knowsCode: the app version has the e-mail code step.
	knowsCode bool
}

var (
	mobileExternal = mobileMethod{} // Google or Apple
	mobilePasskey  = mobileMethod{passkey: true}
)

// MobileLogin signs the app in with e-mail and password. supports lists the
// sign-in steps the app version knows (its X-App-Supports header).
func (s *Service) MobileLogin(ctx context.Context, req api.MobileLoginRequest, supports string) (api.MobileLoginResult, error) {
	u, err := s.checkPassword(ctx, string(req.Email), req.Password)
	if err != nil {
		return api.MobileLoginResult{}, err
	}
	knows := slices.ContainsFunc(strings.Split(supports, ","), func(v string) bool { return strings.TrimSpace(v) == emailCodeStep })
	return s.mobileSignIn(ctx, u, req.Workspace, deviceFrom(req.Device), mobileMethod{password: true, knowsCode: knows})
}

// mobileSignIn continues a sign-in whose first factor passed: the
// workspace (the shared host's choice, or the address's own), the account
// checks, then the second factor, the code sent by e-mail or a session.
func (s *Service) mobileSignIn(ctx context.Context, u db.User, workspace *uuid.UUID, dev mobileDevice, how mobileMethod) (api.MobileLoginResult, error) {
	if onSharedHost(ctx) {
		prefer := uuid.Nil
		if workspace != nil {
			prefer = *workspace
		}
		id, ok, err := s.signInTenant(ctx, u.ID, prefer)
		if err != nil {
			return api.MobileLoginResult{}, err
		}
		if !ok {
			return api.MobileLoginResult{}, errInvalidCredentials
		}
		ctx = tenant.Enter(ctx, id)
	}
	role, err := s.q.GetUserRole(ctx, u.ID)
	if isNoRows(err) {
		return api.MobileLoginResult{}, errInvalidCredentials
	}
	if err != nil {
		return api.MobileLoginResult{}, err
	}
	switch {
	case role.MembershipStatus != "active":
		return api.MobileLoginResult{}, errInvalidCredentials
	case u.EmailVerifiedAt == nil:
		return api.MobileLoginResult{}, errNotVerified
	case u.PasswordResetRequired:
		return api.MobileLoginResult{}, errResetRequired
	}
	if u.TotpConfirmedAt != nil && !how.passkey {
		scope := scopeOf(ctx)
		if onSharedHost(ctx) {
			scope = sharedMFAScope
		}
		token, err := s.newMFAChallenge(ctx, u.ID, scope)
		if err != nil {
			return api.MobileLoginResult{}, err
		}
		return api.MobileLoginResult{Status: api.MobileLoginResultStatusMfaRequired, MfaToken: &token}, nil
	}
	proof := signInProof{device: dev.recognition(), proven: !how.password}
	if how.password {
		proof = passwordProof(u, proof.device)
		need, err := s.needsEmailCode(ctx, u, proof.device)
		if err != nil {
			return api.MobileLoginResult{}, err
		}
		if need && how.knowsCode {
			ch, err := s.startEmailCode(ctx, u, proof.device)
			if err != nil {
				return api.MobileLoginResult{}, err
			}
			return api.MobileLoginResult{Status: api.MobileLoginResultStatusEmailCodeRequired, EmailCode: &ch}, nil
		}
		if need {
			pol, err := s.signInPolicy(ctx)
			if err != nil {
				return api.MobileLoginResult{}, err
			}
			if ok, err := s.olderAppAllowed(ctx, pol, dev.Platform); err != nil {
				return api.MobileLoginResult{}, err
			} else if !ok {
				return api.MobileLoginResult{}, updateRequired(dev.Locale)
			}
			proof.note = "older_app"
		}
	}
	sess, err := s.mobileSession(ctx, u, dev, proof)
	if err != nil {
		return api.MobileLoginResult{}, err
	}
	return api.MobileLoginResult{Status: api.MobileLoginResultStatusAuthenticated, Session: &sess}, nil
}

// MobileLoginMFA completes a mobile sign-in with the second factor.
func (s *Service) MobileLoginMFA(ctx context.Context, req api.MobileLoginMfaRequest) (api.MobileSession, error) {
	mreq := api.LoginMfaRequest{MfaToken: req.MfaToken, Code: req.Code, RecoveryCode: req.RecoveryCode}
	dev := deviceFrom(req.Device)
	if onSharedHost(ctx) {
		u, ch, err := s.passMFAChallenge(ctx, sharedMFAScope, mreq)
		if err != nil {
			return api.MobileSession{}, err
		}
		if ch.TenantID == uuid.Nil {
			return api.MobileSession{}, errMFAExpired
		}
		ctx = tenant.Enter(ctx, ch.TenantID)
		if role, err := s.q.GetUserRole(ctx, u.ID); err != nil || role.MembershipStatus != "active" {
			return api.MobileSession{}, errMFAExpired
		}
		return s.mobileSession(ctx, u, dev, signInProof{device: dev.recognition(), proven: true})
	}
	u, err := s.passMFA(ctx, scopeOf(ctx), mreq)
	if err != nil {
		return api.MobileSession{}, err
	}
	return s.mobileSession(ctx, u, dev, signInProof{device: dev.recognition(), proven: true})
}

// mobileSession opens a device session of u in ctx's workspace and sends
// the new-device notice afterwards.
func (s *Service) mobileSession(ctx context.Context, u db.User, dev mobileDevice, proof signInProof) (api.MobileSession, error) {
	var (
		access, refresh string
		sess            db.UserSession
		refreshExp      time.Time
		alert           *newSignIn
	)
	st, err := s.settings.Get(ctx)
	if err != nil {
		return api.MobileSession{}, err
	}
	proof = s.loadProof(ctx, proof)
	err = s.tx(ctx, func(q *db.Queries) error {
		u, err := signInAccount(ctx, q, u.ID)
		if err != nil {
			return err
		}
		if proof.check != nil {
			if err := proof.check(u); err != nil {
				return err
			}
		}
		seen, err := q.CountSessionsFrom(ctx, db.CountSessionsFromParams{UserID: u.ID})
		if err != nil {
			return err
		}
		d, err := q.UpsertMobileDevice(ctx, db.UpsertMobileDeviceParams{UserID: u.ID, InstallationID: dev.InstallationID, Platform: dev.Platform,
			Name: dev.Name, OsVersion: dev.OSVersion, AppVersion: dev.AppVersion, Locale: dev.Locale})
		if err != nil {
			return err
		}
		// A device the account never used here gets the notice (not the
		// very first sign-in), whatever the address: phones change it often.
		if d.Inserted && seen.Total > 0 {
			ip, _ := requestOrigin(ctx)
			alert = &newSignIn{user: u, at: s.now(), ua: dev.label(), ip: "-"}
			if ip != nil {
				alert.ip = ip.String()
			}
		}
		if access, err = crypto.NewToken(MobileAccessPrefix); err != nil {
			return err
		}
		ip, ua := requestOrigin(ctx)
		now := s.now()
		accessExp := now.Add(mobileAccessTTL)
		sess, err = q.CreateMobileSession(ctx, db.CreateMobileSessionParams{UserID: u.ID, TokenHash: crypto.HashToken(access), Ip: ip, UserAgent: ua,
			ExpiresAt: now.Add(time.Duration(st.SessionLifetimeDays) * 24 * time.Hour), DeviceID: &d.ID, AccessExpiresAt: &accessExp})
		if err != nil {
			return err
		}
		if refresh, refreshExp, err = s.issueRefresh(ctx, q, sess); err != nil {
			return err
		}
		if err := q.RecordLoginSuccess(ctx, u.ID); err != nil {
			return err
		}
		if err := s.recordDevice(ctx, q, u.ID, proof, sess.ID); err != nil {
			return err
		}
		changes := map[string]any{"session_id": sess.ID, "device_id": d.ID, "client": "mobile", "platform": dev.Platform}
		if proof.note != "" {
			changes["new_device"] = proof.note
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.login", EntityType: "user", EntityID: uuidPtr(u.ID),
			Actor:   &principal.Principal{Kind: principal.KindUser, ID: u.ID, Name: u.Name},
			Changes: changes})
	})
	if err != nil {
		return api.MobileSession{}, err
	}
	s.alertNewSignIn(ctx, alert)
	s.signedIn(ctx, u.ID)
	return s.mobileView(ctx, u.ID, sess, access, refresh, refreshExp)
}

// issueRefresh stores a new refresh token of sess: 30 days, never past the
// session's end.
func (s *Service) issueRefresh(ctx context.Context, q *db.Queries, sess db.UserSession) (string, time.Time, error) {
	token, err := refreshToken(tenant.ID(ctx))
	if err != nil {
		return "", time.Time{}, err
	}
	exp := s.now().Add(mobileRefreshTTL)
	if sess.ExpiresAt.Before(exp) {
		exp = sess.ExpiresAt
	}
	if _, err := q.CreateMobileRefreshToken(ctx, db.CreateMobileRefreshTokenParams{SessionID: sess.ID, TokenHash: crypto.HashToken(token), ExpiresAt: exp}); err != nil {
		return "", time.Time{}, err
	}
	return token, exp, nil
}

// mobileView is the app's answer: tokens, the person, the workspace and
// the workspaces they may switch to.
func (s *Service) mobileView(ctx context.Context, userID uuid.UUID, sess db.UserSession, access, refresh string, refreshExp time.Time) (api.MobileSession, error) {
	u, err := s.q.GetUserByID(ctx, userID)
	if err != nil {
		return api.MobileSession{}, err
	}
	view, err := s.userView(ctx, s.q, u)
	if err != nil {
		return api.MobileSession{}, err
	}
	w, err := s.mobileWorkspace(ctx, tenant.ID(ctx))
	if err != nil {
		return api.MobileSession{}, err
	}
	ms, err := s.ListMemberships(ctx, &principal.Principal{Kind: principal.KindUser, ID: userID, TenantID: tenant.ID(ctx)})
	if err != nil {
		return api.MobileSession{}, err
	}
	out := api.MobileSession{AccessToken: access, RefreshToken: refresh, RefreshExpiresAt: refreshExp, SessionExpiresAt: sess.ExpiresAt,
		SessionId: sess.ID, User: view, Workspace: w, Workspaces: ms}
	if sess.AccessExpiresAt != nil {
		out.AccessExpiresAt = *sess.AccessExpiresAt
	}
	if sess.DeviceID != nil {
		out.DeviceId = *sess.DeviceID
	}
	return out, nil
}

// RefreshMobile rotates a device session's tokens. A refresh token works
// once; a used one, or one presented by another installation, ends the
// session and every token of it.
func (s *Service) RefreshMobile(ctx context.Context, req api.MobileRefreshRequest) (api.MobileSession, error) {
	tid, ok := refreshTenant(req.RefreshToken)
	if !ok {
		return api.MobileSession{}, errRefreshInvalid
	}
	// At a workspace's own address only that workspace's tokens.
	if id, has := tenant.FromCtx(ctx); has && !onSharedHost(ctx) && id != tid {
		return api.MobileSession{}, errRefreshInvalid
	}
	if !onSharedHost(ctx) {
		if _, has := tenant.FromCtx(ctx); !has {
			return api.MobileSession{}, errRefreshInvalid
		}
	}
	ctx = tenant.Enter(ctx, tid)
	if err := s.rateLimit(ctx, "mobile-refresh:"+fmt.Sprintf("%x", crypto.HashToken(req.RefreshToken))[:16], ratelimit.PerMinute(10)); err != nil {
		return api.MobileSession{}, err
	}
	var (
		sess       db.UserSession
		access     string
		refresh    string
		refreshExp time.Time
		// reused: the refresh ended the session (committed, then refused).
		reused bool
	)
	err := s.tx(ctx, func(q *db.Queries) error {
		row, err := q.GetMobileRefreshTokenForUpdate(ctx, crypto.HashToken(req.RefreshToken))
		if isNoRows(err) {
			return errRefreshInvalid
		}
		if err != nil {
			return err
		}
		now := s.now()
		if row.SessionRevokedAt != nil || !now.Before(row.SessionExpiresAt) || !now.Before(row.ExpiresAt) {
			return errRefreshInvalid
		}
		if row.UsedAt != nil && row.InstallationID == req.InstallationId && now.Sub(*row.UsedAt) <= mobileRefreshGrace {
			g, ok, err := s.refreshGrace(ctx, q, req.RefreshToken)
			if err != nil {
				return err
			}
			if ok {
				sess, access, refresh, refreshExp = g.session, g.Access, g.Refresh, g.RefreshExpiresAt
				return nil
			}
		}
		if row.UsedAt != nil || row.InstallationID != req.InstallationId {
			reason := "reused"
			if row.UsedAt == nil {
				reason = "other_installation"
			}
			if _, err := q.RevokeSessionByID(ctx, row.SessionID); err != nil {
				return err
			}
			if err := audit.Record(ctx, q, audit.Entry{Action: "user.mobile_refresh_reuse", EntityType: "user", EntityID: uuidPtr(row.UserID),
				Actor:   &principal.Principal{Kind: principal.KindUser, ID: row.UserID},
				Changes: map[string]any{"session_id": row.SessionID, "device_id": row.DeviceID, "reason": reason}}); err != nil {
				return err
			}
			reused = true
			return nil
		}
		u, err := q.GetUserByID(ctx, row.UserID)
		if err != nil {
			return err
		}
		role, err := q.GetUserRole(ctx, row.UserID)
		if err != nil || u.Status != "active" || role.MembershipStatus != "active" {
			return errRefreshInvalid
		}
		if err := q.MarkMobileRefreshTokenUsed(ctx, row.ID); err != nil {
			return err
		}
		if access, err = crypto.NewToken(MobileAccessPrefix); err != nil {
			return err
		}
		ip, _ := requestOrigin(ctx)
		accessExp := now.Add(mobileAccessTTL)
		sess, err = q.RotateMobileAccessToken(ctx, db.RotateMobileAccessTokenParams{TokenHash: crypto.HashToken(access), AccessExpiresAt: &accessExp, Ip: ip, ID: row.SessionID})
		if isNoRows(err) {
			return errRefreshInvalid
		}
		if err != nil {
			return err
		}
		if err := q.TouchMobileDevice(ctx, row.DeviceID); err != nil {
			return err
		}
		if refresh, refreshExp, err = s.issueRefresh(ctx, q, sess); err != nil {
			return err
		}
		// Before the commit: a concurrent refresh with the same token
		// waits on the row lock and finds the pair once this commits.
		return s.keepRefreshGrace(ctx, req.RefreshToken, refreshGrace{SessionID: sess.ID, Access: access, Refresh: refresh, RefreshExpiresAt: refreshExp})
	})
	switch {
	case err != nil:
		return api.MobileSession{}, err
	case reused:
		s.o.Logger.WarnContext(ctx, "mobile refresh token reused; session ended")
		return api.MobileSession{}, errRefreshInvalid
	}
	return s.mobileView(ctx, sess.UserID, sess, access, refresh, refreshExp)
}

// refreshGrace is the pair a refresh handed out, kept sealed in Redis for
// mobileRefreshGrace under the hash of the refresh token it used.
type refreshGrace struct {
	SessionID        uuid.UUID `json:"session_id"`
	Access           string    `json:"access"`
	Refresh          string    `json:"refresh"`
	RefreshExpiresAt time.Time `json:"refresh_expires_at"`
	session          db.UserSession
}

const refreshGraceAD = "identity.mobile_refresh_grace"

func refreshGraceKey(used string) string {
	return tenant.GlobalRedisKey(fmt.Sprintf("mobile-refresh-grace:%x", crypto.HashToken(used)))
}

func (s *Service) keepRefreshGrace(ctx context.Context, used string, g refreshGrace) error {
	if s.sealer == nil {
		return nil
	}
	b, err := json.Marshal(g)
	if err != nil {
		return err
	}
	sealed, err := s.sealer.Seal(b, refreshGraceAD)
	if err != nil {
		return err
	}
	return s.rdb.Set(ctx, refreshGraceKey(used), sealed, mobileRefreshGrace).Err()
}

// refreshGrace finds the pair the refresh with token used handed out a
// moment ago; ok only while that pair is still the session's current one
// (its refresh token unused, its access token the session's).
func (s *Service) refreshGrace(ctx context.Context, q *db.Queries, used string) (refreshGrace, bool, error) {
	if s.sealer == nil {
		return refreshGrace{}, false, nil
	}
	raw, err := s.rdb.Get(ctx, refreshGraceKey(used)).Bytes()
	if errors.Is(err, goredis.Nil) {
		return refreshGrace{}, false, nil
	}
	if err != nil {
		return refreshGrace{}, false, err
	}
	b, err := s.sealer.Open(raw, refreshGraceAD)
	if err != nil {
		return refreshGrace{}, false, nil
	}
	var g refreshGrace
	if err := json.Unmarshal(b, &g); err != nil {
		return refreshGrace{}, false, nil
	}
	next, err := q.GetMobileRefreshTokenForUpdate(ctx, crypto.HashToken(g.Refresh))
	if isNoRows(err) {
		return refreshGrace{}, false, nil
	}
	if err != nil {
		return refreshGrace{}, false, err
	}
	if next.UsedAt != nil || next.SessionID != g.SessionID {
		return refreshGrace{}, false, nil
	}
	sess, err := q.GetMobileSession(ctx, g.SessionID)
	if isNoRows(err) {
		return refreshGrace{}, false, nil
	}
	if err != nil {
		return refreshGrace{}, false, err
	}
	if sess.RevokedAt != nil || !bytes.Equal(sess.TokenHash, crypto.HashToken(g.Access)) {
		return refreshGrace{}, false, nil
	}
	g.session = sess
	return g, true, nil
}

// SwitchMobileWorkspace opens a session of another workspace of the person
// for the same device; the current session stays.
func (s *Service) SwitchMobileWorkspace(ctx context.Context, p *principal.Principal, target uuid.UUID) (api.MobileSession, error) {
	if !p.Mobile() {
		return api.MobileSession{}, errNotMobile
	}
	cur, err := s.q.GetMobileDevice(ctx, p.DeviceID)
	if err != nil {
		return api.MobileSession{}, errInvalidSession
	}
	var m db.GetMembershipInRow
	err = s.platformTx(ctx, func(q *db.Queries) error {
		var err error
		m, err = q.GetMembershipIn(tenant.Platform(ctx), db.GetMembershipInParams{TenantID: target, UserID: p.ID})
		return err
	})
	switch {
	case isNoRows(err):
		return api.MobileSession{}, apperr.Forbidden("FORBIDDEN", "You are not a member of this workspace")
	case err != nil:
		return api.MobileSession{}, err
	case m.Status != "active":
		return api.MobileSession{}, apperr.Forbidden("ACCOUNT_DISABLED", "Your access to this workspace was disabled")
	case m.TenantStatus != tenant.StatusActive:
		return api.MobileSession{}, apperr.Forbidden("TENANT_SUSPENDED", "This workspace is suspended")
	}
	tctx := tenant.Enter(ctx, target)
	u, err := s.q.GetUserByID(tctx, p.ID)
	if err != nil || u.Status != "active" {
		return api.MobileSession{}, errInvalidSession
	}
	if st, err := s.settings.Get(tctx); err == nil && mfaPending(st, m.RoleKey, u) {
		return api.MobileSession{}, apperr.Forbidden("MFA_SETUP_REQUIRED", "Set up two-factor authentication to continue")
	}
	if err := s.tx(ctx, func(q *db.Queries) error {
		return audit.Record(ctx, q, audit.Entry{Action: "user.workspace_switch", EntityType: "user", EntityID: uuidPtr(p.ID),
			Changes: map[string]any{"to_tenant": target, "client": "mobile"}})
	}); err != nil {
		return api.MobileSession{}, err
	}
	dev := mobileDevice{InstallationID: cur.InstallationID, Platform: cur.Platform, Name: cur.Name,
		OSVersion: cur.OsVersion, AppVersion: cur.AppVersion, Locale: cur.Locale}
	return s.mobileSession(tctx, u, dev, signInProof{device: dev.recognition()})
}

// ── Devices ────────────────────────────────────────────────────────────────

func toAPIMobileDevice(d db.MobileDevice, current uuid.UUID) api.MobileDevice {
	return api.MobileDevice{Id: d.ID, Platform: api.MobilePlatform(d.Platform), Name: d.Name, OsVersion: d.OsVersion, AppVersion: d.AppVersion,
		Locale: d.Locale, Push: d.PushToken != nil, WidgetsEnabled: d.WidgetsEnabled, CreatedAt: d.CreatedAt, LastSeenAt: d.LastSeenAt, Current: d.ID == current}
}

var errDeviceNotFound = apperr.NotFound("Device not found")

// MobileDevice returns the device of the calling mobile session.
func (s *Service) MobileDevice(ctx context.Context, p *principal.Principal) (api.MobileDevice, error) {
	if !p.Mobile() {
		return api.MobileDevice{}, errNotMobile
	}
	d, err := s.q.GetMobileDevice(ctx, p.DeviceID)
	if err != nil || d.UserID != p.ID {
		return api.MobileDevice{}, errDeviceNotFound
	}
	return toAPIMobileDevice(d, p.DeviceID), nil
}

// UpdateMobileDevice stores the calling device's push token and details.
// push_token is always sent: null turns push off.
func (s *Service) UpdateMobileDevice(ctx context.Context, p *principal.Principal, in api.MobileDeviceUpdate) (api.MobileDevice, error) {
	if !p.Mobile() {
		return api.MobileDevice{}, errNotMobile
	}
	var token *string
	if in.PushToken != nil && strings.TrimSpace(*in.PushToken) != "" {
		t := strings.TrimSpace(*in.PushToken)
		if !pushTokenPattern.MatchString(t) {
			return api.MobileDevice{}, apperr.Validation("push_token", "Not an Expo push token (ExponentPushToken[…]).")
		}
		token = &t
	}
	opt := func(v *string, n int) *string {
		if v == nil {
			return nil
		}
		c := clip(*v, n)
		return &c
	}
	var d db.MobileDevice
	err := s.tx(ctx, func(q *db.Queries) error {
		var err error
		d, err = q.UpdateMobileDevice(ctx, db.UpdateMobileDeviceParams{SetPushToken: true, PushToken: token, Name: opt(in.Name, 100),
			OsVersion: opt(in.OsVersion, 40), AppVersion: opt(in.AppVersion, 40), Locale: opt(in.Locale, 20), WidgetsEnabled: in.WidgetsEnabled, ID: p.DeviceID, UserID: p.ID})
		if isNoRows(err) {
			return errDeviceNotFound
		}
		if err != nil || token == nil {
			return err
		}
		return q.ClearPushTokenElsewhere(ctx, db.ClearPushTokenElsewhereParams{PushToken: token, ID: d.ID})
	})
	if err != nil {
		return api.MobileDevice{}, err
	}
	return toAPIMobileDevice(d, p.DeviceID), nil
}

// ListMobileDevices lists the person's signed-in devices in this workspace.
func (s *Service) ListMobileDevices(ctx context.Context, p *principal.Principal) ([]api.MobileDevice, error) {
	rows, err := s.q.ListMobileDevices(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	out := make([]api.MobileDevice, 0, len(rows))
	for _, d := range rows {
		out = append(out, toAPIMobileDevice(d, p.DeviceID))
	}
	return out, nil
}

// RevokeMobileDevice signs a device out and forgets it: its sessions and
// refresh tokens go with it, and it gets no more push.
func (s *Service) RevokeMobileDevice(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	if p.Support != nil {
		return errSupportForbidden
	}
	return s.tx(ctx, func(q *db.Queries) error {
		d, err := q.GetMobileDevice(ctx, id)
		if err != nil && !isNoRows(err) {
			return err
		}
		n, err := q.DeleteMobileDevice(ctx, db.DeleteMobileDeviceParams{ID: id, UserID: p.ID})
		if err != nil {
			return err
		}
		if n == 0 {
			return errDeviceNotFound
		}
		if err := s.forgetInstallation(ctx, q, p.ID, d.InstallationID); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.device_revoke", EntityType: "user", EntityID: uuidPtr(p.ID),
			Changes: map[string]any{"device_id": id}})
	})
}

// sessionDevice is the device of a session for the sessions list.
func (s *Service) sessionDevice(ctx context.Context, id *uuid.UUID) *api.SessionDevice {
	if id == nil {
		return nil
	}
	d, err := s.q.GetMobileDevice(ctx, *id)
	if err != nil {
		return nil
	}
	return &api.SessionDevice{Id: d.ID, Platform: api.MobilePlatform(d.Platform), Name: d.Name, AppVersion: d.AppVersion}
}

// ── Google (native) ────────────────────────────────────────────────────────

// mobileGoogle returns the Google provider when the app may use it: on
// with an Android or iOS client ID.
func (s *Service) mobileGoogle(ctx context.Context) (oauthProviderConfig, bool) {
	c, ok := s.oauthConfig(ctx).on(ProviderGoogle)
	return c, ok && len(c.AndroidClientIDs)+len(c.IOSClientIDs) > 0
}

func mobileNonceKey(provider, nonce string) string {
	// The provider is part of the key: a nonce counts for its own only.
	return tenant.GlobalRedisKey(fmt.Sprintf("mobile-nonce:%x", crypto.HashToken(provider+":"+nonce)))
}

// newMobileNonce hands out a one-time nonce for provider's native sign-in.
func (s *Service) newMobileNonce(ctx context.Context, provider string) (string, time.Time, error) {
	if ip := principal.Meta(ctx).IP; ip.IsValid() {
		if err := s.rateLimit(ctx, "oauth:ip:"+ip.String(), ratelimit.PerMinute(20)); err != nil {
			return "", time.Time{}, err
		}
	}
	nonce, err := crypto.NewToken(mobileNoncePrefix)
	if err != nil {
		return "", time.Time{}, err
	}
	if err := s.rdb.Set(ctx, mobileNonceKey(provider, nonce), "1", mobileNonceTTL).Err(); err != nil {
		return "", time.Time{}, err
	}
	return nonce, s.now().Add(mobileNonceTTL), nil
}

// useMobileNonce consumes a nonce of provider (single use, whatever the
// sign-in's outcome).
func (s *Service) useMobileNonce(ctx context.Context, provider, nonce string) error {
	if !strings.HasPrefix(nonce, mobileNoncePrefix) {
		return errNonceInvalid
	}
	n, err := s.rdb.Del(ctx, mobileNonceKey(provider, nonce)).Result()
	if err != nil {
		return err
	}
	if n == 0 {
		return errNonceInvalid
	}
	return nil
}

// NewMobileGoogleNonce hands out a one-time nonce for Google's native
// sign-in.
func (s *Service) NewMobileGoogleNonce(ctx context.Context) (api.MobileGoogleNonce, error) {
	if _, ok := s.mobileGoogle(ctx); !ok {
		return api.MobileGoogleNonce{}, errOAuthDisabled
	}
	nonce, exp, err := s.newMobileNonce(ctx, ProviderGoogle)
	return api.MobileGoogleNonce{Nonce: nonce, ExpiresAt: exp}, err
}

// MobileGoogleLogin signs the app in with a Google ID token.
func (s *Service) MobileGoogleLogin(ctx context.Context, req api.MobileGoogleLoginRequest) (api.MobileLoginResult, error) {
	c, ok := s.mobileGoogle(ctx)
	if !ok {
		return api.MobileLoginResult{}, errOAuthDisabled
	}
	if err := s.useMobileNonce(ctx, ProviderGoogle, req.Nonce); err != nil {
		return api.MobileLoginResult{}, err
	}
	ident, err := s.verifyMobileGoogle(ctx, c, req.IdToken, req.Nonce)
	if err != nil {
		return api.MobileLoginResult{}, err
	}
	u, err := s.mobileOAuthAccount(ctx, ident, req.Workspace)
	if err != nil {
		return api.MobileLoginResult{}, err
	}
	return s.mobileSignIn(ctx, u, req.Workspace, deviceFrom(req.Device), mobileExternal)
}

// verifyMobileGoogle checks the ID token's signature and issuer (Google's
// keys), its audience (an Android or iOS client ID, or the web client ID
// with one of them as the authorized party) and nonce.
func (s *Service) verifyMobileGoogle(ctx context.Context, c oauthProviderConfig, raw, nonce string) (externalIdentity, error) {
	p, err := s.googleProvider(ctx)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "discover the Google OpenID configuration", "err", err)
		return externalIdentity{}, errOAuthFailed
	}
	_, client := s.oauthHTTP()
	idt, err := p.VerifierContext(oidc.ClientContext(context.WithoutCancel(ctx), client), &oidc.Config{SkipClientIDCheck: true}).Verify(ctx, raw)
	if err != nil {
		s.o.Logger.InfoContext(ctx, "Google ID token rejected", "err", err)
		return externalIdentity{}, errOAuthFailed
	}
	var claims struct {
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
		Name          string `json:"name"`
		AZP           string `json:"azp"`
	}
	if err := idt.Claims(&claims); err != nil {
		return externalIdentity{}, errOAuthFailed
	}
	mobile := append(slices.Clone(c.AndroidClientIDs), c.IOSClientIDs...)
	audOK := slices.ContainsFunc(idt.Audience, func(a string) bool { return slices.Contains(mobile, a) })
	if !audOK && slices.Contains(idt.Audience, c.ClientID) && slices.Contains(mobile, claims.AZP) {
		audOK = true
	}
	if !audOK || idt.Nonce != nonce {
		s.o.Logger.InfoContext(ctx, "Google ID token for another client or nonce", "aud", idt.Audience)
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

// mobileOAuthAccount finds (or links, by verified address on both sides)
// the account of a provider identity, with the web's rules. Sign-up stays on
// the web: without an account the answer is OAUTH_NO_ACCOUNT.
func (s *Service) mobileOAuthAccount(ctx context.Context, ident externalIdentity, workspace *uuid.UUID) (db.User, error) {
	row, err := s.q.GetIdentity(ctx, db.GetIdentityParams{Provider: ident.Provider, Subject: ident.Subject})
	var u db.User
	linked := false
	switch {
	case err == nil:
		if u, err = s.q.GetUserByID(ctx, row.UserID); err != nil {
			return db.User{}, err
		}
		if u.MfaSetupRequiredAt != nil {
			return db.User{}, errPasswordFirst
		}
	case !isNoRows(err):
		return db.User{}, err
	default:
		u, err = s.q.GetUserByEmail(ctx, ident.Email)
		if isNoRows(err) {
			return db.User{}, noAccount(ident)
		}
		if err != nil {
			return db.User{}, err
		}
		if u.EmailVerifiedAt == nil {
			return db.User{}, errOAuthAccountNew
		}
		if u.MfaSetupRequiredAt != nil {
			return db.User{}, errPasswordFirst
		}
		if row, err = s.q.CreateIdentity(ctx, db.CreateIdentityParams{UserID: u.ID, Provider: ident.Provider, Subject: ident.Subject, Email: ident.Email, PrivateEmail: ident.PrivateEmail}); err != nil {
			if strings.Contains(err.Error(), "user_identities_user_id_provider_key") {
				return db.User{}, errOAuthLinked
			}
			return db.User{}, err
		}
		linked = true
	}
	if u.Status != "active" {
		return db.User{}, errInvalidCredentials
	}
	if err := s.q.TouchIdentity(ctx, db.TouchIdentityParams{ID: row.ID, Email: ident.Email, PrivateEmail: ident.PrivateEmail}); err != nil {
		return db.User{}, err
	}
	if err := s.keepIdentityToken(ctx, s.q, row.ID, ident); err != nil {
		return db.User{}, err
	}
	if linked {
		s.recordMobileLink(ctx, u, ident, workspace)
	}
	return u, nil
}

// recordMobileLink audits a link made by a mobile sign-in and tells the
// person, in the workspace the sign-in opens.
func (s *Service) recordMobileLink(ctx context.Context, u db.User, ident externalIdentity, workspace *uuid.UUID) {
	id, ok := tenant.FromCtx(ctx)
	if onSharedHost(ctx) {
		prefer := uuid.Nil
		if workspace != nil {
			prefer = *workspace
		}
		var err error
		if id, ok, err = s.signInTenant(ctx, u.ID, prefer); err != nil {
			s.o.Logger.WarnContext(ctx, "workspace of a mobile identity link", "err", err)
		}
	}
	if !ok {
		return
	}
	tctx := tenant.Enter(ctx, id)
	if err := s.tx(tctx, func(q *db.Queries) error {
		return audit.Record(tctx, q, audit.Entry{Action: "user.identity_link", EntityType: "user", EntityID: uuidPtr(u.ID),
			Actor:   &principal.Principal{Kind: principal.KindUser, ID: u.ID, Name: u.Name, Email: u.Email},
			Changes: map[string]any{"provider": ident.Provider, "email": ident.Email, "by": "verified_email", "client": "mobile"}})
	}); err != nil {
		s.o.Logger.WarnContext(ctx, "audit mobile identity link", "err", err)
	}
	s.notifySignInMethodAdded(tctx, u, providerLabel(ident.Provider)+" · "+ident.Email)
}
