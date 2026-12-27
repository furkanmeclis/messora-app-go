package statuspage

import (
	"bytes"
	"cmp"
	"embed"
	"encoding/json"
	"encoding/xml"
	"html/template"
	"net/http"
	"strconv"
	"strings"
	"time"
)

//go:embed page.html
var pageHTML string

//go:embed style.css
var styleCSS string

//go:embed favicon.svg
var favicon []byte

// fonts are the website's own typefaces (apps/website/public/fonts), served
// from this origin.
//
//go:embed fonts/*.woff2
var fonts embed.FS

var pageTmpl = template.Must(template.New("page").Funcs(template.FuncMap{
	"css":  func() template.CSS { return template.CSS(styleCSS) }, //nolint:gosec // our own embedded file
	"args": func(v ...any) []any { return v },
}).Parse(pageHTML))

// Bars is how many days the uptime bars cover.
const Bars = 90

// securityHeaders are sent with every response.
func securityHeaders(h http.Header) {
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Cross-Origin-Opener-Policy", "same-origin")
}

// Handler serves the page and the feed in every language, /status.json,
// /healthz and what search engines and browsers ask for.
func (p *Page) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write([]byte("ok\n"))
	})
	for _, lang := range Langs {
		path := pathOf(lang)
		page := func(w http.ResponseWriter, r *http.Request) { p.servePage(w, r, lang) }
		if path == "/" {
			mux.HandleFunc("GET /{$}", page)
		} else {
			mux.HandleFunc("GET "+path, page)
			mux.HandleFunc("GET "+path+"/{$}", func(w http.ResponseWriter, r *http.Request) {
				http.Redirect(w, r, path, http.StatusMovedPermanently)
			})
		}
		mux.HandleFunc("GET "+feedPath(lang), func(w http.ResponseWriter, r *http.Request) { p.serveFeed(w, r, lang) })
	}
	mux.HandleFunc("GET /status.json", p.serveJSON)
	mux.HandleFunc("GET /robots.txt", p.serveRobots)
	mux.HandleFunc("GET /sitemap.xml", p.serveSitemap)
	mux.HandleFunc("GET /favicon.svg", func(w http.ResponseWriter, _ *http.Request) {
		serveAsset(w, "image/svg+xml", "public, max-age=86400", favicon)
	})
	mux.HandleFunc("GET /fonts/{name}", func(w http.ResponseWriter, r *http.Request) {
		b, err := fonts.ReadFile("fonts/" + r.PathValue("name"))
		if err != nil {
			notFound(w, r)
			return
		}
		serveAsset(w, "font/woff2", "public, max-age=31536000, immutable", b)
	})
	mux.HandleFunc("/", notFound)
	return mux
}

func notFound(w http.ResponseWriter, _ *http.Request) {
	securityHeaders(w.Header())
	http.Error(w, "Not found", http.StatusNotFound)
}

func serveAsset(w http.ResponseWriter, contentType, cache string, b []byte) {
	h := w.Header()
	securityHeaders(h)
	h.Set("Content-Type", contentType)
	h.Set("Cache-Control", cache)
	h.Set("Content-Length", strconv.Itoa(len(b)))
	_, _ = w.Write(b) //nolint:gosec // plain text, XML, SVG or fonts with their own type and nosniff, never HTML
}

// baseURL is the page's own address without a trailing slash:
// STATUS_PUBLIC_URL, else the address of the request.
func (p *Page) baseURL(r *http.Request) string {
	if p.cfg.PublicURL != "" {
		return p.cfg.PublicURL
	}
	scheme := "https"
	if r.TLS == nil && strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "http") {
		scheme = "http"
	}
	return scheme + "://" + cmp.Or(r.Host, "localhost")
}

// serveJSON passes the API's document on. While the API cannot be reached it
// says what the page says: the panel and the API are down.
func (p *Page) serveJSON(w http.ResponseWriter, r *http.Request) {
	p.mu.RLock()
	raw := p.status.raw
	p.mu.RUnlock()
	if s := p.Snapshot(); s.Stale && s.HasStatus {
		if b, err := json.Marshal(s.Status); err != nil {
			p.cfg.Logger.ErrorContext(r.Context(), "encode the stale status", "err", err)
		} else {
			raw = b
		}
	}
	h := w.Header()
	securityHeaders(h)
	h.Set("Access-Control-Allow-Origin", "*")
	h.Set("Cache-Control", "public, max-age=30")
	h.Set("Content-Type", "application/json; charset=utf-8")
	if raw == nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		_, _ = w.Write([]byte(`{"error":{"code":"UNAVAILABLE","message":"Status not loaded yet"}}` + "\n"))
		return
	}
	_, _ = w.Write(raw)
}

