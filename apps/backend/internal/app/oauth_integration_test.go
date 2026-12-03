//go:build integration

package app

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coreos/go-oidc/v3/oidc/oidctest"
	"github.com/pquerna/otp/totp"

	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
)

// Sign-in with GitHub and Google against fake providers.

type fakeAccount struct {
	Subject, Email, Name string
	Verified             bool
}

type fakeGrant struct {
	acct                                 fakeAccount
	challenge, redirect, clientID, nonce string
}

// fakeProviders is GitHub (OAuth 2.0 + REST) and Google (OpenID Connect)
// in one server: it checks the client, the redirect URI and PKCE at the
// token endpoint, and signs Google's ID tokens.
type fakeProviders struct {
	t      *testing.T
	srv    *httptest.Server
	oidc   *oidctest.Server
	key    *rsa.PrivateKey
	mu     sync.Mutex
	grants map[string]fakeGrant
	tokens map[string]fakeAccount
	seq    int
	// badNonce makes the next ID token carry another nonce.
	badNonce bool
}

const (
	ghClient, ghSecret = "gh-client-id", "gh-client-secret-123"    // gitleaks:allow (test fixture)
	gClient, gSecret   = "g-client-id.apps", "g-client-secret-456" // gitleaks:allow (test fixture)
)

