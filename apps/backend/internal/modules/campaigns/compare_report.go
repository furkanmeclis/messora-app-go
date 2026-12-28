package campaigns

import (
	"encoding/csv"
	"encoding/json"
	"io"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/xuri/excelize/v2"
)

// The comparison as tables, which the CSV, Excel and PDF files share. They
// are made from the stored CampaignComparison alone, so a file says what the screen
// said; there is nothing about a recipient in it.

type compareDoc struct {
	CampaignComparison
	l       compareLang
	company string
	logo    []byte // PNG; empty without one
}

// cell formats of a table column.
type cellFormat int

const (
	asText cellFormat = iota
	asCount
	asShare // 0–1, shown as a percentage
	asMoney
	asDecimal
	asMoment
)

// tableCell is a typed value: string, int64, float64, time.Time or nil.
type tableCell struct {
	v any
	f cellFormat
}

func textCell(s string) tableCell      { return tableCell{s, asText} }
func countCell(n int64) tableCell      { return tableCell{n, asCount} }
func shareCell(v *float64) tableCell   { return tableCell{optional(v), asShare} }
func moneyCell(v *float64) tableCell   { return tableCell{optional(v), asMoney} }
func decimalCell(v *float64) tableCell { return tableCell{optional(v), asDecimal} }
func momentCell(t *time.Time) tableCell {
	if t == nil {
		return tableCell{nil, asMoment}
	}
	return tableCell{*t, asMoment}
}

func optional(v *float64) any {
	if v == nil {
		return nil
	}
	return *v
}

type compareTable struct {
	name string
	head []string
	rows [][]tableCell
}

// single says the document is one campaign's analysis.
func (d *compareDoc) single() bool { return d.Kind == "campaigns" && len(d.Columns) == 1 }

func (d *compareDoc) title() string {
	if d.single() {
		return d.l.t("single_title")
	}
	return d.l.t("compare_title")
}

func (d *compareDoc) currencies() []string {
	var out []string
	add := func(f Figures) {
		for _, m := range f.Costs {
			if !slices.Contains(out, m.Currency) {
				out = append(out, m.Currency)
			}
		}
	}
	for _, c := range d.Columns {
		add(c.Figures)
	}
	for _, c := range d.Campaigns {
		add(c.Figures)
	}
	slices.Sort(out)
	return out
}

func (f Figures) money(currency string) (Money, bool) {
	for _, m := range f.Costs {
		if m.Currency == currency {
			return m, true
		}
	}
	return Money{}, false
}

func (f Figures) rate(key string) CompareRate {
	for _, r := range f.Rates {
		if r.Key == key {
			return r
		}
	}
	return CompareRate{Key: key}
}

func amountOf(m Money) *float64 {
	v, err := strconv.ParseFloat(m.Amount, 64)
	if err != nil {
		return nil
	}
	return &v
}

type metricRow struct {
	name string
	of   func(Figures) tableCell
}

