//go:build integration

package app

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"strings"
	"testing"
	"time"

	goredis "github.com/redis/go-redis/v9"

	"github.com/pquerna/otp/totp"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/testutil/passkeytest"
)

// The sign-in flow of docs/SIGN_IN.md: the code sent by e-mail, recognised
// devices, older app versions and passkeys in the app.

const deviceHeader = "X-Messora-Device"

var sixDigits = regexp.MustCompile(`(?m)^\s*(\d{6})\s*$`)

// signInSwitch changes the platform admin's sign-in switches.
func (h *harness) signInSwitch(body map[string]any) resp {
	h.t.Helper()
	return h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: body})
}

// browserLogin signs in at host with a browser's device cookie.
func (h *harness) browserLogin(host, email, password, cookie string) resp {
	h.t.Helper()
	return h.do(fromNewIP(call{host: host, method: "POST", path: "/api/v1/auth/login",
		headers: map[string]string{deviceHeader: cookie}, body: map[string]any{"email": email, "password": password}}))
}

// needsCode is browserLogin that must ask for the code; it returns the
// attempt's token and the code from the e-mail.
func (h *harness) needsCode(host, email, password, cookie string) (token, code string) {
	h.t.Helper()
	r := h.browserLogin(host, email, password, cookie)
	h.expect(r, 200, "")
	return h.codeOf(r, email)
}

func (h *harness) codeOf(r resp, email string) (token, code string) {
	h.t.Helper()
	ch, _ := r.data()["email_code"].(map[string]any)
	if r.data()["status"] != "email_code_required" || ch == nil || ch["sent"] != true || r.data()["session"] != nil || r.header.Get(deviceHeader) != "" {
		h.t.Fatalf("expected a code step: %s", r.raw)
	}
	return ch["token"].(string), h.mailedCode(email)
}

func (h *harness) mailedCode(email string) string {
	h.t.Helper()
	m, _ := h.mailTo(email)
	sm := sixDigits.FindStringSubmatch(m.Body)
	if sm == nil {
		h.t.Fatalf("no code in %q", m.Body)
	}
	return sm[1]
}

func (h *harness) sendCode(host, token, code string) resp {
	h.t.Helper()
	return h.do(fromNewIP(call{host: host, method: "POST", path: "/api/v1/auth/login/email-code", body: map[string]any{"token": token, "code": code}}))
}

func (h *harness) resendCode(host, token string) resp {
	h.t.Helper()
	return h.do(fromNewIP(call{host: host, method: "POST", path: "/api/v1/auth/login/email-code/resend", body: map[string]any{"token": token}}))
}

// patchAttempts moves times of every pending attempt into the past.
func (h *harness) patchAttempts(field string) {
	h.t.Helper()
	ctx := context.Background()
	keys, err := h.rdb.Keys(ctx, "*email-sign-in:*").Result()
	if err != nil {
		h.t.Fatal(err)
	}
	for _, k := range keys {
		raw, err := h.rdb.Get(ctx, k).Bytes()
		if err != nil {
			h.t.Fatal(err)
		}
		var v map[string]any
		if json.Unmarshal(raw, &v) != nil {
			continue // the attempts counter
		}
		v[field] = time.Now().Add(-time.Second)
		b, _ := json.Marshal(v)
		if err := h.rdb.Set(ctx, k, b, goredis.KeepTTL).Err(); err != nil {
			h.t.Fatal(err)
		}
	}
}

func wrongCode(code string) string {
	if code[0] == '9' {
		return "0" + code[1:]
	}
	return string(code[0]+1) + code[1:]
}

func (h *harness) unlock(email string) {
	h.t.Helper()
	if _, err := h.owner.Exec(h.ctx(), `UPDATE users SET locked_until = NULL, failed_logins = 0 WHERE email = $1`, email); err != nil {
		h.t.Fatal(err)
	}
	keys, _ := h.rdb.Keys(context.Background(), "*email-code:*").Result()
	if len(keys) > 0 {
		h.rdb.Del(context.Background(), keys...)
	}
}