func newFakeProviders(t *testing.T) *fakeProviders {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	f := &fakeProviders{t: t, key: key, grants: map[string]fakeGrant{}, tokens: map[string]fakeAccount{},
		oidc: &oidctest.Server{PublicKeys: []oidctest.PublicKey{{PublicKey: key.Public(), KeyID: "k1", Algorithm: "RS256"}}}}
	mux := http.NewServeMux()
	mux.Handle("/.well-known/openid-configuration", f.oidc)
	mux.Handle("/keys", f.oidc)
	mux.HandleFunc("/login/oauth/access_token", func(w http.ResponseWriter, r *http.Request) { f.token(w, r, false) })
	mux.HandleFunc("/token", func(w http.ResponseWriter, r *http.Request) { f.token(w, r, true) })
	mux.HandleFunc("/user", func(w http.ResponseWriter, r *http.Request) {
		a, ok := f.bearer(r)
		if !ok {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		var id int64
		_, _ = fmt.Sscan(a.Subject, &id)
		_ = json.NewEncoder(w).Encode(map[string]any{"id": id, "login": "gh-" + a.Subject, "name": a.Name})
	})
	mux.HandleFunc("/user/emails", func(w http.ResponseWriter, r *http.Request) {
		a, ok := f.bearer(r)
		if !ok {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		_ = json.NewEncoder(w).Encode([]map[string]any{
			{"email": "noreply-" + a.Subject + "@users.noreply.github.com", "primary": false, "verified": true},
			{"email": a.Email, "primary": true, "verified": a.Verified},
		})
	})
	f.srv = httptest.NewServer(mux)
	t.Cleanup(f.srv.Close)
	f.oidc.SetIssuer(f.srv.URL)
	return f
}

func (f *fakeProviders) endpoints() identity.OAuthEndpoints {
	return identity.OAuthEndpoints{GitHubAuthURL: f.srv.URL + "/login/oauth/authorize", GitHubTokenURL: f.srv.URL + "/login/oauth/access_token",
		GitHubAPIURL: f.srv.URL, GoogleIssuer: f.srv.URL}
}

func (f *fakeProviders) bearer(r *http.Request) (fakeAccount, bool) {
	f.mu.Lock()
	defer f.mu.Unlock()
	a, ok := f.tokens[strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")]
	return a, ok
}

func (f *fakeProviders) token(w http.ResponseWriter, r *http.Request, google bool) {
	_ = r.ParseForm()
	f.mu.Lock()
	g, ok := f.grants[r.Form.Get("code")]
	delete(f.grants, r.Form.Get("code"))
	f.seq++
	access := fmt.Sprintf("at-%d", f.seq)
	f.mu.Unlock()
	sum := sha256.Sum256([]byte(r.Form.Get("code_verifier")))
	clientID, secret := r.Form.Get("client_id"), r.Form.Get("client_secret")
	if u, p, basic := r.BasicAuth(); basic {
		clientID, secret = u, p
	}
	want := ghSecret
	if google {
		want = gSecret
	}
	switch {
	case !ok:
		http.Error(w, `{"error":"invalid_grant"}`, http.StatusBadRequest)
		return
	case base64.RawURLEncoding.EncodeToString(sum[:]) != g.challenge:
		http.Error(w, `{"error":"invalid_grant","error_description":"PKCE"}`, http.StatusBadRequest)
		return
	case r.Form.Get("redirect_uri") != g.redirect || clientID != g.clientID || secret != want:
		http.Error(w, `{"error":"invalid_client"}`, http.StatusUnauthorized)
		return
	}
	f.mu.Lock()
	f.tokens[access] = g.acct
	nonce := g.nonce
	if f.badNonce {
		nonce, f.badNonce = "another-nonce", false
	}
	f.mu.Unlock()
	out := map[string]any{"access_token": access, "token_type": "bearer", "expires_in": 3600}
	if google {
		claims, _ := json.Marshal(map[string]any{"iss": f.srv.URL, "aud": g.clientID, "sub": g.acct.Subject, "email": g.acct.Email,
			"email_verified": g.acct.Verified, "name": g.acct.Name, "nonce": nonce, "iat": time.Now().Unix(), "exp": time.Now().Add(time.Hour).Unix()})
		out["id_token"] = oidctest.SignIDToken(f.key, "k1", "RS256", string(claims))
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(out)
}

// consent is the person approving at the provider: it returns the code
// and state the provider sends back to the callback.
func (f *fakeProviders) consent(authorizeURL string, acct fakeAccount) (code, state, redirect string) {
	f.t.Helper()
	u, err := url.Parse(authorizeURL)
	if err != nil || !strings.HasPrefix(authorizeURL, f.srv.URL) {
		f.t.Fatalf("authorize URL %s", authorizeURL)
	}
	q := u.Query()
	if q.Get("code_challenge_method") != "S256" || q.Get("code_challenge") == "" || q.Get("state") == "" || q.Get("response_type") != "code" {
		f.t.Fatalf("authorize URL lacks PKCE/state: %s", authorizeURL)
	}
	if strings.HasSuffix(u.Path, "/auth") && q.Get("nonce") == "" {
		f.t.Fatalf("OpenID request without nonce: %s", authorizeURL)
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.seq++
	code = fmt.Sprintf("code-%d", f.seq)
	f.grants[code] = fakeGrant{acct: acct, challenge: q.Get("code_challenge"), redirect: q.Get("redirect_uri"), clientID: q.Get("client_id"), nonce: q.Get("nonce")}
	return code, q.Get("state"), q.Get("redirect_uri")
}

// oauthStart begins a provider sign-in at host.
func (h *harness) oauthStart(host, provider string, body map[string]any) string {
	h.t.Helper()
	r := h.do(fromNewIP(call{host: host, method: "POST", path: "/api/v1/auth/oauth/" + provider + "/start", body: body}))
	h.expect(r, 200, "")
	return r.data()["authorize_url"].(string)
}

// oauthCallback is the provider's redirect to the shared host.
func (h *harness) oauthCallback(provider, code, state string) resp {
	h.t.Helper()
	return h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/oauth/" + provider + "/callback", body: map[string]any{"code": code, "state": state}}))
}

func TestOAuthSignIn(t *testing.T) {
	h := newHarness(t)
	f := newFakeProviders(t)
	h.svc.identity.SetOAuthEndpoints(f.endpoints(), f.srv.Client())
	ha := h.sharedTenant("oauth-co", "growth")
	owner := ha.sharedOwner("ada@oauth.test")
	ada := fakeAccount{Subject: "1001", Email: "Ada@OAuth.test", Name: "Ada Lovelace", Verified: true}

	t.Run("off by default: no buttons, no endpoints", func(t *testing.T) {
		caps := h.do(call{host: sharedHost, method: "GET", path: "/api/v1/auth/capabilities"}).data()
		if p, _ := caps["oauth_providers"].([]any); len(p) != 0 {
			t.Fatalf("capabilities %v", caps)
		}
		h.expect(h.do(call{host: sharedHost, method: "POST", path: "/api/v1/auth/oauth/github/start", body: map[string]any{"intent": "login"}}), 404, "OAUTH_PROVIDER_DISABLED")
		h.expect(h.oauthCallback("github", "x", "mso_aaaaaaaaaaaaaaaaaaaaaaaa"), 404, "OAUTH_PROVIDER_DISABLED")
		r := h.adminDo(call{method: "GET", path: "/settings/sign-in"})
		h.expect(r, 200, "")
		if r.data()["allow_signup"] != false || len(r.data()["providers"].([]any)) != 2 {
			t.Fatalf("settings %s", r.raw)
		}
	})

	t.Run("the admin turns GitHub on", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"github": map[string]any{"enabled": true}}}), 422, "VALIDATION_ERROR")
		r := h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"github": map[string]any{"enabled": true, "client_id": ghClient, "client_secret": ghSecret}}})
		h.expect(r, 200, "")
		if strings.Contains(string(r.raw), ghSecret) {
			t.Fatal("the secret came back")
		}
		gh := r.data()["providers"].([]any)[0].(map[string]any)
		if gh["provider"] != "github" || gh["enabled"] != true || gh["client_secret_set"] != true || gh["callback_url"] != "https://"+sharedHost+"/auth/oauth/callback/github" {
			t.Fatalf("github %v", gh)
		}
		caps := h.do(call{host: sharedHost, method: "GET", path: "/api/v1/auth/capabilities"}).data()
		if p := caps["oauth_providers"].([]any); len(p) != 1 || p[0] != "github" {
			t.Fatalf("capabilities %v", caps)
		}
		// Google stays off.
		h.expect(h.do(call{host: sharedHost, method: "POST", path: "/api/v1/auth/oauth/google/start", body: map[string]any{"intent": "login"}}), 404, "OAUTH_PROVIDER_DISABLED")
	})

	t.Run("a verified address links on first sign-in; state is single use", func(t *testing.T) {
		code, state, redirect := f.consent(h.oauthStart(sharedHost, "github", map[string]any{"intent": "login", "next": "/inbox"}), ada)
		if redirect != "https://"+sharedHost+"/auth/oauth/callback/github" {
			t.Fatalf("redirect %s", redirect)
		}
		r := h.oauthCallback("github", code, state)
		h.expect(r, 200, "")
		if r.data()["status"] != "authenticated" || r.data()["next"] != "/inbox" {
			t.Fatalf("result %s", r.raw)
		}
		session := r.data()["session"].(map[string]any)["session_token"].(string)
		me := h.do(call{host: sharedHost, method: "GET", path: "/api/v1/me", token: session}).data()
		if me["tenant"].(map[string]any)["id"] != ha.tenantID.String() {
			t.Fatalf("me %v", me)
		}
		ids := ha.do(call{method: "GET", path: "/api/v1/me/identities", token: owner}).list()
		if len(ids) != 1 || ids[0].(map[string]any)["provider"] != "github" || ids[0].(map[string]any)["email"] != "ada@oauth.test" {
			t.Fatalf("identities %v", ids)
		}
		notices := 0
		h.mail.mu.Lock()
		for _, m := range h.mail.sent {
			if m.To == "ada@oauth.test" && strings.Contains(m.Body, "GitHub · ada@oauth.test") {
				notices++
			}
		}
		h.mail.mu.Unlock()
		if notices != 1 {
			t.Fatalf("%d notices of the linked account", notices)
		}
		h.expect(h.oauthCallback("github", code, state), 400, "OAUTH_STATE_INVALID")
		// A forged state never started here.
		h.expect(h.oauthCallback("github", code, "mso_forgedforgedforgedforged"), 400, "OAUTH_STATE_INVALID")
		// The callback is the shared host's only.
		h.expect(h.do(call{method: "POST", path: "/api/v1/auth/oauth/github/callback", body: map[string]any{"code": code, "state": state}}), 404, "")
	})

	t.Run("PKCE and the client are checked at the token endpoint", func(t *testing.T) {
		code, state, _ := f.consent(h.oauthStart(sharedHost, "github", map[string]any{"intent": "login"}), ada)
		f.mu.Lock()
		g := f.grants[code]
		g.challenge = "not-the-challenge"
		f.grants[code] = g
		f.mu.Unlock()
		h.expect(h.oauthCallback("github", code, state), 502, "OAUTH_FAILED")
	})

	t.Run("e-mail verification rules", func(t *testing.T) {
		code, state, _ := f.consent(h.oauthStart(sharedHost, "github", map[string]any{"intent": "login"}), fakeAccount{Subject: "1002", Email: "ada@oauth.test", Verified: false})
		h.expect(h.oauthCallback("github", code, state), 403, "OAUTH_EMAIL_UNVERIFIED")
		// A Messora account whose own address is unconfirmed never links.
		h.signup("eve-co", "eve@oauth.test")
		code, state, _ = f.consent(h.oauthStart(sharedHost, "github", map[string]any{"intent": "login"}), fakeAccount{Subject: "1003", Email: "eve@oauth.test", Verified: true})
		h.expect(h.oauthCallback("github", code, state), 403, "OAUTH_ACCOUNT_UNVERIFIED")
		// No account, sign-up with providers off.
		code, state, _ = f.consent(h.oauthStart(sharedHost, "github", map[string]any{"intent": "login"}), fakeAccount{Subject: "1004", Email: "new@oauth.test", Verified: true})
		h.expect(h.oauthCallback("github", code, state), 403, "OAUTH_NO_ACCOUNT")
	})

	t.Run("sign-up with a provider when the admin allows it", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"allow_signup": true}}), 200, "")
		if caps := h.do(call{host: sharedHost, method: "GET", path: "/api/v1/auth/capabilities"}).data(); caps["oauth_signup"] != true {
			t.Fatalf("capabilities %v", caps)
		}
		code, state, _ := f.consent(h.oauthStart(sharedHost, "github", map[string]any{"intent": "signup", "attribution": map[string]any{
			"last_touch": map[string]any{"source": "newsletter", "campaign": "oauth"}, "ga_client_id": "77.88"}}), fakeAccount{Subject: "1005", Email: "neo@oauth.test", Name: "Neo", Verified: true})
		r := h.oauthCallback("github", code, state)
		h.expect(r, 200, "")
		if r.data()["status"] != "signup_required" || r.data()["email"] != "neo@oauth.test" {
			t.Fatalf("result %s", r.raw)
		}
		ticket := r.data()["signup_ticket"].(string)
		body := map[string]any{"name": "Neo", "email": "other@oauth.test", "password": ownerPassword, "company_name": "Neo Co", "locale": "en", "accept_terms": true, "oauth_ticket": ticket}
		h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/signup", body: body})), 422, "VALIDATION_ERROR")
		body["email"] = "neo@oauth.test"
		r = h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/signup", body: body}))
		h.expect(r, 201, "")
		if r.data()["verification_required"] != false {
			t.Fatalf("signup %s", r.raw)
		}
		// How the person came survives the provider's round trip.
		var campaign, client string
		if err := h.owner.QueryRow(t.Context(), `SELECT lt_campaign, ga_client_id FROM tenant_attribution WHERE tenant_id = $1`,
			r.data()["tenant"].(map[string]any)["id"]).Scan(&campaign, &client); err != nil || campaign != "oauth" || client != "77.88" {
			t.Fatalf("attribution of a provider sign-up: %q %q %v", campaign, client, err)
		}
		// Verified at once, and the provider signs in from now on.
		h.expect(h.login(sharedHost, "neo@oauth.test"), 200, "")
		code, state, _ = f.consent(h.oauthStart(sharedHost, "github", map[string]any{"intent": "login"}), fakeAccount{Subject: "1005", Email: "neo@oauth.test", Verified: true})
		if r := h.oauthCallback("github", code, state); r.status != 200 || r.data()["status"] != "authenticated" {
			t.Fatalf("sign-in after sign-up %s", r.raw)
		}
		// The ticket was used.
		h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/signup", body: body})), 422, "VALIDATION_ERROR")
		h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"allow_signup": false}}), 200, "")
	})

	t.Run("Google (OpenID Connect): nonce and verified address", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"google": map[string]any{"enabled": true, "client_id": gClient, "client_secret": gSecret}}}), 200, "")
		g := fakeAccount{Subject: "google-ada", Email: "ada@oauth.test", Name: "Ada", Verified: true}
		f.badNonce = true
		code, state, _ := f.consent(h.oauthStart(sharedHost, "google", map[string]any{"intent": "login"}), g)
		h.expect(h.oauthCallback("google", code, state), 502, "OAUTH_FAILED")
		code, state, _ = f.consent(h.oauthStart(sharedHost, "google", map[string]any{"intent": "login"}), fakeAccount{Subject: "google-x", Email: "ada@oauth.test", Verified: false})
		h.expect(h.oauthCallback("google", code, state), 403, "OAUTH_EMAIL_UNVERIFIED")
		code, state, _ = f.consent(h.oauthStart(sharedHost, "google", map[string]any{"intent": "login"}), g)
		r := h.oauthCallback("google", code, state)
		h.expect(r, 200, "")
		if r.data()["status"] != "authenticated" {
			t.Fatalf("google %s", r.raw)
		}
	})

	t.Run("linking from Account → Security needs re-authentication", func(t *testing.T) {
		hb := h.sharedTenant("link-co", "growth")
		bob := hb.sharedOwner("bob@oauth.test")
		h.dropReauth(bob)
		hb.expect(hb.do(call{method: "POST", path: "/api/v1/me/identities/google", token: bob}), 403, "REAUTH_REQUIRED")
		hb.expect(hb.do(call{method: "POST", path: "/api/v1/auth/reauth", token: bob, body: map[string]any{"password": ownerPassword}}), 200, "")
		r := hb.do(call{method: "POST", path: "/api/v1/me/identities/google", token: bob})
		hb.expect(r, 200, "")
		// Ada's Google account is taken.
		code, state, _ := f.consent(r.data()["authorize_url"].(string), fakeAccount{Subject: "google-ada", Email: "ada@oauth.test", Verified: true})
		h.expect(h.oauthCallback("google", code, state), 409, "OAUTH_IDENTITY_TAKEN")
		r = hb.do(call{method: "POST", path: "/api/v1/me/identities/google", token: bob})
		code, state, _ = f.consent(r.data()["authorize_url"].(string), fakeAccount{Subject: "google-bob", Email: "bob.personal@gmail.test", Verified: true})
		r = h.oauthCallback("google", code, state)
		h.expect(r, 200, "")
		if r.data()["status"] != "linked" || r.data()["redirect_url"] != "https://"+sharedHost+"/account/security?linked=google" {
			t.Fatalf("link %s", r.raw)
		}
		// The linked account now signs Bob in, though its address differs.
		code, state, _ = f.consent(h.oauthStart(sharedHost, "google", map[string]any{"intent": "login"}), fakeAccount{Subject: "google-bob", Email: "bob.personal@gmail.test", Verified: true})
		if r := h.oauthCallback("google", code, state); r.status != 200 || r.data()["status"] != "authenticated" {
			t.Fatalf("bob %s", r.raw)
		}
		hb.expect(hb.do(call{method: "DELETE", path: "/api/v1/me/identities/google", token: bob}), 204, "")
		hb.expect(hb.do(call{method: "DELETE", path: "/api/v1/me/identities/google", token: bob}), 404, "")
		code, state, _ = f.consent(h.oauthStart(sharedHost, "google", map[string]any{"intent": "login"}), fakeAccount{Subject: "google-bob", Email: "bob.personal@gmail.test", Verified: true})
		h.expect(h.oauthCallback("google", code, state), 403, "OAUTH_NO_ACCOUNT")
	})

	t.Run("TOTP is asked after a provider sign-in", func(t *testing.T) {
		secret := ha.enrolTOTP(owner)
		code, state, _ := f.consent(h.oauthStart(sharedHost, "github", map[string]any{"intent": "login"}), ada)
		r := h.oauthCallback("github", code, state)
		h.expect(r, 200, "")
		if r.data()["status"] != "mfa_required" || r.data()["redirect_url"] != nil {
			t.Fatalf("result %s", r.raw)
		}
		otp, _ := totp.GenerateCode(secret, time.Now().Add(30*time.Second))
		h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/login/mfa", body: map[string]any{"mfa_token": r.data()["mfa_token"], "code": otp}})), 200, "")
	})

	t.Run("a Kurumsal address goes through the shared host and back", func(t *testing.T) {
		hc := h.sharedTenant("kurum-co", "enterprise")
		carol := hc.sharedOwner("carol@oauth.test")
		_ = carol
		host := h.kurumsal(hc.tenantID, "kurumco")
		code, state, _ := f.consent(h.oauthStart(host, "github", map[string]any{"intent": "signup"}), fakeAccount{Subject: "2001", Email: "carol@oauth.test", Verified: true})
		r := h.oauthCallback("github", code, state)
		h.expect(r, 200, "")
		link, _ := r.data()["redirect_url"].(string)
		if r.data()["status"] != "redirect" || !strings.HasPrefix(link, "https://"+host+"/auth/handoff?token=") {
			t.Fatalf("result %s", r.raw)
		}
		tok := link[strings.Index(link, "token=")+6:]
		r = h.do(call{host: host, method: "POST", path: "/api/v1/auth/handoff", body: map[string]any{"token": tok}})
		h.expect(r, 200, "")
		me := h.do(call{host: host, method: "GET", path: "/api/v1/me", token: r.data()["session_token"].(string)}).data()
		if me["tenant"].(map[string]any)["id"] != hc.tenantID.String() {
			t.Fatalf("me %v", me)
		}
		// Ada is no member of that company: back at its address she fails
		// like a wrong password.
		code, state, _ = f.consent(h.oauthStart(host, "github", map[string]any{"intent": "login"}), ada)
		h.expect(h.oauthCallback("github", code, state), 401, "INVALID_CREDENTIALS")
	})

	t.Run("switching a provider off closes it at once", func(t *testing.T) {
		start := h.oauthStart(sharedHost, "github", map[string]any{"intent": "login"})
		h.expect(h.adminDo(call{method: "PATCH", path: "/settings/sign-in", body: map[string]any{"github": map[string]any{"enabled": false}}}), 200, "")
		code, state, _ := f.consent(start, ada)
		h.expect(h.oauthCallback("github", code, state), 404, "OAUTH_PROVIDER_DISABLED")
		h.expect(h.do(call{host: sharedHost, method: "POST", path: "/api/v1/auth/oauth/github/start", body: map[string]any{"intent": "login"}}), 404, "OAUTH_PROVIDER_DISABLED")
	})
}
