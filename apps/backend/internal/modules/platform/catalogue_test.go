package platform

import "testing"

// The plan editor's catalogue names the Market extension of every moved
// feature (the editor shows it instead of a switch) and none for the
// others.
func TestEntitlementCatalogueNamesExtensions(t *testing.T) {
	got := map[string]string{}
	for _, f := range (&Service{}).EntitlementCatalogue().Features {
		if f.Extension != nil {
			got[f.Key] = *f.Extension
		}
	}
	if got["public_api"] != "public-api" || got["mcp_insights"] != "mcp" || got["ai_assistant"] != "ai-assistant" {
		t.Fatalf("extensions: %v", got)
	}
	if _, ok := got["custom_smtp"]; ok {
		t.Fatal("custom_smtp is not an extension")
	}
}
