package identity

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	goredis "github.com/redis/go-redis/v9"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ── The code sent by e-mail (docs/SIGN_IN.md) ──────────────────────────────
//
// After a correct password, for an account without two-factor sign-in on a
// device it has not used. The attempt has its own token and Redis keys: it
// is never found as a second-factor challenge, nor the other way round. An
// account with two-factor sign-in never gets here, and a pending attempt
// ends when it is turned on.

const (
	emailCodePrefix      = "msc_"
	emailCodeTTL         = 10 * time.Minute
	emailSignInTTL       = 30 * time.Minute
	emailCodeMaxAttempts = 5
	emailCodeCooldown    = time.Minute
	emailCodesPerHour    = 6
	emailCodesPerDay     = 15
	emailCodeSendTimeout = 10 * time.Second
	// EmailCodeAppVersion is the first app version that knows the step.
	EmailCodeAppVersion = "1.0.3"
	// emailCodeStep names the step in the app's X-App-Supports header.
	emailCodeStep = "email_code"
)

var (
	errEmailCodeInvalid   = apperr.Unauthorized("EMAIL_CODE_INVALID", "The code is incorrect")
	errEmailCodeExpired   = apperr.Unauthorized("EMAIL_CODE_EXPIRED", "The code expired. Send a new one.")
	errEmailSignInExpired = apperr.Unauthorized("EMAIL_SIGN_IN_EXPIRED", "The sign-in attempt expired. Sign in again.")
	errSignInToContinue   = apperr.Forbidden("SIGN_IN_TO_CONTINUE", "You joined the workspace. Sign in to continue.")
)

// updateRequired asks an app version without the step for the update; the
// app shows this text as it is, so it is in the device's language as far as
// the server speaks it.
func updateRequired(locale string) error {
	msg := "Update the Messora app from the store to sign in on this device."
	if strings.HasPrefix(strings.ToLower(locale), "tr") {
		msg = "Bu cihazda giriş yapmak için Messora uygulamasını mağazadan güncelleyin."
	}
	return &apperr.Error{Status: http.StatusConflict, Code: "UPDATE_REQUIRED", Message: msg}
}

// emailSignIn is a sign-in waiting for its code.
type emailSignIn struct {
	UserID uuid.UUID `json:"user_id"`
	Scope  string    `json:"scope"`
	// TenantID is the workspace an attempt at the shared app host opens.
	TenantID uuid.UUID `json:"tenant_id,omitzero"`
	// Kind and Installation bind it to the panel or to one installation of
	// the app.
	Kind         string `json:"kind"`
	Installation []byte `json:"installation,omitempty"`
	Label        string `json:"label"`
	// Account is a fingerprint of the password and address it began with.
	Account []byte `json:"account"`
	// CodeHash binds the code to the attempt's token, which is not stored.
	CodeHash    []byte    `json:"code_hash"`
	CodeExpires time.Time `json:"code_expires"`
	ResendAt    time.Time `json:"resend_at"`
	// token is the attempt's secret, known only while it is being used.
	token string
}

func emailSignInKey(scope, token string) string {
	return tenant.GlobalRedisKey(fmt.Sprintf("email-sign-in:%x", crypto.HashToken(scope+"|"+token)))
}

func emailCodeHash(token, code string) []byte { return crypto.HashToken(token + "|" + code) }

// accountFingerprint changes with the account's password (its Argon2id hash,
// never the password) and its address, so that a change of either ends a
// pending sign-in. It is keyed with the attempt's token, which is not stored.
func accountFingerprint(token string, u db.User) []byte {
	return crypto.MAC([]byte(token), []byte("account:"+u.PasswordHash+"|"+strings.ToLower(u.Email)))
}

// signInScope is where a pending sign-in may be finished.
func signInScope(ctx context.Context) string {
	if onSharedHost(ctx) {
		return sharedMFAScope
	}
	return scopeOf(ctx)
}

// needsEmailCode reports whether a password sign-in of u (without
// two-factor sign-in) on d needs the code.
func (s *Service) needsEmailCode(ctx context.Context, u db.User, d signInDevice) (bool, error) {
	pol, err := s.signInPolicy(ctx)
	if err != nil || !pol.EmailCode {
		return false, err
	}
	known, err := s.recognized(ctx, u.ID, d)
	return !known && err == nil, err
}

