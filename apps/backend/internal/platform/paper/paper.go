// Package paper writes a table as an Excel workbook or a PDF with one
// common letterhead: the company's logo and name, the title, the date, who
// prepared it, and page numbers. Figures are formatted for the reader's
// language.
//
// Whoever fills a Doc reads the values from the company's data; the only
// formulas of a workbook are the ones Formula and Column.Total name. Text of
// customers is always written as text, never as a formula.
package paper

import (
	"fmt"
	"math"
	"slices"
	"strconv"
	"strings"
	"time"
)

// Kinds of a column.
const (
	Text     = "text"
	Date     = "date"
	DateTime = "datetime"
	Boolean  = "boolean"
	Number   = "number"
	Ratio    = "ratio" // 0–1, shown as a percentage
	Money    = "money"
)

// Totals under a column.
const (
	Sum     = "sum"
	Average = "average"
	Count   = "count"
)

// Formula operations.
const (
	OpSum        = "sum"
	OpDifference = "difference"
	OpRatio      = "ratio"
)

// Languages of a file.
var Languages = []string{"tr", "en", "de", "fr", "es", "it"}

// Formula works a column out from others of the same row (positions in
// Doc.Columns); none of them may be worked out itself.
type Formula struct {
	Op string
	Of []int
}

// Column is a column with what stands under it.
type Column struct {
	Label    string
	Kind     string
	Currency string // ISO 4217 code of money
	Formula  *Formula
	Total    string // "" = none
}

func (c Column) numeric() bool { return c.Kind == Number || c.Kind == Ratio || c.Kind == Money }

// Doc is a table with its letterhead.
type Doc struct {
	Company string
	Logo    []byte // PNG; the name stands for a missing one
	Title   string
	// Description is one line under the title.
	Description string
	Author      string
	At          time.Time
	Zone        *time.Location
	Lang        string
	Columns     []Column
	// Rows hold a value per column: string, float64, bool, time.Time or
	// nil. Those of a column with a formula are filled in by New.
	Rows [][]any
	// Partial: there are more rows than the file holds.
	Partial bool

	totals []totalRow
	digits []int // decimals of each column
}

type totalRow struct {
	kind  string
	cells []any
}

// Prepare works out the formulas and totals and checks the table. It is
// called once, before writing.
func (d *Doc) Prepare() error {
	if d.Zone == nil {
		d.Zone = time.UTC
	}
	if !slices.Contains(Languages, d.Lang) {
		d.Lang = "en"
	}
	if len(d.Columns) == 0 {
		return fmt.Errorf("paper: no columns")
	}
	for i, c := range d.Columns {
		if c.Formula != nil {
			if err := d.checkFormula(i); err != nil {
				return err
			}
		}
		if c.Total != "" && c.Total != Count && !c.numeric() {
			return fmt.Errorf("paper: %q has no %s", c.Label, c.Total)
		}
	}
	for _, r := range d.Rows {
		if len(r) != len(d.Columns) {
			return fmt.Errorf("paper: a row of %d values for %d columns", len(r), len(d.Columns))
		}
		for i, c := range d.Columns {
			if c.Formula != nil {
				r[i] = c.Formula.of(func(j int) any { return r[j] })
			}
		}
	}
	d.totals = nil
	for _, kind := range []string{Sum, Average, Count} {
		if !slices.ContainsFunc(d.Columns, func(c Column) bool { return c.Total == kind }) {
			continue
		}
		t := totalRow{kind: kind, cells: make([]any, len(d.Columns))}
		for i, c := range d.Columns {
			if c.Total == kind {
				t.cells[i] = d.total(i, kind)
			}
		}
		d.totals = append(d.totals, t)
	}
	d.digits = make([]int, len(d.Columns))
	for i, c := range d.Columns {
		d.digits[i] = d.decimals(i, c)
	}
	return nil
}

func (d *Doc) checkFormula(i int) error {
	f := d.Columns[i].Formula
	if !slices.Contains([]string{OpSum, OpDifference, OpRatio}, f.Op) || len(f.Of) < 2 || f.Op != OpSum && len(f.Of) != 2 {
		return fmt.Errorf("paper: the formula of %q is not known", d.Columns[i].Label)
	}
	for _, j := range f.Of {
		if j < 0 || j >= len(d.Columns) || j == i || d.Columns[j].Formula != nil || !d.Columns[j].numeric() {
			return fmt.Errorf("paper: the formula of %q needs columns with figures", d.Columns[i].Label)
		}
	}
	return nil
}

// of works the formula out; nil when a value it needs is missing.
func (f *Formula) of(at func(int) any) any {
	first, ok := at(f.Of[0]).(float64)
	if !ok && f.Op != OpSum {
		return nil
	}
	switch f.Op {
	case OpSum:
		sum, any := 0.0, false
		for _, j := range f.Of {
			if v, ok := at(j).(float64); ok {
				sum, any = sum+v, true
			}
		}
		if !any {
			return nil
		}
		return sum
	case OpDifference:
		if v, ok := at(f.Of[1]).(float64); ok {
			return first - v
		}
	case OpRatio:
		if v, ok := at(f.Of[1]).(float64); ok && v != 0 {
			return first / v
		}
	}
	return nil
}

