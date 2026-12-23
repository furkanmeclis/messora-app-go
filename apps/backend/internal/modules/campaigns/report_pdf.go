package campaigns

import (
	"context"
	"encoding/json"
	"io"
	"math"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-pdf/fpdf"
	"github.com/google/uuid"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/goregular"
)

// The campaign report as a PDF (Go fonts, BSD licensed, cover Turkish
// characters): a brand header, the key figures, the funnel from audience to
// reply, the course of the sending, why people were not reached, the cost
// and the forecast. Sections without data are left out.

type rgb [3]int

var (
	pdfNight = rgb{0x0B, 0x12, 0x20}
	pdfInk   = rgb{0x1B, 0x24, 0x38}
	pdfMuted = rgb{0x5A, 0x64, 0x7A}
	pdfLine  = rgb{0xE1, 0xE6, 0xF0}
	pdfFog   = rgb{0xF4, 0xF6, 0xFB}
	pdfWhite = rgb{0xFF, 0xFF, 0xFF}

	pdfIndigo = rgb{0x3B, 0x4C, 0xCA}
	pdfBlue   = rgb{0x5B, 0x6B, 0xF0}
	pdfMint   = rgb{0x2D, 0xD4, 0xA7}
	pdfTeal   = rgb{0x0F, 0x9F, 0x7F}
	pdfAmber  = rgb{0xD9, 0x8A, 0x0B}
	pdfCoral  = rgb{0xE0, 0x5A, 0x3C}
)

const (
	pdfLeft  = 16.0
	pdfWidth = 178.0 // A4 less both margins
	pdfFoot  = 280.0 // content stops here; the footer is below
)

// pdfMeta is what the report says about the workspace itself.
type pdfMeta struct {
	Workspace string
	Zone      *time.Location
	Now       time.Time
}

func (s *Service) pdfMeta(ctx context.Context) pdfMeta {
	m := pdfMeta{Zone: time.UTC, Now: time.Now()}
	raw, err := s.q.GetSetting(ctx, "workspace")
	if err != nil {
		return m
	}
	var v struct {
		Name     string `json:"organization_name"`
		Timezone string `json:"default_timezone"`
	}
	if json.Unmarshal(raw, &v) != nil {
		return m
	}
	m.Workspace = v.Name
	if z, err := time.LoadLocation(v.Timezone); err == nil && v.Timezone != "" {
		m.Zone = z
	}
	return m
}

// WriteReportPDF writes the campaign's report as a PDF.
func (s *Service) WriteReportPDF(ctx context.Context, id uuid.UUID, w io.Writer) error {
	d, err := s.reportData(ctx, id)
	if err != nil {
		return err
	}
	return renderReportPDF(w, d, s.pdfMeta(ctx))
}

type reportPDF struct {
	*fpdf.Fpdf
	d reportData
	m pdfMeta
	l reportLang
}

func (p *reportPDF) ink(c rgb)  { p.SetTextColor(c[0], c[1], c[2]) }
func (p *reportPDF) fill(c rgb) { p.SetFillColor(c[0], c[1], c[2]) }
func (p *reportPDF) draw(c rgb) { p.SetDrawColor(c[0], c[1], c[2]) }
func (p *reportPDF) font(style string, size float64) {
	p.SetFont("go", style, size)
}

// text writes one line at x, y in a box of width w, shortened when it does
// not fit.
func (p *reportPDF) text(x, y, w, h float64, s, align string) {
	p.SetXY(x, y)
	p.CellFormat(w, h, p.fit(s, w), "", 0, align, false, 0, "")
}

func (p *reportPDF) fit(s string, w float64) string {
	w -= 2*p.GetCellMargin() - 0.1
	if p.GetStringWidth(s) <= w {
		return s
	}
	for s != "" && p.GetStringWidth(s+"…") > w {
		_, n := utf8.DecodeLastRuneInString(s)
		s = s[:len(s)-n]
	}
	return strings.TrimRight(s, " ") + "…"
}

func (p *reportPDF) box(x, y, w, h, r float64, style string) {
	p.RoundedRect(x, y, w, h, r, "1234", style)
}

// room starts a new page when h more millimetres do not fit.
func (p *reportPDF) room(h float64) {
	if p.GetY()+h > pdfFoot {
		p.AddPage()
		p.SetY(18)
	}
}