// metrics are the rows of the figures, in the order of the screen.
func (d *compareDoc) metrics() []metricRow {
	l := d.l
	n := func(key string, f func(Figures) int64) metricRow {
		return metricRow{l.t(key), func(x Figures) tableCell { return countCell(f(x)) }}
	}
	r := func(key string) metricRow {
		return metricRow{l.t("rate_" + key), func(x Figures) tableCell { return shareCell(x.rate(key).Value) }}
	}
	out := []metricRow{
		n("audience", func(f Figures) int64 { return f.Audience }), n("blocked", func(f Figures) int64 { return f.Blocked }),
		n("sent", func(f Figures) int64 { return f.Sent }), n("delivered", func(f Figures) int64 { return f.Delivered }), r("delivery"),
		n("read", func(f Figures) int64 { return f.Read }), r("read"), n("replied", func(f Figures) int64 { return f.Replied }), r("reply"),
		n("positive", func(f Figures) int64 { return f.Positive }), r("positive"),
		n("negative", func(f Figures) int64 { return f.Negative }), r("negative"),
		n("neutral", func(f Figures) int64 { return f.Neutral }), r("neutral"),
		n("tapped", func(f Figures) int64 { return f.Tapped }), r("tap"),
		n("opted_out", func(f Figures) int64 { return f.OptedOut }), r("opt_out"),
		n("failed", func(f Figures) int64 { return f.Failed }), r("failed"),
		n("retrying", func(f Figures) int64 { return f.Retrying }), n("pending", func(f Figures) int64 { return f.Pending }),
		n("cancelled", func(f Figures) int64 { return f.Cancelled }), n("unknown", func(f Figures) int64 { return f.Unknown }),
	}
	for _, cur := range d.currencies() {
		m := func(key string, f func(Money) *float64) {
			out = append(out, metricRow{l.t(key) + " (" + cur + ")", func(x Figures) tableCell {
				v, ok := x.money(cur)
				if !ok {
					return moneyCell(nil)
				}
				return moneyCell(f(v))
			}})
		}
		m("cost", amountOf)
		m("per_delivered", func(m Money) *float64 { return m.PerDelivered })
		m("per_read", func(m Money) *float64 { return m.PerRead })
		m("per_reply", func(m Money) *float64 { return m.PerReply })
	}
	return append(out, n("unpriced", func(f Figures) int64 { return f.Unpriced }),
		metricRow{l.t("read_minutes"), func(f Figures) tableCell { return decimalCell(f.ReadMinutes) }},
		metricRow{l.t("reply_minutes"), func(f Figures) tableCell { return decimalCell(f.ReplyMinutes) }})
}

func (d *compareDoc) yes(v bool) string {
	if v {
		return d.l.t("yes")
	}
	return d.l.t("no")
}

func labelNames(ls []Label) string {
	out := make([]string, len(ls))
	for i, l := range ls {
		out[i] = l.Name
	}
	return strings.Join(out, ", ")
}

func (d *compareDoc) audienceName(kind, name string) string {
	s := d.l.or("a_"+kind, kind)
	if name != "" {
		s += ": " + name
	}
	return s
}

var campaignFacts = []string{"status", "started", "finished", "sending_time", "window_reached", "template", "language", "category",
	"phone_number", "target", "labels"}

func (d *compareDoc) facts(c CompareCampaign) []tableCell {
	mins := float64(c.DurationSeconds) / 60
	return []tableCell{textCell(d.l.or("s_"+c.Status, c.Status)), momentCell(&c.StartedAt), momentCell(c.FinishedAt), decimalCell(&mins),
		textCell(d.yes(c.WindowReached)), textCell(c.Template.Name), textCell(c.Template.Language),
		textCell(d.l.or("c_"+c.Template.Category, c.Template.Category)), textCell(c.PhoneNumber),
		textCell(d.audienceName(c.Audience.Kind, c.Audience.Name)), textCell(labelNames(c.Labels))}
}

func (d *compareDoc) figureHead() []string {
	var out []string
	for _, m := range d.metrics() {
		out = append(out, m.name)
	}
	return out
}

func (d *compareDoc) figureCells(f Figures) []tableCell {
	var out []tableCell
	for _, m := range d.metrics() {
		out = append(out, m.of(f))
	}
	return out
}

func (d *compareDoc) texts(keys ...string) []string {
	out := make([]string, len(keys))
	for i, k := range keys {
		out[i] = d.l.t(k)
	}
	return out
}

func (d *compareDoc) groupsTable() compareTable {
	t := compareTable{name: d.l.t("groups"), head: append(d.texts("name", "label_group", "campaign_count", "waiting_count"), d.figureHead()...)}
	for _, c := range d.Columns {
		t.rows = append(t.rows, append([]tableCell{textCell(c.Name), textCell(c.Group), countCell(int64(len(c.CampaignIDs))),
			countCell(int64(len(c.WaitingIDs)))}, d.figureCells(c.Figures)...))
	}
	return t
}

