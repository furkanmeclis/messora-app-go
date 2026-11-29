package quiethours

import (
	"testing"
	"time"
)

func loc(t *testing.T, name string) *time.Location {
	t.Helper()
	l, err := time.LoadLocation(name)
	if err != nil {
		t.Fatal(err)
	}
	return l
}

func every(start, end string) Settings {
	return Settings{Enabled: true, Start: start, End: end, Weekdays: Weekdays}
}

func utc(y int, mo time.Month, d, h, m int) time.Time { return time.Date(y, mo, d, h, m, 0, 0, time.UTC) }

func TestSameDayWindow(t *testing.T) {
	w := every("13:00", "15:00").Bind(time.UTC)
	cases := []struct {
		at     time.Time
		inside bool
	}{
		{utc(2026, 6, 10, 12, 59), false},
		{utc(2026, 6, 10, 13, 0), true}, // start inclusive
		{utc(2026, 6, 10, 14, 59), true},
		{utc(2026, 6, 10, 15, 0), false}, // end exclusive
	}
	for _, c := range cases {
		if got := w.Inside(c.at); got != c.inside {
			t.Errorf("Inside(%s) = %v", c.at, got)
		}
	}
	if got := w.NextEnd(utc(2026, 6, 10, 10, 0)); !got.Equal(utc(2026, 6, 10, 15, 0)) {
		t.Errorf("NextEnd before the window: %s", got)
	}
	if got := w.NextEnd(utc(2026, 6, 10, 14, 0)); !got.Equal(utc(2026, 6, 10, 15, 0)) {
		t.Errorf("NextEnd inside: %s", got)
	}
	if got := w.NextStart(utc(2026, 6, 10, 14, 0)); !got.Equal(utc(2026, 6, 11, 13, 0)) {
		t.Errorf("NextStart inside is tomorrow's: %s", got)
	}
	if got := w.NextStart(utc(2026, 6, 10, 10, 0)); !got.Equal(utc(2026, 6, 10, 13, 0)) {
		t.Errorf("NextStart before: %s", got)
	}
	if until, quiet := w.Until(utc(2026, 6, 10, 14, 0)); !quiet || !until.Equal(utc(2026, 6, 10, 15, 0)) {
		t.Errorf("Until inside: %s %v", until, quiet)
	}
	if now := utc(2026, 6, 10, 16, 0); func() bool { u, q := w.Until(now); return q || !u.Equal(now) }() {
		t.Error("Until outside must be now")
	}
}

// A window crossing midnight belongs to the weekday it starts on.
func TestCrossingMidnightAndWeekdays(t *testing.T) {
	ist := loc(t, "Europe/Istanbul") // UTC+3, no DST
	mon := time.Date(2026, 11, 30, 0, 0, 0, 0, ist)
	if mon.Weekday() != time.Monday {
		t.Fatalf("fixture: %s is a %s", mon, mon.Weekday())
	}
	at := func(day, h, m int) time.Time { return time.Date(2026, 11, 30+day, h, m, 0, 0, ist) }
	w := Settings{Enabled: true, Start: "22:00", End: "08:00", Weekdays: []string{"mon"}}.Bind(ist)
	cases := []struct {
		at     time.Time
		inside bool
	}{
		{at(0, 7, 0), false},  // Monday morning: Sunday's window, not chosen
		{at(0, 21, 59), false}, // Monday before the start
		{at(0, 22, 0), true},   // Monday's window
		{at(0, 23, 30), true},
		{at(1, 0, 0), true}, // after midnight, still Monday's window
		{at(1, 7, 59), true},
		{at(1, 8, 0), false},
		{at(1, 23, 0), false}, // Tuesday's own window is not chosen
	}
	for _, c := range cases {
		if got := w.Inside(c.at); got != c.inside {
			t.Errorf("Inside(%s) = %v", c.at, got)
		}
	}
	if got := w.NextEnd(at(0, 23, 0)); !got.Equal(at(1, 8, 0)) {
		t.Errorf("NextEnd: %s", got)
	}
	// From Tuesday morning the next window is next Monday's.
	if got := w.NextStart(at(1, 9, 0)); !got.Equal(at(7, 22, 0)) {
		t.Errorf("NextStart: %s", got)
	}
	if got := w.NextEnd(at(1, 9, 0)); !got.Equal(at(8, 8, 0)) {
		t.Errorf("NextEnd of next week's window: %s", got)
	}

	// Every night: consecutive windows never merge (08:00 < 22:00).
	all := every("22:00", "08:00").Bind(ist)
	if !all.Inside(at(0, 7, 0)) || all.Inside(at(0, 12, 0)) {
		t.Error("every-night window")
	}
	// Weekend only.
	we := Settings{Enabled: true, Start: "00:00", End: "23:59", Weekdays: []string{"sat", "sun"}}.Bind(ist)
	if we.Inside(at(4, 12, 0)) || !we.Inside(at(5, 12, 0)) || !we.Inside(at(6, 23, 0)) || we.Inside(at(7, 0, 0)) {
		t.Error("weekend window")
	}
}

func TestDisabledAndEmptyWindows(t *testing.T) {
	now := utc(2026, 6, 10, 23, 0)
	for name, s := range map[string]Settings{
		"switched off": {Start: "22:00", End: "08:00", Weekdays: Weekdays},
		"start = end":  every("08:00", "08:00"),
		"no weekdays":  {Enabled: true, Start: "22:00", End: "08:00", Weekdays: []string{}},
		"bad time":     every("25:00", "08:00"),
	} {
		w := s.Bind(nil)
		if w.Enabled() || w.Inside(now) || !w.NextEnd(now).IsZero() || !w.NextStart(now).IsZero() {
			t.Errorf("%s: window active", name)
		}
		if u, q := w.Until(now); q || !u.Equal(now) {
			t.Errorf("%s: Until", name)
		}
	}
}

