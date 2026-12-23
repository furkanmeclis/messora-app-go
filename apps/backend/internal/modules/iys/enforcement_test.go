package iys

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestRequiredFollowsSwitchAndExemption(t *testing.T) {
	on, exempt := false, map[uuid.UUID]bool{}
	calls := 0
	e := NewEnforcement(func(context.Context) bool { return on }, func(_ context.Context, id uuid.UUID) (bool, error) {
		calls++
		return exempt[id], nil
	})
	now := time.Now()
	e.now = func() time.Time { return now }
	a := uuid.New()
	ctx := context.Background()
	if r, err := e.Required(ctx, a); err != nil || r {
		t.Fatalf("off: %v %v", r, err)
	}
	on = true
	e.Invalidate(a)
	if r, _ := e.Required(ctx, a); !r {
		t.Fatal("on: not required")
	}
	exempt[a] = true
	// Cached for 30 s.
	if r, _ := e.Required(ctx, a); !r {
		t.Fatal("cache ignored")
	}
	now = now.Add(31 * time.Second)
	if r, _ := e.Required(ctx, a); r {
		t.Fatal("on + exempt: required")
	}
	if calls < 2 {
		t.Fatalf("exemption read %d times", calls)
	}
}
