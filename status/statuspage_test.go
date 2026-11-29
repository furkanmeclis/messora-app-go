package statuspage

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

var now0 = time.Date(2026, 11, 28, 9, 0, 0, 0, time.UTC)

type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) now() time.Time      { c.mu.Lock(); defer c.mu.Unlock(); return c.t }
func (c *clock) add(d time.Duration) { c.mu.Lock(); c.t = c.t.Add(d); c.mu.Unlock() }

func components(state map[string]string) []Component {
	names := []struct{ k, tr, en string }{{"app", "Panel", "Panel"}, {"api", "API", "API"},
		{"webhooks", "Webhook'lar (Meta)", "Webhooks (Meta)"}, {"realtime", "Gerçek zamanlı", "Realtime"},
		{"email", "E-posta", "E-mail"}, {"website", "Web sitesi", "Website"}}
	var out []Component
	for _, n := range names {
		st := state[n.k]
		if st == "" {
			st = "operational"
		}
		out = append(out, Component{Key: n.k, Name: Localized{TR: n.tr, EN: n.en}, Status: st})
	}
	return out
}

func history(days int) History {
	h := History{Days: 90}
	for _, c := range components(nil) {
		u := Uptime{Key: c.Key, Name: c.Name}
		v := 99.95
		u.Uptime = &v
		for i := days - 1; i >= 0; i-- {
			d := now0.AddDate(0, 0, -i).Format("2006-01-02")
			p := 100.0
			st := "operational"
			if i == 3 && c.Key == "app" {
				p, st = 97.5, "partial_outage"
			}
			u.Days = append(u.Days, Day{Date: d, Status: st, Uptime: &p})
		}
		h.Components = append(h.Components, u)
	}
	return h
}

// fakeAPI serves the two documents; down makes it fail.
type fakeAPI struct {
	mu      sync.Mutex
	status  Status
	history History
	down    bool
	hits    int
	inm     []string
}

func (f *fakeAPI) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.hits++
	if f.down {
		http.Error(w, "boom", http.StatusBadGateway)
		return
	}
	var v any
	switch r.URL.Path {
	case "/api/v1/status":
		v = f.status
	case "/api/v1/status/history":
		v = f.history
	default:
		http.NotFound(w, r)
		return
	}
	f.inm = append(f.inm, r.Header.Get("If-None-Match"))
	b, _ := json.Marshal(v)
	etag := `"` + r.URL.Path + `"`
	if r.Header.Get("If-None-Match") == etag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Set("ETag", etag)
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(b)
}

func newPage(t *testing.T, api http.Handler, c *clock) (*Page, *httptest.Server) {
	t.Helper()
	srv := httptest.NewServer(api)
	t.Cleanup(srv.Close)
	p := New(Config{APIURL: srv.URL, AppURL: "https://app.messora.tech", SiteURL: "https://messora.tech", Now: c.now,
		Logger: slog.New(slog.NewTextHandler(io.Discard, nil))})
	web := httptest.NewServer(p.Handler())
	t.Cleanup(web.Close)
	return p, web
}

// reply is a response with its body already read and closed.
type reply struct {
	StatusCode int
	Header     http.Header
}

func get(t *testing.T, url string) (reply, string) {
	t.Helper()
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	return reply{StatusCode: res.StatusCode, Header: res.Header}, string(b)
}

func operational() Status {
	return Status{Status: "operational", UpdatedAt: now0, Components: components(nil), Incidents: []Incident{}, Maintenances: []Incident{}}
}

func TestOperationalPageTRAndEN(t *testing.T) {
	c := &clock{t: now0}
	api := &fakeAPI{status: operational(), history: history(90)}
	p, web := newPage(t, api, c)
	p.Refresh(context.Background())

	res, body := get(t, web.URL+"/")
	if res.StatusCode != 200 || !strings.Contains(body, "Tüm sistemler çalışıyor") {
		t.Fatalf("TR page %d: %s", res.StatusCode, body)
	}
	if n := strings.Count(body, `data-testid="component"`); n != 6 {
		t.Fatalf("components = %d", n)
	}
	if n := strings.Count(body, `<span class="bar `); n != 6*Bars {
		t.Fatalf("bars = %d", n)
	}
	if !strings.Contains(body, "Webhook&#39;lar (Meta)") || !strings.Contains(body, "%99,95") || !strings.Contains(body, "Son 90 günde olay yok.") {
		t.Fatalf("TR content missing: %s", body)
	}
	if !strings.Contains(body, `bar partial_outage`) {
		t.Fatal("the outage day is not coloured")
	}
	_, en := get(t, web.URL+"/en")
	if !strings.Contains(en, "All systems operational") || !strings.Contains(en, "99.95%") || !strings.Contains(en, `lang="en"`) {
		t.Fatalf("EN page: %s", en)
	}
	for _, h := range []string{"Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy"} {
		if res.Header.Get(h) == "" {
			t.Errorf("missing %s", h)
		}
	}
	if csp := res.Header.Get("Content-Security-Policy"); !strings.Contains(csp, "default-src 'none'") || !strings.Contains(csp, "frame-ancestors 'none'") {
		t.Errorf("CSP %q", csp)
	}
	if cc := res.Header.Get("Cache-Control"); cc != "public, max-age=30" {
		t.Errorf("Cache-Control %q", cc)
	}
	// The second refresh revalidates with the ETag.
	p.Refresh(context.Background())
	api.mu.Lock()
	last := api.inm[len(api.inm)-1]
	api.mu.Unlock()
	if last == "" {
		t.Error("refresh did not send If-None-Match")
	}
}

