package billing

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestCurrencyOf(t *testing.T) {
	for country, want := range map[string]string{"TR": TRY, "DE": USD, "US": USD, "": ""} {
		if got := CurrencyOf(country); got != want {
			t.Errorf("%q: %q, want %q", country, got, want)
		}
	}
}

func tryPrices(t *testing.T, rate, rounding string) Prices {
	t.Helper()
	r, err := ParseRate(rate)
	if err != nil {
		t.Fatal(err)
	}
	return Prices{Currency: TRY, Rate: r, Rounding: rounding}
}

// TL list prices: the dollar price at the TL price rate, rounded half up to
// the setting's unit; dollars are the list itself.
func TestPricesList(t *testing.T) {
	for _, c := range []struct {
		rate, rounding string
		cents, want    int64
	}{
		{"42.5", RoundLira, 2900, 123300},    // $29 → 1,232.50 TL → 1,233 TL
		{"42.5", RoundKurus, 2900, 123250},   // to the kuruş
		{"42.5", RoundTenLira, 2900, 123000}, // 1,232.50 → 1,230 TL
		{"42.5", RoundTenLira, 6900, 293000}, // 2,932.50 → 2,930 TL
		{"42.1234", RoundKurus, 1400, 58973}, // 589.7276 → 589.73
		{"42.5", RoundLira, 0, 0},            // free stays free
		{"42.5", RoundTenLira, 9900, 421000}, // 4,207.50 → 4,210 TL
		{"42.4999", RoundLira, 100, 4200},    // 42.4999 → 42 TL
		{"42.5", RoundLira, 100, 4300},       // a half goes up
		{"42.5", "", 2900, 123250},           // no rounding set: to the kuruş
	} {
		if got := tryPrices(t, c.rate, c.rounding).List(c.cents); got != c.want {
			t.Errorf("%d at %s (%s): %d, want %d", c.cents, c.rate, c.rounding, got, c.want)
		}
	}
	if got := USDPrices.List(2900); got != 2900 {
		t.Fatalf("dollars: %d", got)
	}
	// An agreement (a code's value) is exact, never rounded to the lira.
	if got := tryPrices(t, "42.5", RoundTenLira).Exact(1050); got != 44625 {
		t.Fatalf("exact: %d", got)
	}
	if got := USDPrices.Exact(1050); got != 1050 {
		t.Fatalf("exact dollars: %d", got)
	}
}

func TestRoundingOf(t *testing.T) {
	for in, want := range map[api.TryRounding]string{api.Kurus: RoundKurus, api.Lira: RoundLira, api.TenLira: RoundTenLira, "x": RoundLira} {
		if got := roundingOf(api.BillingPricing{TryRounding: &in}); got != want {
			t.Errorf("%s: %s", in, got)
		}
	}
	if roundingOf(api.BillingPricing{}) != RoundLira {
		t.Fatal("the default is whole lira")
	}
	if _, err := ParsePricing(api.BillingPricing{RenewalLeadDays: 10, DueDays: 7, GraceDays: 7, AiCreditValidityMonths: 12,
		TryRounding: ptrTo(api.TryRounding("hundred"))}); err == nil {
		t.Fatal("an unknown rounding was accepted")
	}
}

// The rate in effect is the newest one that has started; a scheduled rate
// waits for its day.
func TestTryRateAt(t *testing.T) {
	now := time.Date(2026, 12, 9, 12, 0, 0, 0, time.UTC)
	pr := Pricing{API: DefaultPricing(), TryRates: []db.ListTryPriceRatesRow{ // newest first
		{Rate: "44.000000", ValidFrom: now.Add(48 * time.Hour)},
		{Rate: "43.000000", ValidFrom: now.Add(-time.Hour)},
		{Rate: "42.000000", ValidFrom: now.Add(-15 * 24 * time.Hour)},
	}}
	r, ok := pr.TryRateAt(now)
	if !ok || r.Rate != "43.000000" {
		t.Fatalf("in effect: %+v %v", r, ok)
	}
	p, ok := pr.PricesIn(TRY, now)
	if !ok || p.Currency != TRY || p.Rounding != RoundLira || !p.From.Equal(now.Add(-time.Hour)) || p.List(1000) != 43000 {
		t.Fatalf("prices %+v %v", p, ok)
	}
	if p, ok := pr.PricesIn(TRY, now.Add(72*time.Hour)); !ok || p.List(1000) != 44000 {
		t.Fatalf("the scheduled rate: %+v %v", p, ok)
	}
	if _, ok := pr.PricesIn(TRY, now.Add(-30*24*time.Hour)); ok {
		t.Fatal("a TL price before any rate")
	}
	if p, ok := pr.PricesIn(USD, now); !ok || p.Currency != USD {
		t.Fatalf("dollars need no rate: %+v", p)
	}
	if _, ok := (Pricing{}).PricesIn(TRY, now); ok {
		t.Fatal("no rate, no TL prices")
	}
}

