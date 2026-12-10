package google

import (
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"sort"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/channel"
)

// Conversions: which campaigns bring sign-ups and first payments. The figures
// and the Google Ads file come from our own records (tenant_attribution and
// the billing tables); only the sign_up event goes to Google.

// The conversion actions' names in the Google Ads file. Google matches them
// letter by letter: renaming one breaks the owner's imports.
var exportNames = map[api.PlatformGoogleConversionKind]string{
	api.Signups:       "Messora Sign-up",
	api.FirstPayments: "Messora First Payment",
}

// clickDays is how long Google keeps a click id.
const clickDays = 90

// clickID is the form of Google's ids; nothing else may enter the file.
var clickID = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]{5,198}$`)

// click is the ad click a conversion belongs to: one id.
type click struct{ gclid, gbraid, wbraid string }

// clickOf picks the last Google click before the sign-up that may be given
// to Google Ads: stored with marketing consent and still known there.
func clickOf(r db.ListConversionsRow, now time.Time) (click, bool) {
	if !r.MarketingConsent {
		return click{}, false
	}
	for _, t := range []struct {
		gclid, gbraid, wbraid *string
		at                    *time.Time
	}{{r.LtGclid, r.LtGbraid, r.LtWbraid, r.LtAt}, {r.FtGclid, r.FtGbraid, r.FtWbraid, r.FtAt}} {
		at := r.SignupAt
		if t.at != nil {
			at = *t.at
		}
		if now.Sub(at) >= clickDays*24*time.Hour {
			continue
		}
		ok := func(v *string) bool { return v != nil && clickID.MatchString(*v) }
		switch {
		case ok(t.gclid):
			return click{gclid: *t.gclid}, true
		case ok(t.gbraid):
			return click{gbraid: *t.gbraid}, true
		case ok(t.wbraid):
			return click{wbraid: *t.wbraid}, true
		}
	}
	return click{}, false
}

func channelOf(r db.ListConversionsRow, first bool) (source, medium, campaign string) {
	v := channel.Visit{Source: r.LtSource, Medium: r.LtMedium, Campaign: r.LtCampaign, Referrer: r.LtReferrer,
		GoogleClick: r.LtGclid != nil || r.LtGbraid != nil || r.LtWbraid != nil, FacebookClick: r.LtFbclid != nil}
	if first {
		v = channel.Visit{Source: r.FtSource, Medium: r.FtMedium, Campaign: r.FtCampaign, Referrer: r.FtReferrer,
			GoogleClick: r.FtGclid != nil || r.FtGbraid != nil || r.FtWbraid != nil, FacebookClick: r.FtFbclid != nil}
	}
	return channel.Of(v)
}

// conversion is one line of the period: a sign-up or a first payment.
type conversion struct {
	kind  api.PlatformGoogleConversionKind
	at    time.Time
	kurus int64
	money string
	row   db.ListConversionsRow
}

// conversions lists what happened in the range, with days in Istanbul.
func (s *Service) conversions(ctx context.Context, from, to *openapi_types.Date) ([]conversion, span, error) {
	r, err := rangeOf(day(s.now().In(istanbul)), from, to)
	if err != nil {
		return nil, r, err
	}
	local := func(d time.Time) time.Time { return time.Date(d.Year(), d.Month(), d.Day(), 0, 0, 0, 0, istanbul) }
	start, end := local(r.from), local(r.to.AddDate(0, 0, 1))
	rows, err := s.q.ListConversions(tenant.Platform(ctx), db.ListConversionsParams{FromAt: start, ToAt: end, Excluded: tenant.DefaultID})
	if err != nil {
		return nil, r, err
	}
	in := func(t time.Time) bool { return !t.Before(start) && t.Before(end) }
	var out []conversion
	for _, x := range rows {
		if in(x.SignupAt) {
			out = append(out, conversion{kind: api.Signups, at: x.SignupAt, row: x})
		}
		if x.HasPaid && in(x.PaidAt) {
			out = append(out, conversion{kind: api.FirstPayments, at: x.PaidAt, kurus: x.NetKurus, money: x.Currency, row: x})
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].at.Before(out[j].at) })
	return out, r, nil
}

// Conversions is the report of the page.
func (s *Service) Conversions(ctx context.Context, p api.GetPlatformGoogleConversionsParams) (api.PlatformGoogleConversions, error) {
	list, r, err := s.conversions(ctx, p.From, p.To)
	if err != nil {
		return api.PlatformGoogleConversions{}, err
	}
	c, err := s.connection(ctx)
	if err != nil {
		return api.PlatformGoogleConversions{}, err
	}
	out := api.PlatformGoogleConversions{From: date(r.from), To: date(r.to), Touch: api.PlatformGoogleConversionsTouchLast,
		Items: []api.PlatformGoogleConversionRow{}, AnalyticsEnabled: c.eventsConfigured(),
		AdsConversionsEnabled: c.switches.AdsConversions, SignupEventsEnabled: c.switches.SignupEvents}
	first := p.Touch != nil && *p.Touch == api.GetPlatformGoogleConversionsParamsTouchFirst
	if first {
		out.Touch = api.PlatformGoogleConversionsTouchFirst
	}
	now := s.now()
	index := map[[3]string]int{}
	var total int64
	sums := map[[3]string]int64{}
	usable := map[api.PlatformGoogleConversionKind]int64{}
	for _, x := range list {
		source, medium, campaign := channelOf(x.row, first)
		key := [3]string{source, medium, campaign}
		i, ok := index[key]
		if !ok {
			i = len(out.Items)
			index[key] = i
			out.Items = append(out.Items, api.PlatformGoogleConversionRow{Source: source, Medium: medium, Campaign: campaign})
		}
		if x.kind == api.Signups {
			out.Items[i].Signups++
			out.Totals.Signups++
			if x.row.GaSentAt != nil {
				out.AnalyticsSent++
			}
		} else {
			out.Items[i].FirstPayments++
			out.Totals.FirstPayments++
			sums[key] += x.kurus
			total += x.kurus
		}
		if _, ok := clickOf(x.row, now); ok {
			usable[x.kind]++
		}
	}
	for key, i := range index {
		out.Items[i].Value = billing.FormatKurus(sums[key])
	}
	out.Totals.Value = billing.FormatKurus(total)
	sort.SliceStable(out.Items, func(i, j int) bool {
		a, b := out.Items[i], out.Items[j]
		if a.FirstPayments != b.FirstPayments {
			return a.FirstPayments > b.FirstPayments
		}
		return a.Signups > b.Signups
	})
	for _, k := range []api.PlatformGoogleConversionKind{api.Signups, api.FirstPayments} {
		out.Exports = append(out.Exports, api.PlatformGoogleConversionExport{Kind: k, Name: exportNames[k], Rows: usable[k]})
	}
	return out, nil
}

// exportHeader are the columns of Google Ads' offline conversion import
// (support.google.com/google-ads/answer/7014069 and, for GBRAID and WBRAID,
// support.google.com/google-ads-data-manager/answer/14184381). Data Manager
// needs them in the first line.
var exportHeader = []string{"Google Click ID", "GBRAID", "WBRAID", "Conversion Name", "Conversion Time", "Conversion Value", "Conversion Currency",
	"Ad User Data", "Ad Personalization"}

// exportTime is a form both the file upload and Data Manager read.
const exportTime = "2006-01-02T15:04:05-0700"

func exportLine(x conversion, c click) []string {
	value, currency := "", "" // a sign-up has no value of its own
	if x.kind == api.FirstPayments {
		value, currency = billing.FormatKurus(x.kurus), x.money
	}
	return []string{c.gclid, c.gbraid, c.wbraid, exportNames[x.kind], x.at.In(istanbul).Format(exportTime), value, currency, "Granted", "Granted"}
}

// errAdsConversionsOff refuses the Google Ads files while the platform
// switch is off.
var errAdsConversionsOff = apperr.Conflict("GOOGLE_ADS_CONVERSIONS_OFF",
	"Google Ads conversions are switched off. Turn them on under Platform settings → Google to download the files.")

// WriteConversionsCSV writes the Google Ads file. The audit entry comes
// first: without one nothing leaves.
func (s *Service) WriteConversionsCSV(ctx context.Context, w http.ResponseWriter, p api.ExportPlatformGoogleConversionsParams) error {
	if !p.Kind.Valid() {
		return apperr.Validation("kind", "Choose signups or first_payments.")
	}
	c, err := s.connection(ctx)
	if err != nil {
		return err
	}
	if !c.switches.AdsConversions {
		return errAdsConversionsOff
	}
	list, r, err := s.conversions(ctx, p.From, p.To)
	if err != nil {
		return err
	}
	now := s.now()
	lines := [][]string{exportHeader}
	for _, x := range list {
		if c, ok := clickOf(x.row, now); ok && x.kind == p.Kind {
			lines = append(lines, exportLine(x, c))
		}
	}
	pctx := tenant.Platform(ctx)
	if err := s.tx(pctx, func(q *db.Queries) error {
		return audit.Record(pctx, q, audit.Entry{Action: "platform.google_conversions_export", EntityType: "google",
			Changes: map[string]any{"kind": p.Kind, "from": r.from.Format(dateLayout), "to": r.to.Format(dateLayout), "rows": len(lines) - 1}})
	}); err != nil {
		return err
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="messora-google-ads-%s-%s-%s.csv"`,
		p.Kind, r.from.Format(dateLayout), r.to.Format(dateLayout)))
	w.Header().Set("Cache-Control", "no-store")
	return csv.NewWriter(w).WriteAll(lines)
}

