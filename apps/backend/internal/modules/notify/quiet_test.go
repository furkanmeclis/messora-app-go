package notify

import (
	"testing"
	"time"
)

func TestQuietAfter(t *testing.T) {
	at := func(d, h, m int) time.Time { return time.Date(2027, 1, d, h, m, 0, 0, time.UTC) }
	night := Quiet{QuietHours{Enabled: true, Start: 22 * 60, End: 8 * 60}, time.UTC}
	for _, x := range []struct {
		q        Quiet
		from, to time.Time
	}{
		{Quiet{}, at(5, 23, 0), at(6, 0, 0)},
		{night, at(5, 12, 0), at(5, 13, 0)},
		{night, at(5, 21, 30), at(6, 8, 30)},
		{night, at(5, 23, 0), at(6, 9, 0)},
	} {
		if got := x.q.After(x.from, time.Hour); !got.Equal(x.to) {
			t.Errorf("an hour after %v: %v, want %v", x.from, got, x.to)
		}
	}
}
