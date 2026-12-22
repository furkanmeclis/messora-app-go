package billing

import (
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/region"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func taxDay(s string) pgtype.Date {
	if s == "" {
		return pgtype.Date{}
	}
	t, err := time.Parse(time.DateOnly, s)
	if err != nil {
		panic(err)
	}
	return dateOnly(t)
}

func taxRate(country, name string, bp int64, from, to string, def bool) db.TaxRate {
	r := db.TaxRate{ID: uuid.New(), Name: name, RateBp: bp, ValidFrom: taxDay(from), ValidTo: taxDay(to), IsDefault: def}
	if country != "" {
		r.Country = &country
	}
	return r
}

func TestTaxFor(t *testing.T) {
	p := Pricing{TaxRates: []db.TaxRate{
		taxRate("TR", "KDV", 2000, "", "2026-12-31", true),
		taxRate("TR", "KDV", 1800, "2027-01-01", "", true),
		taxRate("DE", "MwSt.", 1900, "2026-06-01", "2026-12-10", false),
	}}
	at := func(s string) time.Time {
		v, err := time.Parse(time.RFC3339, s)
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	for _, c := range []struct {
		country, now, name string
		bp                 int64
	}{
		{"TR", "2026-12-04T10:00:00Z", "KDV", 2000},
		{"DE", "2026-12-04T10:00:00Z", "MwSt.", 1900},
		{"", "2026-12-04T10:00:00Z", "KDV", 2000},     // not known yet: the default
		{"FR", "2026-12-04T10:00:00Z", "KDV", 2000},   // no rate of its own: the default
		{"DE", "2026-12-10T20:59:00Z", "MwSt.", 1900}, // the last day in Istanbul
		{"DE", "2026-12-10T21:00:00Z", "KDV", 2000},   // 11 December in Istanbul
		{"TR", "2026-12-31T20:59:59Z", "KDV", 2000},   // the old rate's last second
		{"TR", "2026-12-31T21:00:00Z", "KDV", 1800},   // the new rate from midnight in Istanbul
	} {
		got, ok := p.TaxFor(c.country, at(c.now))
		if !ok || got.Name != c.name || got.RateBP != c.bp || got.Included {
			t.Errorf("%q at %s: %+v %v, want %s %d", c.country, c.now, got, ok, c.name, c.bp)
		}
	}
	// A rate of every other country beats the default, not the country's own.
	p.TaxRates = append(p.TaxRates, taxRate("", "Export", 0, "", "", false))
	p.API.PricesIncludeTax = true
	if got, _ := p.TaxFor("FR", at("2026-12-04T10:00:00Z")); got.Name != "Export" || got.RateBP != 0 || !got.Included {
		t.Fatalf("other countries: %+v", got)
	}
	if got, _ := p.TaxFor("TR", at("2026-12-04T10:00:00Z")); got.RateBP != 2000 {
		t.Fatalf("own rate: %+v", got)
	}
	if got, _ := p.TaxFor("", at("2026-12-04T10:00:00Z")); got.RateBP != 2000 {
		t.Fatalf("unknown country: %+v", got)
	}
	// No rate in effect is not 0 %: nothing may be sold.
	if _, ok := (Pricing{TaxRates: []db.TaxRate{taxRate("TR", "KDV", 2000, "", "2020-01-01", true)}}).TaxFor("TR", at("2026-12-04T10:00:00Z")); ok {
		t.Fatal("an expired rate was used")
	}
}

func TestTaxRatesDoNotOverlap(t *testing.T) {
	cur := []db.TaxRate{taxRate("TR", "KDV", 2000, "2026-01-01", "2026-12-31", true)}
	for name, c := range map[string]struct {
		r  db.TaxRate
		ok bool
	}{
		"the next day":         {taxRate("TR", "KDV", 1800, "2027-01-01", "", true), true},
		"the same day":         {taxRate("TR", "KDV", 1800, "2026-12-31", "", false), false},
		"open on both sides":   {taxRate("TR", "KDV", 1800, "", "", false), false},
		"before":               {taxRate("TR", "KDV", 1800, "", "2025-12-31", false), true},
		"another country":      {taxRate("DE", "MwSt.", 1900, "", "", false), true},
		"a second default":     {taxRate("DE", "MwSt.", 1900, "2026-05-01", "", true), false},
		"every other country":  {taxRate("", "Export", 0, "", "", false), true},
		"a default afterwards": {taxRate("DE", "MwSt.", 1900, "2027-01-01", "", true), true},
	} {
		err := checkTaxRates(cur, c.r)
		if e, _ := apperr.As(err); (err == nil) != c.ok || (err != nil && e.Code != CodeTaxOverlap) {
			t.Errorf("%s: %v", name, err)
		}
	}
	// A rate does not overlap itself when it is edited.
	if err := checkTaxRates(cur, cur[0]); err != nil {
		t.Fatal(err)
	}
}

func TestTaxRateInput(t *testing.T) {
	ok := api.TaxRateInput{Country: ps("de"), Name: " MwSt. ", RatePercent: "19"}
	r, err := taxRateOf(ok)
	if err != nil || *r.Country != "DE" || r.Name != "MwSt." || r.RateBp != 1900 || r.ValidFrom.Valid || r.ValidTo.Valid {
		t.Fatalf("%+v %v", r, err)
	}
	for name, bad := range map[string]api.TaxRateInput{
		"no such country": {Country: ps("XX"), Name: "VAT", RatePercent: "19"},
		"a continent":     {Country: ps("EU"), Name: "VAT", RatePercent: "19"},
		"no name":         {Name: " ", RatePercent: "19"},
		"above 100":       {Name: "VAT", RatePercent: "100.01"},
		"not a number":    {Name: "VAT", RatePercent: "x"},
		"exempt with tax": {Name: "KDV", RatePercent: "20", ExemptionCode: ps("302")},
		"code of 2":       {Name: "KDV", RatePercent: "0", ExemptionCode: ps("30")},
		"code letters":    {Name: "KDV", RatePercent: "0", ExemptionCode: ps("30a")},
		"long note":       {Name: "KDV", RatePercent: "0", ExemptionNote: ps(strings.Repeat("x", 201))},
	} {
		if _, err := taxRateOf(bad); err == nil {
			t.Errorf("%s accepted", name)
		}
	}
	// Service export: 0 % with exemption code 302 and a note for documents.
	r, err = taxRateOf(api.TaxRateInput{Name: "KDV", RatePercent: "0", ExemptionCode: ps(" 302 "), ExemptionNote: ps(" KDV Kanunu 11/1-a ")})
	if err != nil || r.ExemptionCode == nil || *r.ExemptionCode != "302" || r.ExemptionNote != "KDV Kanunu 11/1-a" || r.Country != nil {
		t.Fatalf("%+v %v", r, err)
	}
	if r, err = taxRateOf(api.TaxRateInput{Name: "KDV", RatePercent: "20"}); err != nil || r.ExemptionCode != nil {
		t.Fatalf("%+v %v", r, err)
	}
}

func TestTaxNumbers(t *testing.T) {
	for _, c := range []struct {
		country, kind, number string
		ok                    bool
	}{
		{"TR", "company", "1234567890", true}, {"TR", "company", "12345678901", false}, {"TR", "company", "", false},
		{"TR", "individual", "10000000146", true}, {"TR", "individual", "10000000147", false}, {"TR", "individual", "", false},
		{"DE", "company", "DE 123 456 789", true}, {"DE", "company", "123456789", true}, {"DE", "company", "DE12345678", false},
		{"DE", "company", "", true}, {"DE", "individual", "12 345 678 901", true},
		{"FR", "company", "FR-XX-123456789", true}, {"IT", "company", "it01234567890", true}, {"ES", "company", "ESB12345678", true},
		{"GR", "company", "EL123456789", true}, {"NL", "company", "NL123456789B01", true}, {"AT", "company", "ATU12345678", true},
		{"GB", "company", "GB123456789", true}, {"GB", "company", "123", false}, {"CH", "company", "CHE-123.456.789 MWST", true},
		{"US", "company", "12-3456789", true}, {"US", "company", "1", false}, {"US", "company", "12_34567", false},
	} {
		err := CheckTaxNumber(c.country, c.kind, NormalizeTaxNumber(c.number))
		if (err == nil) != c.ok {
			t.Errorf("%s %s %q: %v", c.country, c.kind, c.number, err)
		}
	}
	for c, want := range map[string]bool{"TR": true, "DE": true, "US": true, "XX": false, "ZZ": false, "EU": false, "de": false, "": false, "UK": false} {
		if ValidCountry(c) != want {
			t.Errorf("ValidCountry(%q) = %v", c, !want)
		}
	}
}

// What PayTR collected must be the order's amount in the order's currency.
func TestCollectionCheck(t *testing.T) {
	usd, lira := db.CardPayment{AmountKurus: 8280, Currency: USD}, db.CardPayment{AmountKurus: 358800, Currency: TRY}
	for name, c := range map[string]struct {
		got collection
		cp  db.CardPayment
		ok  bool
	}{
		"dollars for dollars":       {collection{8280, 8280, "USD"}, usd, true},
		"without the order amount":  {collection{8280, 0, "USD"}, usd, true},
		"lira for a dollar order":   {collection{8280, 8280, "TL"}, usd, false},
		"no currency, dollar order": {collection{8280, 8280, ""}, usd, false},
		"too little":                {collection{8279, 8279, "USD"}, usd, false},
		"another order amount":      {collection{9000, 9000, "USD"}, usd, false},
		"euros":                     {collection{8280, 8280, "EUR"}, usd, false},
		"lira for lira":             {collection{358800, 358800, "TL"}, lira, true},
		"TRY is lira too":           {collection{358800, 358800, "TRY"}, lira, true},
		"no currency, lira order":   {collection{358800, 0, ""}, lira, true},
		"dollars for lira":          {collection{358800, 358800, "USD"}, lira, false},
	} {
		if err := c.got.check(c.cp); (err == nil) != c.ok {
			t.Errorf("%s: %v", name, err)
		}
	}
}

// A proforma's currency needs an account in it or card payments; accounts
// of before are lira.
func TestConfiguredPerCurrency(t *testing.T) {
	u := api.BillingCurrencyUSD
	old := api.BankAccount{BankName: "B", AccountHolder: "M", Iban: "TR330006100519786457841326"}
	dollar := old
	dollar.Currency = &u
	for name, c := range map[string]struct {
		s        api.BillingSeller
		cards    bool
		currency string
		want     bool
	}{
		"nothing":              {api.BillingSeller{}, true, USD, false},
		"only lira, dollars":   {api.BillingSeller{CompanyName: "M", BankAccounts: []api.BankAccount{old}}, false, USD, false},
		"only lira, lira":      {api.BillingSeller{CompanyName: "M", BankAccounts: []api.BankAccount{old}}, false, TRY, true},
		"only dollars, lira":   {api.BillingSeller{CompanyName: "M", BankAccounts: []api.BankAccount{dollar}}, false, TRY, false},
		"lira and card":        {api.BillingSeller{CompanyName: "M", BankAccounts: []api.BankAccount{old}}, true, USD, true},
		"both, dollars":        {api.BillingSeller{CompanyName: "M", BankAccounts: []api.BankAccount{old, dollar}}, false, USD, true},
		"no accounts, by card": {api.BillingSeller{CompanyName: "M"}, true, TRY, true},
	} {
		if got := Configured(c.s, c.cards, c.currency); got != c.want {
			t.Errorf("%s: %v", name, got)
		}
	}
	s := api.BillingSeller{CompanyName: "M", BankAccounts: []api.BankAccount{old, dollar}}
	if a, b := sellerOf(s, USD).Banks, sellerOf(s, TRY).Banks; len(a) != 1 || len(b) != 1 {
		t.Fatalf("banks %v %v", a, b)
	}
}

func TestBillingValidCountryDelegates(t *testing.T) {
	for _, c := range []string{"TR", "DE", "tr", "XX", "EU", ""} {
		if ValidCountry(c) != region.Valid(c) {
			t.Errorf("ValidCountry(%q) differs from region.Valid", c)
		}
	}
	if HomeCountry != region.Turkey {
		t.Errorf("HomeCountry = %q", HomeCountry)
	}
}
