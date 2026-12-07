package google

import (
	"cmp"
	"context"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
)

// ── What is stored ─────────────────────────────────────────────────────────
//
// The fixed reports the nightly sync fetches per day (stored.go) and the
// sums the pages read from them. Adding an Analytics report is one entry in
// gaReports; a Search Console grain also needs its name in the migration's
// CHECK.

// searchGrain is one dimension set of Search Console's search analytics,
// always with the date. Google leaves out anonymized queries, and totals by
// page count impressions per page, so each grain is stored as Google
// reports it, never summed from another.
type searchGrain struct {
	key  string
	dims []string
}

var searchGrains = []searchGrain{
	{"date", nil},
	{"query", []string{"query"}},
	{"page", []string{"page"}},
	{"country", []string{"country"}},
	{"device", []string{"device"}},
	{"query_page", []string{"query", "page"}},
	{"query_country", []string{"query", "country"}},
	{"query_device", []string{"query", "device"}},
	{"page_country", []string{"page", "country"}},
	{"page_device", []string{"page", "device"}},
}

// Bounds of the stored names (bytes; the table's CHECKs).
const (
	maxQueryBytes = 800
	maxPageBytes  = 1400
	maxNameBytes  = 1500
)

// searchSum is a set of search rows added up. posSum is the average
// position times the impressions, so posSum/impressions is Google's
// impression-weighted average of the set.
type searchSum struct {
	clicks, impressions int64
	posSum              float64
}

func (a *searchSum) add(b searchSum) {
	a.clicks += b.clicks
	a.impressions += b.impressions
	a.posSum += b.posSum
}

func (a searchSum) row(key string) api.PlatformGoogleSearchRow {
	out := api.PlatformGoogleSearchRow{Key: key, Clicks: a.clicks, Impressions: a.impressions}
	if a.impressions > 0 {
		out.Ctr = float64(a.clicks) / float64(a.impressions)
		out.Position = a.posSum / float64(a.impressions)
	}
	return out
}

// searchFact is one stored row of a grain.
type searchFact struct {
	day                          time.Time
	query, page, country, device string
	searchSum
}

func (f searchFact) id() string {
	return f.day.Format(dateLayout) + "\x00" + f.query + "\x00" + f.page + "\x00" + f.country + "\x00" + f.device
}

// searchFacts turns Google's rows of a grain (keys: the date, then the
// grain's dimensions) into stored rows. Names cut to the stored length can
// meet: such rows are added up.
func searchFacts(g searchGrain, rows []googleapi.SearchRow) []searchFact {
	out := make([]searchFact, 0, len(rows))
	at := map[string]int{}
	for _, r := range rows {
		if len(r.Keys) != len(g.dims)+1 {
			continue
		}
		d, err := time.Parse(dateLayout, r.Keys[0])
		if err != nil {
			continue
		}
		f := searchFact{day: d, searchSum: searchSum{clicks: int64(r.Clicks), impressions: int64(r.Impressions),
			posSum: r.Position * r.Impressions}}
		for i, dim := range g.dims {
			v := r.Keys[i+1]
			switch dim {
			case "query":
				f.query = clipBytes(v, maxQueryBytes)
			case "page":
				f.page = clipBytes(v, maxPageBytes)
			case "country":
				f.country = clipBytes(strings.ToLower(v), 10)
			case "device":
				f.device = clipBytes(strings.ToUpper(v), 20)
			}
		}
		if i, ok := at[f.id()]; ok {
			out[i].add(f.searchSum)
			continue
		}
		at[f.id()] = len(out)
		out = append(out, f)
	}
	return out
}

// gaReport is one of the Analytics reports stored per day: its key, its
// dimension besides the date ("" for the totals) and its metrics.
type gaReport struct {
	key, dim string
	metrics  []string
}

var (
	channelMetrics = []string{"activeUsers", "sessions", "engagedSessions", "keyEvents"}
	gaReports      = []gaReport{
		{"totals", "", []string{"activeUsers", "newUsers", "sessions", "engagedSessions", "screenPageViews", "eventCount", "keyEvents", "averageSessionDuration"}},
		{"channel", "sessionDefaultChannelGroup", channelMetrics},
		{"source", "sessionSourceMedium", channelMetrics},
		{"campaign", "sessionCampaignName", channelMetrics},
		{"landing", "landingPage", channelMetrics},
		{"page", "pagePath", []string{"screenPageViews", "activeUsers", "keyEvents"}},
		{"country", "country", channelMetrics},
		{"device", "deviceCategory", channelMetrics},
		{"event", "eventName", []string{"eventCount", "activeUsers", "keyEvents"}},
	}
)

