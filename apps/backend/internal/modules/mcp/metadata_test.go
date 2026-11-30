package mcp

import (
	"context"
	"crypto/tls"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

func TestMetadataURLRules(t *testing.T) {
	for raw, ok := range map[string]bool{
		"https://app.example.com/oauth/client.json":           true,
		"https://app.example.com:8443/client":                 true,
		"http://app.example.com/client.json":                  false,
		"https://app.example.com":                             false,
		"https://app.example.com/":                            false,
		"https://app.example.com/client.json#x":               false,
		"https://app.example.com/client.json?v=1":             false,
		"https://user:pw@app.example.com/client.json":         false, // gitleaks:allow (test fixture)
		"https://app.example.com/a/../client.json":            false,
		"https://app.example.com/./client.json":               false,
		"https://app.example.com/a/%2e%2e/client.json":        false,
		"https://app.example.com/" + strings.Repeat("a", 500): false,
	} {
		if err := checkMetadataURL(raw); (err == nil) != ok {
			t.Errorf("%s: %v, want ok=%v", raw, err, ok)
		}
	}
	if isMetadataClientID("mcp_abc") || !isMetadataClientID("https://app.example.com/c") {
		t.Error("isMetadataClientID")
	}
}

func TestClientDocumentValidation(t *testing.T) {
	const id = "https://app.example.com/client.json"
	good := func() clientDocument {
		d := clientDocument{ClientID: id}
		d.RedirectURIs = []string{"https://app.example.com/cb"}
		d.ClientName = "Example"
		return d
	}
	if err := good().validate(id); err != nil {
		t.Fatalf("good document: %v", err)
	}
	cases := map[string]func(d *clientDocument){
		"client_id mismatch":    func(d *clientDocument) { d.ClientID = "https://app.example.com/other.json" },
		"no redirects":          func(d *clientDocument) { d.RedirectURIs = nil },
		"javascript redirect":   func(d *clientDocument) { d.RedirectURIs = []string{"javascript:alert(1)"} },
		"http redirect":         func(d *clientDocument) { d.RedirectURIs = []string{"http://evil.example/cb"} },
		"client secret":         func(d *clientDocument) { d.ClientSecret = []byte(`"s"`) },
		"secret expiry":         func(d *clientDocument) { d.ClientSecretExpiresAt = []byte(`0`) },
		"private_key_jwt":       func(d *clientDocument) { d.TokenEndpointAuthMethod = "private_key_jwt" },
		"client_secret_basic":   func(d *clientDocument) { d.TokenEndpointAuthMethod = "client_secret_basic" },
		"client credentials":    func(d *clientDocument) { d.GrantTypes = []string{"client_credentials"} },
		"implicit response":     func(d *clientDocument) { d.ResponseTypes = []string{"token"} },
		"refresh only":          func(d *clientDocument) { d.GrantTypes = []string{"refresh_token"} },
		"eleven redirect addrs": func(d *clientDocument) { d.RedirectURIs = slicesRepeat("https://app.example.com/cb", 11) },
	}
	for name, mutate := range cases {
		d := good()
		mutate(&d)
		if err := d.validate(id); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
	d := good()
	d.TokenEndpointAuthMethod = "none"
	if err := d.validate(id); err != nil {
		t.Errorf("auth method none: %v", err)
	}
	// claude.ai's document also lists the jwt-bearer grant; the grants
	// Messora serves are there, so the extra one is ignored.
	d = good()
	d.TokenEndpointAuthMethod = "none"
	d.GrantTypes = []string{"authorization_code", "refresh_token", "urn:ietf:params:oauth:grant-type:jwt-bearer"}
	d.ResponseTypes = []string{"code"}
	if err := d.validate(id); err != nil {
		t.Errorf("extra grant type: %v", err)
	}
}

func slicesRepeat(s string, n int) []string {
	out := make([]string, n)
	for i := range out {
		out[i] = s
	}
	return out
}

// staticResolver answers every name with one address.
type staticResolver struct{ addr netip.Addr }

func (r staticResolver) LookupNetIP(context.Context, string, string) ([]netip.Addr, error) {
	return []netip.Addr{r.addr}, nil
}

// The production client refuses non-public destinations: IP literals,
// localhost and names that resolve to private or metadata addresses (the
// dialled address is what is checked).
func TestMetadataFetchRefusesPrivateAddresses(t *testing.T) {
	ctx := context.Background()
	for _, c := range []struct {
		url      string
		resolves string
	}{
		{"https://127.0.0.1/client.json", ""},
		{"https://[::1]/client.json", ""},
		{"https://10.1.2.3/client.json", ""},
		{"https://169.254.169.254/latest/meta-data", ""},
		{"https://localhost/client.json", ""},
		{"https://app.example.com/client.json", "192.168.1.10"},
		{"https://app.example.com/client.json", "127.0.0.1"},
		{"https://app.example.com/client.json", "169.254.169.254"},
		{"https://app.example.com/client.json", "fd00::1"},
	} {
		o := safehttp.Options{Timeout: time.Second, MaxResponseBytes: maxMetadataBytes}
		if c.resolves != "" {
			o.Resolver = staticResolver{netip.MustParseAddr(c.resolves)}
		}
		_, _, err := fetchClientDocument(ctx, safehttp.New(o), c.url, time.Now())
		var me *metadataError
		if !errors.As(err, &me) || !strings.Contains(me.reason, "not a public") {
			t.Errorf("%s (%s): %v", c.url, c.resolves, err)
		}
	}
}

// tlsClient trusts srv's certificate and lets it be reached on loopback
// (test binaries only).
func tlsClient(srv *httptest.Server) *safehttp.Client {
	c := safehttp.New(safehttp.Options{AllowPrivate: true, Timeout: 2 * time.Second, MaxResponseBytes: maxMetadataBytes})
	c.HTTPClient().Transport.(*http.Transport).TLSClientConfig = srv.Client().Transport.(*http.Transport).TLSClientConfig.Clone()
	return c
}

func TestMetadataFetch(t *testing.T) {
	var body, contentType, cacheControl string
	status := http.StatusOK
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/moved" {
			http.Redirect(w, r, "/client.json", http.StatusFound)
			return
		}
		w.Header().Set("Content-Type", contentType)
		if cacheControl != "" {
			w.Header().Set("Cache-Control", cacheControl)
		}
		w.WriteHeader(status)
		_, _ = w.Write([]byte(body))
	}))
	defer srv.Close()
	c := tlsClient(srv)
	id := srv.URL + "/client.json"
	ctx := context.Background()
	reset := func() {
		body = `{"client_id":"` + id + `","client_name":"Example","redirect_uris":["https://app.example.com/cb"],"token_endpoint_auth_method":"none"}`
		contentType, cacheControl, status = "application/json; charset=utf-8", "max-age=600", http.StatusOK
	}

	reset()
	d, ttl, err := fetchClientDocument(ctx, c, id, time.Now())
	if err != nil || d.ClientName != "Example" || ttl != 10*time.Minute {
		t.Fatalf("fetch: %+v %v %v", d, ttl, err)
	}

	fails := map[string]func(){
		"not found":    func() { status = http.StatusNotFound },
		"not json":     func() { contentType = "text/html" },
		"array":        func() { body = `[]` },
		"oversize":     func() { body = `{"client_name":"` + strings.Repeat("x", maxMetadataBytes) + `"}` },
		"wrong id":     func() { body = strings.Replace(body, "/client.json", "/other.json", 1) },
		"with secret":  func() { body = strings.Replace(body, `"client_name"`, `"client_secret":"s","client_name"`, 1) },
		"not a object": func() { body = `"x"` },
	}
	for name, change := range fails {
		reset()
		change()
		if _, _, err := fetchClientDocument(ctx, c, id, time.Now()); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
	reset()
	if _, _, err := fetchClientDocument(ctx, c, srv.URL+"/moved", time.Now()); err == nil || !strings.Contains(err.Error(), "redirects") {
		t.Errorf("redirect followed: %v", err)
	}
	// A certificate the client does not trust.
	untrusted := safehttp.New(safehttp.Options{AllowPrivate: true, Timeout: 2 * time.Second})
	untrusted.HTTPClient().Transport.(*http.Transport).TLSClientConfig = &tls.Config{MinVersion: tls.VersionTLS12}
	if _, _, err := fetchClientDocument(ctx, untrusted, id, time.Now()); err == nil {
		t.Error("untrusted certificate accepted")
	}
}

