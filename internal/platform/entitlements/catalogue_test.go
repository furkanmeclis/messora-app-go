package entitlements

import (
	"encoding/json"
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
