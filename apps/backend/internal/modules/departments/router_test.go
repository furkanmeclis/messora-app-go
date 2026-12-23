package departments

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
)

var (
	salesID   = uuid.MustParse("0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e01")
	supportID = uuid.MustParse("0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e02")
	defaultID = uuid.MustParse("0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e03")
)

func dept(id uuid.UUID, rule string, days int32) *db.Department {
	return &db.Department{ID: id, ReopenRule: rule, ReopenDays: days, Status: StatusActive}
}

func TestCampaignReplyWinsOverSticky(t *testing.T) {
	now := time.Now()
	closed := now.Add(-24 * time.Hour)
	c := db.Conversation{DepartmentID: &supportID, RoutingState: "placed"}
	a := decideInbound(c, messaging.RoutingInput{Reopened: true, PrevClosedAt: &closed}, dept(supportID, "same", 7), &salesID, now)
	if a.kind != actionPlace || a.department != salesID || a.reason != "campaign" {
		t.Fatalf("got %+v", a)
	}
	// An open conversation already in the campaign's department keeps it.
	c.DepartmentID = &salesID
	if a := decideInbound(c, messaging.RoutingInput{}, dept(salesID, "window", 7), &salesID, now); a.kind != actionKeep {
		t.Fatalf("got %+v", a)
	}
}

func TestReopenWithinWindowSticks(t *testing.T) {
	now := time.Now()
	closed := now.Add(-3 * 24 * time.Hour)
	c := db.Conversation{DepartmentID: &supportID, RoutingState: "placed"}
	a := decideInbound(c, messaging.RoutingInput{Reopened: true, PrevClosedAt: &closed}, dept(supportID, "window", 7), nil, now)
	if a.kind != actionPlace || a.department != supportID || a.reason != "sticky" {
		t.Fatalf("got %+v", a)
	}
	// Open, with a department: nothing to do.
	if a := decideInbound(c, messaging.RoutingInput{}, dept(supportID, "window", 7), nil, now); a.kind != actionKeep {
		t.Fatalf("open: %+v", a)
	}
}

func TestReopenAfterWindowReroutes(t *testing.T) {
	now := time.Now()
	closed := now.Add(-9 * 24 * time.Hour)
	c := db.Conversation{DepartmentID: &supportID, RoutingState: "placed"}
	if a := decideInbound(c, messaging.RoutingInput{Reopened: true, PrevClosedAt: &closed}, dept(supportID, "window", 7), nil, now); a.kind != actionRoute {
		t.Fatalf("after the window: %+v", a)
	}
	if a := decideInbound(c, messaging.RoutingInput{Reopened: true, PrevClosedAt: &closed}, dept(supportID, "same", 7), nil, now); a.kind != actionPlace {
		t.Fatalf("rule same: %+v", a)
	}
	if a := decideInbound(c, messaging.RoutingInput{Reopened: true, PrevClosedAt: &closed}, dept(supportID, "reroute", 7), nil, now); a.kind != actionRoute {
		t.Fatalf("rule reroute: %+v", a)
	}
	// No department (or an archived one): routed.
	if a := decideInbound(db.Conversation{RoutingState: "none"}, messaging.RoutingInput{NewContact: true}, nil, nil, now); a.kind != actionRoute {
		t.Fatalf("new: %+v", a)
	}
	if a := decideInbound(db.Conversation{RoutingState: "pending"}, messaging.RoutingInput{}, nil, nil, now); a.kind != actionJoin {
		t.Fatalf("pending: %+v", a)
	}
}

type fakeMethod struct {
	kind  string
	to    *uuid.UUID
	err   error
	calls int
}

func (f *fakeMethod) Kind() string { return f.kind }

func (f *fakeMethod) Place(context.Context, *db.Queries, RouteInput) (Decision, bool, error) {
	f.calls++
	if f.err != nil {
		return Decision{}, false, f.err
	}
	if f.to == nil {
		return Decision{}, false, nil
	}
	return Decision{DepartmentID: *f.to}, true, nil
}

func active(ids ...uuid.UUID) []db.Department {
	out := make([]db.Department, len(ids))
	for i, id := range ids {
		out[i] = db.Department{ID: id, Status: StatusActive}
	}
	return out
}

func TestChainFirstMatchWins(t *testing.T) {
	number := &fakeMethod{kind: MethodNumber, to: &salesID}
	tag := &fakeMethod{kind: MethodTag, to: &supportID}
	d, _ := chain(context.Background(), nil, []Method{number, tag}, RouteInput{Departments: active(salesID, supportID, defaultID)}, defaultID, "")
	if d.DepartmentID != salesID || d.Reason != MethodNumber || tag.calls != 0 {
		t.Fatalf("got %+v (tag calls %d)", d, tag.calls)
	}
	// A match on an archived or unknown department falls through.
	gone := uuid.New()
	number.to = &gone
	d, _ = chain(context.Background(), nil, []Method{number, tag}, RouteInput{Departments: active(salesID, supportID, defaultID)}, defaultID, "")
	if d.DepartmentID != supportID || d.Reason != MethodTag {
		t.Fatalf("archived match: %+v", d)
	}
}

func TestNoMatchGoesDefault(t *testing.T) {
	number := &fakeMethod{kind: MethodNumber}
	broken := &fakeMethod{kind: MethodExternal, err: errors.New("timeout")}
	d, _ := chain(context.Background(), nil, []Method{number, broken}, RouteInput{Departments: active(salesID, defaultID)}, defaultID, "")
	if d.DepartmentID != defaultID || d.Reason != "default" {
		t.Fatalf("got %+v", d)
	}
	tried, _ := d.Detail["tried"].([]map[string]any)
	if len(tried) != 2 || tried[0]["method"] != MethodNumber || tried[0]["outcome"] != "no_match" ||
		tried[1]["outcome"] != "error" || tried[1]["error"] != "timeout" {
		t.Fatalf("detail: %+v", d.Detail)
	}
}
