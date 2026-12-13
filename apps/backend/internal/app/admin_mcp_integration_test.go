//go:build integration

package app

import (
	"context"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
)

// The admin MCP gate (docs/MCP.md "Admin gate"): platform admins connect an
// AI client at the admin host.

const adminRedirect = "https://claude.ai/api/mcp/auth_callback"

// adminClient registers an AI client at the admin host.
func (h *harness) adminClient(name string) string {
	h.t.Helper()
	code, _, out := h.mcpHTTP(adminHost, "POST", "/oauth/register", "application/json",
		`{"client_name":"`+name+`","redirect_uris":["`+adminRedirect+`"],"token_endpoint_auth_method":"none"}`, "")
	if code != 201 || out["scope"] != "admin" {
		h.t.Fatalf("register: %d %v", code, out)
	}
	return out["client_id"].(string)
}

// adminCode approves clientID for session's admin and returns the code and
// the PKCE verifier.
func (h *harness) adminCode(session, clientID string) (string, string) {
	h.t.Helper()
	verifier, challenge := pkce(clientID[len(clientID)-6:])
	r := h.do(call{host: adminHost, method: "POST", path: "/api/v1/platform/oauth/consent", token: session,
		body: map[string]any{"response_type": "code", "client_id": clientID, "redirect_uri": adminRedirect, "state": "st-a",
			"code_challenge": challenge, "code_challenge_method": "S256", "approve": true}})
	h.expect(r, 200, "")
	u, _ := url.Parse(r.data()["redirect_url"].(string))
	if u.Query().Get("state") != "st-a" || u.Query().Get("iss") != "https://"+adminHost || !strings.HasPrefix(u.Query().Get("code"), "mpc_") {
		h.t.Fatalf("redirect: %s", u)
	}
	return u.Query().Get("code"), verifier
}

func (h *harness) adminToken(form url.Values) (int, map[string]any) {
	h.t.Helper()
	code, _, out := h.mcpHTTP(adminHost, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
	return code, out
}

// adminConnect runs consent and code exchange and returns the tokens.
func (h *harness) adminConnect(session, clientID string) map[string]any {
	h.t.Helper()
	code, verifier := h.adminCode(session, clientID)
	status, out := h.adminToken(url.Values{"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {adminRedirect},
		"code_verifier": {verifier}, "client_id": {clientID}})
	if status != 200 {
		h.t.Fatalf("token: %d %v", status, out)
	}
	return out
}

func TestAdminMCPMetadata(t *testing.T) {
	h := newHarness(t)
	code, _, out := h.mcpHTTP(adminHost, "GET", "/.well-known/oauth-protected-resource/mcp", "", "", "")
	if code != 200 || out["resource"] != "https://"+adminHost+"/mcp" || !strings.Contains(strings.Join(strs(out["scopes_supported"]), ","), "admin") {
		t.Fatalf("resource metadata: %d %v", code, out)
	}
	code, _, out = h.mcpHTTP(adminHost, "GET", "/.well-known/oauth-authorization-server", "", "", "")
	if code != 200 || out["issuer"] != "https://"+adminHost || out["authorization_endpoint"] != "https://"+adminHost+"/oauth/authorize" {
		t.Fatalf("server metadata: %d %v", code, out)
	}
	// The workspace gate is unchanged.
	code, _, out = h.mcpHTTP(h.host, "GET", "/.well-known/oauth-protected-resource/mcp", "", "", "")
	if code != 200 || strings.Contains(strings.Join(strs(out["scopes_supported"]), ","), "admin") {
		t.Fatalf("workspace metadata: %d %v", code, out)
	}
}

func strs(v any) []string {
	var out []string
	for _, x := range v.([]any) {
		out = append(out, x.(string))
	}
	return out
}

func TestAdminMCPOAuthLifecycle(t *testing.T) {
	h := newHarness(t)
	session := h.platformSession()
	client := h.adminClient("Claude")

	_, challenge := pkce("previewxx")
	r := h.do(call{host: adminHost, method: "POST", path: "/api/v1/platform/oauth/consent/preview", token: session,
		body: map[string]any{"response_type": "code", "client_id": client, "redirect_uri": adminRedirect,
			"code_challenge": challenge, "code_challenge_method": "S256"}})
	h.expect(r, 200, "")
	if d := r.data(); d["resource"] != "https://"+adminHost+"/mcp" || len(d["tools"].([]any)) != 37 ||
		d["admin"].(map[string]any)["email"] != "platform-admin@messora.test" {
		t.Fatalf("preview: %v", d)
	}

	code, verifier := h.adminCode(session, client)
	form := url.Values{"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {adminRedirect},
		"code_verifier": {verifier}, "client_id": {client}}
	status, tok := h.adminToken(form)
	if status != 200 || !strings.HasPrefix(tok["access_token"].(string), "mpa_") || !strings.HasPrefix(tok["refresh_token"].(string), "mpr_") ||
		tok["expires_in"].(float64) != 3600 || tok["scope"] != "admin" {
		t.Fatalf("exchange: %d %v", status, tok)
	}
	var expires time.Time
	if err := h.owner.QueryRow(h.ctx(), `SELECT expires_at FROM platform_oauth_tokens WHERE kind = 'refresh' ORDER BY created_at DESC LIMIT 1`).Scan(&expires); err != nil {
		t.Fatal(err)
	}
	if d := time.Until(expires); d < 7*24*time.Hour-time.Minute || d > 7*24*time.Hour+time.Minute {
		t.Fatalf("refresh token lives %v", d)
	}

	// A code used twice: invalid_grant, and the tokens it gave end.
	if status, out := h.adminToken(form); status != 400 || out["error"] != "invalid_grant" {
		t.Fatalf("code reuse: %d %v", status, out)
	}
	var live int
	_ = h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM platform_oauth_tokens WHERE revoked_at IS NULL`).Scan(&live)
	if live != 0 {
		t.Fatalf("%d tokens still live after code reuse", live)
	}

	// A fresh connection; refresh rotates; a reused refresh token ends it.
	tok = h.adminConnect(session, client)
	refresh := url.Values{"grant_type": {"refresh_token"}, "refresh_token": {tok["refresh_token"].(string)}, "client_id": {client}}
	status, next := h.adminToken(refresh)
	if status != 200 || next["refresh_token"] == tok["refresh_token"] {
		t.Fatalf("refresh: %d %v", status, next)
	}
	if status, out := h.adminToken(refresh); status != 400 || out["error"] != "invalid_grant" {
		t.Fatalf("refresh reuse: %d %v", status, out)
	}
	var reuse int
	_ = h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.admin_mcp_refresh_reuse'`).Scan(&reuse)
	if reuse != 1 {
		t.Fatalf("refresh reuse audited %d times", reuse)
	}

	// The resource must be the admin gate's.
	code, verifier = h.adminCode(session, client)
	if status, out := h.adminToken(url.Values{"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {adminRedirect},
		"code_verifier": {verifier}, "client_id": {client}, "resource": {"https://" + h.host + "/mcp"}}); status != 400 || out["error"] != "invalid_target" {
		t.Fatalf("resource mismatch: %d %v", status, out)
	}
}