func (p *reportPDF) section(title, hint string, h float64) {
	p.room(h + 14)
	y := p.GetY() + 5.5
	p.fill(pdfMint)
	p.box(pdfLeft, y+1, 1.6, 5, 0.8, "F")
	p.font("B", 12)
	p.ink(pdfNight)
	p.text(pdfLeft+3, y, 110, 7, title, "L")
	if hint != "" {
		p.font("", 7.5)
		p.ink(pdfMuted)
		p.text(pdfLeft+88, y, pdfWidth-88, 7, hint, "R")
	}
	p.SetY(y + 9)
}

// num groups thousands the way the language does: 12.480 or 12,480.
func (l reportLang) num(v int64) string {
	s := strconv.FormatInt(v, 10)
	neg := strings.TrimPrefix(s, "-")
	var b strings.Builder
	for i, r := range neg {
		if i > 0 && (len(neg)-i)%3 == 0 {
			b.WriteString(l.t(".", ","))
		}
		b.WriteRune(r)
	}
	if v < 0 {
		return "-" + b.String()
	}
	return b.String()
}

// pct is a rate for reading: %96,4 or 96.4%; "—" when unknown.
func (l reportLang) pct(v *float64) string {
	if v == nil {
		return "—"
	}
	s := strconv.FormatFloat(*v*100, 'f', 1, 64)
	s = strings.TrimSuffix(s, ".0")
	if !l.tr() {
		return s + "%"
	}
	s = strings.Replace(s, ".", ",", 1)
	if n, neg := strings.CutPrefix(s, "-"); neg {
		return "-%" + n
	}
	return "%" + s
}

// money is an amount with at least two decimals, never rounding a fee away.
func (l reportLang) money(amount, currency string) string {
	if amount == "" {
		return "—"
	}
	whole, frac, _ := strings.Cut(amount, ".")
	frac = strings.TrimRight(frac, "0")
	for len(frac) < 2 {
		frac += "0"
	}
	if len(frac) > 4 {
		frac = frac[:4]
	}
	if n, err := strconv.ParseInt(whole, 10, 64); err == nil && !strings.HasPrefix(whole, "-") {
		whole = l.num(n)
	}
	return strings.TrimSpace(whole + l.t(",", ".") + frac + " " + currency)
}

// duration is a length of time in its two largest units: 3 sa 20 dk.
func (l reportLang) duration(seconds float64) string {
	m := int64(math.Ceil(seconds / 60))
	switch {
	case m < 60:
		return strconv.FormatInt(m, 10) + l.t(" dk", " min")
	case m < 48*60:
		return strconv.FormatInt(m/60, 10) + l.t(" sa ", " h ") + strconv.FormatInt(m%60, 10) + l.t(" dk", " min")
	}
	return strconv.FormatInt(m/1440, 10) + l.t(" gün ", " d ") + strconv.FormatInt(m%1440/60, 10) + l.t(" sa", " h")
}

func (p *reportPDF) at(t *time.Time) string {
	if t == nil {
		return "—"
	}
	return t.In(p.m.Zone).Format(p.l.t("02.01.2006 15:04", "2 Jan 2006, 15:04"))
}

func statusColor(status string) rgb {
	switch status {
	case "completed":
		return pdfMint
	case "cancelled":
		return pdfCoral
	case "paused", "paused_limit":
		return pdfAmber
	}
	return pdfBlue
}

func renderReportPDF(w io.Writer, d reportData, m pdfMeta) error {
	l := d.l
	p := &reportPDF{Fpdf: fpdf.New("P", "mm", "A4", ""), d: d, m: m, l: l}
	p.AddUTF8FontFromBytes("go", "", goregular.TTF)
	p.AddUTF8FontFromBytes("go", "B", gobold.TTF)
	p.SetTitle(l.t("Kampanya raporu", "Campaign report")+": "+d.c.Name, true)
	p.SetCreator("Messora", true)
	p.SetMargins(pdfLeft, 16, pdfLeft)
	p.SetAutoPageBreak(false, 0)
	p.AliasNbPages("")
	p.SetFooterFunc(p.footer)
	p.AddPage()
	p.header()
	p.keyFigures()
	p.funnel()
	p.responses()
	p.hourly()
	p.unreached()
	p.cost()
	p.forecast()
	p.notes()
	return p.Output(w)
}

