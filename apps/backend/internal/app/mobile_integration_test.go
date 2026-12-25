//go:build integration

package app

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coreos/go-oidc/v3/oidc/oidctest"
	"github.com/pquerna/otp/totp"
)

// The mobile app's backend (docs/MOBILE.md): native sign-in, rotating
// refresh tokens bound to a device, workspaces and hosts, Google ID
// tokens, devices and mobile push through Expo.

const agentPassword = "Correct-horse-staple-9" // gitleaks:allow (test fixture), as h.invite

// device is the app's description of an installation.
func device(installation string) map[string]any {
	return map[string]any{"installation_id": installation, "platform": "android", "name": "Pixel 9",
		"os_version": "16", "app_version": "1.0.0", "locale": "tr-TR"}
}

// mobile is a call of the app: straight from a phone, not through the
// panel.
func (h *harness) mobile(c call) resp {
	h.t.Helper()
	c.noBFF = true
	return h.do(c)
}

// mobileLogin signs installation in at host with email and password.
func (h *harness) mobileLogin(host, email, password, installation string, extra map[string]any) resp {
	h.t.Helper()
	body := map[string]any{"email": email, "password": password, "device": device(installation)}
	for k, v := range extra {
		body[k] = v
	}
	return h.mobile(call{host: host, method: "POST", path: "/api/v1/mobile/auth/login", body: body})
}

// mobileSession signs in (no second factor) and returns the session.
func (h *harness) mobileSession(host, email, password, installation string, extra map[string]any) map[string]any {
	h.t.Helper()
	r := h.mobileLogin(host, email, password, installation, extra)
	h.expect(r, 200, "")
	if r.data()["status"] != "authenticated" {
		h.t.Fatalf("mobile login %s", r.raw)
	}
	return r.data()["session"].(map[string]any)
}

func (h *harness) mobileRefresh(host, refresh, installation string) resp {
	h.t.Helper()
	return h.mobile(call{host: host, method: "POST", path: "/api/v1/mobile/auth/refresh",
		body: map[string]any{"refresh_token": refresh, "installation_id": installation}})
}

func str(m map[string]any, k string) string { s, _ := m[k].(string); return s }