func (p *Page) serveRobots(w http.ResponseWriter, r *http.Request) {
	body := "User-agent: *\nAllow: /\n\nSitemap: " + p.baseURL(r) + "/sitemap.xml\n"
	serveAsset(w, "text/plain; charset=utf-8", "public, max-age=3600", []byte(body))
}

type sitemapLink struct {
	Rel  string `xml:"rel,attr"`
	Lang string `xml:"hreflang,attr"`
	Href string `xml:"href,attr"`
}

type sitemapURL struct {
	Loc   string        `xml:"loc"`
	Links []sitemapLink `xml:"xhtml:link"`
}

type sitemap struct {
	XMLName xml.Name     `xml:"http://www.sitemaps.org/schemas/sitemap/0.9 urlset"`
	XHTML   string       `xml:"xmlns:xhtml,attr"`
	URLs    []sitemapURL `xml:"url"`
}

func (p *Page) serveSitemap(w http.ResponseWriter, r *http.Request) {
	base := p.baseURL(r)
	m := sitemap{XHTML: "http://www.w3.org/1999/xhtml"}
	var links []sitemapLink
	for _, a := range alternates(base) {
		links = append(links, sitemapLink{Rel: "alternate", Lang: a.Lang, Href: a.Href})
	}
	for _, lang := range Langs {
		m.URLs = append(m.URLs, sitemapURL{Loc: base + pathOf(lang), Links: links})
	}
	out, err := xml.MarshalIndent(m, "", "  ")
	if err != nil {
		http.Error(w, "sitemap unavailable", http.StatusInternalServerError)
		return
	}
	serveAsset(w, "application/xml; charset=utf-8", "public, max-age=3600", append([]byte(xml.Header), out...))
}

func (p *Page) servePage(w http.ResponseWriter, r *http.Request, lang string) {
	view := p.view(lang, p.baseURL(r))
	var buf bytes.Buffer
	if err := pageTmpl.Execute(&buf, view); err != nil {
		p.cfg.Logger.ErrorContext(r.Context(), "render status page", "err", err)
		buf.Reset()
		buf.WriteString("<!doctype html><title>Messora</title><p>" + template.HTMLEscapeString(view.T.Checking) + "</p>")
	}
	h := w.Header()
	securityHeaders(h)
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Cache-Control", "public, max-age=30")
	h.Set("Content-Language", lang)
	h.Set("Content-Length", strconv.Itoa(buf.Len()))
	_, _ = w.Write(buf.Bytes())
}

// ── View model ──────────────────────────────────────────────────────────

// alternate is the page in one language, as hreflang names it.
type alternate struct{ Lang, Href string }

// alternates are the page's addresses in every language, with x-default (the
// Turkish page, as on the website).
func alternates(base string) []alternate {
	out := make([]alternate, 0, len(Langs)+1)
	for _, l := range Langs {
		out = append(out, alternate{l, base + pathOf(l)})
	}
	return append(out, alternate{"x-default", base + pathOf("tr")})
}

type langLink struct {
	Lang, Name, Href string
	Current          bool
}

type barView struct{ Status, Title string }

type componentView struct {
	Key, Status, StatusText string
	Name                    phrase
	Uptime                  string
	// Summary says in words what the bars show by height and colour.
	Summary string
	Bars    []barView
	// Notable are the days that were not normal, newest first.
	Notable []string
}

type timeView struct{ Text, ISO string }

type updateView struct {
	Status string
	Body   phrase
	At     timeView
}

type incidentView struct {
	Title                    phrase
	Impact, ImpactText       string
	Status, When, Components string
	Updates                  []updateView
	// Open incidents show their timeline; past ones fold it.
	Open bool
}

type dayView struct {
	Date      string
	Incidents []incidentView
}

// axisView labels the bars: from DaysAgo over the day the measuring began to
// today. Before and Since are the days on each side of that day.
type axisView struct {
	Before, Since int
	Start         string
}

