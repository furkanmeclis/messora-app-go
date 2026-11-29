package statuspage

import (
	"encoding/xml"
	"net/http"
	"sort"
	"strings"
	"time"
)

type atomLink struct {
	Rel  string `xml:"rel,attr,omitempty"`
	Href string `xml:"href,attr"`
	Type string `xml:"type,attr,omitempty"`
}

type atomText struct {
	Type string `xml:"type,attr,omitempty"`
	Body string `xml:",chardata"`
}

type atomEntry struct {
	ID        string   `xml:"id"`
	Title     string   `xml:"title"`
	Updated   string   `xml:"updated"`
	Published string   `xml:"published,omitempty"`
	Link      atomLink `xml:"link"`
	Summary   atomText `xml:"summary"`
}

type atomFeed struct {
	XMLName xml.Name `xml:"http://www.w3.org/2005/Atom feed"`
	Lang    string   `xml:"xml:lang,attr"`
	ID      string   `xml:"id"`
	Title   string   `xml:"title"`
	Updated string   `xml:"updated"`
	Author  struct {
		Name string `xml:"name"`
	} `xml:"author"`
	Links   []atomLink  `xml:"link"`
	Entries []atomEntry `xml:"entry"`
}

// feed builds the Atom feed of the active and past incidents in lang.
func (p *Page) feed(lang, base string) atomFeed {
	t := textsFor(lang)
	s := p.Snapshot()
	page := base + "/"
	self := base + "/feed.atom"
	if lang == "en" {
		page, self = base+"/en", base+"/en/feed.atom"
	}
	f := atomFeed{Lang: lang, ID: page, Title: p.cfg.Title + " · " + t.Heading,
		Links: []atomLink{{Rel: "self", Href: self, Type: "application/atom+xml"}, {Rel: "alternate", Href: page, Type: "text/html"}}}
	f.Author.Name = p.cfg.Title
	seen := map[string]bool{}
	var all []Incident
	for _, list := range [][]Incident{s.Status.Incidents, s.Status.Maintenances, s.History.Incidents} {
		for _, in := range list {
			if !seen[in.ID] {
				seen[in.ID] = true
				all = append(all, in)
			}
		}
	}
	sort.SliceStable(all, func(i, j int) bool { return all[i].UpdatedAt.After(all[j].UpdatedAt) })
	updated := s.LastSuccess
	for _, in := range all {
		st := t.IncidentStatus[in.Status]
		if st == "" {
			st = in.Status
		}
		summary := st
		if len(in.Updates) > 0 {
			summary += ": " + in.Updates[0].Body.In(lang)
		}
		e := atomEntry{ID: "urn:uuid:" + in.ID, Title: "[" + st + "] " + in.Title.In(lang), Updated: in.UpdatedAt.UTC().Format(time.RFC3339),
			Published: in.StartsAt.UTC().Format(time.RFC3339), Link: atomLink{Rel: "alternate", Href: page},
			Summary: atomText{Type: "text", Body: summary}}
		f.Entries = append(f.Entries, e)
		if in.UpdatedAt.After(updated) {
			updated = in.UpdatedAt
		}
	}
	if updated.IsZero() {
		updated = p.started
	}
	f.Updated = updated.UTC().Format(time.RFC3339)
	return f
}

func (p *Page) serveFeed(w http.ResponseWriter, r *http.Request, lang string) {
	scheme := "https"
	if r.TLS == nil && strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "http") {
		scheme = "http"
	}
	host := r.Host
	if host == "" {
		host = "localhost"
	}
	base := scheme + "://" + host
	if p.cfg.PublicURL != "" {
		base = p.cfg.PublicURL
	}
	out, err := xml.MarshalIndent(p.feed(lang, base), "", "  ")
	if err != nil {
		http.Error(w, "feed unavailable", http.StatusInternalServerError)
		return
	}
	h := w.Header()
	securityHeaders(h)
	h.Set("Content-Type", "application/atom+xml; charset=utf-8")
	h.Set("Cache-Control", "public, max-age=60")
	_, _ = w.Write([]byte(xml.Header))
	_, _ = w.Write(out) //nolint:gosec // encoding/xml escapes every value; served as application/atom+xml
}
