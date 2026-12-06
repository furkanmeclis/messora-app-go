//go:build integration

package app

import (
	"context"
	"math"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/google/googlefake"
)

// The stored Search Console and Analytics figures (docs/GOOGLE.md "Stored
// figures") against the fake Google.

// tables are the stored rows' count and sums, to compare two syncs.
func (h *harness) googleTables() string {
	h.t.Helper()
	var out string
	if err := h.owner.QueryRow(context.Background(), `SELECT
		(SELECT count(*) || '/' || coalesce(sum(clicks), 0) || '/' || coalesce(sum(impressions), 0) || '/' || round(coalesce(sum(position_sum), 0)::numeric, 3) FROM google_search_daily)
		|| ' ' ||
		(SELECT count(*) || '/' || coalesce(sum(users), 0) || '/' || coalesce(sum(sessions), 0) || '/' || round(coalesce(sum(session_seconds), 0)::numeric, 3) FROM google_analytics_daily)`).Scan(&out); err != nil {
		h.t.Fatal(err)
	}
	return out
}

func TestGoogleStoredFigures(t *testing.T) {
	h, admin, f, _ := googleHarness(t)
	ctx := context.Background()
	// Not connected: the job does nothing.
	if res, err := h.svc.google.DataTick(ctx); err != nil || len(res) != 0 {
		t.Fatalf("not connected: %+v %v", res, err)
	}
	h.connectGoogle(admin, f)
	r := h.admin(admin, "GET", "/google/sync", nil)
	h.expect(r, 200, "")
	if src := r.data()["sources"].([]any); len(src) != 2 || src[0].(map[string]any)["state"] != "queued" {
		t.Fatalf("before the first run: %s", r.raw)
	}

	// The first run stores the last days and backfills, part by part, until
	// nothing is due.
	ticks := 0
	for ; ticks < 20; ticks++ {
		res, err := h.svc.google.DataTick(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if len(res) == 0 {
			break
		}
	}
	if ticks == 0 || ticks == 20 {
		t.Fatalf("%d ticks", ticks)
	}
	r = h.admin(admin, "GET", "/google/sync", nil)
	h.expect(r, 200, "")
	created := time.Now().UTC().AddDate(0, 0, -40).Format("2006-01-02")
	pacific, err := time.LoadLocation("America/Los_Angeles")
	if err != nil {
		pacific = time.FixedZone("PST", -8*3600)
	}
	today := time.Now().In(pacific)
	for _, s := range r.data()["sources"].([]any) {
		src := s.(map[string]any)
		if src["state"] != "idle" || src["backfill_done"] != true || src["error"] != nil || src["last_success_at"] == nil {
			t.Fatalf("after the backfill: %v", src)
		}
		want := created
		if src["service"] == "search_console" {
			// Search Console keeps 16 months.
			want = time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, -16, 0).Format("2006-01-02")
		}
		if src["oldest_day"] != want {
			t.Fatalf("%s backfilled to %v, want %s", src["service"], src["oldest_day"], want)
		}
	}
	stored := h.googleTables()

	// Asked for: the last days again, nothing else; the same figures stay
	// the same (upserted, not added).
	search, batches := f.Calls("searchAnalytics"), f.Calls("batchRunReports")
	h.expect(h.admin(admin, "POST", "/google/sync", nil), 202, "")
	if h.audits("platform.google_sync_request", "") != 1 {
		t.Fatal("the request is not audited")
	}
	res, err := h.svc.google.DataTick(ctx)
	if err != nil || len(res) != 2 {
		t.Fatalf("requested run: %+v %v", res, err)
	}
	if n := f.Calls("searchAnalytics") - search; n != 10 {
		t.Fatalf("the re-fetch asked %d search reports, want one per grain", n)
	}
	if n := f.Calls("batchRunReports") - batches; n != 2 {
		t.Fatalf("the re-fetch asked %d Analytics batches", n)
	}
	if again := h.googleTables(); again != stored {
		t.Fatalf("a second sync changed the stored rows: %s → %s", stored, again)
	}
	if res, _ := h.svc.google.DataTick(ctx); len(res) != 0 {
		t.Fatalf("a run without a reason: %+v", res)
	}

	// The search report reads the store: Google is not asked.
	to := today.AddDate(0, 0, -1).Format("2006-01-02")
	from := today.AddDate(0, 0, -10).Format("2006-01-02")
	search = f.Calls("searchAnalytics")
	r = h.admin(admin, "GET", "/google/search?from="+from+"&to="+to, nil)
	h.expect(r, 200, "")
	if f.Calls("searchAnalytics") != search {
		t.Fatal("the stored report asked Google")
	}
	d := r.data()
	var clicks, impressions int64
	var posSum float64
	if err := h.owner.QueryRow(ctx, `SELECT sum(clicks), sum(impressions), sum(position_sum) FROM google_search_daily
		WHERE site = $1 AND grain = 'date' AND day BETWEEN $2 AND $3`, googlefake.Site, from, to).Scan(&clicks, &impressions, &posSum); err != nil {
		t.Fatal(err)
	}
	tot := d["totals"].(map[string]any)
	if d["source"] != "stored" || d["synced_at"] == nil || tot["clicks"] != float64(clicks) || tot["impressions"] != float64(impressions) ||
		math.Abs(tot["position"].(float64)-posSum/float64(impressions)) > 1e-9 || len(d["days"].([]any)) != 10 ||
		len(d["countries"].([]any)) != 2 || len(d["devices"].([]any)) != 2 || d["previous"].(map[string]any)["clicks"] == 0.0 {
		t.Fatalf("stored search: %s", r.raw)
	}
	if q := d["queries"].([]any); len(q) != 3 || !strings.Contains(string(r.raw), `"key":"messora"`) {
		t.Fatalf("queries: %v", q)
	}

	// A query's own history: its pages, countries and devices, the
	// position weighted by impressions.
	r = h.admin(admin, "GET", "/google/search/query?query=messora&from="+from+"&to="+to, nil)
	h.expect(r, 200, "")
	d = r.data()
	if err := h.owner.QueryRow(ctx, `SELECT sum(clicks), sum(impressions), sum(position_sum) FROM google_search_daily
		WHERE site = $1 AND grain = 'query' AND query = 'messora' AND day BETWEEN $2 AND $3`, googlefake.Site, from, to).Scan(&clicks, &impressions, &posSum); err != nil {
		t.Fatal(err)
	}
	tot = d["totals"].(map[string]any)
	if d["kind"] != "query" || tot["impressions"] != float64(impressions) || math.Abs(tot["position"].(float64)-posSum/float64(impressions)) > 1e-9 ||
		len(d["pages"].([]any)) != 2 || len(d["queries"].([]any)) != 0 || len(d["countries"].([]any)) != 2 || len(d["devices"].([]any)) != 2 ||
		len(d["days"].([]any)) != 10 || d["history_from"] == nil {
		t.Fatalf("query detail: %s", r.raw)
	}
	// The whole stored history, longer than Google is asked for.
	r = h.admin(admin, "GET", "/google/search/query?query=messora&from=2020-01-01&to="+to, nil)
	h.expect(r, 200, "")
	if len(r.data()["days"].([]any)) < 2000 {
		t.Fatalf("history: %d days", len(r.data()["days"].([]any)))
	}
	r = h.admin(admin, "GET", "/google/search/page?url="+url.QueryEscape("https://example.com/")+"&from="+from+"&to="+to, nil)
	h.expect(r, 200, "")
	if d := r.data(); d["kind"] != "page" || len(d["queries"].([]any)) != 3 || len(d["pages"].([]any)) != 0 || d["empty"] != false {
		t.Fatalf("page detail: %s", r.raw)
	}
	h.expect(h.admin(admin, "GET", "/google/search/page?url="+url.QueryEscape("https://other.test/"), nil), 422, "VALIDATION_ERROR")
	r = h.admin(admin, "GET", "/google/search/query?query=never+searched", nil)
	h.expect(r, 200, "")
	if r.data()["empty"] != true {
		t.Fatalf("unknown query: %s", r.raw)
	}

	// Analytics: the stored days and today's from Google, with the lists
	// only the store has.
	batches = f.Calls("batchRunReports")
	r = h.admin(admin, "GET", "/google/analytics", nil)
	h.expect(r, 200, "")
	d = r.data()
	if d["source"] != "stored" || d["visitors_summed"] != true || len(d["days"].([]any)) != 28 || d["empty"] != false ||
		len(d["channels"].([]any)) != 3 || len(d["landing_pages"].([]any)) != 2 || len(d["devices"].([]any)) != 2 ||
		len(d["campaigns"].([]any)) != 1 || d["time_zone"] != "Europe/Istanbul" {
		t.Fatalf("stored analytics: %s", r.raw)
	}
	if n := f.Calls("batchRunReports") - batches; n != 2 {
		t.Fatalf("today's figures took %d batches", n)
	}
	if days := d["days"].([]any); days[27].(map[string]any)["visitors"] == 0.0 || days[0].(map[string]any)["visitors"] == 0.0 {
		t.Fatalf("days: %v", days)
	}
	// A range before the property existed is stored too (empty), not asked.
	r = h.admin(admin, "GET", "/google/analytics?from=2024-01-01&to=2024-01-31", nil)
	h.expect(r, 200, "")
	if r.data()["source"] != "stored" || r.data()["empty"] != true {
		t.Fatalf("before the property: %s", r.raw)
	}

	// Another property starts its own backfill; a failure is shown and
	// tried again later.
	h.expect(h.admin(admin, "PATCH", "/google/settings", map[string]any{"ga4_property_id": "999"}), 200, "")
	if _, err := h.svc.google.DataTick(ctx); err != nil {
		t.Fatal(err)
	}
	r = h.admin(admin, "GET", "/google/sync", nil)
	for _, s := range r.data()["sources"].([]any) {
		src := s.(map[string]any)
		if src["service"] == "analytics" && (src["property"] != "999" || src["error"] == nil || src["oldest_day"] != nil) {
			t.Fatalf("other property: %v", src)
		}
	}
	if res, _ := h.svc.google.DataTick(ctx); len(res) != 0 {
		t.Fatalf("a failed run is tried again at once: %+v", res)
	}
}
