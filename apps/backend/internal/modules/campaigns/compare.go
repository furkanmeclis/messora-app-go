package campaigns

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/metacost"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The comparison of campaigns (docs/CAMPAIGN_ANALYTICS.md "Comparison"):
// campaigns side by side, or groups of campaigns that carry a label. One
// function computes what the panel, the app, the API and the files show.

// Comparison limits.
const (
	MaxCompareColumns = 8
	// MaxCompareCampaigns bounds the campaigns behind the groups.
	MaxCompareCampaigns = 500
)

// CompareWindows are the times after a campaign's start that can be
// compared, in hours; 0 is everything until now.
var CompareWindows = []int{0, 1, 24, 72}

// CompareSelection is what to compare: campaigns, or labels (optionally only
// the campaigns that also carry every label of Within, started in [From, To)).
type CompareSelection struct {
	CampaignIDs []uuid.UUID `json:"campaign_ids,omitempty"`
	LabelIDs    []uuid.UUID `json:"label_ids,omitempty"`
	Within      []uuid.UUID `json:"within,omitempty"`
	From        *time.Time  `json:"from,omitempty"`
	To          *time.Time  `json:"to,omitempty"`
	WindowHours int         `json:"window_hours"`
}

// CompareRate is a share with what it was taken from.
type CompareRate struct {
	Key   string   `json:"key"`
	Count int64    `json:"count"`
	Of    int64    `json:"of"`
	Value *float64 `json:"value"`
}

// Money is an amount in one currency, with what one delivered, read or
// replied message came to. The latter are nil when the column has more than
// one currency.
type Money struct {
	Currency     string   `json:"currency"`
	Amount       string   `json:"amount"`
	PerDelivered *float64 `json:"per_delivered"`
	PerRead      *float64 `json:"per_read"`
	PerReply     *float64 `json:"per_reply"`
}

// FailureCount is why messages failed.
type FailureCount struct {
	Code  string `json:"code"`
	Class string `json:"class"`
	Count int64  `json:"count"`
}

// NamedCount is a count under a name (a button's text).
type NamedCount struct {
	Name  string `json:"name"`
	Count int64  `json:"count"`
}

// HourCount is the replies of one hour after the start (0: the first hour).
type HourCount struct {
	Hour  int   `json:"hour"`
	Count int64 `json:"count"`
}

// Figures are the results of a campaign or of the campaigns of a group. The
// rates of a group come from its summed counts.
type Figures struct {
	Audience  int64          `json:"audience"`
	Blocked   int64          `json:"blocked"`
	Cancelled int64          `json:"cancelled"`
	Pending   int64          `json:"pending"`
	Retrying  int64          `json:"retrying"`
	Unknown   int64          `json:"unknown"`
	Sent      int64          `json:"sent"`
	Delivered int64          `json:"delivered"`
	Read      int64          `json:"read"`
	Replied   int64          `json:"replied"`
	Positive  int64          `json:"positive"`
	Negative  int64          `json:"negative"`
	Neutral   int64          `json:"neutral"`
	OptedOut  int64          `json:"opted_out"`
	Tapped    int64          `json:"tapped"`
	Failed    int64          `json:"failed"`
	Rates     []CompareRate  `json:"rates"`
	Failures  []FailureCount `json:"failures"`
	Buttons   []NamedCount   `json:"buttons"`
	Costs     []Money        `json:"costs"`
	// Unpriced messages have no price in the rate card: the cost is "at least".
	Unpriced int64 `json:"unpriced"`
	// The median minutes from sending to the first reading and first reply.
	ReadMinutes  *float64    `json:"read_minutes"`
	ReplyMinutes *float64    `json:"reply_minutes"`
	ReplyHours   []HourCount `json:"reply_hours"`
	// Untimed are messages that reached somebody before times were kept:
	// they are missing from the counts above.
	Untimed int64 `json:"untimed"`
}

// CompareTemplate is what a campaign sends, as the template is now.
type CompareTemplate struct {
	Name       string            `json:"name"`
	Language   string            `json:"language"`
	Category   string            `json:"category"`
	Header     string            `json:"header"`
	Body       string            `json:"body"`
	Footer     string            `json:"footer"`
	Buttons    []string          `json:"buttons"`
	Components []json.RawMessage `json:"components"`
	Params     json.RawMessage   `json:"params"`
	// Missing: the template no longer exists.
	Missing bool `json:"missing"`
}