// startEmailCode begins an attempt in ctx's workspace and sends its code.
func (s *Service) startEmailCode(ctx context.Context, u db.User, d signInDevice) (api.EmailCodeChallenge, error) {
	token, err := crypto.NewToken(emailCodePrefix)
	if err != nil {
		return api.EmailCodeChallenge{}, err
	}
	ch := emailSignIn{UserID: u.ID, Scope: signInScope(ctx), TenantID: tenant.ID(ctx), Kind: d.kind, Label: d.label, Account: accountFingerprint(token, u), token: token}
	if d.kind == deviceMobile {
		ch.Installation = d.hash
	}
	return s.sendEmailCode(ctx, u, token, ch, false)
}

// sendEmailCode gives the attempt a new code (the previous one ends) and
// e-mails it. ctx is in the attempt's workspace.
func (s *Service) sendEmailCode(ctx context.Context, u db.User, token string, ch emailSignIn, again bool) (api.EmailCodeChallenge, error) {
	if err := s.countEmailCode(ctx, u.ID); err != nil {
		return api.EmailCodeChallenge{}, err
	}
	code, err := crypto.RandomDigits(6)
	if err != nil {
		return api.EmailCodeChallenge{}, err
	}
	now := s.now()
	ch.CodeHash, ch.CodeExpires, ch.ResendAt = emailCodeHash(token, code), now.Add(emailCodeTTL), now.Add(emailCodeCooldown)
	key := emailSignInKey(ch.Scope, token)
	if err := s.keepEmailSignIn(ctx, key, ch, again); err != nil {
		return api.EmailCodeChallenge{}, err
	}
	sent := s.mailEmailCode(ctx, u, ch, code, now)
	if !sent {
		// Nothing went out: it may be tried again at once and does not count.
		s.uncountEmailCode(ctx, u.ID)
		ch.ResendAt = now
		if err := s.keepEmailSignIn(ctx, key, ch, true); err != nil {
			return api.EmailCodeChallenge{}, err
		}
	}
	return api.EmailCodeChallenge{Token: token, Sent: sent, ExpiresAt: ch.CodeExpires, ResendAt: ch.ResendAt}, nil
}

// emailCodeQuotas are the limits on codes sent to one account.
var emailCodeQuotas = []struct {
	name string
	max  int64
	per  time.Duration
}{{"hour", emailCodesPerHour, time.Hour}, {"day", emailCodesPerDay, 24 * time.Hour}}

// countEmailCode counts a code about to be sent, or refuses it.
func (s *Service) countEmailCode(ctx context.Context, userID uuid.UUID) error {
	pipe := s.rdb.TxPipeline()
	used, left := make([]*goredis.IntCmd, len(emailCodeQuotas)), make([]*goredis.DurationCmd, len(emailCodeQuotas))
	for i, l := range emailCodeQuotas {
		key := emailCodeQuotaKey(l.name, userID)
		used[i] = pipe.Incr(ctx, key)
		pipe.ExpireNX(ctx, key, l.per)
		left[i] = pipe.TTL(ctx, key)
	}
	if _, err := pipe.Exec(ctx); err != nil {
		return err
	}
	var wait time.Duration
	for i, l := range emailCodeQuotas {
		if used[i].Val() > l.max {
			wait = max(wait, left[i].Val(), time.Second)
		}
	}
	if wait == 0 {
		return nil
	}
	s.uncountEmailCode(ctx, userID)
	return apperr.RateLimited("EMAIL_CODE_LIMIT", "Too many codes were sent. Try again later or sign in another way.", wait)
}

// uncountEmailCode takes back a code that was not sent.
func (s *Service) uncountEmailCode(ctx context.Context, userID uuid.UUID) {
	pipe := s.rdb.TxPipeline()
	for _, l := range emailCodeQuotas {
		key := emailCodeQuotaKey(l.name, userID)
		pipe.Decr(ctx, key)
		// The window may have ended meanwhile: a counter never stays for good.
		pipe.ExpireNX(ctx, key, l.per)
	}
	if _, err := pipe.Exec(ctx); err != nil {
		s.o.Logger.WarnContext(ctx, "count the sign-in codes", "err", err)
	}
}

func emailCodeQuotaKey(name string, userID uuid.UUID) string {
	return rateKey("email-code:" + name + ":" + userID.String())
}