func TestDegradedPageWithIncidents(t *testing.T) {
	c := &clock{t: now0}
	st := Status{Status: "partial_outage", UpdatedAt: now0, Components: components(map[string]string{"webhooks": "partial_outage", "email": "degraded"})}
	st.Incidents = []Incident{{ID: "019a0000-0000-7000-8000-000000000001", Kind: "incident", Status: "identified", Impact: "partial_outage",
		Title: Localized{TR: "Webhook gecikmesi", EN: "Webhook delays"}, Components: []string{"webhooks"}, StartsAt: now0.Add(-time.Hour), UpdatedAt: now0,
		Updates: []IncidentUpdate{{Status: "identified", Body: Localized{TR: "Neden bulundu <b>", EN: "Cause found <b>"}, CreatedAt: now0}}}}
	end := now0.Add(26 * time.Hour)
	st.Maintenances = []Incident{{ID: "019a0000-0000-7000-8000-000000000002", Kind: "maintenance", Status: "scheduled", Impact: "maintenance",
		Title: Localized{TR: "Veritabanı bakımı", EN: "Database maintenance"}, Components: []string{"app", "api"}, StartsAt: now0.Add(24 * time.Hour), EndsAt: &end, UpdatedAt: now0}}
	h := history(10)
	resolved := now0.AddDate(0, 0, -5)
	h.Incidents = append([]Incident{st.Incidents[0]}, Incident{ID: "019a0000-0000-7000-8000-000000000003", Kind: "incident", Status: "resolved", Impact: "major_outage",
		Title: Localized{TR: "Panel erişilemedi", EN: "Panel unreachable"}, Components: []string{"app"}, StartsAt: resolved.Add(-time.Hour), ResolvedAt: &resolved, UpdatedAt: resolved})
	p, web := newPage(t, &fakeAPI{status: st, history: h}, c)
	p.Refresh(context.Background())
	_, body := get(t, web.URL+"/")
	for _, want := range []string{"Bazı hizmetlerde kesinti var", "Webhook gecikmesi", "Neden bulundu &lt;b&gt;", "Veritabanı bakımı", "Planlı bakımlar",
		"Panel erişilemedi", "Geçmiş olaylar", `data-status="partial_outage"`} {
		if !strings.Contains(body, want) {
			t.Errorf("missing %q", want)
		}
	}
	if strings.Contains(body, "Neden bulundu <b>") {
		t.Error("update body not escaped")
	}
	// The active incident is not repeated under past incidents.
	if n := strings.Count(body, "Webhook gecikmesi"); n != 1 {
		t.Errorf("active incident shown %d times", n)
	}
	// Fewer than 90 days of history still draws 90 bars.
	if n := strings.Count(body, `<span class="bar `); n != 6*Bars {
		t.Fatalf("bars = %d", n)
	}
	if !strings.Contains(body, "bar no_data") {
		t.Error("missing days are not padded")
	}

	// Atom feed.
	res, feed := get(t, web.URL+"/en/feed.atom")
	if ct := res.Header.Get("Content-Type"); !strings.HasPrefix(ct, "application/atom+xml") {
		t.Fatalf("feed content type %q", ct)
	}
	var f struct {
		XMLName xml.Name
		Title   string `xml:"title"`
		Entries []struct {
			ID      string `xml:"id"`
			Title   string `xml:"title"`
			Summary string `xml:"summary"`
		} `xml:"entry"`
	}
	if err := xml.Unmarshal([]byte(feed), &f); err != nil {
		t.Fatalf("feed is not XML: %v\n%s", err, feed)
	}
	if f.XMLName.Space != "http://www.w3.org/2005/Atom" || f.XMLName.Local != "feed" || len(f.Entries) != 3 {
		t.Fatalf("feed %+v", f)
	}
	if !strings.Contains(feed, "Cause found &lt;b&gt;") || !strings.HasPrefix(f.Entries[0].ID, "urn:uuid:") {
		t.Errorf("feed entries: %s", feed)
	}
}