// CompareAudience says who a campaign was for.
type CompareAudience struct {
	Kind string `json:"kind"`
	Name string `json:"name"`
}

// CompareCampaign is one campaign of a comparison.
type CompareCampaign struct {
	ID              uuid.UUID       `json:"id"`
	Name            string          `json:"name"`
	Status          string          `json:"status"`
	StartedAt       time.Time       `json:"started_at"`
	FinishedAt      *time.Time      `json:"finished_at"`
	DurationSeconds int64           `json:"duration_seconds"`
	WindowReached   bool            `json:"window_reached"`
	Template        CompareTemplate `json:"template"`
	Audience        CompareAudience `json:"audience"`
	PhoneNumberID   uuid.UUID       `json:"phone_number_id"`
	PhoneNumber     string          `json:"phone_number"`
	Labels          []Label         `json:"labels"`
	Figures         Figures         `json:"figures"`
}

// CompareColumn is one side of the comparison: a campaign, or a label with
// the campaigns behind it.
type CompareColumn struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color"`
	Group string `json:"group"`
	// CampaignIDs are counted in Figures; WaitingIDs started too recently
	// for the window and are not (a single campaign is shown all the same).
	CampaignIDs []uuid.UUID `json:"campaign_ids"`
	WaitingIDs  []uuid.UUID `json:"waiting_ids"`
	Figures     Figures     `json:"figures"`
}

// CompareDifference is something other than the compared question that also
// differs between the columns; Values has one entry per column.
type CompareDifference struct {
	Kind   string     `json:"kind"`
	Values [][]string `json:"values"`
}

// CampaignComparison is the result.
type CampaignComparison struct {
	Kind        string              `json:"kind"`
	WindowHours int                 `json:"window_hours"`
	Timezone    string              `json:"timezone"`
	GeneratedAt time.Time           `json:"generated_at"`
	From        *time.Time          `json:"from"`
	To          *time.Time          `json:"to"`
	Within      []Label             `json:"within"`
	Columns     []CompareColumn     `json:"columns"`
	Campaigns   []CompareCampaign   `json:"campaigns"`
	Chances     []Chance            `json:"chances"`
	Differences []CompareDifference `json:"differences"`
	// People got at least one message; InSeveral got one from more than one
	// column.
	People    int64 `json:"people"`
	InSeveral int64 `json:"in_several"`
	// SharedIDs are campaigns that are in more than one column.
	SharedIDs []uuid.UUID `json:"shared_ids"`
	// LeftOut counts chosen campaigns that have not started or are gone.
	LeftOut int `json:"left_out"`
}

// resultStats is a row of campaign_result_stats. The parts are keyed counts.
type resultStats struct {
	Audience, Blocked, Cancelled, Pending, Retrying, Unknown int64
	Sent, Delivered, Read, Replied                           int64
	Positive, Negative, Neutral, Tapped, Failed, Untimed     int64
	OptedOut                                                 int64             `json:"opted_out"`
	Failures                                                 map[string]string `json:"failures"`
	Buttons                                                  map[string]string `json:"buttons"`
	Costs                                                    map[string]string `json:"costs"`
	ReadMinutes                                              map[string]string `json:"read_minutes"`
	ReplyMinutes                                             map[string]string `json:"reply_minutes"`
	ReplyHours                                               map[string]string `json:"reply_hours"`
}

// tally adds up the results of campaigns.
type tally struct {
	f                                     Figures
	failures, buttons, read, reply, hours map[string]int64
	costs                                 map[string]metacost.Micros
}

func newTally() *tally {
	return &tally{failures: map[string]int64{}, buttons: map[string]int64{}, read: map[string]int64{}, reply: map[string]int64{},
		hours: map[string]int64{}, costs: map[string]metacost.Micros{}}
}