func (d *compareDoc) campaignsTable() compareTable {
	t := compareTable{name: d.l.t("campaigns"), head: append(append(d.texts("name"), d.texts(campaignFacts...)...), d.figureHead()...)}
	for _, c := range d.Campaigns {
		t.rows = append(t.rows, append(append([]tableCell{textCell(c.Name)}, d.facts(c)...), d.figureCells(c.Figures)...))
	}
	return t
}

func (d *compareDoc) failureName(class string) string { return d.l.or("f_"+class, d.l.t("other")) }

func (d *compareDoc) failuresTable() compareTable {
	t := compareTable{name: d.l.t("failures"), head: d.texts("name", "reason", "code", "count", "share_failed")}
	for _, c := range d.Columns {
		for _, f := range c.Figures.Failures {
			v := share(f.Count, c.Figures.Failed)
			t.rows = append(t.rows, []tableCell{textCell(c.Name), textCell(d.failureName(f.Class)), textCell(f.Code), countCell(f.Count), shareCell(&v)})
		}
	}
	return t
}

// hours is how many hours after the start the replies reach (at least one).
func (d *compareDoc) hours() int {
	last := 0
	for _, c := range d.Columns {
		if n := len(c.Figures.ReplyHours); n > 0 {
			last = max(last, c.Figures.ReplyHours[n-1].Hour)
		}
	}
	return last + 1
}

func repliesAt(f Figures, hour int) int64 {
	for _, h := range f.ReplyHours {
		if h.Hour == hour {
			return h.Count
		}
	}
	return 0
}

func (d *compareDoc) timeTable() compareTable {
	t := compareTable{name: d.l.t("over_time"), head: d.texts("name", "hour_after", "replies_in_hour", "replies_so_far", "reply_rate_so_far")}
	for _, c := range d.Columns {
		if len(c.Figures.ReplyHours) == 0 {
			continue
		}
		var total int64
		for h := range d.hours() {
			n := repliesAt(c.Figures, h)
			total += n
			t.rows = append(t.rows, []tableCell{textCell(c.Name), countCell(int64(h + 1)), countCell(n), countCell(total),
				shareCell(rateOf("", total, c.Figures.Delivered).Value)})
		}
	}
	return t
}

// info is what the comparison is about.
func (d *compareDoc) info() [][2]string {
	l := d.l
	var names []string
	for _, c := range d.Columns {
		names = append(names, c.Name)
	}
	var out [][2]string
	if d.company != "" {
		out = append(out, [2]string{l.t("company"), d.company})
	}
	what := l.t("selection")
	if d.single() {
		what = l.t("campaign")
	}
	out = append(out, [2]string{what, strings.Join(names, ", ")})
	if d.Kind == "labels" {
		if len(d.Within) > 0 {
			out = append(out, [2]string{l.t("within"), labelNames(d.Within)})
		}
		p := l.t("period_all")
		if d.From != nil || d.To != nil {
			// To is exclusive: the day before it is the last one.
			from, to := "…", "…"
			if d.From != nil {
				from = l.date(*d.From)
			}
			if d.To != nil {
				to = l.date(d.To.Add(-time.Second))
			}
			p = from + " – " + to
		}
		out = append(out, [2]string{l.t("period"), p})
	} else if d.single() {
		c := d.Campaigns[0]
		out = append(out, [2]string{l.t("period"), l.at(&c.StartedAt) + " – " + l.at(c.FinishedAt)})
	}
	return append(out, [2]string{l.t("window"), l.t("w" + strconv.Itoa(d.WindowHours))},
		[2]string{l.t("generated"), l.at(&d.GeneratedAt) + " (" + d.Timezone + ")"})
}