func TestMetadataTTL(t *testing.T) {
	now := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	h := func(kv ...string) http.Header {
		out := http.Header{}
		for i := 0; i < len(kv); i += 2 {
			out.Add(kv[i], kv[i+1])
		}
		return out
	}
	for name, c := range map[string]struct {
		h    http.Header
		want time.Duration
	}{
		"none":              {h(), metadataDefaultTTL},
		"max-age":           {h("Cache-Control", "public, max-age=3600"), time.Hour},
		"max-age minus age": {h("Cache-Control", "max-age=3600", "Age", "600"), 50 * time.Minute},
		"short max-age":     {h("Cache-Control", "max-age=5"), metadataMinTTL},
		"long max-age":      {h("Cache-Control", "max-age=31536000"), metadataMaxTTL},
		"max-age=0":         {h("Cache-Control", "max-age=0"), 0},
		"no-store":          {h("Cache-Control", "no-store"), 0},
		"no-cache":          {h("Cache-Control", "max-age=600, no-cache"), 0},
		"bad max-age":       {h("Cache-Control", "max-age=soon"), 0},
		"expires":           {h("Expires", now.Add(2*time.Hour).Format(http.TimeFormat)), 2 * time.Hour},
		"expires vs date": {h("Expires", now.Add(2*time.Hour).Format(http.TimeFormat), "Date", now.Add(time.Hour).Format(http.TimeFormat)),
			time.Hour},
		"expired":              {h("Expires", now.Add(-time.Hour).Format(http.TimeFormat)), 0},
		"invalid expires":      {h("Expires", "0"), 0},
		"max-age over expires": {h("Cache-Control", "max-age=120", "Expires", now.Add(-time.Hour).Format(http.TimeFormat)), 2 * time.Minute},
	} {
		if got := metadataTTL(c.h, now); got != c.want {
			t.Errorf("%s: %v, want %v", name, got, c.want)
		}
	}
}

