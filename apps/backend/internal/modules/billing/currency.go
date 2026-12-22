package billing

import (
	"context"
	"errors"
	"math/big"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Two currencies (docs/BILLING.md "Currency"). The dollar list is the
// master list. Software made in Türkiye may not be priced, contracted or
// invoiced in a foreign currency to Turkish residents (Decree No. 32), so a
// buyer whose invoice details are in Türkiye is priced, charged and invoiced
// in TL: the dollar list at the TL price rate, a rate a platform admin sets
// for a period (every 15 days or monthly) and never a live rate per
// payment. Every other buyer is in dollars. A document has one currency and
// never shows the other.

// CurrencyOf is the currency of a buyer in country: TL in Türkiye, dollars
// elsewhere. "" (no invoice details) is decided by the caller.
func CurrencyOf(country string) string {
	switch country {
	case "":
		return ""
	case HomeCountry:
		return TRY
	}
	return USD
}

// RegionBilling is what a company's region means for payment: its
// currency, the card provider (PayTR in both currencies) and the tax on its
// documents (nil when no rate applies).
func (p Pricing) RegionBilling(country string, now time.Time) api.WorkspaceRegionBilling {
	out := api.WorkspaceRegionBilling{Currency: api.BillingCurrency(CurrencyOf(country)), Provider: api.RegionProviderPaytr}
	if t, ok := p.TaxFor(country, now); ok {
		name := t.Name
		out.TaxIncludedName = &name
	}
	return out
}

// RegionBilling is Pricing.RegionBilling with the current settings.
func (s *Service) RegionBilling(ctx context.Context, country string) (api.WorkspaceRegionBilling, error) {
	_, pricing, err := s.settings(ctx)
	if err != nil {
		return api.WorkspaceRegionBilling{}, err
	}
	return pricing.RegionBilling(country, s.now()), nil
}

// Rounding of TL list prices (api.TryRounding).
const (
	RoundKurus   = "kurus"
	RoundLira    = "lira"
	RoundTenLira = "ten_lira"
)

func roundingOf(p api.BillingPricing) string {
	if p.TryRounding != nil {
		switch r := string(*p.TryRounding); r {
		case RoundKurus, RoundTenLira:
			return r
		}
	}
	return RoundLira
}

// Prices turns dollar list prices into the prices of one currency.
type Prices struct {
	Currency string
	// Rate is lira per dollar (TRY only).
	Rate     Rate
	Rounding string
	// From is when the rate took effect (TRY only).
	From time.Time
}

// USDPrices are the dollar prices.
var USDPrices = Prices{Currency: USD}

// List is a list price of cents in p's currency: the dollar price, or the
// dollar price at the TL price rate, rounded half up as the setting says.
func (p Prices) List(cents int64) int64 {
	if p.Currency != TRY || cents == 0 {
		return cents
	}
	unit := int64(1)
	switch p.Rounding {
	case RoundLira:
		unit = 100
	case RoundTenLira:
		unit = 1000
	}
	return roundHalfUp(new(big.Rat).Quo(new(big.Rat).Mul(big.NewRat(cents, 1), p.Rate.rat()), big.NewRat(unit, 1))) * unit
}

// Exact is an amount of cents (an agreement, not a list price: a code's
// value) in p's currency to the kuruş.
func (p Prices) Exact(cents int64) int64 {
	if p.Currency != TRY || cents == 0 {
		return cents
	}
	return roundHalfUp(new(big.Rat).Mul(big.NewRat(cents, 1), p.Rate.rat()))
}

// custom is a company's own price in p's currency: the one stored in that
// currency, else the other one converted at the TL price rate.
func (p Prices) custom(sub db.Subscription) *int64 {
	if p.Currency == TRY {
		if sub.CustomPriceKurus != nil {
			return sub.CustomPriceKurus
		}
		if sub.CustomPriceCents != nil {
			v := p.Exact(*sub.CustomPriceCents)
			return &v
		}
		return nil
	}
	if sub.CustomPriceCents != nil {
		return sub.CustomPriceCents
	}
	if sub.CustomPriceKurus != nil && !p.Rate.IsZero() {
		v := ToUSD(*sub.CustomPriceKurus, p.Rate)
		return &v
	}
	return nil
}

// TryRateAt is the TL price rate in effect at now (ok false without one).
func (pr Pricing) TryRateAt(now time.Time) (db.ListTryPriceRatesRow, bool) {
	for _, r := range pr.TryRates { // newest first
		if !r.ValidFrom.After(now) {
			return r, true
		}
	}
	return db.ListTryPriceRatesRow{}, false
}

// PricesIn are the prices of currency at now; ok is false for TL without a
// TL price rate in effect.
func (pr Pricing) PricesIn(currency string, now time.Time) (Prices, bool) {
	if currency != TRY {
		return USDPrices, true
	}
	r, ok := pr.TryRateAt(now)
	if !ok {
		return Prices{Currency: TRY, Rounding: roundingOf(pr.API)}, false
	}
	rate, err := ParseRate(r.Rate)
	if err != nil || rate.IsZero() {
		return Prices{Currency: TRY, Rounding: roundingOf(pr.API)}, false
	}
	return Prices{Currency: TRY, Rate: rate, Rounding: roundingOf(pr.API), From: r.ValidFrom}, true
}

// Error codes of the TL price rate.
const (
	CodeTryRateRequired = "TRY_RATE_REQUIRED"
	CodeTryRateInEffect = "TRY_RATE_IN_EFFECT"
	CodeTCMBRateMissing = "TCMB_RATE_MISSING"
)

func errNoTryRate() error {
	return apperr.Conflict(CodeTryRateRequired, "TL prices cannot be quoted yet: Messora has not set its TL price rate. Please try again later.")
}

// buyerPrices are the prices of the context tenant's buyer for a proforma:
// its invoice details decide the currency (required).
func (s *Service) buyerPrices(ctx context.Context, q buyerQuerier) (Prices, error) {
	currency, err := buyerCurrency(ctx, q)
	if err != nil {
		return Prices{}, err
	}
	_, pricing, err := s.settings(ctx)
	if err != nil {
		return Prices{}, err
	}
	p, ok := pricing.PricesIn(currency, s.now())
	if !ok {
		return p, errNoTryRate()
	}
	return p, nil
}

// regionQuerier reads the context tenant's region.
type regionQuerier interface {
	GetTenantCountry(ctx context.Context) (string, error)
}

// buyerQuerier reads the context tenant's region and invoice details.
type buyerQuerier interface {
	regionQuerier
	GetBillingProfile(ctx context.Context) (db.BillingProfile, error)
}

// buyerCurrency is the currency the context tenant is charged in: its
// region's (docs/BILLING.md "Currency"), never its invoice address's or a
// member's. A document needs the invoice details first.
func buyerCurrency(ctx context.Context, q buyerQuerier) (string, error) {
	if _, err := q.GetBillingProfile(ctx); errors.Is(err, pgx.ErrNoRows) {
		return "", apperr.Conflict(CodeProfileRequired, "Enter the invoice details (company or person, tax number, address) first.")
	} else if err != nil {
		return "", err
	}
	country, err := q.GetTenantCountry(ctx)
	if err != nil {
		return "", err
	}
	return CurrencyOf(country), nil
}

// viewPrices are the prices to show the context tenant: its region's
// currency. ok is false for TL without a rate.
func (s *Service) viewPrices(ctx context.Context, q *db.Queries, pricing Pricing) (Prices, bool, error) {
	return ViewPrices(ctx, q, pricing, s.now())
}

// ViewPrices are the prices to show the context tenant at now (see
// viewPrices); other modules (the plan comparison) use it too.
func ViewPrices(ctx context.Context, q regionQuerier, pricing Pricing, now time.Time) (Prices, bool, error) {
	country, err := q.GetTenantCountry(ctx)
	if err != nil {
		return Prices{}, false, err
	}
	pr, ok := pricing.PricesIn(CurrencyOf(country), now)
	return pr, ok, nil
}

// ── The TL price rate (platform admin) ─────────────────────────────────────

func tryRateState(r db.ListTryPriceRatesRow, current *uuid.UUID, now time.Time) api.TryPriceRateState {
	switch {
	case r.ValidFrom.After(now):
		return api.TryPriceRateStateScheduled
	case current != nil && *current == r.ID:
		return api.TryPriceRateStateCurrent
	}
	return api.TryPriceRateStatePast
}

func tryRateToAPI(r db.ListTryPriceRatesRow, state api.TryPriceRateState) api.TryPriceRate {
	out := api.TryPriceRate{Id: r.ID, Rate: trimRate(r.Rate), Source: api.TryPriceRateSource(r.Source), MarginPercent: FormatRateBP(r.MarginBp),
		ValidFrom: r.ValidFrom, NextUpdateOn: datePtr(r.NextUpdateOn), Note: r.Note, CreatedAt: r.CreatedAt, State: state, TcmbDay: datePtr(r.TcmbDay)}
	if r.TcmbBuying != "" {
		v := trimRate(r.TcmbBuying)
		out.TcmbBuying = &v
	}
	return out
}

// TryPriceRates is the platform panel's TL price rate card.
func (s *Service) TryPriceRates(ctx context.Context) (api.TryPriceRates, error) {
	pctx := tenant.Platform(ctx)
	_, pricing, err := ReadSettings(pctx, s.q)
	if err != nil {
		return api.TryPriceRates{}, err
	}
	now := s.now()
	out := api.TryPriceRates{Scheduled: []api.TryPriceRate{}, History: []api.TryPriceRate{}, Rounding: api.TryRounding(roundingOf(pricing.API))}
	var current *uuid.UUID
	if r, ok := pricing.TryRateAt(now); ok {
		current = &r.ID
	}
	for _, r := range pricing.TryRates {
		v := tryRateToAPI(r, tryRateState(r, current, now))
		switch v.State {
		case api.TryPriceRateStateScheduled:
			out.Scheduled = append([]api.TryPriceRate{v}, out.Scheduled...) // the next one first
		case api.TryPriceRateStateCurrent:
			out.Current = &v
		default:
			out.History = append(out.History, v)
		}
	}
	if p, ok := pricing.PricesIn(TRY, now); ok {
		const sample = 2900
		out.Example = &struct {
			Try api.Amount `json:"try"`
			Usd api.Amount `json:"usd"`
		}{Try: FormatKurus(p.List(sample)), Usd: FormatKurus(sample)}
	}
	if t, err := s.q.LatestTCMBBuying(pctx); err == nil {
		out.Tcmb = &struct {
			Bulletin    string             `json:"bulletin"`
			Day         openapi_types.Date `json:"day"`
			ForexBuying string             `json:"forex_buying"`
		}{Bulletin: t.Bulletin, Day: openapi_types.Date{Time: t.Day.Time}, ForexBuying: trimRate(t.ForexBuying)}
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return out, err
	}
	return out, nil
}

// maxTryRate keeps a typo (4300 for 43.00) from pricing everything at a
// hundred times its price.
var maxTryRate = big.NewRat(10_000, 1)

// SetTryPriceRate sets a TL price rate: typed, or TCMB's latest stored
// forex buying rate plus a margin (rounded half up to four decimals).
func (s *Service) SetTryPriceRate(ctx context.Context, in api.TryPriceRateInput) (api.TryPriceRates, error) {
	now := s.now()
	from := now
	if in.ValidFrom != nil {
		if in.ValidFrom.Before(now.Add(-time.Minute)) {
			return api.TryPriceRates{}, apperr.Validation("valid_from", "A rate cannot start in the past.")
		}
		from = *in.ValidFrom
	}
	next := in.NextUpdateOn.Time
	if !next.After(pgDate(from).Time) || next.After(pgDate(from).Time.AddDate(0, 3, 0)) {
		return api.TryPriceRates{}, apperr.Validation("next_update_on", "Plan the next update after the rate starts and within three months (every 15 days or monthly).")
	}
	note := strings.TrimSpace(deref(in.Note, ""))
	if len([]rune(note)) > 500 {
		return api.TryPriceRates{}, apperr.Validation("note", "At most 500 characters.")
	}
	p := db.InsertTryPriceRateParams{Source: "manual", ValidFrom: from, NextUpdateOn: dateOnly(next), Note: note, CreatedBy: actorID(principal.From(ctx))}
	var rate Rate
	if in.FromTcmb != nil && *in.FromTcmb {
		margin := int64(0)
		if m := strings.TrimSpace(deref(in.MarginPercent, "")); m != "" {
			v, err := ParseRateBP(m)
			if err != nil || v > 5000 {
				return api.TryPriceRates{}, apperr.Validation("margin_percent", "Enter a margin between 0 and 50 %.")
			}
			margin = v
		}
		t, err := s.q.LatestTCMBBuying(tenant.Platform(ctx))
		if errors.Is(err, pgx.ErrNoRows) {
			return api.TryPriceRates{}, apperr.Conflict(CodeTCMBRateMissing, "No TCMB bulletin is stored yet; type the rate or fetch TCMB's rates first.")
		}
		if err != nil {
			return api.TryPriceRates{}, err
		}
		buying, err := ParseRate(t.ForexBuying)
		if err != nil || buying.IsZero() {
			return api.TryPriceRates{}, apperr.Conflict(CodeTCMBRateMissing, "TCMB's stored buying rate is not usable; type the rate.")
		}
		r := new(big.Rat).Mul(buying.rat(), big.NewRat(10_000+margin, 10_000))
		r = big.NewRat(roundHalfUp(new(big.Rat).Mul(r, big.NewRat(10_000, 1))), 10_000)
		rate = Rate{r: r}
		b := buying.String()
		p.Source, p.TcmbBuying, p.TcmbDay, p.MarginBp = "tcmb", &b, t.Day, margin
	} else {
		r, err := ParseRate(deref(in.Rate, ""))
		if err != nil || r.IsZero() {
			return api.TryPriceRates{}, apperr.Validation("rate", "Enter the lira per dollar, e.g. 43.21, or prefill it from TCMB.")
		}
		rate = r
	}
	if rate.rat().Cmp(maxTryRate) > 0 {
		return api.TryPriceRates{}, apperr.Validation("rate", "This rate is too high to be lira per dollar.")
	}
	p.Rate = rate.String()
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		id, err := q.InsertTryPriceRate(ctx, p)
		if err != nil {
			return err
		}
		ch := map[string]any{"rate": p.Rate, "source": p.Source, "valid_from": from, "next_update_on": next.Format(time.DateOnly)}
		if p.TcmbBuying != nil {
			ch["tcmb_buying"], ch["tcmb_day"], ch["margin_percent"] = *p.TcmbBuying, p.TcmbDay.Time.Format(time.DateOnly), FormatRateBP(p.MarginBp)
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.try_price_rate", EntityType: "try_price_rate", EntityID: &id, Changes: ch})
	})
	if err != nil {
		return api.TryPriceRates{}, err
	}
	s.InvalidateSettings()
	return s.TryPriceRates(ctx)
}

// DeleteTryPriceRate deletes a rate that has not taken effect yet.
func (s *Service) DeleteTryPriceRate(ctx context.Context, id uuid.UUID) error {
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		n, err := q.DeleteTryPriceRate(ctx, id)
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.Conflict(CodeTryRateInEffect, "Only a scheduled rate can be deleted; a rate that took effect stays in the history. Set a new one instead.")
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.try_price_rate_delete", EntityType: "try_price_rate", EntityID: &id})
	})
	if err != nil {
		return err
	}
	s.InvalidateSettings()
	return nil
}

func ptrTo[T any](v T) *T { return &v }

// currencyName names a currency in messages.
func currencyName(c string) string {
	if c == TRY {
		return "Turkish lira"
	}
	return "US dollars"
}
