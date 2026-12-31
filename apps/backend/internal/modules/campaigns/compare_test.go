package campaigns

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/ledongthuc/pdf"
	"github.com/xuri/excelize/v2"

	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
)

func near(t *testing.T, name string, got, want, tol float64) {
	t.Helper()
	if math.Abs(got-want) > tol {
		t.Errorf("%s = %v, want %v", name, got, want)
	}
}

// Reference values from the usual statistical tables.
func TestTails(t *testing.T) {
	near(t, "chi2(3.841, 1)", chiSquareTail(3.841458821, 1), 0.05, 1e-9)
	near(t, "chi2(9.210, 2)", chiSquareTail(9.210340372, 2), 0.01, 1e-9)
	near(t, "chi2(14.067, 7)", chiSquareTail(14.06714045, 7), 0.05, 1e-9)
	near(t, "chi2(0, 1)", chiSquareTail(0, 1), 1, 0)
	near(t, "F(4.9646, 1, 10)", fTail(4.964602744, 1, 10), 0.05, 1e-8)
	near(t, "F(3.7083, 3, 10)", fTail(3.708264819, 3, 10), 0.05, 1e-8)
	near(t, "F(1, 5, 5)", fTail(1, 5, 5), 0.5, 1e-9)
}

func TestHolm(t *testing.T) {
	got := holm([]float64{0.01, 0.04, 0.03})
	for i, want := range []float64{0.03, 0.06, 0.06} {
		near(t, "holm", got[i], want, 1e-12)
	}
}

func TestChance(t *testing.T) {
	one := func(ts ...trial) [][]trial {
		out := make([][]trial, len(ts))
		for i, x := range ts {
			out[i] = []trial{x}
		}
		return out
	}
	for _, tc := range []struct {
		name, verdict, leader string
		cols                  [][]trial
	}{
		{"clear difference", VerdictLikely, "b", one(trial{50, 1000}, trial{95, 1000})},
		{"hint", VerdictMaybe, "b", one(trial{50, 1000}, trial{72, 1000})},
		{"may be chance", VerdictChance, "", one(trial{50, 1000}, trial{58, 1000})},
		{"same", VerdictChance, "", one(trial{50, 1000}, trial{50, 1000})},
		{"ninety-nine people", VerdictTooFew, "", one(trial{10, 99}, trial{80, 1000})},
		{"few answers", VerdictTooFew, "", one(trial{0, 1000}, trial{9, 1000})},
		{"nobody", VerdictTooFew, "", one(trial{}, trial{})},
		{"everybody", VerdictTooFew, "", one(trial{1000, 1000}, trial{1000, 1000})},
		{"one side", VerdictTooFew, "", one(trial{50, 1000})},
		{"three, one stands out", VerdictLikely, "c", one(trial{50, 1000}, trial{52, 1000}, trial{120, 1000})},
		{"three, no single leader", VerdictLikely, "", one(trial{50, 1000}, trial{120, 1000}, trial{118, 1000})},
		// The sides differ by as much as their own campaigns differ.
		{"campaigns vary among themselves", VerdictChance, "", [][]trial{{{20, 1000}, {90, 1000}, {40, 1000}}, {{50, 1000}, {130, 1000}, {60, 1000}}}},
		{"few campaigns", VerdictFewCampaigns, "", [][]trial{{{30, 900}, {8, 200}}, {{110, 1000}}}},
		{"steady campaigns", VerdictLikely, "b", [][]trial{{{50, 1000}, {52, 1000}, {48, 1000}}, {{90, 1000}, {95, 1000}, {92, 1000}}}},
	} {
		c, ok := chanceOf("reply", []string{"a", "b", "c"}, tc.cols)
		got := chances([]Chance{c}, []bool{ok})[0]
		leader := ""
		if got.Leader != nil {
			leader = *got.Leader
		}
		if got.Verdict != tc.verdict || leader != tc.leader {
			t.Errorf("%s: %s, leader %q (p %v); want %s, %q", tc.name, got.Verdict, leader, got.P, tc.verdict, tc.leader)
		}
		if (got.P == nil) != (tc.verdict == VerdictTooFew) {
			t.Errorf("%s: p %v", tc.name, got.P)
		}
	}
}

