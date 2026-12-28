package campaigns

import (
	"bytes"
	"io"
	"math"
	"strings"

	"github.com/go-pdf/fpdf"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/goregular"
	"golang.org/x/image/font/sfnt"
)

// The comparison as a PDF for people who do not use the panel: A4, light
// colours for printing, the company's name and logo, the key figures with
// their counts, charts, tables whose rows are never cut, and the same notes
// about chance and comparability as the screen.

// pdfSeries are the columns' colours; the lines of the chart also differ in
// their dashes, so the page still works in black and white.
var pdfSeries = []rgb{pdfIndigo, pdfTeal, pdfAmber, pdfCoral, {0x8E, 0x51, 0xFF}, {0x00, 0x8C, 0xA8}, {0xC0, 0x2B, 0x7A}, {0x5A, 0x64, 0x7A}}

var pdfDashes = [][]float64{{}, {3, 1.5}, {1, 1.2}, {5, 1.5, 1, 1.5}, {6, 2}, {2, 2}, {4, 1, 1, 1, 1, 1}, {0.6, 0.9}}

// pdfPages stands for the number of pages until it is known; one character,
// so that the line stays aligned to the right.
const pdfPages = "¤"

// pdfColumns is how many columns fit beside the names on one page.
const pdfColumns = 4

type comparePDF struct {
	reportPDF
	d *compareDoc
}

var pdfFace = func() *sfnt.Font {
	f, err := sfnt.Parse(goregular.TTF)
	if err != nil {
		panic(err)
	}
	return f
}()

// clean leaves out characters the font cannot draw (emoji).
func clean(s string) string {
	var buf sfnt.Buffer
	return strings.TrimSpace(strings.Map(func(r rune) rune {
		if r == '\n' {
			return r
		}
		if g, err := pdfFace.GlyphIndex(&buf, r); err != nil || g == 0 || r > 0xFFFF || string(r) == pdfPages {
			return -1
		}
		return r
	}, s))
}

// cleaned is the document with drawable texts only.
func (d *compareDoc) cleaned() *compareDoc {
	x := *d
	x.company = clean(d.company)
	x.Columns, x.Campaigns = append([]CompareColumn{}, d.Columns...), append([]CompareCampaign{}, d.Campaigns...)
	named := func(s string) string {
		if c := clean(s); c != "" {
			return c
		}
		return "—"
	}
	for i := range x.Columns {
		x.Columns[i].Name = named(x.Columns[i].Name)
	}
	for i := range x.Campaigns {
		x.Campaigns[i].Name = named(x.Campaigns[i].Name)
	}
	return &x
}

func (d *compareDoc) writePDF(w io.Writer) error {
	d = d.cleaned()
	p := &comparePDF{reportPDF: reportPDF{Fpdf: fpdf.New("P", "mm", "A4", "")}, d: d}
	p.AddUTF8FontFromBytes("go", "", goregular.TTF)
	p.AddUTF8FontFromBytes("go", "B", gobold.TTF)
	p.SetTitle(d.title(), true)
	p.SetAuthor(d.company, true)
	p.SetCreator("Messora", true)
	p.SetMargins(pdfLeft, 16, pdfLeft)
	p.SetAutoPageBreak(false, 0)
	p.AliasNbPages(pdfPages)
	p.SetFooterFunc(p.footer)
	p.AddPage()
	p.header()
	p.keyRates()
	p.figures()
	p.curve()
	p.chance()
	p.differences()
	p.failures()
	p.messages()
	p.campaigns()
	p.notes()
	return p.Output(w)
}

func (p *comparePDF) footer() {
	p.draw(pdfLine)
	p.SetLineWidth(0.2)
	p.Line(pdfLeft, 284, pdfLeft+pdfWidth, 284)
	p.font("", 7.5)
	p.ink(pdfMuted)
	left := p.d.title()
	if p.d.company != "" {
		left = p.d.company + "  ·  " + left
	}
	p.text(pdfLeft-1, 286, 90, 5, left, "L")
	p.SetXY(pdfLeft+90, 286)
	p.CellFormat(pdfWidth-90, 5, p.d.l.t("page", "page", p.d.l.num(int64(p.PageNo())), "pages", pdfPages), "", 0, "R", false, 0, "")
}

