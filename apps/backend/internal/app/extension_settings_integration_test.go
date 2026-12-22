//go:build integration

package app

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// An installed extension's settings through the API and the assistant
// (Stage 4): sensitive settings are never shown and never changed, values
// follow the manifest, the member's role decides, and a change touches
// only the settings: the installation's state, rights and proformas stay.
// The assistant's change waits for the member's approval and is audited
// as the assistant's. Recommending changes nothing.
func TestExtensionSettingsAndSuggestions(t *testing.T) {
	h := newHarness(t)
	h.useAIEmulator()
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	h.publishMarket()

	settings := func(token string) resp {
		return h.do(call{method: "GET", path: "/api/v1/extensions/twenty/settings?lang=en", token: token})
	}
	patch := func(values map[string]any) resp {
		return h.do(call{method: "PATCH", path: "/api/v1/extensions/twenty/settings", token: owner, body: map[string]any{"values": values}})
	}
	h.expect(settings(owner), 409, "EXTENSION_NOT_INSTALLED")
	h.ownerExec(`INSERT INTO extension_installations (tenant_id, extension_key, version, language)
		SELECT $1, key, version, 'en' FROM extension_versions WHERE key = 'twenty' AND state = 'live'`, h.tenantID)

	r := settings(owner)
	h.expect(r, 200, "")
	raw, _ := json.Marshal(r.data())
	if strings.Contains(string(raw), "timeline_") || strings.Contains(string(raw), "api_key") || !strings.Contains(string(raw), `"direction"`) {
		t.Fatalf("settings show sensitive fields: %s", raw)
	}
	h.expect(settings(agent), 403, "")

	rights, proformas := h.count(`SELECT count(*) FROM tenant_extension_rights`), h.count(`SELECT count(*) FROM proformas`)
	h.expect(patch(map[string]any{"timeline_full": true}), 403, "EXTENSION_SETTING_SENSITIVE")
	h.expect(patch(map[string]any{"direction": "two_way", "api_key": "x"}), 403, "EXTENSION_SETTING_SENSITIVE")
	h.expect(patch(map[string]any{"direction": "sideways"}), 422, "VALIDATION_ERROR")
	h.expect(patch(map[string]any{"status": "paused"}), 422, "VALIDATION_ERROR")
	r = patch(map[string]any{"direction": "twenty_to_messora"})
	h.expect(r, 200, "")
	if h.count(`SELECT count(*) FROM extension_installations WHERE extension_key = 'twenty' AND status = 'active'
		AND settings = '{"direction": "twenty_to_messora"}'::jsonb`) != 1 {
		t.Fatal("the settings were not stored, or the installation's state changed")
	}
	if h.count(`SELECT count(*) FROM tenant_extension_rights`) != rights || h.count(`SELECT count(*) FROM proformas`) != proformas {
		t.Fatal("a settings change touched rights or proformas")
	}
	if h.count(`SELECT count(*) FROM audit_logs WHERE action = 'extension.settings_updated' AND via IS NULL`) != 1 {
		t.Fatal("the member's change is not audited")
	}

	// A recommendation and the states: links to the Market, nothing written.
	installs := h.count(`SELECT count(*) FROM extension_installations`)
	s := h.do(call{method: "GET", path: "/api/v1/extensions/webhooks/suggestion", token: owner})
	h.expect(s, 200, "")
	if s.data()["url"] != "/market/webhooks" || s.data()["offer"] == nil || s.data()["name"] == "" {
		t.Fatalf("suggestion %v", s.data())
	}
	var twenty map[string]any
	for _, x := range h.do(call{method: "GET", path: "/api/v1/extension-states", token: owner}).list() {
		if e := x.(map[string]any); e["key"] == "twenty" {
			twenty = e
		}
	}
	if twenty == nil || twenty["installed"] != true || twenty["url"] != "/market/twenty" || twenty["state"] == "" {
		t.Fatalf("states: %v", twenty)
	}
	if h.count(`SELECT count(*) FROM extension_installations`) != installs {
		t.Fatal("reading installed something")
	}

	// Through the assistant: proposed, approved, audited as the assistant's.
	r = h.adminDo(call{method: "POST", path: "/ai-providers", body: map[string]any{"kind": "fake", "name": "Messora fake", "api_key": aiKey}})
	h.expect(r, 201, "")
	h.enableAI(owner, "", "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{
		"assistant": map[string]any{"provider_id": r.data()["id"], "model": "fake-small"}}}), 200, "")
	h.svc.ai.SetFakeScript(func(_ context.Context, req ai.Request) (ai.Response, error) {
		usage := ai.Usage{InputTokens: 100, OutputTokens: 10}
		if tail := req.Messages[len(req.Messages)-1]; tail.Role == ai.RoleTool {
			return ai.Response{Text: "Tamam.", StopReason: ai.StopEnd, Usage: usage}, nil
		}
		args, _ := json.Marshal(map[string]any{"extensionKey": "twenty", "values": map[string]any{"conflict": "messora_wins"}})
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage,
			ToolCalls: []ai.ToolCall{{ID: "call_settings", Name: "update_extension_settings", Arguments: args}}}, nil
	})
	th := h.do(call{method: "POST", path: "/api/v1/assistant/threads", token: owner, body: map[string]any{}})
	h.expect(th, 201, "")
	thread := th.data()["id"].(string)
	_, events, rr := h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "Çakışmada Messora kazansın"})
	if events == nil {
		t.Fatalf("message: %s", rr.raw)
	}
	part := toolPart(t, lastDone(t, events), "update_extension_settings")
	if part["state"] != "pending" || h.count(`SELECT count(*) FROM audit_logs WHERE action = 'extension.settings_updated'`) != 1 {
		t.Fatalf("not proposed first: %v", part)
	}
	_, events, rr = h.assistantRun(owner, "/assistant/threads/"+thread+"/tool-calls/"+part["id"].(string), map[string]any{"approve": true})
	if events == nil {
		t.Fatalf("approve: %s", rr.raw)
	}
	if p := toolPart(t, lastDone(t, events), "update_extension_settings"); p["state"] != "done" {
		t.Fatalf("approved: %v", p)
	}
	if h.count(`SELECT count(*) FROM audit_logs WHERE action = 'extension.settings_updated' AND via = 'assistant'`) != 1 ||
		h.count(`SELECT count(*) FROM extension_installations WHERE settings ->> 'conflict' = 'messora_wins' AND settings ->> 'direction' = 'twenty_to_messora'`) != 1 {
		t.Fatal("the assistant's change is not stored or not audited as the assistant's")
	}
}
