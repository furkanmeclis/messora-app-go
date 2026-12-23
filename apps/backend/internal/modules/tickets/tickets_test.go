package tickets

import (
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestViewerSees(t *testing.T) {
	me, other, sales, support := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	v := Viewer{UserID: me, Departments: []uuid.UUID{sales}}
	cases := []struct {
		name string
		t    db.Ticket
		want bool
	}{
		{"own department", db.Ticket{DepartmentID: &sales}, true},
		{"other department", db.Ticket{DepartmentID: &support, CreatedBy: &me}, false},
		{"assigned in another department", db.Ticket{DepartmentID: &support, AssigneeID: &me}, true},
		{"no department, mine", db.Ticket{CreatedBy: &me}, true},
		{"no department, theirs", db.Ticket{CreatedBy: &other}, false},
	}
	for _, c := range cases {
		if got := v.Sees(c.t); got != c.want {
			t.Errorf("%s: %v", c.name, got)
		}
	}
	if !(Viewer{SeesAll: true}).Sees(db.Ticket{DepartmentID: &support}) {
		t.Error("read_all")
	}
}
