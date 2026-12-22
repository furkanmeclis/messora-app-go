package entitlements

import (
	"encoding/json"
	"slices"
	"testing"
)

// The plan editor lists the catalogue: every switchable feature and every
// plan limit must be in it, and nothing else.
func TestCatalogueCoversThePlan(t *testing.T) {
	listed := map[Feature]bool{}
	for _, f := range FeatureCatalogue {
		if listed[f.Key] {
			t.Errorf("feature %s listed twice", f.Key)
		}
		listed[f.Key] = true
		if f.Planned == Known(f.Key) {
			t.Errorf("feature %s: planned=%v but switchable=%v", f.Key, f.Planned, Known(f.Key))
		}
	}
	for _, f := range AllFeatures {
		if !listed[f] {
			t.Errorf("feature %s missing from the catalogue", f)
		}
	}
	b, _ := json.Marshal(Plan{})
	var fields map[string]any
	_ = json.Unmarshal(b, &fields)
	delete(fields, "key")
	delete(fields, "features")
	seen := map[string]bool{}
	for _, l := range LimitCatalogue {
		if _, ok := fields[l.Key]; !ok {
			t.Errorf("limit %s is not a plan field", l.Key)
		}
		seen[l.Key] = true
	}
	for k := range fields {
		if !seen[k] {
			t.Errorf("plan field %s missing from the limit catalogue", k)
		}
	}
}

// A moved feature names its extension in the catalogue, so the plan editor
// shows "Market extension: <key>" instead of a switch (preflight F-10);
// the other features name none.
func TestCatalogueNamesExtensions(t *testing.T) {
	matrix := MatrixKeys()
	for _, f := range FeatureCatalogue {
		want := ExtensionOf[f.Key]
		if f.Extension != want {
			t.Errorf("feature %s: extension %q, want %q", f.Key, f.Extension, want)
		}
		if f.Extension != "" && !slices.Contains(matrix, f.Extension) {
			t.Errorf("feature %s: %q is not a matrix key", f.Key, f.Extension)
		}
	}
}
