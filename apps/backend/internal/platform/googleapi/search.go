package googleapi

import (
	"context"
	"net/http"
	"net/url"
	"time"
)

// Search Console: search analytics, sitemaps and the URL Inspection API.

// SearchQuery asks for search results of a range.
type SearchQuery struct {
	StartDate  string   `json:"startDate"`
	EndDate    string   `json:"endDate"`
	Dimensions []string `json:"dimensions,omitempty"` // date, query, page …
	RowLimit   int      `json:"rowLimit,omitempty"`
	// StartRow pages through a long answer.
	StartRow  int    `json:"startRow,omitempty"`
	DataState string `json:"dataState,omitempty"` // all: fresh data too
	Type      string `json:"type,omitempty"`      // web (the default), image, video, news
}

// MaxSearchRows is the most rows one search report answers.
const MaxSearchRows = 25000

// SearchRow is one line of a search report.
type SearchRow struct {
	Keys        []string `json:"keys"`
	Clicks      float64  `json:"clicks"`
	Impressions float64  `json:"impressions"`
	CTR         float64  `json:"ctr"`
	Position    float64  `json:"position"`
}

// SearchReport is a search report.
type SearchReport struct {
	Rows     []SearchRow `json:"rows"`
	Metadata struct {
		// FirstIncompleteDate starts the days still being collected.
		FirstIncompleteDate string `json:"firstIncompleteDate"`
	} `json:"metadata"`
}

// SearchAnalytics runs one search report.
func (c *Client) SearchAnalytics(ctx context.Context, site string, q SearchQuery) (SearchReport, error) {
	var out SearchReport
	err := c.call(ctx, scopesSearch, http.MethodPost, c.ep.Webmasters+"/sites/"+url.QueryEscape(site)+"/searchAnalytics/query", q, &out)
	return out, err
}

// SitePermission is the service account's access to a property
// (siteOwner, siteFullUser, siteRestrictedUser).
func (c *Client) SitePermission(ctx context.Context, site string) (string, error) {
	var out struct {
		PermissionLevel string `json:"permissionLevel"`
	}
	err := c.call(ctx, scopesSearch, http.MethodGet, c.ep.Webmasters+"/sites/"+url.QueryEscape(site), nil, &out)
	return out.PermissionLevel, err
}

// Sitemap is a submitted sitemap.
type Sitemap struct {
	Path            string     `json:"path"`
	LastSubmitted   *time.Time `json:"lastSubmitted"`
	LastDownloaded  *time.Time `json:"lastDownloaded"`
	IsPending       bool       `json:"isPending"`
	IsSitemapsIndex bool       `json:"isSitemapsIndex"`
	Warnings        int64      `json:"warnings,string"`
	Errors          int64      `json:"errors,string"`
	Contents        []struct {
		Type      string `json:"type"`
		Submitted int64  `json:"submitted,string"`
	} `json:"contents"`
}

// Sitemaps lists the submitted sitemaps.
func (c *Client) Sitemaps(ctx context.Context, site string) ([]Sitemap, error) {
	var out struct {
		Sitemap []Sitemap `json:"sitemap"`
	}
	err := c.call(ctx, scopesSearch, http.MethodGet, c.ep.Webmasters+"/sites/"+url.QueryEscape(site)+"/sitemaps", nil, &out)
	return out.Sitemap, err
}

// SubmitSitemap submits a sitemap (again).
func (c *Client) SubmitSitemap(ctx context.Context, site, sitemap string) error {
	return c.call(ctx, scopesSearch, http.MethodPut, c.ep.Webmasters+"/sites/"+url.QueryEscape(site)+"/sitemaps/"+url.QueryEscape(sitemap), nil, nil)
}

// IndexStatus is what Google knows about one page.
type IndexStatus struct {
	Link            string     `json:"-"`
	Verdict         string     `json:"verdict"` // PASS, NEUTRAL, FAIL, PARTIAL
	CoverageState   string     `json:"coverageState"`
	RobotsTxtState  string     `json:"robotsTxtState"`
	IndexingState   string     `json:"indexingState"`
	PageFetchState  string     `json:"pageFetchState"`
	LastCrawlTime   *time.Time `json:"lastCrawlTime"`
	GoogleCanonical string     `json:"googleCanonical"`
	UserCanonical   string     `json:"userCanonical"`
}

// InspectURL asks for a page's index status. Google allows about 2,000
// inspections a day and 600 a minute per property.
func (c *Client) InspectURL(ctx context.Context, site, page string) (IndexStatus, error) {
	var out struct {
		Result struct {
			Link  string      `json:"inspectionResultLink"`
			Index IndexStatus `json:"indexStatusResult"`
		} `json:"inspectionResult"`
	}
	err := c.call(ctx, scopesSearch, http.MethodPost, c.ep.SearchConsole+"/v1/urlInspection/index:inspect",
		map[string]string{"inspectionUrl": page, "siteUrl": site, "languageCode": "en"}, &out)
	out.Result.Index.Link = out.Result.Link
	return out.Result.Index, err
}
