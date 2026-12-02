package partners

import (
	"cmp"
	"context"
	"slices"
	"time"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The platform panel's provider report (docs/PARTNERS.md "Usage"): the
// providers are found as the platform role; every figure is read in the
// provider's own transaction (row-level security), with the same queries
// as GET /partner/usage, in UTC days.

// topCustomers is how many customers a provider's report names.
const topCustomers = 10

// providerFigures reads one provider's figures and series in r.
func (s *Service) providerFigures(ctx context.Context, p db.ListPartnerProvidersRow, r usageRange) (api.PlatformPartnerProvider, []api.PartnerUsagePeriod, error) {
	tctx := tenant.WithID(ctx, p.ID)
	out := api.PlatformPartnerProvider{TenantId: p.ID, Name: p.Name, Slug: p.Slug, Status: p.Status, PlanKey: p.PlanKey}
	series, total, err := s.periods(tctx, s.q, r, usageFilter{})
	if err != nil {
		return out, nil, err
	}
	out.Messages, out.Credits, out.MetaCost = total.messages.api(), total.credits.api(), total.cost.api()
	counts, err := s.q.CountPartnerUsageCustomers(tctx, db.CountPartnerUsageCustomersParams{FromAt: r.fromAt, ToAt: r.toAt})
	if err != nil {
		return out, nil, err
	}
	out.CustomersTotal, out.CustomersActive = counts.Total, counts.Active
	last, err := s.q.LastPartnerSend(tctx)
	switch {
	case err == nil:
		out.LastSentAt = &last
	case !noRows(err):
		return out, nil, err
	}
	return out, series, nil
}

// addSeries adds b to a period by period (both cover the same range).
func addSeries(a, b []api.PartnerUsagePeriod) []api.PartnerUsagePeriod {
	if a == nil {
		return slices.Clone(b)
	}
	for i := range a {
		if i < len(b) {
			a[i] = sumPeriod(a[i], b[i])
		}
	}
	return a
}

func sumPeriod(a, b api.PartnerUsagePeriod) api.PartnerUsagePeriod {
	fa, fb := figuresOf(a.Messages, a.Credits, a.MetaCost), figuresOf(b.Messages, b.Credits, b.MetaCost)
	fa.add(fb)
	return api.PartnerUsagePeriod{Period: a.Period, Messages: fa.messages.api(), Credits: fa.credits.api(), MetaCost: fa.cost.api()}
}

// figuresOf reads figures back from their API form.
func figuresOf(m api.PartnerUsageMessages, c api.PartnerUsageCredits, k api.PartnerMetaCost) figures {
	f := figures{messages: messageCounts{m.Total, m.Queued, m.Sent, m.Delivered, m.Read, m.Failed, m.Unknown},
		credits: creditSums{c.Granted, c.Consumed, c.Released, c.Reserved, c.Expired, c.Adjusted, c.Unlimited},
		cost:    metaCost{priced: k.Priced, unpriced: k.Unpriced}}
	for _, a := range k.Amounts {
		if v, err := parseMicros(a.Amount); err == nil {
			if f.cost.amounts == nil {
				f.cost.amounts = map[string]micros{}
			}
			f.cost.amounts[a.Currency] += v
		}
	}
	return f
}

// PlatformReport is every provider's usage in a range (UTC days).
func (s *Service) PlatformReport(ctx context.Context, p api.GetPlatformPartnerReportParams) (api.PlatformPartnerReport, error) {
	var out api.PlatformPartnerReport
	r, err := newUsageRange(p.From, p.To, p.GroupBy, time.UTC, s.now())
	if err != nil {
		return out, err
	}
	providers, err := s.q.ListPartnerProviders(pctx(ctx))
	if err != nil {
		return out, err
	}
	out = api.PlatformPartnerReport{From: openapi_types.Date{Time: r.from}, To: openapi_types.Date{Time: r.to}, GroupBy: api.PartnerUsageGroupBy(r.unit),
		ProvidersTotal: int64(len(providers)), Providers: []api.PlatformPartnerProvider{}}
	var total figures
	for _, pr := range providers {
		row, series, err := s.providerFigures(ctx, pr, r)
		if err != nil {
			return out, err
		}
		out.Providers = append(out.Providers, row)
		out.Periods = addSeries(out.Periods, series)
		total.add(figuresOf(row.Messages, row.Credits, row.MetaCost))
		out.Totals.CustomersTotal += row.CustomersTotal
		out.Totals.CustomersActive += row.CustomersActive
	}
	if out.Periods == nil {
		out.Periods, _ = periodSeries(r, nil, nil, nil)
	}
	out.Totals.Messages, out.Totals.Credits, out.Totals.MetaCost = total.messages.api(), total.credits.api(), total.cost.api()
	slices.SortStableFunc(out.Providers, func(a, b api.PlatformPartnerProvider) int {
		return cmp.Compare(b.Messages.Total, a.Messages.Total)
	})
	return out, nil
}

// PlatformProviderReport is one provider's report: figures, series, top
// customers and failures (UTC days).
func (s *Service) PlatformProviderReport(ctx context.Context, id uuid.UUID, p api.GetPlatformPartnerProviderReportParams) (api.PlatformPartnerProviderReport, error) {
	var out api.PlatformPartnerProviderReport
	r, err := newUsageRange(p.From, p.To, p.GroupBy, time.UTC, s.now())
	if err != nil {
		return out, err
	}
	pr, err := s.q.GetPartnerProvider(pctx(ctx), id)
	if noRows(err) {
		return out, apperr.NotFound("Provider not found")
	}
	if err != nil {
		return out, err
	}
	row, series, err := s.providerFigures(ctx, db.ListPartnerProvidersRow(pr), r)
	if err != nil {
		return out, err
	}
	out = api.PlatformPartnerProviderReport{From: openapi_types.Date{Time: r.from}, To: openapi_types.Date{Time: r.to},
		GroupBy: api.PartnerUsageGroupBy(r.unit), Provider: row, Periods: series, TopCustomers: []api.PartnerUsageCustomer{}}
	out.Failures = []struct {
		Code     string `json:"code"`
		Messages int64  `json:"messages"`
		Title    string `json:"title"`
	}{}
	tctx := tenant.WithID(ctx, id)
	top, err := s.q.TopPartnerCustomers(tctx, db.TopPartnerCustomersParams{FromAt: r.fromAt, ToAt: r.toAt, Lim: topCustomers})
	if err != nil {
		return out, err
	}
	if len(top) > 0 {
		ids := make([]uuid.UUID, len(top))
		for i, t := range top {
			ids[i] = t.CustomerID
		}
		cs, err := s.q.ListPartnerCustomersByID(tctx, ids)
		if err != nil {
			return out, err
		}
		byID := map[uuid.UUID]db.PartnerCustomer{}
		for _, c := range cs {
			byID[c.ID] = c
		}
		ordered := make([]db.PartnerCustomer, 0, len(ids))
		for _, id := range ids {
			if c, ok := byID[id]; ok {
				ordered = append(ordered, c)
			}
		}
		if out.TopCustomers, err = s.customerRows(tctx, s.q, r, ordered); err != nil {
			return out, err
		}
	}
	fails, err := s.q.PartnerUsageFailures(tctx, db.PartnerUsageFailuresParams{FromAt: r.fromAt, ToAt: r.toAt, Lim: topCustomers})
	if err != nil {
		return out, err
	}
	for _, f := range fails {
		out.Failures = append(out.Failures, struct {
			Code     string `json:"code"`
			Messages int64  `json:"messages"`
			Title    string `json:"title"`
		}{Code: f.Code, Messages: f.Messages, Title: f.Title})
	}
	return out, nil
}