func (t *tally) add(s resultStats, unpriced int64) {
	f := &t.f
	for _, x := range []struct {
		to *int64
		n  int64
	}{{&f.Audience, s.Audience}, {&f.Blocked, s.Blocked}, {&f.Cancelled, s.Cancelled}, {&f.Pending, s.Pending}, {&f.Retrying, s.Retrying},
		{&f.Unknown, s.Unknown}, {&f.Sent, s.Sent}, {&f.Delivered, s.Delivered}, {&f.Read, s.Read}, {&f.Replied, s.Replied},
		{&f.Positive, s.Positive}, {&f.Negative, s.Negative}, {&f.Neutral, s.Neutral}, {&f.OptedOut, s.OptedOut}, {&f.Tapped, s.Tapped},
		{&f.Failed, s.Failed}, {&f.Untimed, s.Untimed}, {&f.Unpriced, unpriced}} {
		*x.to += x.n
	}
	for to, from := range map[*map[string]int64]map[string]string{&t.failures: s.Failures, &t.buttons: s.Buttons, &t.read: s.ReadMinutes,
		&t.reply: s.ReplyMinutes, &t.hours: s.ReplyHours} {
		for k, v := range from {
			n, _ := strconv.ParseInt(v, 10, 64)
			(*to)[k] += n
		}
	}
	for cur, v := range s.Costs {
		n, _ := metacost.ParseMicros(v)
		t.costs[cur] += n
	}
}

// median reads the middle of delays counted by the minute up to six hours
// and by the hour after that (see RefreshCampaignResults).
func median(counts map[string]int64) *float64 {
	type bucket struct{ at, n int64 }
	var bs []bucket
	var total int64
	for k, n := range counts {
		at, _ := strconv.ParseInt(k, 10, 64)
		bs, total = append(bs, bucket{at, n}), total+n
	}
	if total == 0 {
		return nil
	}
	slices.SortFunc(bs, func(a, b bucket) int { return cmp.Compare(a.at, b.at) })
	var seen int64
	for _, b := range bs {
		if seen += b.n; seen*2 >= total {
			m := float64(b.at)
			if b.at >= 360 {
				m = 360 + float64(b.at-360)*60
			}
			return &m
		}
	}
	return nil
}

func rateOf(key string, n, of int64) CompareRate {
	r := CompareRate{Key: key, Count: n, Of: of}
	if of > 0 {
		v := float64(n) / float64(of)
		r.Value = &v
	}
	return r
}

func (t *tally) figures() Figures {
	f := t.f
	f.Rates = []CompareRate{rateOf("delivery", f.Delivered, f.Sent), rateOf("read", f.Read, f.Delivered), rateOf("reply", f.Replied, f.Delivered),
		rateOf("positive", f.Positive, f.Delivered), rateOf("negative", f.Negative, f.Delivered), rateOf("neutral", f.Neutral, f.Delivered),
		rateOf("tap", f.Tapped, f.Delivered), rateOf("opt_out", f.OptedOut, f.Delivered), rateOf("failed", f.Failed, f.Audience-f.Blocked)}
	f.Failures, f.Buttons, f.Costs, f.ReplyHours = []FailureCount{}, []NamedCount{}, []Money{}, []HourCount{}
	for k, n := range t.failures {
		code, class, _ := strings.Cut(k, "|")
		f.Failures = append(f.Failures, FailureCount{Code: code, Class: class, Count: n})
	}
	slices.SortFunc(f.Failures, func(a, b FailureCount) int {
		return cmp.Or(cmp.Compare(b.Count, a.Count), cmp.Compare(a.Code, b.Code), cmp.Compare(a.Class, b.Class))
	})
	for k, n := range t.buttons {
		f.Buttons = append(f.Buttons, NamedCount{Name: k, Count: n})
	}
	slices.SortFunc(f.Buttons, func(a, b NamedCount) int { return cmp.Or(cmp.Compare(b.Count, a.Count), cmp.Compare(a.Name, b.Name)) })
	f.Buttons = f.Buttons[:min(len(f.Buttons), 20)]
	for k, n := range t.hours {
		h, _ := strconv.Atoi(k)
		f.ReplyHours = append(f.ReplyHours, HourCount{Hour: h, Count: n})
	}
	slices.SortFunc(f.ReplyHours, func(a, b HourCount) int { return cmp.Compare(a.Hour, b.Hour) })
	for cur, n := range t.costs {
		m := Money{Currency: cur, Amount: n.String()}
		if len(t.costs) == 1 {
			per := func(of int64) *float64 {
				if of <= 0 {
					return nil
				}
				v := float64(n) / 1e6 / float64(of)
				return &v
			}
			m.PerDelivered, m.PerRead, m.PerReply = per(f.Delivered), per(f.Read), per(f.Replied)
		}
		f.Costs = append(f.Costs, m)
	}
	slices.SortFunc(f.Costs, func(a, b Money) int { return cmp.Compare(a.Currency, b.Currency) })
	f.ReadMinutes, f.ReplyMinutes = median(t.read), median(t.reply)
	return f
}

