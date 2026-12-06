package google

import (
	"context"
	"slices"
	"sort"
	"strconv"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// How long answers are kept.
const (
	analyticsTTL = 10 * time.Minute
	// emptyTTL is for reports without data: a new property's first figures
	// should not wait for a cached "nothing".
	emptyTTL    = time.Minute
	realtimeTTL = 15 * time.Second
	searchTTL   = 30 * time.Minute
	sitemapsTTL = 5 * time.Minute
	tagsTTL     = 5 * time.Minute
)

const (
	dateLayout = "2006-01-02"
	// defaultDays is the range without dates, maxDays the longest one
	// (Search Console keeps 16 months).
	defaultDays = 28
	maxDays     = 500
)

// zone loads a time zone, with a fixed offset where the system has none.
func zone(name string, hours int) *time.Location {
	if l, err := time.LoadLocation(name); err == nil {
		return l
	}
	return time.FixedZone(name, hours*3600)
}

var (
	istanbul = zone("Europe/Istanbul", 3)
	pacific  = zone("America/Los_Angeles", -8)
)

// day is t's calendar day in its zone, as midnight UTC.
func day(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

// span is an inclusive range of days.
type span struct{ from, to time.Time }

func (r span) days() int { return int(r.to.Sub(r.from).Hours()/24) + 1 }

// previous is the range of the same length just before.
func (r span) previous() span {
	return span{r.from.AddDate(0, 0, -r.days()), r.from.AddDate(0, 0, -1)}
}

func (r span) google() googleapi.DateRange {
	return googleapi.DateRange{StartDate: r.from.Format(dateLayout), EndDate: r.to.Format(dateLayout)}
}

func (r span) key() string { return r.from.Format(dateLayout) + "/" + r.to.Format(dateLayout) }

// rangeOf resolves the request's dates; last is the last day without them.
func rangeOf(last time.Time, from, to *openapi_types.Date) (span, error) {
	return rangeUpTo(last, from, to, maxDays)
}

// tooLong refuses a range Google is asked for that is longer than maxDays
// (the stored figures may be read for longer ones).
func tooLong(r span) error {
	if r.days() > maxDays {
		return apperr.Validation("from", "Choose a range of at most "+strconv.Itoa(maxDays)+" days.")
	}
	return nil
}

// rangeUpTo is rangeOf with ranges of up to most days.
func rangeUpTo(last time.Time, from, to *openapi_types.Date, most int) (span, error) {
	r := span{to: last}
	if to != nil {
		r.to = day(to.Time)
	}
	r.from = r.to.AddDate(0, 0, 1-defaultDays)
	if from != nil {
		r.from = day(from.Time)
	}
	if r.from.After(r.to) {
		return r, apperr.Validation("from", "The start date must not be after the end date.")
	}
	if r.days() > most {
		return r, apperr.Validation("from", "Choose a range of at most "+strconv.Itoa(most)+" days.")
	}
	return r, nil
}

func date(t time.Time) openapi_types.Date { return openapi_types.Date{Time: t} }

var totalMetrics = googleapi.Fields("activeUsers", "newUsers", "sessions", "screenPageViews", "engagementRate", "averageSessionDuration", "keyEvents")

func totalsOf(r googleapi.Report) api.PlatformGoogleAnalyticsTotals {
	return api.PlatformGoogleAnalyticsTotals{Visitors: r.Int(0, 0), NewVisitors: r.Int(0, 1), Sessions: r.Int(0, 2), PageViews: r.Int(0, 3),
		EngagementRate: r.Num(0, 4), AverageSessionSeconds: r.Num(0, 5), KeyEvents: r.Num(0, 6)}
}

// noCampaign are the names Analytics gives sessions without a campaign.
var noCampaign = []string{"(not set)", "(direct)", "(organic)", "(referral)", "(none)", ""}

// Analytics is the visitors' report of a range: from the stored days once
// the sync has stored the range, from Google until then.
func (s *Service) Analytics(ctx context.Context, from, to *openapi_types.Date, refresh bool) (api.PlatformGoogleAnalytics, error) {
	cl, c, err := s.connect(ctx, api.Analytics)
	if err != nil {
		return api.PlatformGoogleAnalytics{}, err
	}
	r, err := rangeUpTo(day(s.now().In(istanbul)), from, to, maxStoredDays)
	if err != nil {
		return api.PlatformGoogleAnalytics{}, err
	}
	if st, ok, err := s.analyticsStored(ctx, cl, c.property.v, r); err != nil || ok {
		return st, err
	}
	if err := tooLong(r); err != nil {
		return api.PlatformGoogleAnalytics{}, err
	}
	key := "analytics:" + c.property.v + ":" + r.key()
	out, err := cached(ctx, s, key, analyticsTTL, refresh, func(ctx context.Context) (api.PlatformGoogleAnalytics, error) {
		return s.analytics(ctx, cl, c.property.v, r)
	})
	if err == nil && out.Empty {
		s.expire(key, emptyTTL)
	}
	return out, s.checked(ctx, api.Analytics, c, s.fail(ctx, err, c))
}

func (s *Service) analytics(ctx context.Context, cl *googleapi.Client, property string, r span) (api.PlatformGoogleAnalytics, error) {
	ranges := []googleapi.DateRange{r.google()}
	report := func(dims []string, order string, limit int64, metrics ...string) googleapi.ReportRequest {
		return googleapi.ReportRequest{DateRanges: ranges, Dimensions: googleapi.Fields(dims...), Metrics: googleapi.Fields(metrics...),
			OrderBys: googleapi.ByMetric(order), Limit: limit}
	}
	var (
		first, second []googleapi.Report
		keyEvents     []string
	)
	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() (err error) {
		first, err = cl.BatchReports(gctx, property, []googleapi.ReportRequest{
			{DateRanges: ranges, Metrics: totalMetrics},
			{DateRanges: []googleapi.DateRange{r.previous().google()}, Metrics: totalMetrics},
			{DateRanges: ranges, Dimensions: googleapi.Fields("date"), Metrics: googleapi.Fields("activeUsers", "sessions", "screenPageViews", "keyEvents"),
				OrderBys: []googleapi.OrderBy{{Dimension: &googleapi.DimOrder{DimensionName: "date"}}}, Limit: maxDays},
			report([]string{"sessionSourceMedium"}, "sessions", 50, "activeUsers", "sessions", "keyEvents"),
			report([]string{"sessionCampaignName"}, "sessions", 50, "activeUsers", "sessions", "keyEvents"),
		})
		return err
	})
	g.Go(func() (err error) {
		second, err = cl.BatchReports(gctx, property, []googleapi.ReportRequest{
			report([]string{"pagePath"}, "screenPageViews", 100, "screenPageViews", "activeUsers", "keyEvents"),
			report([]string{"eventName"}, "eventCount", 100, "eventCount", "activeUsers", "keyEvents"),
		})
		return err
	})
	g.Go(func() error {
		// The list of key events comes from the Admin API, which may be off
		// in the project: the report works without it.
		names, err := cl.KeyEvents(gctx, property)
		if err != nil && gctx.Err() == nil {
			s.o.Logger.InfoContext(ctx, "google: key events not listed", "err", err)
		}
		keyEvents = names
		return nil
	})
	if err := g.Wait(); err != nil {
		return api.PlatformGoogleAnalytics{}, err
	}
	out := api.PlatformGoogleAnalytics{From: date(r.from), To: date(r.to), TimeZone: first[0].Metadata.TimeZone, Empty: len(first[0].Rows) == 0 && len(first[2].Rows) == 0,
		Totals: totalsOf(first[0]), Previous: totalsOf(first[1]), Days: []api.PlatformGoogleAnalyticsDay{}, Sources: channels(first[3], nil),
		Campaigns: channels(first[4], noCampaign), Pages: []api.PlatformGoogleAnalyticsPage{}, Events: events(second[1], keyEvents), FetchedAt: s.now().UTC(),
		Source: api.PlatformGoogleDataSourceLive}
	for _, rep := range append(slices.Clone(first), second...) {
		out.Thresholded = out.Thresholded || rep.Metadata.SubjectToThresholding
	}
	byDay := map[string]int{}
	for i := range first[2].Rows {
		byDay[first[2].Dim(i, 0)] = i
	}
	for d := r.from; !d.After(r.to); d = d.AddDate(0, 0, 1) {
		row := api.PlatformGoogleAnalyticsDay{Date: date(d)}
		if i, ok := byDay[d.Format("20060102")]; ok {
			row.Visitors, row.Sessions, row.PageViews, row.KeyEvents = first[2].Int(i, 0), first[2].Int(i, 1), first[2].Int(i, 2), first[2].Num(i, 3)
		}
		out.Days = append(out.Days, row)
	}
	for i := range second[0].Rows {
		out.Pages = append(out.Pages, api.PlatformGoogleAnalyticsPage{Path: second[0].Dim(i, 0), PageViews: second[0].Int(i, 0),
			Visitors: second[0].Int(i, 1), KeyEvents: second[0].Num(i, 2)})
	}
	return out, nil
}

func channels(r googleapi.Report, skip []string) []api.PlatformGoogleAnalyticsChannel {
	out := []api.PlatformGoogleAnalyticsChannel{}
	for i := range r.Rows {
		if slices.Contains(skip, r.Dim(i, 0)) {
			continue
		}
		out = append(out, api.PlatformGoogleAnalyticsChannel{Name: r.Dim(i, 0), Visitors: r.Int(i, 0), Sessions: r.Int(i, 1), KeyEvents: r.Num(i, 2)})
	}
	return out
}

// events lists the range's events, key events first, with the key events
// nobody triggered yet (so the admin sees what is being waited for).
func events(r googleapi.Report, key []string) []api.PlatformGoogleAnalyticsEvent {
	out := []api.PlatformGoogleAnalyticsEvent{}
	for i := range r.Rows {
		out = append(out, api.PlatformGoogleAnalyticsEvent{Name: r.Dim(i, 0), Count: r.Int(i, 0), Visitors: r.Int(i, 1), KeyEvent: r.Num(i, 2) > 0})
	}
	return withKeyEvents(out, key)
}

// withKeyEvents marks the key events of a list, adds those not seen and
// puts them first.
func withKeyEvents(out []api.PlatformGoogleAnalyticsEvent, key []string) []api.PlatformGoogleAnalyticsEvent {
	seen := map[string]bool{}
	for i := range out {
		seen[out[i].Name] = true
		out[i].KeyEvent = out[i].KeyEvent || slices.Contains(key, out[i].Name)
	}
	for _, name := range key {
		if !seen[name] {
			out = append(out, api.PlatformGoogleAnalyticsEvent{Name: name, KeyEvent: true})
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].KeyEvent != out[j].KeyEvent {
			return out[i].KeyEvent
		}
		return out[i].Count > out[j].Count
	})
	return out
}

