// Package businesshours is a weekly calendar of opening times: the
// departments' business hours (SLA clocks) and the automations' "outside
// working hours" condition.
package businesshours

import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"
)

// Span is an opening of a day, "HH:MM" to "HH:MM" ("24:00" ends at
// midnight), end after start.
type Span struct {
	Start string `json:"start"`
	End   string `json:"end"`
}

// Hours are weekly opening times (e.g. departments.business_hours): at most 3 spans a day, days by their three-letter English names. Nil
// Hours count around the clock.
type Hours struct {
	Days map[time.Weekday][]Span
}

var dayNames = map[string]time.Weekday{"sun": time.Sunday, "mon": time.Monday, "tue": time.Tuesday, "wed": time.Wednesday,
	"thu": time.Thursday, "fri": time.Friday, "sat": time.Saturday}

// minutes parses "HH:MM" (00:00–24:00) into minutes after midnight.
func minutes(s string) (int, error) {
	var h, m int
	if len(s) != 5 || s[2] != ':' {
		return 0, fmt.Errorf("%q is not HH:MM", s)
	}
	if _, err := fmt.Sscanf(s, "%02d:%02d", &h, &m); err != nil || h > 24 || m > 59 || (h == 24 && m != 0) {
		return 0, fmt.Errorf("%q is not HH:MM", s)
	}
	return h*60 + m, nil
}

// ParseHours reads business hours; empty input (or JSON null) is nil
// Hours, around the clock.
func ParseHours(raw []byte) (*Hours, error) {
	if len(raw) == 0 || string(raw) == "null" {
		return nil, nil
	}
	var in map[string][]Span
	if err := json.Unmarshal(raw, &in); err != nil {
		return nil, errors.New("business hours are an object of days, each a list of {start, end}")
	}
	h := &Hours{Days: map[time.Weekday][]Span{}}
	for name, spans := range in {
		day, ok := dayNames[name]
		if !ok {
			return nil, fmt.Errorf("unknown day %q (use mon, tue, wed, thu, fri, sat, sun)", name)
		}
		if len(spans) > 3 {
			return nil, fmt.Errorf("%s: at most 3 spans a day", name)
		}
		type span struct{ s, e int }
		var parsed []span
		for _, sp := range spans {
			s, err := minutes(sp.Start)
			if err != nil {
				return nil, fmt.Errorf("%s: %w", name, err)
			}
			e, err := minutes(sp.End)
			if err != nil {
				return nil, fmt.Errorf("%s: %w", name, err)
			}
			if e <= s {
				return nil, fmt.Errorf("%s: a span ends after it starts", name)
			}
			parsed = append(parsed, span{s, e})
		}
		slices.SortFunc(parsed, func(a, b span) int { return a.s - b.s })
		for i := 1; i < len(parsed); i++ {
			if parsed[i].s < parsed[i-1].e {
				return nil, fmt.Errorf("%s: spans overlap", name)
			}
		}
		out := make([]Span, len(parsed))
		for i, p := range parsed {
			out[i] = Span{Start: fmt.Sprintf("%02d:%02d", p.s/60, p.s%60), End: fmt.Sprintf("%02d:%02d", p.e/60, p.e%60)}
		}
		if len(out) > 0 {
			h.Days[day] = out
		}
	}
	if len(h.Days) == 0 {
		return nil, errors.New("business hours need at least one span")
	}
	return h, nil
}

// maxDays bounds the walk through the calendar (an SLA target is never
// more than a year of business time).
const maxDays = 800

// openings are the absolute [start, end) of day's spans in loc.
func (h *Hours) openings(day time.Time, loc *time.Location) [][2]time.Time {
	y, m, d := day.Date()
	var out [][2]time.Time
	for _, sp := range h.Days[day.Weekday()] {
		s, _ := minutes(sp.Start)
		e, _ := minutes(sp.End)
		out = append(out, [2]time.Time{time.Date(y, m, d, s/60, s%60, 0, 0, loc), time.Date(y, m, d, e/60, e%60, 0, 0, loc)})
	}
	return out
}

// Open reports whether at is inside an opening. Nil Hours are always open.
func (h *Hours) Open(at time.Time, loc *time.Location) bool {
	if h == nil {
		return true
	}
	for _, o := range h.openings(at.In(loc), loc) {
		if !at.Before(o[0]) && at.Before(o[1]) {
			return true
		}
	}
	return false
}

// Add is the moment d of business time after from.
func (h *Hours) Add(from time.Time, d time.Duration, loc *time.Location) time.Time {
	if h == nil || d <= 0 {
		return from.Add(max(d, 0))
	}
	cur := from
	day := from.In(loc)
	for i := 0; i < maxDays; i++ {
		for _, o := range h.openings(day, loc) {
			if !o[1].After(cur) {
				continue
			}
			start := o[0]
			if cur.After(start) {
				start = cur
			}
			avail := o[1].Sub(start)
			if d <= avail {
				return start.Add(d)
			}
			d -= avail
			cur = o[1]
		}
		y, m, dd := day.Date()
		day = time.Date(y, m, dd+1, 12, 0, 0, 0, loc)
	}
	return cur.Add(d)
}

// Elapsed is the business time between from and to.
func (h *Hours) Elapsed(from, to time.Time, loc *time.Location) time.Duration {
	if !to.After(from) {
		return 0
	}
	if h == nil {
		return to.Sub(from)
	}
	var total time.Duration
	day := from.In(loc)
	for i := 0; i < maxDays; i++ {
		for _, o := range h.openings(day, loc) {
			s, e := o[0], o[1]
			if s.Before(from) {
				s = from
			}
			if e.After(to) {
				e = to
			}
			if e.After(s) {
				total += e.Sub(s)
			}
		}
		y, m, dd := day.Date()
		next := time.Date(y, m, dd+1, 0, 0, 0, 0, loc)
		if !next.Before(to) {
			break
		}
		day = time.Date(y, m, dd+1, 12, 0, 0, 0, loc)
	}
	return total
}
