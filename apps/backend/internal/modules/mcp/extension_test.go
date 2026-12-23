package mcp

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The MCP endpoint's refusal names EXTENSION_NOT_ACTIVE and the state when
// the mcp extension is not active, and FEATURE_NOT_IN_PLAN for a plan
// without the extension system.
func TestMCPDenialNamesTheExtension(t *testing.T) {
	ext := entitlements.Default()
	ext.Extensions = map[string]entitlements.ExtState{}
	if d := denial(ext.Require(entitlements.MCPServer)); !strings.Contains(d, entitlements.CodeExtensionNotActive) || !strings.Contains(d, "not_installed") {
		t.Fatalf("extension: %s", d)
	}
	old := entitlements.Default()
	old.Features[entitlements.MCPServer] = false
	if d := denial(old.Require(entitlements.MCPServer)); !strings.Contains(d, entitlements.CodeFeatureNotInPlan) {
		t.Fatalf("feature: %s", d)
	}
}

// A pack that is not usable names its extension and why: the panel must
// not call a pack "not in the plan" that is only not installed.
func TestPacksNameTheirExtensionState(t *testing.T) {
	plan := entitlements.Default()
	plan.Extensions = map[string]entitlements.ExtState{
		"mcp":             entitlements.ExtActive,
		"departments":     entitlements.ExtActive,
		"mcp-departments": entitlements.ExtActive,
		"mcp-contacts":    entitlements.ExtNotEntitled,
	}
	svc := &Service{o: Options{Catalogue: catalogue(t)}}
	info, _ := svc.categoryInfo(&principal.Principal{Kind: principal.KindUser}, &plan, CategoryKeys())
	got := map[string]string{}
	for _, c := range info {
		s := "-"
		if c.Extension != nil && c.ExtensionState != nil {
			s = *c.Extension + " " + string(*c.ExtensionState)
		}
		if c.InPlan != (s == "-" || strings.HasSuffix(s, " active")) {
			t.Errorf("%s: in_plan %v with %q", c.Key, c.InPlan, s)
		}
		got[string(c.Key)] = s
	}
	for k, want := range map[string]string{
		"departments": "mcp-departments active",
		"tickets":     "mcp-tickets not_installed",
		"contacts":    "mcp-contacts not_entitled",
		"insights":    "-",
	} {
		if got[k] != want {
			t.Errorf("%s: %q, want %q", k, got[k], want)
		}
	}
	// Without the Market the plan alone decides: no state.
	old := entitlements.Default()
	info, _ = svc.categoryInfo(&principal.Principal{Kind: principal.KindUser}, &old, []string{"tickets"})
	if !info[0].InPlan || info[0].ExtensionState != nil {
		t.Errorf("without extensions: %+v", info[0])
	}
}
