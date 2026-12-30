package connect

import (
	"net/url"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
)

func TestNormalizeAddress(t *testing.T) {
	ok := map[string]string{
		"https://Shop.Example.com/":         "https://shop.example.com",
		" https://shop.example.com/store/ ": "https://shop.example.com/store",
		"https://shop.example.com:443":      "https://shop.example.com",
		"https://shop.example.com:8443/":    "https://shop.example.com:8443",
	}
	for in, want := range ok {
		got, err := NormalizeAddress(in)
		if err != nil || got != want {
			t.Errorf("%q → %q, %v; want %q", in, got, err, want)
		}
	}
	for _, in := range []string{"http://shop.example.com", "https://localhost", "https://10.0.0.1", "https://[::1]",
		"https://user:pw@shop.example.com", "https://intranet", "https://db.internal", "shop.example.com", ""} {
		if _, err := NormalizeAddress(in); err == nil {
			t.Errorf("%q accepted", in)
		}
	}
}

func TestAuthorizeURL(t *testing.T) {
	c := registry.Connection{OAuth: &registry.OAuth{Flow: registry.FlowWCAuth, AuthorizeURL: "{store_url}/wc-auth/v1/authorize"}}
	raw, err := AuthorizeURL(c, map[string]string{"store_url": "https://shop.example.com"}, Authorization{State: "st4te",
		CallbackURL: "https://extensions.messora.tech/oauth/callback", ReturnURL: "https://app.messora.tech/market/woocommerce?connection=1"})
	if err != nil {
		t.Fatal(err)
	}
	u, _ := url.Parse(raw)
	q := u.Query()
	if u.Host != "shop.example.com" || u.Path != "/wc-auth/v1/authorize" || q.Get("user_id") != "st4te" || q.Get("scope") != "read_write" ||
		q.Get("app_name") != "Messora" || q.Get("callback_url") != "https://extensions.messora.tech/oauth/callback" ||
		!strings.HasPrefix(q.Get("return_url"), "https://app.messora.tech/") {
		t.Fatalf("wc-auth url %s", raw)
	}
	if _, err := AuthorizeURL(c, nil, Authorization{State: "s"}); err == nil {
		t.Fatal("a missing field was accepted")
	}
	code := registry.Connection{OAuth: &registry.OAuth{Flow: registry.FlowAuthorizationCode, AuthorizeURL: "https://auth.example.com/authorize", Scopes: []string{"a", "b"}}}
	if _, err := AuthorizeURL(code, nil, Authorization{State: "s"}); err == nil {
		t.Fatal("no client id accepted")
	}
	raw, err = AuthorizeURL(code, nil, Authorization{State: "s", CallbackURL: "https://cb", ClientID: "client"})
	if err != nil || !strings.Contains(raw, "scope=a+b") || !strings.Contains(raw, "state=s") || !strings.Contains(raw, "client_id=client") {
		t.Fatalf("authorization code url %s %v", raw, err)
	}
	// PKCE with a public client, and the workspace's address.
	code.OAuth.PKCE, code.OAuth.WorkspaceParam = true, "workspace"
	verifier, challenge, err := NewVerifier()
	if err != nil || len(verifier) < 43 || challenge != Challenge(verifier) {
		t.Fatalf("verifier %q %q %v", verifier, challenge, err)
	}
	a := Authorization{State: "s", CallbackURL: "https://cb", ClientID: "messora", Workspace: "https://shop.example.com"}
	if _, err := AuthorizeURL(code, nil, a); err == nil {
		t.Fatal("PKCE without a challenge accepted")
	}
	a.Challenge = challenge
	raw, err = AuthorizeURL(code, nil, a)
	u, _ = url.Parse(raw)
	if q = u.Query(); err != nil || q.Get("code_challenge") != challenge || q.Get("code_challenge_method") != "S256" ||
		q.Get("workspace") != "https://shop.example.com" || strings.Contains(raw, verifier) {
		t.Fatalf("PKCE url %s %v", raw, err)
	}
	// RFC 7636, appendix B.
	if got := Challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"); got != "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM" {
		t.Fatalf("challenge %s", got)
	}
}

func TestStateHintAndURLs(t *testing.T) {
	st, hash, err := NewState()
	if err != nil || len(st) < 32 || string(HashState(st)) != string(hash) || len(hash) != 32 {
		t.Fatalf("state %q %x %v", st, hash, err)
	}
	if Hint("short") != "" || Hint("ck_1234567890abcd") != "abcd" {
		t.Fatal("hint")
	}
	id := uuid.MustParse("01900000-0000-7000-8000-000000000001")
	if got := HookURL("https://extensions.messora.tech/", id, "events"); got != "https://extensions.messora.tech/hooks/"+id.String()+"/events" {
		t.Fatal(got)
	}
	if CallbackURL("https://extensions.messora.tech/") != "https://extensions.messora.tech/oauth/callback" {
		t.Fatal("callback")
	}
}
