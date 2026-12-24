package statuspage

import (
	"bytes"
	_ "embed"
	"html/template"
	"net/http"
	"strconv"
	"strings"
	"time"
)

//go:embed page.html
var pageHTML string

var pageTmpl = template.Must(template.New("page").Funcs(template.FuncMap{
	"lower": strings.ToLower,
}).Parse(pageHTML))

// Bars is how many days the uptime bars cover.
const Bars = 90

// securityHeaders are sent with every response.
func securityHeaders(h http.Header) {
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Cross-Origin-Opener-Policy", "same-origin")
}

// Handler serves the page, the feeds, /status.json and /healthz.
func (p *Page) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write([]byte("ok\n"))
	})
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { p.servePage(w, r, "tr") })
	mux.HandleFunc("GET /en", func(w http.ResponseWriter, r *http.Request) { p.servePage(w, r, "en") })
	mux.HandleFunc("GET /en/{$}", func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, "/en", http.StatusMovedPermanently) })
	mux.HandleFunc("GET /feed.atom", func(w http.ResponseWriter, r *http.Request) { p.serveFeed(w, r, "tr") })
	mux.HandleFunc("GET /en/feed.atom", func(w http.ResponseWriter, r *http.Request) { p.serveFeed(w, r, "en") })
	mux.HandleFunc("GET /status.json", p.serveJSON)
	mux.HandleFunc("/", func(w http.ResponseWriter, _ *http.Request) {
		securityHeaders(w.Header())
		http.Error(w, "Not found", http.StatusNotFound)
	})
	return mux
}

func (p *Page) serveJSON(w http.ResponseWriter, _ *http.Request) {
	p.mu.RLock()
	raw := p.status.raw
	p.mu.RUnlock()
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

func (p *Page) servePage(w http.ResponseWriter, _ *http.Request, lang string) {
	view := p.view(lang)
	var buf bytes.Buffer
	if err := pageTmpl.Execute(&buf, view); err != nil {
		p.cfg.Logger.Error("render status page", "err", err)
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

type barView struct {
	Status string
	Title  string
}

type componentView struct {
	Key, Name, Status, StatusText string
	Uptime                        string
	// Summary says in words what the bars show by colour.
	Summary string
	Bars                          []barView
}

type updateView struct {
	Status, Body, At string
}

type incidentView struct {
	Title, Status, Impact, ImpactText, Kind, When, Components string
	Updates                                                   []updateView
}

type dayView struct {
	Date      string
	Incidents []incidentView
}

type pageView struct {
	Lang, OtherLang, OtherHref, Self, FeedHref, Title string
	T                                                 texts
	Loaded, Stale                                     bool
	Overall, OverallText                              string
	Components                                        []componentView
	Active, Maintenances                              []incidentView
	Past                                              []dayView
	Updated, AppURL, SiteURL                          string
	Year                                              int
}

func (p *Page) view(lang string) pageView {
	t := textsFor(lang)
	s := p.Snapshot()
	v := pageView{Lang: lang, Title: p.cfg.Title, T: t, AppURL: p.cfg.AppURL, SiteURL: p.cfg.SiteURL, Year: p.cfg.Now().Year()}
	if lang == "tr" {
		v.OtherLang, v.OtherHref, v.Self, v.FeedHref = "English", "/en", "/", "/feed.atom"
	} else {
		v.OtherLang, v.OtherHref, v.Self, v.FeedHref = "Türkçe", "/", "/en", "/en/feed.atom"
	}
	if !s.HasStatus {
		v.Overall, v.OverallText = "checking", t.Checking
		return v
	}
	v.Loaded, v.Stale = true, s.Stale
	v.Overall = s.Status.Status
	v.OverallText = t.Overall[s.Status.Status]
	if v.OverallText == "" {
		v.Overall, v.OverallText = "checking", t.Checking
	}
	if !s.LastSuccess.IsZero() {
		v.Updated = t.formatTime(s.LastSuccess)
	}
	names := map[string]string{}
	uptimes := map[string]Uptime{}
	for _, u := range s.History.Components {
		uptimes[u.Key] = u
	}
	for _, c := range s.Status.Components {
		name := c.Name.In(lang)
		names[c.Key] = name
		cv := componentView{Key: c.Key, Name: name, Status: c.Status, StatusText: t.State[c.Status]}
		u, ok := uptimes[c.Key]
		if ok && u.Uptime != nil {
			cv.Uptime = t.percent(*u.Uptime) + " " + t.UptimeLabel
		}
		cv.Bars = t.bars(u.Days, p.cfg.Now())
		measured, notes := 0, []string{}
		for _, b := range cv.Bars {
			if b.Status != "no_data" {
				measured++
			}
			if b.Status != "no_data" && b.Status != "operational" {
				notes = append(notes, b.Title)
			}
		}
		if cv.Uptime != "" && measured < Bars {
			cv.Uptime += " " + t.measured(measured)
		}
		cv.Summary = strings.Join(append([]string{t.Legend, cv.Uptime}, notes...), ". ")
		v.Components = append(v.Components, cv)
	}
	active := map[string]bool{}
	for _, in := range s.Status.Incidents {
		active[in.ID] = true
		v.Active = append(v.Active, t.incident(in, names))
	}
	for _, in := range s.Status.Maintenances {
		active[in.ID] = true
		v.Maintenances = append(v.Maintenances, t.incident(in, names))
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
		cur.Incidents = append(cur.Incidents, t.incident(in, names))
	}
	return v
}

func (t texts) incident(in Incident, names map[string]string) incidentView {
	iv := incidentView{Title: in.Title.In(t.lang), Status: in.Status, Kind: in.Kind, Impact: in.Impact,
		ImpactText: t.State[in.Impact]}
	if s := t.IncidentStatus[in.Status]; s != "" {
		iv.Status = s
	}
	when := t.formatTime(in.StartsAt)
	if in.EndsAt != nil {
		when += " – " + t.formatTime(*in.EndsAt)
	} else if in.ResolvedAt != nil {
		when += " – " + t.formatTime(*in.ResolvedAt)
	}
	iv.When = when
	var comps []string
	for _, k := range in.Components {
		if n := names[k]; n != "" {
			comps = append(comps, n)
		}
	}
	iv.Components = strings.Join(comps, ", ")
	for _, u := range in.Updates {
		st := t.IncidentStatus[u.Status]
		if st == "" {
			st = u.Status
		}
		iv.Updates = append(iv.Updates, updateView{Status: st, Body: u.Body.In(t.lang), At: t.formatTime(u.CreatedAt)})
	}
	return iv
}

// measured says how many days the percentage covers, while there are fewer
// than the bars show (grey bars are days without data).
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
		key := day.Format("2006-01-02")
		d, ok := byDate[key]
		st := "no_data"
		if ok && d.Status != "" {
			st = d.Status
		}
		title := t.formatDate(day) + " · "
		if ok && d.Uptime != nil {
			title += t.percent(*d.Uptime)
		} else {
			title += t.NoData
		}
		if s := t.State[st]; s != "" && st != "operational" && st != "no_data" {
			title += " · " + s
		}
		out = append(out, barView{Status: st, Title: title})
	}
	return out
}
