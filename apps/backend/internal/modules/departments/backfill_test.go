package departments

import (
	"context"
	"testing"
)

func TestBackfillNeverUsesAI(t *testing.T) {
	ai := &fakeMethod{kind: MethodAI, to: &salesID}
	external := &fakeMethod{kind: MethodExternal, to: &salesID}
	number := &fakeMethod{kind: MethodNumber}
	tag := &fakeMethod{kind: MethodTag}
	methods := backfillMethods([]Method{ai, number, external, tag})
	if len(methods) != 2 || methods[0].Kind() != MethodNumber || methods[1].Kind() != MethodTag {
		t.Fatalf("methods: %v", methods)
	}
	d, _ := chain(context.Background(), nil, methods, RouteInput{Departments: active(salesID, defaultID)}, defaultID, "")
	if d.DepartmentID != defaultID || d.Reason != ReasonDefault || ai.calls != 0 || external.calls != 0 {
		t.Fatalf("got %+v (ai %d, external %d)", d, ai.calls, external.calls)
	}
}
