//go:build integration

package app

import (
	"context"
	"encoding/json"
	"maps"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// publishMarketRequiring publishes the repository's registry with the
// content pack key requiring requires.
func (h *harness) publishMarketRequiring(key string, requires ...string) {
	h.t.Helper()
	exts, err := registry.LoadDir(repoRegistryDir)
	if err != nil {
		h.t.Fatal(err)
	}
	before := maps.Clone(registry.Runtimes)
	h.t.Cleanup(func() { registry.Runtimes = before })
	found := false
	for i, e := range exts {
		registry.Runtimes[e.Key] = true
		if e.Key != key {
			continue
		}
		found = true
		var m map[string]any
		if err := json.Unmarshal(e.Manifest, &m); err != nil {
			h.t.Fatal(err)
		}
		m["requires"] = requires
		if exts[i].Manifest, err = json.Marshal(m); err != nil {
			h.t.Fatal(err)
		}
		exts[i].Requires = requires
	}
	if !found {
		h.t.Fatalf("no %s in the registry", key)
	}
	if _, err := registry.Publish(context.Background(), h.pool, exts, registry.StateLive); err != nil {
		h.t.Fatal(err)
	}
}

// Owner's answer O-1 (2026-12-22): the assistant installs a content pack
// only when everything it requires is installed and active, and only after
// the member approves it. Otherwise the call is refused with
// REQUIRES_INACTIVE and the assistant's listing leaves the pack out; the
// Market itself still lists it for the member.
func TestAssistantInstallsOnlyReadyPacks(t *testing.T) {
	h := newHarness(t)
	h.useAIEmulator()
	h.setPlan(h.tenantID, "growth", "")
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	const pack = "ecommerce-starter"
	h.publishMarketRequiring(pack, "webhooks")
	r := h.adminDo(call{method: "POST", path: "/ai-providers", body: map[string]any{"kind": "fake", "name": "Messora fake", "api_key": aiKey}})
	h.expect(r, 201, "")
	h.enableAI(owner)
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{
		"assistant": map[string]any{"provider_id": r.data()["id"], "model": "fake-small"}}}), 200, "")
	detail := h.do(call{method: "GET", path: "/api/v1/extensions/" + pack, token: owner}).data()
	version, name := detail["privacy"].(map[string]any)["version"], detail["name"].(string)

	// The model calls the tools named next (all at once), then answers.
	var next []string
	h.svc.ai.SetFakeScript(func(_ context.Context, req ai.Request) (ai.Response, error) {
		usage := ai.Usage{InputTokens: 100, OutputTokens: 10}
		if tail := req.Messages[len(req.Messages)-1]; tail.Role == ai.RoleTool {
			return ai.Response{Text: "Tamam.", StopReason: ai.StopEnd, Usage: usage}, nil
		}
		var calls []ai.ToolCall
		for _, tool := range next {
			args := json.RawMessage(`{}`)
			switch tool {
			case "install_extension":
				args, _ = json.Marshal(map[string]any{"extensionKey": pack, "accept_privacy": true, "privacy_version": version})
			case "get_extension":
				args, _ = json.Marshal(map[string]any{"extensionKey": pack})
			case "search":
				args, _ = json.Marshal(map[string]any{"q": name, "types": "extensions", "limit": 20})
			}
			calls = append(calls, ai.ToolCall{ID: "call_" + tool, Name: tool, Arguments: args})
		}
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage, ToolCalls: calls}, nil
	})
	// run sends one message; the model calls tools (the runs per member
	// and minute are limited, so the reads share one run).
	run := func(tools ...string) (thread string, parts map[string]map[string]any) {
		t.Helper()
		next = tools
		th := h.do(call{method: "POST", path: "/api/v1/assistant/threads", token: owner, body: map[string]any{}})
		h.expect(th, 201, "")
		thread = th.data()["id"].(string)
		_, events, rr := h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "E-ticaret paketini kur"})
		if events == nil {
			t.Fatalf("%v: %s", tools, rr.raw)
		}
		msg := lastDone(t, events)
		parts = map[string]map[string]any{}
		for _, tool := range tools {
			parts[tool] = toolPart(t, msg, tool)
		}
		return thread, parts
	}
	// result is what the model read: the stored answer (the member's apps get
	// none of it).
	result := func(part map[string]any) (out string) {
		t.Helper()
		if part["result"] != nil {
			t.Fatalf("a raw result was sent: %v", part)
		}
		if err := h.pool.QueryRow(h.ctx(), `SELECT p->>'result' FROM assistant_messages m, jsonb_array_elements(m.parts) p
			WHERE p->>'id' = $1 ORDER BY m.id DESC LIMIT 1`, part["id"]).Scan(&out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	// look is what the assistant sees of the pack: whether list_extensions
	// lists it, whether its search finds it (review I-1) and get_extension's
	// part. A member's own search finds it whatever the states.
	look := func() (listed, found bool, detail map[string]any) {
		t.Helper()
		_, parts := run("list_extensions", "search", "get_extension")
		for _, tool := range []string{"list_extensions", "search"} {
			if parts[tool]["state"] != "done" {
				t.Fatalf("%s: %v", tool, parts[tool])
			}
		}
		if b := result(parts["list_extensions"]); strings.Contains(b, "icon_svg") || strings.Contains(b, "(cut: ") {
			t.Fatalf("the assistant's list carries icons or is cut (%d characters)", len(b))
		}
		hit := `"/market/` + pack + `"`
		if b, _ := json.Marshal(h.search(owner, name, "types=extensions", "limit=20")); !strings.Contains(string(b), hit) {
			t.Fatalf("a member's search does not find the pack: %s", b)
		}
		return strings.Contains(result(parts["list_extensions"]), `"key":"`+pack+`"`), strings.Contains(result(parts["search"]), hit),
			parts["get_extension"]
	}
	installed := func() int {
		return h.count(`SELECT count(*) FROM extension_installations WHERE extension_key = $1`, pack)
	}
	inMarket := func() bool {
		for _, x := range h.do(call{method: "GET", path: "/api/v1/extensions", token: owner}).list() {
			if x.(map[string]any)["key"] == pack {
				return true
			}
		}
		return false
	}
	refused := func(state string) {
		t.Helper()
		listed, found, detail := look()
		if listed || found {
			t.Fatalf("%s: the assistant sees the pack (listed %v, found %v)", state, listed, found)
		}
		if detail["state"] != "error" || !strings.Contains(result(detail), "REQUIRES_INACTIVE") {
			t.Fatalf("%s: get_extension %v", state, detail)
		}
		if !inMarket() {
			t.Fatalf("%s: the Market hides the pack from the member", state)
		}
		_, parts := run("install_extension")
		part := parts["install_extension"]
		if b := result(part); part["state"] != "error" || !strings.Contains(b, "REQUIRES_INACTIVE") || !strings.Contains(b, `"webhooks":"`+state+`"`) {
			t.Fatalf("%s: install %v %s", state, part, b)
		}
		if installed() != 0 {
			t.Fatalf("%s: installed", state)
		}
	}

	// webhooks not installed.
	h.uninstall("webhooks")
	refused("not_installed")
	// Installed, but the plan no longer gives it.
	h.reinstall()
	h.setPlan(h.tenantID, "growth", `{"features": {"webhooks": false}}`)
	refused("not_entitled")

	// Active: listed, proposed with its declaration, installed once the
	// member approves.
	h.setPlan(h.tenantID, "growth", "")
	if listed, found, detail := look(); !listed || !found || detail["state"] != "done" {
		t.Fatalf("active: listed %v, found %v, get_extension %v", listed, found, detail)
	}
	thread, parts := run("install_extension")
	part := parts["install_extension"]
	if part["state"] != "pending" || part["extension"] == nil || installed() != 0 {
		t.Fatalf("active: proposal %v (installed %d)", part, installed())
	}
	_, events, rr := h.assistantRun(owner, "/assistant/threads/"+thread+"/tool-calls/"+part["id"].(string), map[string]any{"approve": true})
	if events == nil {
		t.Fatalf("approve: %s", rr.raw)
	}
	if p := toolPart(t, lastDone(t, events), "install_extension"); p["state"] != "done" || installed() != 1 {
		t.Fatalf("approved: %v (installed %d)", p, installed())
	}
}
