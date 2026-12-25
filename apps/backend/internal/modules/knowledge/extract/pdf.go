package extract

import (
	"io"
	"math"
	"strings"
	"unicode/utf8"

	"github.com/ledongthuc/pdf"
)

// maxPages is how many pages of a PDF are read.
const maxPages = 2000

// readPDF reads the text of a PDF page by page. The library reads the
// file's objects, fonts and character maps; the text operators are followed
// here, because the library's own walk adds a stray character after some
// lines, joins table cells and leaves out form objects.
func readPDF(f io.ReaderAt, size int64) (t Text, err error) {
	defer func() {
		if recover() != nil {
			t, err = Text{}, ErrBroken
		}
	}()
	r, err := pdf.NewReader(f, size)
	if err != nil {
		if strings.Contains(err.Error(), "password") || strings.Contains(err.Error(), "encrypt") {
			return Text{}, ErrPassword
		}
		return Text{}, ErrBroken
	}
	var w builder
	n := r.NumPage()
	for i := 1; i <= min(n, maxPages) && !w.full; i++ {
		readPage(r, i, &w)
	}
	w.full = w.full || n > maxPages
	title := ""
	if info := r.Trailer().Key("Info"); !info.IsNull() {
		title = info.Key("Title").Text()
	}
	return finish(title, &w)
}

// readPage adds a page's text; a page that cannot be parsed gives what was
// read before the error.
func readPage(r *pdf.Reader, i int, w *builder) {
	defer func() { _ = recover() }()
	p := r.Page(i)
	if p.V.IsNull() {
		return
	}
	pr := pageReader{w: w}
	defer func() { pr.w.write("\n\n") }()
	pr.run(p.V.Key("Contents"), p.Resources(), identity, 0)
}

// font is a font with the widths of its characters.
type font struct {
	pdf.Font
	// composite fonts take two bytes per character; their widths stand in
	// the descendant font, by ranges (W) with a default (DW).
	composite bool
	wide      map[int]float64
	normal    float64
}

func newFont(v pdf.Value) *font {
	f := &font{Font: pdf.Font{V: v}}
	if v.Key("Subtype").Name() != "Type0" {
		return f
	}
	f.composite, f.wide, f.normal = true, map[int]float64{}, 1000
	d := v.Key("DescendantFonts").Index(0)
	if dw := d.Key("DW"); !dw.IsNull() {
		f.normal = dw.Float64()
	}
	w := d.Key("W")
	for i := 0; i+1 < w.Len() && len(f.wide) < 1<<16; {
		first := int(w.Index(i).Int64())
		if next := w.Index(i + 1); next.Kind() == pdf.Array {
			for j := range min(next.Len(), 1<<16) {
				f.wide[first+j] = next.Index(j).Float64()
			}
			i += 2
			continue
		}
		last, width := int(w.Index(i+1).Int64()), w.Index(i+2).Float64()
		for c := first; c <= min(last, first+1<<16); c++ {
			f.wide[c] = width
		}
		i += 3
	}
	return f
}

// width is the width of raw in thousandths of the font size; known is false
// when the font does not tell it.
func (f *font) width(raw string) (sum float64, known bool) {
	if f.composite {
		for i := 0; i+1 < len(raw); i += 2 {
			w, ok := f.wide[int(raw[i])<<8|int(raw[i+1])]
			if !ok {
				w = f.normal
			}
			sum += w
		}
		return sum, true
	}
	known = true
	for i := range len(raw) {
		w := f.Width(int(raw[i]))
		known = known && w != 0
		sum += w
	}
	return sum, known
}

type mat [6]float64

var identity = mat{1, 0, 0, 1, 0, 0}

// mul is a followed by b.
func (a mat) mul(b mat) mat {
	return mat{a[0]*b[0] + a[1]*b[2], a[0]*b[1] + a[1]*b[3], a[2]*b[0] + a[3]*b[2], a[2]*b[1] + a[3]*b[3],
		a[4]*b[0] + a[5]*b[2] + b[4], a[4]*b[1] + a[5]*b[3] + b[5]}
}

// textState is the part of the graphics state that places text.
type textState struct {
	ctm                    mat
	font                   *font
	enc                    pdf.TextEncoding
	size, char, word, lead float64
	scale                  float64
	mode                   int64
}

type pageReader struct {
	w *builder
	// Where the last text ended, on the page.
	x, y, h float64
	any     bool
}

