package google

import (
	"cmp"
	"context"
	"net/url"
	"slices"
	"strings"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// searchRows is how many queries and pages the report lists.
const searchRows = 250

func searchRow(r googleapi.SearchRow) api.PlatformGoogleSearchRow {
	out := api.PlatformGoogleSearchRow{Clicks: int64(r.Clicks), Impressions: int64(r.Impressions), Ctr: r.CTR, Position: r.Position}
	if len(r.Keys) > 0 {
		out.Key = r.Keys[0]
	}
	return out
}

func searchList(r googleapi.SearchReport) []api.PlatformGoogleSearchRow {
	out := make([]api.PlatformGoogleSearchRow, 0, len(r.Rows))
	for _, x := range r.Rows {
		out = append(out, searchRow(x))
	}
	// Google orders equal clicks by name; seen more often says more.
	slices.SortStableFunc(out, func(a, b api.PlatformGoogleSearchRow) int {
		return cmp.Or(cmp.Compare(b.Clicks, a.Clicks), cmp.Compare(b.Impressions, a.Impressions))
	})
	return out
}

func searchTotal(r googleapi.SearchReport) api.PlatformGoogleSearchRow {
	if len(r.Rows) == 0 {
		return api.PlatformGoogleSearchRow{}
	}
	return searchRow(r.Rows[0])
}

// Search is the website's search results in a range, the last days' fresh
// figures included.
func (s *Service) Search(ctx context.Context, from, to *openapi_types.Date, refresh bool) (api.PlatformGoogleSearch, error) {
	// Google counts search days in Pacific time; today has next to nothing.
	r, err := rangeUpTo(day(s.now().In(pacific)).AddDate(0, 0, -1), from, to, maxStoredDays)
	if err != nil {
		return api.PlatformGoogleSearch{}, err
	}
	cl, c, err := s.connect(ctx, api.SearchConsole)
	if err != nil {
		return api.PlatformGoogleSearch{}, err
	}
	site := c.site.v
	// The stored days once the sync has them, Google until then.
	if st, ok, err := s.searchStored(ctx, site, r); err != nil || ok {
		return st, err
	}
	if err := tooLong(r); err != nil {
		return api.PlatformGoogleSearch{}, err
	}
	out, err := cached(ctx, s, "search:"+site+":"+r.key(), searchTTL, refresh, func(ctx context.Context) (api.PlatformGoogleSearch, error) {
		ask := func(r span, limit int, dims ...string) googleapi.SearchQuery {
			d := r.google()
			return googleapi.SearchQuery{StartDate: d.StartDate, EndDate: d.EndDate, Dimensions: dims, RowLimit: limit, DataState: "all"}
		}
		qs := []googleapi.SearchQuery{ask(r, 1), ask(r.previous(), 1), ask(r, maxDays, "date"), ask(r, searchRows, "query"), ask(r, searchRows, "page")}
		res := make([]googleapi.SearchReport, len(qs))
		g, gctx := errgroup.WithContext(ctx)
		for i, q := range qs {
			g.Go(func() (err error) {
				res[i], err = cl.SearchAnalytics(gctx, site, q)
				return err
			})
		}
		if err := g.Wait(); err != nil {
			return api.PlatformGoogleSearch{}, err
		}
		out := api.PlatformGoogleSearch{From: date(r.from), To: date(r.to), Site: site, Totals: searchTotal(res[0]), Previous: searchTotal(res[1]),
			Days: []api.PlatformGoogleSearchRow{}, Queries: searchList(res[3]), Pages: searchList(res[4]), FetchedAt: s.now().UTC(),
			Source: api.PlatformGoogleDataSourceLive}
		out.Empty = out.Totals.Impressions == 0
		if d, err := time.Parse(dateLayout, res[2].Metadata.FirstIncompleteDate); err == nil {
			out.IncompleteFrom = ptr(date(d))
		}
		byDay := map[string]api.PlatformGoogleSearchRow{}
		for _, x := range searchList(res[2]) {
			byDay[x.Key] = x
		}
		for d := r.from; !d.After(r.to); d = d.AddDate(0, 0, 1) {
			k := d.Format(dateLayout)
			row := byDay[k]
			row.Key = k
			out.Days = append(out.Days, row)
		}
		return out, nil
	})
	return out, s.checked(ctx, api.SearchConsole, c, s.fail(ctx, err, c))
}

// siteDomain is the host name a property is about.
func siteDomain(site string) string {
	if d, ok := strings.CutPrefix(site, "sc-domain:"); ok {
		return d
	}
	if u, err := url.Parse(site); err == nil {
		return u.Host
	}
	return ""
}

// inSite reports whether a page or sitemap belongs to the property.
func inSite(site, address string) bool {
	u, err := url.Parse(address)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.User != nil {
		return false
	}
	d, ok := strings.CutPrefix(site, "sc-domain:")
	if !ok {
		return strings.HasPrefix(address, site)
	}
	host := strings.ToLower(u.Hostname())
	return host == d || strings.HasSuffix(host, "."+d)
}

func suggestedSitemap(site string) string {
	if strings.HasPrefix(site, "sc-domain:") {
		return "https://" + siteDomain(site) + "/sitemap.xml"
	}
	return site + "sitemap.xml"
}

// Sitemaps lists the sitemaps submitted to Search Console.
func (s *Service) Sitemaps(ctx context.Context, refresh bool) (api.PlatformGoogleSitemaps, error) {
	cl, c, err := s.connect(ctx, api.SearchConsole)
	if err != nil {
		return api.PlatformGoogleSitemaps{}, err
	}
	site := c.site.v
	out, err := cached(ctx, s, "sitemaps:"+site, sitemapsTTL, refresh, func(ctx context.Context) (api.PlatformGoogleSitemaps, error) {
		list, err := cl.Sitemaps(ctx, site)
		if err != nil {
			return api.PlatformGoogleSitemaps{}, err
		}
		out := api.PlatformGoogleSitemaps{Site: site, Suggested: suggestedSitemap(site), Items: []api.PlatformGoogleSitemap{}, FetchedAt: s.now().UTC()}
		for _, m := range list {
			v := api.PlatformGoogleSitemap{Url: m.Path, Pending: m.IsPending, Index: m.IsSitemapsIndex, Errors: m.Errors, Warnings: m.Warnings,
				SubmittedAt: m.LastSubmitted, ReadAt: m.LastDownloaded}
			for _, x := range m.Contents {
				if x.Type == "web" {
					v.SubmittedUrls += x.Submitted
				}
			}
			out.Items = append(out.Items, v)
		}
		return out, nil
	})
	return out, s.fail(ctx, err, c)
}

// SubmitSitemap submits a sitemap to Search Console.
func (s *Service) SubmitSitemap(ctx context.Context, address string) (api.PlatformGoogleSitemaps, error) {
	cl, c, err := s.connect(ctx, api.SearchConsole)
	if err != nil {
		return api.PlatformGoogleSitemaps{}, err
	}
	address = strings.TrimSpace(address)
	if !inSite(c.site.v, address) {
		return api.PlatformGoogleSitemaps{}, apperr.Validation("url", "Use the full address of a sitemap of "+siteDomain(c.site.v)+".")
	}
	err = s.write(ctx, "platform.google_sitemap_submit", map[string]any{"site": c.site.v, "sitemap": address}, func(ctx context.Context) (map[string]any, error) {
		return nil, cl.SubmitSitemap(ctx, c.site.v, address)
	})
	if err != nil {
		return api.PlatformGoogleSitemaps{}, s.fail(ctx, err, c)
	}
	s.forget("sitemaps:")
	return s.Sitemaps(ctx, false)
}
