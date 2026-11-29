//go:build integration

package app

import (
	"strings"
	"testing"
	"time"

	"github.com/pquerna/otp/totp"

	"github.com/furkanmeclis/messora-app-go/internal/testutil/passkeytest"
)

// Phase 18 P7: passkeys (WebAuthn) with a software authenticator.

// passkeyOptions starts a ceremony and returns its token and options.
func (h *harness) passkeyOptions(c call) (string, map[string]any) {
	h.t.Helper()
	r := h.do(fromNewIP(c))
	h.expect(r, 200, "")
	return r.data()["ceremony_token"].(string), r.data()["options"].(map[string]any)
}

// addPasskey registers a passkey for the session at host (re-authenticating
// first) and returns the authenticator's credential.
func (h *harness) addPasskey(a *passkeytest.Authenticator, host, token, name string) *passkeytest.Credential {
	h.t.Helper()
	h.expect(h.do(call{host: host, method: "POST", path: "/api/v1/auth/reauth", token: token, body: map[string]any{"password": ownerPassword}}), 200, "")
	ceremony, opts := h.passkeyOptions(call{host: host, method: "POST", path: "/api/v1/me/passkeys/options", token: token})
	resp, cred, err := a.Create(opts, "https://"+host)
	if err != nil {
		h.t.Fatal(err)
	}
	r := h.do(call{host: host, method: "POST", path: "/api/v1/me/passkeys", token: token, body: map[string]any{"ceremony_token": ceremony, "name": name, "credential": resp}})
	h.expect(r, 201, "")
	return cred
}

// passkeyLogin signs in with the authenticator at host (answering for
// origin) and returns the response.
func (h *harness) passkeyLogin(a *passkeytest.Authenticator, host, origin string, cred *passkeytest.Credential) resp {
	h.t.Helper()
	ceremony, opts := h.passkeyOptions(call{host: host, method: "POST", path: "/api/v1/auth/passkey/options"})
	answer, err := a.Get(opts, origin, cred)
	if err != nil {
		h.t.Fatal(err)
	}
	return h.do(fromNewIP(call{host: host, method: "POST", path: "/api/v1/auth/passkey/login", body: map[string]any{"ceremony_token": ceremony, "credential": answer}}))
}

