package platform

import (
	"context"
	"sort"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The figures of a chosen period against the same number of days before it.
// Dollars and lira are counted apart, never added.

const (
	periodMaxDays = 731
	topCompanies  = 10
)

// period is a range of days, both ends included, and the start of the one
// of the same length right before it.
type period struct {
	from, to, before time.Time
	days             int
}

func newPeriod(from, to time.Time) period {
	days := int(to.Sub(from).Hours()/24) + 1
	return period{from: from, to: to, before: from.AddDate(0, 0, -days), days: days}
}

func (s *Service) lastDays(n int) period {
	t := s.today()
	return newPeriod(t.AddDate(0, 0, 1-n), t)
}

// period resolves the dates asked for: today and overviewDays by default.
func (s *Service) period(from, to *openapi_types.Date) (period, error) {
	end := s.today()
	if to != nil {
		end = to.UTC()
	}
	start := end.AddDate(0, 0, 1-overviewDays)
	if from != nil {
		start = from.UTC()
	}
	if start.After(end) {
		return period{}, apperr.Validation("from", "The start date is after the end date")
	}
	p := newPeriod(start, end)
	if p.days > periodMaxDays {
		return period{}, apperr.Validation("from", "Choose a range of at most two years")
	}
	return p, nil
}

// index is the day's place in the period; a day of the one before is
// negative (-days is its first).
func (p period) index(day time.Time) int { return int(day.Sub(p.from).Hours() / 24) }

// dates are the first day, the last day and the last day of the period before.
func (p period) dates() (from, to, beforeFrom, beforeTo openapi_types.Date) {
	d := func(t time.Time) openapi_types.Date { return openapi_types.Date{Time: t} }
	return d(p.from), d(p.to), d(p.before), d(p.from.AddDate(0, 0, -1))
}

// after is the first moment past the period.
func (p period) after() time.Time { return startOf(p.to.AddDate(0, 0, 1)) }

// Activity is sign-ups, money and messages per day.
func (s *Service) Activity(ctx context.Context, from, to *openapi_types.Date) (api.PlatformActivity, error) {
	p, err := s.period(from, to)
	if err != nil {
		return api.PlatformActivity{}, err
	}
	return s.activity(ctx, p)
}

func (s *Service) activity(ctx context.Context, p period) (api.PlatformActivity, error) {
	ctx = pctx(ctx)
	first, last, excluded := pgDate(p.before), pgDate(p.to), tenant.DefaultID
	var (
		signups   []db.SignupsByDayRow
		revenue   []db.RevenueByDayRow
		messages  []db.MessagesByDayRow
		companies db.CompaniesWithMessagesRow
	)
	g, gctx := errgroup.WithContext(ctx)
	g.SetLimit(2) // a page view does not take the pool's connections
	g.Go(func() (err error) {
		signups, err = s.q.SignupsByDay(gctx, db.SignupsByDayParams{FromAt: startOf(p.before), ToAt: p.after(), Excluded: excluded})
		return
	})
	g.Go(func() (err error) {
		revenue, err = s.q.RevenueByDay(gctx, db.RevenueByDayParams{FromDay: first, ToDay: last, Excluded: excluded})
		return
	})
	g.Go(func() (err error) {
		messages, err = s.q.MessagesByDay(gctx, db.MessagesByDayParams{FromDay: first, ToDay: last, Excluded: excluded})
		return
	})
	g.Go(func() (err error) {
		companies, err = s.q.CompaniesWithMessages(gctx, db.CompaniesWithMessagesParams{Since: pgDate(p.from), FromDay: first, ToDay: last, Excluded: excluded})
		return
	})
	if err := g.Wait(); err != nil {
		return api.PlatformActivity{}, err
	}

	// Both periods in one row of days, the period before first.
	days := make([]api.PlatformOverviewDay, 2*p.days)
	for i := range days {
		days[i] = api.PlatformOverviewDay{Date: openapi_types.Date{Time: p.before.AddDate(0, 0, i)}, Revenue: billing.FormatKurus(0), RevenueTry: billing.FormatKurus(0)}
	}
	out := api.PlatformActivity{PreviousSeries: days[:p.days], Series: days[p.days:]}
	out.From, out.To, out.PreviousFrom, out.PreviousTo = p.dates()
	add := func(m *api.PlatformMetric, i int, n int64) {
		if i < 0 {
			m.Previous += n
		} else {
			m.Value += n
		}
	}
	m := &out.Metrics
	m.CompaniesWithMessages = api.PlatformMetric{Value: companies.Companies, Previous: companies.Before}
	for _, r := range signups {
		i := p.index(r.Day.Time)
		add(&m.Signups, i, r.Companies)
		days[i+p.days].Signups = r.Companies
	}
	for _, r := range messages {
		i := p.index(r.Day.Time)
		add(&m.Messages, i, r.Inbound+r.Outbound)
		add(&m.FailedMessages, i, r.Failed)
		d := &days[i+p.days]
		d.Inbound, d.Outbound, d.Failed = r.Inbound, r.Outbound, r.Failed
	}
	var dollars, lira api.PlatformMetric
	for _, r := range revenue {
		i := p.index(r.Day.Time)
		add(&dollars, i, r.Cents)
		add(&lira, i, r.Kurus)
		d := &days[i+p.days]
		d.Revenue, d.RevenueTry = billing.FormatKurus(r.Cents), billing.FormatKurus(r.Kurus)
	}
	m.Revenue, m.PreviousRevenue = billing.FormatKurus(dollars.Value), billing.FormatKurus(dollars.Previous)
	m.RevenueTry, m.PreviousRevenueTry = billing.FormatKurus(lira.Value), billing.FormatKurus(lira.Previous)
	return out, nil
}

// TopCompanies are the companies with the most messages of the period.
func (s *Service) TopCompanies(ctx context.Context, from, to *openapi_types.Date) ([]api.PlatformTopCompany, error) {
	p, err := s.period(from, to)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.TopCompaniesByMessages(pctx(ctx), db.TopCompaniesByMessagesParams{Since: pgDate(p.from), FromDay: pgDate(p.before), ToDay: pgDate(p.to),
		Excluded: tenant.DefaultID, Lim: topCompanies})
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformTopCompany, len(rows))
	for i, r := range rows {
		out[i] = api.PlatformTopCompany{Tenant: api.TenantRef{Id: r.ID, Name: r.Name, Slug: r.Slug}, Messages: api.PlatformMetric{Value: r.Messages, Previous: r.Before}}
	}
	return out, nil
}

