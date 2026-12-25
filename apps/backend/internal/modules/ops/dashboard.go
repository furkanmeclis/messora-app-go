package ops

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Bounds of the dashboard.
const (
	maxRangeDays = 366
	numberLimit  = 20
	rankedLimit  = 5
)

// span is a period [From, To).
type span struct{ From, To time.Time }

// Range is the dashboard's range of local days and the one before it.
type Range struct {
	// First and Last are midnight of the first and the last day.
	First, Last time.Time
	Days        int
	Current     span
	Previous    span
}

// NewRange is the range from first to last (dates, both included) in loc. A
// last day after today reads as today. A range that ends today stops at now,
// and the one before at the same time of its last day: both are equally long.
func NewRange(first, last, now time.Time, loc *time.Location) (Range, error) {
	day := func(t time.Time) time.Time { return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, loc) }
	r := Range{First: day(first), Last: day(last)}
	today := StartOfDay(now, loc)
	if r.First.After(today) {
		return r, apperr.Validation("from", "The first day is in the future.")
	}
	if r.Last.After(today) {
		r.Last = today
	}
	if r.Last.Before(r.First) {
		return r, apperr.Validation("to", "The last day is before the first.")
	}
	// Counted in UTC, where every day has 24 hours.
	utc := func(t time.Time) time.Time { return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC) }
	r.Days = int(utc(r.Last).Sub(utc(r.First))/(24*time.Hour)) + 1
	if r.Days > maxRangeDays {
		return r, apperr.Validation("to", "The range is longer than 366 days.")
	}
	end := r.Last.AddDate(0, 0, 1)
	if now.Before(end) {
		end = now.In(loc)
	}
	r.Current = span{r.First, end}
	r.Previous = span{r.First.AddDate(0, 0, -r.Days), end.AddDate(0, 0, -r.Days)}
	return r, nil
}