func TestAdminMCPConsentNeedsAdmin(t *testing.T) {
	h := newHarness(t)
	client := h.adminClient("Claude")
	_, challenge := pkce("memberxxx")
	body := map[string]any{"response_type": "code", "client_id": client, "redirect_uri": adminRedirect,
		"code_challenge": challenge, "code_challenge_method": "S256"}
	// A workspace session is no platform session.
	if r := h.do(call{host: adminHost, method: "POST", path: "/api/v1/platform/oauth/consent/preview", token: h.ownerSession("owner-gate@messora.test", "Owner"), body: body}); r.status != 401 {
		t.Fatalf("workspace session at the admin consent: %d", r.status)
	}
	// An admin code is no workspace code.
	code, verifier := h.adminCode(h.platformSession(), client)
	status, _, out := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", url.Values{"grant_type": {"authorization_code"},
		"code": {code}, "redirect_uri": {adminRedirect}, "code_verifier": {verifier}, "client_id": {client}}.Encode(), "")
	if status != 400 || out["error"] != "invalid_grant" {
		t.Fatalf("admin code at a workspace: %d %v", status, out)
	}
}

// adminSession connects the official MCP client to the admin gate.
func (h *harness) adminSession(token string) *sdk.ClientSession {
	h.t.Helper()
	c := sdk.NewClient(&sdk.Implementation{Name: "messora-test", Version: "1"}, nil)
	s, err := c.Connect(context.Background(), &sdk.StreamableClientTransport{Endpoint: h.srv.URL + "/mcp",
		HTTPClient: &http.Client{Transport: hostTransport{host: adminHost, token: token}}}, nil)
	if err != nil {
		h.t.Fatalf("connect: %v", err)
	}
	h.t.Cleanup(func() { _ = s.Close() })
	return s
}

func (h *harness) adminAccess() string {
	h.t.Helper()
	return h.adminConnect(h.platformSession(), h.adminClient("Claude"))["access_token"].(string)
}

func TestAdminMCPToolsList(t *testing.T) {
	h := newHarness(t)
	names := toolNames(t, h.adminSession(h.adminAccess()))
	if len(names) != 37 || !slicesContains(names, "reply_to_ticket") || slicesContains(names, "search_contacts") {
		t.Fatalf("tools: %v", names)
	}
}

