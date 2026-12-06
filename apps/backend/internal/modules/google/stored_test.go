package google

import (
	"context"
	"encoding/json"
	"math"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/google/googlefake"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
)

func dt(s string) time.Time {
	v, err := time.Parse(dateLayout, s)
	if err != nil {
		panic(err)
	}
	return v
}

func TestSearchFactsWeighPositions(t *testing.T) {
	g := searchGrain{"query_country", []string{"query", "country"}}
	rows := []googleapi.SearchRow{
		{Keys: []string{"2026-12-01", "messora", "TUR"}, Clicks: 3, Impressions: 10, Position: 2},
		{Keys: []string{"2026-12-01", "messora", "DEU"}, Clicks: 1, Impressions: 30, Position: 6},
		{Keys: []string{"2026-12-02", "messora", "TUR"}, Clicks: 0, Impressions: 60, Position: 11},
		{Keys: []string{"not a day", "x", "tur"}, Clicks: 1, Impressions: 1, Position: 1},
		{Keys: []string{"2026-12-02", "too few keys"}, Clicks: 1, Impressions: 1, Position: 1},
	}
	facts := searchFacts(g, rows)
	if len(facts) != 3 || facts[0].country != "tur" || facts[0].query != "messora" || facts[0].page != "" {
		t.Fatalf("facts: %+v", facts)
	}
	var all searchSum
	for _, f := range facts {
		all.add(f.searchSum)
	}
	// Google's average is weighted by impressions: (2·10 + 6·30 + 11·60) / 100.
	r := all.row("")
	if r.Clicks != 4 || r.Impressions != 100 || math.Abs(r.Position-8.6) > 1e-9 || math.Abs(r.Ctr-0.04) > 1e-9 {
		t.Fatalf("summed: %+v", r)
	}
	// A plain mean of the rows' positions would be wrong.
	if math.Abs(r.Position-(2+6+11)/3.0) < 0.5 {
		t.Fatal("the position is not weighted")
	}
	if z := (searchSum{}).row("x"); z.Position != 0 || z.Ctr != 0 {
		t.Fatalf("no impressions: %+v", z)
	}

	// Names cut to the stored length can meet; such rows are added up.
	long := strings.Repeat("ğ", maxQueryBytes) // two bytes each
	facts = searchFacts(searchGrain{"query", []string{"query"}}, []googleapi.SearchRow{
		{Keys: []string{"2026-12-01", long + "a"}, Clicks: 1, Impressions: 2, Position: 1},
		{Keys: []string{"2026-12-01", long + "b"}, Clicks: 2, Impressions: 2, Position: 3},
	})
	if len(facts) != 1 || len(facts[0].query) > maxQueryBytes || facts[0].clicks != 3 || facts[0].row("").Position != 2 {
		t.Fatalf("clipped: %d rows, %d bytes, %+v", len(facts), len(facts[0].query), facts[0].searchSum)
	}
	if clipBytes("ağ", 2) != "a" || clipBytes("ağ", 3) != "ağ" {
		t.Fatal("clipBytes splits a character")
	}
}

func TestSearchGrains(t *testing.T) {
	seen := map[string]bool{}
	for _, g := range searchGrains {
		if seen[g.key] {
			t.Fatalf("grain %s twice", g.key)
		}
		seen[g.key] = true
		if want := strings.Join(g.dims, "_"); g.key != want && !(g.key == "date" && want == "") {
			t.Errorf("grain %s has dimensions %v", g.key, g.dims)
		}
	}
	// The detail pages read these.
	for _, k := range []string{"date", "query", "page", "query_page", "query_country", "query_device", "page_country", "page_device"} {
		if !seen[k] {
			t.Errorf("grain %s is not stored", k)
		}
	}
}