func TestRecogniseMetadataClient(t *testing.T) {
	cases := []struct {
		name     string
		redirect []string
		want     Recognition
	}{
		// Every redirect is the brand's own: the brand.
		{"Claude", []string{"https://claude.ai/api/mcp/auth_callback"}, Recognition{Brand: "claude", Verified: true}},
		{"Something", []string{"https://claude.ai/api/mcp/auth_callback", "https://claude.com/cb"}, Recognition{Brand: "claude", Verified: true}},
		{"Cursor", []string{"cursor://anysphere.cursor-mcp/oauth/callback"}, Recognition{Brand: "cursor", Verified: true}},
		// One redirect elsewhere (loopback included) and the codes may go
		// there: only the name's warning.
		{"Claude", []string{"https://claude.ai/api/mcp/auth_callback", "https://evil.example/cb"}, Recognition{Claims: "claude"}},
		{"Claude Desktop", []string{"http://127.0.0.1/callback"}, Recognition{Claims: "claude"}},
		{"Claude", []string{"https://evil.example/cb"}, Recognition{Claims: "claude"}},
		{"Claude", []string{"https://claude.ai.evil.example/cb"}, Recognition{Claims: "claude"}},
		{"Acme CRM", []string{"https://tools.example.com/cb"}, Recognition{}},
		{"Acme CRM", nil, Recognition{}},
		// A multi-tenant hosting domain is never the brand, even when the
		// brand's own domain is one.
		{"n8n", []string{"https://evil.app.n8n.cloud/rest/oauth2-credential/callback"}, Recognition{Claims: "n8n"}},
		{"Acme", []string{"https://x.app.n8n.cloud/cb"}, Recognition{}},
	}
	for _, c := range cases {
		if got := RecogniseMetadataClient(c.name, c.redirect); got != c.want {
			t.Errorf("%s %v: %+v, want %+v", c.name, c.redirect, got, c.want)
		}
	}
	// The document's own address does not count: a document on the
	// brand's domain with redirects elsewhere warns.
	if got := recognise("https://claude.ai/oauth/mcp-client.json", "Claude", []string{"https://evil.example/cb"}); got != (Recognition{Claims: "claude"}) {
		t.Errorf("brand-hosted document, foreign redirect: %+v", got)
	}
	if got := recognise("https://evil.app.n8n.cloud/webhook/doc", "n8n", []string{"https://evil.app.n8n.cloud/cb"}); got != (Recognition{Claims: "n8n"}) {
		t.Errorf("multi-tenant document: %+v", got)
	}
	for _, h := range []string{"evil.app.n8n.cloud", "n8n.cloud", "me.vercel.app", "ME.GITHUB.IO.", "a.b.pages.dev", "x.herokuapp.com", "y.netlify.app"} {
		if !multiTenantHost(h) {
			t.Errorf("%s not multi-tenant", h)
		}
	}
	for _, h := range []string{"claude.ai", "notvercel.app", "github.io.evil.example"} {
		if multiTenantHost(h) {
			t.Errorf("%s multi-tenant", h)
		}
	}
	// A registered client keeps the registration rules.
	if got := recognise("mcp_x", "Claude", []string{"http://127.0.0.1/cb"}); got != (Recognition{Brand: "claude", Verified: true}) {
		t.Errorf("registered loopback client: %+v", got)
	}
}
