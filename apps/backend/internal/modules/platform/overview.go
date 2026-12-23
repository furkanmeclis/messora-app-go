package platform

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	openapi_types "github.com/oapi-codegen/runtime/types"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The admin panel's first page: what waits for the team, how the business
// moves against the days before, and what happened last.

const (
	// overviewDays is the period of the figures, today included.
	overviewDays = 30
	// activityDays is how far back the first count of messages goes.
	activityDays = 90
	recentEvents = 10
)

// istanbul is the zone the platform counts its days in.
var istanbul = func() *time.Location {
	if l, err := time.LoadLocation("Europe/Istanbul"); err == nil {
		return l
	}
	return time.FixedZone("Europe/Istanbul", 3*3600)
}()

// today is the current day as midnight UTC, the way dates are stored.
func (s *Service) today() time.Time {
	t := s.now().In(istanbul)
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

// startOf is the moment a day begins in Istanbul.
func startOf(day time.Time) time.Time {
	return time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, istanbul)
}

func pgDate(t time.Time) pgtype.Date { return pgtype.Date{Time: t, Valid: true} }

// known is nil for the 'epoch' the queries answer for a missing time.
func known(t time.Time) *time.Time {
	if t.Unix() <= 0 {
		return nil
	}
	return &t
}

// firstID is the lowest UUIDv7 a row made at t can have.
func firstID(t time.Time) uuid.UUID {
	ms := t.UnixMilli()
	var id uuid.UUID
	for i := range 6 {
		id[i] = byte(ms >> (40 - 8*i)) //nolint:gosec // one byte of the timestamp at a time
	}
	id[6], id[8] = 0x70, 0x80
	return id
}

// CountActivity counts the companies' messages per day again: yesterday's and
// today's, and everything since the last counted day after a pause. pool is
// the worker's system pool, whose role reads every company's rows.
func (s *Service) CountActivity(ctx context.Context, pool *pgxpool.Pool) (int64, error) {
	ctx = tenant.System(ctx)
	q := db.New(pool)
	last, err := q.ActivityLastDay(ctx)
	if err != nil {
		return 0, err
	}
	from := s.today().AddDate(0, 0, 1-activityDays)
	if l := last.Time.AddDate(0, 0, -1); l.After(from) {
		from = l
	}
	start := startOf(from)
	// An id is made a moment before its row; an hour is plenty.
	return q.RecountActivity(ctx, db.RecountActivityParams{FromID: firstID(start.Add(-time.Hour)), FromTime: start})
}

// amount is an amount in minor units of its currency, nil for none.
func amount(minor int64) *string {
	if minor == 0 {
		return nil
	}
	v := billing.FormatKurus(minor)
	return &v
}

// attention lists what there is, the most urgent first. The admin's own
// tickets come first within their level: critical when one of them is past
// its deadline (it also stays among overdue_tickets), warning otherwise.
func attention(a db.OverviewAttentionRow) []api.PlatformAttention {
	out := []api.PlatformAttention{}
	add := func(kind api.PlatformAttentionKind, level api.PlatformAttentionLevel, n int64, at *time.Time) {
		if n > 0 {
			out = append(out, api.PlatformAttention{Kind: kind, Level: level, Count: n, At: at})
		}
	}
	money := func(kind api.PlatformAttentionKind, level api.PlatformAttentionLevel, n, cents, kurus int64) {
		if n > 0 {
			out = append(out, api.PlatformAttention{Kind: kind, Level: level, Count: n, Amount: amount(cents), AmountTry: amount(kurus)})
		}
	}
	const critical, warning, info = api.PlatformAttentionLevelCritical, api.PlatformAttentionLevelWarning, api.PlatformAttentionLevelInfo
	if a.MyTicketsOverdue > 0 {
		add(api.PlatformAttentionKindMyTickets, critical, a.MyTickets, nil)
	}
	money(api.PlatformAttentionKindFailedCards, critical, a.FailedCards, a.FailedCardsCents, a.FailedCardsKurus)
	add(api.PlatformAttentionKindOverdueTickets, critical, a.OverdueTickets, nil)
	add(api.PlatformAttentionKindErrors, critical, a.OpenErrors, known(a.LastErrorAt))
	add(api.PlatformAttentionKindFailedDataRequests, critical, a.FailedDataRequests, nil)
	if a.MyTicketsOverdue == 0 {
		add(api.PlatformAttentionKindMyTickets, warning, a.MyTickets, nil)
	}
	add(api.PlatformAttentionKindReadOnly, warning, a.ReadOnly, nil)
	add(api.PlatformAttentionKindPastDue, warning, a.PastDue, nil)
	money(api.PlatformAttentionKindOverdueProformas, warning, a.OverdueProformas, a.OverdueCents, a.OverdueKurus)
	add(api.PlatformAttentionKindDataRequests, warning, a.DataRequests, known(a.DataRequestDue))
	money(api.PlatformAttentionKindUnmatchedTransfers, warning, a.UnmatchedTransfers, a.UnmatchedCents, a.UnmatchedKurus)
	add(api.PlatformAttentionKindFailedOnboardings, warning, a.FailedOnboardings, nil)
	add(api.PlatformAttentionKindMobileErrors, warning, a.OpenMobileErrors, known(a.LastMobileErrorAt))
	add(api.PlatformAttentionKindOpenTickets, info, a.OpenTickets, nil)
	add(api.PlatformAttentionKindPlanRequests, info, a.PlanRequests, nil)
	add(api.PlatformAttentionKindProviderApplications, info, a.ProviderApplications, nil)
	add(api.PlatformAttentionKindPendingInvoices, info, a.PendingInvoices, nil)
	add(api.PlatformAttentionKindTrialsEnding, info, a.TrialsEnding, known(a.NextTrialEnd))
	add(api.PlatformAttentionKindFeedback, info, a.NewFeedback, nil)
	return out
}