// within runs the queries of a comparison in a transaction that the database
// stops at end. What was summed before stays kept, so trying again goes on
// from there.
func (s *Service) within(ctx context.Context, end time.Time, fn func(*db.Queries) error) error {
	return s.stopAt(ctx, end, func(_ pgx.Tx, q *db.Queries) error { return fn(q) })
}

// stopAt runs fn in a transaction that the database stops at end.
func (s *Service) stopAt(ctx context.Context, end time.Time, fn func(pgx.Tx, *db.Queries) error) error {
	slow := &apperr.Error{Status: http.StatusConflict, Code: "COMPARE_TOO_SLOW", Message: "This comparison takes too long. Try again in a moment, or choose fewer campaigns or a shorter period."}
	left := time.Until(end).Milliseconds()
	if left <= 0 {
		return slow
	}
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := tx.Exec(ctx, "SELECT set_config('statement_timeout', $1, true)", strconv.FormatInt(left, 10)); err != nil {
			return err
		}
		return fn(tx, q)
	})
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "57014" {
		return slow
	}
	return err
}

// results returns the results of campaigns within hours of their start: the
// kept ones that are still true, the others summed again.
func (s *Service) results(ctx context.Context, ids []uuid.UUID, hours int, end time.Time) (map[uuid.UUID]resultStats, error) {
	out := make(map[uuid.UUID]resultStats, len(ids))
	put := func(id uuid.UUID, raw []byte) error {
		var st resultStats
		if err := json.Unmarshal(raw, &st); err != nil {
			return err
		}
		out[id] = st
		return nil
	}
	w := int32(hours) //nolint:gosec // one of CompareWindows
	var kept []db.CachedCampaignResultsRow
	if err := s.within(ctx, end, func(q *db.Queries) (err error) {
		kept, err = q.CachedCampaignResults(ctx, db.CachedCampaignResultsParams{CampaignIds: ids, WindowHours: w})
		return err
	}); err != nil {
		return nil, err
	}
	for _, r := range kept {
		if err := put(r.CampaignID, r.Stats); err != nil {
			return nil, err
		}
	}
	var rest []uuid.UUID
	for _, id := range ids {
		if _, ok := out[id]; !ok {
			rest = append(rest, id)
		}
	}
	// Locked in one order by everybody who refreshes the same campaigns.
	slices.SortFunc(rest, func(a, b uuid.UUID) int { return slices.Compare(a[:], b[:]) })
	for part := range slices.Chunk(rest, 25) {
		var rows []db.RefreshCampaignResultsRow
		if err := s.within(ctx, end, func(q *db.Queries) (err error) {
			rows, err = q.RefreshCampaignResults(ctx, db.RefreshCampaignResultsParams{CampaignIds: part, WindowHours: w})
			return err
		}); err != nil {
			return nil, err
		}
		for _, r := range rows {
			if err := put(r.CampaignID, r.Stats); err != nil {
				return nil, err
			}
		}
	}
	return out, nil
}

