//go:build integration

package app

import (
	"context"
	"encoding/json"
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

// The mobile app's backend (docs/MOBILE.md "Backend"): native sign-in,
// device-bound tokens, workspaces and mobile push. The app calls the API
// directly (noBFF), never through the panel.

const mobileInstall = "inst-0001-aaaa-bbbb-cccc"

func mobileDeviceIn(inst string) map[string]any {
	return map[string]any{"installation_id": inst, "platform": "android", "name": "Pixel 9", "os_version": "16", "app_version": "1.0.0", "locale": "tr-TR"}
}

// mobile is a call from the app at host.
func mobile(host, method, path, token string, body any) call {
	return fromNewIP(call{host: host, method: method, path: "/api/v1" + path, token: token, body: body, noBFF: true})
}

// mobileSignIn signs in with e-mail and password and returns the session.
func (h *harness) mobileSignIn(host, email, password, inst string, workspace string) map[string]any {
	h.t.Helper()
	body := map[string]any{"email": email, "password": password, "device": mobileDeviceIn(inst)}
	if workspace != "" {
		body["workspace"] = workspace
	}
	r := h.do(mobile(host, "POST", "/mobile/auth/login", "", body))
	h.expect(r, 200, "")
	if r.data()["status"] != "authenticated" {
		h.t.Fatalf("login: %s", r.raw)
	}
	return r.data()["session"].(map[string]any)
}

func (h *harness) mobileRefresh(host string, sess map[string]any, inst string) resp {
	h.t.Helper()
	return h.do(mobile(host, "POST", "/mobile/auth/refresh", "", map[string]any{"refresh_token": sess["refresh_token"], "installation_id": inst}))
}

func str(m map[string]any, k string) string { s, _ := m[k].(string); return s }

func TestMobileSignIn(t *testing.T) {
	h := newHarness(t)
	panel := h.ownerSession("mobile@example.com", "Mehmet Mobil")
	const email = "mobile@example.com"

	t.Run("capabilities name the workspace of its own address", func(t *testing.T) {
		r := h.do(mobile(h.host, "GET", "/mobile/auth/capabilities", "", nil))
		h.expect(r, 200, "")
		if ws, _ := r.data()["workspace"].(map[string]any); ws == nil || ws["id"] != h.tenantID.String() || r.data()["passkeys"] != false {
			t.Fatalf("capabilities %s", r.raw)
		}
		r = h.do(mobile(sharedHost, "GET", "/mobile/auth/capabilities", "", nil))
		h.expect(r, 200, "")
		if r.data()["workspace"] != nil {
			t.Fatalf("shared host capabilities %s", r.raw)
		}
	})

	t.Run("password: wrong, then right; the new device is announced", func(t *testing.T) {
		h.expect(h.do(mobile(h.host, "POST", "/mobile/auth/login", "", map[string]any{"email": email, "password": "wrong-password-1", "device": mobileDeviceIn(mobileInstall)})), 401, "INVALID_CREDENTIALS")
		before := h.countMailTo(email, "")
		s := h.mobileSignIn(h.host, email, ownerPassword, mobileInstall, "")
		if !strings.HasPrefix(str(s, "access_token"), "msa_") || !strings.HasPrefix(str(s, "refresh_token"), "msf_") || str(s, "device_id") == "" {
			t.Fatalf("session %v", s)
		}
		if h.countMailTo(email, "") != before+1 {
			t.Fatal("no login_alert for the new device")
		}
		// The same installation again: no second notice.
		h.mobileSignIn(h.host, email, ownerPassword, mobileInstall, "")
		if h.countMailTo(email, "") != before+1 {
			t.Fatal("login_alert for a known device")
		}
	})

	t.Run("access tokens: outside the BFF, mobile operations only", func(t *testing.T) {
		s := h.mobileSignIn(h.host, email, ownerPassword, mobileInstall, "")
		access := str(s, "access_token")
		r := h.do(mobile(h.host, "GET", "/me", access, nil))
		h.expect(r, 200, "")
		h.expect(h.do(mobile(h.host, "GET", "/billing", access, nil)), 403, "MOBILE_NOT_AVAILABLE")
		// The panel's session token stays BFF-only.
		if code, _ := h.rawAt(h.host, "GET", "/api/v1/me", panel, false); code != 401 {
			t.Fatalf("panel token outside the BFF: %d", code)
		}
		// Expired: ACCESS_TOKEN_EXPIRED, so the app refreshes.
		if _, err := h.owner.Exec(context.Background(), `UPDATE user_sessions SET access_expires_at = now() - interval '1 second' WHERE id = $1`, str(s, "session_id")); err != nil {
			t.Fatal(err)
		}
		h.expect(h.do(mobile(h.host, "GET", "/me", access, nil)), 401, "ACCESS_TOKEN_EXPIRED")
	})

	t.Run("TOTP after the password", func(t *testing.T) {
		secret := h.enrolTOTP(panel)
		dev := mobileDeviceIn(mobileInstall)
		r := h.do(mobile(h.host, "POST", "/mobile/auth/login", "", map[string]any{"email": email, "password": ownerPassword, "device": dev}))
		h.expect(r, 200, "")
		if r.data()["status"] != "mfa_required" || r.data()["session"] != nil {
			t.Fatalf("login with 2FA %s", r.raw)
		}
		mfa := r.data()["mfa_token"].(string)
		h.expect(h.do(mobile(h.host, "POST", "/mobile/auth/login/mfa", "", map[string]any{"mfa_token": mfa, "code": "000000", "device": dev})), 401, "MFA_INVALID")
		// The enrolment spent this period's code (replay protection).
		code, _ := totp.GenerateCode(secret, time.Now().Add(30*time.Second))
		r = h.do(mobile(h.host, "POST", "/mobile/auth/login/mfa", "", map[string]any{"mfa_token": mfa, "code": code, "device": dev}))
		h.expect(r, 200, "")
		if !strings.HasPrefix(str(r.data(), "access_token"), "msa_") || r.data()["user"].(map[string]any)["mfa_enabled"] != true {
			t.Fatalf("mfa %s", r.raw)
		}
		if _, err := h.owner.Exec(context.Background(), `UPDATE users SET totp_enabled_at = NULL, totp_secret_enc = NULL WHERE email = $1`, email); err != nil {
			t.Logf("turning 2FA off for the next steps: %v", err)
		}
	})
}

func TestMobileRefresh(t *testing.T) {
	h := newHarness(t)
	panel := h.ownerSession("refresh@example.com", "Rana Refresh")
	const email = "refresh@example.com"
	signIn := func() map[string]any { return h.mobileSignIn(h.host, email, ownerPassword, mobileInstall, "") }
	ended := func(t *testing.T, s map[string]any) {
		t.Helper()
		h.expect(h.do(mobile(h.host, "GET", "/me", str(s, "access_token"), nil)), 401, "")
	}

	t.Run("rotation: a new pair, the old access token ends", func(t *testing.T) {
		s := signIn()
		r := h.mobileRefresh(h.host, s, mobileInstall)
		h.expect(r, 200, "")
		next := r.data()
		if next["access_token"] == s["access_token"] || next["refresh_token"] == s["refresh_token"] || next["session_id"] != s["session_id"] {
			t.Fatalf("refresh %s", r.raw)
		}
		ended(t, s)
		h.expect(h.do(mobile(h.host, "GET", "/me", str(next, "access_token"), nil)), 200, "")
		// And again with the new one.
		h.expect(h.mobileRefresh(h.host, next, mobileInstall), 200, "")
	})

	t.Run("grace: the previous token again returns the same pair", func(t *testing.T) {
		s := signIn()
		first := h.mobileRefresh(h.host, s, mobileInstall)
		h.expect(first, 200, "")
		again := h.mobileRefresh(h.host, s, mobileInstall)
		h.expect(again, 200, "")
		if again.data()["access_token"] != first.data()["access_token"] || again.data()["refresh_token"] != first.data()["refresh_token"] {
			t.Fatalf("grace answered another pair: %s vs %s", again.raw, first.raw)
		}
		h.expect(h.do(mobile(h.host, "GET", "/me", str(first.data(), "access_token"), nil)), 200, "")
	})

	t.Run("concurrent refreshes with one token both succeed", func(t *testing.T) {
		s := signIn()
		var wg sync.WaitGroup
		out := make([]map[string]any, 2)
		codes := make([]int, 2)
		for i := range 2 {
			wg.Go(func() {
				code, body := h.rawMobilePost(h.host, "/api/v1/mobile/auth/refresh", map[string]any{"refresh_token": s["refresh_token"], "installation_id": mobileInstall})
				codes[i], out[i] = code, body
			})
		}
		wg.Wait()
		if codes[0] != 200 || codes[1] != 200 {
			t.Fatalf("concurrent refreshes: %v %v", codes, out)
		}
		if out[0]["access_token"] != out[1]["access_token"] {
			t.Fatal("concurrent refreshes got different pairs")
		}
	})

	t.Run("reuse after the grace ends the session", func(t *testing.T) {
		s := signIn()
		r := h.mobileRefresh(h.host, s, mobileInstall)
		h.expect(r, 200, "")
		if _, err := h.owner.Exec(context.Background(), `UPDATE mobile_refresh_tokens SET used_at = used_at - interval '1 minute' WHERE session_id = $1 AND used_at IS NOT NULL`, str(s, "session_id")); err != nil {
			t.Fatal(err)
		}
		h.expect(h.mobileRefresh(h.host, s, mobileInstall), 401, "REFRESH_INVALID")
		// The whole family: the pair the first refresh issued ends too.
		ended(t, r.data())
		h.expect(h.mobileRefresh(h.host, r.data(), mobileInstall), 401, "REFRESH_INVALID")
		if n := h.count(`SELECT count(*) FROM audit_logs WHERE action = 'user.mobile_refresh_reuse'`); n != 1 {
			t.Fatalf("%d reuse audits", n)
		}
	})

	t.Run("another installation ends the session, even within the grace", func(t *testing.T) {
		s := signIn()
		h.expect(h.mobileRefresh(h.host, s, "inst-9999-other-device"), 401, "REFRESH_INVALID")
		ended(t, s)
		s = signIn()
		r := h.mobileRefresh(h.host, s, mobileInstall)
		h.expect(r, 200, "")
		h.expect(h.mobileRefresh(h.host, s, "inst-9999-other-device"), 401, "REFRESH_INVALID")
		ended(t, r.data())
	})

	t.Run("garbage and another workspace's address", func(t *testing.T) {
		h.expect(h.do(mobile(h.host, "POST", "/mobile/auth/refresh", "", map[string]any{"refresh_token": "msf_nope_nope_nope_nope_nope", "installation_id": mobileInstall})), 401, "REFRESH_INVALID")
		other := h.tenant("other-co")
		s := signIn()
		h.expect(other.mobileRefresh(other.host, s, mobileInstall), 401, "REFRESH_INVALID")
	})

	t.Run("devices: listed and revoked from the web", func(t *testing.T) {
		s := signIn()
		r := h.do(call{method: "GET", path: "/api/v1/me/devices", token: panel})
		h.expect(r, 200, "")
		var id string
		for _, it := range r.list() {
			d := it.(map[string]any)
			if d["id"] == s["device_id"] {
				id = d["id"].(string)
				if d["name"] != "Pixel 9" || d["platform"] != "android" || d["current"] != false {
					t.Fatalf("device %v", d)
				}
			}
		}
		if id == "" {
			t.Fatalf("device not listed: %s", r.raw)
		}
		r = h.do(call{method: "GET", path: "/api/v1/me/sessions", token: panel})
		h.expect(r, 200, "")
		if !strings.Contains(string(r.raw), `"Pixel 9"`) {
			t.Fatalf("sessions without the device: %s", r.raw)
		}
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/me/devices/" + id, token: panel}), 204, "")
		ended(t, s)
		h.expect(h.mobileRefresh(h.host, s, mobileInstall), 401, "REFRESH_INVALID")
		// Someone else's device is not found.
		agent, _ := h.invite(panel, "ayse@example.com", "agent")
		s = signIn()
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/me/devices/" + str(s, "device_id"), token: agent}), 404, "")
	})

	t.Run("signing out in the app removes the device", func(t *testing.T) {
		s := signIn()
		h.expect(h.do(mobile(h.host, "POST", "/auth/logout", str(s, "access_token"), nil)), 204, "")
		if n := h.count(`SELECT count(*) FROM mobile_devices WHERE id = '` + str(s, "device_id") + `'`); n != 0 {
			t.Fatal("device kept after sign-out")
		}
	})
}

// rawMobilePost posts JSON from the app (no BFF) and decodes data; safe in
// goroutines (no t.Fatal).
func (h *harness) rawMobilePost(host, path string, body any) (int, map[string]any) {
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST", h.srv.URL+path, strings.NewReader(string(b)))
	req.Host = host
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return 0, nil
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	var out struct {
		Data map[string]any `json:"data"`
	}
	_ = json.Unmarshal(raw, &out)
	return res.StatusCode, out.Data
}

func TestMobileWorkspaces(t *testing.T) {
	h := newHarness(t)
	ha := h.sharedTenant("mob-alpha", "growth")
	hb := h.sharedTenant("mob-beta", "growth")
	ownerA := ha.sharedOwner("mia@mob.test")
	ownerB := hb.sharedOwner("ben@mob.test")
	contactA := ha.created(ownerA, "/api/v1/contacts", map[string]any{"phone": "+905551112201", "name": "Alpha customer"})
	contactB := hb.created(ownerB, "/api/v1/contacts", map[string]any{"phone": "+905551112202", "name": "Beta customer"})
	// Mia joins B as an agent.
	hb.expect(hb.do(call{method: "POST", path: "/api/v1/invitations", token: ownerB, body: map[string]any{"email": "mia@mob.test", "role": "agent"}}), 201, "")
	_, tok := h.mailTo("mia@mob.test")
	hb.expect(hb.do(hb.hint(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": tok, "password": ownerPassword}})), 201, "")

	t.Run("the shared host opens the named workspace, its data only", func(t *testing.T) {
		s := h.mobileSignIn(sharedHost, "mia@mob.test", ownerPassword, mobileInstall, hb.tenantID.String())
		if s["workspace"].(map[string]any)["id"] != hb.tenantID.String() || len(s["workspaces"].([]any)) != 2 {
			t.Fatalf("session %v", s)
		}
		r := h.do(mobile(sharedHost, "GET", "/contacts", str(s, "access_token"), nil))
		h.expect(r, 200, "")
		if !strings.Contains(string(r.raw), contactB) || strings.Contains(string(r.raw), contactA) {
			t.Fatalf("B's session lists %s", r.raw)
		}
		h.expect(h.do(mobile(sharedHost, "GET", "/contacts/"+contactA, str(s, "access_token"), nil)), 404, "")
		// A workspace the person is not in is ignored.
		s = h.mobileSignIn(sharedHost, "ben@mob.test", ownerPassword, "inst-ben-000000000001", ha.tenantID.String())
		if s["workspace"].(map[string]any)["id"] != hb.tenantID.String() {
			t.Fatalf("ben opened %v", s["workspace"])
		}
	})

	t.Run("switching opens the other workspace for the same installation", func(t *testing.T) {
		s := h.mobileSignIn(sharedHost, "mia@mob.test", ownerPassword, mobileInstall, ha.tenantID.String())
		r := h.do(mobile(sharedHost, "POST", "/mobile/auth/switch", str(s, "access_token"), map[string]any{"tenant_id": hb.tenantID.String()}))
		h.expect(r, 200, "")
		inB := r.data()
		if inB["workspace"].(map[string]any)["id"] != hb.tenantID.String() || inB["device_id"] == s["device_id"] {
			t.Fatalf("switch %s", r.raw)
		}
		if r := h.do(mobile(sharedHost, "GET", "/contacts", str(inB, "access_token"), nil)); !strings.Contains(string(r.raw), contactB) || strings.Contains(string(r.raw), contactA) {
			t.Fatalf("after the switch %s", r.raw)
		}
		// The first session stays, in A.
		if r := h.do(mobile(sharedHost, "GET", "/contacts", str(s, "access_token"), nil)); !strings.Contains(string(r.raw), contactA) {
			t.Fatalf("A's session %s", r.raw)
		}
		// Each refresh token works in its own workspace only.
		h.expect(h.mobileRefresh(sharedHost, inB, mobileInstall), 200, "")
		// Ben cannot switch to A.
		sb := h.mobileSignIn(sharedHost, "ben@mob.test", ownerPassword, "inst-ben-000000000002", "")
		h.expect(h.do(mobile(sharedHost, "POST", "/mobile/auth/switch", str(sb, "access_token"), map[string]any{"tenant_id": ha.tenantID.String()})), 403, "")
		// The panel's session cannot use the mobile switch.
		h.expect(ha.do(call{method: "POST", path: "/api/v1/mobile/auth/switch", token: ownerA, body: map[string]any{"tenant_id": hb.tenantID.String()}}), 403, "MOBILE_SESSION_REQUIRED")
	})

	t.Run("a Kurumsal address and a custom domain: that workspace only", func(t *testing.T) {
		host := h.kurumsal(ha.tenantID, "mob-alpha")
		custom := "app.alpha-musteri.test"
		if _, err := h.owner.Exec(context.Background(), `INSERT INTO tenant_domains (tenant_id, hostname, kind, verified_at) VALUES ($1, $2, 'custom', now())`, ha.tenantID, custom); err != nil {
			t.Fatal(err)
		}
		h.svc.tenants.Invalidate()
		for _, at := range []string{host, custom} {
			r := h.do(mobile(at, "GET", "/mobile/auth/capabilities", "", nil))
			h.expect(r, 200, "")
			if ws, _ := r.data()["workspace"].(map[string]any); ws == nil || ws["id"] != ha.tenantID.String() {
				t.Fatalf("%s capabilities %s", at, r.raw)
			}
			// Naming B here still opens A.
			s := h.mobileSignIn(at, "mia@mob.test", ownerPassword, mobileInstall, hb.tenantID.String())
			if s["workspace"].(map[string]any)["id"] != ha.tenantID.String() {
				t.Fatalf("%s opened %v", at, s["workspace"])
			}
			// Ben has no account in A.
			h.expect(h.do(mobile(at, "POST", "/mobile/auth/login", "", map[string]any{"email": "ben@mob.test", "password": ownerPassword, "device": mobileDeviceIn("inst-ben-000000000003")})), 401, "INVALID_CREDENTIALS")
			// B's refresh token is not honoured at A's address.
			sb := h.mobileSignIn(sharedHost, "ben@mob.test", ownerPassword, "inst-ben-000000000004", "")
			h.expect(h.mobileRefresh(at, sb, "inst-ben-000000000004"), 401, "REFRESH_INVALID")
			if code, _ := h.rawAt(at, "GET", "/api/v1/me", str(sb, "access_token"), false); code != 401 {
				t.Fatalf("B's access token at %s: %d", at, code)
			}
		}
	})
}

// fakeExpo is Expo's push API: it records the messages and answers
// tickets and receipts the test chooses per token.
type fakeExpo struct {
	mu       sync.Mutex
	srv      *httptest.Server
	auth     []string
	got      []map[string]any
	dead     map[string]bool // tokens answered DeviceNotRegistered at once
	gone     map[string]bool // tokens whose receipt says DeviceNotRegistered
	tickets  map[string]string
	receipts int
}

func newFakeExpo(t *testing.T) *fakeExpo {
	f := &fakeExpo{dead: map[string]bool{}, gone: map[string]bool{}, tickets: map[string]string{}}
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		f.auth = append(f.auth, r.Header.Get("Authorization"))
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/send":
			var msgs []map[string]any
			_ = json.NewDecoder(r.Body).Decode(&msgs)
			out := []map[string]any{}
			for i, m := range msgs {
				f.got = append(f.got, m)
				to, _ := m["to"].(string)
				if f.dead[to] {
					out = append(out, map[string]any{"status": "error", "message": "not registered", "details": map[string]any{"error": "DeviceNotRegistered"}})
					continue
				}
				id := "ticket-" + itoa64(int64(len(f.got)*100+i))
				f.tickets[id] = to
				out = append(out, map[string]any{"status": "ok", "id": id})
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"data": out})
		case "/getReceipts":
			f.receipts++
			var in struct {
				IDs []string `json:"ids"`
			}
			_ = json.NewDecoder(r.Body).Decode(&in)
			out := map[string]any{}
			for _, id := range in.IDs {
				if f.gone[f.tickets[id]] {
					out[id] = map[string]any{"status": "error", "message": "gone", "details": map[string]any{"error": "DeviceNotRegistered"}}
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
	return append([]map[string]any(nil), f.got...)
}

func TestMobilePush(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agentPanel, agentID := h.invite(owner, "push@example.com", "agent")
	expo := newFakeExpo(t)
	h.svc.notify.SetExpo(expo.srv.URL, expo.srv.Client())
	clock := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	h.svc.notify.SetClock(func() time.Time { return clock })

	const pw = "Correct-horse-staple-9" // gitleaks:allow (test fixture; see h.invite)
	phone := h.mobileSignIn(h.host, "push@example.com", pw, mobileInstall, "")
	tablet := h.mobileSignIn(h.host, "push@example.com", pw, "inst-tablet-0000000001", "")
	tokPhone, tokTablet := "ExponentPushToken[phone-aaaaaaaaaaaa]", "ExponentPushToken[tablet-bbbbbbbbbbb]"
	h.expect(h.do(mobile(h.host, "PUT", "/mobile/device", str(phone, "access_token"), map[string]any{"push_token": "not-a-token"})), 422, "VALIDATION_ERROR")
	for s, tok := range map[string]string{str(phone, "access_token"): tokPhone, str(tablet, "access_token"): tokTablet} {
		r := h.do(mobile(h.host, "PUT", "/mobile/device", s, map[string]any{"push_token": tok}))
		h.expect(r, 200, "")
		if r.data()["push"] != true || r.data()["current"] != true {
			t.Fatalf("device %s", r.raw)
		}
	}
	// Each assignment is a new conversation: a second one of the same
	// conversation coalesces and never buzzes again.
	seq := 0
	assign := func() (conv string) {
		seq++
		from := "90555111" + strings.Repeat("0", 4-len(itoa64(int64(seq)))) + itoa64(int64(seq))
		h.inbound(from, "wamid.m"+itoa64(int64(seq)), "Merhaba", time.Now())
		conv = h.conversationOf(from)
		h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner, body: map[string]any{"assignee_id": agentID}}), 200, "")
		h.notifyPump()
		return conv
	}

	t.Run("off until the platform admin turns it on; the token stays sealed", func(t *testing.T) {
		assign()
		if n := len(expo.messages()); n != 0 {
			t.Fatalf("%d pushes while mobile push is off", n)
		}
		h.expect(h.adminDo(call{method: "PUT", path: "/mobile-push", body: map[string]any{"enabled": true, "access_token": "short"}}), 422, "")
		r := h.adminDo(call{method: "PUT", path: "/mobile-push", body: map[string]any{"enabled": true, "access_token": "expo-access-token-0123456789"}})
		h.expect(r, 200, "")
		if r.data()["access_token_set"] != true || strings.Contains(string(r.raw), "expo-access-token") {
			t.Fatalf("settings %s", r.raw)
		}
		h.expect(h.do(call{method: "GET", path: "/api/v1/platform/mobile-push", token: owner}), 404, "")
	})

	t.Run("a new notification: neutral words, IDs and the deep link", func(t *testing.T) {
		conv := assign()
		msgs := expo.messages()
		if len(msgs) != 2 {
			t.Fatalf("%d messages: %v", len(msgs), msgs)
		}
		for _, m := range msgs {
			data := m["data"].(map[string]any)
			if m["body"] != "Yeni bir bildiriminiz var" || strings.Contains(m["title"].(string), "Owner") || data["notification_id"] == "" ||
				data["kind"] != "conversation.assigned" || data["path"] != "/inbox?status=all&c="+conv || data["tenant_id"] != h.tenantID.String() {
				t.Fatalf("message %v", m)
			}
		}
		expo.mu.Lock()
		if expo.auth[len(expo.auth)-1] != "Bearer expo-access-token-0123456789" {
			t.Errorf("authorization %v", expo.auth)
		}
		expo.mu.Unlock()
	})

	t.Run("previews on: the notification's words", func(t *testing.T) {
		h.expect(h.do(mobile(h.host, "PUT", "/me/notification-preferences", str(phone, "access_token"), map[string]any{"events": []map[string]any{}, "mobile_previews": true})), 200, "")
		before := len(expo.messages())
		assign()
		msgs := expo.messages()[before:]
		if len(msgs) != 2 || !strings.Contains(msgs[0]["title"].(string), "Owner") {
			t.Fatalf("preview messages %v", msgs)
		}
	})

	t.Run("quiet hours and the channel switch hold mobile push", func(t *testing.T) {
		h.expect(h.do(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: agentPanel, body: map[string]any{
			"events": []map[string]any{}, "quiet_hours": map[string]any{"enabled": true, "start": "00:00", "end": "23:59"}}}), 200, "")
		before := len(expo.messages())
		assign()
		if len(expo.messages()) != before {
			t.Fatal("mobile push during quiet hours")
		}
		h.expect(h.do(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: agentPanel, body: map[string]any{
			"events": []map[string]any{{"kind": "conversation.assigned", "mobile_push": false}}, "quiet_hours": map[string]any{"enabled": false, "start": "22:00", "end": "08:00"}}}), 200, "")
		assign()
		if len(expo.messages()) != before {
			t.Fatal("mobile push with the channel off")
		}
		r := h.do(call{method: "GET", path: "/api/v1/me/notification-preferences", token: agentPanel})
		if !strings.Contains(string(r.raw), `"mobile_push":false`) || r.data()["mobile_previews"] != true {
			t.Fatalf("preferences %s", r.raw)
		}
		h.expect(h.do(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: agentPanel, body: map[string]any{
			"events": []map[string]any{{"kind": "conversation.assigned", "mobile_push": true}}}}), 200, "")
	})

	t.Run("dead tokens: at once from the ticket, later from the receipt", func(t *testing.T) {
		expo.mu.Lock()
		expo.dead[tokTablet] = true
		expo.gone[tokPhone] = true
		expo.mu.Unlock()
		assign() // the pump also runs the receipts task
		expo.mu.Lock()
		receipts := expo.receipts
		expo.mu.Unlock()
		if receipts == 0 {
			t.Fatal("receipts never read")
		}
		if n := h.count(`SELECT count(*) FROM mobile_devices WHERE push_token IS NOT NULL`); n != 0 {
			t.Fatalf("%d devices keep a dead token", n)
		}
		r := h.do(mobile(h.host, "GET", "/mobile/device", str(phone, "access_token"), nil))
		if r.data()["push"] != false {
			t.Fatalf("device %s", r.raw)
		}
		before := len(expo.messages())
		assign()
		if len(expo.messages()) != before {
			t.Fatal("pushed to a pruned token")
		}
	})
}

