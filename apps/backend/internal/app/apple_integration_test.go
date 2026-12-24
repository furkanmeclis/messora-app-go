//go:build integration

package app

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coreos/go-oidc/v3/oidc/oidctest"
	jose "github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
	"github.com/google/uuid"
	"github.com/pquerna/otp/totp"

	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/privacy"
)

// Sign in with Apple against a fake Apple: its ID tokens, the client secret
// the token endpoint checks, revocation and notifications.

const (
	appleServices, appleBundle = "tech.messora.web", "tech.messora.app"
	appleTeam, appleKeyID      = "TEAM123456", "KEY1234567"
	appleBrowser               = "browser-0123456789abcdef0123456789abcdef"
)

type appleAccount struct {
	Subject, Email    string
	Verified, Private any // Apple sends booleans and strings
}

type appleGrant struct {
	acct                            appleAccount
	clientID, redirect, nonce       string
	expired, wrongAudience, noNonce bool
}

type fakeApple struct {
	t      *testing.T
	srv    *httptest.Server
	key    *rsa.PrivateKey
	p8     string
	pub    *ecdsa.PublicKey
	mu     sync.Mutex
	grants map[string]appleGrant
	seq    int
	// clients the fake knows; revoked the refresh tokens taken back.
	clients map[string]bool
	revoked []string
}

func newP8(t *testing.T) (string, *ecdsa.PublicKey) {
	t.Helper()
	k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKCS8PrivateKey(k)
	if err != nil {
		t.Fatal(err)
	}
	return string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})), &k.PublicKey
}

func newFakeApple(t *testing.T) *fakeApple {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	f := &fakeApple{t: t, key: key, grants: map[string]appleGrant{}, clients: map[string]bool{appleServices: true, appleBundle: true}}
	f.p8, f.pub = newP8(t)
	keys := &oidctest.Server{PublicKeys: []oidctest.PublicKey{{PublicKey: key.Public(), KeyID: "a1", Algorithm: "RS256"}}}
	mux := http.NewServeMux()
	mux.Handle("/keys", keys)
	mux.HandleFunc("/.well-known/openid-configuration", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"issuer": f.srv.URL, "authorization_endpoint": f.srv.URL + "/auth/authorize",
			"token_endpoint": f.srv.URL + "/auth/token", "revocation_endpoint": f.srv.URL + "/auth/revoke", "jwks_uri": f.srv.URL + "/keys",
			"id_token_signing_alg_values_supported": []string{"RS256"}})
	})
	mux.HandleFunc("/auth/token", f.token)
	mux.HandleFunc("/auth/revoke", func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		if !f.clientOK(r.Form) {
			f.refuse(w, "invalid_client")
			return
		}
		f.mu.Lock()
		f.revoked = append(f.revoked, r.Form.Get("client_id")+":"+r.Form.Get("token"))
		f.mu.Unlock()
	})
	f.srv = httptest.NewServer(mux)
	t.Cleanup(f.srv.Close)
	keys.SetIssuer(f.srv.URL)
	return f
}

func (f *fakeApple) refuse(w http.ResponseWriter, code string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusBadRequest)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": code})
}

// clientOK checks the client secret as Apple documents it: ES256 with the
// key's ID, issued by the team, for this client and this issuer, short-lived.
func (f *fakeApple) clientOK(form url.Values) bool {
	tok, err := jwt.ParseSigned(form.Get("client_secret"), []jose.SignatureAlgorithm{jose.ES256})
	if err != nil || len(tok.Headers) != 1 || tok.Headers[0].KeyID != appleKeyID {
		return false
	}
	var c jwt.Claims
	if err := tok.Claims(f.pub, &c); err != nil || c.Expiry == nil || time.Until(c.Expiry.Time()) > 180*24*time.Hour {
		return false
	}
	f.mu.Lock()
	known := f.clients[form.Get("client_id")]
	f.mu.Unlock()
	return known && c.Validate(jwt.Expected{Issuer: appleTeam, Subject: form.Get("client_id"),
		AnyAudience: jwt.Audience{"https://appleid.apple.com"}, Time: time.Now()}) == nil
}