// gaSum is a set of Analytics rows added up. Users are added up too: a
// person who came on two days counts twice (Google's own figure of a range
// counts once; it cannot be made from days). seconds is the average session
// duration times the sessions.
type gaSum struct {
	users, newUsers, sessions, engaged, views, events int64
	keyEvents, seconds                                float64
}

func (a *gaSum) add(b gaSum) {
	a.users += b.users
	a.newUsers += b.newUsers
	a.sessions += b.sessions
	a.engaged += b.engaged
	a.views += b.views
	a.events += b.events
	a.keyEvents += b.keyEvents
	a.seconds += b.seconds
}

func (a gaSum) totals() api.PlatformGoogleAnalyticsTotals {
	out := api.PlatformGoogleAnalyticsTotals{Visitors: a.users, NewVisitors: a.newUsers, Sessions: a.sessions, PageViews: a.views, KeyEvents: a.keyEvents}
	if a.sessions > 0 {
		out.EngagementRate = float64(a.engaged) / float64(a.sessions)
		out.AverageSessionSeconds = a.seconds / float64(a.sessions)
	}
	return out
}

func (a gaSum) empty() bool { return a == gaSum{} }

// gaFact is one stored row of a report.
type gaFact struct {
	day  time.Time
	name string
	gaSum
}

// gaFacts turns a report's rows (dimensions: the date, then the report's)
// into stored rows.
func gaFacts(rep gaReport, r googleapi.Report) []gaFact {
	out := make([]gaFact, 0, len(r.Rows))
	at := map[string]int{}
	for i := range r.Rows {
		d, err := time.Parse("20060102", r.Dim(i, 0))
		if err != nil {
			continue
		}
		f := gaFact{day: d}
		if rep.dim != "" {
			f.name = clipBytes(r.Dim(i, 1), maxNameBytes)
		}
		var avg float64
		for j, m := range rep.metrics {
			v := r.Num(i, j)
			switch m {
			case "activeUsers":
				f.users = int64(v)
			case "newUsers":
				f.newUsers = int64(v)
			case "sessions":
				f.sessions = int64(v)
			case "engagedSessions":
				f.engaged = int64(v)
			case "screenPageViews":
				f.views = int64(v)
			case "eventCount":
				f.events = int64(v)
			case "keyEvents":
				f.keyEvents = v
			case "averageSessionDuration":
				avg = v
			}
		}
		f.seconds = avg * float64(f.sessions)
		key := d.Format(dateLayout) + "\x00" + f.name
		if k, ok := at[key]; ok {
			out[k].add(f.gaSum)
			continue
		}
		at[key] = len(out)
		out = append(out, f)
	}
	return out
}

// gaRows is the fetched rows of the reports, by report key.
type gaRows map[string][]gaFact

// gaFetched is what one fetch of the reports found.
type gaFetched struct {
	rows        gaRows
	timeZone    string
	thresholded bool
}

// reportPageRows is how many rows one Analytics report asks for; a longer
// one is read in pages (a variable for the tests).
var reportPageRows int64 = 100000

// fetchAnalytics reads the stored reports of a range, every row. take
// counts each call (nil: not counted).
func fetchAnalytics(ctx context.Context, cl *googleapi.Client, property string, r span, take func(context.Context) error) (gaFetched, error) {
	out := gaFetched{rows: gaRows{}}
	request := func(rep gaReport, offset int64) googleapi.ReportRequest {
		dims := []string{"date"}
		if rep.dim != "" {
			dims = append(dims, rep.dim)
		}
		return googleapi.ReportRequest{DateRanges: []googleapi.DateRange{r.google()}, Dimensions: googleapi.Fields(dims...),
			Metrics: googleapi.Fields(rep.metrics...), Limit: reportPageRows, Offset: offset}
	}
	call := func(reqs []googleapi.ReportRequest) ([]googleapi.Report, error) {
		if take != nil {
			if err := take(ctx); err != nil {
				return nil, err
			}
		}
		return cl.BatchReports(ctx, property, reqs)
	}
	keep := func(rep gaReport, res googleapi.Report) {
		out.rows[rep.key] = append(out.rows[rep.key], gaFacts(rep, res)...)
		out.thresholded = out.thresholded || res.Metadata.SubjectToThresholding
		if res.Metadata.TimeZone != "" {
			out.timeZone = res.Metadata.TimeZone
		}
	}
	for batch := range slices.Chunk(gaReports, googleapi.MaxBatchReports) {
		reqs := make([]googleapi.ReportRequest, len(batch))
		for i, rep := range batch {
			reqs[i] = request(rep, 0)
		}
		res, err := call(reqs)
		if err != nil {
			return out, err
		}
		for i, rep := range batch {
			keep(rep, res[i])
			// A long report goes on page by page.
			for got := int64(len(res[i].Rows)); got < res[i].RowCount && len(res[i].Rows) > 0; {
				more, err := call([]googleapi.ReportRequest{request(rep, got)})
				if err != nil {
					return out, err
				}
				if len(more[0].Rows) == 0 {
					break
				}
				keep(rep, more[0])
				got += int64(len(more[0].Rows))
			}
		}
	}
	return out, nil
}

