package campaigns

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The campaign's activity over time in buckets of a chosen width, computed
// from the recipient rows (so every past campaign has it). The buckets
// follow the clock of the workspace's time zone: Go builds their bounds,
// PostgreSQL only sorts the events into them. See docs/CAMPAIGN_ANALYTICS.md
// "Activity over time".

// Series intervals, the finest first. IntervalAuto lets the server choose.
const (
	IntervalAuto = "auto"
	Interval1m   = "1m"
	Interval5m   = "5m"
	Interval10m  = "10m"
	Interval30m  = "30m"
	Interval1h   = "1h"
	Interval1d   = "1d"
)

// Series ranges.
const (
	RangeAll       = "all"
	RangeFirstHour = "first_hour"
	RangeFirstDay  = "first_day"
	RangeCustom    = "custom"
)

const (
	// SeriesMaxPoints is the most buckets a series has.
	SeriesMaxPoints = 400
	// seriesAutoPoints is the most buckets the automatic interval makes.
	seriesAutoPoints = 100
	// seriesMaxSpan is the longest custom range.
	seriesMaxSpan = 366 * 24 * time.Hour
)

var seriesIntervals = []struct {
	key  string
	step time.Duration // 0: a calendar day
}{
	{Interval1m, time.Minute}, {Interval5m, 5 * time.Minute}, {Interval10m, 10 * time.Minute},
	{Interval30m, 30 * time.Minute}, {Interval1h, time.Hour}, {Interval1d, 0},
}

// SeriesRequest asks for a campaign's series. The zero value is the whole
// campaign at the automatic interval in the workspace's time zone.
type SeriesRequest struct {
	Interval string
	Range    string
	// From and To bound RangeCustom (From inclusive, To exclusive).
	From, To time.Time
	// Zone overrides the workspace's time zone.
	Zone *time.Location
}

// SeriesCounts are the people who reached each step.
type SeriesCounts struct {
	Sent, Delivered, Read, Replied, Failed int64
}

func (c *SeriesCounts) add(o SeriesCounts) {
	c.Sent += o.Sent
	c.Delivered += o.Delivered
	c.Read += o.Read
	c.Replied += o.Replied
	c.Failed += o.Failed
}

// SeriesPoint is one bucket: from At to the next point's At (the last one
// to the series' To).
type SeriesPoint struct {
	At time.Time
	SeriesCounts
}

// SeriesInterval is an interval that suits the range, with its buckets.
type SeriesInterval struct {
	Interval string
	Points   int
}

// Series is a campaign's activity over time.
type Series struct {
	// Interval is the one used: never auto, and a coarser one than asked for
	// when that would make more than SeriesMaxPoints buckets.
	Interval string
	Range    string
	Zone     *time.Location
	// From and To are whole buckets around the range.
	From, To time.Time
	// First and Last are the campaign's first and last event (zero: none).
	First, Last time.Time
	Intervals   []SeriesInterval
	Ranges      []string
	// Points has every bucket, those without events as zeros.
	Points []SeriesPoint
	// Before counts what happened before From (a cumulative chart starts
	// there), Total the whole campaign whatever the range.
	Before, Total SeriesCounts
}

// TimeSeries returns the activity of campaign id over time.
func (s *Service) TimeSeries(ctx context.Context, id uuid.UUID, in SeriesRequest) (Series, error) {
	if err := in.validate(); err != nil {
		return Series{}, err
	}
	c, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return Series{}, apperr.NotFound("Campaign not found.")
	}
	if err != nil {
		return Series{}, err
	}
	if in.Zone == nil {
		in.Zone = s.pdfMeta(ctx).Zone
	}
	out := Series{Interval: in.Interval, Range: in.Range, Zone: in.Zone, Intervals: []SeriesInterval{}, Ranges: []string{}, Points: []SeriesPoint{}}
	act, err := s.q.CampaignActivity(ctx, id)
	if err != nil {
		return Series{}, err
	}
	if act.Events == 0 {
		if out.Interval == IntervalAuto {
			out.Interval = Interval1m
		}
		return out, nil
	}
	out.First, out.Last = act.FirstAt, act.LastAt
	end := act.LastAt
	if now := time.Now(); now.After(end) && slices.Contains([]string{"preparing", "running", "paused_limit"}, c.Status) {
		end = now // still sending: a quiet spell shows up to now
	}
	bounds := out.plan(in, end)
	rows, err := s.q.CampaignSeries(ctx, db.CampaignSeriesParams{CampaignID: id, Bounds: bounds})
	if err != nil {
		return Series{}, err
	}
	for _, r := range rows {
		k := SeriesCounts{Sent: r.Sent, Delivered: r.Delivered, Read: r.Read, Replied: r.Replied, Failed: r.Failed}
		out.Total.add(k)
		switch {
		case r.Bucket == 0:
			out.Before = k
		case int(r.Bucket) <= len(out.Points):
			out.Points[r.Bucket-1].SeriesCounts = k
		}
	}
	return out, nil
}

