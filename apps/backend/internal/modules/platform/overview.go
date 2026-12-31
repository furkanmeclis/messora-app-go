package platform

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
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
	add(api.PlatformAttentionKindWorkspaceDeletions, warning, a.WorkspaceDeletions, nil)
	add(api.PlatformAttentionKindDataRequests, warning, a.DataRequests, known(a.DataRequestDue))
	money(api.PlatformAttentionKindUnmatchedTransfers, warning, a.UnmatchedTransfers, a.UnmatchedCents, a.UnmatchedKurus)
	add(api.PlatformAttentionKindFailedOnboardings, warning, a.FailedOnboardings, nil)
	add(api.PlatformAttentionKindMobileErrors, warning, a.OpenMobileErrors, known(a.LastMobileErrorAt))
	add(api.PlatformAttentionKindFeedbackToRemove, warning, a.FeedbackToRemove, nil)
	add(api.PlatformAttentionKindOpenTickets, info, a.OpenTickets, nil)
	add(api.PlatformAttentionKindPlanRequests, info, a.PlanRequests, nil)
	add(api.PlatformAttentionKindProviderApplications, info, a.ProviderApplications, nil)
	add(api.PlatformAttentionKindPendingInvoices, info, a.PendingInvoices, nil)
	add(api.PlatformAttentionKindTrialsEnding, info, a.TrialsEnding, known(a.NextTrialEnd))
	add(api.PlatformAttentionKindFeedback, info, a.NewFeedback, nil)
	add(api.PlatformAttentionKindFeedbackAnswers, info, a.NewFeedbackAnswers, nil)
	return out
}

// Overview is everything the panel's first page shows at once, for the last
// overviewDays days, as adminID sees it. The page itself reads the parts
// (Attention, Recent, Activity, TopCompanies) so each card loads alone.
func (s *Service) Overview(ctx context.Context, adminID uuid.UUID) (api.PlatformOverview, error) {
	var (
		counts   db.PlatformCountsRow
		waiting  []api.PlatformAttention
		activity api.PlatformActivity
		recent   []api.PlatformRecentEvent
	)
	p := s.lastDays(overviewDays)
	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() (err error) { counts, err = s.q.PlatformCounts(pctx(gctx), tenant.DefaultID); return })
	g.Go(func() (err error) { waiting, err = s.Attention(gctx, adminID); return })
	g.Go(func() (err error) { activity, err = s.activity(gctx, p); return })
	g.Go(func() (err error) { recent, err = s.Recent(gctx); return })
	if err := g.Wait(); err != nil {
		return api.PlatformOverview{}, err
	}
	return api.PlatformOverview{Tenants: counts.Tenants, ActiveTenants: counts.ActiveTenants, SuspendedTenants: counts.SuspendedTenants,
		TrialTenants: counts.TrialTenants, Users: counts.Users, Signups7d: counts.Signups7d, ActiveSupportSessions: counts.ActiveSupportSessions,
		Days: overviewDays, Attention: waiting, Metrics: activity.Metrics, Series: activity.Series, Recent: recent}, nil
}

// Attention is what waits for the team, as adminID sees it.
func (s *Service) Attention(ctx context.Context, adminID uuid.UUID) ([]api.PlatformAttention, error) {
	row, err := s.q.OverviewAttention(pctx(ctx), db.OverviewAttentionParams{Excluded: tenant.DefaultID, AdminID: adminID})
	if err != nil {
		return nil, err
	}
	return attention(row), nil
}

// Recent lists the latest events, the newest first.
func (s *Service) Recent(ctx context.Context) ([]api.PlatformRecentEvent, error) {
	recent, err := s.q.OverviewRecent(pctx(ctx), db.OverviewRecentParams{Excluded: tenant.DefaultID, Lim: recentEvents})
	if err != nil {
		return nil, err
	}
	out := []api.PlatformRecentEvent{}
	for _, r := range recent {
		e := api.PlatformRecentEvent{Kind: api.PlatformRecentEventKind(r.Kind), At: r.At, Title: r.Title, Amount: amount(r.AmountMinor), RefId: r.RefID}
		if e.Amount != nil {
			c := api.BillingCurrency(r.Currency)
			e.Currency = &c
		}
		if r.TenantID != uuid.Nil {
			e.Tenant = &api.TenantRef{Id: r.TenantID, Name: r.TenantName, Slug: r.TenantSlug}
		}
		out = append(out, e)
	}
	return out, nil
}
