package departments

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

type fakeAI struct {
	access   ai.AccessState
	result   ai.RouteResult
	err      error
	routes   int
	outcomes []string
	depts    []*uuid.UUID
}

func (f *fakeAI) Access(context.Context) (ai.AccessState, error) { return f.access, nil }

func (f *fakeAI) Route(_ context.Context, in ai.RouteInput) (ai.RouteResult, error) {
	f.routes++
	return f.result, f.err
}

func (f *fakeAI) SetRouteOutcome(_ context.Context, _ uuid.UUID, d *uuid.UUID, outcome string) error {
	f.outcomes = append(f.outcomes, outcome)
	f.depts = append(f.depts, d)
	return nil
}

func aiInput() RouteInput {
	return RouteInput{Departments: []db.Department{{ID: salesID, Code: "sales", Status: StatusActive}, {ID: supportID, Code: "support", Status: StatusActive}},
		Messages: []db.RoutingMessagesRow{{Body: "Fiyat nedir?"}}, AIThreshold: 0.7}
}

func usage() *uuid.UUID { id := uuid.New(); return &id }

func TestAIMethodBelowThresholdFallsThrough(t *testing.T) {
	f := &fakeAI{access: ai.AccessState{OK: true}, result: ai.RouteResult{DepartmentCode: "sales", Confidence: 0.5, UsageID: usage()}}
	_, ok, err := AIMethod{AI: f}.Place(context.Background(), nil, aiInput())
	if ok || err != nil || len(f.outcomes) != 1 || f.outcomes[0] != ai.RouteNotSure {
		t.Fatalf("matched %v, err %v, outcomes %v", ok, err, f.outcomes)
	}
	f.result.Confidence = 0.9
	d, ok, err := AIMethod{AI: f}.Place(context.Background(), nil, aiInput())
	if !ok || err != nil || d.DepartmentID != salesID || f.outcomes[1] != ai.RouteMatched || *f.depts[1] != salesID {
		t.Fatalf("above: %+v %v %v", d, ok, err)
	}
}

func TestAIMethodUnknownCodeInvalid(t *testing.T) {
	f := &fakeAI{access: ai.AccessState{OK: true}, result: ai.RouteResult{DepartmentCode: "billing", Confidence: 0.99, UsageID: usage()}}
	if _, ok, err := (AIMethod{AI: f}).Place(context.Background(), nil, aiInput()); ok || err != nil || f.outcomes[0] != ai.RouteInvalid {
		t.Fatalf("matched %v, err %v, outcomes %v", ok, err, f.outcomes)
	}
	// "unsure" is not invalid.
	f.result.DepartmentCode = ai.RouteUnsure
	if _, ok, _ := (AIMethod{AI: f}).Place(context.Background(), nil, aiInput()); ok || f.outcomes[1] != ai.RouteNotSure {
		t.Fatalf("unsure: %v", f.outcomes)
	}
}

func TestAIMethodSkippedWithoutAccess(t *testing.T) {
	f := &fakeAI{access: ai.AccessState{Reason: ai.AccessNoCredits}}
	d, ok, err := AIMethod{AI: f}.Place(context.Background(), nil, aiInput())
	if ok || !errors.Is(err, ErrSkipped) || f.routes != 0 || d.Detail["reason"] != ai.AccessNoCredits {
		t.Fatalf("got %+v %v %v (routes %d)", d, ok, err, f.routes)
	}
	// In the chain: recorded as skipped, the default takes it.
	dec, _ := chain(context.Background(), nil, []Method{AIMethod{AI: f}}, aiInput(), defaultID, "")
	tried := dec.Detail["tried"].([]map[string]any)
	if dec.DepartmentID != defaultID || tried[0]["outcome"] != "skipped" || tried[0]["reason"] != ai.AccessNoCredits {
		t.Fatalf("chain: %+v", dec)
	}
}