// chanceLines are the sentences about real differences and chance: none
// about a rate too small to say anything about.
func (d *compareDoc) chanceLines() []string {
	l := d.l
	if len(d.Chances) == 0 {
		return nil
	}
	names := map[string]string{}
	for _, c := range d.Columns {
		names[c.ID] = c.Name
	}
	var out []string
	for _, c := range d.Chances {
		switch c.Verdict {
		case VerdictTooFew:
		case VerdictShared:
			return []string{l.t("chance_shared")}
		case VerdictChance, VerdictFewCampaigns:
			out = append(out, l.t("rate_"+c.Metric)+": "+l.t("chance_"+c.Verdict))
		default:
			key := "chance_" + c.Verdict
			if c.Leader == nil {
				out = append(out, l.t("rate_"+c.Metric)+": "+l.t(key+"_none"))
			} else {
				out = append(out, l.t("rate_"+c.Metric)+": "+l.t(key, "leader", names[*c.Leader]))
			}
		}
	}
	if len(out) == 0 {
		return []string{l.t("chance_too_few")}
	}
	return append(out, l.t("chance_note"))
}

// differenceValue writes one value of a difference.
func (d *compareDoc) differenceValue(kind, v string) string {
	l := d.l
	switch kind {
	case "audience":
		k, name, _ := strings.Cut(v, ":")
		return d.audienceName(k, name)
	case "category":
		return l.or("c_"+v, v)
	case "header":
		return l.or("h_"+v, v)
	case "weekday":
		return l.or("d"+v, v)
	case "period":
		if t, err := time.ParseInLocation(time.DateOnly, v, l.zone); err == nil {
			return l.date(t)
		}
	case "hour":
		if t, err := time.Parse("15:04", v); err == nil && l.timeFormat == "12h" {
			return t.Format("3:04 PM")
		}
	case "duration", "age":
		n, _ := strconv.ParseFloat(v, 64)
		if kind == "duration" {
			n /= 60
		} else {
			n *= 60
		}
		return l.minutes(&n)
	}
	if v == "" {
		return l.t("none")
	}
	return v
}

func (d *compareDoc) differenceValues(x CompareDifference, col int) string {
	var out []string
	for _, v := range x.Values[col] {
		out = append(out, d.differenceValue(x.Kind, v))
	}
	if len(out) == 0 {
		return "—"
	}
	return strings.Join(out, ", ")
}

// notes say what to keep in mind when reading the numbers.
func (d *compareDoc) notes() []string {
	l := d.l
	var out []string
	count := func(key string, n int64) {
		if n > 0 {
			out = append(out, l.t(key, "count", l.num(n)))
		}
	}
	var waiting, untimed, unpriced int64
	mixed := false
	for _, c := range d.Campaigns {
		untimed += c.Figures.Untimed
		unpriced += c.Figures.Unpriced
		if !c.WindowReached {
			waiting++
			if d.Kind == "campaigns" {
				out = append(out, l.t("note_young", "name", c.Name))
			}
		}
	}
	for _, c := range d.Columns {
		mixed = mixed || len(c.Figures.Costs) > 1
	}
	if d.Kind == "labels" {
		count("note_waiting", waiting)
	}
	if len(d.Columns) > 1 {
		out = append(out, l.t("people", "people", l.num(d.People), "several", l.num(d.InSeveral)))
	}
	count("note_shared", int64(len(d.SharedIDs)))
	count("note_left_out", int64(d.LeftOut))
	count("note_untimed", untimed)
	if mixed || len(d.currencies()) > 1 {
		out = append(out, l.t("note_currencies"))
	}
	if unpriced > 0 {
		out = append(out, l.t("note_unpriced"))
	}
	return append(out, l.t("note_now"), l.t("note_no_orders"))
}

// ── CSV ──────────────────────────────────────────────────────────────────

// csvText writes a cell for a spreadsheet that reads the member's numbers.
func (d *compareDoc) csvText(c tableCell) string {
	_, dec := d.l.marks()
	switch v := c.v.(type) {
	case string:
		return safeCells([]string{v})[0]
	case int64:
		return strconv.FormatInt(v, 10)
	case float64:
		prec := map[cellFormat]int{asShare: 4, asMoney: 6, asDecimal: 1}[c.f]
		return strings.Replace(strconv.FormatFloat(v, 'f', prec, 64), ".", dec, 1)
	case time.Time:
		return v.In(d.l.zone).Format("2006-01-02 15:04")
	}
	return ""
}

