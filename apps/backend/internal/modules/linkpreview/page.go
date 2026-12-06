package linkpreview

import (
	"bytes"
	"net/url"
	"strings"
	"unicode"

	"golang.org/x/net/html"
	"golang.org/x/net/html/charset"
)

// Longest texts kept (runes).
const (
	maxTitle       = 200
	maxDescription = 400
	maxSiteName    = 80
)

// page is what a document says about itself.
type page struct {
	title, description, site string
	// image is the picture's absolute address ("" without one).
	image string
}

// parsePage reads a page's <head>: Open Graph first, then Twitter cards,
// then the plain title and description.
func parsePage(body []byte, contentType string, base *url.URL) page {
	meta := map[string]string{}
	title := ""
	r, err := charset.NewReader(bytes.NewReader(body), contentType)
	if err != nil {
		return page{}
	}
	z := html.NewTokenizer(r)
	inTitle := false
scan:
	for {
		switch z.Next() {
		case html.ErrorToken:
			break scan // the end (or what was read of a long page)
		case html.TextToken:
			if inTitle && title == "" {
				title = z.Token().Data
			}
		case html.EndTagToken:
			if t := z.Token(); t.Data == "head" {
				break scan
			}
			inTitle = false
		case html.StartTagToken, html.SelfClosingTagToken:
			t := z.Token()
			switch t.Data {
			case "body":
				break scan
			case "title":
				inTitle = true
			case "meta":
				var name, content string
				for _, a := range t.Attr {
					switch a.Key {
					case "property", "name":
						if name == "" {
							name = strings.ToLower(strings.TrimSpace(a.Val))
						}
					case "content":
						content = a.Val
					}
				}
				if name != "" && meta[name] == "" {
					meta[name] = content
				}
			}
		}
	}
	first := func(limit int, vs ...string) string {
		for _, v := range vs {
			if v = clean(v, limit); v != "" {
				return v
			}
		}
		return ""
	}
	p := page{
		title:       first(maxTitle, meta["og:title"], meta["twitter:title"], title),
		description: first(maxDescription, meta["og:description"], meta["twitter:description"], meta["description"]),
		site:        first(maxSiteName, meta["og:site_name"]),
	}
	for _, k := range []string{"og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"} {
		ref, err := url.Parse(strings.TrimSpace(meta[k]))
		if meta[k] == "" || err != nil {
			continue
		}
		if abs := base.ResolveReference(ref); (abs.Scheme == "https" || abs.Scheme == "http") && abs.Host != "" {
			p.image = abs.String()
			break
		}
	}
	return p
}

// clean makes one line of a page's text: no control or direction
// characters (a title must not reorder the chat around it), single spaces,
// at most limit runes.
func clean(s string, limit int) string {
	s = strings.Map(func(r rune) rune {
		switch {
		case unicode.IsSpace(r):
			return ' '
		case r == unicode.ReplacementChar, unicode.IsControl(r), unicode.Is(unicode.Bidi_Control, r):
			return -1
		}
		return r
	}, strings.ToValidUTF8(s, ""))
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > limit {
		s = strings.TrimSpace(string(r[:limit-1])) + "…"
	}
	return s
}
