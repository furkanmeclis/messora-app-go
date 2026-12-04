package billing

import (
	"bytes"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestKurusParseAndFormat(t *testing.T) {
	for in, want := range map[string]int64{"1290": 129000, "1290.5": 129050, "1290.50": 129050, "0.01": 1, "-12.30": -1230, "3588,00": 358800} {
		got, err := ParseKurus(in)
		if err != nil || got != want {
			t.Errorf("ParseKurus(%q) = %d, %v; want %d", in, got, err, want)
		}
	}
	for _, bad := range []string{"", "1.234", "abc", "1e3x", "1.2.3"} {
		if _, err := ParseKurus(bad); err == nil {
			t.Errorf("ParseKurus(%q) accepted", bad)
		}
	}
	if FormatKurus(358800) != "3588.00" || FormatKurus(-5) != "-0.05" || FormatKurus(0) != "0.00" {
		t.Fatal("FormatKurus")
	}
	if FormatMicros(1_842_600_000) != "1842.600000" || FormatMicros(-660) != "-0.000660" {
		t.Fatal("FormatMicros")
	}
	if amountTR(358800, TRY) != "3.588,00 TL" || amountTR(123456789, USD) != "1.234.567,89 USD" || amountTR(-5, USD) != "-0,05 USD" {
		t.Fatalf("amountTR: %s %s", amountTR(358800, TRY), amountTR(123456789, USD))
	}
}

// Tax is computed once on the total and rounded half up to a cent: half a
// cent becomes one (never banker's rounding).
func TestTaxRoundsHalfUp(t *testing.T) {
	cases := []struct {
		amount, bp      int64
		included        bool
		net, tax, total int64
	}{
		{6900, 2000, false, 6900, 1380, 8280},        // $69 + 20 %
		{2900, 2000, false, 2900, 580, 3480},         // $29
		{299000, 2000, false, 299000, 59800, 358800}, // as before the change
		{1, 2000, false, 1, 0, 1},                    // 0.2 cents
		{3, 2000, false, 3, 1, 4},                    // 0.6 cents
		{105, 1000, false, 105, 11, 116},             // 10.5 (banker's would give 10)
		{125, 1000, false, 125, 13, 138},             // 12.5 (banker's would give 12)
		{100, 50, false, 100, 1, 101},                // 0.5 % of a dollar
		{6900, 0, false, 6900, 0, 6900},              // a 0 % rate
		{6900, 2000, true, 5750, 1150, 6900},         // $69 contains $11.50
		{2900, 2000, true, 2417, 483, 2900},          // 2416.67
		{1190, 1900, true, 1000, 190, 1190},          // 19 %
		{100, 2500, true, 80, 20, 100},               // 25 %
		{1, 2000, true, 1, 0, 1},                     // 0.83
		{6900, 0, true, 6900, 0, 6900},               // a 0 % rate
		{6900, 10000, true, 3450, 3450, 6900},        // 100 %
		{900_000_000_000_000, 2000, false, 900_000_000_000_000, 180_000_000_000_000, 1_080_000_000_000_000}, // no overflow on the way
	}
	for _, c := range cases {
		got := Taxed(c.amount, c.bp, c.included)
		if got != (Totals{Net: c.net, VAT: c.tax, Total: c.total, RateBP: c.bp}) {
			t.Errorf("Taxed(%d, %d, %v) = %+v, want %d + %d = %d", c.amount, c.bp, c.included, got, c.net, c.tax, c.total)
		}
	}
	// In both directions the parts are the total, and what is paid for a
	// price that contains the tax is the price.
	for amount := int64(0); amount < 3000; amount++ {
		for _, bp := range []int64{0, 100, 700, 1800, 1900, 2000, 2250, 2700} {
			a, b := Taxed(amount, bp, false), Taxed(amount, bp, true)
			if a.Net+a.VAT != a.Total || a.Net != amount || b.Net+b.VAT != b.Total || b.Total != amount || b.VAT < 0 {
				t.Fatalf("%d at %d: %+v %+v", amount, bp, a, b)
			}
		}
	}
	if FormatRateBP(2000) != "20" || FormatRateBP(1850) != "18.5" || FormatRateBP(1825) != "18.25" {
		t.Fatal("FormatRateBP")
	}
	if bp, err := ParseRateBP("20"); err != nil || bp != 2000 {
		t.Fatal("ParseRateBP")
	}
}

// Upgrades are prorated by whole days: the price difference × days left ÷
// the period's days, half up; today counts as a full day.
func TestProrate(t *testing.T) {
	start := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	end := AddCycle(start, CycleMonthly) // 31 days
	if !end.Equal(time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("end %v", end)
	}
	diff := int64(350000) // a difference of 3,500 a month
	cases := []struct {
		now  time.Time
		want int64
	}{
		{start, diff},                                    // the whole period
		{start.Add(-time.Hour), diff},                    // before the period: the whole period
		{start.AddDate(0, 0, 15), 180645},                // 16 days left: 350000 × 16 / 31 = 180645.16
		{start.AddDate(0, 0, 15).Add(time.Hour), 180645}, // part of a day counts as the day
		{end.Add(-time.Minute), 11290},                   // the last day: 350000 / 31 = 11290.32
		{end, 0},                                         // over
	}
	for _, c := range cases {
		if got := Prorate(diff, c.now, start, end); got != c.want {
			t.Errorf("Prorate at %v = %d, want %d", c.now, got, c.want)
		}
	}
	if Prorate(-5, start, start, end) != 0 {
		t.Fatal("a cheaper plan is never prorated")
	}
	// Halves round up: 3 × 1 / 2 = 1.5 → 2.
	if Prorate(3, start.AddDate(0, 0, 1), start, start.AddDate(0, 0, 2)) != 2 {
		t.Fatal("half up")
	}
	// Yearly: 365 days.
	ys := time.Date(2027, 3, 1, 0, 0, 0, 0, time.UTC)
	ye := AddCycle(ys, CycleYearly)
	if got := Prorate(365, ys.AddDate(0, 0, 100), ys, ye); got != 265 {
		t.Fatalf("yearly: %d", got)
	}
}

func TestAddCycleKeepsMonthEnds(t *testing.T) {
	jan31 := time.Date(2027, 1, 31, 10, 0, 0, 0, time.UTC)
	if got := AddCycle(jan31, CycleMonthly); !got.Equal(time.Date(2027, 2, 28, 10, 0, 0, 0, time.UTC)) {
		t.Fatalf("31 Jan + 1 month = %v", got)
	}
	leap := time.Date(2028, 2, 29, 0, 0, 0, 0, time.UTC)
	if got := AddCycle(leap, CycleYearly); !got.Equal(time.Date(2029, 2, 28, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("29 Feb + 1 year = %v", got)
	}
	if got := addMonths(time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC), 3); !got.Equal(time.Date(2027, 3, 15, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("comp 3 months = %v", got)
	}
}

// Message charges: marketing at Meta × 1.20, other categories Meta +
// $0.0006, in micro-dollars, rounded half up.
func TestMessageCharge(t *testing.T) {
	mk, _ := ParseRate("1.20")
	other, _ := ParseRate("0.0006")
	for _, c := range []struct {
		usd      int64
		category string
		want     int64
	}{{10_900, "marketing", 13_080}, {900, "utility", 1_500}, {900, "authentication", 1_500}, {0, "marketing", 0}} {
		if got := MessageCharge(c.usd, c.category, mk, other); got != c.want {
			t.Errorf("%s at %d: %d, want %d", c.category, c.usd, got, c.want)
		}
	}
	half, _ := ParseRate("0.5")
	if got := MessageCharge(1, "marketing", half, other); got != 1 {
		t.Fatalf("half up: %d", got)
	}
	// What was charged in lira before and the converted balance buy the same
	// number of messages: both use the one rate.
	rate, _ := ParseRate("42.18")
	if got := ToUSD(551_714, rate); got != 13_080 {
		t.Fatalf("a message of 0.551714 TL is %d micro-dollars", got)
	}
	if ToUSD(100_00, rate) != 237 || ToUSD(-100_00, rate) != -237 || ToUSD(1, Rate{}) != 0 {
		t.Fatal("ToUSD")
	}
	if _, err := ParseRate("-1"); err == nil {
		t.Fatal("negative rate accepted")
	}
	if r, _ := ParseRate("42,1800"); r.String() != "42.18" {
		t.Fatalf("rate string %q", r.String())
	}
	if MicrosToKurus(1_842_605_000) != 184_261 || MicrosToKurus(4_999) != 0 || MicrosToKurus(5_000) != 1 {
		t.Fatal("MicrosToKurus")
	}
}

func TestReferenceChecksum(t *testing.T) {
	ref, err := Reference("4F8K", 300)
	if err != nil {
		t.Fatal(err)
	}
	if len(ref) != 12 || !strings.HasPrefix(ref, "MSR4F8K") || !valid(ref) {
		t.Fatalf("reference %q", ref)
	}
	disp := DisplayReference(ref)
	if disp != ref[:3]+"-"+ref[3:7]+"-"+ref[7:11]+"-"+ref[11:] {
		t.Fatalf("display %q", disp)
	}
	// Typed with dashes, spaces, lower case and look-alikes.
	if got, ok := ParseReference(strings.ToLower(disp)); !ok || got != ref {
		t.Fatalf("parse %q: %q %v", disp, got, ok)
	}
	if got, ok := ParseReference(strings.ReplaceAll(ref[3:], "0", "O")); !ok || got != ref {
		t.Fatalf("without prefix and with O for 0: %q %v", got, ok)
	}
	// Every single wrong character is caught.
	for i := 3; i < 12; i++ {
		for _, c := range []byte(crockford) {
			if c == ref[i] {
				continue
			}
			bad := ref[:i] + string(c) + ref[i+1:]
			if valid(bad) {
				t.Fatalf("single error at %d not caught: %s", i, bad)
			}
		}
	}
	// Swaps of neighbours: count what is caught (Luhn mod 32 misses only
	// a handful of pairs).
	missed, total := 0, 0
	for seq := int64(1); seq <= 2000; seq++ {
		r, _ := Reference("ZX9Q", seq)
		for i := 3; i < 11; i++ {
			if r[i] == r[i+1] {
				continue
			}
			total++
			b := []byte(r)
			b[i], b[i+1] = b[i+1], b[i]
			if valid(string(b)) {
				missed++
			}
		}
	}
	if float64(missed)/float64(total) > 0.02 {
		t.Fatalf("transpositions missed: %d of %d", missed, total)
	}
	if _, err := Reference("4F8K", 0); err == nil {
		t.Fatal("counter 0 accepted")
	}
	if _, err := Reference("4F8K", MaxProformaSeq+1); err == nil {
		t.Fatal("counter overflow accepted")
	}
	if _, err := Reference("4FIK", 1); err == nil {
		t.Fatal("I is not a Crockford digit")
	}
}

func TestReferencesAreUnique(t *testing.T) {
	seen := map[string]bool{}
	for _, code := range []string{"AAAA", "AAAB", "ZZZZ"} {
		for seq := int64(1); seq <= 3000; seq++ {
			r, err := Reference(code, seq)
			if err != nil || seen[r] {
				t.Fatalf("%s %d: %q %v", code, seq, r, err)
			}
			seen[r] = true
		}
	}
	for range 200 {
		c, err := NewCode()
		if err != nil || len(c) != 4 || strings.Trim(c, crockford) != "" {
			t.Fatalf("code %q %v", c, err)
		}
	}
}

func TestFindReferencesInDescriptions(t *testing.T) {
	a, _ := Reference("4F8K", 7)
	b, _ := Reference("9TQ1", 12)
	text := "EFT / " + strings.ToLower(DisplayReference(a)) + " aralik abonelik, ayrica " + b + " ve tekrar " + a
	got := FindReferences(text)
	if len(got) != 2 || got[0] != a || got[1] != b {
		t.Fatalf("found %v", got)
	}
	bad := a[:11] + string(crockford[(strings.IndexByte(crockford, a[11])+1)%32])
	if len(FindReferences("ref "+bad)) != 0 {
		t.Fatal("a reference with a wrong check character was found")
	}
	if len(FindReferences("no reference here MSR")) != 0 {
		t.Fatal("found something in nothing")
	}
}

func TestIBANAndTaxNumbers(t *testing.T) {
	// TR33 0006 1005 1978 6457 8413 26 is the textbook Turkish example.
	if !ValidIBAN("TR33 0006 1005 1978 6457 8413 26") || ValidIBAN("TR33 0006 1005 1978 6457 8413 27") || ValidIBAN("TR12") {
		t.Fatal("IBAN check")
	}
	if FormatIBAN("tr330006100519786457841326") != "TR33 0006 1005 1978 6457 8413 26" {
		t.Fatal("FormatIBAN")
	}
	if !validTCKN("10000000146") || validTCKN("10000000147") || validTCKN("00000000146") || validTCKN("1000000014") {
		t.Fatal("TCKN check")
	}
}

func TestCSVAmounts(t *testing.T) {
	for in, want := range map[string]int64{"1234.56": 123456, "1.234,56": 123456, "1,234.56": 123456, "1234,56": 123456,
		"3.588,00 TL": 358800, "1.234": 123400, "590": 59000, "0.50": 50, "-100,00": -10000} {
		got, err := parseCSVAmount(in)
		if err != nil || got != want {
			t.Errorf("parseCSVAmount(%q) = %d, %v; want %d", in, got, err, want)
		}
	}
	if d, err := parseCSVDate("28.11.2026"); err != nil || d.Format(time.DateOnly) != "2026-11-28" {
		t.Fatal("DD.MM.YYYY")
	}
	if _, err := parseCSVDate("11/28/2026"); err == nil {
		t.Fatal("US dates are refused")
	}
}

func TestPricingValidation(t *testing.T) {
	p, err := ParsePricing(DefaultPricing())
	if err != nil {
		t.Fatal(err)
	}
	if p.API.PricesIncludeTax || p.MinTopUp != 2500 || p.LowThreshold != 500 || len(p.Packs) != 3 || p.Packs[0].Price != 1400 {
		t.Fatalf("defaults: %+v", p)
	}
	bad := DefaultPricing()
	bad.MessageTopups = append(bad.MessageTopups, "10.00")
	if _, err := ParsePricing(bad); err == nil {
		t.Fatal("a top-up below the minimum was accepted")
	}
	bad = DefaultPricing()
	bad.RenewalLeadDays = 3
	if _, err := ParsePricing(bad); err == nil {
		t.Fatal("a lead time shorter than the first reminder was accepted")
	}
}

func TestPlanPriceYearlyIsTenMonths(t *testing.T) {
	var p db.Plan
	if _, ok := PlanPrice(p, CycleMonthly, nil); ok {
		t.Fatal("a plan without a dollar price was priced")
	}
	// A lira list price of before is never read.
	_ = p.PriceMonthly.Scan("2990")
	if _, ok := PlanPrice(p, CycleYearly, nil); ok {
		t.Fatal("a lira price was read")
	}
	p.PriceMonthlyCents = p64(299000)
	if m, ok := PlanPrice(p, CycleMonthly, nil); !ok || m != 299000 {
		t.Fatalf("monthly %d", m)
	}
	if y, ok := PlanPrice(p, CycleYearly, nil); !ok || y != 2990000 {
		t.Fatalf("yearly without a list price: %d", y)
	}
	p.PriceYearlyCents = p64(2900000)
	if y, _ := PlanPrice(p, CycleYearly, nil); y != 2900000 {
		t.Fatalf("yearly list price: %d", y)
	}
	custom := int64(1)
	if c, _ := PlanPrice(p, CycleYearly, &custom); c != 1 {
		t.Fatal("custom price")
	}
	if monthlyValue(2990000, CycleYearly) != 249167 {
		t.Fatalf("monthly value of a year: %d", monthlyValue(2990000, CycleYearly))
	}
}

func TestProformaPDF(t *testing.T) {
	f := db.Proforma{Currency: USD, TaxName: "KDV", TaxCountry: "TR", Number: "PF-2026-000001", Reference: "MSR4F8K00017", Status: "open", NetKurus: 299000, VatRateBp: 2000, VatKurus: 59800,
		TotalKurus: 358800, CreatedAt: time.Now(), DueAt: time.Now().AddDate(0, 0, 7),
		Lines:  []byte(`[{"description_tr":"Messora Büyüme planı · aylık","description_en":"Messora Growth plan · monthly","quantity":1,"unit_kurus":299000,"net_kurus":299000}]`),
		Buyer:  []byte(`{"name":"Acme Gıda Ltd. Şti.","tax_office":"Kadıköy","tax_number":"1234567890","address":"Moda Cd. 1, İstanbul","email":"muhasebe@acme.test"}`),
		Seller: []byte(`{"name":"Messora Teknoloji A.Ş.","tax_office":"Beşiktaş","tax_number":"9876543210","address":"İstanbul","email":"fatura@messora.tech","bank_accounts":[{"bank_name":"Örnek Bank","account_holder":"Messora Teknoloji A.Ş.","iban":"TR330006100519786457841326"}]}`)}
	var buf bytes.Buffer
	if err := WriteProformaPDF(&buf, f); err != nil {
		t.Fatal(err)
	}
	if !bytes.HasPrefix(buf.Bytes(), []byte("%PDF-")) || buf.Len() < 5000 {
		t.Fatalf("pdf of %d bytes", buf.Len())
	}
	// PROFORMA_PDF_OUT=<file> keeps the sample for a visual check.
	if out := os.Getenv("PROFORMA_PDF_OUT"); out != "" {
		if err := os.WriteFile(out, buf.Bytes(), 0o600); err != nil {
			t.Fatal(err)
		}
	}
}