func (sel *CompareSelection) check() error {
	sel.CampaignIDs, sel.LabelIDs, sel.Within = uniqueIDs(sel.CampaignIDs), uniqueIDs(sel.LabelIDs), uniqueIDs(sel.Within)
	switch {
	case !slices.Contains(CompareWindows, sel.WindowHours):
		return apperr.Validation("window_hours", "Compare 1, 24 or 72 hours, or 0 for everything.")
	case (len(sel.CampaignIDs) == 0) == (len(sel.LabelIDs) == 0):
		return apperr.Validation("campaign_ids", "Choose campaigns or labels to compare.")
	case len(sel.CampaignIDs)+len(sel.LabelIDs) > MaxCompareColumns:
		return apperr.Validation("campaign_ids", "Compare at most 8 at once.")
	case len(sel.Within) > MaxCompareColumns:
		return apperr.Validation("within", "Narrow by at most 8 labels.")
	case len(sel.CampaignIDs) > 0 && (len(sel.Within) > 0 || sel.From != nil || sel.To != nil):
		return apperr.Validation("within", "Labels and dates narrow a comparison of labels only.")
	case sel.From != nil && sel.To != nil && !sel.From.Before(*sel.To):
		return apperr.Validation("to", "The end must be after the start.")
	}
	return nil
}

// Compare compares campaigns or labels; zone decides weekdays and hours.
func (s *Service) Compare(ctx context.Context, sel CompareSelection, zone *time.Location) (CampaignComparison, error) {
	if err := sel.check(); err != nil {
		return CampaignComparison{}, err
	}
	now := time.Now()
	out := CampaignComparison{Kind: "campaigns", WindowHours: sel.WindowHours, Timezone: zone.String(), GeneratedAt: now, From: sel.From, To: sel.To,
		Within: []Label{}, Columns: []CompareColumn{}, Campaigns: []CompareCampaign{}, Chances: []Chance{}, Differences: []CompareDifference{},
		SharedIDs: []uuid.UUID{}}
	ids := sel.CampaignIDs
	behind := map[uuid.UUID][]uuid.UUID{} // label → campaigns
	if len(sel.LabelIDs) > 0 {
		out.Kind = "labels"
		all, err := s.Labels(ctx)
		if err != nil {
			return out, err
		}
		byID := map[uuid.UUID]Label{}
		for _, l := range all {
			byID[l.ID] = l
		}
		for _, id := range slices.Concat(sel.LabelIDs, sel.Within) {
			if _, ok := byID[id]; !ok {
				return out, apperr.NotFound("Label not found.")
			}
		}
		for _, id := range sel.Within {
			out.Within = append(out.Within, byID[id])
		}
		for _, id := range sel.LabelIDs {
			l := byID[id]
			out.Columns = append(out.Columns, CompareColumn{ID: id.String(), Name: l.Name, Color: l.Color, Group: l.Group})
		}
		rows, err := s.q.LabelledCampaigns(ctx, db.LabelledCampaignsParams{LabelIds: sel.LabelIDs, FromAt: sel.From, ToAt: sel.To,
			Within: sel.Within, WithinCount: int64(len(sel.Within)), Lim: MaxCompareCampaigns + 1})
		if err != nil {
			return out, err
		}
		if len(rows) > MaxCompareCampaigns {
			return out, apperr.Conflict("COMPARE_TOO_LARGE", "More than 500 campaigns carry these labels; choose a shorter period.")
		}
		ids = nil
		for _, r := range rows {
			behind[r.LabelID] = append(behind[r.LabelID], r.ID)
			if slices.Contains(ids, r.ID) {
				if !slices.Contains(out.SharedIDs, r.ID) {
					out.SharedIDs = append(out.SharedIDs, r.ID)
				}
				continue
			}
			ids = append(ids, r.ID)
		}
	}
	stats, unpriced, err := s.compareCampaigns(ctx, &out, ids, now)
	if err != nil {
		return out, err
	}
	at := map[uuid.UUID]*CompareCampaign{}
	for i := range out.Campaigns {
		at[out.Campaigns[i].ID] = &out.Campaigns[i]
	}
	if out.Kind == "campaigns" {
		out.LeftOut = len(sel.CampaignIDs) - len(out.Campaigns)
		for _, c := range out.Campaigns {
			col := CompareColumn{ID: c.ID.String(), Name: c.Name, CampaignIDs: []uuid.UUID{c.ID}, WaitingIDs: []uuid.UUID{}, Figures: c.Figures}
			if !c.WindowReached {
				col.WaitingIDs = []uuid.UUID{c.ID}
			}
			out.Columns = append(out.Columns, col)
		}
	}
	trials := make([][]uuid.UUID, len(out.Columns)) // the campaigns a test may use
	for i := range out.Columns {
		col := &out.Columns[i]
		if out.Kind == "labels" {
			col.CampaignIDs, col.WaitingIDs = []uuid.UUID{}, []uuid.UUID{}
			t := newTally()
			for _, id := range behind[sel.LabelIDs[i]] {
				if at[id] == nil {
					continue // deleted meanwhile
				}
				if !at[id].WindowReached {
					col.WaitingIDs = append(col.WaitingIDs, id)
					continue
				}
				col.CampaignIDs = append(col.CampaignIDs, id)
				t.add(stats[id], unpriced[id])
			}
			col.Figures = t.figures()
		}
		for _, id := range col.CampaignIDs {
			if at[id].WindowReached {
				trials[i] = append(trials[i], id)
			}
		}
	}
	out.Chances = compareChances(out, trials, stats)
	out.Differences = compareDifferences(out, at, zone)
	if len(out.Columns) > 0 {
		p := db.ComparedPeopleParams{CampaignIds: []uuid.UUID{}, Cols: []int32{}}
		for i, col := range out.Columns {
			for _, id := range col.CampaignIDs {
				p.CampaignIds, p.Cols = append(p.CampaignIds, id), append(p.Cols, int32(i)) //nolint:gosec // at most 8 columns
			}
		}
		var people db.ComparedPeopleRow
		if err := s.within(ctx, now.Add(s.CompareLimit), func(q *db.Queries) (err error) {
			people, err = q.ComparedPeople(ctx, p)
			return err
		}); err != nil {
			return out, err
		}
		out.People, out.InSeveral = people.People, people.Several
	}
	return out, nil
}