type pageView struct {
	T                            texts
	Lang, Title, Self            string
	Canonical, FeedHref, OGImage string
	Alternates                   []alternate
	Langs                        []langLink
	Refresh                      int
	Loaded, Stale, HasHistory    bool
	Overall, OverallText, Note   string
	Affected                     string
	CheckedLabel                 string
	Checked                      timeView
	Components                   []componentView
	Axis                         axisView
	MeasuredSince                string
	Legend                       []barView
	Active, Maintenances         []incidentView
	Past                         []dayView
	Foreign                      bool
	AppURL, AboutURL, ContactURL string
	Year                         int
}

func (p *Page) view(lang, base string) pageView {
	t := textsFor(lang)
	s := p.Snapshot()
	v := pageView{
		T: t, Lang: lang, Title: p.cfg.Title, Self: pathOf(lang), Canonical: base + pathOf(lang), FeedHref: feedPath(lang),
		Alternates: alternates(base), Refresh: 60, Year: p.cfg.Now().Year(), HasHistory: s.HasHistory,
	}
	for _, l := range Langs {
		v.Langs = append(v.Langs, langLink{Lang: l, Name: textsFor(l).Name, Href: pathOf(l), Current: l == lang})
	}
	if p.cfg.AppURL != "" {
		v.AppURL = strings.TrimRight(p.cfg.AppURL, "/") + "/login?lang=" + lang
	}
	if site := strings.TrimRight(p.cfg.SiteURL, "/"); site != "" {
		// The website keeps the same addresses in every language, and a
		// preview image per page.
		prefix, image := "/"+lang, lang+"--status"
		if lang == "tr" {
			prefix, image = "", "status"
		}
		v.AboutURL, v.ContactURL = site+prefix+"/status", site+prefix+"/contact"
		v.OGImage = site + "/og/" + image + ".png"
	}
	if !s.HasStatus {
		v.Overall, v.OverallText, v.Note, v.Refresh = "checking", t.Checking, t.CheckingNote, 10
		if s.Stale {
			v.OverallText, v.Note, v.Refresh = t.Unavailable, t.UnavailableNote, 60
		}
		return v
	}
	v.Loaded, v.Stale = true, s.Stale
	v.Overall = s.Status.Status
	v.OverallText = t.Overall[s.Status.Status]
	if v.OverallText == "" {
		v.Overall, v.OverallText = "checking", t.Checking
	}
	if v.Overall == "operational" {
		// Nothing to follow: leave readers and screen readers in peace.
		v.Refresh = 300
	}
	at := s.Status.UpdatedAt
	v.CheckedLabel = t.Checked
	if s.Stale {
		v.Note, v.CheckedLabel = t.StaleNote, t.LastKnown
	}
	if at.IsZero() {
		at = s.LastSuccess
	}
	if !at.IsZero() {
		v.Checked = timeView{Text: t.formatTime(at), ISO: at.UTC().Format(time.RFC3339)}
	}
	names := p.components(&v, s)
	p.incidents(&v, s, names)
	return v
}

// components fills the services with their bars and returns their names.
func (p *Page) components(v *pageView, s Snapshot) map[string]string {
	t, now := v.T, p.cfg.Now()
	names := map[string]string{}
	uptimes := map[string]Uptime{}
	for _, u := range s.History.Components {
		uptimes[u.Key] = u
	}
	first := Bars
	var affected []string
	for _, c := range s.Status.Components {
		name := t.component(c)
		names[c.Key] = name.Text
		if c.Status != "operational" {
			affected = append(affected, name.Text)
		}
		cv := componentView{Key: c.Key, Name: name, Status: c.Status, StatusText: cmp.Or(t.State[c.Status], c.Status)}
		u := uptimes[c.Key]
		cv.Bars = t.bars(u.Days, now)
		measured := 0
		for i, b := range cv.Bars {
			if b.Status == "no_data" {
				continue
			}
			measured++
			first = min(first, i)
			if b.Status != "operational" {
				cv.Notable = append([]string{b.Title}, cv.Notable...)
			}
		}
		summary := t.Legend + t.Colon()
		if u.Uptime == nil {
			summary += t.NoData
		} else {
			cv.Uptime = t.percent(*u.Uptime)
			summary += cv.Uptime + " " + t.UptimeLabel
			if measured < Bars {
				summary += ", " + t.measured(measured)
			}
		}
		cv.Summary = summary
		v.Components = append(v.Components, cv)
	}
	if v.Overall != "operational" {
		v.Affected = strings.Join(affected, ", ")
	}
	today := now.UTC().Truncate(24 * time.Hour)
	v.Axis = axisView{Before: first, Since: Bars - first}
	if first > 0 && first < Bars {
		start := today.AddDate(0, 0, first+1-Bars)
		v.MeasuredSince = t.formatDate(start)
		// Without room for the date beside "today", the heading has it.
		if v.Axis.Since >= 26 {
			v.Axis.Start = t.formatDay(start)
		}
	}
	for _, st := range []string{"operational", "degraded", "partial_outage", "major_outage", "maintenance"} {
		v.Legend = append(v.Legend, barView{st, t.State[st]})
	}
	if first > 0 {
		v.Legend = append(v.Legend, barView{"no_data", t.NotMeasured})
	}
	return names
}

