package google

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ── Index status ───────────────────────────────────────────────────────────
//
// The worker's tick (every minute, one query while nothing is due) starts a
// run when the admin asked for one or the hour is over: it reads the
// sitemaps, keeps one row per listed page and inspects the pages whose last
// inspection is old, oldest first, within the daily quota. The page in the
// admin panel reads the rows only.

// TypeIndexTick is the platform job behind the index status.
const TypeIndexTick = queue.TypeGoogleIndexTick

// Google allows 2,000 inspections a day per property. The hourly runs leave
// a part of them to the admin's own requests.
const (
	quotaLimit     = 2000
	quotaRequested = 1900
	quotaHourly    = 1500
)

const (
	indexEvery = time.Hour
	// A page is inspected again after a day, on request after an hour.
	staleAfter          = 24 * time.Hour
	staleAfterRequested = time.Hour
	// One run ends after runFor, or runSpare before its job's deadline (the
	// scheduler gives a job its period, a minute): the next tick goes on.
	// Google takes 5 to 10 seconds for an inspection. A run that says
	// nothing for runLost was lost with its worker.
	runFor   = 10 * time.Minute
	runSpare = 15 * time.Second
	runLost  = 15 * time.Minute

	inspectAtOnce   = 8
	inspectPerBatch = 100

	maxSitemapBytes = 10 << 20
	maxSitemaps     = 50
	maxPages        = 5000
)

// quotaDay is the day Google's quota counts in.
func quotaDay(now time.Time) pgtype.Date {
	return pgtype.Date{Time: day(now.In(pacific)), Valid: true}
}

// fetcher reads a sitemap through the SSRF-safe client.
func fetcher(c *safehttp.Client) func(context.Context, string) ([]byte, error) {
	return func(ctx context.Context, address string) ([]byte, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
		if err != nil {
			return nil, err
		}
		res, err := c.Do(req)
		if err != nil {
			return nil, err
		}
		if res.StatusCode != http.StatusOK {
			return nil, fmt.Errorf("the website answered %d", res.StatusCode)
		}
		if res.Truncated {
			return nil, errors.New("the sitemap is too large")
		}
		return res.Body, nil
	}
}

// parseSitemap reads a sitemap or a sitemap index (also gzipped).
func parseSitemap(raw []byte) (pages, sitemaps []string, err error) {
	if bytes.HasPrefix(raw, []byte{0x1f, 0x8b}) {
		z, err := gzip.NewReader(bytes.NewReader(raw))
		if err != nil {
			return nil, nil, err
		}
		if raw, err = io.ReadAll(io.LimitReader(z, 5*maxSitemapBytes)); err != nil {
			return nil, nil, err
		}
	}
	var doc struct {
		XMLName xml.Name
		URLs    []struct {
			Loc string `xml:"loc"`
		} `xml:"url"`
		Sitemaps []struct {
			Loc string `xml:"loc"`
		} `xml:"sitemap"`
	}
	if err := xml.Unmarshal(raw, &doc); err != nil {
		return nil, nil, err
	}
	if n := doc.XMLName.Local; n != "urlset" && n != "sitemapindex" {
		return nil, nil, errors.New("not a sitemap")
	}
	for _, u := range doc.URLs {
		pages = append(pages, strings.TrimSpace(u.Loc))
	}
	for _, m := range doc.Sitemaps {
		sitemaps = append(sitemaps, strings.TrimSpace(m.Loc))
	}
	return pages, sitemaps, nil
}