// compareCampaigns reads the started campaigns among ids, in that order.
func (s *Service) compareCampaigns(ctx context.Context, out *CampaignComparison, ids []uuid.UUID, now time.Time) (map[uuid.UUID]resultStats, map[uuid.UUID]int64, error) {
	unpriced := map[uuid.UUID]int64{}
	rows, err := s.q.CampaignsByIDs(ctx, ids)
	if err != nil {
		return nil, nil, err
	}
	byID := map[uuid.UUID]db.Campaign{}
	var numbers, audiences []uuid.UUID
	for _, c := range rows {
		if c.StartedAt == nil {
			continue
		}
		byID[c.ID] = c
		numbers = append(numbers, c.PhoneNumberID)
		var a Audience
		_ = json.Unmarshal(c.Audience, &a)
		for _, p := range []*uuid.UUID{a.SegmentID, a.GroupID, a.TagID} {
			if p != nil {
				audiences = append(audiences, *p)
			}
		}
	}
	ids = slices.DeleteFunc(slices.Clone(ids), func(id uuid.UUID) bool { _, ok := byID[id]; return !ok })
	if len(ids) == 0 {
		return map[uuid.UUID]resultStats{}, unpriced, nil
	}
	stats, err := s.results(ctx, ids, out.WindowHours, now.Add(s.CompareLimit))
	if err != nil {
		return nil, nil, err
	}
	labels, err := labelsOf(ctx, s.q, ids)
	if err != nil {
		return nil, nil, err
	}
	ks, err := s.q.ListCampaignCounters(ctx, ids)
	if err != nil {
		return nil, nil, err
	}
	for _, k := range ks {
		unpriced[k.CampaignID] = k.Unpriced
	}
	tpls := map[uuid.UUID]db.ComparedTemplatesRow{}
	ts, err := s.q.ComparedTemplates(ctx, ids)
	if err != nil {
		return nil, nil, err
	}
	for _, t := range ts {
		tpls[t.CampaignID] = t
	}
	phones := map[uuid.UUID]string{}
	ns, err := s.q.ComparedNumbers(ctx, uniqueIDs(numbers))
	if err != nil {
		return nil, nil, err
	}
	for _, n := range ns {
		phones[n.ID] = strings.TrimSpace(n.VerifiedName + " " + n.DisplayPhoneNumber)
	}
	names := map[uuid.UUID]string{}
	as, err := s.q.AudienceNames(ctx, uniqueIDs(audiences))
	if err != nil {
		return nil, nil, err
	}
	for _, a := range as {
		names[a.ID] = a.Name
	}
	for _, id := range ids {
		c := byID[id]
		end := now
		if c.FinishedAt != nil {
			end = *c.FinishedAt
		}
		t := newTally()
		t.add(stats[id], unpriced[id])
		x := CompareCampaign{ID: id, Name: c.Name, Status: c.Status, StartedAt: *c.StartedAt, FinishedAt: c.FinishedAt,
			DurationSeconds: int64(max(0, end.Sub(*c.StartedAt).Seconds())),
			WindowReached:   !now.Before(c.StartedAt.Add(time.Duration(out.WindowHours) * time.Hour)),
			Template:        compareTemplate(c, tpls[id]), Audience: compareAudience(c.Audience, names),
			PhoneNumberID: c.PhoneNumberID, PhoneNumber: phones[c.PhoneNumberID], Labels: labels[id], Figures: t.figures()}
		if x.Labels == nil {
			x.Labels = []Label{}
		}
		out.Campaigns = append(out.Campaigns, x)
	}
	return stats, unpriced, nil
}

