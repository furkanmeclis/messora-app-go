package quiethours

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func zone(t *testing.T, name string) *time.Location {
	t.Helper()
	loc, err := time.LoadLocation(name)
	if err != nil {
		t.Skipf("time zone %s: %v", name, err)
	}
	return loc
}

func at(loc *time.Location, s string) time.Time {
	t, err := time.ParseInLocation("2006-01-02 15:04", s, loc)
	if err != nil {
		panic(err)
	}
	return t
}

var everyDay = []string{"mon", "tue", "wed", "thu", "fri", "sat", "sun"}

func TestValidate(t *testing.T) {
	ok := Settings{Enabled: true, Start: "22:00", End: "08:00", Days: []string{"sun", "mon", "fri"}}
	if err := ok.Validate(); err != nil {
		t.Fatal(err)
	}
	if got := ok.Days; len(got) != 3 || got[0] != "mon" || got[1] != "fri" || got[2] != "sun" {
		t.Fatalf("days not in week order: %v", got)
	}
	bad := map[string]Settings{
		"start":    {Start: "24:00", End: "08:00", Days: everyDay},
		"format":   {Start: "8:00", End: "09:00", Days: everyDay},
		"sign":     {Start: "+8:00", End: "09:00", Days: everyDay},
		"end":      {Start: "08:00", End: "08:60", Days: everyDay},
		"same":     {Start: "08:00", End: "08:00", Days: everyDay},
		"day":      {Start: "08:00", End: "09:00", Days: []string{"monday"}},
		"no days":  {Enabled: true, Start: "08:00", End: "09:00", Days: []string{}},
		"nil days": {Enabled: true, Start: "08:00", End: "09:00"},
	}
	for name, s := range bad {
		if err := s.Validate(); err == nil {
			t.Errorf("%s: accepted %+v", name, s)
		} else if _, ok := apperr.As(err); !ok {
			t.Errorf("%s: %v is not an API error", name, err)
		}
	}
	// Disabled without days is fine (the panel keeps the hours).
	off := Settings{Start: "08:00", End: "09:00"}
	if err := off.Validate(); err != nil || off.Days == nil {
		t.Fatalf("disabled: %v %v", err, off.Days)
	}
}

func TestWindowCrossingMidnight(t *testing.T) {
	ist := zone(t, "Europe/Istanbul")
	s := Settings{Enabled: true, Start: "22:00", End: "08:00", Days: everyDay}
	cases := []struct {
		now   string
		quiet bool
		until string
	}{
		{"2026-12-01 21:59", false, ""},
		{"2026-12-01 22:00", true, "2026-12-02 08:00"},
		{"2026-12-01 23:59", true, "2026-12-02 08:00"},
		{"2026-12-02 00:00", true, "2026-12-02 08:00"},
		{"2026-12-02 07:59", true, "2026-12-02 08:00"},
		{"2026-12-02 08:00", false, ""},
		{"2026-12-02 12:00", false, ""},
	}
	for _, c := range cases {
		until, quiet := s.Active(at(ist, c.now), ist)
		if quiet != c.quiet || (quiet && !until.Equal(at(ist, c.until))) {
			t.Errorf("%s: quiet %v until %s, want %v %s", c.now, quiet, until.In(ist), c.quiet, c.until)
		}
	}
	// The same window read in another zone: the workspace's zone decides.
	if _, quiet := s.Active(at(ist, "2026-12-01 23:00"), time.UTC); quiet {
		t.Error("23:00 Istanbul is 20:00 UTC: not quiet in a UTC workspace")
	}
	// A window inside one day.
	day := Settings{Enabled: true, Start: "12:00", End: "13:30", Days: everyDay}
	if until, quiet := day.Active(at(ist, "2026-12-01 12:45"), ist); !quiet || !until.Equal(at(ist, "2026-12-01 13:30")) {
		t.Errorf("midday window: %v %s", quiet, until)
	}
	if _, quiet := day.Active(at(ist, "2026-12-01 13:30"), ist); quiet {
		t.Error("the end is exclusive")
	}
	// Disabled: never quiet, no next window.
	s.Enabled = false
	if _, quiet := s.Active(at(ist, "2026-12-01 23:00"), ist); quiet {
		t.Error("disabled quiet hours applied")
	}
	if _, ok := s.Next(at(ist, "2026-12-01 23:00"), ist); ok {
		t.Error("disabled quiet hours have a next window")
	}
}

