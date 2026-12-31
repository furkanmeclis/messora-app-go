package paper

import (
	"bytes"
	"image"
	_ "image/png" // the logo's size
	"io"
	"math"
	"strings"
	"unicode"

	"github.com/go-pdf/fpdf"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/goregular"
	"golang.org/x/image/font/sfnt"
)

type rgb [3]int

var (
	night = rgb{0x0B, 0x12, 0x20}
	ink   = rgb{0x1B, 0x24, 0x38}
	muted = rgb{0x5A, 0x64, 0x7A}
	rule  = rgb{0xE1, 0xE6, 0xF0}
	fog   = rgb{0xF4, 0xF6, 0xFB}
	brand = rgb{0x3B, 0x4C, 0xCA}
	white = rgb{0xFF, 0xFF, 0xFF}
	amber = rgb{0xB4, 0x53, 0x09}
	cream = rgb{0xFE, 0xF6, 0xE7}
	tint  = rgb{0xEE, 0xF0, 0xFD}
	zebra = rgb{0xFA, 0xFB, 0xFD}
	green = rgb{0x0F, 0x7B, 0x5F}
	mint  = rgb{0xE3, 0xF6, 0xF0}
)

const (
	margin = 14.0
	lineH  = 4.4
	// pad is the space above and below the text of a row, gap the one at a
	// cell's sides.
	pad = 1.5
	gap = 2.6
	// maxCards is how many key figures stand over the table.
	maxCards = 5
	// maxLines is how many lines a cell takes; a longer text ends with "…".
	maxLines = 6
	// pages stands for the number of pages until it is known; one
	// character, so that the line stays aligned to the right.
	pages = "¤"
	// landscapeFrom is the number of columns a page is turned for.
	landscapeFrom = 6
)

func (d *Doc) landscape() bool { return len(d.Columns) >= landscapeFrom }

// face tells which characters the fonts can draw (the Go fonts: Latin,
// Greek and Cyrillic).
var face = func() *sfnt.Font {
	f, err := sfnt.Parse(goregular.TTF)
	if err != nil {
		panic(err)
	}
	return f
}()

// drawable is s as the fonts can draw it: a letter they do not have is a
// "?", so that nobody takes a shortened name for the whole; a picture
// character is left out.
func drawable(s string) string {
	var buf sfnt.Buffer
	return strings.TrimSpace(strings.Map(func(r rune) rune {
		switch {
		case r == '\n', r == '\u00a0':
			return r
		case unicode.IsSpace(r):
			return ' '
		}
		if g, err := face.GlyphIndex(&buf, r); err == nil && g != 0 && r <= 0xFFFF && string(r) != pages {
			return r
		}
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			return '?'
		}
		return -1
	}, s))
}

type page struct {
	*fpdf.Fpdf
	d             *Doc
	width, bottom float64
	widths        []float64
}

func (p *page) ink(c rgb)  { p.SetTextColor(c[0], c[1], c[2]) }
func (p *page) fill(c rgb) { p.SetFillColor(c[0], c[1], c[2]) }

func (p *page) font(style string, size float64) { p.SetFont("go", style, size) }

// line writes one line in a box, shortened when it does not fit.
func (p *page) line(x, y, w, h float64, s, align string) {
	room := w - 2*p.GetCellMargin()
	if p.GetStringWidth(s) > room {
		r := []rune(s)
		for len(r) > 0 && p.GetStringWidth(string(r)+"…") > room {
			r = r[:len(r)-1]
		}
		s = strings.TrimRight(string(r), " ") + "…"
	}
	p.SetXY(x, y)
	p.CellFormat(w, h, s, "", 0, align, false, 0, "")
}

