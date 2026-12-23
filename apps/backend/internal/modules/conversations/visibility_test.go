package conversations

import (
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestViewerAccess(t *testing.T) {
	me, other := uuid.New(), uuid.New()
	a, b := uuid.New(), uuid.New()
	conv := func(assignee, dept *uuid.UUID, routing string) db.Conversation {
		return db.Conversation{ID: uuid.New(), AssigneeID: assignee, DepartmentID: dept, RoutingState: routing}
	}
	readAll := Viewer{UserID: me, SeesAll: true, CanRead: true, DeptMode: true}
	memberA := Viewer{UserID: me, CanRead: true, DeptMode: true, Departments: []uuid.UUID{a}}
	noDept := Viewer{UserID: me, CanRead: true, DeptMode: true}
	outside := Viewer{UserID: me, CanRead: true}
	cases := []struct {
		name  string
		v     Viewer
		c     db.Conversation
		grant bool
		want  Access
	}{
		{"read_all pending", readAll, conv(nil, &a, "pending"), false, AccessFull},
		{"read_all other department", readAll, conv(&other, &b, "placed"), false, AccessFull},
		{"read_all no department", readAll, conv(nil, nil, "none"), false, AccessFull},
		{"member own department", memberA, conv(nil, &a, "placed"), false, AccessFull},
		{"member other department", memberA, conv(nil, &b, "placed"), false, AccessNone},
		{"member assigned in other department", memberA, conv(&me, &b, "placed"), false, AccessFull},
		{"member grant in other department", memberA, conv(&other, &b, "placed"), true, AccessReadOnly},
		{"member pending", memberA, conv(nil, &a, "pending"), false, AccessNone},
		{"no department unassigned none", noDept, conv(nil, nil, "none"), false, AccessFull},
		{"no department unassigned in A", noDept, conv(nil, &a, "placed"), false, AccessNone},
		{"no department assigned in A", noDept, conv(&me, &a, "placed"), false, AccessFull},
		{"outside unassigned", outside, conv(nil, &a, "placed"), false, AccessFull},
		{"outside assigned to other", outside, conv(&other, nil, "none"), false, AccessNone},
		{"outside assigned to me", outside, conv(&me, nil, "none"), false, AccessFull},
		{"cannot read", Viewer{UserID: me}, conv(nil, nil, "none"), false, AccessNone},
	}
	for _, tc := range cases {
		if got := tc.v.Access(tc.c, tc.grant); got != tc.want {
			t.Errorf("%s: got %v, want %v", tc.name, got, tc.want)
		}
	}
}