// validate fills the defaults in and checks the request.
func (in *SeriesRequest) validate() error {
	if in.Interval == "" {
		in.Interval = IntervalAuto
	}
	if in.Interval != IntervalAuto && intervalIndex(in.Interval) < 0 {
		return apperr.Validation("interval", "Unknown interval.")
	}
	if in.Range == "" {
		in.Range = RangeAll
	}
	switch in.Range {
	case RangeAll, RangeFirstHour, RangeFirstDay:
		if !in.From.IsZero() || !in.To.IsZero() {
			return apperr.Validation("range", "from and to need range=custom.")
		}
	case RangeCustom:
		if in.From.IsZero() || in.To.IsZero() {
			return apperr.Validation("range", "A custom range needs from and to.")
		}
		if !in.From.Before(in.To) {
			return apperr.Validation("to", "The end must be after the start.")
		}
		if in.To.Sub(in.From) > seriesMaxSpan {
			return apperr.Validation("to", "A range has at most 366 days.")
		}
	default:
		return apperr.Validation("range", "Unknown range.")
	}
	return nil
}

func intervalIndex(key string) int {
	for i, v := range seriesIntervals {
		if v.key == key {
			return i
		}
	}
	return -1
}

// plan chooses the range up to the last moment end and the interval, fills
// the empty buckets in and returns their bounds: one more than there are
// buckets.
func (o *Series) plan(in SeriesRequest, end time.Time) []time.Time {
	// Bounds are exclusive at the end; timestamps have microseconds.
	from, to := o.First, end.Add(time.Microsecond)
	switch in.Range {
	case RangeFirstHour:
		to = earlier(to, from.Add(time.Hour))
	case RangeFirstDay:
		to = earlier(to, from.Add(24*time.Hour))
	case RangeCustom:
		from, to = in.From, in.To
	}
	if end.Sub(o.First) > time.Hour {
		o.Ranges = append(o.Ranges, RangeFirstHour)
	}
	if end.Sub(o.First) > 24*time.Hour {
		o.Ranges = append(o.Ranges, RangeFirstDay)
	}
	o.Ranges = append(o.Ranges, RangeAll, RangeCustom)

	asked := intervalIndex(in.Interval) // -1: auto
	var bounds []time.Time
	for i, v := range seriesIntervals {
		b := seriesBounds(from, to, v.step, in.Zone)
		n, last := len(b)-1, i == len(seriesIntervals)-1
		if n > SeriesMaxPoints {
			if !last {
				continue
			}
			// Years of late reads: the first days stay, Total has the rest.
			b, n = b[:SeriesMaxPoints+1], SeriesMaxPoints
		}
		// One bucket says nothing over time, unless nothing is finer.
		if n >= 2 || len(o.Intervals) == 0 {
			o.Intervals = append(o.Intervals, SeriesInterval{Interval: v.key, Points: n})
		}
		if bounds == nil && (i >= asked && asked >= 0 || asked < 0 && (n <= seriesAutoPoints || last)) {
			o.Interval, bounds = v.key, b
		}
	}
	o.From, o.To = bounds[0], bounds[len(bounds)-1]
	o.Points = make([]SeriesPoint, len(bounds)-1)
	for i := range o.Points {
		o.Points[i].At = bounds[i]
	}
	return bounds
}

func earlier(a, b time.Time) time.Time {
	if a.Before(b) {
		return a
	}
	return b
}

// seriesBounds are the bucket bounds that cover [from, to) on zone's clock
// (step 0: calendar days). It stops after SeriesMaxPoints+1 buckets.
func seriesBounds(from, to time.Time, step time.Duration, zone *time.Location) []time.Time {
	at := floorStep(from, step, zone)
	out := []time.Time{at}
	for at.Before(to) && len(out) <= SeriesMaxPoints+1 {
		at = nextStep(at, step, zone)
		out = append(out, at)
	}
	return out
}

func floorStep(t time.Time, step time.Duration, zone *time.Location) time.Time {
	t = t.In(zone)
	if step == 0 {
		return startOfDay(t.Year(), t.Month(), t.Day(), zone)
	}
	out := t.Add(-sinceStep(t, step))
	// A clock change of half an hour (Lord Howe) starts a bucket of its own.
	if change, _ := t.ZoneBounds(); !change.IsZero() && out.Before(change) {
		return change
	}
	return out
}

func nextStep(t time.Time, step time.Duration, zone *time.Location) time.Time {
	t = t.In(zone)
	if step == 0 {
		return startOfDay(t.Year(), t.Month(), t.Day()+1, zone)
	}
	return t.Add(step - sinceStep(t, step))
}

// sinceStep is the time since the last multiple of step on t's clock.
func sinceStep(t time.Time, step time.Duration) time.Duration {
	clock := time.Duration(t.Hour())*time.Hour + time.Duration(t.Minute())*time.Minute +
		time.Duration(t.Second())*time.Second + time.Duration(t.Nanosecond())
	return clock % step
}

// startOfDay is the first instant of a day: where the clock skips midnight
// that is the change itself, where midnight comes twice it is the first.
func startOfDay(y int, m time.Month, d int, zone *time.Location) time.Time {
	noon := time.Date(y, m, d, 12, 0, 0, 0, zone)
	t := time.Date(y, m, d, 0, 0, 0, 0, zone)
	if t.Day() != noon.Day() {
		_, t = t.ZoneBounds()
		return t.In(zone)
	}
	if first := t.Add(-time.Hour); first.Day() == noon.Day() {
		return first
	}
	return t
}
