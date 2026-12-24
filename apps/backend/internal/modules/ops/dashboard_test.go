package ops

import (
	"testing"
	"time"
)

func TestNewRange(t *testing.T) {
	loc, err := time.LoadLocation("Europe/Istanbul")
	if err != nil {
		t.Fatal(err)
	}
	day := func(s string) time.Time {
		d, err := time.Parse("2006-01-02", s)
		if err != nil {
			t.Fatal(err)
		}
		return d
	}
	now := time.Date(2026, 12, 23, 15, 30, 0, 0, loc)

	// Ends today: both periods stop at the same time of their last day.
	r, err := NewRange(day("2026-12-17"), day("2026-12-23"), now, loc)
	if err != nil {
		t.Fatal(err)
	}
	if r.Days != 7 || !r.Current.To.Equal(now) || !r.Previous.To.Equal(now.AddDate(0, 0, -7)) ||
		!r.Previous.From.Equal(time.Date(2026, 12, 10, 0, 0, 0, 0, loc)) {
		t.Fatalf("today: %+v", r)
	}
	// Whole days in the past: the periods touch.
	r, err = NewRange(day("2026-11-01"), day("2026-11-30"), now, loc)
	if err != nil {
		t.Fatal(err)
	}
	if r.Days != 30 || !r.Current.To.Equal(time.Date(2026, 12, 1, 0, 0, 0, 0, loc)) || !r.Previous.To.Equal(r.Current.From) {
		t.Fatalf("past: %+v", r)
	}
	// A later last day reads as today.
	if r, err = NewRange(day("2026-12-23"), day("2026-12-31"), now, loc); err != nil || r.Days != 1 {
		t.Fatalf("future end: %+v %v", r, err)
	}
	// A change of the clocks does not change the number of days.
	berlin, err := time.LoadLocation("Europe/Berlin")
	if err != nil {
		t.Fatal(err)
	}
	if r, err = NewRange(day("2026-10-19"), day("2026-10-25"), now, berlin); err != nil || r.Days != 7 {
		t.Fatalf("clock change: %+v %v", r, err)
	}
	for _, bad := range [][2]string{{"2026-12-24", "2026-12-25"}, {"2026-12-20", "2026-12-19"}, {"2025-12-20", "2026-12-23"}} {
		if _, err := NewRange(day(bad[0]), day(bad[1]), now, loc); err == nil {
			t.Errorf("%v accepted", bad)
		}
	}
}
