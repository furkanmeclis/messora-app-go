package campaigns

import (
	"testing"
	"time"
)

func zone(t *testing.T, name string) *time.Location {
	t.Helper()
	z, err := time.LoadLocation(name)
	if err != nil {
		t.Fatal(err)
	}
	return z
}

func clocks(bounds []time.Time, z *time.Location) []string {
	out := make([]string, len(bounds))
	for i, b := range bounds {
		out[i] = b.In(z).Format("02 15:04")
	}
	return out
}

func TestSeriesBoundsFollowTheClock(t *testing.T) {
	at := func(z *time.Location, s string) time.Time {
		v, err := time.ParseInLocation("2006-01-02 15:04:05", s, z)
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	for _, c := range []struct {
		name, zone, from, to string
		step                 time.Duration
		want                 []string
	}{
		{"one minute", "UTC", "2026-05-05 10:07:31", "2026-05-05 10:09:00", time.Minute, []string{"05 10:07", "05 10:08", "05 10:09"}},
		{"five minutes", "Europe/Istanbul", "2026-05-05 10:07:31", "2026-05-05 10:15:01", 5 * time.Minute, []string{"05 10:05", "05 10:10", "05 10:15", "05 10:20"}},
		{"ten minutes over midnight", "Europe/Istanbul", "2026-05-05 23:49:59", "2026-05-06 00:05:00", 10 * time.Minute, []string{"05 23:40", "05 23:50", "06 00:00", "06 00:10"}},
		{"half hours at +05:45", "Asia/Kathmandu", "2026-05-05 10:07:31", "2026-05-05 11:00:00", 30 * time.Minute, []string{"05 10:00", "05 10:30", "05 11:00"}},
		{"hours at +05:30", "Asia/Kolkata", "2026-05-05 10:07:31", "2026-05-05 12:00:00", time.Hour, []string{"05 10:00", "05 11:00", "05 12:00"}},
		{"ten minutes at +05:45", "Asia/Kathmandu", "2026-05-05 10:07:31", "2026-05-05 10:15:00", 10 * time.Minute, []string{"05 10:00", "05 10:10", "05 10:20"}},
		{"the skipped hour", "Europe/Berlin", "2026-03-29 00:30:00", "2026-03-29 05:00:00", time.Hour, []string{"29 00:00", "29 01:00", "29 03:00", "29 04:00", "29 05:00"}},
		{"the hour that comes twice", "Europe/Berlin", "2026-10-25 01:00:00", "2026-10-25 04:00:00", time.Hour, []string{"25 01:00", "25 02:00", "25 02:00", "25 03:00", "25 04:00"}},
		{"a change of half an hour", "Australia/Lord_Howe", "2026-10-04 01:00:00", "2026-10-04 04:00:00", time.Hour, []string{"04 01:00", "04 02:30", "04 03:00", "04 04:00"}},
		{"days over a change", "Europe/Berlin", "2026-03-28 13:00:00", "2026-03-30 08:00:00", 0, []string{"28 00:00", "29 00:00", "30 00:00", "31 00:00"}},
		{"a day without midnight", "Africa/Cairo", "2026-04-23 13:00:00", "2026-04-25 08:00:00", 0, []string{"23 00:00", "24 01:00", "25 00:00", "26 00:00"}},
		{"a day with two midnights", "America/Havana", "2024-11-02 13:00:00", "2024-11-04 08:00:00", 0, []string{"02 00:00", "03 00:00", "04 00:00", "05 00:00"}},
	} {
		z := zone(t, c.zone)
		b := seriesBounds(at(z, c.from), at(z, c.to), c.step, z)
		got := clocks(b, z)
		if len(got) != len(c.want) {
			t.Errorf("%s: %v, want %v", c.name, got, c.want)
			continue
		}
		for i := range got {
			if got[i] != c.want[i] {
				t.Errorf("%s: %v, want %v", c.name, got, c.want)
				break
			}
		}
		for i := 1; i < len(b); i++ {
			if !b[i].After(b[i-1]) {
				t.Errorf("%s: bounds do not ascend: %v", c.name, got)
			}
		}
	}
	// The days around the changes are as long as they really are.
	z := zone(t, "Europe/Berlin")
	for from, hours := range map[string]float64{"2026-03-29 12:00:00": 23, "2026-10-25 12:00:00": 25} {
		b := seriesBounds(at(z, from), at(z, from).Add(time.Second), 0, z)
		if h := b[1].Sub(b[0]).Hours(); h != hours {
			t.Errorf("%s has %v hours, want %v", from, h, hours)
		}
	}
	z = zone(t, "America/Havana")
	b := seriesBounds(at(z, "2024-11-03 12:00:00"), at(z, "2024-11-03 13:00:00"), 0, z)
	if h := b[1].Sub(b[0]).Hours(); h != 25 {
		t.Errorf("Havana's day has %v hours, want 25", h)
	}
}

func TestSeriesPlan(t *testing.T) {
	first := time.Date(2026, 5, 5, 10, 7, 31, 0, time.UTC)
	for _, c := range []struct {
		name          string
		span          time.Duration
		interval, rng string
		want          string
		points        int
		offered       string
		ranges        int
	}{
		{"a few minutes", 4 * time.Minute, IntervalAuto, RangeAll, Interval1m, 5, "1m 5m 10m", 2},
		{"one moment", 0, IntervalAuto, RangeAll, Interval1m, 1, "1m", 2},
		{"a day", 24 * time.Hour, IntervalAuto, RangeAll, Interval30m, 49, "5m 10m 30m 1h 1d", 3},
		{"the first hour of a week", 7 * 24 * time.Hour, IntervalAuto, RangeFirstHour, Interval1m, 61, "1m 5m 10m 30m 1h", 4},
		{"the first day of a week", 7 * 24 * time.Hour, IntervalAuto, RangeFirstDay, Interval30m, 49, "5m 10m 30m 1h 1d", 4},
		{"a week", 7 * 24 * time.Hour, IntervalAuto, RangeAll, Interval1d, 8, "30m 1h 1d", 4},
		{"too fine", 7 * 24 * time.Hour, Interval1m, RangeAll, Interval30m, 337, "30m 1h 1d", 4},
		{"asked for days", 4 * time.Minute, Interval1d, RangeAll, Interval1d, 1, "1m 5m 10m", 2},
		{"years", 1000 * 24 * time.Hour, IntervalAuto, RangeAll, Interval1d, SeriesMaxPoints, "1d", 4},
	} {
		in := SeriesRequest{Interval: c.interval, Range: c.rng, Zone: time.UTC}
		if err := in.validate(); err != nil {
			t.Fatal(err)
		}
		o := Series{First: first, Last: first.Add(c.span)}
		b := o.plan(in, o.Last)
		offered := ""
		for i, v := range o.Intervals {
			if i > 0 {
				offered += " "
			}
			offered += v.Interval
			if v.Points > SeriesMaxPoints {
				t.Errorf("%s: %s makes %d points", c.name, v.Interval, v.Points)
			}
		}
		if o.Interval != c.want || len(o.Points) != c.points || len(b) != c.points+1 || offered != c.offered || len(o.Ranges) != c.ranges {
			t.Errorf("%s: %s with %d points, offered %q, ranges %v", c.name, o.Interval, len(o.Points), offered, o.Ranges)
		}
	}
}

func TestSeriesRequestIsChecked(t *testing.T) {
	now := time.Now()
	for name, in := range map[string]SeriesRequest{
		"interval":         {Interval: "2m"},
		"range":            {Range: "last_week"},
		"custom without":   {Range: RangeCustom, From: now},
		"custom backwards": {Range: RangeCustom, From: now, To: now},
		"custom too long":  {Range: RangeCustom, From: now, To: now.Add(367 * 24 * time.Hour)},
		"from without":     {From: now},
	} {
		if in.validate() == nil {
			t.Errorf("%s: accepted", name)
		}
	}
	in := SeriesRequest{}
	if err := in.validate(); err != nil || in.Interval != IntervalAuto || in.Range != RangeAll {
		t.Errorf("defaults: %+v, %v", in, err)
	}
}