// realtimeMinutes is the window of the realtime report.
const realtimeMinutes = 30

// Realtime is who is on the website now.
func (s *Service) Realtime(ctx context.Context) (api.PlatformGoogleRealtime, error) {
	cl, c, err := s.connect(ctx, api.Analytics)
	if err != nil {
		return api.PlatformGoogleRealtime{}, err
	}
	out, err := cached(ctx, s, "realtime:"+c.property.v, realtimeTTL, false, func(ctx context.Context) (api.PlatformGoogleRealtime, error) {
		reqs := []googleapi.ReportRequest{
			{Metrics: googleapi.Fields("activeUsers")},
			{Dimensions: googleapi.Fields("minutesAgo"), Metrics: googleapi.Fields("activeUsers"), Limit: realtimeMinutes},
			{Dimensions: googleapi.Fields("unifiedScreenName"), Metrics: googleapi.Fields("activeUsers"), OrderBys: googleapi.ByMetric("activeUsers"), Limit: 10},
			{Dimensions: googleapi.Fields("country"), Metrics: googleapi.Fields("activeUsers"), OrderBys: googleapi.ByMetric("activeUsers"), Limit: 10},
			{Dimensions: googleapi.Fields("eventName"), Metrics: googleapi.Fields("eventCount"), OrderBys: googleapi.ByMetric("eventCount"), Limit: 10},
		}
		res := make([]googleapi.Report, len(reqs))
		g, gctx := errgroup.WithContext(ctx)
		for i, q := range reqs {
			g.Go(func() (err error) {
				res[i], err = cl.RealtimeReport(gctx, c.property.v, q)
				return err
			})
		}
		if err := g.Wait(); err != nil {
			return api.PlatformGoogleRealtime{}, err
		}
		out := api.PlatformGoogleRealtime{Visitors: res[0].Int(0, 0), Minutes: make([]int64, realtimeMinutes), Pages: items(res[2]),
			Countries: items(res[3]), Events: items(res[4]), FetchedAt: s.now().UTC()}
		for i := range res[1].Rows {
			if ago, err := strconv.Atoi(res[1].Dim(i, 0)); err == nil && ago >= 0 && ago < realtimeMinutes {
				out.Minutes[realtimeMinutes-1-ago] = res[1].Int(i, 0)
			}
		}
		return out, nil
	})
	return out, s.fail(ctx, err, c)
}

func items(r googleapi.Report) []api.PlatformGoogleRealtimeItem {
	out := []api.PlatformGoogleRealtimeItem{}
	for i := range r.Rows {
		out = append(out, api.PlatformGoogleRealtimeItem{Name: r.Dim(i, 0), Value: r.Int(i, 0)})
	}
	return out
}
