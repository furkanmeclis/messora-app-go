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
		if err := ok.check(); err != nil {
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
		if got := field(t, c.p.check()); got != c.want {
			t.Errorf("%+v: field %q, want %q", c.p, got, c.want)
		}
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

// Taking an extension out of a plan (included → purchasable or hidden)
// never applies mid-period (spec §5.6): each company with it installed
// gets a grace right until its paid period ends, or Messora's trial for a
// company on trial; a company whose right reaches that far already gets
// none, and a company without a current period is counted, not granted.
func TestMatrixChangeNotice(t *testing.T) {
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
	paid, trial, both, lapsed, none, bought, forever, short := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New(),
		uuid.New(), uuid.New()
	cands := []graceCandidate{
		{tenant: paid, status: "active", periodEnd: at(10 * day)},
		{tenant: trial, status: "trial", trialEnds: at(5 * day)},
		// A paid period wins over a trial end left behind.
		{tenant: both, status: "active", periodEnd: at(20 * day), trialEnds: at(-30 * day)},
		{tenant: lapsed, status: "past_due", periodEnd: at(-2 * day)},
		{tenant: none, status: "active"},
		{tenant: bought, status: "active", periodEnd: at(10 * day)},
		{tenant: forever, status: "active", periodEnd: at(10 * day)},
		{tenant: short, status: "active", periodEnd: at(10 * day)},
	}
	rights := []db.ListRightsOfExtensionAtRow{
		{TenantID: bought, EndsAt: at(40 * day)},
		{TenantID: forever, EndsAt: nil},
		{TenantID: short, EndsAt: at(3 * day)},
	}
	grants, without := planGrace(cands, rights, now)
	got := map[uuid.UUID]time.Time{}
	for _, g := range grants {
		got[g.tenant] = g.ends
	}
	want := map[uuid.UUID]time.Time{paid: *at(10 * day), trial: *at(5 * day), both: *at(20 * day), short: *at(10 * day)}
	if len(got) != len(want) {
		t.Fatalf("grants %v, want %v", got, want)
	}
	for id, end := range want {
		if !got[id].Equal(end) {
			t.Errorf("%s ends %v, want %v", id, got[id], end)
		}
	}
	if without != 2 {
		t.Errorf("without period %d, want 2 (lapsed, none)", without)
	}
}