// writeCSV writes one row per group and per campaign; the first column says
// which it is, the last ones what was counted and when.
func (d *compareDoc) writeCSV(w io.Writer) error {
	if _, err := io.WriteString(w, "\ufeff"); err != nil { // Excel reads UTF-8 only with it
		return err
	}
	cw := csv.NewWriter(w)
	if _, dec := d.l.marks(); dec == "," {
		cw.Comma = ';'
	}
	cw.UseCRLF = true
	head := append(append(append(d.texts("type", "name", "label_group", "campaign_count"), d.texts(campaignFacts...)...), d.figureHead()...),
		d.texts("window", "generated", "timezone")...)
	if err := cw.Write(safeCells(head)); err != nil {
		return err
	}
	end := []tableCell{textCell(d.l.t("w" + strconv.Itoa(d.WindowHours))), momentCell(&d.GeneratedAt), textCell(d.Timezone)}
	write := func(cells ...[]tableCell) error {
		var rec []string
		for _, part := range cells {
			for _, c := range part {
				rec = append(rec, d.csvText(c))
			}
		}
		return cw.Write(rec)
	}
	if d.Kind == "labels" {
		for _, c := range d.Columns {
			if err := write([]tableCell{textCell(d.l.t("group")), textCell(c.Name), textCell(c.Group), countCell(int64(len(c.CampaignIDs)))},
				make([]tableCell, len(campaignFacts)), d.figureCells(c.Figures), end); err != nil {
				return err
			}
		}
	}
	for _, c := range d.Campaigns {
		if err := write([]tableCell{textCell(d.l.t("campaign")), textCell(c.Name), textCell(""), countCell(1)}, d.facts(c),
			d.figureCells(c.Figures), end); err != nil {
			return err
		}
	}
	cw.Flush()
	return cw.Error()
}

// ── Excel ────────────────────────────────────────────────────────────────

type compareBook struct {
	*excelize.File
	d      *compareDoc
	styles map[cellFormat]int
	head   int
	bold   int
	wrap   int
	big    int
}

func (d *compareDoc) writeXLSX(w io.Writer, tmp string) error {
	b := &compareBook{File: excelize.NewFile(excelize.Options{TmpDir: tmp}), d: d, styles: map[cellFormat]int{}}
	defer func() { _ = b.Close() }()
	if err := b.makeStyles(); err != nil {
		return err
	}
	if err := b.summary(); err != nil {
		return err
	}
	tables := []compareTable{d.campaignsTable(), d.failuresTable(), d.timeTable()}
	if d.Kind == "labels" {
		tables = append([]compareTable{d.groupsTable()}, tables...)
	}
	for _, t := range tables {
		if err := b.table(t); err != nil {
			return err
		}
	}
	_ = b.SetDocProps(&excelize.DocProperties{Title: d.title(), Creator: "Messora"})
	_, err := b.WriteTo(w)
	return err
}

func (b *compareBook) makeStyles() error {
	moment := b.d.l.excelDate()
	codes := map[cellFormat]string{asCount: "#,##0", asShare: "0.0%", asMoney: "#,##0.00##", asDecimal: "#,##0.0", asMoment: moment}
	for f, code := range codes {
		id, err := b.NewStyle(&excelize.Style{CustomNumFmt: &code, Alignment: &excelize.Alignment{Vertical: "top"}})
		if err != nil {
			return err
		}
		b.styles[f] = id
	}
	var err error
	if b.styles[asText], err = b.NewStyle(&excelize.Style{NumFmt: 49, Alignment: &excelize.Alignment{Vertical: "top"}}); err != nil {
		return err
	}
	if b.head, err = b.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true, Color: "FFFFFF"},
		Fill:      excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"3B4CCA"}},
		Alignment: &excelize.Alignment{Vertical: "center", WrapText: true}}); err != nil {
		return err
	}
	if b.bold, err = b.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true}, Alignment: &excelize.Alignment{Vertical: "top"}}); err != nil {
		return err
	}
	if b.wrap, err = b.NewStyle(&excelize.Style{NumFmt: 49, Alignment: &excelize.Alignment{Vertical: "top", WrapText: true}}); err != nil {
		return err
	}
	b.big, err = b.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true, Size: 14, Color: "3B4CCA"}, Alignment: &excelize.Alignment{Vertical: "center"}})
	return err
}