func TestPasskeys(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	ha := h.sharedTenant("passkey-co", "growth")
	owner := ha.sharedOwner("ada@passkey.test")
	ha.enrolTOTP(owner) // a passkey sign-in asks no code even then
	a := passkeytest.New()

	t.Run("only the platform's own hosts offer passkeys", func(t *testing.T) {
		if caps := h.do(call{host: sharedHost, method: "GET", path: "/api/v1/auth/capabilities"}).data(); caps["passkeys"] != true {
			t.Fatalf("shared host capabilities %v", caps)
		}
		// Tenant #1 at messora.test stands for a custom domain: not under
		// the base domain, so not the passkeys' RP ID.
		if caps := h.do(call{method: "GET", path: "/api/v1/auth/capabilities"}).data(); caps["passkeys"] != false {
			t.Fatalf("custom domain capabilities %v", caps)
		}
		h.expect(h.do(call{method: "POST", path: "/api/v1/auth/passkey/options"}), 404, "PASSKEYS_UNAVAILABLE")
		// Workspace and admin ceremonies stay on their own hosts.
		h.expect(h.do(call{host: adminHost, method: "POST", path: "/api/v1/auth/passkey/options"}), 404, "")
		h.expect(h.do(call{host: sharedHost, method: "POST", path: "/api/v1/platform/auth/passkey/options"}), 404, "")
	})

	var cred *passkeytest.Credential
	t.Run("registration needs re-authentication and verifies the answer", func(t *testing.T) {
		h.dropReauth(owner)
		h.expect(ha.do(call{method: "POST", path: "/api/v1/me/passkeys/options", token: owner}), 403, "REAUTH_REQUIRED")
		cred = ha.addPasskey(a, sharedHost, owner, "MacBook")
		list := ha.do(call{method: "GET", path: "/api/v1/me/passkeys", token: owner}).list()
		if len(list) != 1 || list[0].(map[string]any)["name"] != "MacBook" || list[0].(map[string]any)["last_used_at"] != nil {
			t.Fatalf("passkeys %v", list)
		}
		if m, _ := h.mailTo("ada@passkey.test"); !strings.Contains(m.Subject, "giriş yöntemi") && !strings.Contains(m.Subject, "sign-in method") {
			t.Fatalf("notice %q", m.Subject)
		}
		// A ceremony is used once; an answer without user verification or
		// from another origin is refused.
		ceremony, opts := ha.passkeyOptions(call{method: "POST", path: "/api/v1/me/passkeys/options", token: owner})
		answer, _, _ := a.Create(opts, "https://"+sharedHost)
		ha.expect(ha.do(call{method: "POST", path: "/api/v1/me/passkeys", token: owner, body: map[string]any{"ceremony_token": ceremony, "name": "Twice", "credential": answer}}), 201, "")
		ha.expect(ha.do(call{method: "POST", path: "/api/v1/me/passkeys", token: owner, body: map[string]any{"ceremony_token": ceremony, "name": "Twice", "credential": answer}}), 422, "VALIDATION_ERROR")
		ceremony, opts = ha.passkeyOptions(call{method: "POST", path: "/api/v1/me/passkeys/options", token: owner})
		answer, _, _ = (&passkeytest.Authenticator{NoUV: true}).Create(opts, "https://"+sharedHost)
		ha.expect(ha.do(call{method: "POST", path: "/api/v1/me/passkeys", token: owner, body: map[string]any{"ceremony_token": ceremony, "name": "No PIN", "credential": answer}}), 422, "VALIDATION_ERROR")
		ceremony, opts = ha.passkeyOptions(call{method: "POST", path: "/api/v1/me/passkeys/options", token: owner})
		answer, _, _ = a.Create(opts, "https://evil."+testBaseDomain)
		ha.expect(ha.do(call{method: "POST", path: "/api/v1/me/passkeys", token: owner, body: map[string]any{"ceremony_token": ceremony, "name": "Evil", "credential": answer}}), 422, "VALIDATION_ERROR")
	})

	t.Run("usernameless sign-in at the shared host, no TOTP step", func(t *testing.T) {
		r := h.passkeyLogin(a, sharedHost, "https://"+sharedHost, cred)
		h.expect(r, 200, "")
		session := r.data()["session_token"].(string)
		me := h.do(call{host: sharedHost, method: "GET", path: "/api/v1/me", token: session}).data()
		if me["tenant"].(map[string]any)["id"] != ha.tenantID.String() || me["mfa_required"] != false {
			t.Fatalf("me %v", me)
		}
		list := ha.do(call{method: "GET", path: "/api/v1/me/passkeys", token: owner}).list()
		if list[0].(map[string]any)["last_used_at"] == nil {
			t.Fatalf("last use not recorded: %v", list)
		}
	})

	t.Run("challenges are single use and bound to origin and host", func(t *testing.T) {
		ceremony, opts := h.passkeyOptions(call{host: sharedHost, method: "POST", path: "/api/v1/auth/passkey/options"})
		answer, _ := a.Get(opts, "https://"+sharedHost, cred)
		body := map[string]any{"ceremony_token": ceremony, "credential": answer}
		h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/passkey/login", body: body})), 200, "")
		// The same answer again: the ceremony is gone.
		h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/passkey/login", body: body})), 422, "VALIDATION_ERROR")
		// The old answer with a new ceremony: its challenge does not match.
		fresh, _ := h.passkeyOptions(call{host: sharedHost, method: "POST", path: "/api/v1/auth/passkey/options"})
		h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/passkey/login",
			body: map[string]any{"ceremony_token": fresh, "credential": answer}})), 401, "PASSKEY_INVALID")
		// An answer collected at another origin.
		h.expect(h.passkeyLogin(a, sharedHost, "https://evil."+testBaseDomain, cred), 401, "PASSKEY_INVALID")
		// A ceremony started at the shared host does not finish elsewhere.
		hc := h.sharedTenant("other-co", "enterprise")
		otherHost := h.kurumsal(hc.tenantID, "otherco")
		ceremony, opts = h.passkeyOptions(call{host: sharedHost, method: "POST", path: "/api/v1/auth/passkey/options"})
		answer, _ = a.Get(opts, "https://"+otherHost, cred)
		h.expect(h.do(fromNewIP(call{host: otherHost, method: "POST", path: "/api/v1/auth/passkey/login",
			body: map[string]any{"ceremony_token": ceremony, "credential": answer}})), 422, "VALIDATION_ERROR")
		// Another company's own address: the passkey is valid, the person is
		// no member there (as a wrong password).
		h.expect(h.passkeyLogin(a, otherHost, "https://"+otherHost, cred), 401, "INVALID_CREDENTIALS")
	})

	t.Run("a Kurumsal address signs in with the same passkey", func(t *testing.T) {
		host := h.kurumsal(ha.tenantID, "passkeyco")
		r := h.passkeyLogin(a, host, "https://"+host, cred)
		h.expect(r, 200, "")
		session := r.data()["session_token"].(string)
		me := h.do(call{host: host, method: "GET", path: "/api/v1/me", token: session}).data()
		if me["tenant"].(map[string]any)["id"] != ha.tenantID.String() {
			t.Fatalf("me %v", me)
		}
		// The session belongs to that address only.
		h.expect(h.do(call{host: "otherco." + testBaseDomain, method: "GET", path: "/api/v1/me", token: session}), 401, "")
	})

	t.Run("rename and delete", func(t *testing.T) {
		list := ha.do(call{method: "GET", path: "/api/v1/me/passkeys", token: owner}).list()
		id := list[0].(map[string]any)["id"].(string)
		r := ha.do(call{method: "PATCH", path: "/api/v1/me/passkeys/" + id, token: owner, body: map[string]any{"name": "Work laptop"}})
		ha.expect(r, 200, "")
		if r.data()["name"] != "Work laptop" {
			t.Fatalf("rename %s", r.raw)
		}
		// Another person cannot touch it.
		hb := h.sharedTenant("third-co", "growth")
		other := hb.sharedOwner("bob@passkey.test")
		hb.expect(hb.do(call{method: "PATCH", path: "/api/v1/me/passkeys/" + id, token: other, body: map[string]any{"name": "Mine"}}), 404, "")
		ha.expect(ha.do(call{method: "DELETE", path: "/api/v1/me/passkeys/" + id, token: owner}), 204, "")
		h.expect(h.passkeyLogin(a, sharedHost, "https://"+sharedHost, cred), 401, "PASSKEY_INVALID")
	})

	t.Run("platform admins: TOTP first, then passkeys on the admin host", func(t *testing.T) {
		token, secret := h.platformAdminWithSecret("pk-admin@messora.test")
		code := func(d time.Duration) string { c, _ := totp.GenerateCode(secret, time.Now().Add(d)); return c }
		h.expect(h.do(call{host: adminHost, method: "POST", path: "/api/v1/platform/me/passkeys/options", token: token, body: map[string]any{"code": "000000"}}), 401, "MFA_INVALID")
		ceremony, opts := h.passkeyOptions(call{host: adminHost, method: "POST", path: "/api/v1/platform/me/passkeys/options", token: token, body: map[string]any{"code": code(30 * time.Second)}})
		admin := passkeytest.New()
		answer, acred, err := admin.Create(opts, "https://"+adminHost)
		if err != nil {
			t.Fatal(err)
		}
		r := h.do(call{host: adminHost, method: "POST", path: "/api/v1/platform/me/passkeys", token: token, body: map[string]any{"ceremony_token": ceremony, "name": "YubiKey", "credential": answer}})
		h.expect(r, 201, "")
		pid := r.data()["id"].(string)
		ceremony, opts = h.passkeyOptions(call{host: adminHost, method: "POST", path: "/api/v1/platform/auth/passkey/options"})
		answer, _ = admin.Get(opts, "https://"+adminHost, acred)
		r = h.do(fromNewIP(call{host: adminHost, method: "POST", path: "/api/v1/platform/auth/passkey/login", body: map[string]any{"ceremony_token": ceremony, "credential": answer}}))
		h.expect(r, 200, "")
		session := r.data()["session_token"].(string)
		me := h.do(call{host: adminHost, method: "GET", path: "/api/v1/platform/me", token: session}).data()
		if me["mfa_required"] != false {
			t.Fatalf("platform me %v", me)
		}
		// The workspace sign-in does not take a platform passkey for a
		// person who is no member anywhere.
		h.expect(h.passkeyLogin(admin, sharedHost, "https://"+sharedHost, acred), 401, "INVALID_CREDENTIALS")
		h.expect(h.do(call{host: adminHost, method: "POST", path: "/api/v1/platform/me/passkeys/" + pid + "/delete", token: token, body: map[string]any{"code": code(-30 * time.Second)}}), 204, "")
	})
}