func TestAnalyticsFactsAndSums(t *testing.T) {
	rep := gaReports[0] // totals
	// Google's answer.
	raw := report(t, `{"rows":[
		{"dimensionValues":[{"value":"20261201"}],"metricValues":[{"value":"10"},{"value":"4"},{"value":"10"},{"value":"5"},{"value":"30"},{"value":"90"},{"value":"2"},{"value":"60"}]},
		{"dimensionValues":[{"value":"20261202"}],"metricValues":[{"value":"20"},{"value":"8"},{"value":"30"},{"value":"24"},{"value":"70"},{"value":"200"},{"value":"1"},{"value":"120"}]}
	]}`)
	facts := gaFacts(rep, raw)
	if len(facts) != 2 || facts[1].day != dt("2026-12-02") || facts[1].seconds != 3600 {
		t.Fatalf("facts: %+v", facts)
	}
	var sum gaSum
	for _, f := range facts {
		sum.add(f.gaSum)
	}
	tot := sum.totals()
	// The averages are weighted by sessions: (60·10 + 120·30) / 40 and 29 / 40.
	if tot.Visitors != 30 || tot.Sessions != 40 || tot.PageViews != 100 || tot.AverageSessionSeconds != 105 || tot.EngagementRate != 29.0/40 || tot.KeyEvents != 3 {
		t.Fatalf("totals: %+v", tot)
	}
	if !(gaSum{}).empty() || sum.empty() || (gaSum{}).totals().AverageSessionSeconds != 0 {
		t.Fatal("empty")
	}

	l := gaList{}
	l.add("b", gaSum{sessions: 5})
	l.add("a", gaSum{sessions: 5})
	l.add("c", gaSum{sessions: 9})
	l.add("b", gaSum{sessions: 1})
	if top := l.top(2, nil); len(top) != 2 || top[0] != "c" || top[1] != "b" {
		t.Fatalf("top: %v", top)
	}
	if ch := l.channels(5, []string{"c"}); len(ch) != 2 || ch[0].Name != "b" || ch[0].Sessions != 6 {
		t.Fatalf("channels: %+v", ch)
	}
}

func report(t *testing.T, raw string) googleapi.Report {
	t.Helper()
	var r googleapi.Report
	if err := json.Unmarshal([]byte(raw), &r); err != nil {
		t.Fatal(err)
	}
	return r
}

func TestRunParts(t *testing.T) {
	last := dt("2026-12-10")
	// The first run: the last days, then the backfill, newest first, to
	// its end.
	c := coverage{backfillTo: ptr(dt("2026-11-01"))}
	p, ok := c.next(last, 5, 14, true)
	if !ok || p.kind != partRecent || p.key() != "2026-12-06/2026-12-10" {
		t.Fatalf("first: %+v %v", p, ok)
	}
	c.apply(p)
	var backfill []string
	for {
		p, ok := c.next(last, 5, 14, false)
		if !ok {
			break
		}
		if p.kind != partBackfill {
			t.Fatalf("kind %v", p.kind)
		}
		backfill = append(backfill, p.key())
		c.apply(p)
	}
	if strings.Join(backfill, " ") != "2026-11-22/2026-12-05 2026-11-08/2026-11-21 2026-11-01/2026-11-07" || !c.done || c.oldest.Format(dateLayout) != "2026-11-01" {
		t.Fatalf("backfill: %v done %v", backfill, c.done)
	}

	// The nightly run fetches the same last days again; a stored newer
	// day is not lost.
	p, _ = c.next(last.AddDate(0, 0, 1), 5, 14, true)
	if p.key() != "2026-12-07/2026-12-11" {
		t.Fatalf("next night: %s", p.key())
	}

	// After a pause the missed days come first, a part at a time; the last
	// days are done only when the part reaches the last day.
	c = coverage{oldest: ptr(dt("2026-01-01")), newest: ptr(dt("2026-11-01")), backfillTo: ptr(dt("2026-01-01")), done: true}
	p, _ = c.next(last, 5, 14, true)
	if p.key() != "2026-11-02/2026-11-15" || !p.to.Before(last) {
		t.Fatalf("catch-up: %s", p.key())
	}
	c.apply(p)
	if *c.oldest != dt("2026-01-01") || *c.newest != dt("2026-11-15") {
		t.Fatalf("after catch-up: %v %v", c.oldest, c.newest)
	}

	// A run that stopped goes on where the stored state says.
	c = coverage{oldest: ptr(dt("2026-11-08")), newest: ptr(last), backfillTo: ptr(dt("2026-11-01"))}
	if p, ok := c.next(last, 5, 14, false); !ok || p.key() != "2026-11-01/2026-11-07" {
		t.Fatalf("resume: %s %v", p.key(), ok)
	}

	// A property younger than the window; one created after the last day.
	c = coverage{backfillTo: ptr(dt("2026-12-09"))}
	if p, _ := c.next(last, 4, 31, true); p.key() != "2026-12-09/2026-12-10" {
		t.Fatalf("young: %s", p.key())
	}
	c = coverage{backfillTo: ptr(dt("2026-12-11"))}
	if _, ok := c.next(last, 4, 31, true); ok {
		t.Fatal("a part before the property existed")
	}

	// Without a backfill end the parts go on (the run ends them at a part
	// without data).
	c = coverage{oldest: ptr(dt("2026-12-01")), newest: ptr(last)}
	if p, ok := c.next(last, 4, 31, false); !ok || p.key() != "2026-10-31/2026-11-30" {
		t.Fatalf("open backfill: %s", p.key())
	}
}