func TestMobileSignInRefreshAndDevices(t *testing.T) {
	h := newHarness(t) // tenant #1 at its own address messora.test
	owner, secret := h.setupOwner()
	_, agentID := h.invite(owner, "ali@example.com", "agent")
	const inst = "install-0001-aaaaaaaa"

	t.Run("capabilities at a workspace's own address name it", func(t *testing.T) {
		r := h.mobile(call{method: "GET", path: "/api/v1/mobile/auth/capabilities"})
		h.expect(r, 200, "")
		ws, _ := r.data()["workspace"].(map[string]any)
		g := r.data()["google"].(map[string]any)
		if ws == nil || ws["id"] != h.tenantID.String() || g["enabled"] != false || r.data()["passkeys"] != false {
			t.Fatalf("capabilities %s", r.raw)
		}
	})

	var ownerMobile string
	t.Run("password and the second factor", func(t *testing.T) {
		h.expect(h.mobileLogin(h.host, "owner@example.com", "wrong-password-123", inst, nil), 401, "INVALID_CREDENTIALS")
		r := h.mobileLogin(h.host, "owner@example.com", ownerPassword, inst, nil)
		h.expect(r, 200, "")
		mfa := str(r.data(), "mfa_token")
		if r.data()["status"] != "mfa_required" || mfa == "" || r.data()["session"] != nil {
			t.Fatalf("login %s", r.raw)
		}
		h.expect(h.mobile(call{method: "POST", path: "/api/v1/mobile/auth/login/mfa",
			body: map[string]any{"mfa_token": mfa, "code": "000000", "device": device(inst)}}), 401, "")
		code, _ := totp.GenerateCode(secret, time.Now().Add(30*time.Second)) // next step: not used during enrolment
		r = h.mobile(call{method: "POST", path: "/api/v1/mobile/auth/login/mfa",
			body: map[string]any{"mfa_token": mfa, "code": code, "device": device(inst)}})
		h.expect(r, 200, "")
		s := r.data()
		if !strings.HasPrefix(str(s, "access_token"), "msa_") || !strings.HasPrefix(str(s, "refresh_token"), "msf_") ||
			s["workspace"].(map[string]any)["id"] != h.tenantID.String() || len(s["workspaces"].([]any)) != 1 {
			t.Fatalf("session %s", r.raw)
		}
		ownerMobile = str(s, "access_token")
		me := h.mobile(call{method: "GET", path: "/api/v1/me", token: ownerMobile})
		h.expect(me, 200, "")
		if me.data()["user"].(map[string]any)["email"] != "owner@example.com" {
			t.Fatalf("me %s", me.raw)
		}
	})

	sess := h.mobileSession(h.host, "ali@example.com", agentPassword, inst, nil)
	access, refresh := str(sess, "access_token"), str(sess, "refresh_token")

	t.Run("mobile tokens reach the x-mobile operations only", func(t *testing.T) {
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/conversations", token: access}), 200, "")
		// Web push subscriptions (browser only) and billing are not in the subset.
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me/push-subscriptions", token: access}), 403, "MOBILE_NOT_AVAILABLE")
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/billing", token: ownerMobile}), 403, "MOBILE_NOT_AVAILABLE")
		// A panel session is honoured through the panel only, never from a phone.
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: owner}), 401, "")
		// The device operations are for mobile sessions.
		h.expect(h.do(call{method: "GET", path: "/api/v1/mobile/device", token: owner}), 403, "MOBILE_SESSION_REQUIRED")
	})

	t.Run("refresh rotates both tokens", func(t *testing.T) {
		r := h.mobileRefresh(h.host, refresh, inst)
		h.expect(r, 200, "")
		next := r.data()
		if str(next, "access_token") == access || str(next, "refresh_token") == refresh || next["session_id"] != sess["session_id"] {
			t.Fatalf("refresh %s", r.raw)
		}
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: access}), 401, "")
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: str(next, "access_token")}), 200, "")

		// Within the grace window the token just used gives the same pair.
		r = h.mobileRefresh(h.host, refresh, inst)
		h.expect(r, 200, "")
		if str(r.data(), "access_token") != str(next, "access_token") || str(r.data(), "refresh_token") != str(next, "refresh_token") {
			t.Fatalf("grace answer %s, want the pair of %v", r.raw, next)
		}
		access, refresh = str(next, "access_token"), str(next, "refresh_token")
	})

	t.Run("two refreshes that race get the same pair", func(t *testing.T) {
		var wg sync.WaitGroup
		got := make([]resp, 2)
		for i := range got {
			wg.Add(1)
			go func() {
				defer wg.Done()
				got[i] = h.mobileRefresh(h.host, refresh, inst)
			}()
		}
		wg.Wait()
		for _, r := range got {
			if r.status != 200 {
				t.Fatalf("racing refresh %d %s", r.status, r.raw)
			}
		}
		if str(got[0].data(), "refresh_token") != str(got[1].data(), "refresh_token") || str(got[0].data(), "access_token") != str(got[1].data(), "access_token") {
			t.Fatalf("racing refreshes got different pairs: %s / %s", got[0].raw, got[1].raw)
		}
		access, refresh = str(got[0].data(), "access_token"), str(got[0].data(), "refresh_token")
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: access}), 200, "")
	})

	t.Run("an expired access token asks for a refresh", func(t *testing.T) {
		if _, err := h.owner.Exec(context.Background(), `UPDATE user_sessions SET access_expires_at = now() - interval '1 second' WHERE id = $1`, sess["session_id"]); err != nil {
			t.Fatal(err)
		}
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: access}), 401, "ACCESS_TOKEN_EXPIRED")
		r := h.mobileRefresh(h.host, refresh, inst)
		h.expect(r, 200, "")
		access, refresh = str(r.data(), "access_token"), str(r.data(), "refresh_token")
	})

	reuses := func() int {
		return h.count(`SELECT count(*) FROM audit_logs WHERE action = 'user.mobile_refresh_reuse'`)
	}

	t.Run("an older token presented again ends the whole family", func(t *testing.T) {
		r := h.mobileRefresh(h.host, refresh, inst)
		h.expect(r, 200, "")
		mid := str(r.data(), "refresh_token")
		r = h.mobileRefresh(h.host, mid, inst)
		h.expect(r, 200, "")
		latestAccess, latestRefresh := str(r.data(), "access_token"), str(r.data(), "refresh_token")
		// refresh is two rotations old: no grace, the session ends.
		before := reuses()
		h.expect(h.mobileRefresh(h.host, refresh, inst), 401, "REFRESH_INVALID")
		if reuses() != before+1 {
			t.Fatal("reuse not audited")
		}
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: latestAccess}), 401, "")
		h.expect(h.mobileRefresh(h.host, latestRefresh, inst), 401, "REFRESH_INVALID")
	})

	t.Run("reuse after the grace window, and another installation", func(t *testing.T) {
		s := h.mobileSession(h.host, "ali@example.com", agentPassword, inst, nil)
		r := h.mobileRefresh(h.host, str(s, "refresh_token"), inst)
		h.expect(r, 200, "")
		if _, err := h.owner.Exec(context.Background(), `UPDATE mobile_refresh_tokens SET used_at = now() - interval '1 minute' WHERE used_at IS NOT NULL`); err != nil {
			t.Fatal(err)
		}
		h.expect(h.mobileRefresh(h.host, str(s, "refresh_token"), inst), 401, "REFRESH_INVALID")
		h.expect(h.mobileRefresh(h.host, str(r.data(), "refresh_token"), inst), 401, "REFRESH_INVALID")

		s = h.mobileSession(h.host, "ali@example.com", agentPassword, inst, nil)
		h.expect(h.mobileRefresh(h.host, str(s, "refresh_token"), "another-installation-01"), 401, "REFRESH_INVALID")
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: str(s, "access_token")}), 401, "")
		h.expect(h.mobileRefresh(h.host, "msf_not-a-token-at-all-0000", inst), 401, "REFRESH_INVALID")
	})

	t.Run("devices: registered, listed on the web, revoked", func(t *testing.T) {
		s := h.mobileSession(h.host, "ali@example.com", agentPassword, inst, nil)
		tok := str(s, "access_token")
		h.expect(h.mobile(call{method: "PUT", path: "/api/v1/mobile/device", token: tok, body: map[string]any{"push_token": "not-an-expo-token"}}), 422, "VALIDATION_ERROR")
		r := h.mobile(call{method: "PUT", path: "/api/v1/mobile/device", token: tok,
			body: map[string]any{"push_token": "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]", "app_version": "1.0.1"}})
		h.expect(r, 200, "")
		if r.data()["push"] != true || r.data()["current"] != true || r.data()["app_version"] != "1.0.1" {
			t.Fatalf("device %s", r.raw)
		}
		devID := str(r.data(), "id")
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/mobile/device", token: tok}), 200, "")

		// The person's panel session (signed in on the web) sees the device.
		web := h.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/login", body: map[string]any{"email": "ali@example.com", "password": agentPassword}}))
		h.expect(web, 200, "")
		webTok := web.data()["session"].(map[string]any)["session_token"].(string)
		r = h.do(call{method: "GET", path: "/api/v1/me/devices", token: webTok})
		h.expect(r, 200, "")
		if len(r.list()) != 1 || r.list()[0].(map[string]any)["id"] != devID || r.list()[0].(map[string]any)["current"] != false {
			t.Fatalf("devices %s", r.raw)
		}
		r = h.do(call{method: "GET", path: "/api/v1/me/sessions", token: webTok})
		h.expect(r, 200, "")
		withDevice := 0
		for _, it := range r.list() {
			if d, _ := it.(map[string]any)["device"].(map[string]any); d != nil && d["id"] == devID {
				withDevice++
			}
		}
		if withDevice != 1 {
			t.Fatalf("sessions %s", r.raw)
		}
		// Another member cannot see or revoke it.
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/me/devices/" + devID, token: owner}), 404, "NOT_FOUND")
		if l := h.do(call{method: "GET", path: "/api/v1/me/devices", token: owner}).list(); len(l) != 1 {
			// The owner's own device of the second-factor sign-in.
			t.Fatalf("owner's devices %v", l)
		}

		h.expect(h.do(call{method: "DELETE", path: "/api/v1/me/devices/" + devID, token: webTok}), 204, "")
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: tok}), 401, "")
		h.expect(h.mobileRefresh(h.host, str(s, "refresh_token"), inst), 401, "REFRESH_INVALID")
		if h.count(`SELECT count(*) FROM mobile_devices WHERE id = $1`, devID) != 0 {
			t.Fatal("revoked device kept")
		}

		// Signing out in the app forgets the device.
		s = h.mobileSession(h.host, "ali@example.com", agentPassword, inst, nil)
		h.expect(h.mobile(call{method: "POST", path: "/api/v1/auth/logout", token: str(s, "access_token")}), 204, "")
		if h.count(`SELECT count(*) FROM mobile_devices WHERE user_id = $1`, agentID) != 0 {
			t.Fatal("device kept after sign-out")
		}
	})
}