func (f *fakeApple) idToken(g appleGrant) string {
	aud, exp, nonce := g.clientID, time.Now().Add(time.Hour), g.nonce
	if g.wrongAudience {
		aud = "com.example.other"
	}
	if g.expired {
		exp = time.Now().Add(-time.Hour)
	}
	if g.noNonce {
		nonce = "another-nonce"
	}
	claims, _ := json.Marshal(map[string]any{"iss": f.srv.URL, "aud": aud, "sub": g.acct.Subject, "email": g.acct.Email, "email_verified": g.acct.Verified,
		"is_private_email": g.acct.Private, "nonce": nonce, "nonce_supported": true, "iat": time.Now().Add(-2 * time.Hour).Unix(), "exp": exp.Unix()})
	return oidctest.SignIDToken(f.key, "a1", "RS256", string(claims))
}

func (f *fakeApple) token(w http.ResponseWriter, r *http.Request) {
	_ = r.ParseForm()
	if !f.clientOK(r.Form) {
		f.refuse(w, "invalid_client")
		return
	}
	f.mu.Lock()
	g, ok := f.grants[r.Form.Get("code")]
	delete(f.grants, r.Form.Get("code"))
	f.seq++
	refresh := fmt.Sprintf("refresh-%d", f.seq)
	f.mu.Unlock()
	if !ok || g.clientID != r.Form.Get("client_id") || g.redirect != r.Form.Get("redirect_uri") || r.Form.Has("code_verifier") {
		f.refuse(w, "invalid_grant")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "a." + refresh, "token_type": "Bearer", "expires_in": 3600,
		"refresh_token": refresh, "id_token": f.idToken(g)})
}

func (f *fakeApple) grant(g appleGrant) string {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.seq++
	code := fmt.Sprintf("apple-code-%d", f.seq)
	f.grants[code] = g
	return code
}

// consent is the person approving on Apple's page.
func (f *fakeApple) consent(authorizeURL string, acct appleAccount, change func(*appleGrant)) (code, state string) {
	f.t.Helper()
	u, err := url.Parse(authorizeURL)
	if err != nil || !strings.HasPrefix(authorizeURL, f.srv.URL+"/auth/authorize?") {
		f.t.Fatalf("authorize URL %s", authorizeURL)
	}
	q := u.Query()
	if q.Get("response_type") != "code" || q.Get("response_mode") != "form_post" || q.Get("scope") != "name email" || q.Get("nonce") == "" ||
		q.Get("state") == "" || q.Get("client_id") != appleServices || q.Get("redirect_uri") != "https://"+sharedHost+"/auth/oauth/callback/apple" || q.Has("code_challenge") {
		f.t.Fatalf("authorize URL %s", authorizeURL)
	}
	g := appleGrant{acct: acct, clientID: appleServices, redirect: q.Get("redirect_uri"), nonce: q.Get("nonce")}
	if change != nil {
		change(&g)
	}
	return f.grant(g), q.Get("state")
}

func (f *fakeApple) notification(aud string, events any) string {
	claims, _ := json.Marshal(map[string]any{"iss": f.srv.URL, "aud": aud, "iat": time.Now().Unix(), "jti": uuid.NewString(), "events": events})
	return oidctest.SignIDToken(f.key, "a1", "RS256", string(claims))
}

func (h *harness) setUpApple() *fakeApple {
	h.t.Helper()
	f := newFakeApple(h.t)
	h.svc.identity.SetOAuthEndpoints(identity.OAuthEndpoints{GitHubAuthURL: f.srv.URL, GoogleIssuer: f.srv.URL, AppleIssuer: f.srv.URL}, f.srv.Client())
	h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"apple": map[string]any{"enabled": true,
		"client_id": appleServices, "team_id": appleTeam, "key_id": appleKeyID, "client_secret": f.p8, "bundle_id": appleBundle}}}), 200, "")
	return f
}

