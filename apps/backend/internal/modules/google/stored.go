package google

import (
	"context"
	"errors"
	"slices"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ── Stored figures ─────────────────────────────────────────────────────────
//
// Search Console's and Analytics' figures are stored per day (migration
// 00097), so the pages read the database instead of waiting on Google. The
// worker's tick (every minute, one query per source while nothing is due)
// runs a source when the night has come (00:00 UTC), when the admin asked,
// or while a backfill goes on. A run fetches the last days again (Google
// still changes them), then older days part by part, newest first, until
// Search Console's 16 months or the Analytics property's first day are
// stored. Each part is upserted and its progress written, so a run that
// ends (time, quota, a lost worker) is resumed by the next tick.

// TypeDataTick is the platform job behind the stored figures.
const TypeDataTick = queue.TypeGoogleDataTick

const (
	// Days fetched again by every run: Search Console's figures settle in
	// two to three days, Analytics' within 72 hours.
	searchRefetch    = 5
	analyticsRefetch = 4
	// Days of one part. A search part is one request per grain (and page of
	// 25,000 rows), an Analytics part two batch requests.
	searchChunk    = 14
	analyticsChunk = 31
	// Search Console keeps 16 months.
	searchHistoryMonths = 16
	// Calls a source may make a day for the backfill, well under Google's
	// quotas (Analytics: 200,000 core tokens a day per property, a batch
	// costs about ten). The re-fetch of the last days is never held back.
	searchBudget    = 2000
	analyticsBudget = 500
	// One tick's run ends after syncFor (or syncSpare before its job's
	// deadline); a run that says nothing for syncLost was lost.
	syncFor   = 40 * time.Second
	syncSpare = 10 * time.Second
	syncLost  = 5 * time.Minute
	// A failed run is tried again after syncRetry.
	syncRetry = 30 * time.Minute
	// maxStoredDays is the longest range read from the store.
	maxStoredDays = 20 * 366
)

// analyticsSince is the first day the Analytics Data API has figures of.
var analyticsSince = time.Date(2015, 8, 14, 0, 0, 0, 0, time.UTC)

// coverage is what a source has stored: the days oldest to newest without
// a gap, and how far the backfill goes (nil: until a part without data).
type coverage struct {
	oldest, newest *time.Time
	backfillTo     *time.Time
	done           bool
}

type partKind int

const (
	partRecent partKind = iota
	partBackfill
)

// part is the days one step of a run fetches.
type part struct {
	span
	kind partKind
}

// next is the run's next part: while the last days are due, those from the
// day after the newest stored one (a catch-up after a pause, chunk by chunk)
// or refetch days before last, whichever is earlier; then the backfill
// before the oldest stored day. ok is false when nothing is left.
func (c coverage) next(last time.Time, refetch, chunk int, recentDue bool) (p part, ok bool) {
	if recentDue {
		from := last.AddDate(0, 0, 1-refetch)
		if c.newest != nil && c.newest.AddDate(0, 0, 1).Before(from) {
			from = c.newest.AddDate(0, 0, 1)
		}
		if c.backfillTo != nil && from.Before(*c.backfillTo) {
			from = *c.backfillTo
		}
		if from.After(last) {
			return p, false
		}
		to := from.AddDate(0, 0, max(chunk, refetch)-1)
		if to.After(last) {
			to = last
		}
		return part{span{from, to}, partRecent}, true
	}
	if c.done || c.oldest == nil {
		return p, false
	}
	to := c.oldest.AddDate(0, 0, -1)
	from := to.AddDate(0, 0, 1-chunk)
	if c.backfillTo != nil {
		if to.Before(*c.backfillTo) {
			return p, false
		}
		if from.Before(*c.backfillTo) {
			from = *c.backfillTo
		}
	}
	return part{span{from, to}, partBackfill}, true
}

// apply notes a stored part.
func (c *coverage) apply(p part) {
	if c.oldest == nil || p.from.Before(*c.oldest) {
		c.oldest = ptr(p.from)
	}
	if c.newest == nil || p.to.After(*c.newest) {
		c.newest = ptr(p.to)
	}
	if c.backfillTo != nil && !c.oldest.After(*c.backfillTo) {
		c.done = true
	}
}

// covers reports whether the store answers for r: its days are stored, or
// the backfill is done and the days before simply have no figures.
func (c coverage) covers(r span) bool {
	return c.newest != nil && c.oldest != nil && (c.done || !r.from.Before(*c.oldest))
}

// nextNight is the next 00:00 UTC after t.
func nextNight(t time.Time) time.Time {
	return day(t.UTC()).AddDate(0, 0, 1)
}

// nextQuotaDay is when Google's quota day (Pacific time) after t begins.
func nextQuotaDay(t time.Time) time.Time {
	p := t.In(pacific)
	return time.Date(p.Year(), p.Month(), p.Day()+1, 0, 0, 0, 0, pacific).UTC()
}

func earliest(a, b time.Time) time.Time {
	if b.Before(a) {
		return b
	}
	return a
}

func latest(a, b time.Time) time.Time {
	if b.After(a) {
		return b
	}
	return a
}

func pgDate(t *time.Time) pgtype.Date {
	if t == nil {
		return pgtype.Date{}
	}
	return pgtype.Date{Time: *t, Valid: true}
}

func fromPg(d pgtype.Date) *time.Time {
	if !d.Valid {
		return nil
	}
	return ptr(day(d.Time))
}

func apiDate(t *time.Time) *openapi_types.Date {
	if t == nil {
		return nil
	}
	return ptr(date(*t))
}

func coverageOf(st db.GoogleSyncState) coverage {
	return coverage{oldest: fromPg(st.OldestDay), newest: fromPg(st.NewestDay), backfillTo: fromPg(st.BackfillTo), done: st.BackfillDone}
}

// runState is a source's state while it runs.
type runState struct {
	cov            coverage
	incompleteFrom *time.Time
	timeZone       string
	keyEvents      []string
	thresholded    bool
}

// source is one of the stored sources with what differs between them.
type source struct {
	svc       api.PlatformGoogleService
	property  string
	refetch   int
	chunk     int
	budget    int64
	backfillT func(ctx context.Context, rs *runState, last time.Time) // sets how far the backfill goes, on the first run
	lastDay   func(rs *runState) time.Time                            // the newest day worth fetching
	fetch     func(ctx context.Context, p part, rs *runState, take func(context.Context) error) (rows int, err error)
}

// SyncResult is what a tick did for one source.
type SyncResult struct {
	Service            api.PlatformGoogleService
	Parts, Rows, Calls int
}

// DataTick runs the due syncs of the connected sources.
func (s *Service) DataTick(ctx context.Context) ([]SyncResult, error) {
	ctx = tenant.Platform(ctx)
	var (
		mu   sync.Mutex
		out  []SyncResult
		errs []error
		wg   sync.WaitGroup
	)
	for _, svc := range []api.PlatformGoogleService{api.SearchConsole, api.Analytics} {
		cl, c, err := s.connect(ctx, svc)
		if err != nil {
			if _, ok := apperr.As(err); ok {
				continue // not connected
			}
			return nil, err
		}
		src := s.sourceFor(cl, c, svc)
		wg.Go(func() {
			res, ran, err := s.syncSource(ctx, src, c)
			mu.Lock()
			defer mu.Unlock()
			if ran {
				out = append(out, res)
			}
			errs = append(errs, err)
		})
	}
	wg.Wait()
	return out, errors.Join(errs...)
}

var errBudgetSpent = errors.New("google: the day's calls for the backfill are used up")

// syncSource runs one source if it is due.
func (s *Service) syncSource(ctx context.Context, src source, c connection) (res SyncResult, ran bool, err error) {
	res.Service = src.svc
	key := db.GetGoogleSyncStateParams{Source: string(src.svc), Property: src.property}
	if err := s.q.EnsureGoogleSyncState(ctx, db.EnsureGoogleSyncStateParams(key)); err != nil {
		return res, false, err
	}
	now := s.now()
	st, err := s.q.ClaimGoogleSync(ctx, db.ClaimGoogleSyncParams{Now: now, Source: key.Source, Property: key.Property, Stale: now.Add(-syncLost)})
	if errors.Is(err, pgx.ErrNoRows) {
		return res, false, nil
	}
	if err != nil {
		return res, false, err
	}
	stop := time.Now().Add(syncFor)
	if d, ok := ctx.Deadline(); ok && d.Add(-syncSpare).Before(stop) {
		stop = d.Add(-syncSpare)
	}
	rs := runState{cov: coverageOf(st), incompleteFrom: fromPg(st.IncompleteFrom), timeZone: st.TimeZone, keyEvents: st.KeyEvents, thresholded: st.Thresholded}
	if rs.keyEvents == nil {
		rs.keyEvents = []string{} // NOT NULL
	}
	recentDue := st.RequestedAt != nil || !st.NextRunAt.After(now)
	succeeded := false
	last := src.lastDay(&rs)
	if rs.cov.newest == nil && rs.cov.backfillTo == nil {
		src.backfillT(ctx, &rs, last)
		last = src.lastDay(&rs) // in the time zone it may have found
	}
	backfilling := false
	take := func(ctx context.Context) error {
		res.Calls++
		limit := int64(1 << 40) // the last days are never held back
		if backfilling {
			limit = src.budget
		}
		_, err := s.q.TakeGoogleSyncCalls(ctx, db.TakeGoogleSyncCallsParams{Day: quotaDay(s.now()), Calls: 1, Source: key.Source,
			Property: key.Property, MaxUsed: limit})
		if errors.Is(err, pgx.ErrNoRows) {
			res.Calls--
			return errBudgetSpent
		}
		return err
	}
	var runErr error
	for {
		p, ok := rs.cov.next(last, src.refetch, src.chunk, recentDue)
		if !ok {
			if recentDue {
				recentDue, succeeded = false, true
				continue
			}
			break
		}
		if time.Now().After(stop) {
			break
		}
		backfilling = p.kind == partBackfill
		n, err := src.fetch(ctx, p, &rs, take)
		if err != nil {
			runErr = err
			break
		}
		rs.cov.apply(p)
		res.Parts++
		res.Rows += n
		if err := s.q.SaveGoogleSyncProgress(ctx, db.SaveGoogleSyncProgressParams{OldestDay: pgDate(rs.cov.oldest), NewestDay: pgDate(rs.cov.newest),
			BackfillTo: pgDate(rs.cov.backfillTo), BackfillDone: rs.cov.done, IncompleteFrom: pgDate(rs.incompleteFrom), TimeZone: clip(rs.timeZone, 100),
			KeyEvents: rs.keyEvents, Thresholded: rs.thresholded, Rows: int64(n), Source: key.Source, Property: key.Property}); err != nil {
			runErr = err
			break
		}
		if p.kind == partRecent && !p.to.Before(last) {
			recentDue, succeeded = false, true
		}
	}
	next, msg := st.NextRunAt, ""
	if succeeded {
		next = nextNight(now)
		s.forget("analytics-tail:")
	}
	left := recentDue || (!rs.cov.done && rs.cov.oldest != nil)
	more := false
	switch {
	case errors.Is(runErr, errBudgetSpent):
		runErr = nil
		if q := nextQuotaDay(now); q.Before(next) {
			next = q
		}
	case runErr != nil && ctx.Err() != nil:
		// Out of time or the worker stops: what is stored stays, the next
		// tick goes on.
		runErr, more = nil, left
		if recentDue {
			next = now
		}
	case runErr != nil:
		msg = runErr.Error()
		if e, ok := apperr.As(s.fail(ctx, runErr, c)); ok {
			msg, runErr = e.Message, nil // shown on the page; tried again later
		}
		if r := s.now().Add(syncRetry); r.Before(next) || recentDue {
			next = r
		}
	default:
		more = left
		if recentDue { // the run's time was up
			next = now
		}
	}
	err = s.q.FinishGoogleSync(context.WithoutCancel(ctx), db.FinishGoogleSyncParams{Now: s.now(), NextRunAt: next, More: more,
		LastError: clip(msg, 1000), Succeeded: succeeded, Source: key.Source, Property: key.Property})
	return res, true, errors.Join(runErr, err)
}

// sourceFor describes a connected source.
func (s *Service) sourceFor(cl *googleapi.Client, c connection, svc api.PlatformGoogleService) source {
	if svc == api.SearchConsole {
		site := c.site.v
		return source{svc: svc, property: site, refetch: searchRefetch, chunk: searchChunk, budget: searchBudget,
			// Google's day is Pacific; today's fresh figures are taken too.
			lastDay: func(*runState) time.Time { return day(s.now().In(pacific)) },
			backfillT: func(_ context.Context, rs *runState, last time.Time) {
				rs.cov.backfillTo = ptr(last.AddDate(0, -searchHistoryMonths, 0))
			},
			fetch: func(ctx context.Context, p part, rs *runState, take func(context.Context) error) (int, error) {
				return s.syncSearch(ctx, cl, site, p, rs, take)
			}}
	}
	property := c.property.v
	return source{svc: svc, property: property, refetch: analyticsRefetch, chunk: analyticsChunk, budget: analyticsBudget,
		// Yesterday in the property's time zone; today stays live.
		lastDay: func(rs *runState) time.Time { return day(s.now().In(zoneOf(rs.timeZone))).AddDate(0, 0, -1) },
		backfillT: func(ctx context.Context, rs *runState, _ time.Time) {
			// The property's first day, when the Admin API tells it;
			// otherwise the backfill ends at the first part without data.
			p, err := cl.Property(ctx, property)
			if err != nil {
				s.o.Logger.InfoContext(ctx, "google: the property's creation is unknown", "err", err)
				return
			}
			if p.TimeZone != "" {
				rs.timeZone = p.TimeZone
			}
			if p.CreateTime != nil {
				first := day(p.CreateTime.In(zoneOf(rs.timeZone)))
				if first.Before(analyticsSince) {
					first = analyticsSince
				}
				rs.cov.backfillTo = &first
			}
		},
		fetch: func(ctx context.Context, p part, rs *runState, take func(context.Context) error) (int, error) {
			return s.syncAnalytics(ctx, cl, property, p, rs, take)
		}}
}

// zoneOf loads a property's time zone; Istanbul when unknown.
func zoneOf(name string) *time.Location {
	if name == "" {
		return istanbul
	}
	if l, err := time.LoadLocation(name); err == nil {
		return l
	}
	return istanbul
}

// storeBatch is how many rows go in one statement.
const storeBatch = 5000

// syncSearch fetches and stores every grain of a part.
func (s *Service) syncSearch(ctx context.Context, cl *googleapi.Client, site string, p part, rs *runState, take func(context.Context) error) (int, error) {
	at := s.now().UTC()
	total := 0
	for _, g := range searchGrains {
		rows, incomplete, err := fetchSearchGrain(ctx, cl, site, g, p.span, take)
		if err != nil {
			return total, err
		}
		if g.key == "date" && p.kind == partRecent {
			rs.incompleteFrom = nil
			if d, err := time.Parse(dateLayout, incomplete); err == nil {
				rs.incompleteFrom = &d
			}
		}
		facts := searchFacts(g, rows)
		if err := s.storeSearch(ctx, site, g.key, p.span, facts, at); err != nil {
			return total, err
		}
		total += len(facts)
	}
	return total, nil
}

func (s *Service) storeSearch(ctx context.Context, site, grain string, r span, facts []searchFact, at time.Time) error {
	return s.tx(ctx, func(q *db.Queries) error {
		for batch := range slices.Chunk(facts, storeBatch) {
			arg := db.UpsertGoogleSearchRowsParams{Site: site, Grain: grain, SyncedAt: at}
			for _, f := range batch {
				arg.Days = append(arg.Days, pgDate(&f.day))
				arg.Queries, arg.Pages = append(arg.Queries, f.query), append(arg.Pages, f.page)
				arg.Countries, arg.Devices = append(arg.Countries, f.country), append(arg.Devices, f.device)
				arg.Clicks, arg.Impressions = append(arg.Clicks, f.clicks), append(arg.Impressions, f.impressions)
				arg.PositionSums = append(arg.PositionSums, f.posSum)
			}
			if err := q.UpsertGoogleSearchRows(ctx, arg); err != nil {
				return err
			}
		}
		_, err := q.DeleteStaleGoogleSearchRows(ctx, db.DeleteStaleGoogleSearchRowsParams{Site: site, Grain: grain,
			FromDay: pgDate(&r.from), ToDay: pgDate(&r.to), SyncedAt: at})
		return err
	})
}

// syncAnalytics fetches and stores every report of a part.
func (s *Service) syncAnalytics(ctx context.Context, cl *googleapi.Client, property string, p part, rs *runState, take func(context.Context) error) (int, error) {
	at := s.now().UTC()
	got, err := fetchAnalytics(ctx, cl, property, p.span, take)
	if err != nil {
		return 0, err
	}
	if got.timeZone != "" {
		rs.timeZone = got.timeZone
	}
	if p.kind == partRecent {
		rs.thresholded = got.thresholded
		// Analytics may change a day for 72 hours.
		rs.incompleteFrom = ptr(p.to.AddDate(0, 0, -2))
		if names, err := cl.KeyEvents(ctx, property); err == nil {
			rs.keyEvents = names
		}
	}
	if p.kind == partBackfill && rs.cov.backfillTo == nil && len(got.rows["totals"]) == 0 {
		// Without the property's first day: the backfill ends here.
		rs.cov.done = true
	}
	total := 0
	err = s.tx(ctx, func(q *db.Queries) error {
		for _, rep := range gaReports {
			facts := got.rows[rep.key]
			for batch := range slices.Chunk(facts, storeBatch) {
				arg := db.UpsertGoogleAnalyticsRowsParams{Property: property, Report: rep.key, SyncedAt: at}
				for _, f := range batch {
					arg.Days, arg.Names = append(arg.Days, pgDate(&f.day)), append(arg.Names, f.name)
					arg.Users, arg.NewUsers = append(arg.Users, f.users), append(arg.NewUsers, f.newUsers)
					arg.Sessions, arg.EngagedSessions = append(arg.Sessions, f.sessions), append(arg.EngagedSessions, f.engaged)
					arg.Views, arg.EventCounts = append(arg.Views, f.views), append(arg.EventCounts, f.events)
					arg.KeyEvents, arg.SessionSeconds = append(arg.KeyEvents, f.keyEvents), append(arg.SessionSeconds, f.seconds)
				}
				if err := q.UpsertGoogleAnalyticsRows(ctx, arg); err != nil {
					return err
				}
			}
			if _, err := q.DeleteStaleGoogleAnalyticsRows(ctx, db.DeleteStaleGoogleAnalyticsRowsParams{Property: property, Report: rep.key,
				FromDay: pgDate(&p.from), ToDay: pgDate(&p.to), SyncedAt: at}); err != nil {
				return err
			}
			total += len(facts)
		}
		return nil
	})
	return total, err
}

// ── State and the admin's request ──────────────────────────────────────────

func (s *Service) syncState(ctx context.Context, svc api.PlatformGoogleService, property string) (db.GoogleSyncState, bool, error) {
	st, err := s.q.GetGoogleSyncState(tenant.Platform(ctx), db.GetGoogleSyncStateParams{Source: string(svc), Property: property})
	if errors.Is(err, pgx.ErrNoRows) {
		return st, false, nil
	}
	return st, err == nil, err
}

func (s *Service) syncView(svc api.PlatformGoogleService, property string, st db.GoogleSyncState, found bool) api.PlatformGoogleSyncSource {
	out := api.PlatformGoogleSyncSource{Service: svc, Property: property, State: api.PlatformGoogleSyncSourceStateQueued}
	if !found {
		return out
	}
	now := s.now()
	switch {
	case st.StartedAt != nil && now.Sub(*st.StartedAt) < syncLost:
		out.State = api.PlatformGoogleSyncSourceStateRunning
	case st.RequestedAt != nil || st.FinishedAt == nil || !st.NextRunAt.After(now):
	case st.More || !st.BackfillDone:
		out.State = api.PlatformGoogleSyncSourceStateBackfilling
	default:
		out.State = api.PlatformGoogleSyncSourceStateIdle
	}
	out.LastSuccessAt, out.FinishedAt, out.NextRunAt = st.LastSuccessAt, st.FinishedAt, ptr(st.NextRunAt)
	out.OldestDay, out.NewestDay, out.BackfillTo = apiDate(fromPg(st.OldestDay)), apiDate(fromPg(st.NewestDay)), apiDate(fromPg(st.BackfillTo))
	out.BackfillDone, out.Error, out.RowsStored = st.BackfillDone, opt(st.LastError), st.RowsStored
	if st.CallsDay == quotaDay(now) {
		out.CallsUsed = st.CallsUsed
	}
	return out
}

// storedServices are the sources that are stored.
var storedServices = []api.PlatformGoogleService{api.Analytics, api.SearchConsole}

// SyncStatus is the state of the connected sources' stored figures.
func (s *Service) SyncStatus(ctx context.Context) (api.PlatformGoogleSync, error) {
	c, err := s.connection(ctx)
	if err != nil {
		return api.PlatformGoogleSync{}, err
	}
	out := api.PlatformGoogleSync{Sources: []api.PlatformGoogleSyncSource{}}
	for _, svc := range storedServices {
		if !c.configured(svc) {
			continue
		}
		property := c.propertyOf(svc)
		st, found, err := s.syncState(ctx, svc, property)
		if err != nil {
			return out, err
		}
		out.Sources = append(out.Sources, s.syncView(svc, property, st, found))
	}
	return out, nil
}

func (c connection) propertyOf(svc api.PlatformGoogleService) string {
	if svc == api.SearchConsole {
		return c.site.v
	}
	return c.property.v
}

// RequestSync asks the worker to sync every connected source now.
func (s *Service) RequestSync(ctx context.Context) (api.PlatformGoogleSync, error) {
	c, err := s.connection(ctx)
	if err != nil {
		return api.PlatformGoogleSync{}, err
	}
	pctx := tenant.Platform(ctx)
	var asked []string
	err = s.tx(pctx, func(q *db.Queries) error {
		for _, svc := range storedServices {
			if !c.configured(svc) {
				continue
			}
			key := db.EnsureGoogleSyncStateParams{Source: string(svc), Property: c.propertyOf(svc)}
			if err := q.EnsureGoogleSyncState(pctx, key); err != nil {
				return err
			}
			if err := q.RequestGoogleSync(pctx, db.RequestGoogleSyncParams{Now: s.now(), Source: key.Source, Property: key.Property}); err != nil {
				return err
			}
			asked = append(asked, key.Source+" "+key.Property)
		}
		if len(asked) == 0 {
			return errNotConfigured
		}
		return audit.Record(pctx, q, audit.Entry{Action: "platform.google_sync_request", EntityType: "google", Changes: map[string]any{"sources": asked}})
	})
	if err != nil {
		return api.PlatformGoogleSync{}, err
	}
	return s.SyncStatus(ctx)
}