func TestMedian(t *testing.T) {
	for _, tc := range []struct {
		in   map[string]int64
		want float64
	}{
		{map[string]int64{"3": 1, "10": 1, "500": 1}, 10},
		{map[string]int64{"0": 5, "359": 1}, 0},
		{map[string]int64{"362": 3, "1": 1}, 360 + 2*60}, // 2 hours past the sixth
	} {
		if got := median(tc.in); got == nil || *got != tc.want {
			t.Errorf("median(%v) = %v, want %v", tc.in, got, tc.want)
		}
	}
	if median(nil) != nil {
		t.Error("no median without times")
	}
}

// A group's rates come from its summed counts, not from the mean of rates.
func TestTallyPoolsCounts(t *testing.T) {
	g := newTally()
	g.add(resultStats{Sent: 100, Delivered: 100, Replied: 50, Costs: map[string]string{"USD": "1.5"}}, 0)
	g.add(resultStats{Sent: 900, Delivered: 900, Replied: 50, Costs: map[string]string{"USD": "0.500001"}}, 2)
	f := g.figures()
	r := f.rate("reply")
	if r.Count != 100 || r.Of != 1000 || *r.Value != 0.1 {
		t.Errorf("reply rate %+v, want 100 of 1000", r)
	}
	if m := f.Costs[0]; m.Amount != "2.000001" || math.Abs(*m.PerReply-0.02000001) > 1e-12 || f.Unpriced != 2 {
		t.Errorf("cost %+v", m)
	}
	g.add(resultStats{Costs: map[string]string{"TRY": "10"}}, 0)
	f = g.figures()
	if len(f.Costs) != 2 || f.Costs[0].PerReply != nil || f.Costs[1].PerReply != nil {
		t.Errorf("currencies are kept apart, without a cost per message: %+v", f.Costs)
	}
}

func TestCompareTextsComplete(t *testing.T) {
	part := regexp.MustCompile(`\{[a-z]+\}`)
	for _, code := range CompareLocales {
		for k, en := range compareTexts["en"] {
			s := compareTexts[code][k]
			if s == "" {
				t.Errorf("%s: %s is missing", code, k)
			}
			a, b := part.FindAllString(en, -1), part.FindAllString(s, -1)
			slices.Sort(a)
			slices.Sort(b)
			if !slices.Equal(a, b) {
				t.Errorf("%s: %s has %v, want %v", code, k, b, a)
			}
		}
		if len(compareTexts[code]) != len(compareTexts["en"]) {
			t.Errorf("%s has %d texts, en %d", code, len(compareTexts[code]), len(compareTexts["en"]))
		}
	}
}

func TestCompareNumbers(t *testing.T) {
	v, m, long := 0.21749, 200.0, 2941.0
	for code, want := range map[string][4]string{
		"tr": {"12.480", "%21,7", "3 sa 20 dk", "1.234,50\u00a0TRY"},
		"en": {"12,480", "21.7%", "3 h 20 min", "1,234.50\u00a0TRY"},
		"de": {"12.480", "21,7\u00a0%", "3 Std. 20 Min.", "1.234,50\u00a0TRY"},
		"fr": {"12\u00a0480", "21,7\u00a0%", "3 h 20 min", "1\u00a0234,50\u00a0TRY"},
		"it": {"12.480", "21,7%", "3 h 20 min", "1.234,50\u00a0TRY"},
		"es": {"12.480", "21,7\u00a0%", "3 h 20 min", "1234,50\u00a0TRY"},
	} {
		l := compareLang{code: code, zone: time.UTC}
		x := 1234.5
		if got := [4]string{l.num(12480), l.pct(&v), l.minutes(&m), l.money(&x, "TRY")}; got != want {
			t.Errorf("%s: %q, want %q", code, got, want)
		}
	}
	l := compareLang{code: "tr", zone: time.UTC}
	if got := l.minutes(&long); got != "2 gün 1 sa" {
		t.Errorf("long time %q", got)
	}
}

