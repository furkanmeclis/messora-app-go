//go:build integration

package app

import (
	"slices"
	"strings"
	"testing"
)

// The market, AI profile and support packs, called the way a connected app
// calls them: a paid extension is never installed, a free one is, and the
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
			free[e["free"].(bool)] = e["key"].(string)
		}
		if free[true] == "" || free[false] == "" {
			t.Fatalf("the market needs a free and a paid extension: %v", free)
		}
		out, isErr := callTool(t, s, "install_extension", map[string]any{"extensionKey": free[false], "accept_privacy": true, "privacy_version": 1})
		e, _ := out["error"].(map[string]any)
		if !isErr || e["code"] != "PAID_EXTENSION" || !strings.Contains(e["message"].(string), "/market/"+free[false]) {
			t.Fatalf("a paid extension: %v", out)
		}
		if n := len(call(t, "list_installed_extensions", nil)["data"].([]any)); n != 0 {
			t.Fatalf("the paid extension was installed: %d", n)
		}
		ext := call(t, "get_extension", map[string]any{"extensionKey": free[true]})["data"].(map[string]any)
		version := ext["privacy"].(map[string]any)["version"]
		call(t, "install_extension", map[string]any{"extensionKey": free[true], "accept_privacy": true, "privacy_version": version})
		installed := call(t, "list_installed_extensions", nil)["data"].([]any)
		if len(installed) != 1 || !strings.Contains(installed[0].(map[string]any)["key"].(string), free[true]) {
			t.Fatalf("list_installed_extensions: %v", installed)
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
		if l := call(t, "list_support_tickets", nil)["data"].([]any); len(l) != 1 {
			t.Fatalf("list_support_tickets: %v", l)
		}
	})

	t.Run("AI profiles", func(t *testing.T) {
		if _, isList := call(t, "list_ai_profiles", nil)["data"].([]any); !isList {
			t.Fatal("list_ai_profiles is no list")
		}
	})

	t.Run("each pack alone", func(t *testing.T) {
		for scope, want := range map[string][]string{
			"market":      {"get_extension", "install_extension", "list_extension_connections", "list_extensions", "list_installed_extensions"},
			"support":     {"create_support_ticket", "get_support_options", "get_support_ticket", "list_support_tickets", "reply_to_support_ticket"},
			"ai_profiles": {"get_ai_profile", "list_ai_profiles", "update_ai_profile"},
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