// sitemapPages lists the property's pages from its sitemaps: the submitted
// ones, or the usual address while there is none. complete is false when a
// sitemap could not be read.
func (s *Service) sitemapPages(ctx context.Context, cl *googleapi.Client, site string) (pages []string, complete bool, err error) {
	list, err := cl.Sitemaps(ctx, site)
	if err != nil {
		return nil, false, err
	}
	var todo []string
	for _, m := range list {
		todo = append(todo, m.Path)
	}
	if len(todo) == 0 {
		todo = []string{suggestedSitemap(site)}
	}
	s.mu.Lock()
	fetch := s.o.Fetch
	s.mu.Unlock()
	seen, done := map[string]bool{}, map[string]bool{}
	complete = true
	var last error
	for len(todo) > 0 {
		address := todo[0]
		todo = todo[1:]
		if done[address] || !inSite(site, address) {
			continue
		}
		if len(done) >= maxSitemaps {
			complete = false
			break
		}
		done[address] = true
		raw, err := fetch(ctx, address)
		var locs, more []string
		if err == nil {
			locs, more, err = parseSitemap(raw)
		}
		if err != nil {
			complete, last = false, fmt.Errorf("%s: %w", address, err)
			continue
		}
		todo = append(todo, more...)
		for _, u := range locs {
			if seen[u] || len(u) > 2000 || !inSite(site, u) {
				continue
			}
			if len(pages) >= maxPages {
				return pages, false, nil
			}
			seen[u] = true
			pages = append(pages, u)
		}
	}
	if len(pages) == 0 && last != nil {
		return nil, false, &sitemapError{last}
	}
	return pages, complete, nil
}

type sitemapError struct{ err error }

func (e *sitemapError) Error() string { return "The sitemap could not be read: " + e.err.Error() }

// IndexResult is what a tick did.
type IndexResult struct {
	Ran              bool
	Pages, Inspected int
}

// IndexTick runs a due refresh of the index status.
func (s *Service) IndexTick(ctx context.Context) (IndexResult, error) {
	var res IndexResult
	ctx = tenant.Platform(ctx)
	cl, c, err := s.connect(ctx, api.SearchConsole)
	if err != nil {
		if _, ok := apperr.As(err); ok {
			return res, nil // not connected
		}
		return res, err
	}
	site, now := c.site.v, s.now()
	if err := s.q.EnsureGoogleIndexState(ctx, site); err != nil {
		return res, err
	}
	run, err := s.q.ClaimGoogleIndexRun(ctx, db.ClaimGoogleIndexRunParams{Now: now, Site: site, Stale: now.Add(-runLost)})
	if errors.Is(err, pgx.ErrNoRows) {
		return res, nil
	}
	if err != nil {
		return res, err
	}
	res.Ran = true
	more, runErr := s.refreshIndex(ctx, cl, site, run.RequestedAt != nil, &res)
	if runErr != nil && ctx.Err() != nil {
		// Out of time or the worker stops: what is stored stays.
		more, runErr = true, nil
	}
	next, msg := s.now().Add(indexEvery), ""
	if more {
		next = s.now()
	}
	if runErr != nil {
		msg = runErr.Error()
		var se *sitemapError
		if e, ok := apperr.As(s.fail(ctx, runErr, c)); ok {
			msg, runErr = e.Message, nil // shown on the page; the next run tries again
		} else if errors.As(runErr, &se) {
			runErr = nil
		}
	}
	err = s.q.FinishGoogleIndexRun(context.WithoutCancel(ctx), db.FinishGoogleIndexRunParams{Now: s.now(), NextRunAt: next, LastError: clip(msg, 1000), More: more, Site: site})
	return res, errors.Join(runErr, err)
}

// refreshIndex reads the sitemaps and inspects the pages that are due; more
// says that some are left for the next run.
func (s *Service) refreshIndex(ctx context.Context, cl *googleapi.Client, site string, requested bool, res *IndexResult) (more bool, err error) {
	start := s.now()
	stop := time.Now().Add(runFor)
	if d, ok := ctx.Deadline(); ok && d.Add(-runSpare).Before(stop) {
		stop = d.Add(-runSpare)
	}
	pages, complete, err := s.sitemapPages(ctx, cl, site)
	if err != nil {
		return false, err
	}
	res.Pages = len(pages)
	if err := s.q.UpsertGooglePages(ctx, db.UpsertGooglePagesParams{Site: site, Now: start, Urls: pages}); err != nil {
		return false, err
	}
	if complete {
		if _, err := s.q.DeleteUnlistedGooglePages(ctx, db.DeleteUnlistedGooglePagesParams{Site: site, Before: start}); err != nil {
			return false, err
		}
	}
	quota, stale := int64(quotaHourly), staleAfter
	if requested {
		quota, stale = quotaRequested, staleAfterRequested
	}
	before := start.Add(-stale)
	for {
		due, err := s.q.ListGooglePagesDue(ctx, db.ListGooglePagesDueParams{Site: site, Before: before, Lim: inspectPerBatch})
		if err != nil || len(due) == 0 {
			return false, err
		}
		var mu sync.Mutex
		spent, late := false, false
		g, gctx := errgroup.WithContext(ctx)
		g.SetLimit(inspectAtOnce)
		for _, page := range due {
			g.Go(func() error {
				if gctx.Err() != nil {
					return gctx.Err()
				}
				if time.Now().After(stop) {
					mu.Lock()
					defer mu.Unlock()
					late = true
					return nil
				}
				_, err := s.inspect(gctx, cl, site, page, quota)
				mu.Lock()
				defer mu.Unlock()
				switch {
				case errors.Is(err, errQuotaSpent):
					spent = true
					return nil
				case googleapi.IsKind(err, googleapi.KindInvalid), googleapi.IsKind(err, googleapi.KindUnavailable):
					return nil // stored with the page; the others go on
				case err == nil:
					res.Inspected++
				}
				return err
			})
		}
		if err := g.Wait(); err != nil {
			return false, err
		}
		if spent || late {
			return !spent, nil
		}
	}
}

