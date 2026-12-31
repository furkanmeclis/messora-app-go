package paper

import (
	"fmt"
	"io"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/xuri/excelize/v2"
)

// maxCell is the longest text Excel keeps in a cell.
const maxCell = 32_000

// WriteXLSX writes the prepared table as a workbook; tmp is where excelize
// may keep a large one meanwhile.
func (d *Doc) WriteXLSX(w io.Writer, tmp string) error {
	b := excelize.NewFile(excelize.Options{TmpDir: tmp})
	defer func() { _ = b.Close() }()
	sheet := sheetName(d.Title)
	if err := b.SetSheetName("Sheet1", sheet); err != nil {
		return err
	}
	st, err := d.styles(b)
	if err != nil {
		return err
	}
	last, err := excelize.ColumnNumberToName(len(d.Columns) + 1)
	if err != nil {
		return err
	}
	// The letterhead above the table; a logo stands over the name.
	type line struct {
		text   string
		style  int
		height float64
	}
	var head []line
	if len(d.Logo) > 0 {
		head = append(head, line{"", st.plain, 44})
		if err := b.AddPictureFromBytes(sheet, "A1", &excelize.Picture{Extension: ".png", File: d.Logo,
			Format: &excelize.GraphicOptions{AltText: d.Company, OffsetX: 4, OffsetY: 4, ScaleX: logoScale(d.Logo), ScaleY: logoScale(d.Logo), Positioning: "oneCell"}}); err != nil {
			return err
		}
	}
	head = append(head, line{d.Company, st.company, 20}, line{d.Title, st.title, 32})
	if d.Description != "" {
		head = append(head, line{d.Description, st.muted, 18})
	}
	head = append(head, line{d.byline(), st.muted, 18})
	if n := d.note(); n != "" {
		head = append(head, line{n, st.warn, 18})
	}
	// An accent under the letterhead, then the table.
	accent := len(head) + 1
	headRow := accent + 2
	first, end := headRow+1, headRow+len(d.Rows)

	// What Flush writes after the rows has to be there before.
	if err := d.pageSetup(b, sheet, last, headRow, end); err != nil {
		return err
	}
	sw, err := b.NewStreamWriter(sheet)
	if err != nil {
		return err
	}
	if err := sw.SetColWidth(1, 1, 11); err != nil {
		return err
	}
	for i := range d.Columns {
		if err := sw.SetColWidth(i+2, i+2, d.width(i)); err != nil {
			return err
		}
	}
	if err := sw.SetPanes(&excelize.Panes{Freeze: true, YSplit: headRow, TopLeftCell: fmt.Sprintf("A%d", first), ActivePane: "bottomLeft"}); err != nil {
		return err
	}
	for i, l := range head {
		if err := sw.SetRow(fmt.Sprintf("A%d", i+1), []any{excelize.Cell{StyleID: l.style, Value: l.text}}, excelize.RowOpts{Height: l.height}); err != nil {
			return err
		}
	}
	band := make([]any, len(d.Columns)+1)
	for i := range band {
		band[i] = excelize.Cell{StyleID: st.accent}
	}
	if err := sw.SetRow(fmt.Sprintf("A%d", accent), band, excelize.RowOpts{Height: 3}); err != nil {
		return err
	}
	labels := []any{excelize.Cell{StyleID: st.heads[0], Value: "#"}}
	for _, c := range d.Columns {
		style := st.heads[0]
		if c.numeric() {
			style = st.heads[1]
		}
		labels = append(labels, excelize.Cell{StyleID: style, Value: c.Label})
	}
	if err := sw.SetRow(fmt.Sprintf("A%d", headRow), labels, excelize.RowOpts{Height: 28}); err != nil {
		return err
	}
	for n, r := range d.Rows {
		row := first + n
		cells := make([]any, 0, len(r)+1)
		look := st.rows[n%2]
		cells = append(cells, excelize.Cell{StyleID: look.index, Value: n + 1})
		for i, v := range r {
			c := excelize.Cell{StyleID: look.columns[i], Value: d.cell(v, i)}
			if f := d.Columns[i].Formula; f != nil {
				c.Formula = f.excel(func(j int) string { return ref(j, row) })
			}
			cells = append(cells, c)
		}
		if err := sw.SetRow(fmt.Sprintf("A%d", row), cells, d.rowHeight(r)); err != nil {
			return err
		}
	}
	for n, t := range d.totals {
		cells := []any{excelize.Cell{StyleID: st.totalLabel, Value: d.word(t.kind)}}
		for i := range d.Columns {
			c := excelize.Cell{StyleID: st.totals[i]}
			if d.Columns[i].Total == t.kind && len(d.Rows) > 0 {
				if t.kind == Count {
					c.StyleID = st.count
				}
				c.Value, c.Formula = d.cell(t.cells[i], i), d.totalFormula(i, t.kind, first, end)
			}
			cells = append(cells, c)
		}
		if err := sw.SetRow(fmt.Sprintf("A%d", end+1+n), cells, excelize.RowOpts{Height: 24}); err != nil {
			return err
		}
	}
	if err := sw.Flush(); err != nil {
		return err
	}
	return b.Write(w)
}