func compareAudience(raw []byte, names map[uuid.UUID]string) CompareAudience {
	var a Audience
	_ = json.Unmarshal(raw, &a)
	switch {
	case a.SegmentID != nil:
		return CompareAudience{"segment", names[*a.SegmentID]}
	case a.GroupID != nil:
		return CompareAudience{"group", names[*a.GroupID]}
	case a.TagID != nil:
		return CompareAudience{"tag", names[*a.TagID]}
	case a.PreviousCampaign != nil:
		return CompareAudience{"previous_campaign", ""}
	case len(a.ContactIDs) > 0:
		return CompareAudience{"contacts", ""}
	}
	return CompareAudience{"all", ""}
}

func compareTemplate(c db.Campaign, t db.ComparedTemplatesRow) CompareTemplate {
	out := CompareTemplate{Name: c.TemplateName, Language: c.TemplateLanguage, Category: strings.ToLower(t.Category), Header: "none",
		Buttons: []string{}, Components: []json.RawMessage{}, Params: c.TemplateParams, Missing: len(t.Components) == 0}
	if len(out.Params) == 0 {
		out.Params = json.RawMessage(`{}`)
	}
	_ = json.Unmarshal(t.Components, &out.Components)
	var comps []struct {
		Type, Format, Text string
		Buttons            []struct{ Type, Text string }
	}
	_ = json.Unmarshal(t.Components, &comps)
	for _, x := range comps {
		switch strings.ToUpper(x.Type) {
		case "HEADER":
			out.Header = strings.ToLower(cmp.Or(x.Format, "text"))
		case "BODY":
			out.Body = x.Text
		case "FOOTER":
			out.Footer = x.Text
		case "BUTTONS":
			for _, b := range x.Buttons {
				out.Buttons = append(out.Buttons, cmp.Or(b.Text, strings.ToLower(b.Type)))
			}
		}
	}
	return out
}

// compareChances tests the main rates over the columns that have campaigns
// whose window is over.
func compareChances(out CampaignComparison, trials [][]uuid.UUID, stats map[uuid.UUID]resultStats) []Chance {
	if len(out.Columns) < 2 {
		return []Chance{}
	}
	metrics := []struct {
		key string
		of  func(resultStats) trial
	}{
		{"delivery", func(s resultStats) trial { return trial{s.Delivered, s.Sent} }},
		{"read", func(s resultStats) trial { return trial{s.Read, s.Delivered} }},
		{"reply", func(s resultStats) trial { return trial{s.Replied, s.Delivered} }},
		{"positive", func(s resultStats) trial { return trial{s.Positive, s.Delivered} }},
		{"opt_out", func(s resultStats) trial { return trial{s.OptedOut, s.Delivered} }},
	}
	res, tested := make([]Chance, len(metrics)), make([]bool, len(metrics))
	for i, m := range metrics {
		if len(out.SharedIDs) > 0 {
			res[i] = Chance{Metric: m.key, Verdict: VerdictShared}
			continue
		}
		var ids []string
		var cols [][]trial
		for j, camps := range trials {
			if len(camps) == 0 {
				continue
			}
			var c []trial
			for _, id := range camps {
				c = append(c, m.of(stats[id]))
			}
			ids, cols = append(ids, out.Columns[j].ID), append(cols, c)
		}
		res[i], tested[i] = chanceOf(m.key, ids, cols)
	}
	return chances(res, tested)
}