// logo is the mark: the speech bubble with the M and the mint dot.
func (p *reportPDF) logo(x, y, size float64) {
	k := size / 64
	at := func(v float64) float64 { return v * k }
	p.fill(pdfBlue)
	p.box(x+at(4), y+at(6), at(56), at(44), at(10), "F")
	p.Polygon([]fpdf.PointType{{X: x + at(14), Y: y + at(48)}, {X: x + at(27), Y: y + at(49.5)}, {X: x + at(14), Y: y + at(59)}}, "F")
	p.draw(pdfWhite)
	p.SetLineWidth(at(4.5))
	p.SetLineCapStyle("round")
	p.Line(x+at(19), y+at(39), x+at(19), y+at(24))
	p.Line(x+at(29), y+at(24), x+at(29), y+at(39))
	p.Line(x+at(39), y+at(24), x+at(39), y+at(39))
	p.Arc(x+at(24), y+at(24), at(5), at(5), 0, 0, 180, "D")
	p.Arc(x+at(34), y+at(24), at(5), at(5), 0, 0, 180, "D")
	p.Arc(x+at(44), y+at(24), at(5), at(5), 0, 78, 180, "D")
	p.fill(pdfMint)
	p.Circle(x+at(47), y+at(17), at(4), "F")
	p.SetLineCapStyle("butt")
	p.SetLineWidth(0.2)
}

func (p *reportPDF) header() {
	l, c := p.l, p.d.c
	p.fill(pdfNight)
	p.Rect(0, 0, 210, 58, "F")
	p.LinearGradient(0, 58, 210, 1.4, pdfBlue[0], pdfBlue[1], pdfBlue[2], pdfMint[0], pdfMint[1], pdfMint[2], 0, 0, 1, 0)

	p.logo(pdfLeft, 10, 9)
	p.font("B", 13)
	p.ink(pdfWhite)
	p.text(pdfLeft+10, 10, 50, 8, "messora", "L")
	p.font("", 8.5)
	p.SetTextColor(0xA9, 0xB4, 0xCC)
	right := l.t("Kampanya raporu", "Campaign report")
	if p.m.Workspace != "" {
		right = p.m.Workspace + "  ·  " + right
	}
	p.text(90, 10, 104, 8, right, "R")

	p.font("B", 19)
	p.ink(pdfWhite)
	if p.GetStringWidth(c.Name) <= 136 {
		p.text(pdfLeft-1, 25, 140, 10, c.Name, "L")
	} else { // a long name takes two smaller lines
		p.font("B", 14)
		lines := p.SplitText(c.Name, 136)
		p.text(pdfLeft-1, 22.5, 140, 7, lines[0], "L")
		p.text(pdfLeft-1, 29, 140, 7, strings.Join(lines[1:], " "), "L")
	}
	// The status as a pill at the right of the title's line.
	status := l.name(c.Status)
	p.font("B", 8.5)
	pw := p.GetStringWidth(status) + 8
	sc := statusColor(c.Status)
	p.fill(sc)
	p.box(194-pw, 27, pw, 6.6, 3.3, "F")
	p.ink(pdfNight)
	if sc == pdfBlue || sc == pdfCoral {
		p.ink(pdfWhite)
	}
	p.SetXY(194-pw, 27)
	p.CellFormat(pw, 6.6, status, "", 0, "C", false, 0, "")

	facts := [][2]string{
		{l.t("Şablon", "Template"), c.TemplateName + " (" + c.TemplateLanguage + ")"},
		{l.t("Başlangıç", "Started"), p.at(c.StartedAt)},
		{l.t("Bitiş", "Finished"), p.at(c.FinishedAt)},
	}
	x := pdfLeft - 1
	for i, f := range facts {
		w := 82.0
		if i > 0 {
			w = 48
		}
		p.font("", 7.5)
		p.SetTextColor(0x8A, 0x96, 0xB2)
		p.text(x, 40, w, 4, f[0], "L")
		p.font("B", 9)
		p.ink(pdfWhite)
		p.text(x, 44.5, w, 5, f[1], "L")
		x += w
	}
	p.SetY(62)
}