// WritePDF writes the prepared table as a PDF.
func (d *Doc) WritePDF(w io.Writer) error {
	orientation, wide, high := "P", 210.0, 297.0
	if d.landscape() {
		orientation, wide, high = "L", 297.0, 210.0
	}
	p := &page{Fpdf: fpdf.New(orientation, "mm", "A4", ""), d: d, width: wide - 2*margin, bottom: high - 17}
	p.AddUTF8FontFromBytes("go", "", goregular.TTF)
	p.AddUTF8FontFromBytes("go", "B", gobold.TTF)
	p.SetTitle(d.Title, true)
	p.SetAuthor(d.Author, true)
	p.SetSubject(d.Company, true)
	p.SetCreator("Messora", true)
	p.SetCreationDate(d.At)
	p.SetMargins(margin, margin, margin)
	p.SetAutoPageBreak(false, 0)
	p.AliasNbPages(pages)
	p.SetFooterFunc(func() { p.footer(high) })
	p.AddPage()
	p.SetCellMargin(0)
	p.letterhead()
	p.cards()
	p.columns()
	p.head()
	for n, r := range d.Rows {
		if n == len(d.Rows)-1 && n > 0 {
			// The totals never stand alone on a page.
			if need := (lineH + 2*pad) * float64(1+len(d.totals)); p.GetY()+need > p.bottom {
				p.AddPage()
				p.SetY(margin)
				p.head()
			}
		}
		p.row(n, r)
	}
	for _, t := range d.totals {
		p.total(t)
	}
	return p.Output(w)
}

// letterhead: the logo (or the name's first letter) and the name on the
// left, the day and the author on the right, the title below.
func (p *page) letterhead() {
	d, y, x := p.d, margin, margin
	const h = 13.0
	drawn := false
	if cfg, _, err := image.DecodeConfig(bytes.NewReader(d.Logo)); err == nil && cfg.Width > 0 && cfg.Height > 0 {
		o := fpdf.ImageOptions{ImageType: "PNG"}
		p.RegisterImageOptionsReader("logo", o, bytes.NewReader(d.Logo))
		if drawn = p.Ok(); drawn {
			k := math.Min(46/float64(cfg.Width), h/float64(cfg.Height))
			w, lh := float64(cfg.Width)*k, float64(cfg.Height)*k
			p.ImageOptions("logo", x, y+(h-lh)/2, w, lh, false, o, 0, "")
			x += w + 4
		} else {
			p.ClearError()
		}
	}
	company := drawable(d.Company)
	if first := []rune(company); !drawn && len(first) > 0 {
		p.fill(brand)
		p.RoundedRect(x, y, h, h, 3, "1234", "F")
		p.font("B", 17)
		p.ink(white)
		p.line(x, y, h, h, string(first[:1]), "C")
		x += h + 4
	}
	const side = 78.0
	p.font("B", 13)
	p.ink(night)
	p.line(x, y, margin+p.width-side-x-4, h, company, "L")
	layout, _ := d.dateLayout()
	right := margin + p.width - side
	p.font("B", 9)
	p.ink(ink)
	p.line(right, y+1.6, side, 4.6, d.At.In(d.Zone).Format(layout+"  15:04"), "R")
	if d.Author != "" {
		p.font("", 8.5)
		p.ink(muted)
		p.line(right, y+6.6, side, 4.6, d.word("author")+": "+drawable(d.Author), "R")
	}
	y += h + 5
	p.SetDrawColor(rule[0], rule[1], rule[2])
	p.SetLineWidth(0.25)
	p.Line(margin, y, margin+p.width, y)
	p.fill(brand)
	p.RoundedRect(margin, y-0.5, 24, 1, 0.5, "1234", "F")
	y += 7
	p.font("B", 20)
	p.ink(night)
	for _, s := range p.wrap(drawable(d.Title), p.width, 3) {
		p.line(margin, y, p.width, 9, s, "L")
		y += 9
	}
	if d.Description != "" {
		y++
		p.font("", 10)
		p.ink(muted)
		for _, s := range p.wrap(drawable(d.Description), p.width, 3) {
			p.line(margin, y, p.width, 5.2, s, "L")
			y += 5.2
		}
	}
	if n := d.note(); n != "" {
		y += 3
		p.font("B", 8.5)
		p.fill(cream)
		p.RoundedRect(margin, y, p.GetStringWidth(n)+8, 7, 3.5, "1234", "F")
		p.ink(amber)
		p.line(margin+4, y, p.width-8, 7, n, "L")
		y += 7
	}
	p.SetY(y + 5)
}