var errQuotaSpent = apperr.RateLimited("GOOGLE_QUOTA", "Today's inspections are used up. Google allows more tomorrow.", 0)

// inspect asks for one page's status and stores the answer, or why there
// is none.
func (s *Service) inspect(ctx context.Context, cl *googleapi.Client, site, page string, quota int64) (db.GoogleUrlInspection, error) {
	if _, err := s.q.TakeGoogleInspection(ctx, db.TakeGoogleInspectionParams{Day: quotaDay(s.now()), Site: site, MaxUsed: quota}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return db.GoogleUrlInspection{}, errQuotaSpent
		}
		return db.GoogleUrlInspection{}, err
	}
	st, err := cl.InspectURL(ctx, site, page)
	if err != nil {
		// A page's own failure is noted on it; one of the connection
		// (access, quota) stops the run and is shown once.
		if googleapi.IsKind(err, googleapi.KindInvalid) || (googleapi.IsKind(err, googleapi.KindUnavailable) && ctx.Err() == nil) {
			var g *googleapi.Error
			errors.As(err, &g)
			if serr := s.q.SaveGoogleInspectionError(ctx, db.SaveGoogleInspectionErrorParams{Now: s.now(), Error: clip(g.Message, 1000), Site: site, Url: page}); serr != nil {
				return db.GoogleUrlInspection{}, serr
			}
		}
		return db.GoogleUrlInspection{}, err
	}
	return s.q.SaveGoogleInspection(ctx, db.SaveGoogleInspectionParams{Now: s.now(), Verdict: clip(st.Verdict, 100), Coverage: clip(st.CoverageState, 300),
		Robots: clip(st.RobotsTxtState, 100), Indexing: clip(st.IndexingState, 100), FetchState: clip(st.PageFetchState, 100),
		GoogleCanonical: clip(st.GoogleCanonical, 2000), UserCanonical: clip(st.UserCanonical, 2000), Link: clip(st.Link, 3000),
		LastCrawledAt: st.LastCrawlTime, Site: site, Url: page})
}

// pageStatus sums up Google's verdict. NEUTRAL is a page Google knows or not
// but leaves out (also on purpose, e.g. a redirect); FAIL an error.
func pageStatus(r db.GoogleUrlInspection) api.PlatformGoogleIndexPageStatus {
	switch {
	case r.InspectedAt == nil:
		return api.PlatformGoogleIndexPageStatusWaiting
	case r.Verdict == "PASS" || r.Verdict == "PARTIAL":
		return api.PlatformGoogleIndexPageStatusIndexed
	case r.Verdict == "FAIL":
		return api.PlatformGoogleIndexPageStatusProblem
	}
	return api.PlatformGoogleIndexPageStatusNotIndexed
}

// known drops Google's "unspecified" placeholders.
func known(v string) *string {
	if strings.HasSuffix(v, "_UNSPECIFIED") {
		return nil
	}
	return opt(v)
}