func (p *reportPDF) metric(key string) int64 {
	for _, m := range p.d.a.Metrics {
		if m.Key == key {
			return m.Value
		}
	}
	return 0
}

// keyFigures are the five cards under the header.
func (p *reportPDF) keyFigures() {
	l, r := p.l, p.d.a.Rates
	total := p.d.a.TotalCost
	if total == "" {
		total = p.d.a.CostEstimate
	}
	cards := []struct {
		label, value, sub string
		c                 rgb
	}{
		{l.name("audience"), l.num(p.metric("audience")), l.t("kişi", "contacts"), pdfIndigo},
		{l.name("delivered"), l.pct(r.Delivery), l.num(p.metric("delivered")) + l.t(" mesaj", " messages"), pdfTeal},
		{l.name("read"), l.pct(r.Read), l.num(p.metric("read")) + l.t(" kişi", " contacts"), pdfBlue},
		{l.name("replied"), l.pct(r.Reply), l.num(p.metric("replied")) + l.t(" kişi", " contacts"), pdfAmber},
		{l.name("cost"), l.money(total, p.d.a.Currency), l.t("tahmini", "estimated"), pdfCoral},
	}
	const gap = 3.5
	w := (pdfWidth - gap*float64(len(cards)-1)) / float64(len(cards))
	y := p.GetY() + 4
	for i, c := range cards {
		x := pdfLeft + float64(i)*(w+gap)
		p.fill(c.c)
		p.box(x, y, w, 25, 2.5, "F")
		p.fill(pdfFog)
		p.Rect(x-0.1, y+1.4, w+0.2, 5, "F")
		p.box(x-0.1, y+3, w+0.2, 22.3, 2.5, "F")
		p.font("", 8)
		p.ink(pdfMuted)
		p.text(x+1.5, y+4, w-3, 5, c.label, "L")
		size := 16.0
		p.font("B", size)
		for size > 9 && p.GetStringWidth(c.value) > w-5.5 {
			size--
			p.font("B", size)
		}
		p.ink(c.c)
		p.text(x+1.5, y+9.5, w-3, 8, c.value, "L")
		p.font("", 7.5)
		p.ink(pdfMuted)
		p.text(x+1.5, y+18, w-3, 4.5, c.sub, "L")
	}
	p.SetY(y + 25)
}

type pdfBar struct {
	label, value, note string
	share              float64
	c                  rgb
}

// bars draws labelled horizontal bars, each a share of the longest.
func (p *reportPDF) bars(rows []pdfBar, rowH float64) {
	const label, value = 58.0, 36.0
	full := pdfWidth - label - value
	for _, b := range rows {
		p.room(rowH)
		y := p.GetY()
		p.font("", 9)
		p.ink(pdfInk)
		p.text(pdfLeft-1, y, label, rowH-2, b.label, "L")
		p.fill(pdfFog)
		p.box(pdfLeft+label, y+0.6, full, rowH-3.2, 1.4, "F")
		if b.share > 0 {
			bw := math.Max(2.8, full*math.Min(1, b.share))
			p.fill(b.c)
			p.box(pdfLeft+label, y+0.6, bw, rowH-3.2, 1.4, "F")
		}
		p.font("B", 9)
		p.ink(pdfNight)
		p.text(pdfLeft+label+full, y, 18, rowH-2, b.value, "R")
		p.font("", 8)
		p.ink(pdfMuted)
		p.text(pdfLeft+label+full+18, y, 18, rowH-2, b.note, "R")
		p.SetY(y + rowH)
	}
}

func share(n, of int64) float64 {
	if of <= 0 {
		return 0
	}
	return float64(n) / float64(of)
}

func (p *reportPDF) funnel() {
	l := p.l
	base := p.metric("audience")
	if base == 0 {
		return
	}
	p.section(l.t("Hedef kitleden yanıta", "From audience to reply"), l.t("yüzdeler hedef kitleye göredir", "percentages are of the audience"), 45)
	colors := []rgb{pdfIndigo, pdfBlue, pdfTeal, pdfMint, pdfAmber}
	rows := make([]pdfBar, 0, 5)
	for i, k := range []string{"audience", "sent", "delivered", "read", "replied"} {
		v := p.metric(k)
		s := share(v, base)
		rows = append(rows, pdfBar{l.name(k), l.num(v), l.pct(&s), s, colors[i]})
	}
	p.bars(rows, 8.5)
}

