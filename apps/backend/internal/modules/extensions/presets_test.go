package extensions

import (
	"encoding/json"
	"slices"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// The owner's rule: a content pack installs only while its module is
// active. The AI ready automations require ai-agents: without it, with it
// installed but paused or lapsed, the install is a 409 EXTENSION_REQUIRES
// naming ai-agents; with it active it installs. A pack without an AI step
// needs nothing, on every plan (free: included).
func TestAIPresetRequiresAIAgents(t *testing.T) {
	plan := func(st entitlements.ExtState) entitlements.Plan {
		p := entitlements.Plan{Key: "starter", Extensions: map[string]entitlements.ExtState{}}
		if st != "" {
			p.Extensions["ai-agents"] = st
		}
		return p
	}
	for _, key := range []string{"automation-ai-reply", "automation-collect-info"} {
		v := versionOf(t, key)
		for _, st := range []entitlements.ExtState{"", entitlements.ExtPaused, entitlements.ExtNotEntitled, entitlements.ExtRequiresInactive} {
			ws := workspace{known: true, plan: plan(st)}
			o := ws.offer(v)
			if string(o.State) != entitlements.OfferIncluded || !slices.Equal(o.Requires, []string{"ai-agents"}) {
				t.Fatalf("%s offer %+v", key, o)
			}
			installed := map[string]bool{}
			if st != "" {
				installed["ai-agents"] = true
			}
			conflict(t, installRefusal(key, o, readyRequirements(installed, ws.plan)), CodeRequires, "missing", "ai-agents")
		}
		ws := workspace{known: true, plan: plan(entitlements.ExtActive)}
		if err := installRefusal(key, ws.offer(v), readyRequirements(map[string]bool{"ai-agents": true}, ws.plan)); err != nil {
			t.Fatalf("%s with ai-agents active: %v", key, err)
		}
		// A plan without the extension system has no states: installed is enough.
		if err := installRefusal(key, ws.offer(v), readyRequirements(map[string]bool{"ai-agents": true}, entitlements.Plan{})); err != nil {
			t.Fatalf("%s without extension states: %v", key, err)
		}
	}
	ws := workspace{known: true, plan: plan("")}
	if err := installRefusal("automation-welcome", ws.offer(versionOf(t, "automation-welcome")), readyRequirements(nil, ws.plan)); err != nil {
		t.Fatalf("welcome: %v", err)
	}
}

// What the former preset library checked, now for the packs: a pack
// requires ai-agents exactly when its automation has an AI step, and no
// ready automation sends filler on window_closing (Meta's window rule).
func TestPresetPacksAISteps(t *testing.T) {
	n := 0
	for _, e := range loadRepo(t) {
		if !slices.Contains(e.Categories, "automation-recipes") {
			continue
		}
		n++
		c, err := registry.ParseContent(e.Content)
		if err != nil {
			t.Fatal(err)
		}
		for _, a := range c.Automations {
			raw, err := registry.Localize(a.Steps, "en", c.TagNames("en"))
			if err != nil {
				t.Fatal(err)
			}
			var steps []automation.Step
			if err := json.Unmarshal(raw, &steps); err != nil {
				t.Fatal(err)
			}
			ai, sends := false, false
			var walk func([]automation.Step)
			walk = func(list []automation.Step) {
				for _, s := range list {
					ai = ai || automation.IsAIStep(s.Type)
					sends = sends || s.Type == "reply" || s.Type == "ai_generate_message"
					walk(s.Then)
					walk(s.Else)
				}
			}
			walk(steps)
			if ai != slices.Contains(e.Requires, "ai-agents") {
				t.Errorf("%s: AI step %v, requires %v", e.Key, ai, e.Requires)
			}
			if a.TriggerType == "window_closing" && sends {
				t.Errorf("%s sends a message on window_closing", e.Key)
			}
		}
	}
	if n != 11 {
		t.Fatalf("%d ready-automation packs, want 11", n)
	}
}
