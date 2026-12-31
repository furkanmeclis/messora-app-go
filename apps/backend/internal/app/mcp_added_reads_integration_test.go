//go:build integration

package app

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"
	"time"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
)

// Every read added to the packs, called the way a connected app calls it:
// the ones that name no record answer the owner's workspace, the others say
// that an unknown record is not there. None fails inside, and none shows a
// member's e-mail.
func TestMCPAddedReads(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	client := h.mcpClient("Claude", redirect)
	token := h.mcpConnect(owner, client, redirect, "")["access_token"].(string)
	s := h.mcpSession(token)
	names := toolNames(t, s)
	const unknown = "00000000-0000-4000-8000-000000000001"
	day := func(back int) string { return time.Now().UTC().AddDate(0, 0, -back).Format("2006-01-02") }
	extra := map[string]map[string]any{
		"get_ai_usage":             {"from": day(7) + "T00:00:00Z", "to": day(0) + "T00:00:00Z"},
		"get_dashboard":            {"from": day(7), "to": day(0)},
		"get_sla_report":           {"from": day(7) + "T00:00:00Z", "to": day(0) + "T00:00:00Z"},
		"get_presence_report":      {"from": day(7) + "T00:00:00Z", "to": day(0) + "T00:00:00Z"},
		"compare_campaign_signals": {"ids": []string{unknown}},
		"estimate_template_fee":    {"template_name": "ornek", "template_language": "tr", "to": "+905000000000"},
		"get_campaign_breakdown":   {"dimension": "tag"},
		"get_campaigns_breakdown":  {"dimension": "tag", "from": day(7) + "T00:00:00Z", "to": day(0) + "T00:00:00Z"},
		"get_customer_requests":    {"from": day(7) + "T00:00:00Z", "to": day(0) + "T00:00:00Z"},
		"list_extension_log":       {"extensionKey": "webhooks"},
		"list_extension_people":    {"extensionKey": "webhooks"},
	}
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	cat, err := mcp.NewCatalogue(spec)
	if err != nil {
		t.Fatal(err)
	}
	added, answered := 0, 0
	for _, tool := range cat.Tools() {
		if tool.Level < 2 || !tool.ReadOnly() {
			continue
		}
		if !slices.Contains(names, tool.Name) {
			t.Logf("not offered here: %s (%s)", tool.Name, tool.Category)
			continue
		}
		added++
		args := map[string]any{}
		for _, p := range tool.PathParams() {
			args[p] = unknown
		}
		for k, v := range extra[tool.Name] {
			args[k] = v
		}
		out, isErr := callTool(t, s, tool.Name, args)
		raw, _ := json.Marshal(out)
		if strings.Contains(string(raw), "owner@example.com") {
			t.Errorf("%s shows a member's e-mail: %s", tool.Name, raw)
		}
		if !isErr {
			answered++
			continue
		}
		e, _ := out["error"].(map[string]any)
		code, _ := e["code"].(string)
		named := len(tool.PathParams()) > 0 || tool.Name == "compare_campaign_signals" || tool.Name == "estimate_template_fee"
		if code == "" || code == "INTERNAL" || code == "VALIDATION_ERROR" || code == "FORBIDDEN" ||
			!named && code != "EXTENSION_NOT_ACTIVE" && code != "MAIL_UNAVAILABLE" /* the harness has no mail server */ {
			t.Errorf("%s: %s", tool.Name, raw)
		}
	}
	t.Logf("%d of the added reads offered, %d answered", added, answered)
	if added < 60 {
		t.Errorf("only %d of the added reads are offered", added)
	}

	// A connection from before keeps its tools until the member approves the
	// app again.
	if _, err := h.owner.Exec(h.ctx(), "UPDATE oauth_grants SET tools_level = 1"); err != nil {
		t.Fatal(err)
	}
	old := toolNames(t, h.mcpSession(token))
	if slices.Contains(old, "list_members") || slices.Contains(old, "get_template") || !slices.Contains(old, "list_templates") {
		t.Errorf("an earlier connection has %v", old)
	}
	again := toolNames(t, h.mcpSession(h.mcpConnect(owner, client, redirect, "")["access_token"].(string)))
	if !slices.Contains(again, "list_members") || !slices.Contains(again, "get_template") {
		t.Errorf("approved again: %v", again)
	}
}

// The changing tools added to the packs answer a call that names nothing real
// with the operation's own refusal, never with a failure inside. Those that
// change the workspace's settings are not a connected app's.
func TestMCPAddedWrites(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	s := h.mcpSession(h.mcpConnect(owner, h.mcpClient("Claude", redirect), redirect, "")["access_token"].(string))
	names := toolNames(t, s)
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	cat, err := mcp.NewCatalogue(spec)
	if err != nil {
		t.Fatal(err)
	}
	for _, tool := range cat.Tools() {
		if tool.Level < 2 || tool.ReadOnly() {
			continue
		}
		if slices.Contains(names, tool.Name) == tool.AssistantOnly {
			t.Errorf("%s: offered to a connected app: %v", tool.Name, !tool.AssistantOnly)
		}
		if tool.AssistantOnly {
			continue
		}
		args := map[string]any{}
		for _, p := range tool.PathParams() {
			args[p] = "00000000-0000-4000-8000-000000000001"
		}
		out, isErr := callTool(t, s, tool.Name, args)
		e, _ := out["error"].(map[string]any)
		if code, _ := e["code"].(string); isErr && (code == "" || code == "INTERNAL" || code == "FORBIDDEN") {
			t.Errorf("%s: %v", tool.Name, out)
		}
	}

	// One change from end to end, in the audit log as the app's.
	contact := h.created(owner, "/api/v1/contacts", map[string]any{"phone": "+905000000001", "name": "Deneme Kişi"})
	if out, isErr := callTool(t, s, "record_contact_consent", map[string]any{"contactId": contact, "kind": "opt_out"}); isErr {
		t.Fatalf("record_contact_consent: %v", out)
	}
	hist, _ := callTool(t, s, "list_contact_consent_history", map[string]any{"contactId": contact})
	if l, _ := hist["data"].([]any); len(l) == 0 {
		t.Errorf("the consent history is empty: %v", hist)
	}
	if log := h.panelGet(owner, "/api/v1/audit-logs?limit=20"); !strings.Contains(string(log.raw), "record_contact_consent") {
		t.Errorf("the audit log does not name the tool: %s", log.raw)
	}
	// The audit log itself stays with the panel and its assistant.
	for _, name := range []string{"list_audit_log", "list_support_access"} {
		if res, err := s.CallTool(h.ctx(), &sdk.CallToolParams{Name: name}); err == nil && !res.IsError {
			t.Errorf("a connected app read %s", name)
		}
	}
	hook, isErr := callTool(t, s, "create_webhook_endpoint", map[string]any{"url": "https://93.184.216.34/x", "event_types": []string{"message.received"}})
	if raw, _ := json.Marshal(hook); isErr || strings.Contains(string(raw), `"secret":`) {
		t.Errorf("create_webhook_endpoint: %s", raw)
	}
}