// responses are the small figures of what people did with the message.
func (p *reportPDF) responses() {
	l, r := p.l, p.d.a.Rates
	if p.metric("delivered") == 0 {
		return
	}
	p.room(22)
	y := p.GetY() + 3
	items := []struct {
		key  string
		rate *float64
		c    rgb
	}{{"positive", r.Positive, pdfTeal}, {"neutral", nil, pdfMuted}, {"negative", r.Negative, pdfCoral}, {"opted_out", r.OptOut, pdfAmber}}
	const gap = 3.5
	w := (pdfWidth - gap*3) / 4
	for i, it := range items {
		x := pdfLeft + float64(i)*(w+gap)
		p.draw(pdfLine)
		p.box(x, y, w, 14, 2, "D")
		p.fill(it.c)
		p.Circle(x+4, y+4.6, 1.1, "F")
		p.font("", 8)
		p.ink(pdfMuted)
		p.text(x+5.5, y+2, w-7, 5, l.name(it.key), "L")
		p.font("B", 11)
		p.ink(pdfNight)
		p.text(x+1.8, y+7.2, w/2, 5.5, l.num(p.metric(it.key)), "L")
		if it.rate != nil {
			p.font("", 8)
			p.ink(pdfMuted)
			p.text(x+w/2, y+7.2, w/2-1.5, 5.5, l.pct(it.rate), "R")
		}
	}
	p.SetY(y + 15)
}

// hourlyBuckets joins the hours into at most n columns.
func hourlyBuckets(in []HourlyPoint, n int) (out []HourlyPoint, step int) {
	if len(in) == 0 {
		return nil, 0
	}
	hours := int(in[len(in)-1].Hour.Sub(in[0].Hour).Hours()) + 1
	step = (hours + n - 1) / n
	out = make([]HourlyPoint, (hours+step-1)/step)
	for i := range out {
		out[i].Hour = in[0].Hour.Add(time.Duration(i*step) * time.Hour)
	}
	for _, h := range in {
		b := &out[int(h.Hour.Sub(in[0].Hour).Hours())/step]
		b.Sent += h.Sent
		b.Delivered += h.Delivered
		b.Read += h.Read
		b.Replied += h.Replied
		b.Failed += h.Failed
	}
	return out, step
}

func (p *reportPDF) hourly() {
	l := p.l
	pts, step := hourlyBuckets(p.d.a.Hourly, 24)
	var top int64
	for _, h := range pts {
		top = max(top, h.Delivered, h.Read, h.Replied)
	}
	if top == 0 {
		return
	}
	hint := l.t("saat başına", "per hour")
	if step > 1 {
		hint = l.t("her sütun "+strconv.Itoa(step)+" saat", "each column is "+strconv.Itoa(step)+" hours")
	}
	p.section(l.t("Zaman içinde", "Over time"), hint, 52)
	y := p.GetY()
	const h, axis = 34.0, 14.0
	p.font("", 7)
	p.draw(pdfLine)
	for i := range 3 {
		v := top * int64(2-i) / 2
		ly := y + h*float64(i)/2
		p.Line(pdfLeft+axis, ly, pdfLeft+pdfWidth, ly)
		p.ink(pdfMuted)
		p.text(pdfLeft-1, ly-2, axis, 4, l.num(v), "R")
	}
	series := []struct {
		key string
		c   rgb
		v   func(HourlyPoint) int64
	}{
		{"delivered", pdfTeal, func(x HourlyPoint) int64 { return x.Delivered }},
		{"read", pdfBlue, func(x HourlyPoint) int64 { return x.Read }},
		{"replied", pdfAmber, func(x HourlyPoint) int64 { return x.Replied }},
	}
	slot := (pdfWidth - axis) / float64(len(pts))
	bw := math.Min(5, slot*0.8/3)
	every := (len(pts) + 5) / 6
	for i, pt := range pts {
		x := pdfLeft + axis + slot*float64(i) + (slot-bw*3)/2
		for j, s := range series {
			v := s.v(pt)
			if v == 0 {
				continue
			}
			bh := math.Max(0.4, h*float64(v)/float64(top))
			p.fill(s.c)
			p.Rect(x+bw*float64(j), y+h-bh, bw*0.92, bh, "F")
		}
		if i%every == 0 {
			p.ink(pdfMuted)
			p.SetXY(pdfLeft+axis+slot*float64(i), y+h+1)
			p.CellFormat(24, 4, pt.Hour.In(p.m.Zone).Format(l.t("02.01 15:04", "2 Jan 15:04")), "", 0, "L", false, 0, "")
		}
	}
	x := pdfLeft + axis
	for _, s := range series {
		p.fill(s.c)
		p.Circle(x+1.6, y+h+8.6, 1.1, "F")
		p.font("", 8)
		p.ink(pdfMuted)
		name := l.name(s.key)
		p.text(x+3, y+h+6.2, 40, 5, name, "L")
		x += p.GetStringWidth(name) + 11
	}
	p.SetY(y + h + 12)
}