func (p *Page) incidents(v *pageView, s Snapshot, names map[string]string) {
	t := v.T
	add := func(in Incident, open bool) incidentView {
		iv := t.incident(in, names, open)
		v.Foreign = v.Foreign || iv.Title.Lang != ""
		return iv
	}
	active := map[string]bool{}
	for _, in := range s.Status.Incidents {
		active[in.ID] = true
		v.Active = append(v.Active, add(in, true))
	}
	for _, in := range s.Status.Maintenances {
		active[in.ID] = true
		v.Maintenances = append(v.Maintenances, add(in, true))
	}
	var cur *dayView
	for _, in := range s.History.Incidents {
		if active[in.ID] {
			continue
		}
		d := t.formatDate(in.StartsAt)
		if cur == nil || cur.Date != d {
			v.Past = append(v.Past, dayView{Date: d})
			cur = &v.Past[len(v.Past)-1]
		}
		cur.Incidents = append(cur.Incidents, add(in, false))
	}
}

func (t texts) incident(in Incident, names map[string]string, open bool) incidentView {
	iv := incidentView{Title: t.phrase(in.Title), Status: cmp.Or(t.IncidentStatus[in.Status], in.Status),
		Impact: in.Impact, Open: open}
	if in.Impact != "maintenance" { // its heading says so
		iv.ImpactText = cmp.Or(t.State[in.Impact], in.Impact)
	}
	end := in.EndsAt
	if in.ResolvedAt != nil {
		end = in.ResolvedAt
	}
	iv.When = t.formatRange(in.StartsAt, end)
	if end == nil {
		iv.When = t.Started + t.Colon() + iv.When
	}
	var comps []string
	for _, k := range in.Components {
		if n := names[k]; n != "" {
			comps = append(comps, n)
		}
	}
	iv.Components = strings.Join(comps, ", ")
	for _, u := range in.Updates {
		iv.Updates = append(iv.Updates, updateView{Status: cmp.Or(t.IncidentStatus[u.Status], u.Status), Body: t.phrase(u.Body),
			At: timeView{Text: t.formatDay(u.CreatedAt) + ", " + clockTime(u.CreatedAt), ISO: u.CreatedAt.UTC().Format(time.RFC3339)}})
	}
	return iv
}

// measured says how many days the percentage covers, while there are fewer
// than the bars show.
func (t texts) measured(days int) string {
	if days == 1 {
		return t.MeasuredOne
	}
	return strings.ReplaceAll(t.MeasuredMany, "{n}", strconv.Itoa(days))
}

// bars returns exactly Bars bars, oldest first, padding missing days.
func (t texts) bars(days []Day, now time.Time) []barView {
	byDate := map[string]Day{}
	for _, d := range days {
		byDate[d.Date] = d
	}
	out := make([]barView, 0, Bars)
	today := now.UTC().Truncate(24 * time.Hour)
	for i := Bars - 1; i >= 0; i-- {
		day := today.AddDate(0, 0, -i)
		d := byDate[day.Format("2006-01-02")]
		st := cmp.Or(d.Status, "no_data")
		title := t.formatDate(day) + t.Colon()
		if d.Uptime != nil {
			title += t.percent(*d.Uptime)
		} else {
			title += t.NoData
		}
		if s := t.State[st]; s != "" && st != "operational" {
			title += ", " + s
		}
		out = append(out, barView{Status: st, Title: title})
	}
	return out
}