func (h *harness) appleNotify(payload string) int {
	h.t.Helper()
	body, _ := json.Marshal(map[string]string{"payload": payload})
	req, _ := http.NewRequest(http.MethodPost, h.srv.URL+identity.AppleNotificationPath, bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	_ = res.Body.Close()
	return res.StatusCode
}

func TestAppleSettings(t *testing.T) {
	h := newHarness(t)
	f := newFakeApple(t)
	h.svc.identity.SetOAuthEndpoints(identity.OAuthEndpoints{GitHubAuthURL: f.srv.URL, AppleIssuer: f.srv.URL}, f.srv.Client())
	save := func(apple map[string]any) resp {
		return h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"apple": apple}})
	}
	test := func() resp { return h.adminDo(call{method: "POST", path: "/settings/sign-in/apple/test"}) }

	h.expect(test(), 422, "VALIDATION_ERROR")
	h.expect(save(map[string]any{"enabled": true, "client_id": appleServices}), 422, "VALIDATION_ERROR")
	h.expect(save(map[string]any{"client_secret": "not a key at all"}), 422, "VALIDATION_ERROR")
	h.expect(save(map[string]any{"team_id": "short"}), 422, "VALIDATION_ERROR")
	h.expect(save(map[string]any{"bundle_id": "not a bundle"}), 422, "VALIDATION_ERROR")
	h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"google": map[string]any{"team_id": appleTeam}}}), 422, "VALIDATION_ERROR")

	r := save(map[string]any{"enabled": true, "client_id": appleServices, "team_id": appleTeam, "key_id": appleKeyID, "client_secret": f.p8, "bundle_id": appleBundle})
	h.expect(r, 200, "")
	if strings.Contains(string(r.raw), "PRIVATE KEY") {
		t.Fatal("the private key came back")
	}
	apple := r.data()["providers"].([]any)[2].(map[string]any)
	if apple["provider"] != "apple" || apple["enabled"] != true || apple["client_secret_set"] != true || apple["team_id"] != appleTeam ||
		apple["callback_url"] != "https://"+sharedHost+"/auth/oauth/callback/apple" || !strings.HasSuffix(apple["notification_url"].(string), identity.AppleNotificationPath) {
		t.Fatalf("apple %v", apple)
	}
	var stored string
	if err := h.owner.QueryRow(context.Background(), `SELECT value::text FROM platform_settings WHERE key = 'oauth'`).Scan(&stored); err != nil || strings.Contains(stored, "PRIVATE") {
		t.Fatalf("stored settings %v", err)
	}

	r = test()
	h.expect(r, 200, "")
	if d := r.data(); d["signed"] != true || d["services_id"] != "accepted" || d["bundle_id"] != "accepted" {
		t.Fatalf("test %s", r.raw)
	}
	f.mu.Lock()
	delete(f.clients, appleBundle)
	f.mu.Unlock()
	if d := test().data(); d["services_id"] != "accepted" || d["bundle_id"] != "refused" {
		t.Fatalf("test with an unknown bundle %v", d)
	}
	// Another key than the one Apple knows.
	other, _ := newP8(t)
	h.expect(save(map[string]any{"client_secret": other}), 200, "")
	if d := test().data(); d["signed"] != true || d["services_id"] != "refused" {
		t.Fatalf("test with another key %v", d)
	}
}

