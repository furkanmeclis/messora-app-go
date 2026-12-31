package queue

import (
	"context"
	"maps"
	"testing"

	"github.com/google/uuid"
)

// Every configured queue is served by exactly one server, whatever
// WORKER_QUEUES holds, and nothing that was left out is.
func TestSplitServesEveryQueueOnce(t *testing.T) {
	for name, c := range map[string]struct {
		queues              map[string]int
		interactive, shared map[string]int
	}{
		"all":              {map[string]int{Critical: 6, Campaigns: 3, Bulk: 1}, map[string]int{Critical: 6}, map[string]int{Campaigns: 3, Bulk: 1}},
		"without critical": {map[string]int{Campaigns: 3}, nil, map[string]int{Campaigns: 3}},
		"only critical":    {map[string]int{Critical: 1}, map[string]int{Critical: 1}, nil},
		"an unknown name":  {map[string]int{Critical: 1, "mine": 2}, map[string]int{Critical: 1}, map[string]int{"mine": 2}},
	} {
		i, s := split(WorkersOptions{ServerOptions: ServerOptions{Concurrency: 20, Queues: c.queues}, Interactive: 7})
		if (i == nil) != (c.interactive == nil) || (s == nil) != (c.shared == nil) {
			t.Fatalf("%s: servers %v %v", name, i, s)
		}
		if i != nil && (!maps.Equal(i.Queues, c.interactive) || i.Concurrency != 7) {
			t.Errorf("%s: interactive %v × %d", name, i.Queues, i.Concurrency)
		}
		if s != nil && (!maps.Equal(s.Queues, c.shared) || s.Concurrency != 20) {
			t.Errorf("%s: shared %v × %d", name, s.Queues, s.Concurrency)
		}
	}
	if i, _ := split(WorkersOptions{ServerOptions: ServerOptions{Concurrency: 20, Queues: map[string]int{Critical: 1}}}); i.Concurrency != 20 {
		t.Errorf("interactive slots default to %d, want the concurrency", i.Concurrency)
	}
}

// A tenant's campaign does not defer its AI turns, but the turns themselves
// are held to the tenant's share.
func TestCampaignDoesNotDeferAIReplies(t *testing.T) {
	l := NewTenantLimiter(4, func(context.Context) float64 { return 0.5 })
	id := uuid.New()
	for range 4 {
		l.Acquire(id, 2, true) // the campaign holds every slot
	}
	if l.Acquire(id, 2, false) {
		t.Fatal("campaign work went over the share")
	}
	for i := range 2 {
		if !l.acquire(id, 2, false, "ai:reply") {
			t.Fatalf("AI turn %d was deferred by the campaign", i)
		}
	}
	if l.acquire(id, 2, false, "ai:reply") {
		t.Fatal("AI turns went over the share")
	}
	l.release(id, "ai:reply")
	if !l.acquire(id, 2, false, "ai:reply") {
		t.Fatal("a finished AI turn did not free its slot")
	}
	for range 2 {
		l.release(id, "ai:reply")
	}
	for range 4 {
		l.Release(id)
	}
	if l.total != 0 || len(l.running) != 0 || len(l.apart) != 0 {
		t.Fatalf("slots leaked: %d %v %v", l.total, l.running, l.apart)
	}
}

// The limiters of the two kinds of slots count apart.
func TestLimitersCountApart(t *testing.T) {
	l := NewLimiters(WorkersOptions{ServerOptions: ServerOptions{Concurrency: 4}, Interactive: 2}, func(context.Context) float64 { return 0.5 })
	id := uuid.New()
	for range 4 {
		l.shared.Acquire(id, 2, true)
	}
	if !l.interactive.Acquire(id, 1, false) {
		t.Error("the campaign used up the interactive share")
	}
	// The abuse limit: one tenant never holds all interactive slots.
	if l.interactive.Acquire(id, 1, false) {
		t.Error("one tenant took every interactive slot")
	}
	if !l.interactive.Acquire(uuid.New(), 1, false) {
		t.Error("another tenant found no interactive slot")
	}
}