func (p *comparePDF) header() {
	d := p.d
	y := 14.0
	x := pdfLeft
	if len(d.logo) > 0 {
		info := p.RegisterImageOptionsReader("logo", fpdf.ImageOptions{ImageType: "PNG"}, bytes.NewReader(d.logo))
		if p.Ok() && info != nil {
			k := math.Min(44/info.Width(), 14/info.Height())
			w, h := info.Width()*k, info.Height()*k
			p.ImageOptions("logo", x, y+(14-h)/2, w, h, false, fpdf.ImageOptions{ImageType: "PNG"}, 0, "")
			x += w + 4
		} else {
			p.ClearError()
		}
	}
	if d.company != "" {
		p.font("B", 11)
		p.ink(pdfInk)
		p.text(x-1, y, pdfLeft+pdfWidth-x, 14, d.company, "L")
	}
	y += 18
	p.fill(pdfIndigo)
	p.Rect(pdfLeft, y, pdfWidth, 0.8, "F")
	y += 5
	p.font("B", 19)
	p.ink(pdfNight)
	p.text(pdfLeft-1, y, pdfWidth, 9, d.title(), "L")
	p.SetY(y + 12)
	for _, x := range d.info() {
		if x[0] == d.l.t("company") {
			continue
		}
		p.fact(x[0], clean(x[1]), 44)
	}
}

// fact writes a name and its value, which may take several lines.
func (p *comparePDF) fact(name, value string, w float64) {
	p.font("", 9)
	lines := p.SplitText(value, pdfWidth-w-2)
	h := float64(max(1, len(lines))) * 4.6
	p.room(h + 1)
	y := p.GetY()
	p.ink(pdfMuted)
	p.text(pdfLeft-1, y, w, 4.6, name, "L")
	p.ink(pdfInk)
	for i, s := range lines {
		p.text(pdfLeft+w-1, y+float64(i)*4.6, pdfWidth-w+1, 4.6, s, "L")
	}
	p.SetY(y + h + 1)
}

// paragraph writes a text over the full width, indented by a dot.
func (p *comparePDF) paragraph(s string) {
	p.font("", 9)
	lines := p.SplitText(clean(s), pdfWidth-6)
	h := float64(len(lines)) * 4.6
	p.room(h + 1.6)
	y := p.GetY()
	p.fill(pdfBlue)
	p.Circle(pdfLeft+1.2, y+2.3, 0.8, "F")
	p.ink(pdfInk)
	for i, x := range lines {
		p.text(pdfLeft+3, y+float64(i)*4.6, pdfWidth-3, 4.6, x, "L")
	}
	p.SetY(y + h + 1.6)
}

func (p *comparePDF) color(i int) rgb { return pdfSeries[i%len(pdfSeries)] }

// keyRates draws the rates people decide by, one bar per column.
func (p *comparePDF) keyRates() {
	d := p.d
	n := float64(len(d.Columns))
	hint := ""
	if !d.single() {
		hint = d.l.t("bars_hint")
	}
	p.section(d.l.t("rates"), hint, 10+n*6)
	for _, key := range []string{"delivery", "read", "reply", "positive", "opt_out"} {
		top := 0.0
		for _, c := range d.Columns {
			if v := c.Figures.rate(key).Value; v != nil {
				top = math.Max(top, *v)
			}
		}
		if top == 0 {
			continue
		}
		if d.single() {
			top = 1
		}
		p.room(6 + n*6)
		y := p.GetY()
		p.font("B", 9.5)
		p.ink(pdfInk)
		p.text(pdfLeft-1, y, pdfWidth, 5, d.l.t("rate_"+key), "L")
		y += 5.6
		const label, value = 48.0, 48.0
		full := pdfWidth - label - value
		for i, c := range d.Columns {
			r := c.Figures.rate(key)
			p.font("", 8.5)
			p.ink(pdfInk)
			p.text(pdfLeft-1, y, label, 4.6, c.Name, "L")
			p.fill(pdfFog)
			p.Rect(pdfLeft+label, y+0.7, full, 3.4, "F")
			if r.Value != nil && *r.Value > 0 {
				p.fill(p.color(i))
				p.Rect(pdfLeft+label, y+0.7, math.Max(0.4, full**r.Value/top), 3.4, "F")
			}
			p.font("B", 9)
			p.ink(pdfNight)
			p.text(pdfLeft+label+full, y, 17, 4.6, d.l.pct(r.Value), "R")
			p.font("", 7.5)
			p.ink(pdfMuted)
			p.text(pdfLeft+label+full+17, y, 31, 4.6, d.l.num(r.Count)+" / "+d.l.num(r.Of), "R")
			y += 5.6
		}
		p.SetY(y + 2)
	}
}

