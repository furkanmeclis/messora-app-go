//go:build integration

package app

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"
	sdk "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// mcpHTTP sends a raw request to the MCP/OAuth paths at host, the way an
// AI client does (no panel secret).
func (h *harness) mcpHTTP(host, method, path, contentType, body, token string) (int, http.Header, map[string]any) {
	h.t.Helper()
	req, _ := http.NewRequest(method, h.srv.URL+path, strings.NewReader(body))
	req.Host = host
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	return res.StatusCode, res.Header, out
}

// pkce returns a verifier and its S256 challenge.
func pkce(seed string) (string, string) {
	v := strings.Repeat(seed, 50)[:64]
	sum := sha256.Sum256([]byte(v))
	return v, base64.RawURLEncoding.EncodeToString(sum[:])
}

// mcpClient registers an AI client (RFC 7591) and returns its client_id.
func (h *harness) mcpClient(name string, redirect string) string {
	h.t.Helper()
	code, _, out := h.mcpHTTP(h.host, "POST", "/oauth/register", "application/json",
		`{"client_name":"`+name+`","redirect_uris":["`+redirect+`"],"token_endpoint_auth_method":"none","grant_types":["authorization_code","refresh_token"]}`, "")
	if code != 201 {
		h.t.Fatalf("register: %d %v", code, out)
	}
	return out["client_id"].(string)
}

// mcpConnect runs the consent and code exchange for session's member and
// returns the token response.
func (h *harness) mcpConnect(session, clientID, redirect string, scope string) map[string]any {
	h.t.Helper()
	verifier, challenge := pkce(clientID[len(clientID)-6:])
	req := map[string]any{"response_type": "code", "client_id": clientID, "redirect_uri": redirect, "state": "st-1",
		"code_challenge": challenge, "code_challenge_method": "S256", "approve": true}
	if scope != "" {
		req["scope"] = scope
	}
	r := h.do(call{method: "POST", path: "/api/v1/oauth/consent", token: session, body: req})
	h.expect(r, 200, "")
	u, _ := url.Parse(r.data()["redirect_url"].(string))
	if u.Query().Get("state") != "st-1" || u.Query().Get("iss") != "https://"+h.host {
		h.t.Fatalf("redirect: %s", u)
	}
	form := url.Values{"grant_type": {"authorization_code"}, "code": {u.Query().Get("code")}, "redirect_uri": {redirect},
		"code_verifier": {verifier}, "client_id": {clientID}}
	code, _, out := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
	if code != 200 {
		h.t.Fatalf("token: %d %v", code, out)
	}
	return out
}

// hostTransport sends every request to the test server as host with the
// access token (an MCP client).
type hostTransport struct {
	host, token string
}

func (t hostTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	r = r.Clone(r.Context())
	r.Host = t.host
	r.Header.Set("Authorization", "Bearer "+t.token)
	return http.DefaultTransport.RoundTrip(r)
}

// mcpSession connects the official MCP client to /mcp with token.
func (h *harness) mcpSession(token string) *sdk.ClientSession {
	h.t.Helper()
	c := sdk.NewClient(&sdk.Implementation{Name: "messora-test", Version: "1"}, nil)
	s, err := c.Connect(context.Background(), &sdk.StreamableClientTransport{Endpoint: h.srv.URL + "/mcp",
		HTTPClient: &http.Client{Transport: hostTransport{host: h.host, token: token}}}, nil)
	if err != nil {
		h.t.Fatalf("connect: %v", err)
	}
	h.t.Cleanup(func() { _ = s.Close() })
	return s
}

func toolNames(t *testing.T, s *sdk.ClientSession) []string {
	t.Helper()
	res, err := s.ListTools(context.Background(), nil)
	if err != nil {
		t.Fatalf("tools/list: %v", err)
	}
	var out []string
	for _, tool := range res.Tools {
		out = append(out, tool.Name)
	}
	return out
}