func slicesContains(list []string, v string) bool {
	for _, x := range list {
		if x == v {
			return true
		}
	}
	return false
}

func TestAdminMCPReadAndWrite(t *testing.T) {
	h := newHarness(t)
	s := h.adminSession(h.adminAccess())

	var errID string
	if err := h.owner.QueryRow(h.ctx(), `INSERT INTO error_events (fingerprint, source, kind, message) VALUES
		('0123456789abcdef0123456789abcdef', 'server', 'error', 'boom from the test') RETURNING id`).Scan(&errID); err != nil {
		t.Fatal(err)
	}
	out, isErr := callTool(t, s, "list_errors", map[string]any{"q": "boom"})
	if isErr || len(out["data"].([]any)) != 1 {
		t.Fatalf("list_errors: %v", out)
	}
	if out, isErr := callTool(t, s, "update_error", map[string]any{"errorId": errID, "status": "resolved"}); isErr {
		t.Fatalf("update_error: %v", out)
	}
	var status string
	_ = h.owner.QueryRow(h.ctx(), `SELECT status FROM error_events WHERE id = $1`, errID).Scan(&status)
	if status != "resolved" {
		t.Fatalf("error status %s", status)
	}

	owner := h.ownerSession("owner-mcp@messora.test", "Owner")
	r := h.do(call{method: "POST", path: "/api/v1/support/tickets", token: owner,
		body: map[string]any{"category": "bug", "priority": "high", "subject": "Rapor açılmıyor", "description": "Kampanya raporu boş."}})
	h.expect(r, 201, "")
	ticket := r.data()["id"].(string)
	if out, isErr := callTool(t, s, "reply_to_ticket", map[string]any{"ticketId": ticket, "body": "Merhaba, inceliyoruz.", "internal": false}); isErr {
		t.Fatalf("reply_to_ticket: %v", out)
	}
	var calls int
	_ = h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.admin_mcp_tool_call' AND via = 'mcp' AND via_client = 'Claude'`).Scan(&calls)
	if calls != 3 {
		t.Fatalf("%d audited tool calls, want 3", calls)
	}
	var answers, marked int
	_ = h.owner.QueryRow(h.ctx(), `SELECT count(*), count(via) FROM audit_logs WHERE action = 'support.ticket_answer'`).Scan(&answers, &marked)
	if answers != 1 || marked != 0 {
		t.Fatalf("tenant answer entries %d, marked %d", answers, marked)
	}
}

func TestAdminMCPFailedCallAudited(t *testing.T) {
	h := newHarness(t)
	s := h.adminSession(h.adminAccess())
	out, isErr := callTool(t, s, "get_ticket", map[string]any{"ticketId": "0193b3a1-0000-7000-8000-000000000000"})
	if !isErr || out["error"].(map[string]any)["code"] != "NOT_FOUND" {
		t.Fatalf("get_ticket: %v", out)
	}
	var n int
	_ = h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.admin_mcp_tool_call' AND changes->>'status' = '404'`).Scan(&n)
	if n != 1 {
		t.Fatalf("failed call audited %d times", n)
	}
}

func TestAdminMCPIsolation(t *testing.T) {
	h := newHarness(t)
	admin := h.adminAccess()
	owner := h.ownerSession("owner-iso@messora.test", "Owner")
	workspace := h.mcpConnect(owner, h.mcpClient("Claude", "https://claude.ai/api/mcp/auth_callback"), "https://claude.ai/api/mcp/auth_callback", "")["access_token"].(string)
	list := `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`
	if st, hdr, _ := h.mcpHTTP(adminHost, "POST", "/mcp", "application/json", list, workspace); st != 401 ||
		!strings.Contains(hdr.Get("WWW-Authenticate"), adminHost) {
		t.Fatalf("workspace token at the admin gate: %d %s", st, hdr.Get("WWW-Authenticate"))
	}
	if st, _, _ := h.mcpHTTP(h.host, "POST", "/mcp", "application/json", list, admin); st != 401 {
		t.Fatalf("admin token at a workspace: %d", st)
	}
	if r := h.do(call{host: adminHost, method: "GET", path: "/api/v1/platform/errors", token: admin}); r.status != 401 {
		t.Fatalf("admin token on the API: %d", r.status)
	}
}

func TestAdminMCPLiveness(t *testing.T) {
	h := newHarness(t)
	token := h.adminAccess()
	list := `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`
	if len(toolNames(t, h.adminSession(token))) != 37 {
		t.Fatal("tools")
	}
	if _, err := h.owner.Exec(h.ctx(), `UPDATE users SET is_platform_admin = false WHERE email = 'platform-admin@messora.test'`); err != nil {
		t.Fatal(err)
	}
	if st, _, _ := h.mcpHTTP(adminHost, "POST", "/mcp", "application/json", list, token); st != 401 {
		t.Fatalf("role revoked: %d", st)
	}
}