// ── The sign_up event ──────────────────────────────────────────────────────

// TypeSignupsTick is the platform job that sends the sign_up events.
const TypeSignupsTick = queue.TypeGoogleSignupsTick

const (
	// signupEventAge is how old a sign-up may be: Google wants an event
	// within 48 hours of the visit it belongs to. Older ids are deleted,
	// sent or not.
	signupEventAge = 48 * time.Hour
	signupBatch    = 50
)

// SignupsTick sends sign_up to Google Analytics for the confirmed sign-ups
// whose visitor allowed analytics cookies on the website. Old ids are
// deleted first, also while the platform switch of the event is off. The sign-up only
// writes its row and knows nothing of Google. A row is claimed before its
// event is sent and given back only when Google surely did not take it: an
// event may get lost but is never counted twice.
func (s *Service) SignupsTick(ctx context.Context) (sent int, err error) {
	pctx := tenant.Platform(ctx)
	since := s.now().Add(-signupEventAge)
	if err := s.q.ClearOldSignupEvents(pctx, since); err != nil {
		return 0, err
	}
	c, err := s.connection(ctx)
	if err != nil {
		return 0, err
	}
	if !c.switches.SignupEvents {
		return 0, nil // switched off: nothing goes out
	}
	if c.apiSecretErr != nil {
		return 0, c.apiSecretErr
	}
	if !c.sendsEvents() {
		return 0, nil
	}
	rows, err := s.q.ListPendingSignupEvents(pctx, db.ListPendingSignupEventsParams{Since: since, Lim: signupBatch})
	if err != nil || len(rows) == 0 {
		return 0, err
	}
	m := googleapi.NewMeasurement(c.measurement.v, c.apiSecret, s.endpoints(), s.o.HTTP)
	for _, r := range rows {
		n, err := s.q.ClaimSignupEvent(pctx, r.TenantID)
		if err != nil {
			return sent, err
		}
		if n == 0 {
			continue // another worker has it
		}
		e := googleapi.Event{Name: "sign_up", ClientID: deref(r.GaClientID), SessionID: deref(r.GaSessionID), At: r.SignupAt, AdConsent: r.MarketingConsent}
		// What was claimed is settled even when the worker stops.
		sctx := context.WithoutCancel(ctx)
		notTaken, err := m.Send(sctx, e)
		if notTaken {
			// Most likely true for the others as well: the next tick goes on.
			return sent, errors.Join(err, s.q.ReleaseSignupEvent(tenant.Platform(sctx), r.TenantID))
		}
		if err != nil {
			s.o.Logger.WarnContext(ctx, "google: sign_up event with unknown outcome, not sent again", "err", err)
		} else {
			sent++
		}
		if err := s.q.ClearSignupEvent(tenant.Platform(sctx), r.TenantID); err != nil {
			return sent, err
		}
	}
	return sent, nil
}