func TestWindowDays(t *testing.T) {
	ist := zone(t, "Europe/Istanbul")
	// Friday and Saturday nights only. 2026-12-04 is a Friday.
	s := Settings{Enabled: true, Start: "22:00", End: "08:00", Days: []string{"fri", "sat"}}
	// The Friday window runs into Saturday morning.
	if until, quiet := s.Active(at(ist, "2026-12-05 07:00"), ist); !quiet || !until.Equal(at(ist, "2026-12-05 08:00")) {
		t.Errorf("Saturday morning: %v %s", quiet, until)
	}
	// Sunday morning belongs to Saturday's window; Monday morning to
	// Sunday's, which is not chosen.
	if _, quiet := s.Active(at(ist, "2026-12-06 07:00"), ist); !quiet {
		t.Error("Sunday morning not quiet")
	}
	if _, quiet := s.Active(at(ist, "2026-12-07 07:00"), ist); quiet {
		t.Error("Monday morning quiet")
	}
	if _, quiet := s.Active(at(ist, "2026-12-03 23:00"), ist); quiet {
		t.Error("Thursday night quiet")
	}
	// Next from Monday noon: Friday 22:00 to Saturday 08:00.
	w, ok := s.Next(at(ist, "2026-12-07 12:00"), ist)
	if !ok || !w.Start.Equal(at(ist, "2026-12-11 22:00")) || !w.End.Equal(at(ist, "2026-12-12 08:00")) {
		t.Errorf("next window: %v %s–%s", ok, w.Start.In(ist), w.End.In(ist))
	}
	// Inside a window, Next is that window.
	w, ok = s.Next(at(ist, "2026-12-05 01:00"), ist)
	if !ok || !w.Start.Equal(at(ist, "2026-12-04 22:00")) {
		t.Errorf("current window: %s", w.Start.In(ist))
	}
}

func TestWindowsBackToBack(t *testing.T) {
	ist := zone(t, "Europe/Istanbul")
	// A window is shorter than a day, so windows of consecutive days never
	// overlap: 18:00–17:59 on Monday and Tuesday leaves one free minute.
	// 2026-11-30 is a Monday.
	s := Settings{Enabled: true, Start: "18:00", End: "17:59", Days: []string{"mon", "tue"}}
	until, quiet := s.Active(at(ist, "2026-12-01 10:00"), ist)
	if !quiet || !until.Equal(at(ist, "2026-12-01 17:59")) {
		t.Errorf("first window: %v %s", quiet, until.In(ist))
	}
	if _, quiet := s.Active(at(ist, "2026-12-01 17:59"), ist); quiet {
		t.Error("the minute between the windows is quiet")
	}
	until, quiet = s.Active(at(ist, "2026-12-01 18:00"), ist)
	if !quiet || !until.Equal(at(ist, "2026-12-02 17:59")) {
		t.Errorf("second window: %v %s", quiet, until.In(ist))
	}
	if _, quiet := s.Active(at(ist, "2026-12-02 18:00"), ist); quiet {
		t.Error("Wednesday is not chosen")
	}
}

func TestWindowDST(t *testing.T) {
	berlin := zone(t, "Europe/Berlin")
	s := Settings{Enabled: true, Start: "22:00", End: "06:00", Days: everyDay}
	// Spring forward (2026-03-29 02:00 → 03:00): the night is an hour
	// shorter, the window still ends at 06:00 local time.
	w, ok := s.Next(at(berlin, "2026-03-28 23:00"), berlin)
	if !ok || !w.End.Equal(at(berlin, "2026-03-29 06:00")) || w.End.Sub(w.Start) != 7*time.Hour {
		t.Errorf("spring: %s–%s (%s)", w.Start.In(berlin), w.End.In(berlin), w.End.Sub(w.Start))
	}
	// Fall back (2026-10-25 03:00 → 02:00): an hour longer.
	w, ok = s.Next(at(berlin, "2026-10-24 23:00"), berlin)
	if !ok || !w.End.Equal(at(berlin, "2026-10-25 06:00")) || w.End.Sub(w.Start) != 9*time.Hour {
		t.Errorf("fall: %s–%s (%s)", w.Start.In(berlin), w.End.In(berlin), w.End.Sub(w.Start))
	}
	// A window starting in the skipped hour (02:30 does not exist that
	// night) starts when the clock reaches it, and still ends on time.
	gap := Settings{Enabled: true, Start: "02:30", End: "05:00", Days: everyDay}
	until, quiet := gap.Active(at(berlin, "2026-03-29 04:00"), berlin)
	if !quiet || !until.Equal(at(berlin, "2026-03-29 05:00")) {
		t.Errorf("skipped start: %v %s", quiet, until.In(berlin))
	}
	if _, quiet := gap.Active(time.Date(2026, 3, 29, 0, 59, 0, 0, time.UTC), berlin); quiet {
		t.Error("01:59 CET is before the window")
	}
	// In the repeated hour (02:00–03:00 twice) both instants are inside a
	// 01:00–04:00 window.
	rep := Settings{Enabled: true, Start: "01:00", End: "04:00", Days: everyDay}
	for _, u := range []time.Time{time.Date(2026, 10, 25, 0, 30, 0, 0, time.UTC), time.Date(2026, 10, 25, 1, 30, 0, 0, time.UTC)} {
		if until, quiet := rep.Active(u, berlin); !quiet || !until.Equal(at(berlin, "2026-10-25 04:00")) {
			t.Errorf("repeated hour %s: %v %s", u, quiet, until.In(berlin))
		}
	}
}

func TestLocation(t *testing.T) {
	if Location("") != time.UTC || Location("Mars/Base") != time.UTC {
		t.Fatal("unknown zones are UTC")
	}
	if Location("Europe/Istanbul").String() != "Europe/Istanbul" {
		t.Fatal("zone not loaded")
	}
}
