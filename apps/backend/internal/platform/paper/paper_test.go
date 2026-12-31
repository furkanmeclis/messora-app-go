package paper

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"io"
	"math"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/ledongthuc/pdf"
	"github.com/xuri/excelize/v2"
)

const letters = "ığüşöçİĞÜŞÖÇ äöüß éèêëçœ ñ¿¡áíóú àìòù €"

func logo(t *testing.T) []byte {
	t.Helper()
	m := image.NewRGBA(image.Rect(0, 0, 300, 100))
	for i := range m.Pix {
		m.Pix[i] = 0xff
	}
	for x := 20; x < 280; x++ {
		m.Set(x, 50, color.RGBA{0x3B, 0x4C, 0xCA, 0xFF})
	}
	var b bytes.Buffer
	if err := png.Encode(&b, m); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func sample(t *testing.T, lang string) *Doc {
	t.Helper()
	at := time.Date(2026, 3, 5, 21, 30, 0, 0, time.UTC)
	d := &Doc{Company: "Örnek Çiçekçilik & Oğulları", Logo: logo(t), Title: "Şubat satışları", Description: letters, Author: "Deniz Örnek", At: at,
		Zone: time.FixedZone("TRT", 3*3600), Lang: lang, Partial: true,
		Columns: []Column{{Label: "Ad", Kind: Text, Total: Count}, {Label: "Tarih", Kind: Date}, {Label: "Gönderilen", Kind: Number, Total: Sum},
			{Label: "Okunan", Kind: Number, Total: Sum}, {Label: "Okunma oranı", Kind: Ratio, Formula: &Formula{OpRatio, []int{3, 2}}, Total: Sum},
			{Label: "Tutar", Kind: Money, Currency: "TRY", Total: Average}, {Label: "Aktif", Kind: Boolean}}}
	d.Rows = [][]any{
		{`=HYPERLINK("http://x.example","tıkla")`, at, 1000.0, 250.0, nil, 1250.5, true},
		{"+905550000000", at, 3000.0, 2250.0, nil, 749.5, false},
		{"@SUM(1+1)", nil, 0.0, nil, nil, nil, nil},
		{letters, at, 500.0, 500.0, nil, 100.0, true},
	}
	if err := d.Prepare(); err != nil {
		t.Fatal(err)
	}
	return d
}

func open(t *testing.T, d *Doc) (*excelize.File, string, int) {
	t.Helper()
	var out bytes.Buffer
	if err := d.WriteXLSX(&out, t.TempDir()); err != nil {
		t.Fatal(err)
	}
	if dir := os.Getenv("PAPER_OUT"); dir != "" {
		_ = os.WriteFile(dir+"/"+d.Lang+".xlsx", out.Bytes(), 0o600)
	}
	b, err := excelize.OpenReader(bytes.NewReader(out.Bytes()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = b.Close() })
	sheet := b.GetSheetName(0)
	for row := 1; row < 20; row++ {
		if v, _ := b.GetCellValue(sheet, fmt.Sprintf("A%d", row)); v == "#" {
			return b, sheet, row
		}
	}
	t.Fatal("no headings")
	return nil, "", 0
}

// The figures of the workbook are the data's, its formulas are the defined
// ones, and Excel works them out to what was written beside them.
func TestWorkbook(t *testing.T) {
	d := sample(t, "tr")
	b, sheet, head := open(t, d)
	raw := excelize.Options{RawCellValue: true}
	get := func(col string, row int) string {
		v, err := b.GetCellValue(sheet, fmt.Sprintf("%s%d", col, head+row), raw)
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	for i, want := range []string{"=HYPERLINK(\"http://x.example\",\"tıkla\")", "+905550000000", "@SUM(1+1)", letters} {
		if got := get("B", i+1); got != want {
			t.Errorf("text %q, want %q", got, want)
		}
		if f, _ := b.GetCellFormula(sheet, fmt.Sprintf("B%d", head+i+1)); f != "" {
			t.Errorf("a customer's text became the formula %q", f)
		}
		if typ, _ := b.GetCellType(sheet, fmt.Sprintf("B%d", head+i+1)); typ != excelize.CellTypeInlineString && typ != excelize.CellTypeSharedString {
			t.Errorf("a customer's text is kept as %v", typ)
		}
	}
	formulas := map[string]string{}
	for row := 1; row <= len(d.Rows)+len(d.totals); row++ {
		for _, col := range []string{"B", "C", "D", "E", "F", "G", "H"} {
			cell := fmt.Sprintf("%s%d", col, head+row)
			f, _ := b.GetCellFormula(sheet, cell)
			if f == "" {
				continue
			}
			formulas[cell] = f
			calc, err := b.CalcCellValue(sheet, cell, raw)
			if err != nil {
				t.Errorf("%s =%s: %v", cell, f, err)
			}
			if got := get(col, row); got != calc && !near(got, calc) {
				t.Errorf("%s =%s: written %q, worked out %q", cell, f, got, calc)
			}
		}
	}
	first, end := head+1, head+4
	if f := formulas[fmt.Sprintf("D%d", end+1)]; f != fmt.Sprintf("SUM(D%d:D%d)", first, end) {
		t.Errorf("the total is %q", f)
	}
	if got := get("D", 5); got != "4500" {
		t.Errorf("total %s", got)
	}
	if got := get("F", 5); !near(got, "0.6666666666666666") {
		t.Errorf("the share of the totals is %s", got)
	}
	if got, _ := b.GetCellValue(sheet, fmt.Sprintf("C%d", first)); got != "06.03.2026" {
		t.Errorf("the day in the reader's time zone: %q", got)
	}
	if pics, err := b.GetPictures(sheet, "A1"); err != nil || len(pics) != 1 {
		t.Errorf("the logo: %d %v", len(pics), err)
	}
	if hf, err := b.GetHeaderFooter(sheet); err != nil || !strings.Contains(hf.OddFooter, "Çiçekçilik && Oğulları&RSayfa &P / &N") {
		t.Errorf("the footer: %+v %v", hf, err)
	}
	var texts []string
	for row := 1; row < head; row++ {
		v, _ := b.GetCellValue(sheet, fmt.Sprintf("A%d", row))
		texts = append(texts, v)
	}
	all := strings.Join(texts, "\n")
	for _, w := range []string{"Örnek Çiçekçilik & Oğulları", "Şubat satışları", "Tarih: 06.03.2026 00:30", "Hazırlayan: Deniz Örnek", "ilk 4 satır"} {
		if !strings.Contains(all, w) {
			t.Errorf("no %q in the letterhead:\n%s", w, all)
		}
	}
}

func near(a, b string) bool {
	var x, y float64
	if _, err := fmt.Sscan(a, &x); err != nil {
		return false
	}
	if _, err := fmt.Sscan(b, &y); err != nil {
		return false
	}
	return x-y < 1e-9 && y-x < 1e-9
}

func pdfText(t *testing.T, b []byte) (string, int) {
	t.Helper()
	r, err := pdf.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		t.Fatal(err)
	}
	var s strings.Builder
	for i := 1; i <= r.NumPage(); i++ {
		c, err := r.Page(i).GetPlainText(nil)
		if err != nil {
			t.Fatal(err)
		}
		s.WriteString(c)
	}
	return s.String(), r.NumPage()
}

func TestPDFInSixLanguages(t *testing.T) {
	for lang, want := range map[string][]string{
		"tr": {"1.250,50\u00a0TRY", "%25,0", "06.03.2026", "Hazırlayan: Deniz Örnek", "Sayfa 1 / 1", "4.500", "Evet"},
		"en": {"1,250.50\u00a0TRY", "25.0%", "2026-03-06", "Prepared by: Deniz Örnek", "Page 1 / 1", "4,500", "Yes"},
		"de": {"1.250,50\u00a0TRY", "25,0\u00a0%", "06.03.2026", "Erstellt von", "Seite 1 / 1"},
		"fr": {"1\u00a0250,50\u00a0TRY", "25,0\u00a0%", "06/03/2026", "Préparé par", "Page 1 / 1"},
		"es": {"1.250,50\u00a0TRY", "06/03/2026", "Preparado por", "Página 1 / 1", "Sí"},
		"it": {"1.250,50\u00a0TRY", "25,0%", "06/03/2026", "Preparato da", "Pagina 1 / 1", "Sì"}, //nolint:misspell // Italian
	} {
		var out bytes.Buffer
		if err := sample(t, lang).WritePDF(&out); err != nil {
			t.Fatal(err)
		}
		if dir := os.Getenv("PAPER_OUT"); dir != "" {
			_ = os.WriteFile(dir+"/"+lang+".pdf", out.Bytes(), 0o600)
		}
		text, _ := pdfText(t, out.Bytes())
		for _, w := range append(want, letters, "Şubat satışları", "+905550000000") {
			if !strings.Contains(text, w) {
				t.Errorf("%s: no %q in\n%s", lang, w, text)
			}
		}
	}
}

func TestLongPDFRepeatsHeadings(t *testing.T) {
	d := &Doc{Title: "Uzun", Lang: "tr", At: time.Now(), Columns: []Column{{Label: "Müşteri", Kind: Text}, {Label: "Adet", Kind: Number, Total: Sum}}}
	for i := range 300 {
		d.Rows = append(d.Rows, []any{fmt.Sprintf("Kişi %d 😀 日本", i), float64(i)})
	}
	if err := d.Prepare(); err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err := d.WritePDF(&out); err != nil {
		t.Fatal(err)
	}
	text, n := pdfText(t, out.Bytes())
	if n < 5 || strings.Count(text, "Müşteri") != n || !strings.Contains(text, fmt.Sprintf("Sayfa %d / %d", n, n)) || !strings.Contains(text, "44.850") {
		t.Errorf("%d pages, %d headings", n, strings.Count(text, "Müşteri"))
	}
	if !strings.Contains(text, "Kişi 7  ??") && !strings.Contains(text, "Kişi 7 ??") {
		t.Error("letters without a glyph must be marked")
	}
}

func TestRefusesUnknownFormulas(t *testing.T) {
	base := []Column{{Label: "a", Kind: Text}, {Label: "b", Kind: Number}, {Label: "c", Kind: Number}}
	for name, c := range map[string]Column{
		"operation": {Label: "x", Kind: Number, Formula: &Formula{"WEBSERVICE", []int{1, 2}}},
		"text":      {Label: "x", Kind: Number, Formula: &Formula{OpSum, []int{0, 1}}},
		"itself":    {Label: "x", Kind: Number, Formula: &Formula{OpSum, []int{1, 3}}},
		"sum":       {Label: "x", Kind: Text, Total: Sum},
	} {
		d := &Doc{Columns: append(append([]Column{}, base...), c)}
		if d.Prepare() == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

// TestPreview writes a file as a company would see it, to look at
// (PAPER_OUT names the folder). The names and figures are invented.
func TestPreview(t *testing.T) {
	dir := os.Getenv("PAPER_OUT")
	if dir == "" {
		t.Skip("PAPER_OUT is not set")
	}
	d := &Doc{Company: "Lodos Ev Tekstili", Title: "Şubat kampanyaları", Description: "1–28 Şubat arasında gönderilen kampanyalar, gönderime göre sıralı",
		Author: "Deniz Örnek", At: time.Date(2026, 3, 2, 9, 40, 0, 0, time.UTC), Zone: time.FixedZone("TRT", 3*3600), Lang: "tr",
		Columns: []Column{{Label: "Kampanya", Kind: Text}, {Label: "Tarih", Kind: Date}, {Label: "Gönderilen", Kind: Number, Total: Sum}, {Label: "Okunan", Kind: Number, Total: Sum},
			{Label: "Okunma oranı", Kind: Ratio, Formula: &Formula{OpRatio, []int{3, 2}}, Total: Sum}, {Label: "Maliyet", Kind: Money, Currency: "TRY", Total: Sum}, {Label: "Tamamlandı", Kind: Boolean}}}
	for i, n := range []string{"Sevgililer Günü indirimi", "Yeni sezon nevresimler", "Sepette kalan ürünler", "Kış sonu fırsatları", "Havlu setlerinde ikinci ürün", "Sadık müşterilere özel", "Bornoz koleksiyonu", "Hafta sonu kargo bedava", "Çeyiz paketleri", "Pike ve battaniye günleri", "Geri dönüş hediyesi", "Bahar ön siparişi"} {
		sent := float64(4800 - i*337)
		d.Rows = append(d.Rows, []any{n, d.At.AddDate(0, 0, -28+2*i), sent, math.Round(sent * (0.86 - float64(i%5)*0.07)), nil, sent * 0.42, i != 10})
	}
	if err := d.Prepare(); err != nil {
		t.Fatal(err)
	}
	for name, write := range map[string]func(io.Writer) error{"ornek.pdf": d.WritePDF, "ornek.xlsx": func(w io.Writer) error { return d.WriteXLSX(w, t.TempDir()) }} {
		var b bytes.Buffer
		if err := write(&b); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(dir+"/"+name, b.Bytes(), 0o600); err != nil {
			t.Fatal(err)
		}
	}
}
