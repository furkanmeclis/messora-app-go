package assistant

import (
	"net/http"
	"slices"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// activePlan is a catalogue plan whose active extensions are keys; the
// frozen features say yes to everything and are never read for them.
func activePlan(keys ...string) *entitlements.Plan {
	p := entitlements.Default()
	p.Features = map[entitlements.Feature]bool{}
	for _, f := range entitlements.AllFeatures {
		p.Features[f] = true
	}
	p.Extensions = map[string]entitlements.ExtState{}
	for _, k := range keys {
		p.Extensions[k] = entitlements.ExtActive
	}
	return &p
}

// The assistant's tools are the packs that come with mcp (insights,
// market, support) and the packs whose extensions are active, nothing
// else.
func TestAssistantUsesOnlyActivePacks(t *testing.T) {
	h, sess := newHarness(t)
	got := map[string]bool{}
	for _, tool := range h.svc.ToolSet(sess.p, activePlan("mcp", "ai-assistant", "mcp-contacts")) {
		got[tool.Category] = true
	}
	for _, c := range []string{"insights", "contacts", "market", "support"} {
		if !got[c] {
			t.Errorf("no %s tools: %v", c, got)
		}
	}
	for c := range got {
		if !slices.Contains([]string{"insights", "contacts", "market", "support"}, c) {
			t.Errorf("%s tools without the pack's extension", c)
		}
	}
	// Without mcp no pack is active: the riders follow mcp, the packs
	// require it.
	noMCP := activePlan("ai-assistant", "mcp-contacts")
	noMCP.Extensions["mcp-contacts"] = entitlements.ExtRequiresInactive
	if n := len(h.svc.ToolSet(sess.p, noMCP)); n != 0 {
		t.Errorf("%d tools without mcp", n)
	}
}

// A run the AI service refused because the assistant's extension is not
// active answers EXTENSION_NOT_ACTIVE with the extension and its state;
// a plan without the extension system keeps FEATURE_NOT_IN_PLAN.
func TestRefusalNamesTheExtension(t *testing.T) {
	plan := activePlan("mcp")
	plan.Extensions["ai-assistant"] = entitlements.ExtNotEntitled
	e, ok := apperr.As(refusal(ai.NotInPlan("no assistant", plan.Require(entitlements.AIAssistant))))
	if !ok || e.Status != http.StatusForbidden || e.Code != entitlements.CodeExtensionNotActive ||
		len(e.Details) != 3 || e.Details[1].Code != "ai-assistant" || e.Details[2].Code != "not_entitled" {
		t.Fatalf("extension: %+v", e)
	}
	old := entitlements.Default()
	old.Features[entitlements.AIAssistant] = false
	if e, ok := apperr.As(refusal(ai.NotInPlan("no assistant", old.Require(entitlements.AIAssistant)))); !ok ||
		e.Code != entitlements.CodeFeatureNotInPlan {
		t.Fatalf("feature: %+v", e)
	}
	if e, ok := apperr.As(refusal(ai.ErrNotInPlan)); !ok || e.Code != entitlements.CodeFeatureNotInPlan {
		t.Fatalf("bare: %+v", e)
	}
}

// Owner's answer O-1.3 (2026-12-22): ready-made automations move to the
// Market (Task 3.4); until then the assistant has no tool to list or
// install them. Connected apps and the HTTP endpoints keep them.
func TestAssistantHasNoPresetTools(t *testing.T) {
	h, sess := newHarness(t)
	for _, plan := range []*entitlements.Plan{nil, activePlan("mcp", "ai-assistant", "mcp-automations")} {
		names := map[string]bool{}
		for _, tool := range h.svc.ToolSet(sess.p, plan) {
			names[tool.Name] = true
		}
		if !names["list_automations"] {
			t.Fatalf("no automation tools at all: %v", names)
		}
		for _, n := range []string{"list_automation_presets", "install_automation_preset"} {
			if names[n] {
				t.Errorf("the assistant has %s", n)
			}
		}
	}
	for _, n := range []string{"list_automation_presets", "install_automation_preset"} {
		tool, ok := h.tools.cat.Tool(n)
		if !ok || !tool.NotForAssistant {
			t.Errorf("%s: missing from the catalogue or not marked for connected apps only", n)
		}
	}
}