func (b *compareBook) put(sheet string, col, row int, c tableCell) error {
	at, err := excelize.CoordinatesToCellName(col, row)
	if err != nil {
		return err
	}
	switch v := c.v.(type) {
	case nil:
	case string:
		// A string cell: Excel never reads it as a formula.
		err = b.SetCellStr(sheet, at, v)
	case time.Time:
		// Excel has no time zones: the cell holds the member's wall clock.
		l := v.In(b.d.l.zone)
		err = b.SetCellValue(sheet, at, time.Date(l.Year(), l.Month(), l.Day(), l.Hour(), l.Minute(), l.Second(), 0, time.UTC))
	default:
		err = b.SetCellValue(sheet, at, v)
	}
	if err != nil {
		return err
	}
	return b.SetCellStyle(sheet, at, at, b.styles[c.f])
}

func (b *compareBook) styled(sheet string, col, row int, s string, style int) error {
	at, err := excelize.CoordinatesToCellName(col, row)
	if err != nil {
		return err
	}
	if err := b.SetCellStr(sheet, at, s); err != nil {
		return err
	}
	return b.SetCellStyle(sheet, at, at, style)
}

func (b *compareBook) width(sheet string, col int, w float64) error {
	name, err := excelize.ColumnNumberToName(col)
	if err != nil {
		return err
	}
	return b.SetColWidth(sheet, name, name, w)
}

func (b *compareBook) header(sheet string, row int, head []string) error {
	for i, h := range head {
		if err := b.styled(sheet, i+1, row, h, b.head); err != nil {
			return err
		}
	}
	return b.SetRowHeight(sheet, row, 32)
}

// filter puts Excel's filter arrows on a table's header.
func (b *compareBook) filter(sheet string, top, cols, rows int) error {
	from, _ := excelize.CoordinatesToCellName(1, top)
	to, err := excelize.CoordinatesToCellName(cols, top+rows)
	if err != nil {
		return err
	}
	return b.AutoFilter(sheet, from+":"+to, nil)
}

func (b *compareBook) table(t compareTable) error {
	if _, err := b.NewSheet(t.name); err != nil {
		return err
	}
	if err := b.header(t.name, 1, t.head); err != nil {
		return err
	}
	for i, r := range t.rows {
		for j, c := range r {
			if err := b.put(t.name, j+1, i+2, c); err != nil {
				return err
			}
		}
	}
	for j, h := range t.head {
		w := min(22, float64(len([]rune(h)))*0.8+4)
		for i, r := range t.rows {
			if s, ok := r[j].v.(string); ok && i < 200 {
				w = max(w, min(44, float64(len([]rune(s)))+3))
			}
			if r[j].f == asMoment {
				w = max(w, 19)
			}
		}
		if err := b.width(t.name, j+1, max(11, w)); err != nil {
			return err
		}
	}
	if err := b.filter(t.name, 1, len(t.head), len(t.rows)); err != nil {
		return err
	}
	return b.SetPanes(t.name, &excelize.Panes{Freeze: true, XSplit: 1, YSplit: 1, TopLeftCell: "B2", ActivePane: "bottomRight"})
}