func TestStaleAPIMarksAppAndAPIDown(t *testing.T) {
	c := &clock{t: now0}
	api := &fakeAPI{status: operational(), history: history(90)}
	p, web := newPage(t, api, c)
	p.Refresh(context.Background())
	api.mu.Lock()
	api.down = true
	api.mu.Unlock()

	c.add(time.Minute)
	p.Refresh(context.Background())
	if s := p.Snapshot(); s.Stale || s.Status.Status != "operational" {
		t.Fatalf("stale too early: %+v", s.Status.Status)
	}
	c.add(2 * time.Minute)
	p.Refresh(context.Background())
	s := p.Snapshot()
	if !s.Stale || s.Status.Status != "major_outage" {
		t.Fatalf("not stale: %v %s", s.Stale, s.Status.Status)
	}
	for _, comp := range s.Status.Components {
		want := "operational"
		if comp.Key == "app" || comp.Key == "api" {
			want = "major_outage"
		}
		if comp.Status != want {
			t.Errorf("%s = %s, want %s", comp.Key, comp.Status, want)
		}
	}
	res, body := get(t, web.URL+"/")
	if res.StatusCode != 200 || !strings.Contains(body, "güncellenemiyor") || !strings.Contains(body, "Büyük çaplı kesinti") {
		t.Fatalf("stale page %d: %s", res.StatusCode, body)
	}
	// Recovery: the next good refresh clears it.
	api.mu.Lock()
	api.down = false
	api.mu.Unlock()
	p.Refresh(context.Background())
	if s := p.Snapshot(); s.Stale || s.Status.Status != "operational" {
		t.Fatalf("still stale after recovery")
	}
}

func TestNoDataNeverFails(t *testing.T) {
	c := &clock{t: now0}
	api := &fakeAPI{down: true}
	p, web := newPage(t, api, c)
	p.Refresh(context.Background())
	for _, path := range []string{"/", "/en", "/feed.atom", "/en/feed.atom", "/healthz"} {
		res, body := get(t, web.URL+path)
		if res.StatusCode != 200 {
			t.Errorf("%s: %d %s", path, res.StatusCode, body)
		}
	}
	_, body := get(t, web.URL+"/")
	if !strings.Contains(body, "kontrol ediliyor") {
		t.Errorf("checking page: %s", body)
	}
	if res, _ := get(t, web.URL+"/status.json"); res.StatusCode != http.StatusServiceUnavailable {
		t.Errorf("status.json without data: %d", res.StatusCode)
	}
	if res, _ := get(t, web.URL+"/nope"); res.StatusCode != 404 {
		t.Errorf("unknown path: %d", res.StatusCode)
	}
}

func TestStatusJSONPassthrough(t *testing.T) {
	c := &clock{t: now0}
	p, web := newPage(t, &fakeAPI{status: operational(), history: history(1)}, c)
	p.Refresh(context.Background())
	res, body := get(t, web.URL+"/status.json")
	if res.StatusCode != 200 || res.Header.Get("Access-Control-Allow-Origin") != "*" {
		t.Fatalf("%d %v", res.StatusCode, res.Header)
	}
	var s Status
	if err := json.Unmarshal([]byte(body), &s); err != nil || len(s.Components) != 6 {
		t.Fatalf("%v %s", err, body)
	}
}

func TestRunServesAndStops(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		done <- Run(ctx, Config{Addr: "127.0.0.1:0", APIURL: "http://127.0.0.1:1", Logger: slog.New(slog.NewTextHandler(io.Discard, nil))})
	}()
	time.Sleep(100 * time.Millisecond)
	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Run did not stop")
	}
}

func TestConfigFromEnv(t *testing.T) {
	t.Setenv("STATUS_ADDR", ":9999")
	t.Setenv("STATUS_API_URL", "http://api:8080/")
	c := ConfigFromEnv().withDefaults()
	if c.Addr != ":9999" || c.APIURL != "http://api:8080" || c.StaleAfter != 2*time.Minute || c.Title != "Messora" {
		t.Fatalf("%+v", c)
	}
}
