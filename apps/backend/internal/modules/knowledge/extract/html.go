package extract

import (
	"bytes"
	"io"
	"net/url"
	"strings"

	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
	"golang.org/x/net/html/charset"
)

// Page is a web page that was read.
type Page struct {
	Text
	// Links are the page's addresses on any host, absolute, without
	// fragments, in order and without repeats.
	Links []*url.URL
}

// dropped are elements whose text is no content of the page.
var dropped = map[atom.Atom]bool{
	atom.Script: true, atom.Style: true, atom.Noscript: true, atom.Template: true, atom.Svg: true, atom.Iframe: true, atom.Object: true,
	atom.Embed: true, atom.Canvas: true, atom.Video: true, atom.Audio: true, atom.Math: true, atom.Head: true, atom.Button: true,
	atom.Select: true, atom.Textarea: true, atom.Input: true, atom.Dialog: true,
}

// frame are the parts around the content, the same on every page of a site.
var frame = map[atom.Atom]bool{atom.Nav: true, atom.Header: true, atom.Footer: true, atom.Aside: true}

var frameRoles = map[string]bool{"navigation": true, "banner": true, "contentinfo": true, "complementary": true, "search": true, "dialog": true}

var blocks = map[atom.Atom]bool{
	atom.P: true, atom.Div: true, atom.Section: true, atom.Article: true, atom.Main: true, atom.Ul: true, atom.Ol: true, atom.Dl: true,
	atom.Table: true, atom.Blockquote: true, atom.Pre: true, atom.Form: true, atom.Fieldset: true, atom.Figure: true, atom.Address: true,
	atom.Header: true, atom.Footer: true, atom.Nav: true, atom.Aside: true, atom.Details: true, atom.Hr: true,
}

var lines = map[atom.Atom]bool{atom.Br: true, atom.Li: true, atom.Tr: true, atom.Dt: true, atom.Dd: true, atom.Figcaption: true,
	atom.Summary: true, atom.Option: true, atom.Caption: true}

var headings = map[atom.Atom]bool{atom.H1: true, atom.H2: true, atom.H3: true, atom.H4: true, atom.H5: true, atom.H6: true}

// HTML reads a web page: its title, its visible text and its links. The
// parts around the content (menus, header, footer) are left out unless
// withFrame: a company's address often stands only in the footer, so the
// first page of a site keeps them. contentType is the response's header;
// pages in windows-1254 and other old encodings are converted.
func HTML(body []byte, contentType string, base *url.URL, withFrame bool) (Page, error) {
	r, err := charset.NewReader(bytes.NewReader(body), contentType)
	if err != nil {
		r = bytes.NewReader(body)
	}
	root, err := html.Parse(io.LimitReader(r, 4*int64(len(body))+1))
	if err != nil {
		return Page{}, ErrBroken
	}
	x := htmlReader{base: base, frame: withFrame, seen: map[string]bool{}}
	x.head(root)
	x.walk(root, false)
	if x.title == "" {
		x.title = x.h1
	}
	t, err := finish(x.title, &x.w)
	return Page{Text: t, Links: x.links}, err
}

type htmlReader struct {
	w         builder
	title, h1 string
	base      *url.URL
	frame     bool
	links     []*url.URL
	seen      map[string]bool
}

func attr(n *html.Node, key string) string {
	for _, a := range n.Attr {
		if a.Namespace == "" && a.Key == key {
			return a.Val
		}
	}
	return ""
}

func has(n *html.Node, key string) bool {
	for _, a := range n.Attr {
		if a.Namespace == "" && a.Key == key {
			return true
		}
	}
	return false
}

// head finds the title and the base address.
func (x *htmlReader) head(root *html.Node) {
	for n := range root.Descendants() {
		if n.Type != html.ElementNode {
			continue
		}
		switch n.DataAtom {
		case atom.Title:
			if x.title == "" && n.Namespace == "" {
				x.title = inner(n)
			}
		case atom.Base:
			if u, err := url.Parse(strings.TrimSpace(attr(n, "href"))); err == nil && x.base != nil && attr(n, "href") != "" {
				x.base = x.base.ResolveReference(u)
			}
		}
	}
}

