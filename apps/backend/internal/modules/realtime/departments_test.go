package realtime

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func TestChannelsPendingOnlyInboxAll(t *testing.T) {
	a := uuid.New()
	c := conversation(nil)
	c.DepartmentID, c.RoutingState = &a, "pending"
	got := ConversationChannelsFor(c, true, []uuid.UUID{uuid.New()})
	if want := []string{InboxChannel, ConversationChannel(c.ID)}; !slices.Equal(got, want) {
		t.Fatalf("pending: %v, want %v", got, want)
	}
}

func TestChannelsDepartmentUnassigned(t *testing.T) {
	a := uuid.New()
	c := conversation(nil)
	c.DepartmentID, c.RoutingState = &a, "placed"
	got := ConversationChannelsFor(c, true, nil)
	if !slices.Contains(got, DepartmentChannel(a)) || slices.Contains(got, UnassignedChannel) {
		t.Fatalf("department, unassigned: %v", got)
	}
	// Assigned in mode: the assignee and the department both see it; a
	// grantee gets it on their own channel.
	me, g := uuid.New(), uuid.New()
	c.AssigneeID = &me
	got = ConversationChannelsFor(c, true, []uuid.UUID{g})
	for _, ch := range []string{PersonalChannel(me), DepartmentChannel(a), PersonalChannel(g)} {
		if !slices.Contains(got, ch) {
			t.Fatalf("assigned: %v lacks %s", got, ch)
		}
	}
	// Outside mode the department is ignored (today's rule).
	c.AssigneeID = nil
	if got = ConversationChannelsFor(c, false, nil); !slices.Equal(got, ConversationChannels(c)) || slices.Contains(got, DepartmentChannel(a)) {
		t.Fatalf("outside mode: %v", got)
	}
}

func TestTransferNotifiesOldDepartment(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	before := conversation(nil)
	before.DepartmentID, before.RoutingState = &a, "placed"
	after := before
	after.DepartmentID = &b
	tx := &fakeTx{}
	if err := PublishConversationChangeFor(context.Background(), tx, before, after, true, nil); err != nil {
		t.Fatal(err)
	}
	got := tx.channels()
	if !slices.Contains(got, DepartmentChannel(a)) || !slices.Contains(got, DepartmentChannel(b)) {
		t.Fatalf("transfer: %v", got)
	}
	// One event, one id, on every channel.
	for _, r := range tx.rows {
		if r.body["id"] != tx.rows[0].body["id"] || r.body["department_id"] != b.String() {
			t.Fatalf("event %v", r.body)
		}
	}
}

func deptChecks(member uuid.UUID, mode, inAny bool) Checks {
	return Checks{
		Department: func(_ context.Context, _ *principal.Principal, id uuid.UUID) (bool, error) { return id == member, nil },
		Mode:       func(context.Context) bool { return mode },
		InAny:      func(context.Context, *principal.Principal) (bool, error) { return inAny, nil },
	}
}

func TestAuthorizeDepartmentChannel(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	ctx := context.Background()
	chk := deptChecks(a, true, true)
	if err := AuthorizeWith(ctx, agent, w(DepartmentChannel(a)), chk); err != nil {
		t.Fatalf("member of A: %v", err)
	}
	if err := AuthorizeWith(ctx, agent, w(DepartmentChannel(b)), chk); !errors.Is(err, ErrChannelForbidden) {
		t.Fatalf("member of A → B: %v", err)
	}
	for _, d := range []uuid.UUID{a, b} {
		if err := AuthorizeWith(ctx, owner, w(DepartmentChannel(d)), chk); err != nil {
			t.Fatalf("read_all: %v", err)
		}
	}
	if err := AuthorizeWith(ctx, viewer, w(DepartmentChannel(a)), chk); !errors.Is(err, ErrChannelForbidden) {
		t.Fatalf("no inbox permission: %v", err)
	}
	if err := AuthorizeWith(ctx, agent, w("inbox:department:not-a-uuid"), chk); !errors.Is(err, ErrChannelForbidden) {
		t.Fatalf("malformed: %v", err)
	}
	// Without the department checks nobody but read_all gets one.
	if err := AuthorizeWith(ctx, agent, w(DepartmentChannel(a)), Checks{}); !errors.Is(err, ErrChannelForbidden) {
		t.Fatalf("no checks: %v", err)
	}
}

func TestUnassignedChannelRefusedForMemberInMode(t *testing.T) {
	ctx := context.Background()
	a := uuid.New()
	if err := AuthorizeWith(ctx, agent, w(UnassignedChannel), deptChecks(a, true, true)); !errors.Is(err, ErrChannelForbidden) {
		t.Fatalf("member in mode: %v", err)
	}
	if err := AuthorizeWith(ctx, agent, w(UnassignedChannel), deptChecks(a, true, false)); err != nil {
		t.Fatalf("no department in mode: %v", err)
	}
	if err := AuthorizeWith(ctx, agent, w(UnassignedChannel), deptChecks(a, false, true)); err != nil {
		t.Fatalf("outside mode: %v", err)
	}
}

func TestSyncDepartmentScope(t *testing.T) {
	a := uuid.New()
	var scope ConversationScope
	s := Syncer{Checks: deptChecks(a, true, true), Conversations: func(_ context.Context, _ *principal.Principal, sc ConversationScope, _ time.Time, _ int) ([]db.Conversation, error) {
		scope = sc
		return nil, nil
	}}
	if _, _, err := s.Sync(context.Background(), agent, w(DepartmentChannel(a)), time.Now()); err != nil {
		t.Fatal(err)
	}
	if scope.Department == nil || *scope.Department != a {
		t.Fatalf("scope %+v", scope)
	}
}
