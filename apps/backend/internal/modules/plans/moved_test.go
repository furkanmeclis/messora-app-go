package plans

import (
	"encoding/json"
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
}
