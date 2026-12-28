package channels

import (
	"encoding/json"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestEditsLeft(t *testing.T) {
	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	ago := func(d time.Duration) time.Time { return now.Add(-d) }
	ten := make([]time.Time, 10)
	for i := range ten { // newest two days ago, one a day
		ten[i] = ago(time.Duration(i+2) * 24 * time.Hour)
	}
	cases := []struct {
		name       string
		edits      []time.Time
		day, month int
		next       time.Duration // from now; 0: now
	}{
		{"none", nil, 1, 10, 0},
		{"an hour ago", []time.Time{ago(time.Hour)}, 0, 9, 23 * time.Hour},
		{"yesterday", []time.Time{ago(25 * time.Hour)}, 1, 9, 0},
		{"long ago", []time.Time{ago(31 * 24 * time.Hour)}, 1, 10, 0},
		{"ten in the month", ten, 1, 0, 19 * 24 * time.Hour},
	}
	for _, c := range cases {
		day, month, next := editsLeft(c.edits, now)
		var in time.Duration
		if next != nil {
			in = next.Sub(now)
		}
		if day != c.day || month != c.month || in != c.next {
			t.Errorf("%s: %d today, %d this month, next in %s; want %d, %d, %s", c.name, day, month, in, c.day, c.month, c.next)
		}
	}
}

func TestChangedParts(t *testing.T) {
	before := json.RawMessage(`[{"type":"HEADER","format":"TEXT","text":"Hi"},{"type":"BODY","text":"One"},{"type":"BUTTONS","buttons":[{"type":"QUICK_REPLY","text":"OK"}]}]`)
	after := json.RawMessage(`[{"type":"body","text":"Two"},{"type":"BUTTONS","buttons":[{"text":"OK","type":"QUICK_REPLY"}]},{"type":"FOOTER","text":"Bye"}]`)
	if got := changedParts(before, after); !slices.Equal(got, []string{"header", "body", "footer"}) {
		t.Fatalf("changed: %v", got)
	}
	if got := changedParts(before, before); len(got) != 0 {
		t.Fatalf("nothing changed, got %v", got)
	}
}

func TestSendsTemplate(t *testing.T) {
	var steps any
	_ = json.Unmarshal([]byte(`[{"type":"condition","then":[{"type":"send_template","template":{"name":"a","language":"en"}}]},{"type":"reply","text":"b"}]`), &steps)
	if !sendsTemplate(steps, "a", "en") || sendsTemplate(steps, "a", "tr") || sendsTemplate(steps, "b", "en") {
		t.Fatal("steps read wrong")
	}
}

func TestTemplateSyncDelay(t *testing.T) {
	seen := map[time.Duration]bool{}
	for range 50 {
		id := uuid.New()
		d := templateSyncDelay(id)
		if d < 0 || d >= templateSyncSpread || d != templateSyncDelay(id) {
			t.Fatalf("delay %s", d)
		}
		seen[d] = true
	}
	if len(seen) < 25 {
		t.Fatalf("50 accounts at %d times", len(seen))
	}
}