type pdfCell struct{ main, sub string }

// grid draws a table whose rows are never cut; the head is repeated on a
// new page, and a table that fits on one page is not split. The first left
// columns are texts, the others numbers.
func (p *comparePDF) grid(title string, head []string, widths []float64, rows [][]pdfCell, left int, tall bool) {
	h := 6.0
	if tall {
		h = 8.6
	}
	const headH = 9.0
	drawHead := func() {
		y := p.GetY()
		p.fill(pdfFog)
		p.Rect(pdfLeft, y, pdfWidth, headH, "F")
		p.font("B", 8)
		p.ink(pdfInk)
		x := pdfLeft
		for i, s := range head {
			align := "R"
			if i < left {
				align = "L"
			}
			lines := p.SplitText(s, widths[i]-2.4)
			if len(lines) > 2 {
				lines = []string{lines[0], p.fit(strings.Join(lines[1:], " "), widths[i])}
			}
			top := y + (headH-float64(len(lines))*3.6)/2
			for j, t := range lines {
				p.text(x, top+float64(j)*3.6, widths[i], 3.6, t, align)
			}
			x += widths[i]
		}
		p.SetY(y + headH)
	}
	need := headH + h*float64(len(rows))
	if need > pdfFoot-18-16 {
		need = headH + 3*h
	}
	if title != "" {
		p.section(title, "", need)
	} else {
		p.room(need)
	}
	drawHead()
	for _, r := range rows {
		if p.GetY()+h > pdfFoot {
			p.AddPage()
			p.SetY(18)
			drawHead()
		}
		y, x := p.GetY(), pdfLeft
		for i, c := range r {
			align := "R"
			p.font("", 8.5)
			p.ink(pdfInk)
			if i < left {
				align = "L"
			}
			if c.sub == "" {
				p.text(x, y, widths[i], h, c.main, align)
			} else {
				p.text(x, y+0.7, widths[i], 4, c.main, align)
				p.font("", 7)
				p.ink(pdfMuted)
				p.text(x, y+4.4, widths[i], 3.4, c.sub, align)
			}
			x += widths[i]
		}
		p.draw(pdfLine)
		p.SetLineWidth(0.15)
		p.Line(pdfLeft, y+h, pdfLeft+pdfWidth, y+h)
		p.SetY(y + h)
	}
	p.SetY(p.GetY() + 3)
}

