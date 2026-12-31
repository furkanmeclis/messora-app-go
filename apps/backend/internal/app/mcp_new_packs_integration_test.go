//go:build integration

package app

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
)

// The market, AI profile and support packs, called the way a connected app
// calls them: the market is read but never installed from (the assistant
// alone installs, with the privacy declaration on its card), and the
// workspace's support tickets are read, opened and answered.
func TestMCPNewPacks(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	h.publishMarket()
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	s := h.mcpSession(h.mcpConnect(owner, h.mcpClient("Claude", redirect), redirect, "")["access_token"].(string))
	call := func(t *testing.T, name string, args map[string]any) map[string]any {
		t.Helper()
		out, isErr := callTool(t, s, name, args)
		if isErr {
			t.Fatalf("%s: %v", name, out)
		}
		return out
	}

	t.Run("market", func(t *testing.T) {
		free := map[bool]string{}
		for _, e := range call(t, "list_extensions", nil)["data"].([]any) {
			e := e.(map[string]any)
			if e["installed"] == true { // the harness installs the built-ins
				continue
			}
			free[e["free"].(bool)] = e["key"].(string)
		}
		builtins := len(call(t, "list_installed_extensions", nil)["data"].([]any))
		if free[true] == "" || free[false] == "" {
			t.Fatalf("the market needs a free and a paid extension: %v", free)
		}
		call(t, "get_extension", map[string]any{"extensionKey": free[true]})
		// Installing accepts a privacy declaration that a connected app
		// cannot be made to show: the tool is the assistant's only.
		if slices.Contains(toolNames(t, s), "install_extension") {
			t.Fatal("install_extension is offered to a connected app")
		}
		for _, key := range free {
			res, err := s.CallTool(h.ctx(), &sdk.CallToolParams{Name: "install_extension",
				Arguments: map[string]any{"extensionKey": key, "accept_privacy": true, "privacy_version": 1}})
			if err == nil && !res.IsError {
				t.Fatalf("%s installed through a connected app: %v", key, res)
			}
		}
		if n := len(call(t, "list_installed_extensions", nil)["data"].([]any)); n != builtins {
			t.Fatalf("installed through a connected app: %d", n)
		}
	})

	t.Run("support", func(t *testing.T) {
		cats := call(t, "get_support_options", nil)["data"].(map[string]any)["categories"].([]any)
		if len(cats) == 0 {
			t.Fatal("get_support_options: no categories")
		}
		cat := cats[0].(map[string]any)["key"]
		ticket := call(t, "create_support_ticket", map[string]any{"category": cat, "subject": "Şablon onayı", "description": "Şablonum neden reddedildi?"})["data"].(map[string]any)
		id := ticket["id"].(string)
		call(t, "reply_to_support_ticket", map[string]any{"ticketId": id, "body": "Ek bilgi: kargo şablonu."})
		got := call(t, "get_support_ticket", map[string]any{"ticketId": id})["data"].(map[string]any)
		if got["subject"] != "Şablon onayı" {
			t.Fatalf("get_support_ticket: %v", got)
		}
		list := call(t, "list_support_tickets", nil)
		if l := list["data"].([]any); len(l) != 1 {
			t.Fatalf("list_support_tickets: %v", l)
		}
		// No tool shows a member's e-mail; the panel still does.
		for name, out := range map[string]any{"get_support_ticket": got, "list_support_tickets": list} {
			if raw, _ := json.Marshal(out); strings.Contains(string(raw), "owner@example.com") {
				t.Errorf("%s shows the e-mail: %s", name, raw)
			}
		}
		panel := h.panelGet(owner, "/api/v1/support/tickets/"+id)
		h.expect(panel, 200, "")
		if !strings.Contains(string(panel.raw), "owner@example.com") {
			t.Errorf("the panel lost the e-mail: %s", panel.raw)
		}
	})

	t.Run("AI profiles", func(t *testing.T) {
		if _, isList := call(t, "list_ai_profiles", nil)["data"].([]any); !isList {
			t.Fatal("list_ai_profiles is no list")
		}
	})

	t.Run("each pack alone", func(t *testing.T) {
		for scope, want := range map[string][]string{
			"market": {"get_extension", "get_extension_settings", "list_extension_connections", "list_extension_log", "list_extension_people",
				"list_extension_states", "list_extensions",
				"list_installed_extensions", "retry_extension_log_entry", "suggest_extension", "update_extension_settings"},
			"support":     {"close_support_ticket", "create_support_ticket", "get_support_options", "get_support_ticket", "list_support_tickets",
				"reopen_support_ticket", "reply_to_support_ticket"},
			"ai_profiles": {"create_ai_profile", "get_ai_profile", "list_ai_profiles", "test_ai_profile", "update_ai_profile"},
		} {
			one := h.mcpSession(h.mcpConnect(owner, h.mcpClient("App "+scope, redirect), redirect, scope)["access_token"].(string))
			got := toolNames(t, one)
			slices.Sort(got)
			if !slices.Equal(got, want) {
				t.Errorf("%s: %v, want %v", scope, got, want)
			}
		}
		// Handing a conversation to the AI answers with the conversation.
		both := h.mcpSession(h.mcpConnect(owner, h.mcpClient("App inbox", redirect), redirect, "ai_profiles inbox")["access_token"].(string))
		if !slices.Contains(toolNames(t, both), "set_conversation_ai_mode") {
			t.Error("set_conversation_ai_mode is missing with inbox")
		}
	})
}

// panelGet is a GET from the panel (where a local variable hides the call
// type).
func (h *harness) panelGet(token, path string) resp {
	h.t.Helper()
	return h.do(call{method: "GET", path: path, token: token})
}