// cards are the number of rows and the first totals, large.
func (p *page) cards() {
	d := p.d
	type card struct{ label, value string }
	list := []card{{d.word("records"), d.number(float64(len(d.Rows)), 0)}}
	for _, t := range d.totals {
		if t.kind == Count {
			continue
		}
		for i, v := range t.cells {
			if v == nil || len(list) == maxCards {
				continue
			}
			label := drawable(d.Columns[i].Label)
			if t.kind == Average {
				label += " (" + strings.ToLower(d.word(Average)) + ")"
			}
			list = append(list, card{label, d.show(v, i, d.Columns[i].Kind)})
		}
	}
	const between, h = 4.0, 19.0
	n := float64(max(len(list), 3)) // one or two stay cards, not bands
	w := (p.width - between*(n-1)) / n
	y := p.GetY()
	for n, c := range list {
		x := margin + float64(n)*(w+between)
		back, front := fog, night
		if n == 0 {
			back, front = tint, brand
		}
		p.fill(back)
		p.RoundedRect(x, y, w, h, 2.5, "1234", "F")
		p.font("", 8)
		p.ink(muted)
		p.line(x+4, y+3, w-8, 4.5, c.label, "L")
		size := 15.0
		for p.font("B", size); size > 9 && p.GetStringWidth(c.value) > w-8; p.font("B", size) {
			size--
		}
		p.ink(front)
		p.line(x+4, y+8.6, w-8, 7, c.value, "L")
	}
	p.SetY(y + h + 6)
}

func (p *page) footer(high float64) {
	y := high - 13
	p.SetDrawColor(rule[0], rule[1], rule[2])
	p.SetLineWidth(0.2)
	p.Line(margin, y, margin+p.width, y)
	p.font("", 7.5)
	p.ink(muted)
	left := drawable(p.d.Title)
	if c := drawable(p.d.Company); c != "" {
		left = c + "  ·  " + left
	}
	p.line(margin, y+1.8, p.width-44, 5, left, "L")
	p.SetXY(margin+p.width-40, y+1.8)
	p.CellFormat(40, 5, p.d.word("page")+" "+p.d.number(float64(p.PageNo()), 0)+" / "+pages, "", 0, "R", false, 0, "")
}

// columns shares the width out by what the columns hold.
func (p *page) columns() {
	d := p.d
	p.widths = make([]float64, len(d.Columns)+1)
	p.font("", 8)
	p.widths[0] = math.Max(9, p.GetStringWidth(d.number(float64(len(d.Rows)), 0))+2*gap)
	for _, t := range d.totals {
		p.font("B", 8)
		p.widths[0] = math.Max(p.widths[0], p.GetStringWidth(d.word(t.kind))+2*gap)
	}
	want, least := make([]float64, len(d.Columns)), make([]float64, len(d.Columns))
	sum := 0.0
	for i, c := range d.Columns {
		p.font("B", 8)
		for w := range strings.FieldsSeq(drawable(c.Label)) {
			least[i] = math.Max(least[i], p.GetStringWidth(w)+2*gap)
		}
		want[i] = math.Min(p.GetStringWidth(drawable(c.Label))+2*gap, 40)
		for _, t := range d.totals {
			want[i] = math.Max(want[i], p.GetStringWidth(d.show(t.cells[i], i, c.Kind))+2*gap)
		}
		p.font("", 8)
		for _, r := range d.Rows[:min(len(d.Rows), 300)] {
			w := p.GetStringWidth(drawable(d.show(r[i], i, c.Kind))) + 4
			want[i] = math.Max(want[i], math.Min(w, 80))
		}
		if c.Kind != Text { // figures and days are never broken
			least[i] = math.Max(least[i], want[i])
		}
		want[i] = math.Max(want[i], least[i])
		sum += want[i]
	}
	room := p.width - p.widths[0]
	for i := range want {
		switch flex := sum - total(least); {
		case sum <= room:
			p.widths[i+1] = want[i] * room / sum
		case flex > 0 && total(least) < room:
			p.widths[i+1] = least[i] + (want[i]-least[i])*(room-total(least))/flex
		default:
			p.widths[i+1] = want[i] * room / sum
		}
	}
}

func total(v []float64) (s float64) {
	for _, x := range v {
		s += x
	}
	return s
}

// wrap breaks s into at most n lines of width w.
func (p *page) wrap(s string, w float64, n int) []string {
	if s == "" {
		return nil
	}
	lines := p.SplitText(s, w)
	if len(lines) > n {
		lines = lines[:n]
		lines[n-1] = strings.TrimRight(lines[n-1], " ") + "…"
	}
	return lines
}

func (d *Doc) align(i int) string {
	if d.Columns[i].numeric() {
		return "R"
	}
	return "L"
}