// TestMobileGoogle signs the app in with a Google ID token from a fake
// Google (oidctest: discovery, keys) and the server's nonce.
func TestMobileGoogle(t *testing.T) {
	h := newHarness(t)
	f := newFakeProviders(t)
	h.svc.identity.SetOAuthEndpoints(f.endpoints(), f.srv.Client())
	h.ownerSession("gina@example.com", "Gina Google")
	const android = "android-client.apps"
	idToken := func(aud, azp, nonce, email string, verified bool) string {
		claims, _ := json.Marshal(map[string]any{"iss": f.srv.URL, "aud": aud, "azp": azp, "sub": "g-7001", "email": email, "email_verified": verified,
			"name": "Gina", "nonce": nonce, "iat": time.Now().Unix(), "exp": time.Now().Add(time.Hour).Unix()})
		return oidctest.SignIDToken(f.key, "k1", "RS256", string(claims))
	}
	nonce := func() string {
		r := h.do(mobile(h.host, "POST", "/mobile/auth/google/nonce", "", nil))
		h.expect(r, 200, "")
		return r.data()["nonce"].(string)
	}
	login := func(tok, n string) resp {
		return h.do(mobile(h.host, "POST", "/mobile/auth/google", "", map[string]any{"id_token": tok, "nonce": n, "device": mobileDeviceIn(mobileInstall)}))
	}

	// Without Android/iOS client IDs there is no native Google sign-in.
	h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"google": map[string]any{"enabled": true, "client_id": gClient, "client_secret": gSecret}}}), 200, "")
	h.expect(h.do(mobile(h.host, "POST", "/mobile/auth/google/nonce", "", nil)), 404, "OAUTH_PROVIDER_DISABLED")
	r := h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"google": map[string]any{"android_client_ids": []string{android}, "ios_client_ids": []string{"ios-client.apps"}}}})
	h.expect(r, 200, "")
	if !strings.Contains(string(r.raw), android) {
		t.Fatalf("settings %s", r.raw)
	}
	caps := h.do(mobile(h.host, "GET", "/mobile/auth/capabilities", "", nil)).data()
	if g := caps["google"].(map[string]any); g["enabled"] != true || g["web_client_id"] != gClient {
		t.Fatalf("capabilities %v", caps)
	}

	t.Run("audience, nonce and verification are checked", func(t *testing.T) {
		n := nonce()
		h.expect(login(idToken("some-other-app", "", n, "gina@example.com", true), n), 502, "OAUTH_FAILED")
		// The nonce was spent by that attempt.
		h.expect(login(idToken(android, "", n, "gina@example.com", true), n), 401, "OAUTH_NONCE_INVALID")
		n = nonce()
		h.expect(login(idToken(android, "", "another-nonce-0000000000", "gina@example.com", true), n), 502, "OAUTH_FAILED")
		n = nonce()
		h.expect(login(idToken(android, "", n, "gina@example.com", false), n), 403, "OAUTH_EMAIL_UNVERIFIED")
		n = nonce()
		h.expect(login(idToken(android, "", n, "nobody@example.com", true), n), 403, "OAUTH_NO_ACCOUNT")
		// A token signed by another key.
		n = nonce()
		forged := idToken(android, "", n, "gina@example.com", true)
		forged = forged[:strings.LastIndex(forged, ".")+1] + "AAAA"
		h.expect(login(forged, n), 502, "OAUTH_FAILED")
	})

	t.Run("the Android audience links by the verified address", func(t *testing.T) {
		n := nonce()
		r := login(idToken(android, "", n, "Gina@Example.com", true), n)
		h.expect(r, 200, "")
		s := r.data()["session"].(map[string]any)
		h.expect(h.do(mobile(h.host, "GET", "/me", str(s, "access_token"), nil)), 200, "")
		// The web client ID with the app as azp (Credential Manager).
		n = nonce()
		h.expect(login(idToken(gClient, android, n, "gina@example.com", true), n), 200, "")
		// But not the web client ID alone.
		n = nonce()
		h.expect(login(idToken(gClient, "", n, "gina@example.com", true), n), 502, "OAUTH_FAILED")
	})
}
