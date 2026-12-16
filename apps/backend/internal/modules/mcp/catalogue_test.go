package mcp

import (
	"encoding/json"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func catalogue(t *testing.T) *Catalogue {
	t.Helper()
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	c, err := NewCatalogue(spec)
	if err != nil {
		t.Fatal(err)
	}
	return c
}

// Every tool binds to an operation of the spec with a valid object input
// schema, and the whole tool list stays small enough for a model's context.
func TestCatalogueBuildsFromTheSpec(t *testing.T) {
	c := catalogue(t)
	total := 0
	for _, tool := range c.Tools() {
		var s map[string]any
		if err := json.Unmarshal(tool.Schema(), &s); err != nil || s["type"] != "object" {
			t.Fatalf("%s: schema %s", tool.Name, tool.Schema())
		}
		if tool.description == "" || tool.Title == "" {
			t.Errorf("%s: no description or title", tool.Name)
		}
		if len(tool.Permissions()) == 0 {
			t.Errorf("%s: the operation has no session requirement", tool.Name)
		}
		total += len(tool.Schema())
		if testing.Verbose() {
			t.Logf("%-28s %-6s %-48s %6d", tool.Name, tool.Method, tool.Path, len(tool.Schema()))
		}
	}
	if total > 400_000 {
		t.Errorf("the input schemas total %d bytes", total)
	}
	if testing.Verbose() {
		t.Logf("%d tools, %d bytes of schemas", len(c.Tools()), total)
	}
	for _, cat := range Categories {
		if !slices.ContainsFunc(c.Tools(), func(t *Tool) bool { return t.Category == cat.Key }) {
			t.Errorf("category %s has no tools", cat.Key)
		}
		if !slices.Contains(entitlements.AllFeatures, cat.Feature) {
			t.Errorf("category %s: feature %s is not a plan feature", cat.Key, cat.Feature)
		}
	}
}

// Critical operations are never tools: nothing deletes, nothing touches
// members, roles, API keys, sessions, billing, the plan, security or the
// workspace settings, nothing exports data.
func TestCatalogueExcludesCriticalOperations(t *testing.T) {
	forbidden := []string{"/api-keys", "/users", "/invitations", "/roles", "/billing", "/plan", "/settings", "/me", "/account",
		"/auth", "/setup", "/support-access", "/system", "/channels/meta-connection", "/channels/tech-provider", "/ai/providers",
		"/ai/settings", "/library/settings", "/audit-logs", "/platform", "/contact-exports", "/contact-imports", "/realtime"}
	for _, tool := range catalogue(t).Tools() {
		if tool.Method == http.MethodDelete {
			t.Errorf("%s deletes (%s %s)", tool.Name, tool.Method, tool.Path)
		}
		for _, f := range forbidden {
			if tool.Path == f || strings.HasPrefix(tool.Path, f+"/") {
				t.Errorf("%s calls %s %s", tool.Name, tool.Method, tool.Path)
			}
		}
		op := strings.ToLower(tool.Op)
		for _, w := range []string{"export", "download", "delete", "rotate", "apikey", "role", "invitation", "billing", "plan"} {
			if strings.Contains(op, w) {
				t.Errorf("%s calls %s", tool.Name, tool.Op)
			}
		}
		if tool.Op == "bulkContacts" {
			var s map[string]any
			_ = json.Unmarshal(tool.Schema(), &s)
			action := s["properties"].(map[string]any)["action"].(map[string]any)
			if slices.Contains(action["enum"].([]any), any("delete")) {
				t.Errorf("%s can delete contacts", tool.Name)
			}
			if _, ok := s["properties"].(map[string]any)["filter"]; ok {
				t.Errorf("%s acts on a filter (bulk changes)", tool.Name)
			}
		}
	}
}

// A tool is listed only when the plan, the connection's scopes and the
// member's role all allow it.
func TestToolAllowed(t *testing.T) {
	c := catalogue(t)
	reply, _ := c.Tool("reply_to_conversation")
	webhook, _ := c.Tool("create_webhook_endpoint")
	agent := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"conversations.read", "conversations.reply"}}
	plan := entitlements.Default()
	all := CategoryKeys()
	if !reply.Allowed(agent, &plan, all) {
		t.Error("an agent cannot reply")
	}
	if webhook.Allowed(agent, &plan, all) {
		t.Error("an agent may configure webhooks")
	}
	if reply.Allowed(agent, &plan, []string{"contacts"}) {
		t.Error("the inbox was not granted")
	}
	plan.Features[entitlements.MCPInbox] = false
	if reply.Allowed(agent, &plan, all) {
		t.Error("the plan has no inbox pack")
	}
	plan = entitlements.Default()
	plan.Features[entitlements.MCPServer] = false
	if reply.Allowed(agent, &plan, all) {
		t.Error("the plan has no MCP server")
	}
	admin := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"webhooks.manage"}}
	plan = entitlements.Default()
	plan.Features[entitlements.Webhooks] = false
	if webhook.Allowed(admin, &plan, all) {
		t.Error("the operation's own feature (webhooks) is not checked")
	}
}