// maxDifferenceValues is how many values a difference names per column.
const maxDifferenceValues = 6

// compareDifferences lists what else is not the same on every side.
func compareDifferences(out CampaignComparison, at map[uuid.UUID]*CompareCampaign, zone *time.Location) []CompareDifference {
	res := []CompareDifference{}
	if len(out.Columns) < 2 {
		return res
	}
	each := func(col CompareColumn, f func(*CompareCampaign)) {
		for _, id := range col.CampaignIDs {
			f(at[id])
		}
	}
	mean := func(col CompareColumn, f func(*CompareCampaign) float64) float64 {
		total := 0.0
		each(col, func(c *CompareCampaign) { total += f(c) })
		return total / float64(max(1, len(col.CampaignIDs)))
	}
	// apart is the largest distance between the columns' means, and ratio
	// the largest one by the smallest.
	apart := func(f func(*CompareCampaign) float64) (gap, ratio float64) {
		low, high := math.Inf(1), math.Inf(-1)
		for _, col := range out.Columns {
			if len(col.CampaignIDs) > 0 {
				m := mean(col, f)
				low, high = min(low, m), max(high, m)
			}
		}
		return high - low, high / max(low, 1)
	}
	add := func(kind string, always bool, f func(*CompareCampaign) string) {
		d := CompareDifference{Kind: kind}
		var first []string
		differs, seen := false, false
		for _, col := range out.Columns {
			vals := []string{}
			each(col, func(c *CompareCampaign) {
				if v := f(c); !slices.Contains(vals, v) {
					vals = append(vals, v)
				}
			})
			slices.Sort(vals)
			if len(vals) > 0 {
				if seen && !slices.Equal(vals, first) {
					differs = true
				}
				if !seen {
					first, seen = vals, true
				}
			}
			d.Values = append(d.Values, vals[:min(len(vals), maxDifferenceValues)])
		}
		if differs || always {
			res = append(res, d)
		}
	}
	add("audience", false, func(c *CompareCampaign) string { return c.Audience.Kind + ":" + c.Audience.Name })
	add("phone_number", false, func(c *CompareCampaign) string { return c.PhoneNumber })
	add("category", false, func(c *CompareCampaign) string { return c.Template.Category })
	add("language", false, func(c *CompareCampaign) string { return c.Template.Language })
	add("header", false, func(c *CompareCampaign) string { return c.Template.Header })
	add("buttons", false, func(c *CompareCampaign) string { return strings.Join(c.Template.Buttons, " · ") })
	add("weekday", false, func(c *CompareCampaign) string { return strconv.Itoa((int(c.StartedAt.In(zone).Weekday())+6)%7 + 1) })
	hour := func(c *CompareCampaign) float64 {
		l := c.StartedAt.In(zone)
		return float64(l.Hour()) + float64(l.Minute())/60
	}
	if gap, _ := apart(hour); gap >= 3 {
		add("hour", true, func(c *CompareCampaign) string { return c.StartedAt.In(zone).Format("15:04") })
	}
	if gap, _ := apart(func(c *CompareCampaign) float64 { return float64(c.StartedAt.Unix()) }); gap >= 14*24*3600 {
		add("period", true, func(c *CompareCampaign) string { return c.StartedAt.In(zone).Format(time.DateOnly) })
	}
	secs := func(c *CompareCampaign) float64 { return float64(c.DurationSeconds) }
	if gap, ratio := apart(secs); gap >= 3600 && ratio >= 3 {
		add("duration", true, func(c *CompareCampaign) string { return strconv.FormatInt(c.DurationSeconds, 10) })
	}
	if out.WindowHours == 0 {
		// Without a window a young campaign had less time to be answered.
		age := func(c *CompareCampaign) float64 { return out.GeneratedAt.Sub(c.StartedAt).Hours() }
		young := slices.ContainsFunc(out.Campaigns, func(c CompareCampaign) bool { return age(&c) < 72 })
		if gap, _ := apart(age); young && gap >= 6 {
			add("age", true, func(c *CompareCampaign) string { return strconv.Itoa(int(age(c))) })
		}
	}
	return res
}