// Revenue is the money received in the period, per currency: in total, by
// way of payment, by what was paid for and by company.
func (s *Service) Revenue(ctx context.Context, from, to *openapi_types.Date) (api.PlatformRevenue, error) {
	p, err := s.period(from, to)
	if err != nil {
		return api.PlatformRevenue{}, err
	}
	ctx = pctx(ctx)
	rows, err := s.q.RevenueParts(ctx, db.RevenuePartsParams{Since: pgDate(p.from), FromDay: pgDate(p.before), ToDay: pgDate(p.to), Excluded: tenant.DefaultID})
	if err != nil {
		return api.PlatformRevenue{}, err
	}
	refunds, err := s.q.RefundedAmounts(ctx, db.RefundedAmountsParams{Since: startOf(p.from), FromAt: startOf(p.before), ToAt: p.after(), Excluded: tenant.DefaultID})
	if err != nil {
		return api.PlatformRevenue{}, err
	}
	out := api.PlatformRevenue{Currencies: revenueCurrencies(rows, refunds)}
	out.From, out.To, out.PreviousFrom, out.PreviousTo = p.dates()
	return out, nil
}

// sums are an amount and its number of payments in the period and before.
type sums struct{ amount, before, payments, paymentsBefore int64 }

func (x *sums) add(r db.RevenuePartsRow) {
	x.amount += r.Amount
	x.before += r.Before
	x.payments += r.Payments
	x.paymentsBefore += r.PaymentsBefore
}

// ranked are a map's keys, the largest amount first.
func ranked[K comparable](m map[K]*sums, name func(K) string) []K {
	keys := make([]K, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		a, b := m[keys[i]], m[keys[j]]
		if a.amount != b.amount {
			return a.amount > b.amount
		}
		return name(keys[i]) < name(keys[j])
	})
	return keys
}

func shares(m map[string]*sums) []api.PlatformRevenueShare {
	out := []api.PlatformRevenueShare{}
	for _, k := range ranked(m, func(k string) string { return k }) {
		x := m[k]
		out = append(out, api.PlatformRevenueShare{Key: k, Amount: billing.FormatKurus(x.amount), PreviousAmount: billing.FormatKurus(x.before), Payments: x.payments})
	}
	return out
}

// revenueCurrencies adds the parts up per currency: dollars always, lira
// when any came in or went back in either period.
func revenueCurrencies(rows []db.RevenuePartsRow, refunds []db.RefundedAmountsRow) []api.PlatformRevenueCurrency {
	out := []api.PlatformRevenueCurrency{}
	for _, currency := range []string{billing.USD, billing.TRY} {
		var total sums
		var back, backBefore int64
		var paid api.PlatformMetric
		sources, kinds, companies := map[string]*sums{}, map[string]*sums{}, map[api.TenantRef]*sums{}
		for _, r := range rows {
			if r.Currency != currency {
				continue
			}
			total.add(r)
			addTo(sources, r.Source, r)
			addTo(kinds, r.Kind, r)
			addTo(companies, api.TenantRef{Id: r.TenantID, Name: r.TenantName, Slug: r.TenantSlug}, r)
		}
		for _, r := range refunds {
			if r.Currency == currency {
				back, backBefore = r.Amount, r.Before
			}
		}
		if currency != billing.USD && total == (sums{}) && back == 0 && backBefore == 0 {
			continue
		}
		top := []api.PlatformRevenueCompany{}
		for _, k := range ranked(companies, func(k api.TenantRef) string { return k.Name }) {
			x := companies[k]
			if x.payments > 0 {
				paid.Value++
				if len(top) < topCompanies {
					top = append(top, api.PlatformRevenueCompany{Tenant: k, Amount: billing.FormatKurus(x.amount), PreviousAmount: billing.FormatKurus(x.before), Payments: x.payments})
				}
			}
			if x.paymentsBefore > 0 {
				paid.Previous++
			}
		}
		out = append(out, api.PlatformRevenueCurrency{Currency: api.BillingCurrency(currency),
			Collected: billing.FormatKurus(total.amount), PreviousCollected: billing.FormatKurus(total.before),
			Refunded: billing.FormatKurus(back), PreviousRefunded: billing.FormatKurus(backBefore),
			Payments: api.PlatformMetric{Value: total.payments, Previous: total.paymentsBefore}, Companies: paid,
			Sources: shares(sources), Kinds: shares(kinds), TopCompanies: top})
	}
	return out
}

func addTo[K comparable](m map[K]*sums, key K, r db.RevenuePartsRow) {
	if m[key] == nil {
		m[key] = &sums{}
	}
	m[key].add(r)
}