func TestMobileWorkspacesAndHosts(t *testing.T) {
	h := newHarness(t) // tenant #1 at messora.test
	h.setupOwner()
	ha := h.sharedTenant("alpha-co", "growth")
	hb := h.sharedTenant("beta-co", "growth")
	ownerA := ha.sharedOwner("ada@alpha.test")
	ownerB := hb.sharedOwner("owner@beta.test")
	// Ada is in A (owner) and in B (agent).
	r := hb.do(call{method: "POST", path: "/api/v1/invitations", token: ownerB, body: map[string]any{"email": "ada@alpha.test", "role": "agent"}})
	hb.expect(r, 201, "")
	link := r.data()["accept_url"].(string)
	tok := linkToken(link)
	hb.expect(hb.do(hb.hint(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": tok, "password": ownerPassword}})), 201, "")
	contactA := ha.created(ownerA, "/api/v1/contacts", map[string]any{"phone": "+905551112233", "name": "Alpha customer"})
	const inst = "install-0002-bbbbbbbb"

	t.Run("the shared host: no workspace in the capabilities", func(t *testing.T) {
		r := h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/mobile/auth/capabilities"})
		h.expect(r, 200, "")
		if r.data()["workspace"] != nil {
			t.Fatalf("capabilities %s", r.raw)
		}
	})

	var sessB map[string]any
	t.Run("the shared host opens the workspace asked for", func(t *testing.T) {
		sessB = h.mobileSession(sharedHost, "ada@alpha.test", ownerPassword, inst, map[string]any{"workspace": hb.tenantID.String()})
		if sessB["workspace"].(map[string]any)["id"] != hb.tenantID.String() || len(sessB["workspaces"].([]any)) != 2 {
			t.Fatalf("session %v", sessB)
		}
		// B's session sees nothing of A.
		r := h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/contacts", token: str(sessB, "access_token")})
		h.expect(r, 200, "")
		if strings.Contains(string(r.raw), contactA) {
			t.Fatalf("B lists A's contact: %s", r.raw)
		}
		h.expect(h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/contacts/" + contactA, token: str(sessB, "access_token")}), 404, "")
		// A workspace the person is not in is never opened.
		s := h.mobileSession(sharedHost, "owner@beta.test", ownerPassword, "install-0003-cccccccc", map[string]any{"workspace": ha.tenantID.String()})
		if s["workspace"].(map[string]any)["id"] != hb.tenantID.String() {
			t.Fatalf("workspace of a non-member %v", s["workspace"])
		}
	})

	t.Run("switching opens another workspace for the same installation", func(t *testing.T) {
		r := h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/switch", token: str(sessB, "access_token"),
			body: map[string]any{"tenant_id": ha.tenantID.String()}})
		h.expect(r, 200, "")
		sessA := r.data()
		if sessA["workspace"].(map[string]any)["id"] != ha.tenantID.String() || sessA["device_id"] == sessB["device_id"] {
			t.Fatalf("switch %s", r.raw)
		}
		r = h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/contacts/" + contactA, token: str(sessA, "access_token")})
		h.expect(r, 200, "")
		// The previous workspace's session stays valid.
		h.expect(h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/me", token: str(sessB, "access_token")}), 200, "")
		// Refresh at the shared host finds each token's own workspace.
		r = h.mobileRefresh(sharedHost, str(sessA, "refresh_token"), inst)
		h.expect(r, 200, "")
		if r.data()["workspace"].(map[string]any)["id"] != ha.tenantID.String() {
			t.Fatalf("refresh %s", r.raw)
		}
		// At another workspace's own address the token is refused.
		h.expect(h.mobileRefresh(h.host, str(r.data(), "refresh_token"), inst), 401, "REFRESH_INVALID")
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: str(r.data(), "access_token")}), 401, "")
		// Not a member: no switch.
		h.expect(h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/switch", token: str(sessB, "access_token"),
			body: map[string]any{"tenant_id": h.tenantID.String()}}), 403, "FORBIDDEN")
		// Only a mobile session switches here.
		h.expect(ha.do(call{method: "POST", path: "/api/v1/mobile/auth/switch", token: ownerA,
			body: map[string]any{"tenant_id": hb.tenantID.String()}}), 403, "MOBILE_SESSION_REQUIRED")
	})

	t.Run("a custom domain signs in to its workspace only", func(t *testing.T) {
		const custom = "chat.alpha.test"
		if _, err := h.owner.Exec(context.Background(), `INSERT INTO tenant_domains (tenant_id, hostname, kind, verified_at) VALUES ($1, $2, 'custom', now())`,
			ha.tenantID, custom); err != nil {
			t.Fatal(err)
		}
		h.svc.tenants.Invalidate()
		r := h.mobile(call{host: custom, method: "GET", path: "/api/v1/mobile/auth/capabilities"})
		h.expect(r, 200, "")
		if ws, _ := r.data()["workspace"].(map[string]any); ws == nil || ws["id"] != ha.tenantID.String() {
			t.Fatalf("capabilities %s", r.raw)
		}
		s := h.mobileSession(custom, "ada@alpha.test", ownerPassword, inst, map[string]any{"workspace": hb.tenantID.String()})
		if s["workspace"].(map[string]any)["id"] != ha.tenantID.String() {
			t.Fatalf("custom domain opened %v", s["workspace"])
		}
		// B's owner is no member of A: not at A's address.
		h.expect(h.mobileLogin(custom, "owner@beta.test", ownerPassword, inst, nil), 401, "INVALID_CREDENTIALS")
		// A's token does not work at B's link or at tenant #1's address.
		h.expect(h.mobile(call{method: "GET", path: "/api/v1/me", token: str(s, "access_token")}), 401, "")
		h.expect(h.mobileRefresh(custom, str(sessB, "refresh_token"), inst), 401, "REFRESH_INVALID")
	})
}

