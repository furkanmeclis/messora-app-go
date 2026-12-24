package campaigns

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestReportLanguage(t *testing.T) {
	for locale, want := range map[string][3]string{
		"tr":    {"Özet", "Teslim edildi", "Duraklatıldı"},
		"en":    {"Summary", "Delivered", "Paused"},
		"de-DE": {"Summary", "Delivered", "Paused"},
	} {
		l := reportLang(locale)
		if got := [3]string{ReportSheets(locale)[0], l.name("delivered"), l.name("paused")}; got != want {
			t.Errorf("%s: %v, want %v", locale, got, want)
		}
	}
	// Excel refuses longer sheet names.
	for _, locale := range []string{"tr", "en"} {
		for _, n := range ReportSheets(locale) {
			if len([]rune(n)) > 31 {
				t.Errorf("sheet name %q is too long", n)
			}
		}
	}
	if got := reportLang("tr").name("made_up"); got != "made_up" {
		t.Errorf("unknown key %q", got)
	}
	// Every metric of the report has a name.
	for _, k := range []string{"audience", "eligible", "blocked", "pending", "sent", "delivered", "read", "failed", "rejected", "unknown",
		"replied", "positive", "negative", "neutral", "opted_out", "err_131048", "err_131049", "err_131050", "total", "cost", "duration_seconds"} {
		if _, ok := reportNames[k]; !ok {
			t.Errorf("no name for %s", k)
		}
	}
}

// samplePDF is a finished campaign with every section of the report.
func samplePDF(locale string) reportData {
	f := func(v float64) *float64 { return &v }
	start := time.Date(2026, 12, 21, 7, 0, 0, 0, time.UTC)
	end := start.Add(3 * time.Hour)
	d := reportData{l: reportLang(locale), c: db.Campaign{Name: "Yılbaşı indirimi: son üç gün, bütün mağazalarda geçerli", Status: "completed",
		TemplateName: "yilbasi_indirimi_2026", TemplateLanguage: "tr", StartedAt: &start, FinishedAt: &end}}
	for _, m := range []struct {
		k string
		v int64
	}{{"audience", 12480}, {"sent", 12102}, {"delivered", 11684}, {"read", 8931}, {"replied", 1246}, {"positive", 702}, {"neutral", 441}, {"negative", 103}, {"opted_out", 38}} {
		d.a.Metrics = append(d.a.Metrics, Metric{Key: m.k, Value: m.v})
	}
	d.a.Rates = Rates{Sent: f(.97), Delivery: f(.9655), Read: f(.764), Reply: f(.1066), Positive: f(.563), Negative: f(.083), OptOut: f(.0033)}
	d.a.Currency, d.a.CostEstimate, d.a.TotalCost, d.a.Priced, d.a.Unpriced = "USD", "127.355600", "127.355600", 11684, 12
	d.a.CostBreakdown = []CostCategory{{Category: "marketing", Type: "regular", Cost: "127.355600", Currency: "USD", Messages: 11684}}
	d.a.Classes = map[string]int64{ClassReached: 11684, ClassEcosystemLimit: 412, ClassBlockedByConsent: 251, ClassUndeliverable: 87, ClassPermanent: 46}
	for i := range int64(9) {
		d.a.Hourly = append(d.a.Hourly, HourlyPoint{Hour: start.Add(time.Duration(i) * time.Hour), Delivered: 4000 / (i + 1), Read: 2600 / (i + 1), Replied: 420 / (i + 1)})
	}
	d.fva = ForecastVsActual{Forecast: &Forecast{Rates: ForecastRates{Status: RatesOK}}, Currency: "USD", Metrics: []Comparison{
		{Metric: "delivered", Forecast: f(11500), Actual: f(11684), Delta: f(184), DeltaPct: f(1.6)},
		{Metric: "read_rate", Forecast: f(.8), Actual: f(.764), Delta: f(-.036), DeltaPct: f(-4.5)},
		{Metric: "cost", Forecast: f(125.35), Actual: f(127.36), Delta: f(2.01), DeltaPct: f(1.6)},
		{Metric: "duration_seconds", Forecast: f(9000), Actual: f(10800), Delta: f(1800), DeltaPct: f(20)},
	}}
	return d
}

func TestReportPDF(t *testing.T) {
	ist, err := time.LoadLocation("Europe/Istanbul")
	if err != nil {
		t.Fatal(err)
	}
	meta := pdfMeta{Workspace: "Örnek Mağazacılık A.Ş.", Zone: ist, Now: time.Date(2026, 12, 22, 9, 0, 0, 0, time.UTC)}
	// A campaign that never sent anything has only the header and the cards.
	for name, d := range map[string]reportData{"tr": samplePDF("tr"), "en": samplePDF("en"), "empty": {l: "tr", c: db.Campaign{Name: "Boş", Status: "cancelled"}}} {
		var b bytes.Buffer
		if err := renderReportPDF(&b, d, meta); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if !bytes.HasPrefix(b.Bytes(), []byte("%PDF-")) {
			t.Errorf("%s: not a PDF", name)
		}
		// REPORT_PDF_DIR keeps the files to look at.
		if dir := os.Getenv("REPORT_PDF_DIR"); dir != "" {
			if err := os.WriteFile(filepath.Join(dir, "report-"+name+".pdf"), b.Bytes(), 0o600); err != nil {
				t.Fatal(err)
			}
		}
	}
}

func TestReportPDFNumbers(t *testing.T) {
	rate := 0.9655
	tr, en := reportLang("tr"), reportLang("en")
	for _, x := range [][2]string{
		{tr.num(1234567), "1.234.567"}, {en.num(1234567), "1,234,567"}, {tr.num(-1200), "-1.200"}, {tr.num(12), "12"},
		{tr.pct(&rate), "%96,5"}, {en.pct(&rate), "96.5%"}, {tr.pct(nil), "—"},
		{tr.money("1127.355600", "USD"), "1.127,3556 USD"}, {en.money("0.0009", "USD"), "0.0009 USD"}, {en.money("12", "EUR"), "12.00 EUR"}, {tr.money("", "USD"), "—"},
		{tr.duration(10800), "3 sa 0 dk"}, {en.duration(30), "1 min"}, {en.duration(200000), "2 d 7 h"},
	} {
		if x[0] != x[1] {
			t.Errorf("got %q, want %q", x[0], x[1])
		}
	}
	// Long campaigns are joined into a readable number of columns; nothing is lost.
	start := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	in := []HourlyPoint{{Hour: start, Delivered: 5}, {Hour: start.Add(100 * time.Hour), Delivered: 7}}
	out, step := hourlyBuckets(in, 24)
	var sum int64
	for _, h := range out {
		sum += h.Delivered
	}
	if len(out) > 24 || step != 5 || sum != 12 {
		t.Errorf("%d columns of %d hours, %d delivered", len(out), step, sum)
	}
}
