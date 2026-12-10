package channels

import (
	"bytes"
	"strings"
	"testing"
	"time"
)

func TestWebhookKeys(t *testing.T) {
	seen := map[string]bool{}
	for range 50 {
		k, err := newKey()
		if err != nil {
			t.Fatal(err)
		}
		if !WellFormedKey(k) || len(k) != WebhookKeyLength {
			t.Fatalf("generated key %q is not well formed", k)
		}
		if seen[k] {
			t.Fatal("duplicate key")
		}
		seen[k] = true
		if len(KeyHash(k)) != 32 {
			t.Fatal("hash is not SHA-256")
		}
	}
	for _, bad := range []string{"", "short", strings.Repeat("a", 51), strings.Repeat("a", 53),
		strings.Repeat("A", 52), strings.Repeat("1", 52), strings.Repeat("a", 51) + "/", strings.Repeat("a", 51) + "="} {
		if WellFormedKey(bad) {
			t.Errorf("%q accepted", bad)
		}
	}
	if string(KeyHash("x")) == string(KeyHash("y")) {
		t.Fatal("hashes collide")
	}
}

func TestUUIDV7FloorOrdersByTime(t *testing.T) {
	at := time.Date(2026, 12, 3, 10, 0, 0, 0, time.UTC)
	floor := uuidV7Floor(at)
	if floor.Version() != 7 {
		t.Fatalf("version %d", floor.Version())
	}
	if sec, nsec := floor.Time().UnixTime(); time.Unix(sec, nsec).UTC().UnixMilli() != at.UnixMilli() {
		t.Fatalf("time %v", floor.Time())
	}
	prev, next := uuidV7Floor(at.Add(-time.Millisecond)), uuidV7Floor(at.Add(time.Millisecond))
	if bytes.Compare(prev[:], floor[:]) >= 0 || bytes.Compare(next[:], floor[:]) <= 0 {
		t.Fatal("floors are not ordered by time")
	}
}
