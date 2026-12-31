package routines

import "time"

// Schedule is when a routine is due: on these days (bit 0 = Monday) at this
// minute of the day, on the clocks of a place.
type Schedule struct {
	Days     int64
	Minute   int
	Location *time.Location
}

func (s Schedule) on(d time.Weekday) bool { return s.Days&(1<<((int(d)+6)%7)) != 0 }

// at is the moment of the schedule on a calendar day. Every day has exactly
// one, also those on which the clocks change: a time the clocks skip is the
// moment they jump, and one they show twice is the first of the two.
func (s Schedule) at(year int, month time.Month, day int) time.Time {
	t := time.Date(year, month, day, s.Minute/60, s.Minute%60, 0, 0, s.Location)
	start, end := t.ZoneBounds()
	if t.Hour()*60+t.Minute() != s.Minute {
		// Skipped: t lies on one side of the jump, by at most its length.
		if !end.IsZero() && end.Sub(t) < 3*time.Hour && end.After(t) {
			return end
		}
		return start
	}
	if !start.IsZero() {
		// Shown before the clocks went back as well?
		_, now := t.Zone()
		_, before := start.Add(-time.Second).Zone()
		if first := t.Add(-time.Duration(before-now) * time.Second); before > now && first.Before(start) {
			return first
		}
	}
	return t
}

// Next is the first moment after t.
func (s Schedule) Next(t time.Time) time.Time {
	y, m, d := t.In(s.Location).Date()
	for i := 0; ; i++ {
		day := time.Date(y, m, d+i, 12, 0, 0, 0, time.UTC)
		if at := s.at(day.Date()); s.on(day.Weekday()) && at.After(t) {
			return at.UTC()
		}
	}
}

// Prev is the last moment before t.
func (s Schedule) Prev(t time.Time) time.Time {
	y, m, d := t.In(s.Location).Date()
	for i := 0; ; i++ {
		day := time.Date(y, m, d-i, 12, 0, 0, 0, time.UTC)
		if at := s.at(day.Date()); s.on(day.Weekday()) && at.Before(t) {
			return at.UTC()
		}
	}
}

// PerMonth is about how often it is due in a month.
func (s Schedule) PerMonth() float64 {
	n := 0
	for i := range 7 {
		if s.Days&(1<<i) != 0 {
			n++
		}
	}
	return float64(n) * 365 / 7 / 12
}
