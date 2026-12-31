package routines

import (
	"testing"
	"time"
)

func zone(t *testing.T, name string) *time.Location {
	t.Helper()
	l, err := time.LoadLocation(name)
	if err != nil {
		t.Fatal(err)
	}
	return l
}

const (
	everyDay = 0b1111111
	workdays = 0b0011111
)

func TestScheduleNext(t *testing.T) {
	istanbul, berlin, newYork := zone(t, "Europe/Istanbul"), zone(t, "Europe/Berlin"), zone(t, "America/New_York")
	for _, x := range []struct {
		name     string
		s        Schedule
		from, to string
	}{
		{"today", Schedule{workdays, 600, istanbul}, "2027-03-05T06:59:59Z", "2027-03-05T07:00:00Z"},
		{"the moment itself is over", Schedule{workdays, 600, istanbul}, "2027-03-05T07:00:00Z", "2027-03-08T07:00:00Z"},
		{"another day there than in UTC", Schedule{1, 30, istanbul}, "2027-03-07T21:00:00Z", "2027-03-07T21:30:00Z"},
		// Berlin, 28 March 2027: 02:00 becomes 03:00.
		{"winter", Schedule{everyDay, 600, berlin}, "2027-03-26T12:00:00Z", "2027-03-27T09:00:00Z"},
		{"summer: the same time on the wall", Schedule{everyDay, 600, berlin}, "2027-03-27T12:00:00Z", "2027-03-28T08:00:00Z"},
		{"a skipped time is when the clocks jump", Schedule{everyDay, 150, berlin}, "2027-03-27T12:00:00Z", "2027-03-28T01:00:00Z"},
		{"and the day after as usual", Schedule{everyDay, 150, berlin}, "2027-03-28T01:00:00Z", "2027-03-29T00:30:00Z"},
		// Berlin, 31 October 2027: 03:00 becomes 02:00.
		{"a time shown twice is the first", Schedule{everyDay, 150, berlin}, "2027-10-30T12:00:00Z", "2027-10-31T00:30:00Z"},
		{"and only the first", Schedule{everyDay, 150, berlin}, "2027-10-31T00:30:00Z", "2027-11-01T01:30:00Z"},
		{"after the change", Schedule{everyDay, 210, berlin}, "2027-10-30T12:00:00Z", "2027-10-31T02:30:00Z"},
		// New York, 14 March and 7 November 2027.
		{"west of UTC, skipped", Schedule{everyDay, 150, newYork}, "2027-03-13T12:00:00Z", "2027-03-14T07:00:00Z"},
		{"west of UTC, twice", Schedule{everyDay, 90, newYork}, "2027-11-06T12:00:00Z", "2027-11-07T05:30:00Z"},
		{"west of UTC, only once", Schedule{everyDay, 90, newYork}, "2027-11-07T05:30:00Z", "2027-11-08T06:30:00Z"},
	} {
		from, err := time.Parse(time.RFC3339, x.from)
		if err != nil {
			t.Fatal(err)
		}
		if got := x.s.Next(from).Format(time.RFC3339); got != x.to {
			t.Errorf("%s: %s, want %s", x.name, got, x.to)
		}
	}
}

// Over years and places each chosen day has exactly one moment, in order, and
// Prev is Next backwards.
func TestScheduleOncePerDay(t *testing.T) {
	for _, name := range []string{"Europe/Istanbul", "Europe/Berlin", "America/New_York", "Australia/Lord_Howe", "America/Santiago", "UTC"} {
		loc := zone(t, name)
		for _, minute := range []int{0, 30, 90, 120, 150, 179, 180, 600, 1439} {
			s := Schedule{everyDay, minute, loc}
			at := s.Next(time.Date(2026, 1, 1, 0, 0, 0, 0, loc).Add(-time.Second))
			for range 800 {
				next := s.Next(at)
				if gap := next.Sub(at); gap < 22*time.Hour || gap > 26*time.Hour {
					t.Fatalf("%s %d: %s then %s", name, minute, at.In(loc), next.In(loc))
				}
				if back := s.Prev(next); !back.Equal(at) {
					t.Fatalf("%s %d: before %s: %s, want %s", name, minute, next.In(loc), back.In(loc), at.In(loc))
				}
				at = next
			}
		}
	}
	if n := (Schedule{Days: workdays}).PerMonth(); n < 21 || n > 22 {
		t.Errorf("weekdays in a month: %v", n)
	}
}
