// Package site reads a company's public website for the AI knowledge base
// (docs/KNOWLEDGE.md): which pages it has (sitemap, else the links of the
// first page) and the text of each, through the safe HTTP client and by the
// site's robots.txt.
package site

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/xml"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"path"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/extract"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

// Agent is the name in robots.txt; UserAgent is what sites see.
const (
	Agent     = "MessoraBot"
	UserAgent = "Mozilla/5.0 (compatible; MessoraBot/1.0; +https://messora.tech)"
)

// Limits of one site.
const (
	maxPage     = 3 << 20
	maxSitemap  = 10 << 20
	maxSitemaps = 50
	// MaxListed is how many addresses are listed at most.
	MaxListed = 5000
	pause     = 300 * time.Millisecond
)

// Problem is why a page could not be read: a code the panel explains.
type Problem string

// The problems of a page.
const (
	Unreachable Problem = "unreachable"
	Timeout     Problem = "timeout"
	Blocked     Problem = "blocked_address"
	Robots      Problem = "robots"
	NotFound    Problem = "not_found"
	Forbidden   Problem = "forbidden"
	ServerError Problem = "server_error"
	HTTPError   Problem = "http_error"
	NotHTML     Problem = "not_html"
	TooLarge    Problem = "too_large"
	Empty       Problem = "empty"
	OtherSite   Problem = "other_site"
)

func (p Problem) Error() string { return "site: " + string(p) }

// Down reports whether the problem is the whole site's, not the page's.
func (p Problem) Down() bool { return p == Unreachable || p == Timeout || p == ServerError }

// Reader reads websites.
type Reader struct {
	c *safehttp.Client
	// Pause is the least time between two pages of a site.
	Pause time.Duration
}

// New returns a reader over the public internet: https on its own port.
func New() *Reader {
	return NewWith(safehttp.Options{Allow: func(u *url.URL) error {
		if p := u.Port(); p != "" && p != "443" {
			return errors.New("only the standard port is read")
		}
		if u.User != nil {
			return errors.New("no user name in the address")
		}
		return nil
	}})
}

// NewWith returns a reader with other client options (tests).
func NewWith(o safehttp.Options) *Reader {
	o.Timeout, o.MaxResponseBytes, o.MaxRedirects, o.UserAgent = 20*time.Second, maxSitemap, 5, UserAgent
	return &Reader{c: safehttp.New(o), Pause: pause}
}

// Parse reads an address a person typed: https is added when the scheme is
// missing and used instead of http.
func (r *Reader) Parse(raw string) (*url.URL, error) {
	raw = strings.TrimSpace(raw)
	if !strings.Contains(raw, "://") {
		raw = "https://" + raw
	}
	u, err := url.Parse(raw)
	if err != nil || !strings.Contains(u.Hostname(), ".") {
		return nil, Blocked
	}
	if _, err := r.c.CheckURL(u.String()); err != nil {
		if u.Scheme != "http" {
			return nil, Blocked
		}
		u.Scheme = "https"
		if _, err := r.c.CheckURL(u.String()); err != nil {
			return nil, Blocked
		}
	}
	return normal(u), nil
}

// normal is the form addresses are compared and stored in.
func normal(u *url.URL) *url.URL {
	c := *u
	c.Scheme, c.Host = strings.ToLower(c.Scheme), strings.ToLower(c.Host)
	c.Host = strings.TrimSuffix(c.Host, ":443")
	c.User, c.Fragment, c.RawFragment = nil, "", ""
	if c.Path == "" {
		c.Path = "/"
	}
	return &c
}

func (r *Reader) get(ctx context.Context, u *url.URL, accept string) (*safehttp.Response, error) {
	for try := 0; ; try++ {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
		if err != nil {
			return nil, Blocked
		}
		req.Header.Set("Accept", accept)
		res, err := r.c.Do(req)
		if err != nil {
			var ne net.Error
			switch {
			case ctx.Err() != nil:
				return nil, ctx.Err()
			case safehttp.IsBlocked(err):
				return nil, Blocked
			case errors.As(err, &ne) && ne.Timeout():
				return nil, Timeout
			}
			return nil, Unreachable
		}
		if (res.StatusCode == http.StatusTooManyRequests || res.StatusCode == http.StatusServiceUnavailable) && try == 0 {
			if err := sleep(ctx, 10*r.Pause); err != nil {
				return nil, err
			}
			continue
		}
		return res, nil
	}
}

