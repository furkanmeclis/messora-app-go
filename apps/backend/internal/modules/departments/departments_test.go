package departments

import (
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func code(err error) string {
	if e, ok := apperr.As(err); ok {
		if e.Field != "" {
			return e.Code + ":" + e.Field
		}
		return e.Code
	}
	if err != nil {
		return err.Error()
	}
	return ""
}

func ptr[T any](v T) *T { return &v }

// A lead edits their department's day-to-day fields; the default flag,
// archiving, the code and the AI profile stay with owners and admins.
func TestLeadCannotChangeDefaultOrArchive(t *testing.T) {
	lead, manager := actor{lead: true}, actor{manage: true}
	ok := Input{Name: ptr("Destek"), Description: ptr("x"), AssignmentMode: ptr("round_robin"), MemberCap: ptr(int32(5)),
		ClearBusinessHours: true, ReopenRule: ptr("same"), ReopenDays: ptr(int32(3))}
	if err := authorizeUpdate(lead, ok); err != nil {
		t.Fatalf("lead's own fields: %v", err)
	}
	for name, in := range map[string]Input{
		"archive":    {Status: ptr(StatusArchived)},
		"code":       {Code: ptr("support")},
		"ai profile": {AIProfileID: ptr(uuid.New())},
		"clear ai":   {ClearAIProfile: true},
	} {
		if got := code(authorizeUpdate(lead, in)); got != CodeLeadNotAllowed {
			t.Errorf("lead %s: %s", name, got)
		}
		if err := authorizeUpdate(manager, in); err != nil {
			t.Errorf("manager %s: %v", name, err)
		}
	}
	if got := code(authorizeManage(lead)); got != CodeLeadNotAllowed {
		t.Errorf("lead sets the default: %s", got)
	}
	if got := code(authorizeManage(actor{})); got != "FORBIDDEN" {
		t.Errorf("member sets the default: %s", got)
	}
	if got := code(authorizeUpdate(actor{}, ok)); got != "FORBIDDEN" {
		t.Errorf("member edits: %s", got)
	}
	if err := authorizeManage(manager); err != nil {
		t.Fatal(err)
	}
}

// A lead's change of the members leaves the department a lead; owners and
// admins may leave it without one. Roles are lead or member, each user once.
func TestLastLeadCannotBeRemoved(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	lead, manager := actor{lead: true}, actor{manage: true}
	if got := code(checkMembers(lead, []Member{{UserID: a, Role: RoleMember}, {UserID: b, Role: RoleMember}})); got != CodeLastLead {
		t.Fatalf("lead removes the last lead: %s", got)
	}
	if got := code(checkMembers(lead, nil)); got != CodeLastLead {
		t.Fatalf("lead empties the department: %s", got)
	}
	if err := checkMembers(lead, []Member{{UserID: a, Role: RoleMember}, {UserID: b, Role: RoleLead}}); err != nil {
		t.Fatalf("another lead stays: %v", err)
	}
	if err := checkMembers(manager, []Member{{UserID: a, Role: RoleMember}}); err != nil {
		t.Fatalf("manager: %v", err)
	}
	if got := code(checkMembers(manager, []Member{{UserID: a, Role: "owner"}})); got != "VALIDATION_ERROR:members" {
		t.Fatalf("unknown role: %s", got)
	}
	if got := code(checkMembers(manager, []Member{{UserID: a, Role: RoleLead}, {UserID: a, Role: RoleMember}})); got != "VALIDATION_ERROR:members" {
		t.Fatalf("a user twice: %s", got)
	}
}

func TestCodeValidation(t *testing.T) {
	for _, c := range []string{"Sales", "s", "-sales", "satış", "sales tr", "a234567890123456789012345678901234"} {
		if got := code(checkCode(c)); got != "VALIDATION_ERROR:code" {
			t.Errorf("%q: %s", c, got)
		}
	}
	for _, c := range []string{"sales_tr", "support", "b2b-sales", "9x"} {
		if err := checkCode(c); err != nil {
			t.Errorf("%q: %v", c, err)
		}
	}
}

func TestBusinessHoursValidated(t *testing.T) {
	bad := []map[string]any{
		{"mon": []any{map[string]any{"start": "18:00", "end": "09:00"}}},
		{"funday": []any{}},
		{},
	}
	for _, h := range bad {
		d := &db.Department{}
		_, err := apply(d, Input{BusinessHours: h})
		if got := code(err); got != "VALIDATION_ERROR:business_hours" {
			t.Errorf("%v: %s", h, got)
		}
	}
	d := &db.Department{}
	if _, err := apply(d, Input{BusinessHours: map[string]any{"mon": []any{map[string]any{"start": "09:00", "end": "18:00"}}}}); err != nil {
		t.Fatal(err)
	}
}