// head writes the headings on a band with round corners.
func (p *page) head() {
	y, h := p.GetY(), lineH+2*2.1
	p.font("B", 8)
	lines := make([][]string, len(p.d.Columns))
	for i, c := range p.d.Columns {
		lines[i] = p.wrap(drawable(c.Label), p.widths[i+1]-2*gap, 3)
		h = math.Max(h, float64(len(lines[i]))*lineH+2*2.1)
	}
	p.fill(tint)
	p.RoundedRect(margin, y, p.width, h, 2, "1234", "F")
	p.ink(brand)
	p.line(margin+gap, y+(h-lineH)/2, p.widths[0]-gap, lineH, "#", "L")
	x := margin + p.widths[0]
	for i := range lines {
		top := y + (h-float64(len(lines[i]))*lineH)/2
		for j, s := range lines[i] {
			p.line(x+gap, top+float64(j)*lineH, p.widths[i+1]-2*gap, lineH, s, p.d.align(i))
		}
		x += p.widths[i+1]
	}
	p.SetY(y + h + 0.6)
}

// cells writes a row of texts; it starts a new page, with the headings
// again, when they do not fit. values are the row's, for what is drawn
// instead of written.
func (p *page) cells(first string, texts []string, values []any, striped, bold bool) {
	style := ""
	if bold {
		style = "B"
	}
	p.font(style, 8.5)
	lines := make([][]string, len(texts))
	h := lineH + 2*pad
	for i, s := range texts {
		lines[i] = p.wrap(s, p.widths[i+1]-2*gap, maxLines)
		h = math.Max(h, float64(len(lines[i]))*lineH+2*pad)
	}
	if p.GetY()+h > p.bottom {
		p.AddPage()
		p.SetY(margin)
		p.head()
		p.font(style, 8.5)
	}
	y := p.GetY()
	switch {
	case bold:
		p.fill(fog)
		p.Rect(margin, y, p.width, h, "F")
	case striped:
		p.fill(zebra)
		p.Rect(margin, y+0.1, p.width, h-0.1, "F")
	}
	p.ink(muted)
	if bold {
		p.ink(brand)
	}
	p.line(margin+gap, y+pad, p.widths[0]-gap, lineH, first, "L")
	x := margin + p.widths[0]
	for i := range lines {
		p.ink(ink)
		if bold {
			p.ink(night)
		}
		if b, ok := values[i].(bool); ok {
			p.pill(x+gap, y+pad, texts[i], b)
			x += p.widths[i+1]
			continue
		}
		for j, s := range lines[i] {
			p.line(x+gap, y+pad+float64(j)*lineH, p.widths[i+1]-2*gap, lineH, s, p.d.align(i))
		}
		x += p.widths[i+1]
	}
	p.SetDrawColor(rule[0], rule[1], rule[2])
	p.SetLineWidth(0.15)
	p.Line(margin, y+h, margin+p.width, y+h)
	p.SetY(y + h)
}

// pill is a yes or no.
func (p *page) pill(x, y float64, s string, yes bool) {
	back, front := fog, muted
	if yes {
		back, front = mint, green
	}
	p.font("B", 7.5)
	w := p.GetStringWidth(s) + 5
	p.fill(back)
	p.RoundedRect(x, y-0.1, w, lineH+0.2, 2.2, "1234", "F")
	p.ink(front)
	p.line(x, y, w, lineH, s, "C")
	p.font("", 8.5)
}

func (p *page) row(n int, r []any) {
	texts := make([]string, len(r))
	for i, v := range r {
		texts[i] = drawable(p.d.show(v, i, p.d.Columns[i].Kind))
	}
	p.cells(p.d.number(float64(n+1), 0), texts, r, n%2 == 1, false)
}

func (p *page) total(t totalRow) {
	texts := make([]string, len(t.cells))
	for i, v := range t.cells {
		if x, ok := v.(float64); ok && t.kind == Count {
			texts[i] = p.d.number(x, 0)
			continue
		}
		texts[i] = p.d.show(v, i, p.d.Columns[i].Kind)
	}
	p.cells(p.d.word(t.kind), texts, t.cells, false, true)
}

// logoScale fits a logo into the sheet's first row.
func logoScale(png []byte) float64 {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(png))
	if err != nil || cfg.Width == 0 || cfg.Height == 0 {
		return 1
	}
	return math.Min(1, math.Min(180/float64(cfg.Width), 50/float64(cfg.Height)))
}