// unreached lists why people did not get the message, most frequent first.
func (p *reportPDF) unreached() {
	l := p.l
	type class struct {
		key string
		n   int64
	}
	var cs []class
	var sum int64
	for k, v := range p.d.a.Classes {
		if k != ClassReached && v > 0 {
			cs = append(cs, class{k, v})
			sum += v
		}
	}
	if sum == 0 {
		return
	}
	sort.Slice(cs, func(i, j int) bool {
		if cs[i].n != cs[j].n {
			return cs[i].n > cs[j].n
		}
		return cs[i].key < cs[j].key
	})
	p.section(l.t("Neden ulaşılamadı?", "Why were people not reached?"), l.num(sum)+l.t(" kişi", " contacts"), 8*float64(min(len(cs), 8)))
	rows := make([]pdfBar, len(cs))
	for i, c := range cs {
		s := share(c.n, sum)
		rows[i] = pdfBar{l.name(c.key), l.num(c.n), l.pct(&s), s, pdfCoral}
	}
	p.bars(rows, 8)
}

// table draws a header line and rows; widths add up to pdfWidth, the first
// column is left aligned, the others right.
func (p *reportPDF) table(widths []float64, head []string, rows [][]string, boldLast bool) {
	line := func(cells []string, h float64) {
		x := pdfLeft
		y := p.GetY()
		for i, c := range cells {
			align := "R"
			if i == 0 {
				align = "L"
			}
			p.text(x+1, y, widths[i]-2, h, c, align)
			x += widths[i]
		}
		p.SetY(y + h)
	}
	p.room(16)
	p.fill(pdfFog)
	p.box(pdfLeft, p.GetY(), pdfWidth, 7, 1.5, "F")
	p.font("B", 8)
	p.ink(pdfMuted)
	line(head, 7)
	for i, r := range rows {
		p.room(7.5)
		p.font("", 9)
		if boldLast && i == len(rows)-1 {
			p.font("B", 9)
		}
		p.ink(pdfInk)
		line(r, 7.2)
		p.draw(pdfLine)
		p.Line(pdfLeft, p.GetY(), pdfLeft+pdfWidth, p.GetY())
	}
}

func (p *reportPDF) cost() {
	l, a := p.l, p.d.a
	if len(a.CostBreakdown) == 0 {
		return
	}
	p.section(l.t("Maliyet", "Cost"), l.t("Meta fiyat kategorisi × fiyat kartı", "Meta price category × rate card"), 7.2*float64(min(len(a.CostBreakdown)+1, 5))+7)
	var rows [][]string
	for _, c := range a.CostBreakdown {
		rows = append(rows, []string{l.name(c.Category) + " · " + l.name(c.Type), l.num(c.Messages), l.money(c.Cost, c.Currency)})
	}
	for _, x := range a.AICost {
		if x.OwnRequests > 0 {
			rows = append(rows, []string{l.t("Yapay zekâ", "AI"), l.num(x.OwnRequests), l.money(x.Cost, x.Currency)})
		}
	}
	total := a.TotalCost
	if total == "" {
		total = a.CostEstimate
	}
	rows = append(rows, []string{l.t("Toplam", "Total"), l.num(a.Priced), l.money(total, a.Currency)})
	p.table([]float64{98, 35, 45}, []string{l.t("Kategori", "Category"), l.t("Mesaj", "Messages"), l.t("Tutar", "Amount")}, rows, true)
	if a.Unpriced > 0 {
		p.font("", 8)
		p.ink(pdfMuted)
		p.text(pdfLeft-1, p.GetY()+1, pdfWidth, 5, l.num(a.Unpriced)+l.t(" mesajın fiyatı fiyat kartında yok; toplama girmedi.", " messages have no price in the rate card and are not in the total."), "L")
		p.SetY(p.GetY() + 6)
	}
}