// keepEmailSignIn stores an attempt. An existing one keeps its end, and one
// that ended meanwhile does not come back.
func (s *Service) keepEmailSignIn(ctx context.Context, key string, ch emailSignIn, existing bool) error {
	b, err := json.Marshal(ch)
	if err != nil {
		return err
	}
	if !existing {
		return s.rdb.Set(ctx, key, b, emailSignInTTL).Err()
	}
	err = s.rdb.SetArgs(ctx, key, b, goredis.SetArgs{Mode: "XX", KeepTTL: true}).Err()
	if errors.Is(err, goredis.Nil) {
		return errEmailSignInExpired
	}
	return err
}

// mailEmailCode reports whether the code was handed over. It goes out as
// Messora's own e-mail or not at all: a company's mail server could read it.
func (s *Service) mailEmailCode(ctx context.Context, u db.User, ch emailSignIn, code string, at time.Time) bool {
	if !s.mail.Enabled(tenant.System(ctx)) {
		s.o.Logger.ErrorContext(ctx, "the sign-in code cannot be sent: no platform e-mail sender")
		return false
	}
	ctx, cancel := context.WithTimeout(ctx, emailCodeSendTimeout)
	defer cancel()
	ip, _ := requestOrigin(ctx)
	return s.sendToUser(ctx, tenant.ID(ctx), u, templates.TwoFactorCode, func(w workspace) templates.Data {
		d := templates.TwoFactorCodeData{Common: w.common(u.Name), Code: code, ExpiresIn: emailCodeTTL, At: at, Device: ch.Label,
			SecureURL: w.accountLink("/forgot-password")}
		if ip != nil {
			d.IP = ip.String()
		}
		return d
	})
}

// openEmailSignIn finds a pending attempt of this address and device and its
// account, and ends it when the account changed since. The returned context
// is in the workspace the attempt opens.
func (s *Service) openEmailSignIn(ctx context.Context, token string, mine func(ch emailSignIn) bool) (context.Context, string, emailSignIn, db.User, error) {
	fail := func(err error) (context.Context, string, emailSignIn, db.User, error) {
		return ctx, "", emailSignIn{}, db.User{}, err
	}
	if !strings.HasPrefix(token, emailCodePrefix) {
		return fail(errEmailSignInExpired)
	}
	scope := signInScope(ctx)
	key := emailSignInKey(scope, token)
	raw, err := s.rdb.Get(ctx, key).Bytes()
	if errors.Is(err, goredis.Nil) {
		return fail(errEmailSignInExpired)
	}
	if err != nil {
		return fail(err)
	}
	var ch emailSignIn
	if err := json.Unmarshal(raw, &ch); err != nil || ch.Scope != scope || ch.TenantID == uuid.Nil || !mine(ch) {
		return fail(errEmailSignInExpired)
	}
	ch.token = token
	if onSharedHost(ctx) {
		ctx = tenant.Enter(ctx, ch.TenantID)
	}
	u, err := s.q.GetUserByID(ctx, ch.UserID)
	if err != nil {
		return fail(err)
	}
	role, err := s.q.GetUserRole(ctx, u.ID)
	if err != nil && !isNoRows(err) {
		return fail(err)
	}
	if err != nil || role.MembershipStatus != "active" || u.Status != "active" || ch.unchanged(u) != nil {
		s.rdb.Del(ctx, key)
		return fail(errEmailSignInExpired)
	}
	if u.LockedUntil != nil && s.now().Before(*u.LockedUntil) {
		return fail(apperr.RateLimited("ACCOUNT_LOCKED", "Too many failed attempts. Try again later or reset your password.", u.LockedUntil.Sub(s.now())))
	}
	return ctx, key, ch, u, nil
}

// unchanged fails when the account's password or address changed or
// two-factor sign-in was turned on since the attempt began.
func (ch emailSignIn) unchanged(u db.User) error {
	if u.TotpConfirmedAt != nil || !constantTimeEqual(ch.Account, accountFingerprint(ch.token, u)) {
		return errEmailSignInExpired
	}
	return nil
}