// dropReauth ends the session's recent re-authentication (a new session
// from accepting an invitation counts as confirmed).
func (h *harness) dropReauth(token string) {
	h.t.Helper()
	if _, err := h.owner.Exec(h.ctx(), `UPDATE user_sessions SET reauth_at = NULL WHERE token_hash = $1`, sha(token)); err != nil {
		h.t.Fatal(err)
	}
}

// platformAdminWithSecret is platformAdmin that also returns the TOTP secret.
func (h *harness) platformAdminWithSecret(email string) (string, string) {
	h.t.Helper()
	if _, _, err := h.svc.identity.CreatePlatformAdmin(h.ctx(), email, "Platform Admin", ownerPassword); err != nil {
		h.t.Fatal(err)
	}
	r := h.do(fromNewIP(call{host: adminHost, method: "POST", path: "/api/v1/platform/auth/login", body: map[string]any{"email": email, "password": ownerPassword}}))
	h.expect(r, 200, "")
	token := r.data()["session"].(map[string]any)["session_token"].(string)
	r = h.do(call{host: adminHost, method: "POST", path: "/api/v1/platform/me/mfa/totp", token: token})
	h.expect(r, 200, "")
	secret := r.data()["secret"].(string)
	code, _ := totp.GenerateCode(secret, time.Now())
	h.expect(h.do(call{host: adminHost, method: "POST", path: "/api/v1/platform/me/mfa/totp/confirm", token: token, body: map[string]any{"code": code}}), 200, "")
	return token, secret
}
