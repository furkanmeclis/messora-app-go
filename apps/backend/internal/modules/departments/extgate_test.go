package departments

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

type fakeGate struct {
	active map[string]bool
	err    error
}

func (g fakeGate) Active(_ context.Context, key string) (bool, error) {
	if g.err != nil {
		return false, g.err
	}
	return g.active[key], nil
}

func TestActiveAllNeedsEveryKey(t *testing.T) {
	ctx := context.Background()
	g := fakeGate{active: map[string]bool{KeyDepartments: true, KeySLA: false}}
	if ok, err := ActiveAll(ctx, g, KeyDepartments); err != nil || !ok {
		t.Fatalf("departments alone: %v %v", ok, err)
	}
	if ok, err := ActiveAll(ctx, g, KeyDepartments, KeySLA); err != nil || ok {
		t.Fatalf("departments + sla: %v %v", ok, err)
	}
	boom := errors.New("boom")
	if _, err := ActiveAll(ctx, fakeGate{err: boom}, KeyDepartments); !errors.Is(err, boom) {
		t.Fatalf("error: %v", err)
	}
}

// A catalogue plan decides by the extension's state; a plan without the
// extension system falls back to the installation (and what it requires).
func TestPlanGateStates(t *testing.T) {
	ctx := tenant.WithID(context.Background(), uuid.New())
	withExt := entitlements.Plan{Extensions: map[string]entitlements.ExtState{
		KeyDepartments: entitlements.ExtActive, KeyTickets: entitlements.ExtPaused}}
	g := &PlanGate{Plans: entitlements.Static(withExt)}
	if st, _ := g.State(ctx, KeyDepartments); st != entitlements.ExtActive {
		t.Fatalf("departments: %s", st)
	}
	if st, _ := g.State(ctx, KeyTickets); st != entitlements.ExtPaused {
		t.Fatalf("tickets: %s", st)
	}
	if st, _ := g.State(ctx, KeySLA); st != entitlements.ExtNotInstalled {
		t.Fatalf("sla: %s", st)
	}

	installed := map[string]string{KeyDepartments: "active", KeyTickets: "active", KeyNotes: "paused"}
	g = &PlanGate{Plans: entitlements.Static(entitlements.Plan{}),
		Installed: func(context.Context) (map[string]string, error) { return installed, nil }}
	for key, want := range map[string]entitlements.ExtState{
		KeyDepartments: entitlements.ExtActive, KeyTickets: entitlements.ExtActive,
		KeyNotes: entitlements.ExtPaused, KeySLA: entitlements.ExtNotInstalled,
	} {
		if st, err := g.State(ctx, key); err != nil || st != want {
			t.Fatalf("%s: %s %v, want %s", key, st, err, want)
		}
	}
	installed[KeyDepartments] = "paused"
	if st, _ := g.State(ctx, KeyTickets); st != entitlements.ExtRequiresInactive {
		t.Fatalf("tickets without departments: %s", st)
	}
	e, ok := apperr.As(Require(ctx, g, KeyTickets))
	if !ok || e.Status != 403 || e.Code != entitlements.CodeExtensionNotActive || e.Details[0].Code != KeyTickets ||
		e.Details[1].Code != string(entitlements.ExtRequiresInactive) {
		t.Fatalf("require: %+v", e)
	}
	if err := Require(ctx, g, KeySLA); err == nil {
		t.Fatal("require sla: nil")
	}
}
