package plans

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// A catalogue plan shows its moved features from the matrix (included =
// true), the features riding on mcp with it, and every other feature
// from plans.features (preflight F-05).
func TestMovedFeaturesFromMatrix(t *testing.T) {
	m := matrix{"growth": {"public-api": "included", "webhooks": "purchasable", "mcp": "included", "mcp-contacts": "hidden"}}
	p := m.overlay("growth", catalogue([]byte(`{}`), []byte(`{"public_api": false, "webhooks": true, "custom_smtp": true,
		"mcp_server": false, "mcp_insights": false, "mcp_contacts": true, "ai_agents": true}`)))
	f := featuresToAPI(p)
	if !f.PublicApi || f.Webhooks || f.AiAgents || !f.CustomSmtp {
		t.Fatalf("features: %+v", f)
	}
	ap := f.AdditionalProperties
	if !ap["mcp_server"] || !ap["mcp_insights"] || !ap["mcp_market"] || !ap["mcp_support"] || ap["mcp_contacts"] {
		t.Fatalf("mcp: %v", ap)
	}
	// Another plan without rows: every moved feature off.
	if q := featuresToAPI(m.overlay("starter", catalogue(nil, []byte(`{"public_api": true}`)))); q.PublicApi {
		t.Fatal("a plan without a matrix row keeps its frozen feature")
	}
	// No matrix read (nil): the stored features.
	if q := featuresToAPI(matrix(nil).overlay("starter", catalogue(nil, []byte(`{"public_api": true}`)))); !q.PublicApi {
		t.Fatal("nil matrix")
	}
}

// Saving a plan leaves its moved features as they are (the matrix
// decides them, the editor no longer shows them); a new plan's moved
// features seed its matrix rows.
func TestPlanEditorMovedFeatures(t *testing.T) {
	yes, no := true, false
	in := &api.PlanFeaturesInput{PublicApi: &yes, CustomSmtp: &yes, AdditionalProperties: map[string]bool{"mcp_server": true, "ai_assistant": false}}
	raw, err := mergeFeatures([]byte(`{"public_api": false, "mcp_server": false, "ai_assistant": true, "custom_smtp": false}`), in, false)
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]bool
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatal(err)
	}
	if got["public_api"] || got["mcp_server"] || !got["ai_assistant"] || !got["custom_smtp"] {
		t.Fatalf("update: %v", got)
	}
	in.Webhooks = &no
	raw, err = mergeFeatures(nil, in, true)
	if err != nil {
		t.Fatal(err)
	}
	rules := seedRules(raw)
	if len(rules) != len(entitlements.MatrixKeys()) {
		t.Fatalf("rules: %v", rules)
	}
	if rules["public-api"] != entitlements.OfferIncluded || rules["mcp"] != entitlements.OfferIncluded ||
		rules["webhooks"] != entitlements.OfferPurchasable || rules["ai-assistant"] != entitlements.OfferPurchasable {
		t.Fatalf("rules: %v", rules)
	}
	// A pack (or the assistant) is never better than mcp, which it
	// requires (review I-2): without mcp_server they are purchasable.
	rules = seedRules([]byte(`{"mcp_server": false, "mcp_ai_profiles": true, "mcp_contacts": true, "ai_assistant": true}`))
	for _, k := range []string{"mcp", "mcp-ai-profiles", "mcp-contacts", "ai-assistant"} {
		if rules[k] != entitlements.OfferPurchasable {
			t.Fatalf("without mcp: %s = %s", k, rules[k])
		}
	}
	rules = seedRules([]byte(`{"mcp_server": true, "mcp_ai_profiles": true, "ai_assistant": true}`))
	if rules["mcp"] != entitlements.OfferIncluded || rules["mcp-ai-profiles"] != entitlements.OfferIncluded ||
		rules["ai-assistant"] != entitlements.OfferIncluded || rules["mcp-contacts"] != entitlements.OfferPurchasable {
		t.Fatalf("with mcp: %v", rules)
	}
}

// The plan.update audit entry does not claim the moved features an older
// editor sent: they were ignored, and it says so.
func TestUpdateAuditLeavesIgnoredFeatures(t *testing.T) {
	patch := func(body string) api.PlatformPlanPatch {
		var in api.PlatformPlanPatch
		if err := json.Unmarshal([]byte(body), &in); err != nil {
			t.Fatal(err)
		}
		return in
	}
	c := updateChanges("growth", patch(`{"features": {"custom_smtp": true, "webhooks": true, "mcp_insights": false}}`))
	if c["key"] != "growth" {
		t.Fatalf("key: %v", c)
	}
	f, _ := c["features"].(map[string]any)
	if f["custom_smtp"] != true || f["webhooks"] != nil || f["mcp_insights"] != nil {
		t.Fatalf("features: %v", c["features"])
	}
	ign, _ := c["ignored_features"].([]string)
	if strings.Join(ign, ",") != "mcp_insights,webhooks" {
		t.Fatalf("ignored: %v", c["ignored_features"])
	}
	// Only moved features: no features entry is left.
	if c := updateChanges("growth", patch(`{"features": {"public_api": true}}`)); c["features"] != nil {
		t.Fatalf("only moved: %v", c)
	}
	// No features at all: nothing about them.
	if c := updateChanges("growth", patch(`{"name_en": "Growth"}`)); c["features"] != nil || c["ignored_features"] != nil ||
		c["name_en"] != "Growth" {
		t.Fatalf("none: %v", c)
	}
}
