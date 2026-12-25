package businesshours

import (
	"testing"
	"time"
)

func mustHours(t *testing.T, raw string) *Hours {
	t.Helper()
	h, err := ParseHours([]byte(raw))
	if err != nil {
		t.Fatal(err)
	}
	return h
}

const weekdays = `{"mon":[{"start":"09:00","end":"18:00"}],"tue":[{"start":"09:00","end":"18:00"}],
	"wed":[{"start":"09:00","end":"18:00"}],"thu":[{"start":"09:00","end":"18:00"}],"fri":[{"start":"09:00","end":"18:00"}]}`

var ist = func() *time.Location { l, _ := time.LoadLocation("Europe/Istanbul"); return l }()

func TestAddAcrossNight(t *testing.T) {
	h := mustHours(t, weekdays)
	from := time.Date(2026, 12, 21, 17, 30, 0, 0, ist) // Monday
	got := h.Add(from, time.Hour, ist)
	if want := time.Date(2026, 12, 22, 9, 30, 0, 0, ist); !got.Equal(want) {
		t.Fatalf("got %v want %v", got, want)
	}
}

func TestAddAcrossWeekend(t *testing.T) {
	h := mustHours(t, weekdays)
	from := time.Date(2026, 12, 25, 17, 0, 0, 0, ist) // Friday
	got := h.Add(from, 2*time.Hour, ist)
	if want := time.Date(2026, 12, 28, 10, 0, 0, 0, ist); !got.Equal(want) {
		t.Fatalf("got %v want %v", got, want)
	}
	// From Saturday the clock starts on Monday morning.
	got = h.Add(time.Date(2026, 12, 26, 12, 0, 0, 0, ist), 30*time.Minute, ist)
	if want := time.Date(2026, 12, 28, 9, 30, 0, 0, ist); !got.Equal(want) {
		t.Fatalf("got %v want %v", got, want)
	}
}

func TestElapsedOutsideHoursZero(t *testing.T) {
	h := mustHours(t, weekdays)
	if d := h.Elapsed(time.Date(2026, 12, 21, 19, 0, 0, 0, ist), time.Date(2026, 12, 22, 8, 0, 0, 0, ist), ist); d != 0 {
		t.Fatalf("night: %v", d)
	}
	if d := h.Elapsed(time.Date(2026, 12, 25, 17, 0, 0, 0, ist), time.Date(2026, 12, 28, 10, 0, 0, 0, ist), ist); d != 2*time.Hour {
		t.Fatalf("weekend: %v", d)
	}
}

func TestNilHoursIsWallClock(t *testing.T) {
	var h *Hours
	from := time.Date(2026, 12, 26, 23, 0, 0, 0, ist)
	if got := h.Add(from, 3*time.Hour, ist); !got.Equal(from.Add(3 * time.Hour)) {
		t.Fatalf("add: %v", got)
	}
	if d := h.Elapsed(from, from.Add(90*time.Minute), ist); d != 90*time.Minute {
		t.Fatalf("elapsed: %v", d)
	}
	if h, err := ParseHours(nil); err != nil || h != nil {
		t.Fatalf("empty: %v %v", h, err)
	}
}

func TestDSTDay(t *testing.T) {
	berlin, err := time.LoadLocation("Europe/Berlin")
	if err != nil {
		t.Fatal(err)
	}
	// 2027-03-28 is a Sunday of 23 hours.
	h := mustHours(t, `{"sun":[{"start":"00:00","end":"24:00"}]}`)
	start := time.Date(2027, 3, 28, 0, 0, 0, 0, berlin)
	end := time.Date(2027, 3, 29, 0, 0, 0, 0, berlin)
	if d := h.Elapsed(start, end, berlin); d != 23*time.Hour {
		t.Fatalf("elapsed: %v", d)
	}
	if got := h.Add(start, 23*time.Hour, berlin); !got.Equal(end) {
		t.Fatalf("add: %v", got)
	}
	// 01:30 + 1 h of business time is 03:30 local (02:00–03:00 does not exist).
	if got := h.Add(time.Date(2027, 3, 28, 1, 30, 0, 0, berlin), time.Hour, berlin); !got.Equal(time.Date(2027, 3, 28, 3, 30, 0, 0, berlin)) {
		t.Fatalf("over the gap: %v", got)
	}
}

func TestParseHoursRefuses(t *testing.T) {
	for _, raw := range []string{
		`{"mon":[{"start":"18:00","end":"09:00"}]}`,
		`{"funday":[{"start":"09:00","end":"18:00"}]}`,
		`{"mon":[{"start":"9","end":"18:00"}]}`,
		`{"mon":[{"start":"09:00","end":"10:00"},{"start":"11:00","end":"12:00"},{"start":"13:00","end":"14:00"},{"start":"15:00","end":"16:00"}]}`,
		`{"mon":[{"start":"09:00","end":"12:00"},{"start":"11:00","end":"14:00"}]}`,
		`{}`,
	} {
		if _, err := ParseHours([]byte(raw)); err == nil {
			t.Errorf("accepted %s", raw)
		}
	}
}

func TestOpen(t *testing.T) {
	h := mustHours(t, `{"mon":[{"start":"09:00","end":"12:00"},{"start":"13:00","end":"18:00"}],"sat":[{"start":"20:00","end":"24:00"}]}`)
	for _, c := range []struct {
		at   time.Time
		want bool
	}{
		{time.Date(2026, 12, 21, 8, 59, 59, 0, ist), false}, // Monday
		{time.Date(2026, 12, 21, 9, 0, 0, 0, ist), true},
		{time.Date(2026, 12, 21, 12, 30, 0, 0, ist), false},
		{time.Date(2026, 12, 21, 18, 0, 0, 0, ist), false},
		{time.Date(2026, 12, 22, 10, 0, 0, 0, ist), false},    // closed on Tuesday
		{time.Date(2026, 12, 26, 23, 59, 0, 0, ist), true},    // Saturday until midnight
		{time.Date(2026, 12, 27, 0, 0, 0, 0, ist), false},     // Sunday
		{time.Date(2026, 12, 21, 6, 0, 0, 0, time.UTC), true}, // 09:00 in Istanbul
	} {
		if got := h.Open(c.at, ist); got != c.want {
			t.Errorf("Open(%v) = %v", c.at, got)
		}
	}
	var always *Hours
	if !always.Open(time.Now(), ist) {
		t.Error("nil hours are always open")
	}
}