func callTool(t *testing.T, s *sdk.ClientSession, name string, args map[string]any) (map[string]any, bool) {
	t.Helper()
	res, err := s.CallTool(context.Background(), &sdk.CallToolParams{Name: name, Arguments: args})
	if err != nil {
		t.Fatalf("tools/call %s: %v", name, err)
	}
	var out map[string]any
	if len(res.Content) > 0 {
		if tc, ok := res.Content[0].(*sdk.TextContent); ok {
			_ = json.Unmarshal([]byte(tc.Text), &out)
		}
	}
	return out, res.IsError
}

// The MCP server end to end: discovery, dynamic registration, consent,
// PKCE, tokens and their rotation, role-scoped tools, plan packs, audit
// entries through the connected app, revocation and the platform panel.
func TestMCPServer(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	const claudeRedirect = "https://claude.ai/api/mcp/auth_callback"

	t.Run("discovery and the bearer challenge", func(t *testing.T) {
		code, _, prm := h.mcpHTTP(h.host, "GET", "/.well-known/oauth-protected-resource/mcp", "", "", "")
		if code != 200 || prm["resource"] != "https://messora.test/mcp" || prm["authorization_servers"].([]any)[0] != "https://messora.test" {
			t.Fatalf("resource metadata: %d %v", code, prm)
		}
		code, _, as := h.mcpHTTP(h.host, "GET", "/.well-known/oauth-authorization-server", "", "", "")
		if code != 200 || as["issuer"] != "https://messora.test" || as["authorization_endpoint"] != "https://messora.test/oauth/authorize" ||
			!slices.Equal(as["code_challenge_methods_supported"].([]any), []any{"S256"}) || as["registration_endpoint"] == nil {
			t.Fatalf("server metadata: %d %v", code, as)
		}
		code, hdr, _ := h.mcpHTTP(h.host, "POST", "/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, "")
		if code != 401 || !strings.Contains(hdr.Get("WWW-Authenticate"), `resource_metadata="https://messora.test/.well-known/oauth-protected-resource/mcp"`) {
			t.Fatalf("challenge: %d %v", code, hdr)
		}
		code, hdr, _ = h.mcpHTTP(h.host, "POST", "/mcp", "application/json", `{}`, "mca_00000000000000000000000000000001_x")
		if code != 401 || !strings.Contains(hdr.Get("WWW-Authenticate"), `error="invalid_token"`) {
			t.Fatalf("bad token: %d %v", code, hdr)
		}
		// The admin host serves the admin gate (admin_mcp_integration_test.go),
		// never the workspace gate's scopes.
		if code, _, as := h.mcpHTTP(adminHost, "GET", "/.well-known/oauth-authorization-server", "", "", ""); code != 200 ||
			strings.Join(strs(as["scopes_supported"]), " ") != "admin" {
			t.Fatalf("admin host: %d %v", code, as)
		}
	})

	t.Run("registration rules", func(t *testing.T) {
		code, _, out := h.mcpHTTP(h.host, "POST", "/oauth/register", "application/json", `{"redirect_uris":["http://evil.example/cb"]}`, "")
		if code != 400 || out["error"] != "invalid_redirect_uri" {
			t.Fatalf("http redirect: %d %v", code, out)
		}
		code, _, out = h.mcpHTTP(h.host, "POST", "/oauth/register", "application/json", `{"redirect_uris":["https://x.example/cb"],"client_name":"CRM"}`, "")
		if code != 201 || out["token_endpoint_auth_method"] != "client_secret_basic" || !strings.HasPrefix(out["client_secret"].(string), "mcs_") {
			t.Fatalf("confidential client: %d %v", code, out)
		}
	})

	claude := h.mcpClient("Claude", claudeRedirect)
	_, challenge := pkce("abcdef")
	authz := func(extra map[string]any) map[string]any {
		m := map[string]any{"response_type": "code", "client_id": claude, "redirect_uri": claudeRedirect, "state": "s",
			"code_challenge": challenge, "code_challenge_method": "S256"}
		for k, v := range extra {
			m[k] = v
		}
		return m
	}

	t.Run("consent screen", func(t *testing.T) {
		r := h.do(call{method: "POST", path: "/api/v1/oauth/consent/preview", token: owner, body: authz(nil)})
		h.expect(r, 200, "")
		d := r.data()
		client := d["client"].(map[string]any)
		if client["brand"] != "claude" || client["verified"] != true || d["resource"] != "https://messora.test/mcp" || d["mcp_in_plan"] != true {
			t.Fatalf("preview: %s", r.raw)
		}
		if len(d["categories"].([]any)) != 13 {
			t.Fatalf("categories: %v", d["categories"])
		}
		r = h.do(call{method: "POST", path: "/api/v1/oauth/consent/preview", token: owner, body: authz(map[string]any{"redirect_uri": "https://evil.example/cb"})})
		h.expect(r, 422, "OAUTH_INVALID_REDIRECT_URI")
		r = h.do(call{method: "POST", path: "/api/v1/oauth/consent/preview", token: owner, body: authz(map[string]any{"code_challenge_method": "plain"})})
		h.expect(r, 422, "OAUTH_INVALID_REQUEST")
		if !strings.Contains(r.raw2(), "error=invalid_request") {
			t.Fatalf("no way back: %s", r.raw)
		}
		r = h.do(call{method: "POST", path: "/api/v1/oauth/consent", token: owner, body: authz(map[string]any{"approve": false})})
		h.expect(r, 200, "")
		if !strings.Contains(r.data()["redirect_url"].(string), "error=access_denied") {
			t.Fatalf("deny: %s", r.raw)
		}
		// An impostor's name does not earn the logo.
		fake := h.mcpClient("Claude", "https://evil.example/cb")
		r = h.do(call{method: "POST", path: "/api/v1/oauth/consent/preview", token: owner, body: authz(map[string]any{"client_id": fake, "redirect_uri": "https://evil.example/cb"})})
		h.expect(r, 200, "")
		if c := r.data()["client"].(map[string]any); c["brand"] != nil || c["verified"] != false || c["claims"] != "claude" {
			t.Fatalf("impostor: %s", r.raw)
		}
	})

	t.Run("code exchange: PKCE, single use", func(t *testing.T) {
		verifier, ch := pkce("qwerty")
		r := h.do(call{method: "POST", path: "/api/v1/oauth/consent", token: owner, body: authz(map[string]any{"code_challenge": ch, "approve": true})})
		h.expect(r, 200, "")
		u, _ := url.Parse(r.data()["redirect_url"].(string))
		code := u.Query().Get("code")
		form := url.Values{"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {claudeRedirect}, "client_id": {claude},
			"code_verifier": {strings.Repeat("x", 64)}}
		st, _, out := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
		if st != 400 || out["error"] != "invalid_grant" {
			t.Fatalf("wrong verifier: %d %v", st, out)
		}
		form.Set("code_verifier", verifier)
		st, _, tok := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
		if st != 200 || tok["token_type"] != "Bearer" || !strings.HasPrefix(tok["access_token"].(string), "mca_") {
			t.Fatalf("exchange: %d %v", st, tok)
		}
		// The code again: refused, and the tokens it gave end.
		st, _, out = h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
		if st != 400 || out["error"] != "invalid_grant" {
			t.Fatalf("replay: %d %v", st, out)
		}
		if st, _, _ := h.mcpHTTP(h.host, "POST", "/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, tok["access_token"].(string)); st != 401 {
			t.Fatalf("tokens of a replayed code still work: %d", st)
		}
	})

	tokens := h.mcpConnect(owner, claude, claudeRedirect, "")
	access := tokens["access_token"].(string)

	t.Run("tools follow the role", func(t *testing.T) {
		names := toolNames(t, h.mcpSession(access))
		for _, want := range []string{"create_contact", "send_message", "create_webhook_endpoint", "set_automation_active", "search"} {
			if !slices.Contains(names, want) {
				t.Errorf("owner lacks %s: %v", want, names)
			}
		}
		agentTok := h.mcpConnect(agent, claude, claudeRedirect, "")["access_token"].(string)
		agentNames := toolNames(t, h.mcpSession(agentTok))
		if slices.Contains(agentNames, "create_webhook_endpoint") || slices.Contains(agentNames, "create_automation") || !slices.Contains(agentNames, "reply_to_conversation") {
			t.Fatalf("agent tools: %v", agentNames)
		}
		// A narrower scope lists only its pack.
		narrow := h.mcpConnect(owner, h.mcpClient("Cursor", "cursor://anysphere.cursor-mcp/oauth/callback"), "cursor://anysphere.cursor-mcp/oauth/callback", "contacts")
		for _, n := range toolNames(t, h.mcpSession(narrow["access_token"].(string))) {
			if !strings.Contains(n, "contact") && !strings.Contains(n, "tag") && !strings.Contains(n, "group") && !strings.Contains(n, "segment") {
				t.Errorf("contacts scope lists %s", n)
			}
		}
	})

	t.Run("calls run as the member, audited through the app", func(t *testing.T) {
		s := h.mcpSession(access)
		out, isErr := callTool(t, s, "create_contact", map[string]any{"phone": "+905321110001", "name": "MCP Kişi", "idempotency_key": "mcp-create-0001"})
		if isErr {
			t.Fatalf("create_contact: %v", out)
		}
		id := out["data"].(map[string]any)["id"].(string)
		again, _ := callTool(t, s, "create_contact", map[string]any{"phone": "+905321110001", "name": "MCP Kişi", "idempotency_key": "mcp-create-0001"})
		if again["data"].(map[string]any)["id"] != id {
			t.Fatalf("idempotent replay: %v", again)
		}
		found, _ := callTool(t, s, "search_contacts", map[string]any{"q": "MCP Kişi"})
		if list, _ := found["data"].([]any); len(list) != 1 {
			t.Fatalf("search: %v", found)
		}
		bad, isErr := callTool(t, s, "update_contact", map[string]any{"contactId": uuid.NewString(), "name": "x"})
		if !isErr || bad["error"].(map[string]any)["code"] != "NOT_FOUND" {
			t.Fatalf("missing contact: %v", bad)
		}
		r := h.do(call{method: "GET", path: "/api/v1/audit-logs?limit=50", token: owner})
		h.expect(r, 200, "")
		var viaApp, toolCall bool
		for _, e := range r.list() {
			e := e.(map[string]any)
			actor := e["actor"].(map[string]any)
			if e["action"] == "mcp.tool_call" && actor["via"] == "mcp" && actor["via_client"] == "Claude" && actor["name"] == "Ayşe Owner" {
				toolCall = true
			}
			if strings.HasPrefix(e["action"].(string), "contact.") && actor["via"] == "mcp" {
				viaApp = true
			}
		}
		if !toolCall || !viaApp {
			t.Fatalf("audit: tool call %v, contact entry via the app %v: %s", toolCall, viaApp, r.raw)
		}
	})

	t.Run("plan packs", func(t *testing.T) {
		noContacts := entitlements.Default()
		noContacts.Features[entitlements.MCPContacts] = false
		h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: noContacts})
		if names := toolNames(t, h.mcpSession(access)); slices.Contains(names, "create_contact") || !slices.Contains(names, "send_message") {
			t.Fatalf("without the contacts pack: %v", names)
		}
		noMCP := entitlements.Default()
		noMCP.Features[entitlements.MCPServer] = false
		h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: noMCP})
		if st, _, _ := h.mcpHTTP(h.host, "POST", "/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, access); st != 403 {
			t.Fatalf("plan without the MCP server: %d", st)
		}
		h.planFor(nil)
	})

	t.Run("tokens are bound to their workspace", func(t *testing.T) {
		other := h.tenant("other")
		if st, _, _ := other.mcpHTTP(other.host, "POST", "/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, access); st != 401 {
			t.Fatalf("another workspace's address: %d", st)
		}
	})

	t.Run("refresh rotation and reuse", func(t *testing.T) {
		tok := h.mcpConnect(owner, claude, claudeRedirect, "")
		form := url.Values{"grant_type": {"refresh_token"}, "refresh_token": {tok["refresh_token"].(string)}, "client_id": {claude}}
		st, _, next := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
		if st != 200 || next["refresh_token"] == tok["refresh_token"] {
			t.Fatalf("refresh: %d %v", st, next)
		}
		st, _, out := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
		if st != 400 || out["error"] != "invalid_grant" {
			t.Fatalf("reused refresh token: %d %v", st, out)
		}
		if st, _, _ := h.mcpHTTP(h.host, "POST", "/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, next["access_token"].(string)); st != 401 {
			t.Fatalf("tokens survive a reused refresh token: %d", st)
		}
	})

	t.Run("revocation endpoint", func(t *testing.T) {
		tok := h.mcpConnect(owner, claude, claudeRedirect, "")
		form := url.Values{"token": {tok["refresh_token"].(string)}, "client_id": {claude}}
		if st, _, _ := h.mcpHTTP(h.host, "POST", "/oauth/revoke", "application/x-www-form-urlencoded", form.Encode(), ""); st != 200 {
			t.Fatalf("revoke: %d", st)
		}
		if st, _, _ := h.mcpHTTP(h.host, "POST", "/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, tok["access_token"].(string)); st != 401 {
			t.Fatalf("revoked: %d", st)
		}
	})

	t.Run("connected apps: list and disconnect", func(t *testing.T) {
		tok := h.mcpConnect(owner, claude, claudeRedirect, "")
		r := h.do(call{method: "GET", path: "/api/v1/mcp/connections", token: owner})
		h.expect(r, 200, "")
		var id string
		for _, c := range r.list() {
			c := c.(map[string]any)
			if c["revoked_at"] == nil && c["client"].(map[string]any)["client_id"] == claude {
				id = c["id"].(string)
			}
		}
		if id == "" {
			t.Fatalf("connections: %s", r.raw)
		}
		h.expect(h.do(call{method: "GET", path: "/api/v1/mcp/connections?scope=workspace", token: agent}), 403, "FORBIDDEN")
		r = h.do(call{method: "GET", path: "/api/v1/mcp/info", token: owner})
		h.expect(r, 200, "")
		if r.data()["endpoint"] != "https://messora.test/mcp" || r.data()["tools"].(float64) < 40 {
			t.Fatalf("info: %s", r.raw)
		}
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/mcp/connections/" + id, token: agent}), 404, "")
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/mcp/connections/" + id, token: owner}), 204, "")
		if st, _, _ := h.mcpHTTP(h.host, "POST", "/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, tok["access_token"].(string)); st != 401 {
			t.Fatalf("disconnected: %d", st)
		}
	})

	t.Run("platform admin panel", func(t *testing.T) {
		tok := h.mcpConnect(agent, claude, claudeRedirect, "")
		plat := h.platformSession()
		r := h.do(call{host: adminHost, method: "GET", path: "/api/v1/platform/mcp/connections?status=active", token: plat})
		h.expect(r, 200, "")
		if len(r.list()) == 0 || r.body["summary"].(map[string]any)["active"].(float64) < 1 {
			t.Fatalf("platform list: %s", r.raw)
		}
		var id string
		for _, c := range r.list() {
			if c.(map[string]any)["user"].(map[string]any)["email"] == "agent@example.com" {
				id = c.(map[string]any)["id"].(string)
			}
		}
		h.expect(h.do(call{host: adminHost, method: "DELETE", path: "/api/v1/platform/mcp/connections/" + id, token: plat}), 204, "")
		if st, _, _ := h.mcpHTTP(h.host, "POST", "/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, tok["access_token"].(string)); st != 401 {
			t.Fatalf("revoked by the platform: %d", st)
		}
		h.expect(h.do(call{method: "GET", path: "/api/v1/platform/mcp/connections", token: owner}), 404, "")
	})
}