// figures are all numbers, at most pdfColumns columns to a table.
func (p *comparePDF) figures() {
	d, l := p.d, p.d.l
	rate := map[string][2]string{"delivered": {"delivery", "sent"}, "read": {"read", "delivered"}, "replied": {"reply", "delivered"},
		"positive": {"positive", "delivered"}, "negative": {"negative", "delivered"}, "neutral": {"neutral", "delivered"},
		"tapped": {"tap", "delivered"}, "opted_out": {"opt_out", "delivered"}, "failed": {"failed", ""}}
	count := func(key string, f Figures) int64 {
		return map[string]int64{"audience": f.Audience, "blocked": f.Blocked, "sent": f.Sent, "retrying": f.Retrying, "pending": f.Pending,
			"cancelled": f.Cancelled, "unknown": f.Unknown, "failed": f.Failed}[key]
	}
	always := []string{"audience", "sent", "delivered", "read", "replied", "failed"}
	for from := 0; from < len(d.Columns); from += pdfColumns {
		cols := d.Columns[from:min(len(d.Columns), from+pdfColumns)]
		title := ""
		if from == 0 {
			title = l.t("key_figures")
		}
		head, widths := []string{""}, []float64{58}
		if len(cols) == 1 {
			widths[0] = 118
		}
		for _, c := range cols {
			head, widths = append(head, c.Name), append(widths, (pdfWidth-widths[0])/float64(len(cols)))
		}
		var rows [][]pdfCell
		if d.Kind == "labels" {
			r := []pdfCell{{main: l.t("campaign_count")}}
			for _, c := range cols {
				r = append(r, pdfCell{main: l.num(int64(len(c.CampaignIDs)))})
			}
			rows = append(rows, r)
		}
		for _, key := range []string{"audience", "blocked", "sent", "delivered", "read", "replied", "positive", "neutral", "negative", "tapped", "opted_out",
			"failed", "retrying", "pending", "cancelled", "unknown"} {
			r, some := []pdfCell{{main: l.t(key)}}, false
			for _, a := range always {
				some = some || a == key
			}
			for _, c := range cols {
				if k, ok := rate[key]; ok {
					x := c.Figures.rate(k[0])
					some = some || x.Count > 0
					r = append(r, pdfCell{l.pct(x.Value), l.num(x.Count) + " / " + l.num(x.Of)})
				} else {
					n := count(key, c.Figures)
					some = some || n > 0
					r = append(r, pdfCell{main: l.num(n)})
				}
			}
			if some {
				rows = append(rows, r)
			}
		}
		for _, cur := range d.currencies() {
			add := func(key string, f func(Money) *float64) {
				r, some := []pdfCell{{main: l.t(key)}}, false
				for _, c := range cols {
					var v *float64
					if m, ok := c.Figures.money(cur); ok {
						v = f(m)
					}
					some = some || v != nil
					r = append(r, pdfCell{main: l.money(v, cur)})
				}
				if some {
					rows = append(rows, r)
				}
			}
			add("cost", amountOf)
			add("per_delivered", func(m Money) *float64 { return m.PerDelivered })
			add("per_read", func(m Money) *float64 { return m.PerRead })
			add("per_reply", func(m Money) *float64 { return m.PerReply })
		}
		read, reply := []pdfCell{{main: l.t("read_time")}}, []pdfCell{{main: l.t("reply_time")}}
		for _, c := range cols {
			read, reply = append(read, pdfCell{main: l.minutes(c.Figures.ReadMinutes)}), append(reply, pdfCell{main: l.minutes(c.Figures.ReplyMinutes)})
		}
		p.grid(title, head, widths, append(rows, read, reply), 1, true)
	}
}

// curve draws how the reply rate grew after the start.
func (p *comparePDF) curve() {
	d, l := p.d, p.d.l
	any, top := false, 0.0
	for _, c := range d.Columns {
		if len(c.Figures.ReplyHours) > 0 && c.Figures.Delivered > 0 {
			any = true
			top = math.Max(top, float64(c.Figures.Replied)/float64(c.Figures.Delivered))
		}
	}
	if !any || top == 0 {
		return
	}
	hours := min(max(d.hours(), 6), 168) // a week says it all
	legend := (len(d.Columns) + 1) / 2
	const h, axis = 48.0, 14.0
	p.section(l.t("over_time"), "", h+14+float64(legend)*5)
	p.font("", 8.5)
	p.ink(pdfMuted)
	p.text(pdfLeft-1, p.GetY(), pdfWidth, 4.5, l.t("reply_curve"), "L")
	y := p.GetY() + 6
	w := pdfWidth - axis
	step := niceStep(top)
	ceil := math.Ceil(top/step-1e-9) * step
	p.SetLineWidth(0.15)
	for v := 0.0; v <= ceil+1e-9; v += step {
		at := y + h - h*v/ceil
		p.draw(pdfLine)
		p.Line(pdfLeft+axis, at, pdfLeft+pdfWidth, at)
		p.font("", 7)
		p.ink(pdfMuted)
		p.text(pdfLeft-1, at-2, axis, 4, l.pct(&v), "R")
	}
	every := max(1, int(math.Ceil(float64(hours)/8)))
	for _, n := range []int{1, 2, 3, 6, 12, 24} {
		if n >= every {
			every = n
			break
		}
	}
	for t := 0; t <= hours; t += every {
		p.SetXY(pdfLeft+axis+w*float64(t)/float64(hours)-6, y+h+0.8)
		p.CellFormat(12, 4, l.t("u_hour", "n", l.num(int64(t))), "", 0, "C", false, 0, "")
	}
	for i, c := range d.Columns {
		if c.Figures.Delivered == 0 {
			continue
		}
		p.draw(p.color(i))
		p.SetLineWidth(0.6)
		p.SetDashPattern(pdfDashes[i%len(pdfDashes)], 0)
		var total int64
		px, py := pdfLeft+axis, y+h
		for t := range hours {
			total += repliesAt(c.Figures, t)
			x := pdfLeft + axis + w*float64(t+1)/float64(hours)
			v := y + h - h*float64(total)/float64(c.Figures.Delivered)/ceil
			p.Line(px, py, x, v)
			px, py = x, v
		}
	}
	y += h + 7
	for i, c := range d.Columns {
		x, ly := pdfLeft+float64(i%2)*pdfWidth/2, y+float64(i/2)*5
		p.draw(p.color(i))
		p.SetLineWidth(0.8)
		p.SetDashPattern(pdfDashes[i%len(pdfDashes)], 0)
		p.Line(x, ly+2.3, x+9, ly+2.3)
		p.font("", 8.5)
		p.ink(pdfInk)
		p.text(x+10, ly, pdfWidth/2-11, 4.6, c.Name, "L")
	}
	p.SetDashPattern([]float64{}, 0)
	p.SetLineWidth(0.2)
	p.SetY(y + float64(legend)*5 + 1)
}