// passEmailCode checks the code of a pending attempt and uses it up.
func (s *Service) passEmailCode(ctx context.Context, token, code string, mine func(ch emailSignIn) bool) (context.Context, emailSignIn, db.User, error) {
	ctx, key, ch, u, err := s.openEmailSignIn(ctx, token, mine)
	if err != nil {
		return ctx, ch, u, err
	}
	if !s.now().Before(ch.CodeExpires) {
		return ctx, ch, u, errEmailCodeExpired
	}
	// Counted before the comparison, so requests in parallel share the
	// attempts too.
	tries := key + ":tries"
	pipe := s.rdb.TxPipeline()
	pipe.SetNX(ctx, tries, 0, emailSignInTTL)
	count := pipe.Incr(ctx, tries)
	if _, err := pipe.Exec(ctx); err != nil {
		return ctx, ch, u, err
	}
	if count.Val() > emailCodeMaxAttempts {
		s.rdb.Del(ctx, key)
		return ctx, ch, u, errEmailSignInExpired
	}
	if !constantTimeEqual(ch.CodeHash, emailCodeHash(token, code)) {
		if count.Val() == emailCodeMaxAttempts {
			s.rdb.Del(ctx, key)
		}
		if err := s.loginFailed(ctx, u, "email_code"); !errors.Is(err, errInvalidCredentials) {
			return ctx, ch, u, err // locked, or a database error
		}
		if count.Val() == emailCodeMaxAttempts {
			return ctx, ch, u, errEmailSignInExpired
		}
		return ctx, ch, u, errEmailCodeInvalid
	}
	// Single use: a second request with the same code finds nothing.
	if n, err := s.rdb.Del(ctx, key).Result(); err != nil || n == 0 {
		return ctx, ch, u, errEmailSignInExpired
	}
	return ctx, ch, u, nil
}

// LoginEmailCode completes a panel sign-in with the code.
func (s *Service) LoginEmailCode(ctx context.Context, req api.LoginEmailCodeRequest) (api.SessionCreated, error) {
	ctx, ch, u, err := s.passEmailCode(ctx, req.Token, req.Code, func(ch emailSignIn) bool { return ch.Kind == deviceWeb })
	if err != nil {
		return api.SessionCreated{}, err
	}
	return s.memberSession(ctx, u, signInProof{device: webDevice(ctx), proven: true, check: ch.unchanged})
}

// MobileLoginEmailCode completes an app sign-in with the code.
func (s *Service) MobileLoginEmailCode(ctx context.Context, req api.MobileLoginEmailCodeRequest) (api.MobileSession, error) {
	dev := deviceFrom(req.Device)
	d := dev.recognition()
	ctx, ch, u, err := s.passEmailCode(ctx, req.Token, req.Code, func(ch emailSignIn) bool {
		return ch.Kind == deviceMobile && constantTimeEqual(ch.Installation, d.hash)
	})
	if err != nil {
		return api.MobileSession{}, err
	}
	return s.mobileSession(ctx, u, dev, signInProof{device: d, proven: true, check: ch.unchanged})
}

// ResendEmailCode sends a new code for a pending attempt of kind (panel or
// app). The token names the attempt; the app's installation is checked with
// the code.
func (s *Service) ResendEmailCode(ctx context.Context, token, kind string) (api.EmailCodeChallenge, error) {
	wait := func(d time.Duration) error {
		return apperr.RateLimited("EMAIL_CODE_COOLDOWN", "A code was just sent. Wait a moment before sending another.", d)
	}
	// One at a time, so requests in parallel cannot send several.
	lock := emailSignInKey(signInScope(ctx), token) + ":sending"
	ok, err := s.rdb.SetNX(ctx, lock, 1, 2*emailCodeSendTimeout).Result()
	if err != nil {
		return api.EmailCodeChallenge{}, err
	}
	if !ok {
		return api.EmailCodeChallenge{}, wait(emailCodeSendTimeout)
	}
	defer s.rdb.Del(context.WithoutCancel(ctx), lock)
	ctx, _, ch, u, err := s.openEmailSignIn(ctx, token, func(ch emailSignIn) bool { return ch.Kind == kind })
	if err != nil {
		return api.EmailCodeChallenge{}, err
	}
	if d := ch.ResendAt.Sub(s.now()); d > 0 {
		return api.EmailCodeChallenge{}, wait(d)
	}
	if err := s.rateLimit(ctx, "email-code:resend:"+u.ID.String(), ratelimit.PerMinute(10)); err != nil {
		return api.EmailCodeChallenge{}, err
	}
	return s.sendEmailCode(ctx, u, token, ch, true)
}