func TestRecogniseClient(t *testing.T) {
	cases := []struct {
		name     string
		redirect []string
		want     Recognition
	}{
		{"Claude", []string{"https://claude.ai/api/mcp/auth_callback"}, Recognition{Brand: "claude", Verified: true}},
		{"anything", []string{"https://chatgpt.com/connector_platform_oauth_redirect"}, Recognition{Brand: "chatgpt", Verified: true}},
		{"Cursor", []string{"cursor://anysphere.cursor-mcp/oauth/callback"}, Recognition{Brand: "cursor", Verified: true}},
		{"Visual Studio Code", []string{"http://127.0.0.1:33418/", "https://vscode.dev/redirect"}, Recognition{Brand: "vscode", Verified: true}},
		{"Claude Code (messora)", []string{"http://localhost:51234/callback"}, Recognition{Brand: "claude", Verified: true}},
		{"Claude", []string{"https://evil.example/cb"}, Recognition{Claims: "claude"}},
		{"Zedonk CRM", []string{"https://crm.example/cb"}, Recognition{}},
		{"My tool", []string{"http://localhost:3000/cb"}, Recognition{}},
	}
	for _, c := range cases {
		if got := RecogniseClient(c.name, c.redirect); got != c.want {
			t.Errorf("%s %v: %+v, want %+v", c.name, c.redirect, got, c.want)
		}
	}
}

func TestRedirectRules(t *testing.T) {
	for _, u := range []string{"https://claude.ai/cb", "http://localhost:8080/cb", "http://127.0.0.1/cb", "cursor://anysphere.cursor-mcp/oauth/callback",
		"com.example.app:/cb"} {
		if !validRedirectURI(u) {
			t.Errorf("%s refused", u)
		}
	}
	for _, u := range []string{"http://example.com/cb", "javascript:alert(1)", "data:text/html,x", "https://a.example/cb#x", "/relative", "https://u:p@a.example/cb", "ab:/x"} {
		if validRedirectURI(u) {
			t.Errorf("%s accepted", u)
		}
	}
	if !redirectMatches("http://127.0.0.1/callback", "http://127.0.0.1:53111/callback") {
		t.Error("loopback port must not matter")
	}
	if redirectMatches("https://claude.ai/cb", "https://claude.ai/cb2") || redirectMatches("http://127.0.0.1/a", "http://127.0.0.1:5/b") {
		t.Error("different addresses matched")
	}
}

// What a connection may reach through an operation that spans packs: the
// granted ones the plan still includes, and no scope that is not a pack.
func TestGrantedPacks(t *testing.T) {
	plan := &entitlements.Plan{Features: map[entitlements.Feature]bool{entitlements.MCPContacts: true, entitlements.MCPInsights: true}}
	if got := grantedPacks([]string{"contacts", "inbox", "insights", "support", "none"}, plan); !slices.Equal(got, []string{"contacts", "insights"}) {
		t.Errorf("with a plan: %v", got)
	}
	if got := grantedPacks([]string{"inbox", "support"}, nil); !slices.Equal(got, []string{"inbox"}) {
		t.Errorf("without plans: %v", got)
	}
}