func (b *compareBook) summary() error {
	d, l := b.d, b.d.l
	sheet := l.t("summary")
	if err := b.SetSheetName("Sheet1", sheet); err != nil {
		return err
	}
	if err := b.styled(sheet, 1, 1, d.title(), b.big); err != nil {
		return err
	}
	if err := b.SetRowHeight(sheet, 1, 26); err != nil {
		return err
	}
	row := 2
	for _, x := range d.info() {
		if err := b.styled(sheet, 1, row, x[0], b.bold); err != nil {
			return err
		}
		if err := b.put(sheet, 2, row, textCell(x[1])); err != nil {
			return err
		}
		row++
	}
	row++
	head := []string{l.t("key_figures")}
	for _, c := range d.Columns {
		head = append(head, c.Name)
	}
	if err := b.header(sheet, row, head); err != nil {
		return err
	}
	top, ms := row, d.metrics()
	for _, m := range ms {
		row++
		if err := b.put(sheet, 1, row, textCell(m.name)); err != nil {
			return err
		}
		for i, c := range d.Columns {
			if err := b.put(sheet, i+2, row, m.of(c.Figures)); err != nil {
				return err
			}
		}
	}
	if err := b.filter(sheet, top, len(head), len(ms)); err != nil {
		return err
	}
	list := func(title string, lines []string) error {
		if len(lines) == 0 {
			return nil
		}
		row += 2
		if err := b.styled(sheet, 1, row, title, b.bold); err != nil {
			return err
		}
		for _, s := range lines {
			row++
			from, _ := excelize.CoordinatesToCellName(1, row)
			to, _ := excelize.CoordinatesToCellName(max(4, len(head)), row)
			if err := b.MergeCell(sheet, from, to); err != nil {
				return err
			}
			if err := b.styled(sheet, 1, row, s, b.wrap); err != nil {
				return err
			}
			wide := 42 + 22*max(3, len(head)-1)
			if err := b.SetRowHeight(sheet, row, 15*float64(1+len([]rune(s))/wide)); err != nil {
				return err
			}
		}
		return nil
	}
	if err := list(l.t("chance_title"), d.chanceLines()); err != nil {
		return err
	}
	if len(d.Columns) > 1 {
		var lines []string
		for _, x := range d.Differences {
			var vals []string
			for i, c := range d.Columns {
				vals = append(vals, c.Name+": "+d.differenceValues(x, i))
			}
			lines = append(lines, l.or("diff_"+x.Kind, x.Kind)+" — "+strings.Join(vals, "; "))
		}
		if len(lines) == 0 {
			lines = []string{l.t("diff_none")}
		}
		if err := list(l.t("diff_title"), lines); err != nil {
			return err
		}
	}
	if err := list(l.t("notes"), d.notes()); err != nil {
		return err
	}
	if err := b.width(sheet, 1, 42); err != nil {
		return err
	}
	for i := range max(3, len(d.Columns)) {
		if err := b.width(sheet, i+2, 22); err != nil {
			return err
		}
	}
	return b.SetPanes(sheet, &excelize.Panes{Freeze: true, XSplit: 1, YSplit: top, TopLeftCell: "B" + strconv.Itoa(top+1), ActivePane: "bottomRight"})
}

// filledBody is a template's text with the campaign's values in place of
// its numbered or named variables.
func filledBody(t CompareTemplate) string {
	var p struct {
		Body json.RawMessage `json:"body"`
	}
	_ = json.Unmarshal(t.Params, &p)
	out := t.Body
	var list []string
	if json.Unmarshal(p.Body, &list) == nil {
		pairs := make([]string, 0, 2*len(list))
		for i, v := range list {
			pairs = append(pairs, "{{"+strconv.Itoa(i+1)+"}}", v)
		}
		return strings.NewReplacer(pairs...).Replace(out)
	}
	named := map[string]string{}
	if json.Unmarshal(p.Body, &named) == nil {
		pairs := make([]string, 0, 2*len(named))
		for k, v := range named {
			pairs = append(pairs, "{{"+k+"}}", v)
		}
		return strings.NewReplacer(pairs...).Replace(out)
	}
	return out
}
