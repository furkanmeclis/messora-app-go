package statuspage

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"reflect"
	"regexp"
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
	if !strings.Contains(body, "Webhook&#39;lar (Meta)") || !strings.Contains(body, "%99,95") || !strings.Contains(body, "Son 90 günde yayımlanan bir olay yok.") {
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
	// The JSON says the same as the page.
	_, raw := get(t, web.URL+"/status.json")
	var js Status
	if err := json.Unmarshal([]byte(raw), &js); err != nil || js.Status != "major_outage" || js.Components[0].Status != "major_outage" || js.Components[5].Status != "operational" {
		t.Fatalf("stale status.json: %v %s", err, raw)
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
	paths := []string{"/healthz"}
	for _, l := range Langs {
		paths = append(paths, pathOf(l), feedPath(l))
	}
	for _, path := range paths {
		res, body := get(t, web.URL+path)
		if res.StatusCode != 200 {
			t.Errorf("%s: %d %s", path, res.StatusCode, body)
		}
	}
	_, body := get(t, web.URL+"/")
	if !strings.Contains(body, "kontrol ediliyor") {
		t.Errorf("checking page: %s", body)
	}
	// Without an answer for a while the page stops promising one.
	c.add(3 * time.Minute)
	if _, body = get(t, web.URL+"/en"); !strings.Contains(body, "The status cannot be read") || !strings.Contains(body, `data-status="checking"`) {
		t.Errorf("unavailable page: %s", body)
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

// Every language has every text, and nothing of another language.
func TestTextsAreComplete(t *testing.T) {
	en := reflect.ValueOf(textsFor("en"))
	for _, l := range Langs {
		tx := textsFor(l)
		v := reflect.ValueOf(tx)
		for i := range v.NumField() {
			f := v.Type().Field(i)
			switch f.Type.Kind() {
			case reflect.String:
				if v.Field(i).String() == "" && f.Name != "OtherLanguage" {
					t.Errorf("%s: %s is empty", l, f.Name)
				}
			case reflect.Map:
				if f.Name == "names" {
					continue
				}
				for _, k := range en.Field(i).MapKeys() {
					if e := v.Field(i).MapIndex(k); !e.IsValid() || e.String() == "" {
						t.Errorf("%s: %s[%s] is missing", l, f.Name, k)
					}
				}
			}
		}
		if len(tx.months) != 12 {
			t.Errorf("%s: %d months", l, len(tx.months))
		}
		if n := len([]rune(tx.Description)); n < 70 || n > 160 {
			t.Errorf("%s: description of %d characters", l, n)
		}
		if l == "tr" || l == "en" {
			continue // named by the API
		}
		if tx.OtherLanguage == "" {
			t.Errorf("%s: OtherLanguage is empty", l)
		}
		for _, c := range components(nil) {
			if tx.names[c.Key] == "" {
				t.Errorf("%s: no name for %s", l, c.Key)
			}
		}
	}
}

func TestLocalFormats(t *testing.T) {
	d := time.Date(2026, 12, 1, 9, 5, 0, 0, time.UTC)
	end := d.Add(2 * time.Hour)
	for l, want := range map[string][2]string{
		"tr": {"1 Aralık 2026", "%99,95"}, "en": {"1 December 2026", "99.95%"}, "de": {"1. Dezember 2026", "99,95\u00a0%"},
		"fr": {"1er décembre 2026", "99,95\u202f%"}, "it": {"1 dicembre 2026", "99,95%"}, "es": {"1 de diciembre de 2026", "99,95\u00a0%"},
	} {
		tx := textsFor(l)
		if got := tx.formatDate(d); got != want[0] {
			t.Errorf("%s date %q", l, got)
		}
		if got := tx.percent(99.95); got != want[1] {
			t.Errorf("%s percent %q", l, got)
		}
	}
	en := textsFor("en")
	if got := en.percent(99.996); got != "99.99%" {
		t.Errorf("rounded up: %s", got)
	}
	if got := en.percent(100); got != "100%" {
		t.Errorf("full: %s", got)
	}
	if got := en.formatRange(d, &end); got != "1 December 2026, 12:05–14:05\u00a0(UTC+3)" {
		t.Errorf("range %q", got)
	}
}

// The languages without incident texts of their own show the English ones,
// marked as English; the services have names in every language.
func TestOtherLanguages(t *testing.T) {
	c := &clock{t: now0}
	st := operational()
	st.Components = append(st.Components, Component{Key: "new", Name: Localized{TR: "Yeni", EN: "New thing"}, Status: "degraded"})
	st.Status = "degraded"
	st.Incidents = []Incident{{ID: "019a0000-0000-7000-8000-000000000001", Kind: "incident", Status: "identified", Impact: "degraded",
		Title: Localized{TR: "Gecikme", EN: "Delays"}, Components: []string{"email"}, StartsAt: now0, UpdatedAt: now0,
		Updates: []IncidentUpdate{{Status: "identified", Body: Localized{TR: "Neden bulundu", EN: "Cause found"}, CreatedAt: now0}}}}
	p, web := newPage(t, &fakeAPI{status: st, history: history(29)}, c)
	p.Refresh(context.Background())
	_, de := get(t, web.URL+"/de")
	for _, want := range []string{`<html lang="de">`, "Echtzeit-Updates", `<h3 lang="en">New thing</h3>`, `<h3 lang="en">Delays</h3>`, `<p lang="en">Cause found</p>`,
		"Ursache gefunden", "Messbeginn: 31. Oktober 2026", "https://messora.tech/de/contact", "https://messora.tech/de/status", "https://app.messora.tech/login?lang=de"} {
		if !strings.Contains(de, want) {
			t.Errorf("de: missing %q", want)
		}
	}
	if strings.Contains(de, "Gecikme") {
		t.Error("de shows the Turkish text")
	}
	if _, tr := get(t, web.URL+"/"); !strings.Contains(tr, "<h3>Gecikme</h3>") {
		t.Error("tr marks its own language")
	}
	_, feed := get(t, web.URL+"/de/feed.atom")
	if !strings.Contains(feed, `<entry xml:lang="en">`) || !strings.Contains(feed, "[Identified] Delays") || !strings.Contains(feed, "Systemstatus") {
		t.Errorf("de feed: %s", feed)
	}
}

func TestSearchEngines(t *testing.T) {
	c := &clock{t: now0}
	p, web := newPage(t, &fakeAPI{status: operational(), history: history(90)}, c)
	p.cfg.PublicURL = "https://status.example.com"
	p.Refresh(context.Background())
	seen := map[string]string{}
	for _, l := range Langs {
		res, body := get(t, web.URL+pathOf(l))
		if res.Header.Get("Content-Language") != l {
			t.Errorf("%s: Content-Language %q", l, res.Header.Get("Content-Language"))
		}
		tx := textsFor(l)
		want := []string{`<link rel="canonical" href="https://status.example.com` + pathOf(l) + `">`, `hreflang="x-default" href="https://status.example.com/"`,
			`<meta property="og:locale" content="` + tx.OGLocale + `">`, `<meta name="description"`, `href="` + feedPath(l) + `"`}
		for _, o := range Langs {
			want = append(want, `<link rel="alternate" hreflang="`+o+`" href="https://status.example.com`+pathOf(o)+`">`, textsFor(o).Name+"</a>")
		}
		for _, w := range want {
			if !strings.Contains(body, w) {
				t.Errorf("%s: missing %s", l, w)
			}
		}
		if strings.Contains(body, "noindex") {
			t.Errorf("%s: noindex", l)
		}
		if o := seen[tx.SearchTitle]; o != "" {
			t.Errorf("%s and %s share a title", l, o)
		}
		seen[tx.SearchTitle] = l
	}
	res, robots := get(t, web.URL+"/robots.txt")
	if res.StatusCode != 200 || !strings.Contains(robots, "Sitemap: https://status.example.com/sitemap.xml") || strings.Contains(robots, "Disallow") {
		t.Errorf("robots.txt %d %s", res.StatusCode, robots)
	}
	_, raw := get(t, web.URL+"/sitemap.xml")
	var m struct {
		URLs []struct {
			Loc   string `xml:"loc"`
			Links []struct {
				Lang string `xml:"hreflang,attr"`
			} `xml:"http://www.w3.org/1999/xhtml link"`
		} `xml:"url"`
	}
	if err := xml.Unmarshal([]byte(raw), &m); err != nil || len(m.URLs) != 6 || m.URLs[2].Loc != "https://status.example.com/de" || len(m.URLs[2].Links) != 7 {
		t.Errorf("sitemap: %v %s", err, raw)
	}
}

func TestAssets(t *testing.T) {
	_, web := newPage(t, &fakeAPI{down: true}, &clock{t: now0})
	res, page := get(t, web.URL+"/")
	if csp := res.Header.Get("Content-Security-Policy"); !strings.Contains(csp, "font-src 'self'") || strings.Contains(csp, "script-src") {
		t.Errorf("CSP %q", csp)
	}
	if strings.Contains(page, "<script") {
		t.Error("the page has a script")
	}
	files := regexp.MustCompile(`/fonts/[a-z0-9-]+\.woff2`).FindAllString(page, -1)
	if len(files) < 6 {
		t.Fatalf("fonts: %v", files)
	}
	for _, f := range files {
		if res, body := get(t, web.URL+f); res.StatusCode != 200 || res.Header.Get("Content-Type") != "font/woff2" || !strings.HasPrefix(body, "wOF2") {
			t.Errorf("%s: %d %s", f, res.StatusCode, res.Header.Get("Content-Type"))
		}
	}
	if res, _ := get(t, web.URL+"/favicon.svg"); res.StatusCode != 200 || res.Header.Get("Content-Type") != "image/svg+xml" {
		t.Errorf("favicon: %d", res.StatusCode)
	}
	if res, _ := get(t, web.URL+"/fonts/nope.woff2"); res.StatusCode != 404 {
		t.Errorf("unknown font: %d", res.StatusCode)
	}
	if res, _ := get(t, web.URL+"/de/"); res.StatusCode != 200 { // follows the redirect
		t.Errorf("/de/: %d", res.StatusCode)
	}
}