// total is what stands under column i. The total of a share is the share of
// the totals, not a sum of shares.
func (d *Doc) total(i int, kind string) any {
	if f := d.Columns[i].Formula; f != nil && f.Op == OpRatio && kind != Count {
		return f.of(func(j int) any { return d.total(j, Sum) })
	}
	sum, n := 0.0, 0
	for _, r := range d.Rows {
		switch v := r[i].(type) {
		case nil:
			continue
		case float64:
			sum += v
		}
		n++
	}
	switch {
	case kind == Count:
		return float64(n)
	case n == 0:
		return nil
	case kind == Average:
		return sum / float64(n)
	}
	return sum
}

// decimals is how many a column is written with: none for whole numbers,
// two for others and for money, four for prices of fractions of a cent.
func (d *Doc) decimals(i int, c Column) int {
	if c.Kind == Ratio {
		return 1
	}
	need := 0
	if c.Kind == Money {
		need = 2
	}
	for _, r := range d.Rows {
		v, ok := r[i].(float64)
		if !ok {
			continue
		}
		if math.Abs(v-math.Round(v)) > 1e-9 {
			need = max(need, 2)
		}
		if math.Abs(v) < 0.1 && math.Abs(v*100-math.Round(v*100)) > 1e-6 {
			return 4
		}
	}
	return need
}

// ── Words and formats ─────────────────────────────────────────────────────

var words = map[string]map[string]string{
	"tr": {"records": "Kayıt", "date": "Tarih", "author": "Hazırlayan", "page": "Sayfa", "sum": "Toplam", "average": "Ortalama", "count": "Adet", "yes": "Evet", "no": "Hayır",
		"partial": "Kayıtların tamamı değil: ilk %s satır.", "rows": "%s satır"},
	"en": {"records": "Records", "date": "Date", "author": "Prepared by", "page": "Page", "sum": "Total", "average": "Average", "count": "Count", "yes": "Yes", "no": "No",
		"partial": "Not every record: the first %s rows.", "rows": "%s rows"},
	"de": {"records": "Einträge", "date": "Datum", "author": "Erstellt von", "page": "Seite", "sum": "Summe", "average": "Durchschnitt", "count": "Anzahl", "yes": "Ja", "no": "Nein",
		"partial": "Nicht alle Einträge: die ersten %s Zeilen.", "rows": "%s Zeilen"},
	"fr": {"records": "Enregistrements", "date": "Date", "author": "Préparé par", "page": "Page", "sum": "Total", "average": "Moyenne", "count": "Nombre", "yes": "Oui", "no": "Non",
		"partial": "Pas tous les enregistrements : les %s premières lignes.", "rows": "%s lignes"},
	"es": {"records": "Registros", "date": "Fecha", "author": "Preparado por", "page": "Página", "sum": "Total", "average": "Promedio", "count": "Cantidad", "yes": "Sí", "no": "No",
		"partial": "No son todos los registros: las primeras %s filas.", "rows": "%s filas"},
	"it": {"records": "Record", "date": "Data", "author": "Preparato da", "page": "Pagina", "sum": "Totale", "average": "Media", "count": "Numero", "yes": "Sì", "no": "No", //nolint:misspell // Italian
		"partial": "Non tutti i record: le prime %s righe.", "rows": "%s righe"},
}

func (d *Doc) word(key string) string { return words[d.Lang][key] }

// note says that the file is not everything ("" when it is).
func (d *Doc) note() string {
	if !d.Partial {
		return ""
	}
	return fmt.Sprintf(d.word("partial"), d.number(float64(len(d.Rows)), 0))
}

// number groups thousands and marks decimals the way the language does.
func (d *Doc) number(v float64, digits int) string {
	group, mark := ".", ","
	switch d.Lang {
	case "en":
		group, mark = ",", "."
	case "fr":
		group = "\u00a0"
	}
	s := strconv.FormatFloat(math.Abs(v), 'f', digits, 64)
	whole, frac, _ := strings.Cut(s, ".")
	var b strings.Builder
	if v < 0 && strings.Trim(s, "0.") != "" {
		b.WriteByte('-')
	}
	for i, r := range whole {
		if i > 0 && (len(whole)-i)%3 == 0 {
			b.WriteString(group)
		}
		b.WriteRune(r)
	}
	if frac != "" {
		b.WriteString(mark + frac)
	}
	return b.String()
}

// dateLayout is a day in the language, for Go and for Excel.
func (d *Doc) dateLayout() (layout, excel string) {
	switch d.Lang {
	case "tr", "de":
		return "02.01.2006", "dd.mm.yyyy"
	case "en":
		return "2006-01-02", "yyyy-mm-dd"
	}
	return "02/01/2006", "dd/mm/yyyy"
}

// show writes a value of column i as people read it.
func (d *Doc) show(v any, i int, kind string) string {
	switch x := v.(type) {
	case string:
		return x
	case bool:
		if x {
			return d.word("yes")
		}
		return d.word("no")
	case time.Time:
		layout, _ := d.dateLayout()
		if kind == DateTime {
			layout += " 15:04"
		}
		return x.In(d.Zone).Format(layout)
	case float64:
		switch kind {
		case Ratio:
			s := d.number(x*100, 1)
			if d.Lang == "tr" {
				if n, neg := strings.CutPrefix(s, "-"); neg {
					return "-%" + n
				}
				return "%" + s
			}
			if d.Lang == "en" || d.Lang == "it" {
				return s + "%"
			}
			return s + "\u00a0%"
		case Money:
			return d.number(x, d.digits[i]) + "\u00a0" + d.Columns[i].Currency
		}
		return d.number(x, d.digits[i])
	}
	return ""
}
