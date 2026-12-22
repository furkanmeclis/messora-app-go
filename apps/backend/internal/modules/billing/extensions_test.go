package billing

import (
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// A subscription bought with 10 of the period's 30 days left costs a
// third of its price: $30/month → $10.00 (the plan upgrades' formula).
func TestPurchaseProrated(t *testing.T) {
	start := time.Date(2027, 1, 1, 9, 0, 0, 0, time.UTC)
	end := start.AddDate(0, 0, 30)
	now := end.AddDate(0, 0, -10)
	if got := prorate(3000, start, end, now); got != 1000 {
		t.Fatalf("prorate = %d, want 1000", got)
	}
	// The rest of today counts as a day; half up.
	if got := prorate(3000, start, end, now.Add(-time.Hour)); got != 1100 {
		t.Fatalf("10 days and an hour = %d, want 1100", got)
	}
	if got := prorate(1000, start, end, end.AddDate(0, 0, -1)); got != 33 {
		t.Fatalf("1 day of $10 = %d, want 33", got)
	}
	if prorate(3000, start, end, end) != 0 {
		t.Fatal("nothing is left at the period's end")
	}
}

// The line names the extension in the six panel languages from its
// locales (the English or the key for a missing one), its term and span.
func TestExtensionLine(t *testing.T) {
	start := time.Date(2027, 1, 21, 9, 0, 0, 0, time.UTC)
	end := time.Date(2027, 1, 31, 9, 0, 0, 0, time.UTC)
	l := extensionLine("public-api", map[string]string{"tr": "Public API", "en": "Public API", "de": "Öffentliche API"}, CycleMonthly, 1000, start, end)
	if l.Extension != "public-api" || l.ExtModel != ModelSubscription || l.NetKurus != 1000 || l.UnitKurus != 1000 || l.Quantity != 1 {
		t.Fatalf("line: %+v", l)
	}
	if len(l.Descriptions) != 6 {
		t.Fatalf("languages: %v", l.Descriptions)
	}
	if l.DescriptionTR != "Eklenti: Public API · aylık · 21.01.2027 – 31.01.2027" || l.DescriptionTR != l.Descriptions["tr"] {
		t.Fatalf("tr: %q", l.DescriptionTR)
	}
	if l.DescriptionEN != "Extension: Public API · monthly · 21.01.2027 – 31.01.2027" {
		t.Fatalf("en: %q", l.DescriptionEN)
	}
	if !strings.HasPrefix(l.Descriptions["de"], "Erweiterung: Öffentliche API · monatlich") || !strings.HasPrefix(l.Descriptions["fr"], "Extension: Public API · mensuel") {
		t.Fatalf("de/fr: %q %q", l.Descriptions["de"], l.Descriptions["fr"])
	}
	once := extensionLine("crm", nil, TermOnce, 4900, time.Time{}, time.Time{})
	if once.ExtModel != ModelOneTime || once.Descriptions["it"] != "Estensione: crm · una tantum" || once.Descriptions["es"] != "Extensión: crm · pago único" {
		t.Fatalf("one-time: %+v", once)
	}
}

// A Turkish company pays the dollar price × the TL price rate, rounded
// like the plans' list prices; yearly is ten monthly prices unless set.
func TestTRYPrice(t *testing.T) {
	rate, err := ParseRate("40")
	if err != nil {
		t.Fatal(err)
	}
	try := Prices{Currency: TRY, Rate: rate, Rounding: RoundLira}
	month, year, once := int64(3000), int64(0), int64(4950)
	sub := extInfo{model: ModelSubscription, month: &month}
	if p, ok := sub.price(CycleMonthly, try); !ok || p != 120000 {
		t.Fatalf("TL monthly = %d %v, want 1200.00 TL", p, ok)
	}
	if p, ok := sub.price(CycleMonthly, USDPrices); !ok || p != 3000 {
		t.Fatalf("USD monthly = %d", p)
	}
	if p, ok := sub.price(CycleYearly, try); !ok || p != 1200000 {
		t.Fatalf("TL yearly = %d, want ten months", p)
	}
	year = 25000
	sub.year = &year
	if p, _ := sub.price(CycleYearly, try); p != 1000000 {
		t.Fatalf("TL yearly list = %d", p)
	}
	if _, ok := sub.price(TermOnce, try); ok {
		t.Fatal("a subscription is not sold once")
	}
	one := extInfo{model: ModelOneTime, once: &once}
	if p, ok := one.price(TermOnce, try); !ok || p != 198000 {
		t.Fatalf("TL once = %d (49.50 × 40 = 1980 TL)", p)
	}
	if _, ok := (extInfo{model: ModelSubscription}).price(CycleMonthly, try); ok {
		t.Fatal("no admin price: not sold")
	}
	if _, ok := (extInfo{model: ModelFree}).price(CycleMonthly, try); ok {
		t.Fatal("free: not sold")
	}
}

func TestLineKeys(t *testing.T) {
	raw := []byte(`[{"description_tr":"plan","description_en":"plan","quantity":1,"unit_kurus":2900,"net_kurus":2900},
		{"description_tr":"x","description_en":"x","quantity":1,"unit_kurus":3000,"net_kurus":3000,"extension":"public-api","extension_model":"subscription"}]`)
	got := lineKeys(raw)
	if len(got) != 1 || got["public-api"] != ModelSubscription {
		t.Fatalf("keys: %v", got)
	}
}

// A code's or a referral reward's discount takes a percentage or a dollar
// amount (in the company's currency) off the extension's line only, never
// below 1.00, and says so in every language.
func TestDiscountedLine(t *testing.T) {
	l := extensionLine("public-api", map[string]string{"en": "Public API"}, CycleMonthly, 3000, time.Time{}, time.Time{})
	pct := discountedLine(l, db.TenantExtensionDiscount{PercentBp: p64(2000)}, USDPrices)
	if pct.NetKurus != 2400 || pct.UnitKurus != 2400 || pct.Extension != "public-api" {
		t.Fatalf("20 %%: %+v", pct)
	}
	for lang, d := range pct.Descriptions {
		if !strings.Contains(d, "−20%") {
			t.Fatalf("%s: %q", lang, d)
		}
	}
	if pct.DescriptionTR != pct.Descriptions["tr"] || pct.DescriptionEN != pct.Descriptions["en"] {
		t.Fatalf("tr/en not refreshed: %+v", pct)
	}
	rate, err := ParseRate("40")
	if err != nil {
		t.Fatal(err)
	}
	try := Prices{Currency: TRY, Rate: rate, Rounding: RoundLira}
	tl := extensionLine("public-api", nil, CycleMonthly, 120000, time.Time{}, time.Time{})
	if got := discountedLine(tl, db.TenantExtensionDiscount{AmountCents: p64(500)}, try); got.NetKurus != 100000 {
		t.Fatalf("$5 off 1200 TL at 40 = %d, want 1000.00 TL", got.NetKurus)
	}
	small := extensionLine("public-api", nil, CycleMonthly, 150, time.Time{}, time.Time{})
	if got := discountedLine(small, db.TenantExtensionDiscount{PercentBp: p64(10000)}, USDPrices); got.NetKurus != MinPayableCents {
		t.Fatalf("100 %% of 1.50 = %d, want the minimum", got.NetKurus)
	}
	if got := discountedLine(l, db.TenantExtensionDiscount{}, USDPrices); got.NetKurus != 3000 || got.DescriptionEN != l.DescriptionEN {
		t.Fatalf("no discount: %+v", got)
	}
}