func pageView(r db.GoogleUrlInspection) api.PlatformGoogleIndexPage {
	return api.PlatformGoogleIndexPage{Url: r.Url, Status: pageStatus(r), Coverage: opt(r.Coverage), Robots: known(r.Robots), Indexing: known(r.Indexing),
		Fetch: known(r.FetchState), GoogleCanonical: opt(r.GoogleCanonical), UserCanonical: opt(r.UserCanonical), Link: opt(r.Link),
		LastCrawledAt: r.LastCrawledAt, InspectedAt: r.InspectedAt, Error: opt(r.Error)}
}

// Index is the stored index status.
func (s *Service) Index(ctx context.Context) (api.PlatformGoogleIndex, error) {
	_, c, err := s.connect(ctx, api.SearchConsole)
	if err != nil {
		return api.PlatformGoogleIndex{}, err
	}
	ctx = tenant.Platform(ctx)
	out := api.PlatformGoogleIndex{Site: c.site.v, Pages: []api.PlatformGoogleIndexPage{}, State: api.PlatformGoogleIndexStateQueued, QuotaLimit: quotaLimit}
	st, err := s.q.GetGoogleIndexState(ctx, c.site.v)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil // the worker's next tick starts the first run
	}
	if err != nil {
		return out, err
	}
	now := s.now()
	switch {
	case st.StartedAt != nil && now.Sub(*st.StartedAt) < runLost:
		out.State = api.PlatformGoogleIndexStateRunning
	case st.FinishedAt != nil && !st.NextRunAt.After(now) && now.Sub(*st.FinishedAt) < 2*time.Minute:
		// Between two parts of a longer run.
		out.State = api.PlatformGoogleIndexStateRunning
	case st.RequestedAt != nil || st.FinishedAt == nil:
	default:
		out.State = api.PlatformGoogleIndexStateIdle
	}
	out.FinishedAt, out.Error = st.FinishedAt, opt(st.LastError)
	if st.QuotaDay == quotaDay(now) {
		out.QuotaUsed = st.QuotaUsed
	}
	rows, err := s.q.ListGooglePages(ctx, c.site.v)
	if err != nil {
		return out, err
	}
	for _, r := range rows {
		p := pageView(r)
		out.Pages = append(out.Pages, p)
		out.Counts.Total++
		switch p.Status {
		case api.PlatformGoogleIndexPageStatusIndexed:
			out.Counts.Indexed++
		case api.PlatformGoogleIndexPageStatusProblem:
			out.Counts.Problem++
		case api.PlatformGoogleIndexPageStatusWaiting:
			out.Counts.Waiting++
		default:
			out.Counts.NotIndexed++
		}
	}
	return out, nil
}

// RefreshIndex asks the worker for a run.
func (s *Service) RefreshIndex(ctx context.Context) (api.PlatformGoogleIndex, error) {
	_, c, err := s.connect(ctx, api.SearchConsole)
	if err != nil {
		return api.PlatformGoogleIndex{}, err
	}
	pctx := tenant.Platform(ctx)
	if err := s.tx(pctx, func(q *db.Queries) error {
		if err := q.EnsureGoogleIndexState(pctx, c.site.v); err != nil {
			return err
		}
		return q.RequestGoogleIndexRun(pctx, db.RequestGoogleIndexRunParams{Now: s.now(), Site: c.site.v})
	}); err != nil {
		return api.PlatformGoogleIndex{}, err
	}
	return s.Index(ctx)
}

// InspectPage inspects one listed page now.
func (s *Service) InspectPage(ctx context.Context, address string) (api.PlatformGoogleIndexPage, error) {
	cl, c, err := s.connect(ctx, api.SearchConsole)
	if err != nil {
		return api.PlatformGoogleIndexPage{}, err
	}
	pctx := tenant.Platform(ctx)
	if _, err := s.q.GetGooglePage(pctx, db.GetGooglePageParams{Site: c.site.v, Url: address}); errors.Is(err, pgx.ErrNoRows) {
		return api.PlatformGoogleIndexPage{}, apperr.NotFound("This page is not in the sitemap.")
	} else if err != nil {
		return api.PlatformGoogleIndexPage{}, err
	}
	row, err := s.inspect(pctx, cl, c.site.v, address, quotaLimit)
	if err != nil {
		return api.PlatformGoogleIndexPage{}, s.fail(ctx, err, c)
	}
	return pageView(row), nil
}
