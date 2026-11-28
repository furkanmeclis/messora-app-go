package platform

import (
	"context"
	"encoding/csv"
	"net/http"
	"sort"
	"strconv"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Acquisition (docs/PHASE-18.md P13): sign-ups by marketing source, from
// tenant_attribution (written by the sign-up, read only here).

const (
	acquisitionMaxRows  = 5000
	acquisitionMaxDays  = 731
	acquisitionDefault  = 30
	labelDirect         = "(direct)"
	labelNone           = "(none)"
	labelAdmin          = "(admin)"
	mediumCPC, mediumSo = "cpc", "social"
	mediumReferral      = "referral"
)

// acquisitionRange resolves the inclusive [from, to] dates (UTC) to the
// half-open [fromAt, toAt) the query takes.
func acquisitionRange(now time.Time, from, to *openapi_types.Date) (time.Time, time.Time, error) {
	today := time.Date(now.UTC().Year(), now.UTC().Month(), now.UTC().Day(), 0, 0, 0, 0, time.UTC)
	end := today
	if to != nil {
		end = to.Time.UTC()
	}
	start := end.AddDate(0, 0, -(acquisitionDefault - 1))
	if from != nil {
		start = from.Time.UTC()
	}
	switch {
	case start.After(end):
		return time.Time{}, time.Time{}, apperr.Validation("from", "The start date is after the end date")
	case end.Sub(start) > acquisitionMaxDays*24*time.Hour:
		return time.Time{}, time.Time{}, apperr.Validation("from", "Choose a range of at most two years")
	}
	return start, end.AddDate(0, 0, 1), nil
}

func deref(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// channel reports the first touch the way analytics tools do.
func channel(r db.ListAcquisitionRow) (source, medium, campaign string) {
	if !r.SelfSignup {
		return labelAdmin, labelNone, labelNone
	}
	source, medium, campaign = deref(r.FtSource), deref(r.FtMedium), deref(r.FtCampaign)
	google := r.FtGclid != nil || r.FtGbraid != nil || r.FtWbraid != nil
	switch {
	case source != "":
	case google:
		source = "google"
	case r.FtFbclid != nil:
		source = "facebook"
	case r.FtReferrer != nil:
		source = *r.FtReferrer
	default:
		source = labelDirect
	}
	if medium == "" {
		switch {
		case google:
			medium = mediumCPC
		case r.FtFbclid != nil:
			medium = mediumSo
		case r.FtReferrer != nil:
			medium = mediumReferral
		default:
			medium = labelNone
		}
	}
	if campaign == "" {
		campaign = labelNone
	}
	return source, medium, campaign
}

func touchView(source, medium, campaign, term, content, gclid, gbraid, wbraid, fbclid, landing, referrer *string, at *time.Time) api.AttributionTouch {
	return api.AttributionTouch{Source: source, Medium: medium, Campaign: campaign, Term: term, Content: content,
		Gclid: gclid, Gbraid: gbraid, Wbraid: wbraid, Fbclid: fbclid, LandingPage: landing, Referrer: referrer, At: at}
}

func acquisitionRow(r db.ListAcquisitionRow) api.PlatformAcquisitionRow {
	source, medium, campaign := channel(r)
	out := api.PlatformAcquisitionRow{
		TenantId: r.ID, Slug: r.Slug, Name: r.Name, PlanKey: r.PlanKey, Status: api.TenantStatus(r.Status),
		SubscriptionStatus: api.SubscriptionStatus(r.SubscriptionStatus), CreatedAt: r.CreatedAt, SelfSignup: r.SelfSignup,
		Source: source, Medium: medium, Campaign: campaign,
		FirstTouch: touchView(r.FtSource, r.FtMedium, r.FtCampaign, r.FtTerm, r.FtContent, r.FtGclid, r.FtGbraid, r.FtWbraid, r.FtFbclid, r.FtLandingPage, r.FtReferrer, r.FtAt),
		LastTouch:  touchView(r.LtSource, r.LtMedium, r.LtCampaign, r.LtTerm, r.LtContent, r.LtGclid, r.LtGbraid, r.LtWbraid, r.LtFbclid, r.LtLandingPage, r.LtReferrer, r.LtAt),
		VerifiedAt: r.VerifiedAt, Paying: r.HasPaid,
	}
	if r.HasPaid {
		paid := r.FirstPaidAt
		out.FirstPaidAt = &paid
	}
	return out
}

type buckets map[string]*api.AcquisitionBucket

func (b buckets) add(key string, row api.PlatformAcquisitionRow) {
	x := b[key]
	if x == nil {
		x = &api.AcquisitionBucket{Key: key}
		b[key] = x
	}
	count(x, row)
}

func count(x *api.AcquisitionBucket, row api.PlatformAcquisitionRow) {
	x.Signups++
	if row.VerifiedAt != nil {
		x.Verified++
	}
	if row.Paying {
		x.Paying++
	}
}

// sorted lists the buckets, most sign-ups first.
func (b buckets) sorted() []api.AcquisitionBucket {
	out := make([]api.AcquisitionBucket, 0, len(b))
	for _, x := range b {
		out = append(out, *x)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Signups != out[j].Signups {
			return out[i].Signups > out[j].Signups
		}
		return out[i].Key < out[j].Key
	})
	return out
}

func (s *Service) acquisitionRows(ctx context.Context, from, to *openapi_types.Date) ([]db.ListAcquisitionRow, time.Time, time.Time, error) {
	fromAt, toAt, err := acquisitionRange(s.now(), from, to)
	if err != nil {
		return nil, fromAt, toAt, err
	}
	rows, err := s.q.ListAcquisition(pctx(ctx), db.ListAcquisitionParams{FromAt: fromAt, ToAt: toAt, Excluded: tenant.DefaultID, Lim: acquisitionMaxRows + 1})
	return rows, fromAt, toAt, err
}

// Acquisition lists the workspaces opened in the range with their sign-up
// attribution and totals by first-touch source, medium and campaign.
func (s *Service) Acquisition(ctx context.Context, from, to *openapi_types.Date) (api.PlatformAcquisition, error) {
	rows, fromAt, toAt, err := s.acquisitionRows(ctx, from, to)
	if err != nil {
		return api.PlatformAcquisition{}, err
	}
	out := api.PlatformAcquisition{
		From: openapi_types.Date{Time: fromAt}, To: openapi_types.Date{Time: toAt.AddDate(0, 0, -1)},
		Items: make([]api.PlatformAcquisitionRow, 0, len(rows)), Totals: api.AcquisitionBucket{Key: "total"},
	}
	if len(rows) > acquisitionMaxRows {
		rows, out.Truncated = rows[:acquisitionMaxRows], true
	}
	bySource, byMedium, byCampaign := buckets{}, buckets{}, buckets{}
	for _, r := range rows {
		row := acquisitionRow(r)
		out.Items = append(out.Items, row)
		count(&out.Totals, row)
		bySource.add(row.Source, row)
		byMedium.add(row.Medium, row)
		byCampaign.add(row.Campaign, row)
	}
	out.BySource, out.ByMedium, out.ByCampaign = bySource.sorted(), byMedium.sorted(), byCampaign.sorted()
	return out, nil
}

var acquisitionCSVHeader = []string{
	"created_at", "tenant_id", "slug", "name", "plan", "status", "subscription_status", "self_signup",
	"source", "medium", "campaign", "verified_at", "paying", "first_paid_at",
	"ft_source", "ft_medium", "ft_campaign", "ft_term", "ft_content", "ft_gclid", "ft_gbraid", "ft_wbraid", "ft_fbclid", "ft_landing_page", "ft_referrer", "ft_at",
	"lt_source", "lt_medium", "lt_campaign", "lt_term", "lt_content", "lt_gclid", "lt_gbraid", "lt_wbraid", "lt_fbclid", "lt_landing_page", "lt_referrer", "lt_at",
}

func ts(t *time.Time) string {
	if t == nil {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

// csvSafe defuses spreadsheet formulas in values that came from a URL.
func csvSafe(v string) string {
	if v != "" && (v[0] == '=' || v[0] == '+' || v[0] == '-' || v[0] == '@' || v[0] == '\t' || v[0] == '\r') {
		return "'" + v
	}
	return v
}

func touchCols(t api.AttributionTouch) []string {
	return []string{csvSafe(deref(t.Source)), csvSafe(deref(t.Medium)), csvSafe(deref(t.Campaign)), csvSafe(deref(t.Term)), csvSafe(deref(t.Content)),
		csvSafe(deref(t.Gclid)), csvSafe(deref(t.Gbraid)), csvSafe(deref(t.Wbraid)), csvSafe(deref(t.Fbclid)),
		csvSafe(deref(t.LandingPage)), csvSafe(deref(t.Referrer)), ts(t.At)}
}

// WriteAcquisitionCSV writes the rows of Acquisition as CSV.
func (s *Service) WriteAcquisitionCSV(ctx context.Context, w http.ResponseWriter, from, to *openapi_types.Date) error {
	rows, fromAt, toAt, err := s.acquisitionRows(ctx, from, to)
	if err != nil {
		return err
	}
	if len(rows) > acquisitionMaxRows {
		rows = rows[:acquisitionMaxRows]
	}
	name := "messora-acquisition-" + fromAt.Format(time.DateOnly) + "-" + toAt.AddDate(0, 0, -1).Format(time.DateOnly) + ".csv"
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="`+name+`"`)
	w.Header().Set("Cache-Control", "no-store")
	cw := csv.NewWriter(w)
	if err := cw.Write(acquisitionCSVHeader); err != nil {
		return err
	}
	for _, r := range rows {
		row := acquisitionRow(r)
		rec := []string{ts(&row.CreatedAt), row.TenantId.String(), row.Slug, csvSafe(row.Name), deref(row.PlanKey), string(row.Status),
			string(row.SubscriptionStatus), strconv.FormatBool(row.SelfSignup), csvSafe(row.Source), csvSafe(row.Medium), csvSafe(row.Campaign),
			ts(row.VerifiedAt), strconv.FormatBool(row.Paying), ts(row.FirstPaidAt)}
		rec = append(rec, touchCols(row.FirstTouch)...)
		rec = append(rec, touchCols(row.LastTouch)...)
		if err := cw.Write(rec); err != nil {
			return err
		}
	}
	cw.Flush()
	return cw.Error()
}
