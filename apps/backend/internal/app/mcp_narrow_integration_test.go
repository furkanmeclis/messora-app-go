//go:build integration

package app

import (
	"net/url"
	"slices"
	"strings"
	"testing"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
)

// mcpRefresh sends a refresh token to the token endpoint, with the packs
// asked for in scope ("" asks for none).
func (h *harness) mcpRefresh(clientID string, tok map[string]any, scope string) (int, map[string]any) {
	h.t.Helper()
	form := url.Values{"grant_type": {"refresh_token"}, "refresh_token": {tok["refresh_token"].(string)}, "client_id": {clientID}}
	if scope != "" {
		form.Set("scope", scope)
	}
	code, _, out := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
	return code, out
}

// An app approved again with fewer packs loses the others at once, with
// the codes and tokens it already holds too (docs/MCP.md "Consent screen").
func TestMCPNarrowedConnection(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	const wide = "contacts inbox insights"

	// allow approves the app for packs in the consent screen; the app's own
	// request stays the wide one. The code is returned, not exchanged.
	allow := func(t *testing.T, client string, packs ...string) (code, verifier string) {
		t.Helper()
		verifier, challenge := pkce(client[len(client)-6:])
		r := h.do(call{method: "POST", path: "/api/v1/oauth/consent", token: owner, body: map[string]any{"response_type": "code",
			"client_id": client, "redirect_uri": redirect, "scope": wide, "categories": packs, "approve": true,
			"code_challenge": challenge, "code_challenge_method": "S256"}})
		h.expect(r, 200, "")
		u, _ := url.Parse(r.data()["redirect_url"].(string))
		return u.Query().Get("code"), verifier
	}
	exchange := func(client, code, verifier string) (int, map[string]any) {
		form := url.Values{"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {redirect},
			"code_verifier": {verifier}, "client_id": {client}}
		st, _, out := h.mcpHTTP(h.host, "POST", "/oauth/token", "application/x-www-form-urlencoded", form.Encode(), "")
		return st, out
	}
	// tools checks which of one tool per pack token lists.
	tools := func(t *testing.T, token string, want ...string) {
		t.Helper()
		var got []string
		names := toolNames(t, h.mcpSession(token))
		for _, p := range [][2]string{{"contacts", "search_contacts"}, {"inbox", "list_conversations"}, {"insights", "search"}} {
			if slices.Contains(names, p[1]) {
				got = append(got, p[0])
			}
		}
		if !slices.Equal(got, want) {
			t.Fatalf("packs listed: %v, want %v", got, want)
		}
	}
	status := func(token string) (int, string) {
		st, hdr, _ := h.mcpHTTP(h.host, "POST", "/mcp", "application/json", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, token)
		return st, hdr.Get("WWW-Authenticate")
	}

	t.Run("the old access token loses the removed packs", func(t *testing.T) {
		client := h.mcpClient("Claude", redirect)
		access := h.mcpConnect(owner, client, redirect, wide)["access_token"].(string)
		tools(t, access, "contacts", "inbox", "insights")
		open := h.mcpSession(access) // a session the app opened before
		allow(t, client, "contacts") // approved; the app has not even used the code
		tools(t, access, "contacts")
		for _, name := range []string{"list_conversations", "search"} {
			res, err := open.CallTool(h.ctx(), &sdk.CallToolParams{Name: name, Arguments: map[string]any{}})
			if err == nil && !res.IsError {
				t.Errorf("%s still works", name)
			}
		}
		if names := toolNames(t, open); slices.Contains(names, "search") || slices.Contains(names, "list_conversations") {
			t.Errorf("the open session still lists: %v", names)
		}
		if out, isErr := callTool(t, open, "search_contacts", map[string]any{"q": "a"}); isErr {
			t.Errorf("the pack that stayed: %v", out)
		}
	})

	t.Run("a refresh carries only what is still allowed", func(t *testing.T) {
		client := h.mcpClient("Claude", redirect)
		tok := h.mcpConnect(owner, client, redirect, wide)
		allow(t, client, "contacts", "insights")
		st, next := h.mcpRefresh(client, tok, "")
		if st != 200 || next["scope"] != "contacts insights" {
			t.Fatalf("refresh: %d %v", st, next)
		}
		// The new tokens themselves are narrower: allowing the pack again
		// does not bring it back to them.
		allow(t, client, "contacts", "inbox", "insights")
		tools(t, next["access_token"].(string), "contacts", "insights")
		if st, next = h.mcpRefresh(client, next, ""); st != 200 || next["scope"] != "contacts insights" {
			t.Fatalf("second refresh: %d %v", st, next)
		}
	})

	t.Run("a refresh that repeats the first scopes gets the rest of them", func(t *testing.T) {
		client := h.mcpClient("Claude", redirect)
		tok := h.mcpConnect(owner, client, redirect, wide)
		allow(t, client, "inbox")
		st, next := h.mcpRefresh(client, tok, wide)
		if st != 200 || next["scope"] != "inbox" {
			t.Fatalf("refresh: %d %v", st, next)
		}
		tools(t, next["access_token"].(string), "inbox")
	})

	t.Run("widening leaves the old tokens as they were", func(t *testing.T) {
		client := h.mcpClient("Claude", redirect)
		tok := h.mcpConnect(owner, client, redirect, "contacts")
		code, verifier := allow(t, client, "contacts", "inbox")
		tools(t, tok["access_token"].(string), "contacts")
		if st, out := h.mcpRefresh(client, tok, "contacts inbox"); st != 400 || out["error"] != "invalid_scope" {
			t.Fatalf("a refresh widened: %d %v", st, out)
		}
		st, next := h.mcpRefresh(client, tok, "")
		if st != 200 || next["scope"] != "contacts" {
			t.Fatalf("refresh: %d %v", st, next)
		}
		// The app's own new authorization is what widens it.
		st, next = exchange(client, code, verifier)
		if st != 200 || next["scope"] != "contacts inbox" {
			t.Fatalf("exchange: %d %v", st, next)
		}
		// Asking for less at a refresh still works, and lasts.
		st, next = h.mcpRefresh(client, next, "inbox")
		if st != 200 || next["scope"] != "inbox" {
			t.Fatalf("narrower refresh: %d %v", st, next)
		}
		tools(t, next["access_token"].(string), "inbox")
	})

	t.Run("an unused code of the wider approval", func(t *testing.T) {
		client := h.mcpClient("Claude", redirect)
		code, verifier := allow(t, client, "contacts", "inbox")
		gone, _ := allow(t, client, "insights")
		allow(t, client, "contacts")
		st, tok := exchange(client, code, verifier)
		if st != 200 || tok["scope"] != "contacts" {
			t.Fatalf("exchange: %d %v", st, tok)
		}
		if st, out := exchange(client, gone, verifier); st != 400 || out["error"] != "invalid_grant" {
			t.Fatalf("a code with nothing left: %d %v", st, out)
		}
	})

	t.Run("nothing left: the app has to connect again", func(t *testing.T) {
		client := h.mcpClient("Claude", redirect)
		tok := h.mcpConnect(owner, client, redirect, "contacts")
		code, verifier := allow(t, client, "inbox")
		if st, challenge := status(tok["access_token"].(string)); st != 401 || !strings.Contains(challenge, `error="invalid_token"`) ||
			!strings.Contains(challenge, "resource_metadata=") {
			t.Fatalf("access token: %d %s", st, challenge)
		}
		if st, out := h.mcpRefresh(client, tok, ""); st != 400 || out["error"] != "invalid_grant" {
			t.Fatalf("refresh: %d %v", st, out)
		}
		st, next := exchange(client, code, verifier)
		if st != 200 {
			t.Fatalf("connecting again: %d %v", st, next)
		}
		tools(t, next["access_token"].(string), "inbox")
	})

	t.Run("disconnecting ends old and new tokens", func(t *testing.T) {
		client := h.mcpClient("Claude", redirect)
		old := h.mcpConnect(owner, client, redirect, wide)
		code, verifier := allow(t, client, "contacts")
		_, next := exchange(client, code, verifier)
		r := h.do(call{method: "GET", path: "/api/v1/mcp/connections", token: owner})
		h.expect(r, 200, "")
		var id string
		for _, c := range r.list() {
			c := c.(map[string]any)
			if c["client"].(map[string]any)["client_id"] == client {
				id = c["id"].(string)
				if got := strs(c["scopes"]); !slices.Equal(got, []string{"contacts"}) {
					t.Errorf("the list shows %v", got)
				}
			}
		}
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/mcp/connections/" + id, token: owner}), 204, "")
		for name, tok := range map[string]map[string]any{"old": old, "new": next} {
			if st, _ := status(tok["access_token"].(string)); st != 401 {
				t.Errorf("%s access token: %d", name, st)
			}
			if st, out := h.mcpRefresh(client, tok, ""); st != 400 || out["error"] != "invalid_grant" {
				t.Errorf("%s refresh token: %d %v", name, st, out)
			}
		}
	})
}

// Search follows as well: the token from before the narrower approval finds
// only what is still allowed.
func TestMCPNarrowedConnectionSearch(t *testing.T) {
	h := newHarness(t)
	h.withSearch()
	owner, _ := h.connect()
	h.addContact(owner, "+905551110033", "Acme Bey")
	h.indexPending()
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	client := h.mcpClient("Claude", redirect)
	old := h.mcpSession(h.mcpConnect(owner, client, redirect, "contacts insights")["access_token"].(string))
	found := func() int {
		t.Helper()
		out, isErr := callTool(t, old, "search", map[string]any{"q": "acme", "types": []string{"contacts"}})
		if isErr {
			t.Fatalf("search: %v", out)
		}
		if d, ok := out["data"].(map[string]any); ok {
			out = d
		}
		return len(hitTitles(out))
	}
	if n := found(); n != 1 {
		t.Fatalf("before: %d contacts, want 1", n)
	}
	h.mcpConnect(owner, client, redirect, "insights")
	if n := found(); n != 0 {
		t.Fatalf("after the narrower approval: %d contacts", n)
	}
}