func (d *Doc) byline() string {
	layout, _ := d.dateLayout()
	s := d.word("date") + ": " + d.At.In(d.Zone).Format(layout+" 15:04")
	if d.Author != "" {
		s += "  ·  " + d.word("author") + ": " + d.Author
	}
	return s + "  ·  " + fmt.Sprintf(d.word("rows"), d.number(float64(len(d.Rows)), 0))
}

// pageSetup is what a printed copy looks like: the letterhead's name, the
// page numbers, the headings on every page.
func (d *Doc) pageSetup(b *excelize.File, sheet, last string, headRow, end int) error {
	if len(d.Rows) > 0 {
		if err := b.AutoFilter(sheet, fmt.Sprintf("A%d:%s%d", headRow, last, end), nil); err != nil {
			return err
		}
	}
	paper, wide, height := 9, 1, 0 // A4, one page wide
	orientation := "portrait"
	if d.landscape() {
		orientation = "landscape"
	}
	if err := b.SetPageLayout(sheet, &excelize.PageLayoutOptions{Size: &paper, Orientation: &orientation, FitToWidth: &wide, FitToHeight: &height}); err != nil {
		return err
	}
	grid := false
	if err := b.SetSheetView(sheet, 0, &excelize.ViewOptions{ShowGridLines: &grid}); err != nil {
		return err
	}
	fit := true
	if err := b.SetSheetProps(sheet, &excelize.SheetPropsOptions{FitToPage: &fit}); err != nil {
		return err
	}
	// & starts a code in a header; the limit of one is 255 characters.
	name := strings.ReplaceAll(clip(d.Company, 80), "&", "&&")
	if err := b.SetHeaderFooter(sheet, &excelize.HeaderFooterOptions{OddFooter: "&L" + name + "&R" + d.word("page") + " &P / &N"}); err != nil {
		return err
	}
	if err := b.SetDefinedName(&excelize.DefinedName{Name: "_xlnm.Print_Titles", Scope: sheet,
		RefersTo: fmt.Sprintf("'%s'!$%d:$%d", strings.ReplaceAll(sheet, "'", "''"), headRow, headRow)}); err != nil {
		return err
	}
	return b.SetDocProps(&excelize.DocProperties{Title: d.Title, Creator: d.Author, LastModifiedBy: d.Author, Description: d.Company,
		Created: d.At.UTC().Format(time.RFC3339), Modified: d.At.UTC().Format(time.RFC3339)})
}

type rowStyles struct {
	index   int
	columns []int
}

type styles struct {
	plain, company, title, muted, warn, accent, totalLabel, count int
	totals                                                        []int
	heads                                                         [2]int       // of texts and of figures
	rows                                                          [2]rowStyles // every second one is shaded
}

