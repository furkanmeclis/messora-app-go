package extensions

import (
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// A company grant (spec §5.1 override) needs a published extension and an
// end in the future (none: for good); a reason of 3–500 characters.
func TestCheckGrant(t *testing.T) {
	now := time.Now()
	known := map[string]version{"webhooks": {}}
	later, earlier := now.Add(time.Hour), now.Add(-time.Hour)
	if err := checkGrant("webhooks", nil, known, now); err != nil {
		t.Errorf("for good: %v", err)
	}
	if err := checkGrant("webhooks", &later, known, now); err != nil {
		t.Errorf("until later: %v", err)
	}
	if f := field(t, checkGrant("webhooks", &earlier, known, now)); f != "ends_at" {
		t.Errorf("past end: %q", f)
	}
	if f := field(t, checkGrant("nope", nil, known, now)); f != "extension" {
		t.Errorf("unknown: %q", f)
	}
	if r, err := checkReason("  Enterprise pilot "); err != nil || r != "Enterprise pilot" {
		t.Errorf("reason %q %v", r, err)
	}
	for _, bad := range []string{"", "  ab ", strings.Repeat("x", 501)} {
		if f := field(t, func() error { _, err := checkReason(bad); return err }()); f != "reason" {
			t.Errorf("%q: %q", bad, f)
		}
	}
}

// The editor's row: stored cells win, the others are the manifest default.
func TestPlanRow(t *testing.T) {
	inc := version{}
	inc.manifest.Plans.Included = []string{"growth"}
	paid := version{}
	paid.priceModel = "subscription"
	row := planRow("growth", map[string]version{"webhooks": inc, "mcp": paid, "public-api": inc},
		[]db.ExtensionPlanRule{{PlanKey: "growth", ExtensionKey: "public-api", State: "hidden"}})
	if row.Rules["webhooks"] != "included" || row.Rules["mcp"] != "purchasable" || row.Rules["public-api"] != "hidden" {
		t.Errorf("row: %v", row.Rules)
	}
	// A stored purchasable cell on a free extension reads as included,
	// as the companies see it.
	free := version{priceModel: "free"}
	free.manifest.Pricing = append(free.manifest.Pricing, struct {
		Model string `json:"model"`
	}{Model: "free"})
	row = planRow("growth", map[string]version{"pack": free}, []db.ExtensionPlanRule{{PlanKey: "growth", ExtensionKey: "pack", State: "purchasable"}})
	if row.Rules["pack"] != "included" {
		t.Errorf("free pack stored purchasable: %v", row.Rules)
	}
	if row.Grace == nil || len(row.Grace) != 0 {
		t.Errorf("grace: %v", row.Grace)
	}
}
