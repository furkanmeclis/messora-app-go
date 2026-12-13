//go:build integration

package app

import (
	"net/url"
	"strings"
	"testing"
	"time"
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
	if d := r.data(); d["resource"] != "https://"+adminHost+"/mcp" || len(d["tools"].([]any)) != 38 ||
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
	_ = h.owner.QueryRow(h.ctx(), `SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.mcp_refresh_reuse'`).Scan(&reuse)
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