func sleep(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

func status(code int) error {
	switch {
	case code >= 200 && code < 300:
		return nil
	case code == http.StatusNotFound || code == http.StatusGone:
		return NotFound
	case code == http.StatusUnauthorized || code == http.StatusForbidden:
		return Forbidden
	case code >= 500 || code == http.StatusTooManyRequests:
		return ServerError
	}
	return HTTPError
}

// Host is a site ready to be read: its host and its robots.txt.
type Host struct {
	r      *Reader
	host   string
	robots robots
	last   time.Time
}

// Open reads the robots.txt of u's host. A site without one allows
// everything; one that cannot answer is not read (RFC 9309).
func (r *Reader) Open(ctx context.Context, u *url.URL) (*Host, error) {
	h := &Host{r: r, host: u.Host}
	res, err := r.get(ctx, &url.URL{Scheme: u.Scheme, Host: u.Host, Path: "/robots.txt"}, "text/plain")
	if err != nil {
		return nil, err
	}
	switch err := status(res.StatusCode); {
	case err == nil:
		h.robots = parseRobots(res.Body[:min(len(res.Body), 512<<10)], Agent)
	case errors.Is(err, ServerError):
		return nil, err
	}
	return h, nil
}

// sameSite reports whether two hosts are one site: www. makes no difference.
func sameSite(a, b string) bool {
	return strings.TrimPrefix(a, "www.") == strings.TrimPrefix(b, "www.")
}

// Page reads one page of the site, no faster than the site allows.
func (h *Host) Page(ctx context.Context, u *url.URL, withFrame bool) (extract.Page, *url.URL, error) {
	if !h.robots.allowed(u) {
		return extract.Page{}, nil, Robots
	}
	if d := time.Until(h.last.Add(max(h.r.Pause, h.robots.delay))); d > 0 {
		if err := sleep(ctx, d); err != nil {
			return extract.Page{}, nil, err
		}
	}
	res, err := h.r.get(ctx, u, "text/html,application/xhtml+xml")
	h.last = time.Now()
	if err != nil {
		return extract.Page{}, nil, err
	}
	if err := status(res.StatusCode); err != nil {
		return extract.Page{}, nil, err
	}
	at := normal(res.URL)
	if !sameSite(at.Host, h.host) {
		return extract.Page{}, at, OtherSite
	}
	if at.String() != u.String() && !h.robots.allowed(at) {
		return extract.Page{}, at, Robots
	}
	ct := strings.ToLower(res.Header.Get("Content-Type"))
	if ct == "" {
		ct = http.DetectContentType(res.Body)
	}
	if !strings.HasPrefix(ct, "text/html") && !strings.HasPrefix(ct, "application/xhtml+xml") {
		return extract.Page{}, at, NotHTML
	}
	if res.Truncated || len(res.Body) > maxPage {
		return extract.Page{}, at, TooLarge
	}
	p, err := extract.HTML(res.Body, res.Header.Get("Content-Type"), at, withFrame)
	if err != nil {
		return p, at, Empty // the links are still there
	}
	return p, at, nil
}

// How the pages of a site were found.
const (
	ByAddress = "address"
	BySitemap = "sitemap"
	ByLinks   = "links"
)

// Listing is what a read of an address will take in.
type Listing struct {
	Host *Host
	// Pages are the addresses to read, the given one first, at most the
	// limit asked for; Total is how many were found.
	Pages   []string
	Total   int
	FoundBy string
	// First is the given page, already read.
	First extract.Page
	// Unsure: a sitemap did not answer, so pages may be missing.
	Unsure bool
	// FirstProblem is why the given page has no text (its links or the
	// sitemap still give pages).
	FirstProblem error
}

// List finds the pages of start: the page alone, or with whole the pages at
// and below its address, from the sitemap or else from the page's links.
func (r *Reader) List(ctx context.Context, start *url.URL, whole bool, limit int) (Listing, error) {
	h, err := r.Open(ctx, start)
	if err != nil {
		return Listing{}, err
	}
	first, at, err := h.Page(ctx, start, true)
	if errors.Is(err, OtherSite) {
		// The address leads to another host (an old domain, for one): that
		// is the site, by its own rules.
		start = at
		if h, err = r.Open(ctx, start); err != nil {
			return Listing{}, err
		}
		first, at, err = h.Page(ctx, start, true)
	}
	if err != nil && (!whole || !errors.Is(err, Empty)) {
		return Listing{}, err
	}
	h.host = at.Host
	out := Listing{Host: h, Pages: []string{at.String()}, Total: 1, FoundBy: ByAddress, First: first, FirstProblem: err}
	if !whole {
		return out, nil
	}
	found, unsure := h.sitemap(ctx, at)
	out.Unsure = unsure
	by := BySitemap
	if ctx.Err() != nil {
		return out, ctx.Err()
	}
	below := folder(start)
	pages := h.pick(found, at, below)
	if len(pages) == 0 {
		pages, by = h.pick(first.Links, at, below), ByLinks
	}
	if len(pages) == 0 {
		if out.FirstProblem != nil {
			return out, out.FirstProblem
		}
		return out, nil
	}
	out.FoundBy, out.Total = by, 1+len(pages)
	out.Pages = append(out.Pages, pages[:min(len(pages), max(limit-1, 0))]...)
	return out, nil
}

// folder is the path whose pages belong to the address.
func folder(u *url.URL) string {
	p := u.Path
	if strings.HasSuffix(p, "/") {
		return p
	}
	if path.Ext(p) != "" {
		return p[:strings.LastIndex(p, "/")+1]
	}
	return p + "/"
}

// skipped are file types that are no pages.
var skipped = map[string]bool{".jpg": true, ".jpeg": true, ".png": true, ".gif": true, ".webp": true, ".svg": true, ".ico": true, ".pdf": true,
	".zip": true, ".rar": true, ".mp4": true, ".mp3": true, ".css": true, ".js": true, ".json": true, ".xml": true, ".txt": true, ".doc": true,
	".docx": true, ".xls": true, ".xlsx": true, ".csv": true, ".ppt": true, ".pptx": true, ".rss": true, ".atom": true, ".woff": true, ".woff2": true}

// pick keeps the pages of the site below a path that robots.txt allows,
// without at itself.
func (h *Host) pick(us []*url.URL, at *url.URL, below string) []string {
	seen := map[string]bool{at.String(): true}
	var out []string
	for _, u := range us {
		u = normal(u)
		if !sameSite(u.Host, at.Host) {
			continue
		}
		u.Scheme, u.Host = at.Scheme, at.Host
		s := u.String()
		if seen[s] || len(s) > 2000 || !strings.HasPrefix(u.Path+"/", below) || skipped[strings.ToLower(path.Ext(u.Path))] || !h.robots.allowed(u) {
			continue
		}
		seen[s] = true
		if out = append(out, s); len(out) >= MaxListed {
			break
		}
	}
	return out
}

// sitemap collects the addresses of the site's sitemaps: those robots.txt
// names, else /sitemap.xml. What cannot be read is left out; unsure tells
// that one of them did not answer (a missing one is an answer).
func (h *Host) sitemap(ctx context.Context, at *url.URL) (out []*url.URL, unsure bool) {
	var queue []*url.URL
	for _, s := range h.robots.sitemaps {
		if u, err := at.Parse(s); err == nil {
			queue = append(queue, u)
		}
	}
	if len(queue) == 0 {
		queue = append(queue, &url.URL{Scheme: at.Scheme, Host: at.Host, Path: "/sitemap.xml"},
			&url.URL{Scheme: at.Scheme, Host: at.Host, Path: "/sitemap_index.xml"})
	}
	seen := map[string]bool{}
	for n := 0; len(queue) > 0 && n < maxSitemaps && len(out) < MaxListed; n++ {
		u := normal(queue[0])
		queue = queue[1:]
		if !sameSite(u.Host, at.Host) || seen[u.String()] {
			n--
			seen[u.String()] = true
			continue
		}
		u.Scheme, u.Host = at.Scheme, at.Host
		seen[u.String()] = true
		res, err := h.r.get(ctx, u, "application/xml,text/xml")
		if ctx.Err() != nil {
			return out, unsure
		}
		if err == nil {
			err = status(res.StatusCode)
		}
		if err != nil {
			var p Problem
			unsure = unsure || errors.As(err, &p) && p.Down()
			continue
		}
		pages, maps := parseSitemap(res.Body, at)
		out = append(out, pages...)
		if len(queue) < 10*maxSitemaps {
			queue = append(queue, maps...)
		}
	}
	return out, unsure
}

// parseSitemap reads a sitemap or a sitemap index, also gzipped; a broken
// one gives what stands before the error.
func parseSitemap(b []byte, base *url.URL) (pages, maps []*url.URL) {
	var r io.Reader = bytes.NewReader(b)
	if bytes.HasPrefix(b, []byte{0x1f, 0x8b}) {
		z, err := gzip.NewReader(r)
		if err != nil {
			return nil, nil
		}
		r = z
	}
	d := xml.NewDecoder(io.LimitReader(r, 5*maxSitemap))
	d.Strict = false
	d.CharsetReader = func(_ string, in io.Reader) (io.Reader, error) { return in, nil }
	var parent string
	inLoc := false
	var loc strings.Builder
	for len(pages)+len(maps) < MaxListed {
		tok, err := d.Token()
		if err != nil {
			break
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "url", "sitemap":
				parent = t.Name.Local
			case "loc":
				// image:loc and video:loc are other things.
				inLoc = !strings.Contains(t.Name.Space, "image") && !strings.Contains(t.Name.Space, "video")
				loc.Reset()
			}
		case xml.CharData:
			if inLoc && loc.Len() < 4000 {
				loc.Write(t)
			}
		case xml.EndElement:
			if t.Name.Local != "loc" || !inLoc {
				continue
			}
			inLoc = false
			u, err := base.Parse(strings.TrimSpace(loc.String()))
			if err != nil || loc.Len() == 0 {
				continue
			}
			if parent == "sitemap" {
				maps = append(maps, u)
			} else {
				pages = append(pages, u)
			}
		}
	}
	return pages, maps
}