// New York springs forward on 8 March 2026 (02:00 EST → 03:00 EDT) and
// falls back on 1 November 2026 (02:00 EDT → 01:00 EST).
func TestDSTNewYork(t *testing.T) {
	ny := loc(t, "America/New_York")
	// A night window across the spring-forward night is an hour shorter.
	w := every("22:00", "08:00").Bind(ny)
	start, end := utc(2026, 3, 8, 3, 0), utc(2026, 3, 8, 12, 0) // 22:00 EST, 08:00 EDT
	if got := w.NextEnd(utc(2026, 3, 8, 5, 0)); !got.Equal(end) {
		t.Errorf("spring NextEnd: %s", got)
	}
	if got := w.NextStart(utc(2026, 3, 7, 20, 0)); !got.Equal(start) {
		t.Errorf("spring NextStart: %s", got)
	}
	if !w.Inside(utc(2026, 3, 8, 7, 30)) || w.Inside(utc(2026, 3, 8, 12, 0)) {
		t.Error("spring Inside")
	}
	// ... and an hour longer across the fall-back night.
	if got := w.NextEnd(utc(2026, 11, 1, 6, 0)); !got.Equal(utc(2026, 11, 1, 13, 0)) {
		t.Errorf("fall NextEnd: %s", got)
	}
	if got := w.NextStart(utc(2026, 10, 31, 20, 0)); !got.Equal(utc(2026, 11, 1, 2, 0)) { // 22:00 EDT
		t.Errorf("fall NextStart: %s", got)
	}

	// A start that does not exist (02:30 on 8 March) still gives an instant
	// within the skipped hour's neighbourhood, before the end.
	gap := Settings{Enabled: true, Start: "02:30", End: "04:00", Weekdays: []string{"sun"}}.Bind(ny)
	from := gap.NextStart(utc(2026, 3, 8, 0, 0))
	to := gap.NextEnd(utc(2026, 3, 8, 0, 0))
	if from.Before(utc(2026, 3, 8, 6, 30)) || from.After(utc(2026, 3, 8, 7, 30)) {
		t.Errorf("skipped start %s", from)
	}
	if !to.Equal(utc(2026, 3, 8, 8, 0)) || !from.Before(to) {
		t.Errorf("skipped window %s – %s", from, to)
	}
	if !gap.Inside(utc(2026, 3, 8, 7, 45)) { // 03:45 EDT
		t.Error("inside the window after the skipped hour")
	}
	// A window entirely inside the skipped hour collapses and is ignored
	// on that day only.
	gone := Settings{Enabled: true, Start: "02:10", End: "02:20", Weekdays: Weekdays}.Bind(ny)
	if s := gone.NextStart(utc(2026, 3, 8, 6, 0)); s.IsZero() || s.Before(utc(2026, 3, 8, 6, 0)) {
		t.Errorf("collapsed window: next start %s", s)
	}
}

// Berlin falls back on 25 October 2026 (03:00 CEST → 02:00 CET): 02:30
// happens twice.
func TestDSTBerlinRepeatedHour(t *testing.T) {
	be := loc(t, "Europe/Berlin")
	w := Settings{Enabled: true, Start: "02:30", End: "05:00", Weekdays: []string{"sun"}}.Bind(be)
	from := w.NextStart(utc(2026, 10, 24, 12, 0))
	if !from.Equal(utc(2026, 10, 25, 0, 30)) && !from.Equal(utc(2026, 10, 25, 1, 30)) {
		t.Errorf("repeated start %s is neither occurrence", from)
	}
	to := w.NextEnd(utc(2026, 10, 24, 12, 0))
	if !to.Equal(utc(2026, 10, 25, 4, 0)) { // 05:00 CET
		t.Errorf("end %s", to)
	}
	if !w.Inside(utc(2026, 10, 25, 1, 45)) || w.Inside(utc(2026, 10, 25, 4, 0)) {
		t.Error("Inside around the repeated hour")
	}
	// Spring forward (29 March 2026): a night window is an hour shorter.
	n := every("23:00", "06:00").Bind(be)
	if got := n.NextEnd(utc(2026, 3, 29, 0, 0)); !got.Equal(utc(2026, 3, 29, 4, 0)) { // 06:00 CEST
		t.Errorf("spring end %s", got)
	}
}

func TestValidateAndNormalize(t *testing.T) {
	for _, bad := range []Settings{
		every("24:00", "08:00"), every("9:00", "08:00"), every("22:00", "08:60"), every("+1:00", "08:00"),
		{Start: "22:00", End: "08:00", Weekdays: []string{"monday"}},
	} {
		if bad.Validate() == nil {
			t.Errorf("accepted %+v", bad)
		}
	}
	if err := every("00:00", "23:59").Validate(); err != nil {
		t.Error(err)
	}
	n := Settings{Weekdays: []string{"sun", "mon", "sun"}}.Normalized()
	if len(n.Weekdays) != 2 || n.Weekdays[0] != "mon" || n.Weekdays[1] != "sun" {
		t.Errorf("normalized %v", n.Weekdays)
	}
	if Location("Nowhere/City") != time.UTC || Location("") != time.UTC {
		t.Error("unknown zone must fall back to UTC")
	}
}