// Overview is the admin panel's first page, as adminID sees it.
func (s *Service) Overview(ctx context.Context, adminID uuid.UUID) (api.PlatformOverview, error) {
	ctx = pctx(ctx)
	since := s.today().AddDate(0, 0, 1-overviewDays)
	before := since.AddDate(0, 0, -overviewDays)
	var (
		counts    db.PlatformCountsRow
		waiting   db.OverviewAttentionRow
		signups   []db.SignupsByDayRow
		revenue   []db.RevenueByDayRow
		messages  []db.MessagesByDayRow
		companies db.CompaniesWithMessagesRow
		recent    []db.OverviewRecentRow
	)
	g, gctx := errgroup.WithContext(ctx)
	g.SetLimit(3) // a page view does not take the pool's connections
	g.Go(func() (err error) { counts, err = s.q.PlatformCounts(gctx, tenant.DefaultID); return })
	g.Go(func() (err error) { waiting, err = s.q.OverviewAttention(gctx, adminID); return })
	g.Go(func() (err error) { signups, err = s.q.SignupsByDay(gctx, startOf(before)); return })
	g.Go(func() (err error) { revenue, err = s.q.RevenueByDay(gctx, pgDate(before)); return })
	g.Go(func() (err error) { messages, err = s.q.MessagesByDay(gctx, pgDate(before)); return })
	g.Go(func() (err error) {
		companies, err = s.q.CompaniesWithMessages(gctx, db.CompaniesWithMessagesParams{Since: pgDate(since), BeforeSince: pgDate(before)})
		return
	})
	g.Go(func() (err error) { recent, err = s.q.OverviewRecent(gctx, recentEvents); return })
	if err := g.Wait(); err != nil {
		return api.PlatformOverview{}, err
	}

	out := api.PlatformOverview{Tenants: counts.Tenants, ActiveTenants: counts.ActiveTenants, SuspendedTenants: counts.SuspendedTenants,
		TrialTenants: counts.TrialTenants, Users: counts.Users, Signups7d: counts.Signups7d, ActiveSupportSessions: counts.ActiveSupportSessions,
		Days: overviewDays, Attention: attention(waiting), Series: make([]api.PlatformOverviewDay, overviewDays), Recent: []api.PlatformRecentEvent{}}
	dollars, lira := make([]int64, overviewDays), make([]int64, overviewDays)
	for i := range out.Series {
		out.Series[i].Date = openapi_types.Date{Time: since.AddDate(0, 0, i)}
	}
	// index is the day's place in the series; a day of the period before is
	// negative, one outside both is left out.
	index := func(d pgtype.Date) (int, bool) {
		i := int(d.Time.Sub(since).Hours() / 24)
		return i, i >= -overviewDays && i < overviewDays
	}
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
		if i, ok := index(r.Day); ok {
			add(&m.Signups, i, r.Companies)
			if i >= 0 {
				out.Series[i].Signups = r.Companies
			}
		}
	}
	for _, r := range messages {
		if i, ok := index(r.Day); ok {
			add(&m.Messages, i, r.Inbound+r.Outbound)
			add(&m.FailedMessages, i, r.Failed)
			if i >= 0 {
				d := &out.Series[i]
				d.Inbound, d.Outbound, d.Failed = r.Inbound, r.Outbound, r.Failed
			}
		}
	}
	var earned, earnedTry api.PlatformMetric
	for _, r := range revenue {
		if i, ok := index(r.Day); ok {
			add(&earned, i, r.Cents)
			add(&earnedTry, i, r.Kurus)
			if i >= 0 {
				dollars[i], lira[i] = r.Cents, r.Kurus
			}
		}
	}
	m.Revenue, m.PreviousRevenue = billing.FormatKurus(earned.Value), billing.FormatKurus(earned.Previous)
	m.RevenueTry, m.PreviousRevenueTry = billing.FormatKurus(earnedTry.Value), billing.FormatKurus(earnedTry.Previous)
	for i := range out.Series {
		out.Series[i].Revenue, out.Series[i].RevenueTry = billing.FormatKurus(dollars[i]), billing.FormatKurus(lira[i])
	}
	for _, r := range recent {
		e := api.PlatformRecentEvent{Kind: api.PlatformRecentEventKind(r.Kind), At: r.At, Title: r.Title, Amount: amount(r.AmountMinor), RefId: r.RefID}
		if e.Amount != nil {
			c := api.BillingCurrency(r.Currency)
			e.Currency = &c
		}
		if r.TenantID != uuid.Nil {
			e.Tenant = &api.TenantRef{Id: r.TenantID, Name: r.TenantName, Slug: r.TenantSlug}
		}
		out.Recent = append(out.Recent, e)
	}
	return out, nil
}
