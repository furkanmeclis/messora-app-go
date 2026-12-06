package googleapi

import (
	"context"
	"net/http"
	"strconv"
	"time"
)

// Google Analytics 4: the Data API (reports) and one read of the Admin API
// (the key events).

// DateRange is an inclusive range, YYYY-MM-DD.
type DateRange struct {
	StartDate string `json:"startDate"`
	EndDate   string `json:"endDate"`
}

// Field names a dimension or a metric.
type Field struct {
	Name string `json:"name"`
}

// Fields builds a list of them.
func Fields(names ...string) []Field {
	out := make([]Field, len(names))
	for i, n := range names {
		out[i].Name = n
	}
	return out
}

// OrderBy sorts by a metric or a dimension.
type OrderBy struct {
	Desc      bool         `json:"desc,omitempty"`
	Metric    *MetricOrder `json:"metric,omitempty"`
	Dimension *DimOrder    `json:"dimension,omitempty"`
}

// MetricOrder names the metric of an OrderBy.
type MetricOrder struct {
	MetricName string `json:"metricName"`
}

// DimOrder names the dimension of an OrderBy.
type DimOrder struct {
	DimensionName string `json:"dimensionName"`
}

// ByMetric sorts by a metric, highest first.
func ByMetric(name string) []OrderBy {
	return []OrderBy{{Desc: true, Metric: &MetricOrder{MetricName: name}}}
}

// ReportRequest is one report (runReport, batchRunReports, realtime).
type ReportRequest struct {
	DateRanges []DateRange `json:"dateRanges,omitempty"`
	Dimensions []Field     `json:"dimensions,omitempty"`
	Metrics    []Field     `json:"metrics"`
	OrderBys   []OrderBy   `json:"orderBys,omitempty"`
	Limit      int64       `json:"limit,omitempty,string"`
	// Offset pages through a long report.
	Offset int64 `json:"offset,omitempty,string"`
}

// MaxReportRows is the most rows one report answers.
const MaxReportRows = 250000

// Report is a report's answer. An empty property answers no rows.
type Report struct {
	Rows []struct {
		DimensionValues []reportValue `json:"dimensionValues"`
		MetricValues    []reportValue `json:"metricValues"`
	} `json:"rows"`
	// RowCount is the report's rows in all, also those past Limit.
	RowCount int64 `json:"rowCount"`
	Metadata struct {
		TimeZone string `json:"timeZone"`
		// SubjectToThresholding: rows about too few people are left out.
		SubjectToThresholding bool `json:"subjectToThresholding"`
	} `json:"metadata"`
}

type reportValue struct {
	Value string `json:"value"`
}

// Dim is dimension i of row r ("" when missing).
func (r Report) Dim(row, i int) string {
	if row >= len(r.Rows) || i >= len(r.Rows[row].DimensionValues) {
		return ""
	}
	return r.Rows[row].DimensionValues[i].Value
}

// Num is metric i of row r (0 when missing).
func (r Report) Num(row, i int) float64 {
	if row >= len(r.Rows) || i >= len(r.Rows[row].MetricValues) {
		return 0
	}
	f, _ := strconv.ParseFloat(r.Rows[row].MetricValues[i].Value, 64)
	return f
}

// Int is Num as a whole number.
func (r Report) Int(row, i int) int64 { return int64(r.Num(row, i)) }

// MaxBatchReports is how many reports one batch may carry.
const MaxBatchReports = 5

// BatchReports runs up to MaxBatchReports reports, answered in order.
func (c *Client) BatchReports(ctx context.Context, property string, reqs []ReportRequest) ([]Report, error) {
	var out struct {
		Reports []Report `json:"reports"`
	}
	err := c.call(ctx, scopesAnalytics, http.MethodPost, c.ep.AnalyticsData+"/v1beta/properties/"+esc(property)+":batchRunReports",
		map[string]any{"requests": reqs}, &out)
	if err == nil && len(out.Reports) != len(reqs) {
		err = &Error{Kind: KindUnavailable, Status: http.StatusOK, Message: "Analytics left out a part of the report."}
	}
	return out.Reports, err
}

// RealtimeReport covers the last 30 minutes.
func (c *Client) RealtimeReport(ctx context.Context, property string, req ReportRequest) (Report, error) {
	var out Report
	err := c.call(ctx, scopesAnalytics, http.MethodPost, c.ep.AnalyticsData+"/v1beta/properties/"+esc(property)+":runRealtimeReport", req, &out)
	return out, err
}

// KeyEvents lists the names of the events marked as key events.
func (c *Client) KeyEvents(ctx context.Context, property string) ([]string, error) {
	var out struct {
		KeyEvents []struct {
			EventName string `json:"eventName"`
		} `json:"keyEvents"`
	}
	err := c.call(ctx, scopesAnalytics, http.MethodGet, c.ep.AnalyticsAdmin+"/v1beta/properties/"+esc(property)+"/keyEvents?pageSize=200", nil, &out)
	names := make([]string, 0, len(out.KeyEvents))
	for _, k := range out.KeyEvents {
		names = append(names, k.EventName)
	}
	return names, err
}

// Property is what the Admin API says about a property.
type Property struct {
	DisplayName string     `json:"displayName"`
	TimeZone    string     `json:"timeZone"`
	CreateTime  *time.Time `json:"createTime"`
}

// Property reads a property's name, time zone and creation time.
func (c *Client) Property(ctx context.Context, property string) (Property, error) {
	var out Property
	err := c.call(ctx, scopesAnalytics, http.MethodGet, c.ep.AnalyticsAdmin+"/v1beta/properties/"+esc(property), nil, &out)
	return out, err
}

// PropertyName is the property's display name.
func (c *Client) PropertyName(ctx context.Context, property string) (string, error) {
	p, err := c.Property(ctx, property)
	return p.DisplayName, err
}