func TestMobileGoogleSignIn(t *testing.T) {
	h := newHarness(t)
	f := newFakeProviders(t)
	h.svc.identity.SetOAuthEndpoints(f.endpoints(), f.srv.Client())
	ha := h.sharedTenant("google-co", "growth")
	ha.sharedOwner("ada@google.test")
	const android, inst = "android-client.apps", "install-0004-dddddddd"

	idToken := func(aud any, azp, nonce, email string) string {
		claims, _ := json.Marshal(map[string]any{"iss": f.srv.URL, "aud": aud, "azp": azp, "sub": "g-" + email, "email": email,
			"email_verified": true, "name": "Ada", "nonce": nonce, "iat": time.Now().Unix(), "exp": time.Now().Add(time.Hour).Unix()})
		return oidctest.SignIDToken(f.key, "k1", "RS256", string(claims))
	}
	nonce := func() string {
		r := h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/google/nonce"})
		h.expect(r, 200, "")
		return str(r.data(), "nonce")
	}
	google := func(token, n string) resp {
		return h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/google",
			body: map[string]any{"id_token": token, "nonce": n, "device": device(inst)}})
	}

	// Google is on for the web, but without a mobile client ID the app
	// does not offer it.
	h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"google": map[string]any{"enabled": true, "client_id": gClient, "client_secret": gSecret}}}), 200, "")
	if g := h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/mobile/auth/capabilities"}).data()["google"].(map[string]any); g["enabled"] != false {
		t.Fatalf("google %v", g)
	}
	h.expect(h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/google/nonce"}), 404, "OAUTH_PROVIDER_DISABLED")
	h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"github": map[string]any{"android_client_ids": []string{"x"}}}}), 422, "VALIDATION_ERROR")
	r := h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"google": map[string]any{"android_client_ids": []string{android, android}, "ios_client_ids": []string{}}}})
	h.expect(r, 200, "")
	if !strings.Contains(string(r.raw), `"android_client_ids":["`+android+`"]`) {
		t.Fatalf("settings %s", r.raw)
	}
	g := h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/mobile/auth/capabilities"}).data()["google"].(map[string]any)
	if g["enabled"] != true || g["web_client_id"] != gClient {
		t.Fatalf("google %v", g)
	}

	t.Run("an ID token for the Android client with the nonce signs in", func(t *testing.T) {
		n := nonce()
		r := google(idToken(android, "", n, "ada@google.test"), n)
		h.expect(r, 200, "")
		if r.data()["status"] != "authenticated" || r.data()["session"].(map[string]any)["workspace"].(map[string]any)["id"] != ha.tenantID.String() {
			t.Fatalf("google %s", r.raw)
		}
		// The nonce was used.
		h.expect(google(idToken(android, "", n, "ada@google.test"), n), 401, "OAUTH_NONCE_INVALID")
	})

	t.Run("after a two-factor reset the password comes first", func(t *testing.T) {
		mark := func(v string) {
			t.Helper()
			if _, err := h.owner.Exec(context.Background(), `UPDATE users SET mfa_setup_required_at = `+v+` WHERE email = 'ada@google.test'`); err != nil {
				t.Fatal(err)
			}
		}
		mark("now()")
		n := nonce()
		h.expect(google(idToken(android, "", n, "ada@google.test"), n), 403, "PASSWORD_SIGN_IN_REQUIRED")
		mark("NULL")
	})

	t.Run("the web client as audience with the Android client as authorized party", func(t *testing.T) {
		n := nonce()
		h.expect(google(idToken(gClient, android, n, "ada@google.test"), n), 200, "")
		n = nonce()
		h.expect(google(idToken(gClient, "someone-else.apps", n, "ada@google.test"), n), 502, "OAUTH_FAILED")
	})

	t.Run("nonce, audience and account are checked", func(t *testing.T) {
		n := nonce()
		h.expect(google(idToken(android, "", "another-nonce-0000000000", "ada@google.test"), n), 502, "OAUTH_FAILED")
		n = nonce()
		h.expect(google(idToken("other-app.apps", "", n, "ada@google.test"), n), 502, "OAUTH_FAILED")
		n = nonce()
		h.expect(google(idToken(android, "", n, "nobody@google.test"), n), 403, "OAUTH_NO_ACCOUNT")
		h.expect(google(idToken(android, "", "msn_never-issued-000000000", "ada@google.test"), "msn_never-issued-000000000"), 401, "OAUTH_NONCE_INVALID")
		// A token signed by somebody else.
		other := newFakeProviders(t)
		n = nonce()
		claims, _ := json.Marshal(map[string]any{"iss": f.srv.URL, "aud": android, "sub": "g-x", "email": "ada@google.test", "email_verified": true,
			"nonce": n, "iat": time.Now().Unix(), "exp": time.Now().Add(time.Hour).Unix()})
		h.expect(google(oidctest.SignIDToken(other.key, "k1", "RS256", string(claims)), n), 502, "OAUTH_FAILED")
	})
}