// GetOpsDashboard implements api.ServerInterface.
func (h *Handler) GetOpsDashboard(w http.ResponseWriter, r *http.Request, params api.GetOpsDashboardParams) {
	loc := time.UTC
	if params.Tz != nil && *params.Tz != "" {
		l, err := time.LoadLocation(*params.Tz)
		if err != nil || strings.Contains(*params.Tz, "..") || *params.Tz == "Local" {
			httpx.WriteError(w, r, apperr.Validation("tz", "Unknown time zone."), h.log)
			return
		}
		loc = l
	}
	rng, err := NewRange(params.From.Time, params.To.Time, h.svc.now(), loc)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	var cards []string
	if params.Cards != nil {
		for _, c := range *params.Cards {
			cards = append(cards, string(c))
		}
	}
	out, err := h.svc.Dashboard(r.Context(), principal.From(r.Context()), rng, cards)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// Dashboard reads the cards p may read (all of them when cards is empty).
func (s *Service) Dashboard(ctx context.Context, p *principal.Principal, r Range, cards []string) (api.OpsDashboard, error) {
	date := func(t time.Time) openapi_types.Date { return openapi_types.Date{Time: t} }
	out := api.OpsDashboard{From: date(r.First), To: date(r.Last),
		PreviousFrom: date(r.First.AddDate(0, 0, -r.Days)), PreviousTo: date(r.Last.AddDate(0, 0, -r.Days))}
	conv, camp, _ := pulseFields(p, false)
	g, ctx := errgroup.WithContext(ctx)
	card := func(name api.GetOpsDashboardParamsCards, allowed bool, read func() error) {
		if allowed && (len(cards) == 0 || slices.Contains(cards, string(name))) {
			g.Go(read)
		}
	}
	cur := r.Current
	card(api.GetOpsDashboardParamsCardsFigures, conv || camp, func() (err error) {
		out.Figures, err = s.figures(ctx, p, r)
		return err
	})
	card(api.GetOpsDashboardParamsCardsDays, conv, func() error {
		days, err := s.days(ctx, r)
		out.Days = &days
		return err
	})
	card(api.GetOpsDashboardParamsCardsNumbers, conv, func() error {
		rows, err := s.q.OpsDashboardNumbers(ctx, db.OpsDashboardNumbersParams{SinceID: SinceID(cur.From), FromAt: cur.From, ToAt: cur.To, Lim: numberLimit})
		list := make([]api.OpsDashboardNumber, len(rows))
		for i, x := range rows {
			list[i] = api.OpsDashboardNumber{PhoneNumberId: x.ID, DisplayPhoneNumber: x.DisplayPhoneNumber, VerifiedName: x.VerifiedName, Inbound: x.Inbound, Outbound: x.Outbound}
		}
		out.Numbers = &list
		return err
	})
	card(api.GetOpsDashboardParamsCardsCampaigns, camp, func() error {
		rows, err := s.q.OpsDashboardCampaigns(ctx, db.OpsDashboardCampaignsParams{SinceID: SinceID(cur.From), FromAt: cur.From, ToAt: cur.To, Lim: rankedLimit})
		list := make([]api.OpsDashboardCampaign, len(rows))
		for i, x := range rows {
			list[i] = api.OpsDashboardCampaign{Id: x.ID, Name: x.Name, Sent: x.Sent, Delivered: x.Delivered, Read: x.Read}
		}
		out.Campaigns = &list
		return err
	})
	card(api.GetOpsDashboardParamsCardsPeople, conv, func() error {
		rows, err := s.q.OpsDashboardPeople(ctx, db.OpsDashboardPeopleParams{SinceID: SinceID(cur.From), FromAt: cur.From, ToAt: cur.To, Lim: rankedLimit})
		list := make([]api.OpsDashboardPerson, len(rows))
		for i, x := range rows {
			list[i] = api.OpsDashboardPerson{UserId: x.ID, Name: x.Name, Messages: x.Messages, Conversations: x.Conversations}
		}
		out.People = &list
		return err
	})
	return out, g.Wait()
}

// days lists every day of the range with its counterpart before.
func (s *Service) days(ctx context.Context, r Range) ([]api.OpsDashboardDay, error) {
	const layout = "2006-01-02"
	loc := r.First.Location()
	read := func(p span) (map[string]db.OpsDashboardDaysRow, error) {
		rows, err := s.q.OpsDashboardDays(ctx, db.OpsDashboardDaysParams{Tz: loc.String(), SinceID: SinceID(p.From), FromAt: p.From, ToAt: p.To})
		out := make(map[string]db.OpsDashboardDaysRow, len(rows))
		for _, x := range rows {
			out[x.Day] = x
		}
		return out, err
	}
	cur, err := read(r.Current)
	if err != nil {
		return nil, err
	}
	prev, err := read(r.Previous)
	if err != nil {
		return nil, err
	}
	out := make([]api.OpsDashboardDay, r.Days)
	for i := range out {
		d := r.First.AddDate(0, 0, i)
		b := d.AddDate(0, 0, -r.Days)
		c, before := cur[d.Format(layout)], prev[b.Format(layout)]
		out[i] = api.OpsDashboardDay{Date: openapi_types.Date{Time: d}, Inbound: c.Inbound, Outbound: c.Outbound,
			PreviousDate: openapi_types.Date{Time: b}, PreviousInbound: before.Inbound, PreviousOutbound: before.Outbound}
	}
	return out, nil
}

// figures reads the KPIs p may read, each for both periods. The pulse's
// queries count one period per call here (mid_at = from_at): the two may have
// a gap between them when the range ends today.
func (s *Service) figures(ctx context.Context, p *principal.Principal, r Range) (*api.OpsDashboardFigures, error) {
	conv, camp, aiOnly := pulseFields(p, s.deps.AIEnabled != nil && s.deps.AIEnabled(ctx))
	out := &api.OpsDashboardFigures{}
	both := func(dst **api.OpsDashboardMetric, read func(span) (int64, error)) error {
		value, err := read(r.Current)
		if err != nil {
			return err
		}
		previous, err := read(r.Previous)
		if err != nil {
			return err
		}
		if value != 0 || previous != 0 {
			*dst = &api.OpsDashboardMetric{Value: value, Previous: previous}
		}
		return nil
	}
	if conv {
		if err := both(&out.Inbound, func(t span) (int64, error) {
			x, err := s.q.OpsPulseInbound(ctx, db.OpsPulseInboundParams{SinceID: SinceID(t.From), FromAt: t.From, MidAt: t.From, ToAt: t.To})
			return x.Value, err
		}); err != nil {
			return nil, err
		}
		if err := both(&out.Outbound, func(t span) (int64, error) {
			return s.q.OpsDashboardOutbound(ctx, db.OpsDashboardOutboundParams{SinceID: SinceID(t.From), FromAt: t.From, ToAt: t.To})
		}); err != nil {
			return nil, err
		}
		if err := both(&out.FirstResponseSeconds, func(t span) (int64, error) {
			x, err := s.q.OpsPulseFirstResponse(ctx, db.OpsPulseFirstResponseParams{SinceID: SinceID(t.From), FromAt: t.From, MidAt: t.From, ToAt: t.To})
			return x.Value, err
		}); err != nil {
			return nil, err
		}
		if err := both(&out.Closed, func(t span) (int64, error) {
			x, err := s.q.OpsPulseClosed(ctx, db.OpsPulseClosedParams{SinceID: SinceID(t.From), FromAt: t.From, MidAt: t.From, ToAt: t.To})
			return x.Value, err
		}); err != nil {
			return nil, err
		}
	}
	if aiOnly {
		if err := both(&out.AiOnly, func(t span) (int64, error) {
			x, err := s.q.OpsPulseAIOnly(ctx, db.OpsPulseAIOnlyParams{SinceID: SinceID(t.From), FromAt: t.From, MidAt: t.From, ToAt: t.To})
			return x.Value, err
		}); err != nil {
			return nil, err
		}
	}
	if camp {
		read := func(t span) (db.OpsPulseCampaignReadRow, error) {
			return s.q.OpsPulseCampaignRead(ctx, db.OpsPulseCampaignReadParams{SinceID: SinceID(t.From), FromAt: t.From, MidAt: t.From, ToAt: t.To})
		}
		c, err := read(r.Current)
		if err != nil {
			return nil, err
		}
		b, err := read(r.Previous)
		if err != nil {
			return nil, err
		}
		if c.Sent > 0 || b.Sent > 0 {
			out.CampaignSent = &api.OpsDashboardMetric{Value: c.Sent, Previous: b.Sent}
			out.CampaignReadRate = &api.OpsDashboardMetric{Value: basisPoints(c.Read, c.Delivered), Previous: basisPoints(b.Read, b.Delivered)}
		}
	}
	return out, nil
}