// niceStep divides 0…top into at most five round steps.
func niceStep(top float64) float64 {
	raw := top / 4
	base := math.Pow(10, math.Floor(math.Log10(raw)))
	for _, k := range []float64{1, 2, 2.5, 5, 10} {
		if base*k >= raw {
			return base * k
		}
	}
	return base * 10
}

func (p *comparePDF) chance() {
	lines := p.d.chanceLines()
	if len(lines) == 0 {
		return
	}
	p.section(p.d.l.t("chance_title"), "", 14)
	for _, s := range lines {
		p.paragraph(s)
	}
}

func (p *comparePDF) differences() {
	d, l := p.d, p.d.l
	if len(d.Columns) < 2 {
		return
	}
	p.section(l.t("diff_title"), "", 12)
	if len(d.Differences) == 0 {
		p.paragraph(l.t("diff_none"))
		return
	}
	for _, x := range d.Differences {
		p.font("", 8.5)
		h := 5.6
		vals := make([][]string, len(d.Columns))
		for i := range d.Columns {
			vals[i] = p.SplitText(clean(d.differenceValues(x, i)), pdfWidth-62)
			h += float64(max(1, len(vals[i])))*4.4 + 0.6
		}
		p.room(h)
		y := p.GetY()
		p.font("B", 9)
		p.ink(pdfInk)
		p.text(pdfLeft-1, y, pdfWidth, 5, l.or("diff_"+x.Kind, x.Kind), "L")
		y += 5.2
		p.font("", 8.5)
		for i, c := range d.Columns {
			p.ink(pdfMuted)
			p.text(pdfLeft+2, y, 56, 4.4, c.Name, "L")
			p.ink(pdfInk)
			for _, s := range vals[i] {
				p.text(pdfLeft+60, y, pdfWidth-60, 4.4, s, "L")
				y += 4.4
			}
			if len(vals[i]) == 0 {
				y += 4.4
			}
			y += 0.6
		}
		p.SetY(y + 1.5)
	}
}

func (p *comparePDF) failures() {
	d, l := p.d, p.d.l
	var rows [][]pdfCell
	for _, c := range d.Columns {
		for i, f := range c.Figures.Failures {
			if i == 8 {
				break // the Excel file has them all
			}
			v := share(f.Count, c.Figures.Failed)
			rows = append(rows, []pdfCell{{main: c.Name}, {main: d.failureName(f.Class)}, {main: f.Code}, {main: l.num(f.Count)}, {main: l.pct(&v)}})
		}
	}
	if len(rows) == 0 {
		return
	}
	p.grid(l.t("failures"), []string{l.t("name"), l.t("reason"), l.t("code"), l.t("count"), l.t("share_failed")},
		[]float64{44, 76, 18, 14, 26}, rows, 2, false)
}