// fakeExpo is Expo's push service: it records what it receives, answers a
// DeviceNotRegistered ticket for dead tokens and the receipts it is told.
type fakeExpo struct {
	mu       sync.Mutex
	srv      *httptest.Server
	auth     []string
	sent     []map[string]any
	dead     map[string]bool
	receipts map[string]string // ticket id → error ("" = ok)
	seq      int
}

func newFakeExpo(t *testing.T) *fakeExpo {
	f := &fakeExpo{dead: map[string]bool{}, receipts: map[string]string{}}
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		f.mu.Lock()
		defer f.mu.Unlock()
		f.auth = append(f.auth, r.Header.Get("Authorization"))
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/send":
			var msgs []map[string]any
			_ = json.Unmarshal(raw, &msgs)
			tickets := []map[string]any{}
			for _, m := range msgs {
				f.sent = append(f.sent, m)
				if f.dead[m["to"].(string)] {
					tickets = append(tickets, map[string]any{"status": "error", "message": "not registered", "details": map[string]any{"error": "DeviceNotRegistered"}})
					continue
				}
				f.seq++
				tickets = append(tickets, map[string]any{"status": "ok", "id": fmt.Sprintf("ticket-%d", f.seq)})
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"data": tickets})
		case "/getReceipts":
			var in struct{ IDs []string }
			_ = json.Unmarshal(raw, &in)
			out := map[string]any{}
			for _, id := range in.IDs {
				if e, ok := f.receipts[id]; ok && e != "" {
					out[id] = map[string]any{"status": "error", "details": map[string]any{"error": e}}
				} else {
					out[id] = map[string]any{"status": "ok"}
				}
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"data": out})
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(f.srv.Close)
	return f
}

