package automation

import (
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestTransferStepCompiles(t *testing.T) {
	d := uuid.New()
	if _, err := Compile([]Step{{Type: "transfer_to_department", DepartmentID: &d, Note: "fatura"}}); err != nil {
		t.Fatalf("valid transfer step rejected: %v", err)
	}
	for name, st := range map[string]Step{
		"no department": {Type: "transfer_to_department"},
		"long note":     {Type: "transfer_to_department", DepartmentID: &d, Note: strings.Repeat("x", 2001)},
	} {
		if _, err := Compile([]Step{st}); err == nil {
			t.Errorf("%s accepted", name)
		}
	}
}

func TestDepartmentConditionMatches(t *testing.T) {
	for _, op := range []string{"equals", "not_equals"} {
		steps := []Step{{Type: "condition", If: &Condition{Field: "conversation.department", Operator: op, Value: "support"},
			Then: []Step{{Type: "mute", Seconds: 60}}}}
		if _, err := Compile(steps); err != nil {
			t.Fatalf("%s rejected: %v", op, err)
		}
	}
	if _, err := Compile([]Step{{Type: "condition", If: &Condition{Field: "conversation.departments", Operator: "equals", Value: "x"},
		Then: []Step{{Type: "mute", Seconds: 60}}}}); err == nil {
		t.Fatal("an unknown conversation field was accepted")
	}
}
