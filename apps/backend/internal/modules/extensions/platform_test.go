package extensions

import (
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func i64(v int64) *int64 { return &v }

// field is the field of a 422 (empty when err is not one).
func field(t *testing.T, err error) string {
	t.Helper()
	var ae *apperr.Error
	if !errors.As(err, &ae) || ae.Status != http.StatusUnprocessableEntity {
		t.Fatalf("want a 422, got %v", err)
	}
	return ae.Field
}

// The admin's price (spec §5.3–5.5): a subscription needs a monthly price,
// a one-time extension its price; no negative amounts; trials of 0–60 days,
// none on a free extension.
func TestUpdatePrices(t *testing.T) {
	for _, ok := range []pricing{
		{Model: "free"},
		{Model: "subscription", Month: i64(1500)},
		{Model: "subscription", Month: i64(1500), Year: i64(15000), TrialDays: 14},
		{Model: "one_time", Once: i64(4900), TrialDays: 60},
		// A free extension may keep the prices of an earlier model.
		{Model: "free", Month: i64(1500)},
	} {
		if err := ok.check(true); err != nil {
			t.Errorf("%+v: %v", ok, err)
		}
	}
	for _, c := range []struct {
		p    pricing
		want string
	}{
		{pricing{Model: "subscription"}, "pricing.price_month_cents"},
		{pricing{Model: "subscription", Month: i64(0)}, "pricing.price_month_cents"},
		{pricing{Model: "subscription", Year: i64(15000)}, "pricing.price_month_cents"},
		{pricing{Model: "one_time"}, "pricing.price_once_cents"},
		{pricing{Model: "one_time", Month: i64(1500)}, "pricing.price_once_cents"},
		{pricing{Model: "monthly", Month: i64(1500)}, "pricing.model"},
		{pricing{Model: "subscription", Month: i64(1500), Year: i64(-1)}, "pricing.price_year_cents"},
		{pricing{Model: "one_time", Once: i64(-5)}, "pricing.price_once_cents"},
		{pricing{Model: "subscription", Month: i64(1500), TrialDays: 61}, "trial_days"},
		{pricing{Model: "subscription", Month: i64(1500), TrialDays: -1}, "trial_days"},
		{pricing{Model: "free", TrialDays: 7}, "trial_days"},
	} {
		if got := field(t, c.p.check(true)); got != c.want {
			t.Errorf("%+v: field %q, want %q", c.p, got, c.want)
		}
	}
}

// Editing only the rollout or the trial of an extension seeded without
// amounts saves (Task 2.2 review I-1); its model and trial still count.
func TestUpdateSettingsKeepsUnpricedModel(t *testing.T) {
	for _, ok := range []pricing{{Model: "subscription"}, {Model: "one_time", TrialDays: 7}} {
		if err := ok.check(false); err != nil {
			t.Errorf("%+v: %v", ok, err)
		}
	}
	if got := field(t, (pricing{Model: "subscription", TrialDays: 61}).check(false)); got != "trial_days" {
		t.Errorf("trial: %q", got)
	}
	if got := field(t, (pricing{Model: "subscription", Month: i64(-1)}).check(false)); got != "pricing.price_month_cents" {
		t.Errorf("negative: %q", got)
	}
}

// A sub-extension cannot be included where an extension it requires is
// hidden (spec §5.1); purchasable or included requirements are fine, and so
// is a hidden or purchasable sub-extension.
func TestMatrixSubNeedsMain(t *testing.T) {
	requires := map[string][]string{"mcp-inbox": {"mcp"}, "ai-assistant": {"mcp"}}
	for _, ok := range []map[string]string{
		{"mcp": "included", "mcp-inbox": "included"},
		{"mcp": "purchasable", "mcp-inbox": "included"},
		{"mcp": "hidden", "mcp-inbox": "purchasable", "ai-assistant": "hidden"},
		// A requirement without a cell leaves the cell alone.
		{"mcp-inbox": "included"},
	} {
		if err := checkMatrix(ok, requires); err != nil {
			t.Errorf("%v: %v", ok, err)
		}
	}
	err := checkMatrix(map[string]string{"mcp": "hidden", "mcp-inbox": "purchasable", "ai-assistant": "included"}, requires)
	if got := field(t, err); got != "rules.ai-assistant" {
		t.Errorf("field %q", got)
	}
}

// Taking an extension out of a plan (included → purchasable or hidden):
// a downgrade keeps a paid period to its end (spec §5.6) — the later of
// the period's end and a past-due company's grace, or Messora's trial for
// a company on trial; without a current period it applies at once. A
// company whose right reaches that far already gets none. (The notice to
// the companies is Task 2.3's.)
func TestMatrixDowngradeGrace(t *testing.T) {
	for _, c := range []struct {
		old, next string
		want      bool
	}{
		{"included", "purchasable", true},
		{"included", "hidden", true},
		{"included", "included", false},
		{"purchasable", "hidden", false},
		{"purchasable", "included", false},
		{"hidden", "purchasable", false},
	} {
		if got := downgraded(c.old, c.next); got != c.want {
			t.Errorf("%s → %s: %v", c.old, c.next, got)
		}
	}

	now := time.Date(2026, 12, 22, 12, 0, 0, 0, time.UTC)
	day := 24 * time.Hour
	at := func(d time.Duration) *time.Time { v := now.Add(d); return &v }
	ids := map[string]uuid.UUID{}
	id := func(name string) uuid.UUID {
		if _, ok := ids[name]; !ok {
			ids[name] = uuid.New()
		}
		return ids[name]
	}
	cands := []graceCandidate{
		{tenant: id("paid"), status: "active", periodEnd: at(10 * day)},
		{tenant: id("trial"), status: "trial", trialEnds: at(5 * day)},
		// A paid period wins over a trial end left behind.
		{tenant: id("both"), status: "active", periodEnd: at(20 * day), trialEnds: at(-30 * day)},
		// Past due: its own grace, the later of the two ends.
		{tenant: id("pastdue"), status: "past_due", periodEnd: at(-2 * day), graceEnds: at(5 * day)},
		{tenant: id("pastdue-late-period"), status: "past_due", periodEnd: at(9 * day), graceEnds: at(4 * day)},
		// No current period: applied at once.
		{tenant: id("lapsed"), status: "past_due", periodEnd: at(-9 * day), graceEnds: at(-2 * day)},
		{tenant: id("enterprise"), status: "active"},
		{tenant: id("trial-over"), status: "trial", trialEnds: at(-1 * day)},
		{tenant: id("bought"), status: "active", periodEnd: at(10 * day)},
		{tenant: id("forever"), status: "active", periodEnd: at(10 * day)},
		{tenant: id("short"), status: "active", periodEnd: at(10 * day)},
	}
	rights := []db.ListRightsOfExtensionAtRow{
		{TenantID: id("bought"), EndsAt: at(40 * day)},
		{TenantID: id("forever"), EndsAt: nil},
		{TenantID: id("short"), EndsAt: at(3 * day)},
	}
	grants, sum := planGrace(cands, rights, now)
	got := map[uuid.UUID]time.Time{}
	for _, g := range grants {
		got[g.tenant] = g.ends
	}
	want := map[string]*time.Time{"paid": at(10 * day), "trial": at(5 * day), "both": at(20 * day), "pastdue": at(5 * day),
		"pastdue-late-period": at(9 * day), "short": at(10 * day)}
	if len(got) != len(want) {
		t.Fatalf("%d grants, want %d: %v", len(got), len(want), got)
	}
	for name, end := range want {
		if g, ok := got[id(name)]; !ok || !g.Equal(*end) {
			t.Errorf("%s ends %v (%v), want %v", name, g, ok, *end)
		}
	}
	if sum != (graceSummary{granted: 6, appliedNow: 3}) {
		t.Errorf("summary %+v", sum)
	}
}

// The cell a company sees in the editor's checks and grace: the stored
// row, else the manifest's default; a stored purchasable cell on a free
// extension (no price) reads as included, so a free pack never gets stuck
// as "purchasable with nothing to buy".
func TestMatrixEffectiveCell(t *testing.T) {
	freePack := version{priceModel: "free"}
	freePack.manifest.Pricing = append(freePack.manifest.Pricing, struct {
		Model string `json:"model"`
	}{Model: "free"})
	// A sold extension whose admin price is not set yet (price model free
	// by default) stays purchasable: it is never given away.
	unpriced := version{priceModel: "free"}
	unpriced.manifest.Pricing = append(unpriced.manifest.Pricing, struct {
		Model string `json:"model"`
	}{Model: "subscription"})
	manifests := map[string]version{"free-pack": freePack, "paid-pack": {priceModel: "one_time"}, "unpriced": unpriced}
	rules := map[string]string{"free-pack": "purchasable", "paid-pack": "purchasable", "unpriced": "purchasable"}
	for key, want := range map[string]string{"free-pack": "included", "paid-pack": "purchasable", "unpriced": "purchasable", "gone": ""} {
		if got := effectiveCell("starter", rules, key, manifests); got != want {
			t.Errorf("%s = %q, want %q", key, got, want)
		}
	}
	rules["free-pack"] = "hidden"
	if got := effectiveCell("starter", rules, "free-pack", manifests); got != "hidden" {
		t.Errorf("hidden free pack = %q", got)
	}
	if got := effectiveCell("starter", map[string]string{}, "free-pack", manifests); got != "included" {
		t.Errorf("free pack without a row = %q", got)
	}
}
