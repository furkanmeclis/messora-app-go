package billing

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func p64(v int64) *int64  { return &v }
func ps(v string) *string { return &v }

func TestDiscountCents(t *testing.T) {
	cases := []struct {
		name            string
		net             int64
		kind            string
		percentBP, amtK int64
		want            int64
	}{
		{"20 % of 2,990", 299000, PromoPercent, 2000, 0, 59800},
		{"12.5 % rounds half up", 2999, PromoPercent, 1250, 0, 375}, // 374.875 → 375
		{"12.5 % of an odd cent", 4, PromoPercent, 1250, 0, 0},      // never below the minimum
		{"33.33 % of 100", 10000, PromoPercent, 3333, 0, 3333},
		{"half a cent rounds up", 101, PromoPercent, 5000, 0, 1}, // 50.5 → 51 but leaves ≥ $1: 101-100 = 1
		{"100 % leaves the minimum", 299000, PromoPercent, 10000, 0, 299000 - MinPayableCents},
		{"fixed 500", 299000, PromoFixed, 0, 50000, 50000},
		{"fixed above the price leaves the minimum", 29900, PromoFixed, 0, 50000, 29900 - MinPayableCents},
		{"a price at the minimum gets nothing", MinPayableCents, PromoFixed, 0, 50000, 0},
		{"a bonus kind is no discount", 299000, PromoAICredits, 0, 0, 0},
	}
	for _, c := range cases {
		if got := DiscountCents(c.net, c.kind, c.percentBP, c.amtK); got != c.want {
			t.Errorf("%s: got %d, want %d", c.name, got, c.want)
		}
	}
}

// The discount comes off the price before the tax: it is computed once on the
// discounted price.
func TestDiscountBeforeTax(t *testing.T) {
	net := int64(299000) // 2,990
	d := DiscountCents(net, PromoPercent, 2000, 0)
	tot := Taxed(net-d, 2000, false)
	if tot.Net != 239200 || tot.VAT != 47840 || tot.Total != 287040 {
		t.Fatalf("totals %+v", tot)
	}
	// Not the same as taking 20 % off the taxed price when it
	// would round differently: 1 cent nets show the order matters.
	d = DiscountCents(10003, PromoPercent, 3333, 0) // 3,334.0 → 3334
	if tot := Taxed(10003-d, 1800, false); tot.Net != 6669 || tot.VAT != 1200 {
		t.Fatalf("odd totals %+v (discount %d)", tot, d)
	}
}

func TestCodePeriods(t *testing.T) {
	if p := codePeriods(db.PromoCode{Duration: ps(DurationOnce)}); p == nil || *p != 1 {
		t.Fatalf("once: %v", p)
	}
	if p := codePeriods(db.PromoCode{Duration: ps(DurationRepeating), DurationPeriods: p64(3)}); p == nil || *p != 3 {
		t.Fatalf("repeating: %v", p)
	}
	if p := codePeriods(db.PromoCode{Duration: ps(DurationForever)}); p != nil {
		t.Fatalf("forever: %v", *p)
	}
}

func TestNormalizeCode(t *testing.T) {
	for in, want := range map[string]string{" bahar25 ": "BAHAR25", "Spring-2026_a": "SPRING-2026_A", "abc": "ABC"} {
		if got, ok := NormalizeCode(in); !ok || got != want {
			t.Errorf("NormalizeCode(%q) = %q, %v", in, got, ok)
		}
	}
	for _, bad := range []string{"", "ab", "-ABC", "A B C", "ÇİLEK", strings.Repeat("A", 41), "A;DROP"} {
		if _, ok := NormalizeCode(bad); ok {
			t.Errorf("NormalizeCode(%q) accepted", bad)
		}
	}
}

func TestCodeStateAndCovers(t *testing.T) {
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	before, after := now.Add(-time.Hour), now.Add(time.Hour)
	c := db.PromoCode{Active: true}
	cases := []struct {
		name  string
		mut   func(*db.PromoCode)
		batch bool
		want  string
	}{
		{"open", func(*db.PromoCode) {}, true, stateActive},
		{"switched off", func(c *db.PromoCode) { c.Active = false }, true, stateInactive},
		{"batch off", func(*db.PromoCode) {}, false, stateInactive},
		{"not started", func(c *db.PromoCode) { c.StartsAt = &after }, true, stateScheduled},
		{"ended", func(c *db.PromoCode) { c.EndsAt = &before }, true, stateExpired},
		{"ends exactly now", func(c *db.PromoCode) { c.EndsAt = &now }, true, stateExpired},
		{"used up", func(c *db.PromoCode) { c.MaxRedemptions, c.RedemptionCount = p64(2), 2 }, true, stateExhausted},
		{"one left", func(c *db.PromoCode) { c.MaxRedemptions, c.RedemptionCount = p64(2), 1 }, true, stateActive},
	}
	for _, x := range cases {
		cc := c
		x.mut(&cc)
		if got := CodeState(cc, x.batch, now); got != x.want {
			t.Errorf("%s: %s, want %s", x.name, got, x.want)
		}
	}
	errs := map[string]string{stateInactive: CodeInactive, stateExpired: CodeExpired, stateScheduled: CodeNotStarted, stateExhausted: CodeLimitReached}
	for st, code := range errs {
		if e, ok := apperr.As(codeErr(st)); !ok || e.Code != code {
			t.Errorf("%s: %v", st, codeErr(st))
		}
	}
	if codeErr(stateActive) != nil {
		t.Error("an active code is an error")
	}

	d := db.PromoCode{Kind: PromoPercent, PercentBp: p64(1000), PlanKeys: []string{"growth"}, Cycles: []string{CycleYearly}, MinAmountCents: p64(100000)}
	if !CodeCovers(d, "growth", CycleYearly) || CodeCovers(d, "starter", CycleYearly) || CodeCovers(d, "growth", CycleMonthly) {
		t.Fatal("plan/cycle rules")
	}
	if !CodeCovers(db.PromoCode{}, "anything", CycleMonthly) {
		t.Fatal("empty lists cover everything")
	}
	if _, err := discountOn(d, "growth", CycleYearly, 99999, USDPrices); err == nil {
		t.Fatal("below the minimum amount")
	}
	if v, err := discountOn(d, "growth", CycleYearly, 2990000, USDPrices); err != nil || v != 299000 {
		t.Fatalf("10 %% of 29,900: %d %v", v, err)
	}
	if _, err := discountOn(d, "starter", CycleYearly, 2990000, USDPrices); err == nil {
		t.Fatal("another plan")
	} else if e, _ := apperr.As(err); e.Code != CodeNotApplicable {
		t.Fatalf("code %v", err)
	}
}

