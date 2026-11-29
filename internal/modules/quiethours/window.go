// Package quiethours is the workspace's quiet hours (TEC-1346): a daily
// window, on chosen weekdays and in the workspace's time zone, in which
// campaigns and automations send nothing. A send that falls inside the
// window waits for its end. Inbox replies of people and messages sent
// through the public API are not affected.
//
// window.go is the pure logic (no I/O); store.go keeps the setting.
package quiethours

import (
	"fmt"
	"slices"
	"sort"
	"time"
)

// Weekdays in the order the API lists them.
var Weekdays = []string{"mon", "tue", "wed", "thu", "fri", "sat", "sun"}

var weekdayOf = map[string]time.Weekday{"mon": time.Monday, "tue": time.Tuesday, "wed": time.Wednesday,
	"thu": time.Thursday, "fri": time.Friday, "sat": time.Saturday, "sun": time.Sunday}

// Settings is the stored configuration. Start and End are HH:MM wall-clock
// times in the workspace's time zone; End before Start crosses midnight
// (22:00–08:00). Weekdays are the days a window starts on. Start equal to
// End is an empty window (never quiet).
type Settings struct {
	Enabled  bool     `json:"enabled"`
	Start    string   `json:"start"`
	End      string   `json:"end"`
	Weekdays []string `json:"weekdays"`
}

// Defaults is the setting of a workspace that never saved one: off,
// 21:00–09:00 every day once switched on.
func Defaults() Settings {
	return Settings{Start: "21:00", End: "09:00", Weekdays: slices.Clone(Weekdays)}
}

// ParseClock reads HH:MM (00:00–23:59) as minutes after midnight.
func ParseClock(v string) (int, error) {
	bad := fmt.Errorf("time %q is not HH:MM", v)
	if len(v) != 5 || v[2] != ':' {
		return 0, bad
	}
	for _, i := range []int{0, 1, 3, 4} {
		if v[i] < '0' || v[i] > '9' {
			return 0, bad
		}
	}
	h, m := int(v[0]-'0')*10+int(v[1]-'0'), int(v[3]-'0')*10+int(v[4]-'0')
	if h > 23 || m > 59 {
		return 0, bad
	}
	return h*60 + m, nil
}

// Validate checks the times and weekdays.
func (s Settings) Validate() error {
	if _, err := ParseClock(s.Start); err != nil {
		return fmt.Errorf("start: %w", err)
	}
	if _, err := ParseClock(s.End); err != nil {
		return fmt.Errorf("end: %w", err)
	}
	for _, d := range s.Weekdays {
		if _, ok := weekdayOf[d]; !ok {
			return fmt.Errorf("weekdays: unknown day %q", d)
		}
	}
	return nil
}

// Normalized returns s with the weekdays de-duplicated in Weekdays order.
func (s Settings) Normalized() Settings {
	out := s
	out.Weekdays = []string{}
	for _, d := range Weekdays {
		if slices.Contains(s.Weekdays, d) {
			out.Weekdays = append(out.Weekdays, d)
		}
	}
	return out
}

// Window is a setting bound to a time zone.
type Window struct {
	enabled    bool
	start, end int // minutes after midnight
	days       [7]bool
	loc        *time.Location
}

// Bind binds s to loc (nil: UTC). Invalid times give a disabled window.
func (s Settings) Bind(loc *time.Location) Window {
	if loc == nil {
		loc = time.UTC
	}
	w := Window{loc: loc}
	st, err1 := ParseClock(s.Start)
	en, err2 := ParseClock(s.End)
	if err1 != nil || err2 != nil {
		return w
	}
	w.start, w.end = st, en
	for _, d := range s.Weekdays {
		if wd, ok := weekdayOf[d]; ok {
			w.days[wd] = true
		}
	}
	w.enabled = s.Enabled && st != en && slices.Contains(w.days[:], true)
	return w
}

// Location loads a time zone name, UTC when it is empty or unknown.
func Location(tz string) *time.Location {
	if tz == "" {
		return time.UTC
	}
	loc, err := time.LoadLocation(tz)
	if err != nil {
		return time.UTC
	}
	return loc
}

// Enabled reports whether the window can ever be quiet.
func (w Window) Enabled() bool { return w.enabled }

type span struct{ from, to time.Time }

// at is the instant of minute m on the local date y-mo-d. A wall-clock
// time skipped by a DST change is normalised by time.Date (it lands an
// hour later), a repeated one takes its first occurrence: both are a
// definite instant.
func (w Window) at(y int, mo time.Month, d, m int) time.Time {
	return time.Date(y, mo, d, m/60, m%60, 0, 0, w.loc)
}

// spans are the windows that start between two days before and eight days
// after t's local date, merged where they touch, in order.
func (w Window) spans(t time.Time) []span {
	if !w.enabled {
		return nil
	}
	lt := t.In(w.loc)
	var out []span
	for off := -2; off <= 8; off++ {
		day := time.Date(lt.Year(), lt.Month(), lt.Day()+off, 12, 0, 0, 0, w.loc)
		if !w.days[day.Weekday()] {
			continue
		}
		from := w.at(day.Year(), day.Month(), day.Day(), w.start)
		endDay := day
		if w.end < w.start {
			endDay = time.Date(day.Year(), day.Month(), day.Day()+1, 12, 0, 0, 0, w.loc)
		}
		to := w.at(endDay.Year(), endDay.Month(), endDay.Day(), w.end)
		if !to.After(from) {
			continue // a window swallowed by a DST change
		}
		out = append(out, span{from, to})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].from.Before(out[j].from) })
	merged := out[:0]
	for _, s := range out {
		if n := len(merged); n > 0 && !s.from.After(merged[n-1].to) {
			if s.to.After(merged[n-1].to) {
				merged[n-1].to = s.to
			}
			continue
		}
		merged = append(merged, s)
	}
	return merged
}

// Inside reports whether now falls inside a window (start inclusive, end
// exclusive).
func (w Window) Inside(now time.Time) bool {
	for _, s := range w.spans(now) {
		if !now.Before(s.from) && now.Before(s.to) {
			return true
		}
	}
	return false
}

// NextEnd is the end of the window now is in, else the end of the next
// window; the zero time when the window is disabled.
func (w Window) NextEnd(now time.Time) time.Time {
	for _, s := range w.spans(now) {
		if now.Before(s.to) {
			return s.to
		}
	}
	return time.Time{}
}

// NextStart is the start of the next window that begins after now (the
// one after the current window when now is inside one); the zero time when
// the window is disabled.
func (w Window) NextStart(now time.Time) time.Time {
	for _, s := range w.spans(now) {
		if s.from.After(now) {
			return s.from
		}
	}
	return time.Time{}
}

// Until is when a send at now may go: now itself outside the window, the
// window's end inside it. quiet reports which.
func (w Window) Until(now time.Time) (until time.Time, quiet bool) {
	for _, s := range w.spans(now) {
		if !now.Before(s.from) && now.Before(s.to) {
			return s.to, true
		}
	}
	return now, false
}
