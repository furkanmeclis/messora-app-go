//go:build integration

package app

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

// cimdServer serves Client ID Metadata Documents over TLS on 127.0.0.1
// and counts the fetches per path.
type cimdServer struct {
	srv  *httptest.Server
	mu   sync.Mutex
	docs map[string]cimdDoc
	hits map[string]int
}

type cimdDoc struct {
	body         string
	cacheControl string
}

func newCIMDServer(t *testing.T) *cimdServer {
	s := &cimdServer{docs: map[string]cimdDoc{}, hits: map[string]int{}}
	s.srv = httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		d, ok := s.docs[r.URL.Path]
		s.hits[r.URL.Path]++
		s.mu.Unlock()
		if r.URL.Path == "/moved.json" {
			http.Redirect(w, r, "/app.json", http.StatusFound)
			return
		}
		if !ok {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if d.cacheControl != "" {
			w.Header().Set("Cache-Control", d.cacheControl)
		}
		_, _ = w.Write([]byte(d.body))
	}))
	t.Cleanup(s.srv.Close)
	return s
}

// set serves a document at path whose client_id is its own URL (or id),
// and returns that URL.
func (s *cimdServer) set(path, name string, redirects []string, cacheControl string, extra string) string {
	id := s.srv.URL + path
	s.setRaw(path, `{"client_id":"`+id+`","client_name":"`+name+`","redirect_uris":["`+strings.Join(redirects, `","`)+`"],`+
		`"token_endpoint_auth_method":"none","grant_types":["authorization_code","refresh_token"]`+extra+`}`, cacheControl)
	return id
}

func (s *cimdServer) setRaw(path, body, cacheControl string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.docs[path] = cimdDoc{body: body, cacheControl: cacheControl}
}

func (s *cimdServer) fetches(path string) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.hits[path]
}