func (d *Doc) styles(b *excelize.File) (st styles, err error) {
	add := func(s *excelize.Style) int {
		id, serr := b.NewStyle(s)
		if err == nil {
			err = serr
		}
		return id
	}
	font := func(size float64, bold bool, color string) *excelize.Font {
		return &excelize.Font{Family: "Calibri", Size: size, Bold: bold, Color: color}
	}
	fill := func(color string) excelize.Fill {
		return excelize.Fill{Type: "pattern", Color: []string{color}, Pattern: 1}
	}
	at := func(side string) *excelize.Alignment {
		return &excelize.Alignment{Horizontal: side, Vertical: "center", Indent: 1}
	}
	middle := &excelize.Alignment{Vertical: "center"}
	line := []excelize.Border{{Type: "bottom", Color: "E1E6F0", Style: 1}}
	under := []excelize.Border{{Type: "bottom", Color: "3B4CCA", Style: 2}}
	top := []excelize.Border{{Type: "top", Color: "3B4CCA", Style: 1}, {Type: "bottom", Color: "E1E6F0", Style: 1}}
	st.plain = add(&excelize.Style{})
	st.company = add(&excelize.Style{Font: font(12, true, "3B4CCA"), Alignment: middle})
	st.title = add(&excelize.Style{Font: font(20, true, "0B1220"), Alignment: middle})
	st.muted = add(&excelize.Style{Font: font(10.5, false, "5A647A"), Alignment: middle})
	st.warn = add(&excelize.Style{Font: font(10.5, true, "B45309"), Alignment: middle})
	st.accent = add(&excelize.Style{Fill: fill("3B4CCA")})
	for i, side := range []string{"left", "right"} {
		a := at(side)
		a.WrapText = true
		st.heads[i] = add(&excelize.Style{Font: font(10.5, true, "3B4CCA"), Fill: fill("EEF0FD"), Border: under, Alignment: a})
	}
	whole := "#,##0"
	st.totalLabel = add(&excelize.Style{Font: font(11, true, "3B4CCA"), Fill: fill("EEF0FD"), Border: top, Alignment: at("left")})
	st.count = add(&excelize.Style{Font: font(11, true, "0B1220"), Fill: fill("EEF0FD"), Border: top, CustomNumFmt: &whole, Alignment: at("left")})
	for n, back := range []string{"FFFFFF", "F8F9FD"} {
		st.rows[n].index = add(&excelize.Style{Font: font(10, false, "8A93A6"), Fill: fill(back), Border: line, Alignment: at("left")})
		for i := range d.Columns {
			format, a := d.format(i), at(d.side(i))
			a.WrapText = d.Columns[i].Kind == Text
			st.rows[n].columns = append(st.rows[n].columns, add(&excelize.Style{Font: font(11, false, "1B2438"), Fill: fill(back), Border: line, CustomNumFmt: &format, Alignment: a}))
		}
	}
	for i := range d.Columns {
		format := d.format(i)
		st.totals = append(st.totals, add(&excelize.Style{Font: font(11, true, "0B1220"), Fill: fill("EEF0FD"), Border: top, CustomNumFmt: &format, Alignment: at(d.side(i))}))
	}
	return st, err
}

// rowHeight leaves room around a line; a long text gets its lines.
func (d *Doc) rowHeight(r []any) excelize.RowOpts {
	lines := 1
	for _, v := range r {
		if s, ok := v.(string); ok {
			n := strings.Count(s, "\n") + 1 + utf8.RuneCountInString(s)/58
			lines = max(lines, n)
		}
	}
	return excelize.RowOpts{Height: min(float64(lines)*15+7, 300)}
}

// format is the number format of column i. Excel writes its separators in
// the language of whoever opens the file.
func (d *Doc) format(i int) string {
	zeros := ""
	if n := d.digits[i]; n > 0 {
		zeros = "." + strings.Repeat("0", n)
	}
	switch c := d.Columns[i]; c.Kind {
	case Number:
		return "#,##0" + zeros
	case Ratio:
		return "0.0%"
	case Money:
		return `#,##0` + zeros + ` "` + c.Currency + `"`
	case Date:
		_, f := d.dateLayout()
		return f
	case DateTime:
		_, f := d.dateLayout()
		return f + " hh:mm"
	}
	return "@" // text stays text, also when somebody edits the cell
}