// A connection ends for good when its admin loses the role, the active
// account, the password or the authenticator: getting them back does not
// revive it.
func TestAdminMCPEndsForGood(t *testing.T) {
	h := newHarness(t)
	session := h.platformSession()
	client := h.adminClient("Claude")
	list := `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`
	exec := func(sql string) {
		t.Helper()
		if _, err := h.owner.Exec(h.ctx(), sql+` WHERE email = 'platform-admin@messora.test'`); err != nil {
			t.Fatal(err)
		}
	}
	for _, c := range []struct{ name, lose, back string }{
		{"role", `UPDATE users SET is_platform_admin = false`, `UPDATE users SET is_platform_admin = true`},
		{"account", `UPDATE users SET status = 'disabled'`, `UPDATE users SET status = 'active'`},
		{"forced reset", `UPDATE users SET password_reset_required = true`, `UPDATE users SET password_reset_required = false`},
		{"password changed", `UPDATE users SET password_hash = 'x' || password_hash`, `UPDATE users SET password_hash = substr(password_hash, 2)`},
		{"authenticator", `UPDATE users SET totp_confirmed_at = NULL`, `UPDATE users SET totp_confirmed_at = now()`},
	} {
		tok := h.adminConnect(session, client)
		if n := len(toolNames(t, h.adminSession(tok["access_token"].(string)))); n != 37 {
			t.Fatalf("%s: %d tools before", c.name, n)
		}
		exec(c.lose)
		exec(c.back)
		if st, _, _ := h.mcpHTTP(adminHost, "POST", "/mcp", "application/json", list, tok["access_token"].(string)); st != 401 {
			t.Fatalf("%s back: access token %d", c.name, st)
		}
		if st, _ := h.adminToken(url.Values{"grant_type": {"refresh_token"}, "refresh_token": {tok["refresh_token"].(string)}, "client_id": {client}}); st != 400 {
			t.Fatalf("%s back: refresh token %d", c.name, st)
		}
		var live int
		_ = h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM platform_oauth_grants WHERE revoked_at IS NULL`).Scan(&live)
		if live != 0 {
			t.Fatalf("%s back: %d live connections", c.name, live)
		}
	}
	// Other accounts' changes leave the connection alone.
	tok := h.adminConnect(session, client)
	if _, err := h.owner.Exec(h.ctx(), `UPDATE users SET password_reset_required = true WHERE email <> 'platform-admin@messora.test'`); err != nil {
		t.Fatal(err)
	}
	if n := len(toolNames(t, h.adminSession(tok["access_token"].(string)))); n != 37 {
		t.Fatalf("after another account's change: %d tools", n)
	}
}

// The 120 calls a minute are counted before the token is looked up: a
// flood of made-up tokens costs no database queries past the limit.
func TestAdminMCPRateLimitBeforeLookup(t *testing.T) {
	h := newHarness(t)
	list := `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`
	fake := "mpa_" + strings.Repeat("x", 43)
	for i := 1; i <= 121; i++ {
		st, _, _ := h.mcpHTTP(adminHost, "POST", "/mcp", "application/json", list, fake)
		if want := 401; i == 121 {
			if st != 429 {
				t.Fatalf("call %d: %d, want 429", i, st)
			}
		} else if st != want {
			t.Fatalf("call %d: %d, want %d", i, st, want)
		}
	}
}

// Allowing the same app again ends the tokens it held and keeps one
// "connected" entry.
func TestAdminMCPReconsentEndsOldTokens(t *testing.T) {
	h := newHarness(t)
	session := h.platformSession()
	client := h.adminClient("Claude")
	first := h.adminConnect(session, client)
	second := h.adminConnect(session, client)
	list := `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`
	if st, _, _ := h.mcpHTTP(adminHost, "POST", "/mcp", "application/json", list, first["access_token"].(string)); st != 401 {
		t.Fatalf("first access token after re-consent: %d", st)
	}
	if st, _ := h.adminToken(url.Values{"grant_type": {"refresh_token"}, "refresh_token": {first["refresh_token"].(string)}, "client_id": {client}}); st != 400 {
		t.Fatalf("first refresh token after re-consent: %d", st)
	}
	if n := len(toolNames(t, h.adminSession(second["access_token"].(string)))); n != 37 {
		t.Fatalf("second token: %d tools", n)
	}
	var created int
	_ = h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.admin_mcp_connection_create'`).Scan(&created)
	if created != 1 {
		t.Fatalf("%d connection_create entries", created)
	}
}