// MCP clients that name their Client ID Metadata Document by an https
// client_id: discovery, consent, tokens and /mcp without registration,
// the document's rules, the cache and the consent screen's warnings.
func TestMCPClientMetadataDocuments(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	docs := newCIMDServer(t)
	// The test server listens on 127.0.0.1 with its own certificate:
	// safehttp allows loopback in test binaries only.
	c := safehttp.New(safehttp.Options{AllowPrivate: true, Timeout: 2 * time.Second, MaxResponseBytes: 16 << 10})
	c.HTTPClient().Transport.(*http.Transport).TLSClientConfig = docs.srv.Client().Transport.(*http.Transport).TLSClientConfig.Clone()
	h.svc.mcp.SetMetadataClient(c)
	const redirect = "https://app.example.com/oauth/callback"
	host := strings.TrimPrefix(docs.srv.URL, "https://")
	_, challenge := pkce("cimdxy")
	authz := func(clientID, redirect string) map[string]any {
		return map[string]any{"response_type": "code", "client_id": clientID, "redirect_uri": redirect, "state": "s",
			"code_challenge": challenge, "code_challenge_method": "S256"}
	}
	preview := func(clientID, redirect string) resp {
		return h.do(call{method: "POST", path: "/api/v1/oauth/consent/preview", token: owner, body: authz(clientID, redirect)})
	}

	t.Run("advertised", func(t *testing.T) {
		code, _, as := h.mcpHTTP(h.host, "GET", "/.well-known/oauth-authorization-server", "", "", "")
		if code != 200 || as["client_id_metadata_document_supported"] != true {
			t.Fatalf("server metadata: %d %v", code, as)
		}
	})

	app := docs.set("/app.json", "Acme Assistant", []string{redirect}, "max-age=600", "")

	t.Run("authorize, consent, token, refresh and /mcp", func(t *testing.T) {
		r := preview(app, redirect)
		h.expect(r, 200, "")
		cl := r.data()["client"].(map[string]any)
		if cl["client_id"] != app || cl["name"] != "Acme Assistant" || cl["metadata_host"] != host || cl["verified"] != false ||
			cl["brand"] != nil || cl["claims"] != nil {
			t.Fatalf("preview: %s", r.raw)
		}
		tokens := h.mcpConnect(owner, app, redirect, "contacts")
		if tools := toolNames(t, h.mcpSession(tokens["access_token"].(string))); len(tools) == 0 {
			t.Fatal("no tools")
		}
		form := url.Values{"grant_type": {"refresh_token"}, "refresh_token": {tokens["refresh_token"].(string)}, "client_id": {app}}
		code, _, out := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
		if code != 200 || !strings.HasPrefix(out["access_token"].(string), "mca_") {
			t.Fatalf("refresh: %d %v", code, out)
		}
		// The preview, the consent and the token requests fetched once:
		// the document said max-age=600, and the token endpoint never
		// fetches.
		if n := docs.fetches("/app.json"); n != 1 {
			t.Fatalf("fetches: %d", n)
		}
		// The connection lists the client with its document's host.
		r = h.do(call{method: "GET", path: "/api/v1/mcp/connections", token: owner})
		h.expect(r, 200, "")
		if !strings.Contains(r.raw2(), `"metadata_host":"`+host+`"`) {
			t.Fatalf("connections: %s", r.raw)
		}
	})

	t.Run("cache", func(t *testing.T) {
		// A changed document is not seen while the cached one lives …
		docs.set("/app.json", "Acme Renamed", []string{"https://app.example.com/other"}, "max-age=600", "")
		h.expect(preview(app, redirect), 200, "")
		if n := docs.fetches("/app.json"); n != 1 {
			t.Fatalf("fetches: %d", n)
		}
		// … while no-store fetches every time, and the stored client
		// follows the document.
		live := docs.set("/live.json", "Live One", []string{redirect}, "no-store", "")
		h.expect(preview(live, redirect), 200, "")
		docs.set("/live.json", "Live Two", []string{redirect}, "no-store", "")
		r := preview(live, redirect)
		h.expect(r, 200, "")
		if r.data()["client"].(map[string]any)["name"] != "Live Two" || docs.fetches("/live.json") != 2 {
			t.Fatalf("no-store: %d %s", docs.fetches("/live.json"), r.raw)
		}
		var name string
		if err := h.owner.QueryRow(h.ctx(), `SELECT name FROM oauth_clients WHERE client_id = $1`, live).Scan(&name); err != nil || name != "Live Two" {
			t.Fatalf("stored client: %q %v", name, err)
		}
	})

	t.Run("document rules", func(t *testing.T) {
		// The document's client_id must be its own URL.
		docs.setRaw("/mismatch.json", `{"client_id":"`+docs.srv.URL+`/other.json","client_name":"X","redirect_uris":["`+redirect+`"]}`, "")
		h.expect(preview(docs.srv.URL+"/mismatch.json", redirect), 422, "OAUTH_INVALID_CLIENT")
		// Only listed redirect addresses, exactly.
		h.expect(preview(app, redirect+"/x"), 422, "OAUTH_INVALID_REDIRECT_URI")
		loop := docs.set("/loop.json", "Local", []string{"http://127.0.0.1/callback"}, "", "")
		h.expect(preview(loop, "http://127.0.0.1:5555/callback"), 422, "OAUTH_INVALID_REDIRECT_URI")
		h.expect(preview(loop, "http://127.0.0.1/callback"), 200, "")
		// No secrets, public clients only.
		h.expect(preview(docs.set("/secret.json", "X", []string{redirect}, "", `,"client_secret":"s"`), redirect), 422, "OAUTH_INVALID_CLIENT")
		h.expect(preview(docs.set("/jwt.json", "X", []string{redirect}, "", `,"jwks_uri":"https://app.example.com/jwks"`), redirect), 200, "")
		docs.setRaw("/jwt2.json", `{"client_id":"`+docs.srv.URL+`/jwt2.json","redirect_uris":["`+redirect+`"],"token_endpoint_auth_method":"private_key_jwt"}`, "")
		h.expect(preview(docs.srv.URL+"/jwt2.json", redirect), 422, "OAUTH_INVALID_CLIENT")
		// Too large, missing, redirected, or a URL against the rules.
		h.expect(preview(docs.set("/big.json", strings.Repeat("x", 20<<10), []string{redirect}, "", ""), redirect), 422, "OAUTH_INVALID_CLIENT")
		h.expect(preview(docs.srv.URL+"/missing.json", redirect), 422, "OAUTH_INVALID_CLIENT")
		h.expect(preview(docs.srv.URL+"/moved.json", redirect), 422, "OAUTH_INVALID_CLIENT")
		h.expect(preview(docs.srv.URL+"/app.json#x", redirect), 422, "OAUTH_INVALID_CLIENT")
		h.expect(preview(docs.srv.URL+"/a/../app.json", redirect), 422, "OAUTH_INVALID_CLIENT")
		// The token endpoint knows only clients a consent fetched.
		form := url.Values{"grant_type": {"refresh_token"}, "refresh_token": {"mcr_x"}, "client_id": {docs.srv.URL + "/never.json"}}
		if code, _, out := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), ""); code != 401 || out["error"] != "invalid_client" {
			t.Fatalf("unknown client: %d %v", code, out)
		}
	})

	t.Run("impersonation", func(t *testing.T) {
		// A document named after a brand, hosted and redirecting
		// elsewhere, is not that brand.
		fake := docs.set("/claude.json", "Claude", []string{redirect}, "", "")
		r := preview(fake, redirect)
		h.expect(r, 200, "")
		if cl := r.data()["client"].(map[string]any); cl["brand"] != nil || cl["verified"] != false || cl["claims"] != "claude" {
			t.Fatalf("impostor: %s", r.raw)
		}
		// Its loopback redirects do not earn the logo either.
		local := docs.set("/claude-local.json", "Claude", []string{"http://127.0.0.1/callback"}, "", "")
		r = preview(local, "http://127.0.0.1/callback")
		h.expect(r, 200, "")
		if cl := r.data()["client"].(map[string]any); cl["brand"] != nil || cl["claims"] != "claude" {
			t.Fatalf("local impostor: %s", r.raw)
		}
	})
}