// sampleDoc is a made-up comparison of two labels.
func sampleDoc(t testing.TB, code string) *compareDoc {
	zone, err := time.LoadLocation("Europe/Istanbul")
	if err != nil {
		t.Fatal(err)
	}
	start := time.Date(2026, 11, 2, 7, 30, 0, 0, time.UTC)
	d := &compareDoc{l: compareLang{code: code, zone: zone, dateFormat: "dd.MM.yyyy"}, company: "Örnek Çiçekçilik Ltd. Şti."}
	d.Kind, d.WindowHours, d.Timezone = "labels", 72, "Europe/Istanbul"
	d.GeneratedAt = time.Date(2026, 11, 20, 9, 15, 0, 0, time.UTC)
	stats := func(sent, replied int64) resultStats {
		hours := map[string]string{}
		left := replied
		for h := 0; left > 0; h++ {
			n := max(1, left/3)
			hours[strconv.Itoa(h*2)] = strconv.FormatInt(n, 10)
			left -= n
		}
		return resultStats{Audience: sent + 40, Blocked: 10, Retrying: 6, Sent: sent, Delivered: sent * 97 / 100, Read: sent * 70 / 100, Replied: replied,
			Positive: replied / 2, Negative: replied / 10, Neutral: replied - replied/2 - replied/10, OptedOut: sent / 90, Tapped: replied / 3,
			Failed: 24, Failures: map[string]string{"131026|undeliverable": "15", "131049|ecosystem_limit": "9"},
			Costs: map[string]string{"USD": strconv.FormatFloat(float64(sent)*0.0109, 'f', 6, 64)}, ReadMinutes: map[string]string{"14": "9"},
			ReplyMinutes: map[string]string{"95": "4"}, ReplyHours: hours}
	}
	params, _ := json.Marshal(map[string]any{"body": []string{"{{first_name}}", "İğde balı"}})
	add := func(col int, name string, sent, replied int64, day int) resultStats {
		s := stats(sent, replied)
		tl := newTally()
		tl.add(s, 0)
		at := start.AddDate(0, 0, day)
		end := at.Add(42 * time.Minute)
		tpl := CompareTemplate{Name: []string{"fiyatli_teklif", "fiyatsiz_teklif"}[col], Language: "tr", Category: "marketing", Header: "image",
			Body: "Merhaba {{1}}, {{2}} için size özel teklifimiz hazır.\n\nYanıtlayın, ayrıntıları gönderelim. 🎉", Buttons: []string{"Fiyatı öğren", "İstemiyorum"}, Params: params}
		c := CompareCampaign{ID: uuid.New(), Name: name, Status: "completed", StartedAt: at, FinishedAt: &end, DurationSeconds: 2520, WindowReached: true,
			Template: tpl, Audience: CompareAudience{"segment", "Şubat müşterileri"}, PhoneNumber: "Örnek Çiçekçilik +90 555 000 00 0" + strconv.Itoa(col),
			Labels: []Label{{Name: d.Columns[col].Name, Group: "Fiyat"}}, Figures: tl.figures()}
		d.Campaigns = append(d.Campaigns, c)
		d.Columns[col].CampaignIDs = append(d.Columns[col].CampaignIDs, c.ID)
		return s
	}
	a, b := uuid.New(), uuid.New()
	d.Columns = []CompareColumn{{ID: a.String(), Name: "Fiyatlı", Group: "Fiyat"}, {ID: b.String(), Name: "=Fiyatsız", Group: "Fiyat"}}
	for col, cs := range [][]struct {
		name          string
		sent, replied int64
		day           int
	}{{{"Kasım açılışı, ömür boyu", 1200, 61, 0}, {"İkinci dalga", 900, 44, 7}}, {{"=HYPERLINK(\"http://example.com\")", 1100, 118, 3}, {"Güz çağrısı ğüşıöç", 1000, 101, 10}}} {
		g := newTally()
		for _, c := range cs {
			g.add(add(col, c.name, c.sent, c.replied, c.day), 0)
		}
		d.Columns[col].Figures = g.figures()
	}
	p, leader := 0.0004, b.String()
	d.Chances = []Chance{{Metric: "read", Verdict: VerdictChance, P: &p}, {Metric: "reply", Verdict: VerdictLikely, P: &p, Leader: &leader, Several: true}}
	d.Differences = []CompareDifference{{"phone_number", [][]string{{"Örnek +90 555 000 00 00"}, {"Örnek +90 555 000 00 01"}}}, {"weekday", [][]string{{"1"}, {"4"}}}}
	d.People, d.InSeveral = 3900, 260
	return d
}

