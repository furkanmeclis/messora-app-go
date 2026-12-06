package google

import (
	"context"
	"strings"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ── Reading the stored figures ─────────────────────────────────────────────

// How many rows the stored lists give (the live reports' lengths).
const (
	listRows    = 50
	pageRows    = 100
	readRows    = 1000 // read from the store before today's live rows are added
	countryRows = 50
	deviceRows  = 10
)

// limit is a row count for a query.
func limit(n int) int32 {
	return int32(min(max(n, 1), maxStoredDays+1)) //nolint:gosec // bounded
}

// searchReader sums a grain of the stored search figures in a range, by
// day, by a dimension or (by "") as one row of totals.
type searchReader func(ctx context.Context, grain, by string, r span, lim int) (map[string]searchSum, error)

// searchReaderOf reads the whole property, or one query's or page's rows.
func (s *Service) searchReaderOf(site, query, page string) searchReader {
	return func(ctx context.Context, grain, by string, r span, n int) (map[string]searchSum, error) {
		lim := limit(n)
		out := map[string]searchSum{}
		from, to := pgDate(&r.from), pgDate(&r.to)
		switch {
		case query != "":
			rows, err := s.q.SumGoogleSearchForQuery(ctx, db.SumGoogleSearchForQueryParams{By: by, Site: site, Grain: grain, Query: query, FromDay: from, ToDay: to, Lim: lim})
			for _, x := range rows {
				out[x.Key] = searchSum{x.Clicks, x.Impressions, x.PositionSum}
			}
			return out, err
		case page != "":
			rows, err := s.q.SumGoogleSearchForPage(ctx, db.SumGoogleSearchForPageParams{By: by, Site: site, Grain: grain, Page: page, FromDay: from, ToDay: to, Lim: lim})
			for _, x := range rows {
				out[x.Key] = searchSum{x.Clicks, x.Impressions, x.PositionSum}
			}
			return out, err
		}
		rows, err := s.q.SumGoogleSearch(ctx, db.SumGoogleSearchParams{By: by, Site: site, Grain: grain, FromDay: from, ToDay: to, Lim: lim})
		for _, x := range rows {
			out[x.Key] = searchSum{x.Clicks, x.Impressions, x.PositionSum}
		}
		return out, err
	}
}

// searchFigures are the totals, the period before (when stored) and every
// day of a range of one grain.
func searchFigures(ctx context.Context, read searchReader, grain string, r span, cov coverage) (totals, previous api.PlatformGoogleSearchRow, days []api.PlatformGoogleSearchRow, err error) {
	t, err := read(ctx, grain, "", r, 1)
	if err != nil {
		return totals, previous, nil, err
	}
	totals = t[""].row("")
	if p := r.previous(); cov.covers(p) {
		t, err := read(ctx, grain, "", p, 1)
		if err != nil {
			return totals, previous, nil, err
		}
		previous = t[""].row("")
	}
	byDay, err := read(ctx, grain, "day", r, r.days()+1)
	if err != nil {
		return totals, previous, nil, err
	}
	days = make([]api.PlatformGoogleSearchRow, 0, r.days())
	for d := r.from; !d.After(r.to); d = d.AddDate(0, 0, 1) {
		k := d.Format(dateLayout)
		days = append(days, byDay[k].row(k))
	}
	return totals, previous, days, nil
}

// incompleteOf is the first day of r whose figures may still change: the
// stored word of Google, or the day after the newest stored one.
func incompleteOf(inc *time.Time, cov coverage, r span) *openapi_types.Date {
	if cov.newest != nil && cov.newest.Before(r.to) {
		if n := cov.newest.AddDate(0, 0, 1); inc == nil || n.Before(*inc) {
			inc = &n
		}
	}
	if inc == nil || inc.After(r.to) {
		return nil
	}
	if inc.Before(r.from) {
		return ptr(date(r.from))
	}
	return ptr(date(*inc))
}

// searchStored answers the search report from the store; ok is false while
// the store does not cover the range.
func (s *Service) searchStored(ctx context.Context, site string, r span) (out api.PlatformGoogleSearch, ok bool, err error) {
	ctx = tenant.Platform(ctx)
	st, found, err := s.syncState(ctx, api.SearchConsole, site)
	if err != nil || !found {
		return out, false, err
	}
	cov := coverageOf(st)
	if !cov.covers(r) {
		return out, false, nil
	}
	read := s.searchReaderOf(site, "", "")
	out = api.PlatformGoogleSearch{From: date(r.from), To: date(r.to), Site: site, FetchedAt: s.now().UTC(), Source: api.PlatformGoogleDataSourceStored,
		SyncedAt: st.LastSuccessAt, HistoryFrom: apiDate(cov.oldest), IncompleteFrom: incompleteOf(fromPg(st.IncompleteFrom), cov, r)}
	if out.Totals, out.Previous, out.Days, err = searchFigures(ctx, read, "date", r, cov); err != nil {
		return out, false, err
	}
	out.Empty = out.Totals.Impressions == 0
	lists := []struct {
		grain string
		n     int
		dst   *[]api.PlatformGoogleSearchRow
	}{{"query", searchRows, &out.Queries}, {"page", searchRows, &out.Pages}, {"country", countryRows, nil}, {"device", deviceRows, nil}}
	for _, l := range lists {
		rows, err := read(ctx, l.grain, l.grain, r, l.n)
		if err != nil {
			return out, false, err
		}
		list := searchTop(rows, l.n)
		switch {
		case l.dst != nil:
			*l.dst = list
		case l.grain == "country":
			out.Countries = &list
		default:
			out.Devices = &list
		}
	}
	return out, true, nil
}

// SearchDetail is one query's or page's stored figures.
func (s *Service) SearchDetail(ctx context.Context, kind api.PlatformGoogleSearchDetailKind, key string, from, to *openapi_types.Date) (api.PlatformGoogleSearchDetail, error) {
	_, c, err := s.connect(ctx, api.SearchConsole)
	if err != nil {
		return api.PlatformGoogleSearchDetail{}, err
	}
	site := c.site.v
	key = strings.TrimSpace(key)
	var read searchReader
	switch kind {
	case api.Query:
		if key == "" || len(key) > maxQueryBytes {
			return api.PlatformGoogleSearchDetail{}, apperr.Validation("query", "Name a search query of at most 800 bytes.")
		}
		read = s.searchReaderOf(site, key, "")
	default:
		if !inSite(site, key) || len(key) > maxPageBytes {
			return api.PlatformGoogleSearchDetail{}, apperr.Validation("url", "Use the full address of a page of "+siteDomain(site)+".")
		}
		read = s.searchReaderOf(site, "", key)
	}
	ctx = tenant.Platform(ctx)
	st, found, err := s.syncState(ctx, api.SearchConsole, site)
	if err != nil {
		return api.PlatformGoogleSearchDetail{}, err
	}
	cov := coverageOf(st)
	r, err := rangeUpTo(day(s.now().In(pacific)).AddDate(0, 0, -1), from, to, maxStoredDays)
	if err != nil {
		return api.PlatformGoogleSearchDetail{}, err
	}
	out := api.PlatformGoogleSearchDetail{Kind: kind, Key: key, Site: site, From: date(r.from), To: date(r.to), Days: []api.PlatformGoogleSearchRow{},
		Pages: []api.PlatformGoogleSearchRow{}, Queries: []api.PlatformGoogleSearchRow{}, Countries: []api.PlatformGoogleSearchRow{},
		Devices: []api.PlatformGoogleSearchRow{}, Empty: true}
	if !found || cov.newest == nil {
		for d := r.from; !d.After(r.to); d = d.AddDate(0, 0, 1) {
			out.Days = append(out.Days, api.PlatformGoogleSearchRow{Key: d.Format(dateLayout)})
		}
		return out, nil // nothing stored yet: the first sync starts within a minute
	}
	out.SyncedAt, out.HistoryFrom, out.IncompleteFrom = st.LastSuccessAt, apiDate(cov.oldest), incompleteOf(fromPg(st.IncompleteFrom), cov, r)
	grain, related, relatedBy, dst := "query", "query_page", "page", &out.Pages
	if kind != api.Query {
		grain, related, relatedBy, dst = "page", "query_page", "query", &out.Queries
	}
	if out.Totals, out.Previous, out.Days, err = searchFigures(ctx, read, grain, r, cov); err != nil {
		return out, err
	}
	out.Empty = out.Totals.Impressions == 0
	for _, l := range []struct {
		grain, by string
		n         int
		dst       *[]api.PlatformGoogleSearchRow
	}{{related, relatedBy, searchRows, dst}, {grain + "_country", "country", countryRows, &out.Countries}, {grain + "_device", "device", deviceRows, &out.Devices}} {
		rows, err := read(ctx, l.grain, l.by, r, l.n)
		if err != nil {
			return out, err
		}
		*l.dst = searchTop(rows, l.n)
	}
	return out, nil
}

// analyticsStored answers the visitors' report from the store, with the
// days after the newest stored one (today) read from Google; ok is false
// while the store does not cover the range.
func (s *Service) analyticsStored(ctx context.Context, cl *googleapi.Client, property string, r span) (out api.PlatformGoogleAnalytics, ok bool, err error) {
	pctx := tenant.Platform(ctx)
	st, found, err := s.syncState(pctx, api.Analytics, property)
	if err != nil || !found {
		return out, false, err
	}
	cov := coverageOf(st)
	if !cov.covers(r) {
		return out, false, nil
	}
	read := func(report string, byDay bool, r span, lim int) (gaList, error) {
		rows, err := s.q.SumGoogleAnalytics(pctx, db.SumGoogleAnalyticsParams{ByDay: byDay, Property: property, Report: report,
			FromDay: pgDate(&r.from), ToDay: pgDate(&r.to), Lim: limit(lim)})
		l := gaList{}
		for _, x := range rows {
			l.add(x.Key, gaSum{users: x.Users, newUsers: x.NewUsers, sessions: x.Sessions, engaged: x.EngagedSessions, views: x.Views,
				events: x.EventCount, keyEvents: x.KeyEvents, seconds: x.SessionSeconds})
		}
		return l, err
	}
	lists := map[string]gaList{}
	for _, rep := range gaReports {
		lists[rep.key] = gaList{}
	}
	byDay, total, zone := gaList{}, gaSum{}, st.TimeZone
	if stored := (span{r.from, earliest(r.to, *cov.newest)}); !stored.from.After(stored.to) {
		t, err := read("totals", false, stored, 1)
		if err != nil {
			return out, false, err
		}
		if v, ok := t[""]; ok {
			total = *v
		}
		if byDay, err = read("totals", true, stored, stored.days()+1); err != nil {
			return out, false, err
		}
		for _, rep := range gaReports[1:] {
			if lists[rep.key], err = read(rep.key, false, stored, readRows); err != nil {
				return out, false, err
			}
		}
	}
	if r.to.After(*cov.newest) {
		// Today so far (and days a late sync has not stored yet) from Google.
		tail := span{latest(r.from, cov.newest.AddDate(0, 0, 1)), r.to}
		got, err := cached(ctx, s, "analytics-tail:"+property+":"+tail.key(), analyticsTTL, false, func(ctx context.Context) (gaFetched, error) {
			return fetchAnalytics(ctx, cl, property, tail, nil)
		})
		if err != nil {
			s.o.Logger.InfoContext(ctx, "google: today's figures not read", "err", err)
		}
		for _, rep := range gaReports {
			for _, f := range got.rows[rep.key] {
				if rep.key == "totals" {
					total.add(f.gaSum)
					byDay.add(f.day.Format(dateLayout), f.gaSum)
					continue
				}
				lists[rep.key].add(f.name, f.gaSum)
			}
		}
		if zone == "" {
			zone = got.timeZone
		}
	}
	var previous gaSum
	if p := r.previous(); cov.covers(p) {
		t, err := read("totals", false, p, 1)
		if err != nil {
			return out, false, err
		}
		if v, ok := t[""]; ok {
			previous = *v
		}
	}
	out = api.PlatformGoogleAnalytics{From: date(r.from), To: date(r.to), TimeZone: zone, Empty: total.empty(), Thresholded: st.Thresholded,
		Totals: total.totals(), Previous: previous.totals(), Days: []api.PlatformGoogleAnalyticsDay{}, Sources: lists["source"].channels(listRows, nil),
		Campaigns: lists["campaign"].channels(listRows, noCampaign), Pages: []api.PlatformGoogleAnalyticsPage{}, FetchedAt: s.now().UTC(),
		Source: api.PlatformGoogleDataSourceStored, SyncedAt: st.LastSuccessAt, HistoryFrom: apiDate(cov.oldest),
		Channels: ptr(lists["channel"].channels(listRows, nil)), LandingPages: ptr(lists["landing"].channels(listRows, nil)),
		Countries: ptr(lists["country"].channels(listRows, nil)), Devices: ptr(lists["device"].channels(listRows, nil)), VisitorsSummed: ptr(true)}
	for d := r.from; !d.After(r.to); d = d.AddDate(0, 0, 1) {
		row := api.PlatformGoogleAnalyticsDay{Date: date(d)}
		if v, ok := byDay[d.Format(dateLayout)]; ok {
			row.Visitors, row.Sessions, row.PageViews, row.KeyEvents = v.users, v.sessions, v.views, v.keyEvents
		}
		out.Days = append(out.Days, row)
	}
	pages := lists["page"]
	for _, k := range pages.top(pageRows, nil) {
		v := pages[k]
		out.Pages = append(out.Pages, api.PlatformGoogleAnalyticsPage{Path: k, PageViews: v.views, Visitors: v.users, KeyEvents: v.keyEvents})
	}
	evs := lists["event"]
	items := []api.PlatformGoogleAnalyticsEvent{}
	for _, k := range evs.top(pageRows, nil) {
		v := evs[k]
		items = append(items, api.PlatformGoogleAnalyticsEvent{Name: k, Count: v.events, Visitors: v.users, KeyEvent: v.keyEvents > 0})
	}
	out.Events = withKeyEvents(items, st.KeyEvents)
	return out, true, nil
}