func (f *fakeExpo) messages() []map[string]any {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]map[string]any(nil), f.sent...)
}

func TestMobilePush(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	_, agentID := h.invite(owner, "ali@example.com", "agent")
	expo := newFakeExpo(t)
	h.svc.notify.SetExpo(expo.srv.URL, expo.srv.Client())
	const live, dead = "ExponentPushToken[live-live-live-live-01]", "ExponentPushToken[dead-dead-dead-dead-02]"
	expo.dead[dead] = true

	// Two phones of the agent with a push token each.
	for i, tok := range []string{live, dead} {
		s := h.mobileSession(h.host, "ali@example.com", agentPassword, fmt.Sprintf("install-push-%02d-eeeeeeee", i), nil)
		h.expect(h.mobile(call{method: "PUT", path: "/api/v1/mobile/device", token: str(s, "access_token"), body: map[string]any{"push_token": tok}}), 200, "")
	}
	assign := func(customer, wamid string) string {
		h.inbound(customer, wamid, "Merhaba", time.Now())
		conv := h.conversationOf(customer)
		h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner,
			body: map[string]any{"assignee_id": agentID}}), 200, "")
		return conv
	}

	t.Run("off until the platform admin turns it on", func(t *testing.T) {
		assign("905551110001", "wamid.m1")
		h.notifyPump()
		if len(expo.messages()) != 0 {
			t.Fatalf("sent while off: %v", expo.messages())
		}
		h.expect(h.adminDo(call{method: "PUT", path: "/mobile-push", body: map[string]any{"enabled": true, "access_token": "short"}}), 422, "VALIDATION_ERROR")
		r := h.adminDo(call{method: "PUT", path: "/mobile-push", body: map[string]any{"enabled": true, "access_token": "expo-access-token-0123456789abcdef"}})
		h.expect(r, 200, "")
		if r.data()["access_token_set"] != true || strings.Contains(string(r.raw), "expo-access-token") {
			t.Fatalf("mobile push %s", r.raw)
		}
		h.expect(h.do(call{method: "GET", path: "/api/v1/platform/mobile-push", token: owner}), 404, "NOT_FOUND")
	})

	t.Run("IDs and the deep link, a neutral line without previews; dead tokens go", func(t *testing.T) {
		conv := assign("905551110002", "wamid.m2")
		h.notifyPump()
		got := expo.messages()
		if len(got) != 2 {
			t.Fatalf("sent %v", got)
		}
		for _, m := range got {
			d := m["data"].(map[string]any)
			if m["body"] != "Yeni bir bildiriminiz var" || strings.Contains(fmt.Sprint(m), "Merhaba") || d["notification_id"] == nil ||
				d["tenant_id"] != h.tenantID.String() || d["path"] != "/inbox?status=all&c="+conv || !strings.HasSuffix(d["url"].(string), d["path"].(string)) {
				t.Fatalf("message %v", m)
			}
		}
		expo.mu.Lock()
		auth := expo.auth[0]
		expo.mu.Unlock()
		if auth != "Bearer expo-access-token-0123456789abcdef" {
			t.Fatalf("authorization %q", auth)
		}
		if n := h.count(`SELECT count(*) FROM mobile_devices WHERE push_token IS NOT NULL`); n != 1 {
			t.Fatalf("%d devices with a token after DeviceNotRegistered", n)
		}
	})

	t.Run("a coalesced notification does not buzz again", func(t *testing.T) {
		before := len(expo.messages())
		h.inbound("905551110002", "wamid.m3", "Hâlâ orada mısınız?", time.Now())
		h.notifyPump()
		if n := len(expo.messages()) - before; n != 1 {
			t.Fatalf("%d pushes for the first new message", n)
		}
		h.inbound("905551110002", "wamid.m3b", "Cevap bekliyorum", time.Now())
		h.notifyPump()
		if n := len(expo.messages()) - before; n != 1 {
			t.Fatalf("%d pushes after a coalesced message", n)
		}
	})

	t.Run("previews show the words; receipts prune the token", func(t *testing.T) {
		s := h.mobileSession(h.host, "ali@example.com", agentPassword, "install-push-00-eeeeeeee", nil)
		r := h.mobile(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: str(s, "access_token"),
			body: map[string]any{"events": []any{}, "mobile_previews": true}})
		h.expect(r, 200, "")
		if r.data()["mobile_previews"] != true {
			t.Fatalf("preferences %s", r.raw)
		}
		expo.mu.Lock()
		expo.receipts[fmt.Sprintf("ticket-%d", expo.seq+1)] = "DeviceNotRegistered"
		expo.mu.Unlock()
		before := len(expo.messages())
		assign("905551110004", "wamid.m4")
		h.notifyPump()
		got := expo.messages()[before:]
		if len(got) != 1 || got[0]["to"] != live || !strings.Contains(got[0]["title"].(string), "assigned you a conversation") {
			t.Fatalf("with previews %v", got)
		}
		if n := h.count(`SELECT count(*) FROM mobile_devices WHERE push_token IS NOT NULL`); n != 0 {
			t.Fatalf("%d devices with a token after the receipt", n)
		}
	})

	t.Run("the mobile_push column of the preferences", func(t *testing.T) {
		s := h.mobileSession(h.host, "ali@example.com", agentPassword, "install-push-00-eeeeeeee", nil)
		h.expect(h.mobile(call{method: "PUT", path: "/api/v1/mobile/device", token: str(s, "access_token"), body: map[string]any{"push_token": live}}), 200, "")
		h.expect(h.mobile(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: str(s, "access_token"),
			body: map[string]any{"events": []any{map[string]any{"kind": "conversation.assigned", "mobile_push": false}}}}), 200, "")
		before := len(expo.messages())
		assign("905551110005", "wamid.m5")
		h.notifyPump()
		if n := len(expo.messages()) - before; n != 0 {
			t.Fatalf("%d pushes with mobile_push off", n)
		}
		r := h.mobile(call{method: "GET", path: "/api/v1/me/notification-preferences", token: str(s, "access_token")})
		for _, e := range r.data()["events"].([]any) {
			if ev := e.(map[string]any); ev["kind"] == "conversation.assigned" && ev["mobile_push"] != false {
				t.Fatalf("event %v", ev)
			}
		}
	})
}
