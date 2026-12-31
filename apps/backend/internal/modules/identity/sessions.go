package identity

import (
	"context"
	"net/netip"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

var errInvalidSession = apperr.Unauthorized("SESSION_INVALID", "Your session has ended. Sign in again.")

func requestOrigin(ctx context.Context) (*netip.Addr, *string) {
	m := principal.Meta(ctx)
	var ip *netip.Addr
	if m.IP.IsValid() {
		a := m.IP
		ip = &a
	}
	var ua *string
	if m.UserAgent != "" {
		ua = &m.UserAgent
	}
	return ip, ua
}

// newSignIn is set by createSession when the sign-in came from an address
// the user never used in this workspace; the caller e-mails a notice after
// the transaction commits.
type newSignIn struct {
	user db.User
	at   time.Time
	ip   string
	ua   string
}

// signInAccount reads and locks the account a session is about to open for.
// Every way of signing in ends here: a disabled account and one that must
// choose a new password first get no session.
func signInAccount(ctx context.Context, q *db.Queries, id uuid.UUID) (db.User, error) {
	u, err := q.GetUserForUpdate(ctx, id)
	if err != nil {
		return u, err
	}
	if u.Status != "active" {
		return u, errInvalidCredentials
	}
	if u.PasswordResetRequired {
		return u, errResetRequired
	}
	return u, nil
}

// createSession issues a session token for u in the connection's tenant
// within q's transaction. The user must be an active member. proof (loaded
// with loadProof) says how they signed in and on which device.
func (s *Service) createSession(ctx context.Context, q *db.Queries, u db.User, proof signInProof) (api.SessionCreated, *newSignIn, error) {
	st, err := s.settings.Get(ctx)
	if err != nil {
		return api.SessionCreated{}, nil, err
	}
	if u, err = signInAccount(ctx, q, u.ID); err != nil {
		return api.SessionCreated{}, nil, err
	}
	if proof.check != nil {
		if err := proof.check(u); err != nil {
			return api.SessionCreated{}, nil, err
		}
	}
	token, err := crypto.NewToken(SessionTokenPrefix)
	if err != nil {
		return api.SessionCreated{}, nil, err
	}
	ip, ua := requestOrigin(ctx)
	// A sign-in from an address this user never signed in from here gets
	// an e-mail (not the very first sign-in).
	var alert *newSignIn
	if ip != nil {
		seen, err := q.CountSessionsFrom(ctx, db.CountSessionsFromParams{UserID: u.ID, Ip: ip})
		if err != nil {
			return api.SessionCreated{}, nil, err
		}
		if seen.Total > 0 && seen.FromIp == 0 {
			alert = &newSignIn{user: u, at: s.now(), ip: ip.String()}
			if ua != nil {
				alert.ua = *ua
			}
		}
	}
	expires := s.now().Add(time.Duration(st.SessionLifetimeDays) * 24 * time.Hour)
	sess, err := q.CreateSession(ctx, db.CreateSessionParams{
		UserID: u.ID, TokenHash: crypto.HashToken(token), Ip: ip, UserAgent: ua, ExpiresAt: expires,
	})
	if err != nil {
		return api.SessionCreated{}, nil, err
	}
	if err := q.RecordLoginSuccess(ctx, u.ID); err != nil {
		return api.SessionCreated{}, nil, err
	}
	if err := s.recordDevice(ctx, q, u.ID, proof, sess.ID); err != nil {
		return api.SessionCreated{}, nil, err
	}
	view, err := s.userView(ctx, q, u)
	if err != nil {
		return api.SessionCreated{}, nil, err
	}
	actor := &principal.Principal{Kind: principal.KindUser, ID: u.ID, Name: u.Name}
	if err := audit.Record(ctx, q, audit.Entry{
		Action: "user.login", EntityType: "user", EntityID: uuidPtr(u.ID), Actor: actor,
		Changes: map[string]any{"session_id": sess.ID},
	}); err != nil {
		return api.SessionCreated{}, nil, err
	}
	return api.SessionCreated{SessionToken: token, ExpiresAt: sess.ExpiresAt, User: view}, alert, nil
}

// alertNewSignIn e-mails the "new sign-in" notice (login_alert).
func (s *Service) alertNewSignIn(ctx context.Context, a *newSignIn) {
	if a == nil {
		return
	}
	id := tenant.ID(ctx)
	s.sendToUser(ctx, id, a.user, templates.LoginAlert, func(w workspace) templates.Data {
		return templates.LoginAlertData{Common: w.common(a.user.Name), At: a.at, IP: a.ip, Device: deviceOf(a.ua),
			SecureURL: w.accountLink("/forgot-password")}
	})
	s.notifySignIn(ctx, a)
}

// memberSession creates a session in a transaction and sends the new
// sign-in notice afterwards.
func (s *Service) memberSession(ctx context.Context, u db.User, proof signInProof) (api.SessionCreated, error) {
	var (
		sess  api.SessionCreated
		alert *newSignIn
	)
	proof = s.loadProof(ctx, proof)
	err := s.tx(ctx, func(q *db.Queries) error {
		var err error
		sess, alert, err = s.createSession(ctx, q, u, proof)
		return err
	})
	if err == nil {
		s.alertNewSignIn(ctx, alert)
		s.signedIn(ctx, u.ID)
	}
	return sess, err
}

// signedIn runs Options.SignedIn after a sign-in committed.
func (s *Service) signedIn(ctx context.Context, userID uuid.UUID) {
	if s.o.SignedIn != nil {
		s.o.SignedIn(context.WithoutCancel(ctx), userID)
	}
}

// AuthenticateSession resolves a session token into a principal of the
// request's tenant. Idle and absolute timeouts are enforced here; disabled
// accounts and memberships are rejected. Support sessions of platform
// admins carry their grant.
func (s *Service) AuthenticateSession(ctx context.Context, token string) (*principal.Principal, error) {
	mobile := strings.HasPrefix(token, MobileAccessPrefix)
	if !strings.HasPrefix(token, SessionTokenPrefix) && !mobile {
		return nil, errInvalidSession
	}
	row, err := s.q.GetActiveSessionByTokenHash(ctx, crypto.HashToken(token))
	if isNoRows(err) {
		return nil, errInvalidSession
	}
	if err != nil {
		return nil, err
	}
	if row.UserStatus != "active" {
		return nil, errInvalidSession
	}
	support := row.SupportGrantID != nil
	if !support && (row.MembershipStatus == nil || *row.MembershipStatus != "active") {
		return nil, errInvalidSession
	}
	st, err := s.settings.Get(ctx)
	if err != nil {
		return nil, err
	}
	now := s.now()
	// A mobile session's access token lasts an hour (refresh renews it);
	// the idle timeout is the panel's.
	if mobile != (row.DeviceID != nil) {
		return nil, errInvalidSession
	}
	if mobile {
		if row.AccessExpiresAt == nil || !now.Before(*row.AccessExpiresAt) {
			return nil, apperr.Unauthorized("ACCESS_TOKEN_EXPIRED", "The access token expired. Refresh it.")
		}
	} else if now.Sub(row.LastSeenAt) > time.Duration(st.SessionIdleHours)*time.Hour {
		_, _ = s.q.RevokeSession(ctx, db.RevokeSessionParams{ID: row.ID, UserID: row.UserID})
		return nil, errInvalidSession
	}
	if now.Sub(row.LastSeenAt) > sessionTouchPeriod {
		if s.seen != nil && !support {
			if err := s.seen(ctx, row.UserID, row.CreatedAt); err != nil {
				// The status follows with the next one; the request goes on.
				s.o.Logger.WarnContext(ctx, "member status", "err", err)
			}
		}
		if err := s.q.TouchSession(ctx, row.ID); err != nil {
			return nil, err
		}
		// The app reports its version on every request (X-App-Version):
		// the device record follows updates without a new sign-in.
		if v := principal.Meta(ctx).AppVersion; mobile && row.DeviceID != nil && v != "" {
			if _, err := s.pool.Exec(ctx, `UPDATE mobile_devices SET app_version = $2, last_seen_at = now()
				WHERE id = $1 AND app_version IS DISTINCT FROM $2`, *row.DeviceID, v); err != nil {
				return nil, err
			}
		}
	}
	u, err := s.q.GetUserByID(ctx, row.UserID)
	if err != nil {
		return nil, err
	}
	p := &principal.Principal{
		Kind: principal.KindUser, TenantID: row.TenantID, ID: u.ID, Name: u.Name, Email: u.Email, SessionID: row.ID,
		ReauthAt: row.ReauthAt, ExpiresAt: row.ExpiresAt,
	}
	if row.DeviceID != nil {
		p.DeviceID = *row.DeviceID
	}
	if support {
		return s.supportPrincipal(ctx, p, *row.SupportGrantID, row.ReadOnly)
	}
	role, err := s.q.GetUserRole(ctx, row.UserID)
	if err != nil {
		return nil, err
	}
	perms, err := s.q.UserPermissions(ctx, row.UserID)
	if err != nil {
		return nil, err
	}
	if perms, err = s.extendPermissions(ctx, row.UserID, perms); err != nil {
		return nil, err
	}
	p.RoleKey, p.RoleRank, p.Permissions = role.RoleKey, int(role.RoleRank), perms
	p.MFAPending = mfaPending(st, role.RoleKey, u)
	return p, nil
}

// supportPrincipal completes the principal of a support session: the
// grant must still be open; it gets an admin's permissions, and a
// read-only one is kept from changing anything by the API guard.
func (s *Service) supportPrincipal(ctx context.Context, p *principal.Principal, grantID uuid.UUID, readOnly bool) (*principal.Principal, error) {
	g, err := s.q.GetSupportGrantForSession(ctx, grantID)
	if isNoRows(err) {
		return nil, errInvalidSession
	}
	if err != nil {
		return nil, err
	}
	if g.EndedAt != nil || !s.now().Before(g.ExpiresAt) {
		return nil, errInvalidSession
	}
	perms, err := s.q.RolePermissionKeys(ctx, "admin")
	if err != nil {
		return nil, err
	}
	// A read-only session sees what an admin sees; the API guard refuses
	// every change it attempts (SUPPORT_READ_ONLY), whatever the method.
	slices.Sort(perms)
	p.RoleKey, p.RoleRank, p.Permissions = "admin", roleRank["admin"], perms
	// Support never re-authenticates: sensitive actions stay closed.
	p.ReauthAt = nil
	p.Support = &principal.Support{GrantID: g.ID, ReadOnly: readOnly, Reason: g.Reason, AdminName: g.AdminName, ExpiresAt: g.ExpiresAt}
	return p, nil
}

var errInvalidAPIKey = apperr.Unauthorized("API_KEY_INVALID", "The API key is invalid, expired or revoked")

// AuthenticateAPIKey resolves an API key into a principal whose permissions
// are the key's scopes.
func (s *Service) AuthenticateAPIKey(ctx context.Context, key string) (*principal.Principal, error) {
	if !strings.HasPrefix(key, LiveKeyPrefix) || len(key) > 200 {
		return nil, errInvalidAPIKey
	}
	k, err := s.q.GetActiveApiKeyByHash(ctx, crypto.HashToken(key))
	if isNoRows(err) {
		return nil, errInvalidAPIKey
	}
	if err != nil {
		return nil, err
	}
	if err := s.q.TouchApiKey(ctx, k.ID); err != nil {
		return nil, err
	}
	scopes := slices.Clone(k.Scopes)
	slices.Sort(scopes)
	p := &principal.Principal{Kind: principal.KindAPIKey, TenantID: k.TenantID, ID: k.ID, Name: k.Name, Permissions: scopes}
	if k.ExpiresAt != nil {
		p.ExpiresAt = *k.ExpiresAt
	}
	if k.ConnectionID != nil {
		if p.Connection, err = s.connectionOf(ctx, *k.ConnectionID); err != nil {
			return nil, err
		}
	}
	return p, nil
}

// connectionOf describes the ClickFix connection a key belongs to (nil for
// another extension's). The key of a connection that ended, or was not
// activated in time, is no key any more.
func (s *Service) connectionOf(ctx context.Context, id uuid.UUID) (*principal.Connection, error) {
	c, err := s.q.GetClickfixConnection(ctx, id)
	if isNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if c.Status == "revoked" || c.Status == "pending" && !s.now().Before(c.ActivateBefore) {
		return nil, errInvalidAPIKey
	}
	out := &principal.Connection{ID: c.ConnectionID, Active: c.Status == "active"}
	if !out.Active {
		return out, nil
	}
	rows, err := s.q.OpenClickfixNumbers(ctx, id)
	if err != nil {
		return nil, err
	}
	out.Numbers = rows
	return out, nil
}

// Logout ends the current session. The mobile app's signs its device out
// (the device record, its push token and refresh tokens go).
func (s *Service) Logout(ctx context.Context, p *principal.Principal) error {
	return s.tx(ctx, func(q *db.Queries) error {
		if p.Mobile() {
			if _, err := q.DeleteMobileDevice(ctx, db.DeleteMobileDeviceParams{ID: p.DeviceID, UserID: p.ID}); err != nil {
				return err
			}
			return audit.Record(ctx, q, audit.Entry{Action: "user.logout", EntityType: "user", EntityID: uuidPtr(p.ID),
				Changes: map[string]any{"device_id": p.DeviceID, "client": "mobile"}})
		}
		if _, err := q.RevokeSession(ctx, db.RevokeSessionParams{ID: p.SessionID, UserID: p.ID}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.logout", EntityType: "user", EntityID: uuidPtr(p.ID)})
	})
}

// ListSessions returns the user's active sessions in this workspace.
func (s *Service) ListSessions(ctx context.Context, p *principal.Principal) ([]api.SessionInfo, error) {
	rows, err := s.q.ListUserSessions(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	out := make([]api.SessionInfo, 0, len(rows))
	for _, r := range rows {
		if r.SupportGrantID != nil && r.ID != p.SessionID {
			continue // a platform admin's support sessions are not the member's
		}
		var ip *string
		if r.Ip != nil {
			v := r.Ip.String()
			ip = &v
		}
		out = append(out, api.SessionInfo{
			Id: r.ID, Ip: ip, UserAgent: r.UserAgent, CreatedAt: r.CreatedAt,
			LastSeenAt: r.LastSeenAt, ExpiresAt: r.ExpiresAt, Current: r.ID == p.SessionID, Device: s.sessionDevice(ctx, r.DeviceID),
		})
	}
	return out, nil
}

// RevokeSession ends one of the user's sessions; its device is no longer
// recognised.
func (s *Service) RevokeSession(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	return s.tx(ctx, func(q *db.Queries) error {
		n, err := q.RevokeSession(ctx, db.RevokeSessionParams{ID: id, UserID: p.ID})
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.NotFound("Session not found")
		}
		if err := s.forgetSessionDevice(ctx, q, p.ID, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.session_revoke", EntityType: "user", EntityID: uuidPtr(p.ID), Changes: map[string]any{"session_id": id}})
	})
}

// RevokeOtherSessions ends every session of the user in this workspace but
// the current one, and forgets every recognised device of the account, this
// one too.
func (s *Service) RevokeOtherSessions(ctx context.Context, p *principal.Principal) error {
	return s.tx(ctx, func(q *db.Queries) error {
		n, err := q.RevokeUserSessions(ctx, db.RevokeUserSessionsParams{UserID: p.ID, ExceptID: uuidPtr(p.SessionID)})
		if err != nil {
			return err
		}
		if p.Support == nil {
			if _, err := q.DeleteRecognizedDevicesOfUser(ctx, p.ID); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.session_revoke_others", EntityType: "user", EntityID: uuidPtr(p.ID), Changes: map[string]any{"revoked": n}})
	})
}

// revokeEverywhere ends the user's sessions in every workspace (and the
// admin panel), except one, forgets their recognised devices and disconnects
// the apps they connected: after a
// password, address change or reset, or when an account is disabled. by is
// who did it (oauth_grants.revoked_by); it returns how many apps it
// disconnected.
func (s *Service) revokeEverywhere(ctx context.Context, userID uuid.UUID, except *uuid.UUID, by string) (apps int64, err error) {
	err = s.platformTx(ctx, func(q *db.Queries) error {
		if _, err := q.RevokeUserSessionsEverywhere(ctx, db.RevokeUserSessionsEverywhereParams{UserID: userID, ExceptID: except}); err != nil {
			return err
		}
		if _, err := q.RevokePlatformSessionsOf(ctx, db.RevokePlatformSessionsOfParams{UserID: userID, ExceptID: except}); err != nil {
			return err
		}
		if _, err := q.DeleteRecognizedDevicesOfUser(ctx, userID); err != nil {
			return err
		}
		var err error
		apps, err = q.RevokeOAuthGrantsOfUser(ctx, db.RevokeOAuthGrantsOfUserParams{UserID: userID, RevokedBy: by})
		return err
	})
	return apps, err
}

// RevokeEverywhere is revokeEverywhere for the platform admin panel.
func (s *Service) RevokeEverywhere(ctx context.Context, userID uuid.UUID) error {
	_, err := s.revokeEverywhere(ctx, userID, nil, "platform")
	return err
}

// RequireReauth is requireReauth for sensitive actions of other modules.
func (s *Service) RequireReauth(p *principal.Principal) error { return s.requireReauth(p) }

// requireReauth fails unless the user confirmed their identity recently.
func (s *Service) requireReauth(p *principal.Principal) error {
	if p.Kind != principal.KindUser || !p.ReauthValid(ReauthWindow, s.now()) {
		return apperr.ErrReauthRequired
	}
	return nil
}

// MemberPrincipal is the principal of a member acting through a connected
// app (the MCP server's OAuth tokens): the user and the membership must be
// active in the context's tenant, and the permissions are the role's as
// they are now, so a role change applies at the next call. A member who
// must still set up two-factor authentication gets nothing.
func (s *Service) MemberPrincipal(ctx context.Context, userID uuid.UUID) (*principal.Principal, error) {
	u, err := s.q.GetUserByID(ctx, userID)
	if isNoRows(err) {
		return nil, errInvalidSession
	}
	if err != nil {
		return nil, err
	}
	if u.Status != "active" {
		return nil, errInvalidSession
	}
	role, err := s.q.GetUserRole(ctx, userID)
	if isNoRows(err) {
		return nil, errInvalidSession
	}
	if err != nil {
		return nil, err
	}
	if role.MembershipStatus != "active" {
		return nil, errInvalidSession
	}
	st, err := s.settings.Get(ctx)
	if err != nil {
		return nil, err
	}
	if mfaPending(st, role.RoleKey, u) {
		return nil, apperr.Forbidden("MFA_SETUP_REQUIRED", "Set up two-factor authentication to continue")
	}
	perms, err := s.q.UserPermissions(ctx, userID)
	if err != nil {
		return nil, err
	}
	if perms, err = s.extendPermissions(ctx, userID, perms); err != nil {
		return nil, err
	}
	return &principal.Principal{Kind: principal.KindUser, TenantID: tenant.ID(ctx), ID: u.ID, Name: u.Name, Email: u.Email,
		RoleKey: role.RoleKey, RoleRank: int(role.RoleRank), Permissions: perms}, nil
}