func TestDiscountLine(t *testing.T) {
	c := db.PromoCode{Code: "BAHAR25", Kind: PromoPercent, PercentBp: p64(2500)}
	l := discountLine(c, db.PromoRedemption{PeriodsTotal: p64(3), PeriodsUsed: 1}, 74750)
	if l.Kind != lineDiscount || l.NetKurus != -74750 || l.UnitKurus != -74750 || l.Quantity != 1 ||
		l.DescriptionTR != "İndirim · BAHAR25 kodu (%25) · 2/3. dönem" || l.DescriptionEN != "Discount · code BAHAR25 (25%) · period 2 of 3" {
		t.Fatalf("line %+v", l)
	}
	// Stored lines of older proformas have no kind: an item.
	var old line
	if err := json.Unmarshal([]byte(`{"description_tr":"x","description_en":"x","quantity":1,"unit_kurus":5,"net_kurus":5}`), &old); err != nil ||
		old.Kind != "" {
		t.Fatalf("old line %+v %v", old, err)
	}
}

func TestBatchCode(t *testing.T) {
	seen := map[string]bool{}
	for range 2000 {
		c, err := BatchCode("Spring")
		if err != nil {
			t.Fatal(err)
		}
		if !strings.HasPrefix(c, "SPRING-") || len(c) != len("SPRING-")+8 || strings.ContainsAny(c[7:], "01OILU") {
			t.Fatalf("code %q", c)
		}
		if _, ok := NormalizeCode(c); !ok {
			t.Fatalf("not a valid code: %q", c)
		}
		if seen[c] {
			t.Fatalf("duplicate %q in 2000", c)
		}
		seen[c] = true
	}
}

// An extension benefit is free (no value) or a percent (0.01–100) or a
// dollar amount off the line, for 1–120 months or for good.
func TestExtensionBenefitOf(t *testing.T) {
	m := func(v int) *int { return &v }
	ok := []struct {
		in      api.ExtensionBenefit
		benefit string
		value   *int64
		months  *int64
	}{
		{api.ExtensionBenefit{Extension: "public-api", Benefit: "free", Months: m(3)}, "free", nil, p64(3)},
		{api.ExtensionBenefit{Extension: "mcp", Benefit: "free"}, "free", nil, nil},
		{api.ExtensionBenefit{Extension: "public-api", Benefit: "percent", Percent: ps("20")}, "percent", p64(2000), nil},
		{api.ExtensionBenefit{Extension: "public-api", Benefit: "amount", Amount: ps("5.00"), Months: m(120)}, "amount", p64(500), p64(120)},
	}
	for _, c := range ok {
		b, err := extensionBenefitOf(&c.in)
		if err != nil {
			t.Fatalf("%+v: %v", c.in, err)
		}
		if b.key != c.in.Extension || b.benefit != c.benefit || !eq64(b.value, c.value) || !eq64(b.months, c.months) {
			t.Fatalf("%+v: got %+v", c.in, b)
		}
	}
	bad := []*api.ExtensionBenefit{
		nil,
		{Extension: "", Benefit: "free"},
		{Extension: "Public API", Benefit: "free"},
		{Extension: "public-api", Benefit: "gift"},
		{Extension: "public-api", Benefit: "free", Percent: ps("10")},
		{Extension: "public-api", Benefit: "percent"},
		{Extension: "public-api", Benefit: "percent", Percent: ps("0")},
		{Extension: "public-api", Benefit: "percent", Percent: ps("100.01")},
		{Extension: "public-api", Benefit: "amount", Amount: ps("0")},
		{Extension: "public-api", Benefit: "free", Months: m(0)},
		{Extension: "public-api", Benefit: "free", Months: m(121)},
	}
	for _, in := range bad {
		if _, err := extensionBenefitOf(in); err == nil {
			t.Fatalf("%+v accepted", in)
		} else if _, isApp := apperr.As(err); !isApp {
			t.Fatalf("%+v: %v is not a validation error", in, err)
		}
	}
}

func eq64(a, b *int64) bool { return (a == nil) == (b == nil) && (a == nil || *a == *b) }
