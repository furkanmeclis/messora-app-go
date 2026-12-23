package search

import (
	"testing"

	"github.com/google/uuid"
)

func TestVisibilityFilterDepartmentMember(t *testing.T) {
	agent := user("conversations.read")
	a, b := uuid.MustParse("0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e01"), uuid.MustParse("0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e02")
	me := agent.ID.String()
	got := inboxVisibility(agent, KindConversations, Inbox{DeptMode: true, Departments: []uuid.UUID{a, b}})
	want := `assignee = "` + me + `" OR (department != "pending" AND (department IN ["` + a.String() + `", "` + b.String() +
		`"] OR readers IN ["` + me + `", "dept:` + a.String() + `", "dept:` + b.String() + `"]))`
	if len(got) != 1 || got[0] != want {
		t.Fatalf("got %q\nwant %q", got, want)
	}
}

func TestVisibilityFilterNoDepartment(t *testing.T) {
	agent := user("conversations.read")
	me := agent.ID.String()
	got := inboxVisibility(agent, KindMessages, Inbox{DeptMode: true})
	want := `assignee = "` + me + `" OR (department != "pending" AND ((assignee = "none" AND department = "none") OR readers IN ["` + me + `"]))`
	if len(got) != 1 || got[0] != want {
		t.Fatalf("got %q\nwant %q", got, want)
	}
}

func TestVisibilityFilterOutsideMode(t *testing.T) {
	agent := user("conversations.read")
	got := inboxVisibility(agent, KindConversations, Inbox{})
	if want := `assignee IN ["none", "` + agent.ID.String() + `"]`; len(got) != 1 || got[0] != want {
		t.Fatalf("got %q", got)
	}
	if f := inboxVisibility(user("conversations.read_all"), KindMessages, Inbox{DeptMode: true, SeesAll: true}); f != nil {
		t.Fatalf("read_all: %q", f)
	}
}

func TestDepartmentDocFields(t *testing.T) {
	a := uuid.MustParse("0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e01")
	if department(&a, "placed") != a.String() || department(&a, "pending") != "pending" || department(nil, "none") != "none" {
		t.Fatal("department field")
	}
}