func (p *pageReader) run(contents, resources pdf.Value, ctm mat, depth int) {
	if contents.IsNull() || depth > 5 {
		return
	}
	st := textState{ctm: ctm, scale: 1}
	var stack []textState
	tm, tlm := identity, identity
	fonts := map[string]*font{}
	next := func(tx, ty float64) { tlm = mat{1, 0, 0, 1, tx, ty}.mul(tlm); tm = tlm }
	show := func(raw string) {
		if st.enc == nil {
			return
		}
		s := st.enc.Decode(raw)
		at := tm.mul(st.ctm)
		width, known := st.font.width(raw)
		width *= st.size / 1000
		chars := float64(utf8.RuneCountInString(s))
		if !known || width == 0 {
			width = chars * st.size * 0.5 // no widths in the font: a guess
		}
		width += chars*st.char + float64(strings.Count(s, " "))*st.word
		p.place(s, at, st.size, known)
		tm = mat{1, 0, 0, 1, width * st.scale, 0}.mul(tm)
		end := tm.mul(st.ctm)
		p.x, p.y = end[4], end[5]
	}
	pdf.Interpret(contents, func(stk *pdf.Stack, op string) {
		args := make([]pdf.Value, stk.Len())
		for i := len(args) - 1; i >= 0; i-- {
			args[i] = stk.Pop()
		}
		num := func(i int) float64 {
			if i < len(args) {
				return args[i].Float64()
			}
			return 0
		}
		if p.w.full {
			return
		}
		switch op {
		case "q":
			if len(stack) < 1000 {
				stack = append(stack, st)
			}
		case "Q":
			if n := len(stack); n > 0 {
				st, stack = stack[n-1], stack[:n-1]
			}
		case "cm":
			st.ctm = mat{num(0), num(1), num(2), num(3), num(4), num(5)}.mul(st.ctm)
		case "BT":
			tm, tlm = identity, identity
		case "Tf":
			if len(args) != 2 {
				return
			}
			name := args[0].Name()
			f, ok := fonts[name]
			if !ok {
				f = newFont(resources.Key("Font").Key(name))
				fonts[name] = f
			}
			st.font, st.enc, st.size = f, f.Encoder(), num(1)
		case "Tc":
			st.char = num(0)
		case "Tw":
			st.word = num(0)
		case "Tz":
			st.scale = num(0) / 100
		case "TL":
			st.lead = num(0)
		case "Tr":
			st.mode = int64(num(0))
		case "Td":
			next(num(0), num(1))
		case "TD":
			st.lead = -num(1)
			next(num(0), num(1))
		case "Tm":
			tlm = mat{num(0), num(1), num(2), num(3), num(4), num(5)}
			tm = tlm
		case "T*":
			next(0, -st.lead)
		case "Tj":
			if len(args) > 0 {
				show(args[0].RawString())
			}
		case "'", "\"":
			if op == "\"" {
				st.word, st.char = num(0), num(1)
			}
			next(0, -st.lead)
			if len(args) > 0 {
				show(args[len(args)-1].RawString())
			}
		case "TJ":
			if len(args) == 0 {
				return
			}
			for i := range args[0].Len() {
				if v := args[0].Index(i); v.Kind() == pdf.String {
					show(v.RawString())
				} else {
					tm = mat{1, 0, 0, 1, -v.Float64() / 1000 * st.size * st.scale, 0}.mul(tm)
				}
			}
		case "Do":
			if len(args) == 0 {
				return
			}
			o := resources.Key("XObject").Key(args[0].Name())
			if o.Key("Subtype").Name() != "Form" {
				return
			}
			m := identity
			if a := o.Key("Matrix"); a.Len() == 6 {
				for i := range m {
					m[i] = a.Index(i).Float64()
				}
			}
			res := o.Key("Resources")
			if res.IsNull() {
				res = resources
			}
			p.run(o, res, m.mul(st.ctm), depth+1)
		}
	})
}

// place writes s with what separates it from the text before: nothing, a
// space, a new line or a new paragraph, by where both stand on the page.
func (p *pageReader) place(s string, at mat, size float64, known bool) {
	s = strings.Map(func(r rune) rune {
		if r == 0 {
			return -1
		}
		return r
	}, s)
	h := size * math.Hypot(at[2], at[3])
	if h <= 0 {
		h = size
	}
	if s == "" || h <= 0 {
		return
	}
	if p.any {
		// The writing direction may be turned: measure along and across it.
		l := math.Hypot(at[0], at[1])
		if l == 0 {
			l = 1
		}
		ux, uy := at[0]/l, at[1]/l
		dx, dy := at[4]-p.x, at[5]-p.y
		along, across := dx*ux+dy*uy, math.Abs(-dx*uy+dy*ux)
		line := max(h, p.h)
		gap := 0.2
		if !known {
			gap = 0.8 // the width before was guessed
		}
		switch {
		case across > 1.9*line:
			p.w.write("\n\n")
		case across > 0.5*line:
			p.w.write("\n")
		case along > gap*h || along < -2*h:
			p.w.write(" ")
		}
	}
	p.w.write(s)
	p.any, p.h = true, h
}