func TestCovers(t *testing.T) {
	r := span{dt("2026-11-01"), dt("2026-11-28")}
	if (coverage{}).covers(r) {
		t.Fatal("nothing stored")
	}
	c := coverage{oldest: ptr(dt("2026-11-10")), newest: ptr(dt("2026-12-01"))}
	if c.covers(r) || !c.covers(span{dt("2026-11-10"), dt("2026-12-05")}) {
		t.Fatal("partly stored")
	}
	c.done = true
	if !c.covers(r) {
		t.Fatal("the days before a finished backfill have no figures")
	}
	// The day after the newest stored one is not final.
	if v := incompleteOf(nil, c, span{dt("2026-11-20"), dt("2026-12-03")}); v == nil || v.Format(dateLayout) != "2026-12-02" {
		t.Fatalf("incomplete: %v", v)
	}
	if v := incompleteOf(ptr(dt("2026-11-29")), c, span{dt("2026-11-01"), dt("2026-11-20")}); v != nil {
		t.Fatalf("incomplete after the range: %v", v)
	}
	if v := incompleteOf(ptr(dt("2026-10-29")), c, span{dt("2026-11-01"), dt("2026-11-20")}); v == nil || v.Format(dateLayout) != "2026-11-01" {
		t.Fatalf("incomplete before the range: %v", v)
	}
}

func TestSyncClock(t *testing.T) {
	at := time.Date(2026, 12, 5, 23, 59, 0, 0, time.UTC)
	if n := nextNight(at); !n.Equal(time.Date(2026, 12, 6, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("night: %v", n)
	}
	if n := nextNight(at.Add(2 * time.Minute)); !n.Equal(time.Date(2026, 12, 7, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("night after midnight: %v", n)
	}
	// Google's quota day starts at midnight in California (08:00 UTC in
	// winter).
	if q := nextQuotaDay(at); !q.Equal(time.Date(2026, 12, 6, 8, 0, 0, 0, time.UTC)) {
		t.Fatalf("quota day: %v", q)
	}
}

// Long answers are read page by page, and every call is counted.
func TestFetchPages(t *testing.T) {
	f := googlefake.New()
	srv := httptest.NewServer(f)
	defer srv.Close()
	acc, _ := googleapi.ParseServiceAccount(f.ServiceAccount())
	cl := googleapi.New(acc, googleapi.At(srv.URL), srv.Client())
	ctx := context.Background()
	defer func(a int, b int64) { searchPageRows, reportPageRows = a, b }(searchPageRows, reportPageRows)
	searchPageRows, reportPageRows = 7, 4

	calls := 0
	take := func(context.Context) error { calls++; return nil }
	r := span{dt("2026-12-01"), dt("2026-12-03")}
	rows, incomplete, err := fetchSearchGrain(ctx, cl, googlefake.Site, searchGrain{"query_page", []string{"query", "page"}}, r, take)
	// Three days, three queries by two pages.
	if err != nil || len(rows) != 18 || calls != 3 || incomplete != "2026-12-02" {
		t.Fatalf("search: %d rows, %d calls, %q, %v", len(rows), calls, incomplete, err)
	}
	seen := map[string]bool{}
	for _, x := range rows {
		seen[strings.Join(x.Keys, "|")] = true
	}
	if len(seen) != 18 {
		t.Fatalf("pages overlap: %d distinct", len(seen))
	}

	calls = 0
	got, err := fetchAnalytics(ctx, cl, googlefake.Property, r, take)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.rows["totals"]) != 3 || len(got.rows["source"]) != 9 || len(got.rows["page"]) != 9 || got.timeZone != "Europe/Istanbul" {
		t.Fatalf("analytics: %d totals, %d sources, %d pages", len(got.rows["totals"]), len(got.rows["source"]), len(got.rows["page"]))
	}
	// Two batches, then the further pages of the reports longer than four
	// rows: two more for the four of 9 rows, one for the four of 6.
	if calls != 14 {
		t.Fatalf("%d calls", calls)
	}
	// The same day has the same figures in any range (the re-fetch
	// overwrites with equal values).
	again, _ := fetchAnalytics(ctx, cl, googlefake.Property, span{dt("2026-12-02"), dt("2026-12-02")}, nil)
	if again.rows["totals"][0].gaSum != got.rows["totals"][1].gaSum {
		t.Fatalf("the day differs: %+v %+v", again.rows["totals"][0], got.rows["totals"][1])
	}
}