func TestAppleWebSignIn(t *testing.T) {
	h := newHarness(t)
	ha := h.sharedTenant("apple-co", "growth")
	owner := ha.sharedOwner("ada@apple.test")
	f := h.setUpApple()
	ada := appleAccount{Subject: "001.ada", Email: "Ada@Apple.test", Verified: true, Private: false}

	start := func(intent string) string {
		return h.oauthStart(sharedHost, "apple", map[string]any{"intent": intent, "browser": appleBrowser, "next": "/inbox"})
	}
	callback := func(code, state, browser string, extra map[string]any) resp {
		body := map[string]any{"code": code, "state": state}
		if browser != "" {
			body["browser"] = browser
		}
		for k, v := range extra {
			body[k] = v
		}
		return h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/oauth/apple/callback", body: body}))
	}
	signIn := func(acct appleAccount, change func(*appleGrant)) resp {
		code, state := f.consent(start("login"), acct, change)
		return callback(code, state, appleBrowser, nil)
	}

	t.Run("the sign-in belongs to the browser that started it", func(t *testing.T) {
		h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/oauth/apple/start", body: map[string]any{"intent": "login"}})), 422, "VALIDATION_ERROR")
		code, state := f.consent(start("login"), ada, nil)
		h.expect(callback(code, state, "", nil), 400, "OAUTH_STATE_INVALID")
		code, state = f.consent(start("login"), ada, nil)
		h.expect(callback(code, state, "browser-of-somebody-else-0123456789ab", nil), 400, "OAUTH_STATE_INVALID")
		// The state was used up.
		h.expect(callback(code, state, appleBrowser, nil), 400, "OAUTH_STATE_INVALID")
	})

	t.Run("the ID token is checked", func(t *testing.T) {
		h.expect(signIn(ada, func(g *appleGrant) { g.wrongAudience = true }), 502, "OAUTH_FAILED")
		h.expect(signIn(ada, func(g *appleGrant) { g.noNonce = true }), 502, "OAUTH_FAILED")
		h.expect(signIn(ada, func(g *appleGrant) { g.expired = true }), 502, "OAUTH_FAILED")
		h.expect(signIn(appleAccount{Subject: "001.x", Email: "ada@apple.test", Verified: "false"}, nil), 403, "OAUTH_EMAIL_UNVERIFIED")
	})

	t.Run("a verified address links the existing account", func(t *testing.T) {
		r := signIn(ada, nil)
		h.expect(r, 200, "")
		if r.data()["status"] != "authenticated" || r.data()["next"] != "/inbox" {
			t.Fatalf("result %s", r.raw)
		}
		ids := ha.do(call{method: "GET", path: "/api/v1/me/identities", token: owner}).list()
		if len(ids) != 1 || ids[0].(map[string]any)["provider"] != "apple" || ids[0].(map[string]any)["private_email"] != false {
			t.Fatalf("identities %v", ids)
		}
		var sealed []byte
		var client string
		if err := h.owner.QueryRow(context.Background(), `SELECT refresh_token_enc, token_client_id FROM user_identities WHERE subject = '001.ada'`).Scan(&sealed, &client); err != nil ||
			len(sealed) == 0 || bytes.Contains(sealed, []byte("refresh-")) || client != appleServices {
			t.Fatalf("stored token: client %q, %v", client, err)
		}
	})

	t.Run("a relay address finds nobody by guessing", func(t *testing.T) {
		// Same person, another Apple subject, hidden address: no account.
		r := signIn(appleAccount{Subject: "001.hidden", Email: "x7k2@privaterelay.appleid.com", Verified: "true", Private: "true"}, nil)
		h.expect(r, 403, "OAUTH_RELAY_NO_ACCOUNT")
		// Once linked by hand, the subject signs in whatever the address is.
		hb := h.sharedTenant("apple-relay", "growth")
		bob := hb.sharedOwner("bob@apple.test")
		hb.expect(hb.do(call{method: "POST", path: "/api/v1/auth/reauth", token: bob, body: map[string]any{"password": ownerPassword}}), 200, "")
		hb.expect(hb.do(call{method: "POST", path: "/api/v1/me/identities/apple", token: bob}), 422, "VALIDATION_ERROR")
		r = hb.do(call{method: "POST", path: "/api/v1/me/identities/apple", token: bob, body: map[string]any{"browser": appleBrowser}})
		hb.expect(r, 200, "")
		relay := appleAccount{Subject: "001.bob", Email: "bob9@privaterelay.appleid.com", Verified: true, Private: true}
		code, state := f.consent(r.data()["authorize_url"].(string), relay, nil)
		r = callback(code, state, appleBrowser, nil)
		h.expect(r, 200, "")
		if r.data()["status"] != "linked" || r.data()["redirect_url"] != "https://"+sharedHost+"/account/security?linked=apple" {
			t.Fatalf("link %s", r.raw)
		}
		if r := signIn(relay, nil); r.status != 200 || r.data()["status"] != "authenticated" {
			t.Fatalf("bob %s", r.raw)
		}
		// Apple's notifications: forwarding off and on, then the end.
		ev := map[string]any{"type": "email-disabled", "sub": "001.bob", "email": relay.Email, "is_private_email": "true", "event_time": time.Now().Unix()}
		if c := h.appleNotify(f.notification("com.example.other", ev)); c != 401 {
			t.Fatalf("another app's notification: %d", c)
		}
		if c := h.appleNotify(newFakeApple(t).notification(appleBundle, ev)); c != 401 {
			t.Fatalf("somebody else's signature: %d", c)
		}
		if c := h.appleNotify(f.notification(appleBundle, ev)); c != 200 {
			t.Fatalf("email-disabled: %d", c)
		}
		identityOf := func() map[string]any {
			ids := hb.do(call{method: "GET", path: "/api/v1/me/identities", token: bob}).list()
			if len(ids) == 0 {
				return nil
			}
			return ids[0].(map[string]any)
		}
		if id := identityOf(); id["email_disabled"] != true || id["private_email"] != true {
			t.Fatalf("identity %v", id)
		}
		ev["type"] = "email-enabled"
		raw, _ := json.Marshal(ev) // Apple also sends the events as a string
		if c := h.appleNotify(f.notification(appleBundle, string(raw))); c != 200 || identityOf()["email_disabled"] != false {
			t.Fatalf("email-enabled: %d", c)
		}
		// An old event (before the link) does not undo it; a new one does.
		ev["type"], ev["event_time"] = "consent-revoked", time.Now().Add(-time.Hour).Unix()
		if c := h.appleNotify(f.notification(appleBundle, ev)); c != 200 || identityOf() == nil {
			t.Fatalf("old consent-revoked: %d", c)
		}
		ev["event_time"] = time.Now().UnixMilli()
		for range 2 {
			if c := h.appleNotify(f.notification(appleBundle, ev)); c != 200 || identityOf() != nil {
				t.Fatalf("consent-revoked: %d", c)
			}
		}
		h.expect(signIn(relay, nil), 403, "OAUTH_RELAY_NO_ACCOUNT")
		h.expect(h.login(sharedHost, "bob@apple.test"), 200, "") // the password stays
	})

	t.Run("sign-up with the name of the first consent", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"allow_signup": true}}), 200, "")
		neo := appleAccount{Subject: "001.neo", Email: "neo1@privaterelay.appleid.com", Verified: true, Private: true}
		code, state := f.consent(start("signup"), neo, nil)
		r := callback(code, state, appleBrowser, map[string]any{"name": " Neo\n<b>Anderson "})
		h.expect(r, 200, "")
		if d := r.data(); d["status"] != "signup_required" || d["name"] != "Neo b Anderson" || d["private_email"] != true {
			t.Fatalf("result %s", r.raw)
		}
		r = h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/signup", body: map[string]any{"name": "Neo", "email": neo.Email,
			"password": ownerPassword, "company_name": "Neo Apple", "locale": "en", "accept_terms": true, "oauth_ticket": r.data()["signup_ticket"]}}))
		h.expect(r, 201, "")
		if r := signIn(neo, nil); r.status != 200 || r.data()["status"] != "authenticated" {
			t.Fatalf("sign-in after sign-up %s", r.raw)
		}
		var private, token bool
		if err := h.owner.QueryRow(context.Background(), `SELECT private_email, refresh_token_enc IS NOT NULL FROM user_identities WHERE subject = '001.neo'`).Scan(&private, &token); err != nil || !private || !token {
			t.Fatalf("identity: private %v, token %v, %v", private, token, err)
		}
	})

	t.Run("TOTP is asked; unlinking revokes at Apple", func(t *testing.T) {
		secret := ha.enrolTOTP(owner)
		r := signIn(ada, nil)
		h.expect(r, 200, "")
		if r.data()["status"] != "mfa_required" {
			t.Fatalf("result %s", r.raw)
		}
		otp, _ := totp.GenerateCode(secret, time.Now().Add(30*time.Second))
		h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/login/mfa", body: map[string]any{"mfa_token": r.data()["mfa_token"], "code": otp}})), 200, "")
		ha.expect(ha.do(call{method: "DELETE", path: "/api/v1/me/identities/apple", token: owner}), 204, "")
		f.mu.Lock()
		defer f.mu.Unlock()
		if len(f.revoked) != 1 || !strings.HasPrefix(f.revoked[0], appleServices+":refresh-") {
			t.Fatalf("revoked %v", f.revoked)
		}
	})
}

