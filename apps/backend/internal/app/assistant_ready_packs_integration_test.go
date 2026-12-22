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
	h.enableAI(owner, "", "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{
		"assistant": map[string]any{"provider_id": r.data()["id"], "model": "fake-small"}}}), 200, "")
	version := h.do(call{method: "GET", path: "/api/v1/extensions/" + pack, token: owner}).data()["privacy"].(map[string]any)["version"]

	// The model calls the tool named next, then answers.
	var next string
	h.svc.ai.SetFakeScript(func(_ context.Context, req ai.Request) (ai.Response, error) {
		usage := ai.Usage{InputTokens: 100, OutputTokens: 10}
		if tail := req.Messages[len(req.Messages)-1]; tail.Role == ai.RoleTool {
			return ai.Response{Text: "Tamam.", StopReason: ai.StopEnd, Usage: usage}, nil
		}
		args := json.RawMessage(`{}`)
		if next == "install_extension" {
			args, _ = json.Marshal(map[string]any{"extensionKey": pack, "accept_privacy": true, "privacy_version": version})
		}
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage,
			ToolCalls: []ai.ToolCall{{ID: "call_" + next, Name: next, Arguments: args}}}, nil
	})
	run := func(tool string) (thread string, part map[string]any) {
		t.Helper()
		next = tool
		th := h.do(call{method: "POST", path: "/api/v1/assistant/threads", token: owner, body: map[string]any{}})
		h.expect(th, 201, "")
		thread = th.data()["id"].(string)
		_, events, rr := h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "E-ticaret paketini kur"})
		if events == nil {
			t.Fatalf("%s: %s", tool, rr.raw)
		}
		return thread, toolPart(t, lastDone(t, events), tool)
	}
	listed := func() bool {
		t.Helper()
		_, part := run("list_extensions")
		if part["state"] != "done" {
			t.Fatalf("list_extensions: %v", part)
		}
		b, _ := json.Marshal(part["result"])
		return strings.Contains(string(b), `"key":"`+pack+`"`)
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
		if listed() {
			t.Fatalf("%s: the assistant lists the pack", state)
		}
		if !inMarket() {
			t.Fatalf("%s: the Market hides the pack from the member", state)
		}
		_, part := run("install_extension")
		b, _ := json.Marshal(part["result"])
		if part["state"] != "error" || !strings.Contains(string(b), "REQUIRES_INACTIVE") || !strings.Contains(string(b), `"webhooks":"`+state+`"`) {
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
	if !listed() {
		t.Fatal("active: the assistant does not list the pack")
	}
	thread, part := run("install_extension")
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
