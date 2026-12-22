package billing

import (
	"context"
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// fakeBuyer is a company with a region and maybe invoice details. It has
// no members: the currency never depends on who is looking.
type fakeBuyer struct {
	country string
	profile *db.BillingProfile
}

func (f fakeBuyer) GetTenantCountry(context.Context) (string, error) { return f.country, nil }
func (f fakeBuyer) GetBillingProfile(context.Context) (db.BillingProfile, error) {
	if f.profile == nil {
		return db.BillingProfile{}, pgx.ErrNoRows
	}
	return *f.profile, nil
}

func regionPricing(now time.Time) Pricing {
	tr := "TR"
	return Pricing{API: DefaultPricing(), TryRates: []db.ListTryPriceRatesRow{{Rate: "43.000000", ValidFrom: now.Add(-time.Hour)}},
		TaxRates: []db.TaxRate{{Country: &tr, Name: "KDV", RateBp: 2000}, {Name: "Export", RateBp: 0}}}
}

// A Turkish company stays in lira whatever its (legacy) invoice
// country; a German one is in dollars even for a member reading Turkish.
func TestCurrencyFollowsTenantRegion(t *testing.T) {
	ctx := principal.With(context.Background(), &principal.Principal{Kind: principal.KindUser, ID: uuid.New()})
	c, err := buyerCurrency(ctx, fakeBuyer{country: "TR", profile: &db.BillingProfile{Country: "DE"}})
	if err != nil || c != TRY {
		t.Errorf("TR company, DE profile: %q %v", c, err)
	}
	c, err = buyerCurrency(ctx, fakeBuyer{country: "DE", profile: &db.BillingProfile{Country: "DE"}})
	if err != nil || c != USD {
		t.Errorf("DE company: %q %v", c, err)
	}
	_, err = buyerCurrency(ctx, fakeBuyer{country: "DE"})
	var e *apperr.Error
	if !errors.As(err, &e) || e.Code != CodeProfileRequired {
		t.Errorf("no invoice details: %v", err)
	}
	now := time.Now()
	pr, ok, err := ViewPrices(ctx, fakeBuyer{country: "DE"}, regionPricing(now), now)
	if err != nil || !ok || pr.Currency != USD {
		t.Errorf("DE view without details: %+v %v %v", pr, ok, err)
	}
	pr, ok, err = ViewPrices(ctx, fakeBuyer{country: "TR"}, regionPricing(now), now)
	if err != nil || !ok || pr.Currency != TRY {
		t.Errorf("TR view without details: %+v %v %v", pr, ok, err)
	}
}

// The person's own region never changes the company's prices.
func TestViewPricesIgnoreUserRegion(t *testing.T) {
	ctx := principal.With(context.Background(), &principal.Principal{Kind: principal.KindUser, ID: uuid.New(), Name: "Ayşe"})
	now := time.Now()
	pr, _, err := ViewPrices(ctx, fakeBuyer{country: "DE", profile: &db.BillingProfile{Country: "DE"}}, regionPricing(now), now)
	if err != nil || pr.Currency != USD {
		t.Fatalf("%+v %v", pr, err)
	}
}

func TestBuyerTaxByRegion(t *testing.T) {
	now := time.Now()
	p := regionPricing(now)
	tax, err := buyerTax(context.Background(), fakeBuyer{country: "TR", profile: &db.BillingProfile{Country: "DE"}}, p, now)
	if err != nil || tax.Name != "KDV" || tax.RateBP != 2000 {
		t.Errorf("TR: %+v %v", tax, err)
	}
	tax, err = buyerTax(context.Background(), fakeBuyer{country: "FR"}, p, now)
	if err != nil || tax.Name != "Export" || tax.RateBP != 0 {
		t.Errorf("FR: %+v %v", tax, err)
	}
}

func TestBillingProfileCountryMustMatchRegion(t *testing.T) {
	err := checkProfileRegion("DE", "TR")
	var e *apperr.Error
	if !errors.As(err, &e) || e.Status != http.StatusConflict || e.Code != CodeCountryMismatch {
		t.Fatalf("DE invoice for a TR company: %v", err)
	}
	if err := checkProfileRegion("TR", "TR"); err != nil {
		t.Fatalf("TR: %v", err)
	}
}