func TestMobileAppleSignIn(t *testing.T) {
	h := newHarness(t)
	ha := h.sharedTenant("apple-app", "growth")
	owner := ha.sharedOwner("ada@iphone.test")
	caps := func() map[string]any {
		return h.mobile(call{host: sharedHost, method: "GET", path: "/api/v1/mobile/auth/capabilities"}).data()["apple"].(map[string]any)
	}
	if caps()["enabled"] != false {
		t.Fatal("offered while off")
	}
	h.expect(h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/apple/nonce"}), 404, "OAUTH_PROVIDER_DISABLED")
	f := h.setUpApple()
	if caps()["enabled"] != true {
		t.Fatal("not offered")
	}
	const inst = "install-0005-eeeeeeee"
	ada := appleAccount{Subject: "002.ada", Email: "ada@iphone.test", Verified: "true", Private: "false"}
	nonce := func() string {
		r := h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/apple/nonce"})
		h.expect(r, 200, "")
		return str(r.data(), "nonce")
	}
	login := func(acct appleAccount, change func(*appleGrant)) resp {
		n := nonce()
		g := appleGrant{acct: acct, clientID: appleBundle, nonce: n}
		code := f.grant(g)
		if change != nil {
			change(&g)
		}
		return h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/apple",
			body: map[string]any{"id_token": f.idToken(g), "nonce": n, "authorization_code": code, "device": device(inst)}})
	}

	h.expect(login(ada, func(g *appleGrant) { g.wrongAudience = true }), 502, "OAUTH_FAILED")
	// The web client's token is not the app's.
	h.expect(login(ada, func(g *appleGrant) { g.clientID = appleServices }), 502, "OAUTH_FAILED")
	h.expect(login(ada, func(g *appleGrant) { g.noNonce = true }), 502, "OAUTH_FAILED")
	h.expect(login(ada, func(g *appleGrant) { g.expired = true }), 502, "OAUTH_FAILED")
	h.expect(login(appleAccount{Subject: "002.ada", Email: "ada@iphone.test", Verified: false}, nil), 403, "OAUTH_EMAIL_UNVERIFIED")
	h.expect(login(appleAccount{Subject: "002.no", Email: "nobody@iphone.test", Verified: true}, nil), 403, "OAUTH_NO_ACCOUNT")
	h.expect(login(appleAccount{Subject: "002.no", Email: "no@privaterelay.appleid.com", Verified: true, Private: true}, nil), 403, "OAUTH_RELAY_NO_ACCOUNT")

	r := login(ada, nil)
	h.expect(r, 200, "")
	if r.data()["status"] != "authenticated" || r.data()["session"].(map[string]any)["workspace"].(map[string]any)["id"] != ha.tenantID.String() {
		t.Fatalf("apple %s", r.raw)
	}
	var client string
	var audited int
	if err := h.owner.QueryRow(context.Background(), `SELECT token_client_id FROM user_identities WHERE subject = '002.ada'`).Scan(&client); err != nil || client != appleBundle {
		t.Fatalf("token of %q, %v", client, err)
	}
	if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action = 'user.identity_link'`, ha.tenantID).Scan(&audited); err != nil || audited != 1 {
		t.Fatalf("%d link entries, %v", audited, err)
	}

	// A nonce works once, and for its own provider only.
	n := nonce()
	body := map[string]any{"id_token": f.idToken(appleGrant{acct: ada, clientID: appleBundle, nonce: n}), "nonce": n, "device": device(inst)}
	h.expect(h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/apple", body: body}), 200, "")
	h.expect(h.mobile(call{host: sharedHost, method: "POST", path: "/api/v1/mobile/auth/apple", body: body}), 401, "OAUTH_NONCE_INVALID")

	ha.enrolTOTP(owner)
	if r := login(ada, nil); r.status != 200 || r.data()["status"] != "mfa_required" {
		t.Fatalf("with TOTP %s", r.raw)
	}

	// Purging the company with its accounts ends the authorization at Apple.
	h.runPrivacy()
	if _, err := h.owner.Exec(context.Background(), `UPDATE tenants SET status = 'suspended' WHERE id = $1`, ha.tenantID); err != nil {
		t.Fatal(err)
	}
	if _, err := h.svc.privacy.Purge(context.Background(), privacy.PurgeRequest{Kind: privacy.PurgeCompany, Target: ha.tenantID,
		Execute: true, IncludeAccounts: true}); err != nil {
		t.Fatal(err)
	}
	if n := h.countRows(`SELECT count(*) FROM user_identities WHERE subject = '002.ada'`); n != 0 {
		t.Fatalf("%d linked accounts left", n)
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if len(f.revoked) != 1 || !strings.HasPrefix(f.revoked[0], appleBundle+":refresh-") {
		t.Fatalf("revoked %v", f.revoked)
	}
}