// searchPageRows is how many rows one search report asks for (a variable
// for the tests); maxSearchPages bounds the pages of one grain and part.
var (
	searchPageRows = googleapi.MaxSearchRows
	maxSearchPages = 40
)

// fetchSearchGrain reads one grain of a range, every row, and Google's
// first day that may still change.
func fetchSearchGrain(ctx context.Context, cl *googleapi.Client, site string, g searchGrain, r span, take func(context.Context) error) ([]googleapi.SearchRow, string, error) {
	var (
		rows       []googleapi.SearchRow
		incomplete string
	)
	d := r.google()
	for page := 0; page < maxSearchPages; page++ {
		if take != nil {
			if err := take(ctx); err != nil {
				return nil, "", err
			}
		}
		res, err := cl.SearchAnalytics(ctx, site, googleapi.SearchQuery{StartDate: d.StartDate, EndDate: d.EndDate,
			Dimensions: append([]string{"date"}, g.dims...), RowLimit: searchPageRows, StartRow: len(rows), DataState: "all", Type: "web"})
		if err != nil {
			return nil, "", err
		}
		if page == 0 {
			incomplete = res.Metadata.FirstIncompleteDate
		}
		rows = append(rows, res.Rows...)
		if len(res.Rows) < searchPageRows {
			break
		}
	}
	return rows, incomplete, nil
}

// ── Lists of the pages ─────────────────────────────────────────────────────

// gaList is a report's figures by name, from the store and today's live
// rows.
type gaList map[string]*gaSum

func (l gaList) add(key string, v gaSum) {
	if a, ok := l[key]; ok {
		a.add(v)
		return
	}
	l[key] = &v
}

// top is the list ordered like the store's query (sessions, views, events),
// at most n, without the names in skip.
func (l gaList) top(n int, skip []string) []string {
	keys := make([]string, 0, len(l))
	for k := range l {
		if !slices.Contains(skip, k) {
			keys = append(keys, k)
		}
	}
	slices.SortFunc(keys, func(a, b string) int {
		x, y := l[a], l[b]
		return cmp.Or(cmp.Compare(y.sessions, x.sessions), cmp.Compare(y.views, x.views), cmp.Compare(y.events, x.events),
			cmp.Compare(y.users, x.users), strings.Compare(a, b))
	})
	return keys[:min(n, len(keys))]
}

func (l gaList) channels(n int, skip []string) []api.PlatformGoogleAnalyticsChannel {
	out := []api.PlatformGoogleAnalyticsChannel{}
	for _, k := range l.top(n, skip) {
		v := l[k]
		out = append(out, api.PlatformGoogleAnalyticsChannel{Name: k, Visitors: v.users, Sessions: v.sessions, KeyEvents: v.keyEvents})
	}
	return out
}

// searchTop is search rows by key, ordered like Google's lists.
func searchTop(rows map[string]searchSum, n int) []api.PlatformGoogleSearchRow {
	out := make([]api.PlatformGoogleSearchRow, 0, len(rows))
	for k, v := range rows {
		out = append(out, v.row(k))
	}
	slices.SortFunc(out, func(a, b api.PlatformGoogleSearchRow) int {
		return cmp.Or(cmp.Compare(b.Clicks, a.Clicks), cmp.Compare(b.Impressions, a.Impressions), strings.Compare(a.Key, b.Key))
	})
	return out[:min(n, len(out))]
}

// clipBytes cuts v to at most n bytes without splitting a character.
func clipBytes(v string, n int) string {
	v = strings.ToValidUTF8(v, "")
	if len(v) <= n {
		return v
	}
	for n > 0 && !utf8.RuneStart(v[n]) {
		n--
	}
	return v[:n]
}