// cell is a value as the workbook keeps it: figures as numbers, days as
// Excel days in the reader's time zone, everything else as text.
func (d *Doc) cell(v any, i int) any {
	switch x := v.(type) {
	case string:
		return clip(printable(x), maxCell)
	case bool:
		return d.show(x, i, Boolean)
	case time.Time:
		t := x.In(d.Zone)
		return time.Date(t.Year(), t.Month(), t.Day(), t.Hour(), t.Minute(), t.Second(), 0, time.UTC)
	}
	return v
}

// printable leaves out the control characters XML cannot hold.
func printable(s string) string {
	return strings.Map(func(r rune) rune {
		if r < ' ' && r != '\n' && r != '\t' || r == utf8.RuneError || r == 0xFFFE || r == 0xFFFF {
			return -1
		}
		return r
	}, s)
}

func clip(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n-1]) + "…"
}

func ref(column, row int) string {
	name, _ := excelize.ColumnNumberToName(column + 2) // the first one counts
	return fmt.Sprintf("%s%d", name, row)
}

// excel is the formula of a row; at names a column's cell.
func (f *Formula) excel(at func(int) string) string {
	refs := make([]string, len(f.Of))
	for i, j := range f.Of {
		refs[i] = at(j)
	}
	switch f.Op {
	case OpRatio:
		return fmt.Sprintf(`IF(OR(%s="",%s=""),"",IFERROR(%s/%s,""))`, refs[0], refs[1], refs[0], refs[1])
	case OpDifference:
		return fmt.Sprintf(`IF(OR(%s="",%s=""),"",%s-%s)`, refs[0], refs[1], refs[0], refs[1])
	}
	return "SUM(" + strings.Join(refs, ",") + ")"
}

func (d *Doc) totalFormula(i int, kind string, first, end int) string {
	span := func(j int) string { return ref(j, first) + ":" + ref(j, end) }
	c := d.Columns[i]
	switch {
	case kind == Count && c.numeric():
		return "COUNT(" + span(i) + ")"
	case kind == Count:
		return "COUNTA(" + span(i) + ")"
	case c.Formula != nil && c.Formula.Op == OpRatio:
		return fmt.Sprintf(`IFERROR(SUM(%s)/SUM(%s),"")`, span(c.Formula.Of[0]), span(c.Formula.Of[1]))
	case kind == Average:
		return "AVERAGE(" + span(i) + ")"
	}
	return "SUM(" + span(i) + ")"
}

// width is a column's width in characters, by its heading and first rows.
func (d *Doc) width(i int) float64 {
	n := utf8.RuneCountInString(d.Columns[i].Label) + 4 // the filter's arrow
	for _, r := range d.Rows[:min(len(d.Rows), 200)] {
		n = max(n, utf8.RuneCountInString(d.show(r[i], i, d.Columns[i].Kind))+2)
	}
	for _, t := range d.totals {
		n = max(n, utf8.RuneCountInString(d.show(t.cells[i], i, d.Columns[i].Kind))+3)
	}
	return float64(min(max(n+3, 12), 60)) // with the indent
}

// sheetName is the title as Excel allows it for a sheet.
func sheetName(title string) string {
	s := strings.Trim(strings.Map(func(r rune) rune {
		if strings.ContainsRune(`:\/?*[]'`, r) || r < ' ' {
			return ' '
		}
		return r
	}, title), " ")
	s = strings.TrimSpace(clip(strings.Join(strings.Fields(s), " "), 31))
	if s == "" || strings.EqualFold(s, "history") {
		return "Messora"
	}
	return s
}

func (d *Doc) side(i int) string {
	if d.Columns[i].numeric() {
		return "right"
	}
	return "left"
}