// messages shows what was sent: each different message once.
func (p *comparePDF) messages() {
	d, l := p.d, p.d.l
	type msg struct {
		t     CompareTemplate
		names []string
	}
	var ms []*msg
	at := map[string]*msg{}
	for _, c := range d.Campaigns {
		key := c.Template.Name + "\x00" + c.Template.Language + "\x00" + filledBody(c.Template)
		if at[key] == nil {
			at[key] = &msg{t: c.Template}
			ms = append(ms, at[key])
		}
		at[key].names = append(at[key].names, c.Name)
	}
	ms = ms[:min(len(ms), 8)]
	const gap = 5.0
	w := (pdfWidth - gap) / 2
	type box struct {
		m    *msg
		body []string
		h    float64
	}
	layout := func(m *msg) box {
		text := clean(filledBody(m.t))
		if m.t.Missing {
			text = l.t("template_missing")
		}
		p.font("", 8.5)
		var body []string
		for _, line := range strings.Split(text, "\n") {
			if line == "" {
				body = append(body, "")
				continue
			}
			body = append(body, p.SplitText(line, w-8)...)
		}
		if len(body) > 16 {
			body = append(body[:15], "…")
		}
		return box{m, body, 20 + float64(len(body))*4.2 + float64(len(m.t.Buttons))*5.4}
	}
	for i := 0; i < len(ms); i += 2 {
		pair := []box{layout(ms[i])}
		if i+1 < len(ms) {
			pair = append(pair, layout(ms[i+1]))
		}
		h := pair[0].h
		if len(pair) == 2 {
			h = math.Max(h, pair[1].h)
		}
		if i == 0 {
			p.section(l.t("messages"), "", h)
		}
		p.room(h)
		top := p.GetY()
		for j, b := range pair {
			x, y := pdfLeft+float64(j)*(w+gap), top
			p.draw(pdfLine)
			p.SetLineWidth(0.25)
			p.box(x, y, w, h-3, 2, "D")
			p.font("B", 8.5)
			p.ink(pdfInk)
			p.text(x+2, y+2, w-4, 4.5, clean(strings.Join(b.m.names, ", ")), "L")
			p.font("", 7.5)
			p.ink(pdfMuted)
			sub := b.m.t.Name + " (" + b.m.t.Language + ")"
			if b.m.t.Header != "none" && !b.m.t.Missing {
				sub += "  ·  " + l.t("h_label") + ": " + l.or("h_"+b.m.t.Header, b.m.t.Header)
			}
			p.text(x+2, y+6.5, w-4, 4, sub, "L")
			y += 13
			p.font("", 8.5)
			p.ink(pdfInk)
			for _, s := range b.body {
				p.text(x+2, y, w-4, 4.2, s, "L")
				y += 4.2
			}
			for _, s := range b.m.t.Buttons {
				y += 0.8
				p.draw(pdfLine)
				p.Line(x+3, y, x+w-3, y)
				p.ink(pdfIndigo)
				p.font("B", 8.5)
				p.text(x+2, y+0.2, w-4, 4.4, clean(s), "C")
				y += 4.6
			}
		}
		p.SetY(top + h)
	}
}

func (p *comparePDF) campaigns() {
	d, l := p.d, p.d.l
	rows := make([][]pdfCell, 0, len(d.Campaigns))
	rate := func(r CompareRate) pdfCell { return pdfCell{l.pct(r.Value), l.num(r.Count) + " / " + l.num(r.Of)} }
	for _, c := range d.Campaigns {
		sub := labelNames(c.Labels)
		if sub == "" {
			sub = c.Template.Name
		}
		mins := float64(c.DurationSeconds) / 60
		rows = append(rows, []pdfCell{{c.Name, clean(sub)}, {l.at(&c.StartedAt), l.minutes(&mins)}, {l.num(c.Figures.Sent), ""},
			rate(c.Figures.rate("delivery")), rate(c.Figures.rate("read")), rate(c.Figures.rate("reply"))})
	}
	p.grid(l.t("campaigns"), []string{l.t("campaign"), l.t("started"), l.t("sent"), l.t("rate_delivery"), l.t("rate_read"), l.t("rate_reply")},
		[]float64{48, 31, 24, 25, 25, 25}, rows, 1, true)
}

func (p *comparePDF) notes() {
	p.section(p.d.l.t("notes"), "", 12)
	for _, s := range p.d.notes() {
		p.paragraph(s)
	}
}