func TestComparisonXLSX(t *testing.T) {
	d := sampleDoc(t, "tr")
	var buf bytes.Buffer
	if err := d.writeXLSX(&buf, t.TempDir()); err != nil {
		t.Fatal(err)
	}
	keep(t, "comparison.xlsx", buf.Bytes())
	f, err := excelize.OpenReader(bytes.NewReader(buf.Bytes()))
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"Özet", "Gruplar", "Kampanyalar", "Başarısızlık nedenleri", "Zaman içinde"}
	if got := f.GetSheetList(); !slices.Equal(got, want) {
		t.Fatalf("sheets %v, want %v", got, want)
	}
	col := func(sheet, head string) string {
		rows, _ := f.GetRows(sheet)
		for i, h := range rows[0] {
			if h == head {
				name, _ := excelize.ColumnNumberToName(i + 1)
				return name
			}
		}
		t.Fatalf("%s has no column %q: %v", sheet, head, rows[0])
		return ""
	}
	raw := func(sheet, cell string) string {
		v, err := f.GetCellValue(sheet, cell, excelize.Options{RawCellValue: true})
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	// Numbers, percentages and dates are numbers, with their formats.
	sent := col("Gruplar", "Gönderilen")
	if typ, _ := f.GetCellType("Gruplar", sent+"2"); typ != excelize.CellTypeUnset && typ != excelize.CellTypeNumber {
		t.Errorf("a count is of type %v", typ)
	}
	if raw("Gruplar", sent+"2") != "2100" {
		t.Errorf("sent = %q, want 2100", raw("Gruplar", sent+"2"))
	}
	var total int
	for _, r := range []string{"2", "3"} {
		n, _ := strconv.Atoi(raw("Kampanyalar", col("Kampanyalar", "Gönderilen")+r))
		total += n
	}
	if total != 2100 {
		t.Errorf("the group's campaigns add up to %d, want 2100", total)
	}
	rate, _ := f.GetCellValue("Gruplar", col("Gruplar", "Cevap oranı")+"2")
	if !strings.HasSuffix(rate, "%") {
		t.Errorf("rate shown as %q", rate)
	}
	if v, _ := f.GetCellValue("Kampanyalar", col("Kampanyalar", "Başlangıç")+"2"); v != "02.11.2026 10:30" {
		t.Errorf("start %q, want the member's wall clock 02.11.2026 10:30", v)
	}
	for _, sheet := range want {
		rows, _ := f.GetRows(sheet)
		for i, r := range rows {
			for j := range r {
				cell, _ := excelize.CoordinatesToCellName(j+1, i+1)
				if fx, _ := f.GetCellFormula(sheet, cell); fx != "" {
					t.Errorf("%s!%s holds a formula: %s", sheet, cell, fx)
				}
			}
		}
		if p, _ := f.GetPanes(sheet); !p.Freeze {
			t.Errorf("%s has no frozen header", sheet)
		}
	}
	if v := raw("Kampanyalar", "A4"); v != `=HYPERLINK("http://example.com")` {
		t.Errorf("the name is kept as text: %q", v)
	}
	if typ, _ := f.GetCellType("Kampanyalar", "A4"); typ != excelize.CellTypeSharedString && typ != excelize.CellTypeInlineString {
		t.Errorf("the name is of type %v", typ)
	}
	if v := raw("Kampanyalar", "A5"); v != "Güz çağrısı ğüşıöç" {
		t.Errorf("Turkish letters: %q", v)
	}
}