func inner(n *html.Node) string {
	var b strings.Builder
	for d := range n.Descendants() {
		if d.Type == html.TextNode {
			b.WriteString(d.Data)
		}
	}
	return b.String()
}

// hidden reports what a visitor of the page does not see: text there may be
// meant for the AI only.
func hidden(n *html.Node) bool {
	if has(n, "hidden") || strings.EqualFold(attr(n, "aria-hidden"), "true") {
		return true
	}
	style := strings.ToLower(strings.Join(strings.Fields(attr(n, "style")), ""))
	if style == "" {
		return false
	}
	for d := range strings.SplitSeq(style, ";") {
		k, v, _ := strings.Cut(strings.TrimSuffix(d, "!important"), ":")
		switch k {
		case "display":
			if v == "none" {
				return true
			}
		case "visibility":
			if v == "hidden" || v == "collapse" {
				return true
			}
		case "opacity":
			if strings.Trim(v, "0.%") == "" && v != "" {
				return true
			}
		case "font-size", "max-height", "max-width":
			if n := strings.TrimRight(v, "abcdefghijklmnopqrstuvwxyz%"); n != "" && strings.Trim(n, "0.") == "" {
				return true
			}
		case "text-indent", "left", "top", "margin-left", "right":
			if strings.HasPrefix(v, "-") && len(strings.TrimRight(strings.TrimPrefix(v, "-"), "abcdefghijklmnopqrstuvwxyz%")) >= 4 {
				return true
			}
		}
	}
	return false
}

func (x *htmlReader) walk(n *html.Node, pre bool) {
	switch n.Type {
	case html.TextNode:
		s := n.Data
		if !pre {
			s = strings.Join(strings.FieldsFunc(s, func(r rune) bool { return r == '\n' || r == '\r' }), " ")
		}
		x.w.write(s)
		return
	case html.ElementNode:
		if hidden(n) {
			return
		}
		if n.DataAtom == atom.A {
			x.link(attr(n, "href"))
		}
		if frame[n.DataAtom] || frameRoles[strings.ToLower(attr(n, "role"))] {
			if !x.frame {
				x.collect(n) // its links still lead to pages
				return
			}
		}
		if dropped[n.DataAtom] && n.DataAtom != atom.Head {
			return
		}
		if n.DataAtom == atom.Head {
			return
		}
	case html.DocumentNode:
	default:
		return // comments, doctype
	}
	a := n.DataAtom
	switch {
	case headings[a]:
		x.w.write("\n\n## ")
		if a == atom.H1 && x.h1 == "" {
			x.h1 = inner(n)
		}
	case blocks[a]:
		x.w.write("\n\n")
	case a == atom.Li:
		x.w.write("\n- ")
	case lines[a]:
		x.w.write("\n")
	}
	cell := 0
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		if c.DataAtom == atom.Td || c.DataAtom == atom.Th {
			if cell > 0 {
				x.w.write(" | ")
			}
			cell++
		}
		x.walk(c, pre || a == atom.Pre)
	}
	if headings[a] || blocks[a] {
		x.w.write("\n\n")
	}
}

// collect adds the links below n without its text.
func (x *htmlReader) collect(n *html.Node) {
	for d := range n.Descendants() {
		if d.Type == html.ElementNode && d.DataAtom == atom.A {
			x.link(attr(d, "href"))
		}
	}
}

func (x *htmlReader) link(href string) {
	href = strings.TrimSpace(href)
	if x.base == nil || href == "" || len(href) > 2000 || len(x.links) >= 5000 {
		return
	}
	u, err := url.Parse(href)
	if err != nil {
		return
	}
	u = x.base.ResolveReference(u)
	u.Fragment, u.RawFragment = "", ""
	if (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || x.seen[u.String()] {
		return
	}
	x.seen[u.String()] = true
	x.links = append(x.links, u)
}
