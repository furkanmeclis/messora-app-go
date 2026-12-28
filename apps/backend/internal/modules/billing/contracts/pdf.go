package contracts

import (
	"io"
	"regexp"
	"strings"

	"github.com/go-pdf/fpdf"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/goregular"
)

// Fact is a labelled line of the order block printed under the text.
type Fact struct{ Label, Value string }

// Annex is what a PDF adds to the text: who accepted it, when and for
// which order.
type Annex struct {
	Title string
	Facts []Fact
}

// WritePDF writes the document, and a's facts after it, as a PDF. It
// understands the Markdown the texts use: headings, paragraphs, lists,
// tables of two columns, bold and links.
func WritePDF(w io.Writer, d Document, a Annex) error {
	p := &writer{Fpdf: fpdf.New("P", "mm", "A4", "")}
	p.AddUTF8FontFromBytes("go", "", goregular.TTF)
	p.AddUTF8FontFromBytes("go", "B", gobold.TTF)
	p.SetTitle(d.Title, true)
	p.SetCreator("Messora", true)
	p.SetMargins(margin, 18, margin)
	p.SetAutoPageBreak(true, 18)
	p.SetFooterFunc(func() {
		p.SetY(-12)
		p.SetFont("go", "", 7)
		p.SetTextColor(0x4A, 0x54, 0x68)
		p.CellFormat(0, 4, d.Title+" · v"+d.Version+" · "+d.Updated.Format("02.01.2006")+" · SHA-256 "+d.SHA256(), "", 0, "C", false, 0, "")
	})
	p.AddPage()
	p.SetTextColor(0x0B, 0x12, 0x20)
	p.heading(d.Title, 15)
	p.blocks(d.Body)
	if len(a.Facts) > 0 {
		p.Ln(4)
		p.heading(a.Title, 12)
		for _, f := range a.Facts {
			if strings.TrimSpace(f.Value) != "" {
				p.row(Escape(f.Label), Escape(f.Value))
			}
		}
	}
	return p.Output(w)
}

const (
	margin = 18.0
	width  = 210 - 2*margin
	size   = 9.5
	height = 4.7
)

type writer struct{ *fpdf.Fpdf }

func (p *writer) heading(s string, pt float64) {
	p.Ln(2)
	p.SetFont("go", "B", pt)
	p.MultiCell(width, pt*0.52, plain(s), "", "L", false)
	p.Ln(1.5)
}

var itemRE = regexp.MustCompile(`^( *)[-*] (.*)$`)

func (p *writer) blocks(md string) {
	var para []string
	flush := func() {
		if len(para) > 0 {
			p.inline(strings.Join(para, " "), margin)
			p.Ln(1.8)
			para = nil
		}
	}
	for l := range strings.Lines(md) {
		l = strings.TrimRight(l, " \r\n")
		switch m := itemRE.FindStringSubmatch(l); {
		case l == "":
			flush()
		case strings.HasPrefix(l, "#"):
			flush()
			n := len(l) - len(strings.TrimLeft(l, "#"))
			p.heading(strings.TrimSpace(l[n:]), 13-float64(n))
		case strings.HasPrefix(l, "|"):
			flush()
			if c := cells(l); len(c) == 2 && c[0]+c[1] != "" && strings.Trim(c[0]+c[1], "-: ") != "" {
				p.row(c[0], c[1])
			}
		case m != nil:
			flush()
			x := margin + 3 + 2*float64(len(m[1]))
			p.SetFont("go", "", size)
			p.SetX(x)
			p.CellFormat(4, height, "•", "", 0, "L", false, 0, "")
			p.inline(m[2], x+4)
			p.Ln(0.8)
		default:
			para = append(para, strings.TrimSpace(l))
		}
	}
	flush()
}

// cells splits a table line at its unescaped bars.
func cells(l string) []string {
	var out []string
	var b strings.Builder
	esc := false
	for _, r := range strings.TrimPrefix(l, "|") {
		switch {
		case esc:
			b.WriteRune(r)
			esc = false
		case r == '\\':
			b.WriteRune(r)
			esc = true
		case r == '|':
			out = append(out, strings.TrimSpace(b.String()))
			b.Reset()
		default:
			b.WriteRune(r)
		}
	}
	return out
}

func (p *writer) row(label, value string) {
	const col = 56.0
	// Both cells start on the same line of the same page.
	p.SetFont("go", "B", size)
	lines := max(len(p.SplitText(plain(label), col-3)), len(p.SplitText(plain(value), width-col)))
	if _, h := p.GetPageSize(); p.GetY()+float64(min(lines, 8))*height > h-18 {
		p.AddPage()
	}
	page, top := p.PageNo(), p.GetY()
	p.MultiCell(col-3, height, plain(label), "", "L", false)
	left := p.GetY()
	p.SetPage(page)
	p.SetXY(margin+col, top)
	p.inline(value, margin+col)
	if p.PageNo() == page {
		p.SetY(max(left, p.GetY()))
	}
	p.Ln(0.8)
}

type span struct {
	text string
	bold bool
	link string
}

// inline writes Markdown text at the left edge x, wrapping there.
func (p *writer) inline(s string, x float64) {
	p.SetLeftMargin(x)
	p.SetX(x)
	for _, r := range spans(s) {
		style := ""
		if r.bold {
			style = "B"
		}
		p.SetFont("go", style, size)
		if r.link != "" {
			p.SetTextColor(0x3B, 0x4C, 0xCA)
			p.WriteLinkString(height, r.text, r.link)
			p.SetTextColor(0x0B, 0x12, 0x20)
			continue
		}
		p.Write(height, r.text)
	}
	p.SetLeftMargin(margin)
	p.Ln(height)
}

// spans parses bold, links, code and backslash escapes.
func spans(s string) []span {
	var out []span
	var b strings.Builder
	bold := false
	flush := func() {
		if b.Len() > 0 {
			out = append(out, span{text: b.String(), bold: bold})
			b.Reset()
		}
	}
	for i := 0; i < len(s); {
		switch {
		case s[i] == '\\' && i+1 < len(s):
			b.WriteByte(s[i+1])
			i += 2
		case strings.HasPrefix(s[i:], "**"):
			flush()
			bold = !bold
			i += 2
		case s[i] == '`':
			i++
		case s[i] == '[':
			end := strings.Index(s[i:], "](")
			if end < 0 {
				b.WriteByte(s[i])
				i++
				continue
			}
			stop := strings.IndexByte(s[i+end:], ')')
			if stop < 0 {
				b.WriteByte(s[i])
				i++
				continue
			}
			flush()
			out = append(out, span{text: plain(s[i+1 : i+end]), bold: bold, link: s[i+end+2 : i+end+stop]})
			i += end + stop + 1
		default:
			b.WriteByte(s[i])
			i++
		}
	}
	flush()
	return out
}

// plain is Markdown text without its marks.
func plain(s string) string {
	var b strings.Builder
	for _, r := range spans(s) {
		b.WriteString(r.text)
	}
	return b.String()
}