func TestComparisonCSV(t *testing.T) {
	for code, sep := range map[string]rune{"tr": ';', "en": ','} {
		d := sampleDoc(t, code)
		var buf bytes.Buffer
		if err := d.writeCSV(&buf); err != nil {
			t.Fatal(err)
		}
		if !bytes.HasPrefix(buf.Bytes(), []byte("\ufeff")) {
			t.Error("no byte order mark: Excel would break Turkish letters")
		}
		r := csv.NewReader(bytes.NewReader(buf.Bytes()[3:]))
		r.Comma = sep
		rows, err := r.ReadAll()
		if err != nil {
			t.Fatal(err)
		}
		if len(rows) != 1+2+4 {
			t.Fatalf("%d rows, want the head, 2 groups and 4 campaigns", len(rows))
		}
		at := slices.Index(rows[0], d.l.t("rate_reply"))
		if want := map[string]string{"tr": "0,0515", "en": "0.0515"}[code]; rows[1][at] != want {
			t.Errorf("%s: reply rate %q, want %q", code, rows[1][at], want)
		}
		for _, row := range rows {
			for _, c := range row {
				if c != "" && strings.ContainsRune("=+-@", rune(c[0])) {
					t.Errorf("%s: %q would be read as a formula", code, c)
				}
			}
		}
	}
}

// keep writes a file for a person to look at (COMPARE_OUT=dir).
func keep(t *testing.T, name string, b []byte) {
	t.Helper()
	if dir := os.Getenv("COMPARE_OUT"); dir != "" {
		if err := os.WriteFile(filepath.Join(dir, name), b, 0o600); err != nil {
			t.Fatal(err)
		}
	}
}

func testLogo(t *testing.T) []byte {
	img := image.NewNRGBA(image.Rect(0, 0, 400, 160))
	for y := range 160 {
		for x := range 400 {
			if (x/40+y/40)%2 == 0 {
				img.Set(x, y, color.NRGBA{0xC0, 0x2B, 0x7A, 0xFF})
			}
		}
	}
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return settings.LogoPNG(b.Bytes())
}

func TestComparisonPDF(t *testing.T) {
	many := func(d *compareDoc) {
		for i := range 60 {
			c := d.Campaigns[i%4]
			c.Name = "Kampanya " + strconv.Itoa(i+1)
			d.Campaigns = append(d.Campaigns, c)
		}
		for i := range 5 {
			c := d.Columns[i%2]
			c.Name = "Seçenek " + strconv.Itoa(i+3) + " uzunca bir etiket adı"
			d.Columns = append(d.Columns, c)
			for j := range d.Differences {
				d.Differences[j].Values = append(d.Differences[j].Values, d.Differences[j].Values[i%2])
			}
		}
	}
	single := func(d *compareDoc) {
		d.Kind, d.Chances, d.Differences = "campaigns", nil, nil
		d.Campaigns = d.Campaigns[:1]
		c := d.Campaigns[0]
		d.Columns = []CompareColumn{{ID: c.ID.String(), Name: c.Name, CampaignIDs: []uuid.UUID{c.ID}, Figures: c.Figures}}
	}
	for _, tc := range []struct {
		name, code string
		change     func(*compareDoc)
		want       []string
	}{
		{"groups", "tr", func(*compareDoc) {}, []string{"Kampanya karşılaştırması", "Örnek Çiçekçilik Ltd. Şti.", "Güz çağrısı ğüşıöç", "Fark gerçek mi, şans mı?", "Perşembe"}},
		{"many", "tr", many, []string{"Kampanya 60", "Seçenek 7"}},
		{"single", "de", single, []string{"Kampagnenanalyse"}},
	} {
		d := sampleDoc(t, tc.code)
		d.logo = testLogo(t)
		tc.change(d)
		var buf bytes.Buffer
		if err := d.writePDF(&buf); err != nil {
			t.Fatalf("%s: %v", tc.name, err)
		}
		keep(t, "comparison-"+tc.name+".pdf", buf.Bytes())
		r, err := pdf.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
		if err != nil {
			t.Fatal(err)
		}
		var text strings.Builder
		for i := 1; i <= r.NumPage(); i++ {
			s, err := r.Page(i).GetPlainText(nil)
			if err != nil {
				t.Fatal(err)
			}
			text.WriteString(s)
		}
		for _, w := range tc.want {
			if !strings.Contains(strings.ReplaceAll(text.String(), "\n", ""), w) {
				t.Errorf("%s: the PDF does not say %q", tc.name, w)
			}
		}
	}
}