func (p *reportPDF) forecast() {
	l, f := p.l, p.d.fva
	if f.Forecast == nil || len(f.Metrics) == 0 {
		return
	}
	num := func(key string, v *float64) string {
		if v == nil {
			return "—"
		}
		if strings.HasSuffix(key, "_rate") {
			return l.pct(v)
		}
		if strings.HasPrefix(key, "cost") {
			return l.money(strconv.FormatFloat(*v, 'f', 4, 64), f.Currency)
		}
		if key == "duration_seconds" {
			return l.duration(*v)
		}
		return l.num(int64(math.Round(*v)))
	}
	rows := make([][]string, 0, len(f.Metrics))
	for _, m := range f.Metrics {
		if m.Forecast == nil || m.Actual == nil {
			continue
		}
		diff := "—"
		if m.DeltaPct != nil {
			v := *m.DeltaPct / 100 // CompareForecast gives percent
			if diff = l.pct(&v); v > 0 {
				diff = "+" + diff
			}
		}
		label := l.name(m.Metric)
		if m.Metric == "duration_seconds" {
			label = l.t("Süre", "Duration")
		}
		rows = append(rows, []string{label, num(m.Metric, m.Forecast), num(m.Metric, m.Actual), diff})
	}
	if len(rows) == 0 {
		return
	}
	p.section(l.t("Tahmin ve gerçek", "Forecast and actual"), "", 7.2*float64(min(len(rows), 5))+7)
	p.table([]float64{70, 38, 38, 32}, []string{l.t("Metrik", "Metric"), l.t("Tahmin", "Forecast"), l.t("Gerçek", "Actual"), l.t("Fark", "Difference")}, rows, false)
	if f.Forecast.Rates.Status != RatesOK {
		p.font("", 8)
		p.ink(pdfMuted)
		p.text(pdfLeft-1, p.GetY()+1, pdfWidth, 5, l.t("Teslim ve etkileşim tahmini için yeterli geçmiş yoktu.", "There was not enough history to forecast delivery and engagement."), "L")
		p.SetY(p.GetY() + 6)
	}
}

func (p *reportPDF) notes() {
	l := p.l
	p.room(24)
	y := p.GetY() + 7
	p.font("", 7.8)
	text := l.t("Gönderildi, teslim edildi, okundu ve başarısız sayıları Meta’nın bildirdiği durumlardır. "+
		"Cevap, olumlu ve olumsuz dönüş, çıkış, tahmin ve maliyet Messora’nın hesabıdır. "+
		"Okundu bilgisini kapatan kişiler okunmamış görünür. Meta kullanıcı başına spam bildirimi vermez.",
		"Sent, delivered, read and failed are the statuses Meta reports. "+
			"Replies, positive and negative responses, opt-outs, the forecast and the cost are computed by Messora. "+
			"People who turned read receipts off show as unread. Meta does not report spam per user.")
	n := len(p.SplitText(text, pdfWidth-8))
	h := float64(n)*4 + 6
	p.fill(pdfFog)
	p.box(pdfLeft, y, pdfWidth, h, 2, "F")
	p.ink(pdfMuted)
	p.SetXY(pdfLeft+4, y+3)
	p.MultiCell(pdfWidth-8, 4, text, "", "L", false)
}

func (p *reportPDF) footer() {
	p.draw(pdfLine)
	p.SetLineWidth(0.2)
	p.Line(pdfLeft, 285, pdfLeft+pdfWidth, 285)
	p.font("", 7.5)
	p.ink(pdfMuted)
	now := p.m.Now
	p.text(pdfLeft-1, 286, 130, 5, p.l.t("Oluşturuldu: ", "Created: ")+p.at(&now)+" ("+p.m.Zone.String()+")  ·  messora.tech", "L")
	p.SetXY(150, 286)
	p.CellFormat(44, 5, strconv.Itoa(p.PageNo())+" / {nb}", "", 0, "R", false, 0, "")
}