// A company's own price is kept in each currency; the other one is converted.
func TestCustomPricePerCurrency(t *testing.T) {
	k, c := int64(150000), int64(3500)
	lira := tryPrices(t, "42.5", RoundLira)
	if v := lira.custom(db.Subscription{CustomPriceKurus: &k, CustomPriceCents: &c}); v == nil || *v != k {
		t.Fatalf("TL agreement: %v", v)
	}
	if v := lira.custom(db.Subscription{CustomPriceCents: &c}); v == nil || *v != 148750 {
		t.Fatalf("dollar agreement in TL: %v", v)
	}
	if v := USDPrices.custom(db.Subscription{CustomPriceKurus: &k, CustomPriceCents: &c}); v == nil || *v != c {
		t.Fatalf("dollar agreement: %v", v)
	}
	if v := USDPrices.custom(db.Subscription{CustomPriceKurus: &k}); v != nil {
		t.Fatalf("no rate to convert: %v", v)
	}
	if v := (Prices{Currency: USD, Rate: lira.Rate}).custom(db.Subscription{CustomPriceKurus: &k}); v == nil || *v != 3529 {
		t.Fatalf("TL agreement in dollars: %v", v)
	}
	if lira.custom(db.Subscription{}) != nil {
		t.Fatal("no agreement")
	}
}

// A TL buyer gets a code's TL amounts, else its dollar amounts converted.
func TestCodeAmountPerCurrency(t *testing.T) {
	lira := tryPrices(t, "42.5", RoundLira)
	cents, kurus := int64(1000), int64(40000)
	if v := codeAmount(lira, &cents, &kurus); v == nil || *v != kurus {
		t.Fatalf("TL amount: %v", v)
	}
	if v := codeAmount(lira, &cents, nil); v == nil || *v != 42500 {
		t.Fatalf("converted: %v", v)
	}
	if v := codeAmount(USDPrices, &cents, &kurus); v == nil || *v != cents {
		t.Fatalf("dollars: %v", v)
	}
	if codeAmount(lira, nil, nil) != nil {
		t.Fatal("no amount")
	}
	d := db.PromoCode{Kind: PromoFixed, AmountCents: &cents, MinAmountCents: p64(2000)}
	if v, err := discountOn(d, "growth", CycleMonthly, 123300, lira); err != nil || v != 42500 {
		t.Fatalf("TL discount: %d %v", v, err)
	}
	if _, err := discountOn(d, "growth", CycleMonthly, 80000, lira); err == nil {
		t.Fatal("below the minimum in TL (85,000)")
	}
}

// What a region means for payment (Settings › Language and time): TL with
// the TR tax through PayTR in Türkiye, dollars with the foreign tax elsewhere.
func TestWorkspaceRegionBilling(t *testing.T) {
	tr, other := "TR", (*string)(nil)
	p := Pricing{TaxRates: []db.TaxRate{{Country: &tr, Name: "KDV", RateBp: 2000}, {Country: other, Name: "VAT 0", RateBp: 0}}}
	now := time.Now()
	got := p.RegionBilling("TR", now)
	if got.Currency != api.BillingCurrencyTRY || got.Provider != api.RegionProviderPaytr || got.TaxIncludedName == nil || *got.TaxIncludedName != "KDV" {
		t.Errorf("TR: %+v", got)
	}
	got = p.RegionBilling("DE", now)
	if got.Currency != api.BillingCurrencyUSD || got.Provider != api.RegionProviderPaytr || got.TaxIncludedName == nil || *got.TaxIncludedName != "VAT 0" {
		t.Errorf("DE: %+v", got)
	}
	if got := (Pricing{}).RegionBilling("FR", now); got.Currency != api.BillingCurrencyUSD || got.TaxIncludedName != nil {
		t.Errorf("no rates: %+v", got)
	}
}