func (h *harness) recognized(email string) int {
	h.t.Helper()
	var n int
	if err := h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM recognized_devices r JOIN users u ON u.id = r.user_id WHERE u.email = $1`, email).Scan(&n); err != nil {
		h.t.Fatal(err)
	}
	return n
}

func TestEmailCodeSignIn(t *testing.T) {
	h := newHarness(t)
	ha := h.sharedTenant("code-co", "growth")
	const ada = "ada@code.test"
	owner := ha.sharedOwner(ada)
	hc := h.sharedTenant("own-co", "enterprise")
	const cem = "cem@own.test"
	hc.sharedOwner(cem)
	ownHost := h.kurumsal(hc.tenantID, "ownco")

	t.Run("switched off by default: sign-in as before", func(t *testing.T) {
		v := h.adminDo(call{method: "GET", path: "/settings/sign-in"}).data()["email_code"].(map[string]any)
		if v["enabled"] != false || v["allow_older_apps"] != true || v["mail_ready"] != true {
			t.Fatalf("defaults %v", v)
		}
		r := h.browserLogin(sharedHost, ada, ownerPassword, "")
		h.expect(r, 200, "")
		if r.data()["status"] != "authenticated" || r.header.Get(deviceHeader) != "" || h.recognized(ada) != 0 {
			t.Fatalf("login %s", r.raw)
		}
	})

	t.Run("needs a platform sender", func(t *testing.T) {
		h.mail.mu.Lock()
		h.mail.off = true
		h.mail.mu.Unlock()
		h.expect(h.signInSwitch(map[string]any{"email_code": true}), 422, "VALIDATION_ERROR")
		h.mail.mu.Lock()
		h.mail.off = false
		h.mail.mu.Unlock()
		h.expect(h.signInSwitch(map[string]any{"email_code": true}), 200, "")
	})

	for _, at := range []struct{ name, host, email string }{{"shared app host", sharedHost, ada}, {"workspace host", ownHost, cem}} {
		t.Run("new and recognised browser at the "+at.name, func(t *testing.T) {
			// A wrong password says nothing about the code.
			h.expect(h.browserLogin(at.host, at.email, "Wrong-password-123", ""), 401, "INVALID_CREDENTIALS")
			token, code := h.needsCode(at.host, at.email, ownerPassword, "")
			m, _ := h.mailTo(at.email)
			if strings.Contains(m.Subject, code) || !strings.Contains(m.Body, "IP address: 203.0.113.") {
				t.Fatalf("mail %q\n%s", m.Subject, m.Body)
			}
			// Bound to its address.
			other := ownHost
			if at.host == ownHost {
				other = sharedHost
			}
			h.expect(h.sendCode(other, token, code), 401, "EMAIL_SIGN_IN_EXPIRED")
			// Never a second-factor challenge.
			h.expect(h.do(fromNewIP(call{host: at.host, method: "POST", path: "/api/v1/auth/login/mfa", body: map[string]any{"mfa_token": token, "code": code}})), 401, "MFA_EXPIRED")
			h.expect(h.sendCode(at.host, token, wrongCode(code)), 401, "EMAIL_CODE_INVALID")
			r := h.sendCode(at.host, token, code)
			h.expect(r, 200, "")
			cookie := r.header.Get(deviceHeader)
			if !strings.HasPrefix(cookie, "msd_") {
				t.Fatalf("device cookie %q", cookie)
			}
			h.expect(h.sendCode(at.host, token, code), 401, "EMAIL_SIGN_IN_EXPIRED") // once
			// The password is enough here now, from any address.
			r = h.browserLogin(at.host, at.email, ownerPassword, cookie)
			h.expect(r, 200, "")
			if r.data()["status"] != "authenticated" || r.header.Get(deviceHeader) != cookie {
				t.Fatalf("recognised login %s", r.raw)
			}
			// A made-up cookie is no recognised device.
			h.needsCode(at.host, at.email, ownerPassword, "msd_made-up-value")
			h.unlock(at.email)
		})
	}

	t.Run("a cookie belongs to its account", func(t *testing.T) {
		token, code := h.needsCode(sharedHost, ada, ownerPassword, "")
		cookie := h.sendCode(sharedHost, token, code).header.Get(deviceHeader)
		// Another account in the same browser asks, then both are known
		// under one new value.
		token, code = h.needsCode(sharedHost, cem, ownerPassword, cookie)
		r := h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/login/email-code",
			headers: map[string]string{deviceHeader: cookie}, body: map[string]any{"token": token, "code": code}}))
		h.expect(r, 200, "")
		both := r.header.Get(deviceHeader)
		if both == cookie || both == "" {
			t.Fatal("the cookie kept its value")
		}
		for _, email := range []string{ada, cem} {
			if r := h.browserLogin(sharedHost, email, ownerPassword, both); r.data()["status"] != "authenticated" {
				t.Fatalf("%s: %s", email, r.raw)
			}
		}
		h.needsCode(sharedHost, ada, ownerPassword, cookie) // the old value is over
		h.unlock(ada)
		h.unlock(cem)
	})

	t.Run("expired, replaced and other attempts' codes", func(t *testing.T) {
		token, code := h.needsCode(sharedHost, ada, ownerPassword, "")
		h.expect(h.resendCode(sharedHost, token), 429, "EMAIL_CODE_COOLDOWN")
		h.patchAttempts("code_expires")
		h.expect(h.sendCode(sharedHost, token, code), 401, "EMAIL_CODE_EXPIRED")
		h.patchAttempts("resend_at")
		r := h.resendCode(sharedHost, token)
		h.expect(r, 200, "")
		if r.data()["sent"] != true || r.data()["token"] != token {
			t.Fatalf("resend %s", r.raw)
		}
		second := h.mailedCode(ada)
		if second != code {
			h.expect(h.sendCode(sharedHost, token, code), 401, "EMAIL_CODE_INVALID")
		}
		// Another attempt of the same account has its own code.
		token2, code2 := h.needsCode(sharedHost, ada, ownerPassword, "")
		if code2 != second {
			h.expect(h.sendCode(sharedHost, token, code2), 401, "EMAIL_CODE_INVALID")
			h.expect(h.sendCode(sharedHost, token2, second), 401, "EMAIL_CODE_INVALID")
		}
		h.expect(h.sendCode(sharedHost, token, second), 200, "")
		h.unlock(ada)
	})

	t.Run("wrong codes end the attempt and lock the account", func(t *testing.T) {
		token, code := h.needsCode(sharedHost, ada, ownerPassword, "")
		for i := range 5 {
			r := h.sendCode(sharedHost, token, wrongCode(code))
			if i < 4 {
				h.expect(r, 401, "EMAIL_CODE_INVALID")
			} else if r.status != 401 && r.status != 429 {
				t.Fatalf("fifth wrong code: %s", r.raw)
			}
			if i == 1 { // sending again gives no new tries
				h.patchAttempts("resend_at")
				h.expect(h.resendCode(sharedHost, token), 200, "")
				code = h.mailedCode(ada)
			}
		}
		h.unlock(ada)
		h.expect(h.sendCode(sharedHost, token, code), 401, "EMAIL_SIGN_IN_EXPIRED")
		// They count towards the account's lockout like wrong passwords.
		var locked resp
		for range 4 {
			r := h.browserLogin(sharedHost, ada, ownerPassword, "")
			if r.status != 200 {
				locked = r
				break
			}
			token, code = h.codeOf(r, ada)
			for range 4 {
				if r := h.sendCode(sharedHost, token, wrongCode(code)); r.status == 429 {
					locked = r
				}
			}
		}
		h.expect(locked, 429, "ACCOUNT_LOCKED")
		h.expect(h.sendCode(sharedHost, token, code), 429, "ACCOUNT_LOCKED")
		h.expect(h.browserLogin(sharedHost, ada, ownerPassword, ""), 429, "ACCOUNT_LOCKED")
		h.unlock(ada)
	})

	t.Run("hourly limit and a mail server that does not answer", func(t *testing.T) {
		h.mail.mu.Lock()
		h.mail.fail = true
		h.mail.mu.Unlock()
		r := h.browserLogin(sharedHost, ada, ownerPassword, "")
		h.expect(r, 200, "")
		ch := r.data()["email_code"].(map[string]any)
		if ch["sent"] != false {
			t.Fatalf("unsent code %s", r.raw)
		}
		token := ch["token"].(string)
		if r := h.resendCode(sharedHost, token); r.status != 200 || r.data()["sent"] != false {
			t.Fatalf("resend while down %s", r.raw)
		}
		h.mail.mu.Lock()
		h.mail.fail = false
		h.mail.mu.Unlock()
		for range 6 { // the unsent ones do not count
			h.expect(h.resendCode(sharedHost, token), 200, "")
			h.patchAttempts("resend_at")
		}
		h.expect(h.resendCode(sharedHost, token), 429, "EMAIL_CODE_LIMIT")
		h.expect(h.browserLogin(sharedHost, ada, ownerPassword, ""), 429, "EMAIL_CODE_LIMIT")
		// Every counter ends by itself.
		keys, err := h.rdb.Keys(h.ctx(), "*email-code:*").Result()
		if err != nil || len(keys) < 2 {
			t.Fatalf("counters %v %v", keys, err)
		}
		for _, k := range keys {
			if d := h.rdb.TTL(h.ctx(), k).Val(); d <= 0 {
				t.Fatalf("%s stays for good", k)
			}
		}
		// The last code still works.
		h.expect(h.sendCode(sharedHost, token, h.mailedCode(ada)), 200, "")
		h.unlock(ada)
		// The day has a limit of its own.
		h.needsCode(sharedHost, ada, ownerPassword, "")
		day, err := h.rdb.Keys(h.ctx(), "*email-code:day:*").Result()
		if err != nil || len(day) != 1 {
			t.Fatalf("day counter %v %v", day, err)
		}
		if err := h.rdb.Set(h.ctx(), day[0], 15, time.Hour).Err(); err != nil {
			t.Fatal(err)
		}
		h.expect(h.browserLogin(sharedHost, ada, ownerPassword, ""), 429, "EMAIL_CODE_LIMIT")
		h.unlock(ada)
	})

	t.Run("a pending attempt ends when the account changes", func(t *testing.T) {
		token, code := h.needsCode(sharedHost, ada, ownerPassword, "")
		ha.enrolTOTP(owner)
		h.expect(h.sendCode(sharedHost, token, code), 401, "EMAIL_SIGN_IN_EXPIRED")
		if _, err := h.owner.Exec(h.ctx(), `UPDATE users SET totp_confirmed_at = NULL, totp_secret_enc = NULL WHERE email = $1`, ada); err != nil {
			t.Fatal(err)
		}
		token, code = h.needsCode(sharedHost, ada, ownerPassword, "")
		if _, err := h.owner.Exec(h.ctx(), `UPDATE users SET email = 'moved.' || email WHERE email = $1`, ada); err != nil {
			t.Fatal(err)
		}
		h.expect(h.sendCode(sharedHost, token, code), 401, "EMAIL_SIGN_IN_EXPIRED")
		if _, err := h.owner.Exec(h.ctx(), `UPDATE users SET email = $1 WHERE email = 'moved.' || $1`, ada); err != nil {
			t.Fatal(err)
		}
		token, code = h.needsCode(sharedHost, ada, ownerPassword, "")
		if _, err := h.owner.Exec(h.ctx(), `UPDATE users SET password_hash = password_hash || 'x' WHERE email = $1`, ada); err != nil {
			t.Fatal(err)
		}
		h.expect(h.sendCode(sharedHost, token, code), 401, "EMAIL_SIGN_IN_EXPIRED")
	})
}

func TestEmailCodeNeverForTwoFactorAccounts(t *testing.T) {
	h := newHarness(t)
	ha := h.sharedTenant("totp-co", "growth")
	const ada = "ada@totp.test"
	owner := ha.sharedOwner(ada)
	secret := ha.enrolTOTP(owner)
	h.expect(h.signInSwitch(map[string]any{"email_code": true}), 200, "")
	before := h.countMailTo(ada, "")

	r := h.browserLogin(sharedHost, ada, ownerPassword, "")
	h.expect(r, 200, "")
	if r.data()["status"] != "mfa_required" || r.data()["email_code"] != nil {
		t.Fatalf("login %s", r.raw)
	}
	mfa := r.data()["mfa_token"].(string)
	h.expect(h.sendCode(sharedHost, mfa, "123456"), 401, "EMAIL_SIGN_IN_EXPIRED")
	h.expect(h.resendCode(sharedHost, mfa), 401, "EMAIL_SIGN_IN_EXPIRED")
	if h.countMailTo(ada, "") != before {
		t.Fatal("an e-mail went out")
	}
	code, _ := totp.GenerateCode(secret, time.Now().Add(30*time.Second))
	r = h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/login/mfa", body: map[string]any{"mfa_token": mfa, "code": code}}))
	h.expect(r, 200, "")
	cookie := r.header.Get(deviceHeader)
	if cookie == "" {
		t.Fatal("the second factor did not make the browser recognised")
	}
	// Recognised or not, the second factor is asked every time.
	if r := h.browserLogin(sharedHost, ada, ownerPassword, cookie); r.data()["status"] != "mfa_required" {
		t.Fatalf("login %s", r.raw)
	}
}

func TestRecognizedDevices(t *testing.T) {
	h := newHarness(t)
	ha := h.sharedTenant("device-co", "growth")
	const ada = "ada@device.test"
	h.expect(h.signInSwitch(map[string]any{"email_code": true}), 200, "")
	ha.sharedOwner(ada) // through an e-mailed invitation, in a browser without BFF cookie
	if h.recognized(ada) != 1 {
		t.Fatal("the e-mailed invitation did not make the browser recognised")
	}
	password := ownerPassword
	enter := func() (session, cookie string) {
		t.Helper()
		token, code := h.needsCode(sharedHost, ada, password, "")
		r := h.sendCode(sharedHost, token, code)
		h.expect(r, 200, "")
		h.unlock(ada)
		return r.data()["session_token"].(string), r.header.Get(deviceHeader)
	}
	status := func(cookie string) any {
		t.Helper()
		r := h.browserLogin(sharedHost, ada, password, cookie)
		h.expect(r, 200, "")
		h.unlock(ada)
		return r.data()["status"]
	}
	list := func(session, cookie string) []any {
		t.Helper()
		r := h.do(call{host: sharedHost, method: "GET", path: "/api/v1/me/recognized-devices", token: session, headers: map[string]string{deviceHeader: cookie}})
		h.expect(r, 200, "")
		return r.list()
	}

	t.Run("listed and removed", func(t *testing.T) {
		session, cookie := enter()
		var current string
		for _, d := range list(session, cookie) {
			if d := d.(map[string]any); d["current"] == true {
				current = d["id"].(string)
			}
		}
		if current == "" {
			t.Fatal("this browser is not marked")
		}
		h.expect(h.do(call{host: sharedHost, method: "DELETE", path: "/api/v1/me/recognized-devices/" + current, token: session}), 204, "")
		h.expect(h.do(call{host: sharedHost, method: "DELETE", path: "/api/v1/me/recognized-devices/" + current, token: session}), 404, "NOT_FOUND")
		if status(cookie) != "email_code_required" {
			t.Fatal("still recognised")
		}
	})

	t.Run("signing out keeps it, ending its session does not", func(t *testing.T) {
		session, cookie := enter()
		// Two more sessions of the browser; the last one signs out.
		if status(cookie) != "authenticated" {
			t.Fatal("not recognised")
		}
		again := h.browserLogin(sharedHost, ada, password, cookie)
		h.expect(again, 200, "")
		session = again.data()["session"].(map[string]any)["session_token"].(string)
		h.expect(h.do(call{host: sharedHost, method: "POST", path: "/api/v1/auth/logout", token: session}), 204, "")
		if status(cookie) != "authenticated" {
			t.Fatal("forgotten at sign-out")
		}
		// The first session of the browser, though it signed in again since.
		mine, _ := enter()
		var id string
		for _, s := range h.do(call{host: sharedHost, method: "GET", path: "/api/v1/me/sessions", token: mine}).list() {
			s := s.(map[string]any)
			var n int
			if err := h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM user_sessions s JOIN recognized_devices d ON d.id = s.recognized_device_id
				WHERE s.id = $1 AND d.token_hash = $2`, s["id"], sha(cookie)).Scan(&n); err != nil {
				t.Fatal(err)
			}
			if n == 1 {
				id = s["id"].(string) // the list is newest first: the oldest one
			}
		}
		h.expect(h.do(call{host: sharedHost, method: "DELETE", path: "/api/v1/me/sessions/" + id, token: mine}), 204, "")
		if status(cookie) != "email_code_required" {
			t.Fatal("still recognised after its session was ended")
		}
	})

	t.Run("sign out everywhere", func(t *testing.T) {
		session, cookie := enter()
		h.expect(h.do(call{host: sharedHost, method: "DELETE", path: "/api/v1/me/sessions", token: session}), 204, "")
		if h.recognized(ada) != 0 || status(cookie) != "email_code_required" {
			t.Fatal("still recognised")
		}
	})

	t.Run("password change and reset", func(t *testing.T) {
		session, cookie := enter()
		h.expect(h.do(call{host: sharedHost, method: "POST", path: "/api/v1/me/password", token: session,
			body: map[string]any{"current_password": password, "new_password": "Another-long-phrase-41"}}), 204, "")
		password = "Another-long-phrase-41" // gitleaks:allow (test fixture)
		if status(cookie) != "email_code_required" {
			t.Fatal("still recognised after a password change")
		}
		_, old := enter()
		h.expect(h.do(ha.hint(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/password/forgot", body: map[string]any{"email": ada}}))), 202, "")
		waitFor(t, func() bool { m, tok := h.mailTo(ada); return tok != "" && strings.Contains(m.Body, "reset-password") })
		_, tok := h.mailTo(ada)
		password = "A-fresh-passphrase-77" // gitleaks:allow (test fixture)
		r := h.do(ha.hint(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/password/reset", body: map[string]any{"token": tok, "password": password}})))
		h.expect(r, 204, "")
		if status(old) != "email_code_required" {
			t.Fatal("still recognised after a reset")
		}
		// The link proved the mailbox to the browser it was followed in.
		if status(r.header.Get(deviceHeader)) != "authenticated" {
			t.Fatal("a code was asked right after the reset link")
		}
	})

	t.Run("unused for too long", func(t *testing.T) {
		_, cookie := enter()
		if _, err := h.owner.Exec(h.ctx(), `UPDATE recognized_devices SET expires_at = now() - interval '1 minute'`); err != nil {
			t.Fatal(err)
		}
		if status(cookie) != "email_code_required" {
			t.Fatal("still recognised")
		}
		if _, err := h.svc.identity.CleanupPlatform(context.Background()); err != nil {
			t.Fatal(err)
		}
		if h.recognized(ada) != 0 {
			t.Fatal("not cleaned up")
		}
	})

	t.Run("a new address ends reset links to the old one", func(t *testing.T) {
		session, _ := enter()
		h.expect(h.do(ha.hint(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/password/forgot", body: map[string]any{"email": ada}}))), 202, "")
		waitFor(t, func() bool { m, tok := h.mailTo(ada); return tok != "" && strings.Contains(m.Body, "reset-password") })
		_, reset := h.mailTo(ada)
		moved := "moved." + ada
		h.expect(h.do(call{host: sharedHost, method: "POST", path: "/api/v1/me/email", token: session, body: map[string]any{"email": moved}}), 202, "")
		_, confirm := h.mailTo(moved)
		h.expect(h.do(ha.hint(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/email-change/confirm", body: map[string]any{"token": confirm}}))), 204, "")
		h.expect(h.do(ha.hint(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/password/reset",
			body: map[string]any{"token": reset, "password": "Not-this-one-either-12"}}))), 403, "RESET_TOKEN_INVALID") // gitleaks:allow (test fixture)
		if h.recognized(moved) != 0 {
			t.Fatal("still recognised")
		}
		if _, err := h.owner.Exec(h.ctx(), `UPDATE users SET email = $1 WHERE email = $2`, ada, moved); err != nil {
			t.Fatal(err)
		}
	})

	t.Run("switched off again", func(t *testing.T) {
		token, code := h.needsCode(sharedHost, ada, password, "")
		h.expect(h.signInSwitch(map[string]any{"email_code": false}), 200, "")
		if status("") != "authenticated" {
			t.Fatal("still asks for a code")
		}
		h.expect(h.sendCode(sharedHost, token, code), 200, "")
	})
}

func TestEmailCodeAfterLinks(t *testing.T) {
	h := newHarness(t)
	h.expect(h.signInSwitch(map[string]any{"email_code": true}), 200, "")

	t.Run("address confirmation", func(t *testing.T) {
		h.signup("linkco", "new@link.test")
		r := h.verify("new@link.test")
		h.expect(r, 200, "")
		cookie := r.header.Get(deviceHeader)
		if cookie == "" {
			t.Fatal("no device cookie")
		}
		if r := h.browserLogin(sharedHost, "new@link.test", ownerPassword, cookie); r.data()["status"] != "authenticated" {
			t.Fatalf("login %s", r.raw)
		}
	})

	t.Run("an invitation link that was handed over", func(t *testing.T) {
		ha := h.sharedTenant("hand-co", "growth")
		hb := h.sharedTenant("over-co", "growth")
		const bora = "bora@hand.test"
		ha.sharedOwner(bora)
		owner := hb.sharedOwner("owner@over.test")
		r := hb.do(call{method: "POST", path: "/api/v1/invitations", token: owner, body: map[string]any{"email": bora, "role": "agent"}})
		hb.expect(r, 201, "")
		link := r.data()["accept_url"].(string)
		sm := tokenInLink.FindStringSubmatch(link)
		if sm == nil {
			t.Fatalf("link %s", link)
		}
		accept := func() resp {
			return hb.do(hb.hint(fromNewIP(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": sm[1], "password": ownerPassword}})))
		}
		hb.expect(accept(), 403, "SIGN_IN_TO_CONTINUE")
		var n int
		if err := h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM tenant_memberships m JOIN users u ON u.id = m.user_id WHERE u.email = $1`, bora).Scan(&n); err != nil {
			t.Fatal(err)
		}
		if n != 2 {
			t.Fatalf("%d memberships", n)
		}
		h.needsCode(sharedHost, bora, ownerPassword, "")
	})
}

func TestMobileEmailCode(t *testing.T) {
	h := newHarness(t)
	ha := h.sharedTenant("app-co", "growth")
	const ada = "ada@app.test"
	ha.sharedOwner(ada)
	h.expect(h.signInSwitch(map[string]any{"email_code": true}), 200, "")
	login := func(installation, supports string) resp {
		c := call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/login", body: map[string]any{"email": ada, "password": ownerPassword, "device": device(installation)}}
		if supports != "" {
			c.headers = map[string]string{"X-App-Supports": supports}
		}
		return h.mobile(fromNewIP(c))
	}
	enter := func(token, code, installation string) resp {
		return h.mobile(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/login/email-code",
			body: map[string]any{"token": token, "code": code, "device": device(installation)}}))
	}
	const phone, tablet = "installation-phone-1", "installation-tablet-1"

	t.Run("new and recognised installation", func(t *testing.T) {
		r := login(phone, "email_code")
		h.expect(r, 200, "")
		token, code := h.codeOf(r, ada)
		h.expect(enter(token, code, tablet), 401, "EMAIL_SIGN_IN_EXPIRED") // bound to the installation
		h.expect(h.sendCode(sharedHost, token, code), 401, "EMAIL_SIGN_IN_EXPIRED")
		h.expect(h.mobile(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/login/email-code/resend", body: map[string]any{"token": token}})), 429, "EMAIL_CODE_COOLDOWN")
		r = enter(token, code, phone)
		h.expect(r, 200, "")
		access := r.data()["access_token"].(string)
		if r := login(phone, "email_code"); r.data()["status"] != "authenticated" {
			t.Fatalf("recognised installation %s", r.raw)
		}
		h.unlock(ada)
		// Removed in the list of devices: asked again.
		_ = access
		r = login(phone, "email_code")
		access = r.data()["session"].(map[string]any)["access_token"].(string)
		devices := h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/me/devices", token: access}).list()
		if len(devices) != 1 {
			t.Fatalf("devices %v", devices)
		}
		h.expect(h.mobile(call{host: sharedHost, method: "DELETE", path: "/api/v1/me/devices/" + devices[0].(map[string]any)["id"].(string), token: access}), 204, "")
		if r := login(phone, "email_code"); r.data()["status"] != "email_code_required" {
			t.Fatalf("a removed device %s", r.raw)
		}
		h.unlock(ada)
	})

	t.Run("an app version without the step", func(t *testing.T) {
		r := login(tablet, "")
		h.expect(r, 200, "")
		if r.data()["status"] != "authenticated" || r.data()["email_code"] != nil {
			t.Fatalf("older app %s", r.raw)
		}
		if n := h.recognized(ada); n != 0 {
			t.Fatalf("%d recognised devices", n)
		}
		if ha.count(`SELECT count(*) FROM audit_logs WHERE action = 'user.login' AND changes->>'new_device' = 'older_app'`) != 1 {
			t.Fatal("the exception is not in the audit log")
		}
		h.expect(h.signInSwitch(map[string]any{"email_code_older_apps": false}), 200, "")
		r = login(tablet, "")
		h.expect(r, 409, "UPDATE_REQUIRED")
		if !strings.Contains(string(r.raw), "güncelleyin") {
			t.Fatalf("message %s", r.raw)
		}
		h.expect(h.signInSwitch(map[string]any{"email_code_older_apps": true}), 200, "")
		h.expect(login(tablet, ""), 200, "")
		// The minimum version closes it too, per platform.
		h.expect(h.adminDo(call{method: "PUT", path: "/mobile-app/versions", body: map[string]any{
			"ios":     map[string]any{"latest_version": "1.0.2", "minimum_version": "1.0.1"},
			"android": map[string]any{"latest_version": "1.0.3", "minimum_version": "1.0.3"}}}), 200, "")
		open := h.adminDo(call{method: "GET", path: "/settings/sign-in"}).data()["email_code"].(map[string]any)["older_apps_open"].([]any)
		if len(open) != 1 || open[0] != "ios" {
			t.Fatalf("open for %v", open)
		}
		h.expect(login(tablet, ""), 409, "UPDATE_REQUIRED")
		// The new version signs in with the code; recognised, the old one too.
		r = login(tablet, "email_code")
		token, code := h.codeOf(r, ada)
		h.expect(enter(token, code, tablet), 200, "")
		h.expect(login(tablet, ""), 200, "")
	})
}

const (
	testAppleApp = "ABCDE12345.tech.messora.app"
	testCert     = "14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5"
	testApkHash  = "android:apk-key-hash:FG3pg8VzBlDY7rmVLzT8ZBagg0LmHb6oigSWsj_PROU" // gitleaks:allow (a public example certificate)
)

// roundTrip answers for the base domain's association files.
type roundTrip func(r *http.Request) (status int, contentType, body string)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) {
	status, ct, body := f(r)
	return &http.Response{StatusCode: status, Header: http.Header{"Content-Type": {ct}, "Location": {"https://elsewhere.test/"}},
		Body: io.NopCloser(strings.NewReader(body)), Request: r}, nil
}

func TestMobilePasskeys(t *testing.T) {
	h := newHarnessWith(t, func(cfg *config.Config) {
		cfg.MobileAppleAppIDs, cfg.MobileAndroidCerts = testAppleApp, testCert
	})
	ha := h.sharedTenant("appkey-co", "growth")
	const ada = "ada@appkey.test"
	owner := ha.sharedOwner(ada)
	ha.enrolTOTP(owner)
	a := passkeytest.New()
	webCred := ha.addPasskey(a, sharedHost, owner, "MacBook")
	const iosOrigin = "https://" + testBaseDomain
	caps := func(host string) any {
		return h.mobile(call{host: host, method: "GET", path: "/api/v1/mobile/auth/capabilities"}).data()["passkeys"]
	}
	options := func(platform string) call {
		return call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/passkey/options", noBFF: true, body: map[string]any{"platform": platform}}
	}
	login := func(started, finished, origin string, cred *passkeytest.Credential) resp {
		t.Helper()
		ceremony, opts := h.passkeyOptions(options(started))
		answer, err := a.Get(opts, origin, cred)
		if err != nil {
			t.Fatal(err)
		}
		d := device("installation-passkey-1")
		d["platform"] = finished
		return h.mobile(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/passkey/login",
			body: map[string]any{"ceremony_token": ceremony, "credential": answer, "device": d}}))
	}

	t.Run("the switch needs both association files", func(t *testing.T) {
		if caps(sharedHost) != false {
			t.Fatal("offered while switched off")
		}
		h.expect(h.mobile(options("ios")), 404, "PASSKEYS_UNAVAILABLE")
		apple := `{"webcredentials":{"apps":["` + testAppleApp + `"]}}`
		android := `[{"relation":["delegate_permission/common.get_login_creds"],"target":{"namespace":"android_app","package_name":"tech.messora.app","sha256_cert_fingerprints":["` + testCert + `"]}}]`
		status, ct := 200, "application/json"
		h.svc.identity.SetAssociationClient(&http.Client{Transport: roundTrip(func(r *http.Request) (int, string, string) {
			if r.URL.Scheme != "https" || r.URL.Host != testBaseDomain {
				t.Errorf("fetched %s", r.URL)
			}
			if strings.HasSuffix(r.URL.Path, "assetlinks.json") {
				return status, ct, android
			}
			return status, ct, apple
		})})
		on := map[string]any{"app_passkeys": true}
		status = 301
		h.expect(h.signInSwitch(on), 422, "VALIDATION_ERROR")
		status, ct = 200, "text/html"
		h.expect(h.signInSwitch(on), 422, "VALIDATION_ERROR")
		ct = "application/json"
		good := android
		android = strings.Replace(good, "get_login_creds", "handle_all_urls", 1)
		h.expect(h.signInSwitch(on), 422, "VALIDATION_ERROR")
		android = good
		h.expect(h.signInSwitch(on), 200, "")
		if caps(sharedHost) != true || caps("messora.test") != false { // a custom domain has none
			t.Fatal("capabilities")
		}
	})

	t.Run("sign-in with the panel's passkey, both factors", func(t *testing.T) {
		for platform, origin := range map[string]string{"ios": iosOrigin, "android": testApkHash} {
			r := login(platform, platform, origin, webCred)
			h.expect(r, 200, "")
			access := r.data()["access_token"].(string)
			if me := h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/me", token: access}); me.status != 200 {
				t.Fatalf("me %s", me.raw)
			}
		}
	})

	t.Run("other origins and platforms are refused", func(t *testing.T) {
		for _, c := range [][2]string{
			{"ios", "https://" + sharedHost}, {"ios", "https://evil." + testBaseDomain}, {"ios", testApkHash},
			{"android", iosOrigin}, {"android", "https://" + sharedHost},
			{"android", "android:apk-key-hash:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"},
			{"android", testApkHash + "="},
		} {
			h.expect(login(c[0], c[0], c[1], webCred), 401, "PASSKEY_INVALID")
		}
		h.expect(login("ios", "android", testApkHash, webCred), 401, "PASSKEY_INVALID")
		// The panel takes no native origin, nor a ceremony of the app.
		h.expect(h.passkeyLogin(a, sharedHost, iosOrigin, webCred), 401, "PASSKEY_INVALID")
		h.expect(h.passkeyLogin(a, sharedHost, testApkHash, webCred), 401, "PASSKEY_INVALID")
		ceremony, opts := h.passkeyOptions(options("ios"))
		answer, _ := a.Get(opts, "https://"+sharedHost, webCred)
		h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/passkey/login", body: map[string]any{"ceremony_token": ceremony, "credential": answer}})), 422, "VALIDATION_ERROR")
	})

	t.Run("register, list, rename and remove in the app", func(t *testing.T) {
		access := login("android", "android", testApkHash, webCred).data()["access_token"].(string)
		m := func(method, path string, body any) resp {
			return h.mobile(call{host: sharedHost, method: method, path: "/api/v1/me/passkeys" + path, token: access, body: body})
		}
		if _, err := h.owner.Exec(h.ctx(), `UPDATE user_sessions SET reauth_at = NULL, created_at = now() - interval '1 day'`); err != nil {
			t.Fatal(err)
		}
		h.expect(m("POST", "/options", nil), 403, "REAUTH_REQUIRED")
		if _, err := h.owner.Exec(h.ctx(), `UPDATE user_sessions SET reauth_at = now()`); err != nil {
			t.Fatal(err)
		}
		register := func(origin string) (resp, *passkeytest.Credential) {
			r := m("POST", "/options", nil)
			h.expect(r, 200, "")
			answer, cred, err := passkeytest.New().Create(r.data()["options"].(map[string]any), origin)
			if err != nil {
				t.Fatal(err)
			}
			return m("POST", "", map[string]any{"ceremony_token": r.data()["ceremony_token"], "name": "Pixel", "credential": answer}), cred
		}
		for _, origin := range []string{iosOrigin, "https://" + sharedHost, "https://evil.test"} {
			r, _ := register(origin)
			h.expect(r, 422, "VALIDATION_ERROR")
		}
		r, _ := register(testApkHash)
		h.expect(r, 201, "")
		id := r.data()["id"].(string)
		if n := len(m("GET", "", nil).list()); n != 2 {
			t.Fatalf("%d passkeys", n)
		}
		h.expect(m("PATCH", "/"+id, map[string]any{"name": "Pixel 9"}), 200, "")
		h.expect(m("DELETE", "/"+id, nil), 204, "")
	})

	t.Run("switched off again", func(t *testing.T) {
		h.expect(h.signInSwitch(map[string]any{"app_passkeys": false}), 200, "")
		h.expect(h.mobile(options("ios")), 404, "PASSKEYS_UNAVAILABLE")
	})
}
