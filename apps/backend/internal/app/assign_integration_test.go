//go:build integration

package app

import (
	"encoding/json"
	"fmt"
	"testing"
	"time"
)

type assignEnv struct {
	h       *harness
	owner   string
	support string
	tokens  []string
	ids     []string
}

// newAssignEnv is Departments mode with Support (the default department,
// in mode) and n agents in it, in invitation (and id) order.
func newAssignEnv(t *testing.T, mode string, cap int, n int) assignEnv {
	h := newHarness(t)
	owner, _ := h.connect()
	e := assignEnv{h: h, owner: owner}
	e.support = h.createDepartment(owner, "Destek", "support")
	h.enterDepartmentsMode(owner)
	body := map[string]any{"assignment_mode": mode}
	if cap > 0 {
		body["member_cap"] = cap
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/departments/" + e.support, token: owner, body: body}), 200, "")
	h.ownerExec(`UPDATE departments SET is_default = (id = $1)`, e.support)
	members := []map[string]any{}
	for i := range n {
		tok, id := h.invite(owner, fmt.Sprintf("agent%d@example.com", i), "agent")
		e.tokens, e.ids = append(e.tokens, tok), append(e.ids, id)
		members = append(members, map[string]any{"user_id": id, "role": "member"})
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + e.support + "/members", token: owner, body: map[string]any{"members": members}}), 200, "")
	return e
}

func (e assignEnv) status(i int, status string) {
	e.h.expect(e.h.do(call{method: "PUT", path: "/api/v1/me/status", token: e.tokens[i], body: map[string]any{"status": status}}), 200, "")
}

// pooled makes n pooled conversations of Support, oldest first.
func (e assignEnv) pooled(n int) []string {
	var out []string
	for i := range n {
		num := fmt.Sprintf("9053211100%02d", 40+i)
		e.h.inbound(num, fmt.Sprintf("wamid.as%d", i), "merhaba", time.Now().Add(time.Duration(i-n)*time.Minute))
		c := e.h.conversationOf(num)
		e.h.placeIn(c, e.support)
		e.h.ownerExec(`UPDATE conversations SET created_at = now() - make_interval(mins => $2::int) WHERE id = $1`, c, n-i)
		out = append(out, c)
	}
	return out
}

func (e assignEnv) drain() {
	e.h.t.Helper()
	raw, _ := json.Marshal(map[string]any{"department_id": e.support})
	if err := e.h.svc.departments.HandleDrain(e.h.ctx(), raw); err != nil {
		e.h.t.Fatal(err)
	}
}

func (e assignEnv) assignee(conv string) string {
	var a *string
	_ = e.h.pool.QueryRow(e.h.ctx(), `SELECT assignee_id::text FROM conversations WHERE id = $1`, conv).Scan(&a)
	if a == nil {
		return ""
	}
	return *a
}

func TestRoundRobinSkipsUnavailableAndFull(t *testing.T) {
	e := newAssignEnv(t, "round_robin", 1, 3)
	e.status(0, "available")
	e.status(1, "busy")
	e.status(2, "available")
	convs := e.pooled(3)
	e.drain()
	if a, b, c := e.assignee(convs[0]), e.assignee(convs[1]), e.assignee(convs[2]); a != e.ids[0] || b != e.ids[2] || c != "" {
		t.Fatalf("assignees %q %q %q (members %v)", a, b, c, e.ids)
	}
	if n := e.h.count(`SELECT count(*) FROM conversation_activity WHERE kind = 'assignee_changed'`); n != 2 {
		t.Fatalf("activity: %d", n)
	}
}

func TestLeastBusyIgnoresWaitingOnCustomer(t *testing.T) {
	e := newAssignEnv(t, "least_busy", 0, 2)
	e.status(0, "available")
	e.status(1, "available")
	convs := e.pooled(4)
	// Agent 0 has two open conversations waiting on the customer, agent 1
	// one where the customer wrote last.
	e.h.ownerExec(`UPDATE conversations SET assignee_id = $2, last_inbound_at = now() - interval '1 hour', last_message_at = now(), waiting_since = NULL WHERE id = ANY($1::uuid[])`,
		convs[:2], e.ids[0])
	e.h.ownerExec(`UPDATE conversations SET assignee_id = $2, last_inbound_at = now(), last_message_at = now(), waiting_since = now() WHERE id = $1`, convs[2], e.ids[1])
	e.drain()
	if a := e.assignee(convs[3]); a != e.ids[0] {
		t.Fatalf("assigned to %q, want agent 0 %s", a, e.ids[0])
	}
}

func TestPreferredAssigneeWins(t *testing.T) {
	e := newAssignEnv(t, "round_robin", 0, 2)
	e.status(0, "available")
	e.status(1, "available")
	// A new customer: routing places it in Support (the default) and
	// round robin gives it to the first member.
	e.h.inbound(testCustomer, "wamid.pref1", "merhaba", time.Now())
	conv := e.h.conversationOf(testCustomer)
	e.h.pump(e.h.ctx(), 3)
	if a := e.assignee(conv); a != e.ids[0] {
		t.Fatalf("first placement: %q", a)
	}
	// The pool's next would be agent 1, but the conversation's own last
	// assignee is preferred when it comes back.
	e.h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = now() WHERE id = $1`, conv)
	e.h.inbound(testCustomer, "wamid.pref2", "yine ben", time.Now().Add(time.Second))
	if a := e.assignee(conv); a != e.ids[0] {
		t.Fatalf("reopen: %q", a)
	}
}

func TestReopenGoesToLastAssigneeWhenAvailable(t *testing.T) {
	e := newAssignEnv(t, "round_robin", 0, 2)
	e.status(0, "available")
	e.status(1, "available")
	e.h.inbound(testCustomer, "wamid.ro1", "merhaba", time.Now())
	conv := e.h.conversationOf(testCustomer)
	e.h.placeIn(conv, e.support)
	e.h.ownerExec(`UPDATE conversations SET assignee_id = $2, status = 'closed', closed_at = now() WHERE id = $1`, conv, e.ids[1])
	e.status(1, "break")
	e.h.inbound(testCustomer, "wamid.ro2", "yine ben", time.Now().Add(time.Second))
	if a := e.assignee(conv); a != e.ids[0] {
		t.Fatalf("last assignee on a break: got %q", a)
	}
	e.h.ownerExec(`UPDATE conversations SET assignee_id = $2, status = 'closed', closed_at = now() WHERE id = $1`, conv, e.ids[1])
	e.status(1, "available")
	e.h.inbound(testCustomer, "wamid.ro3", "tekrar", time.Now().Add(2*time.Second))
	if a := e.assignee(conv); a != e.ids[1] {
		t.Fatalf("last assignee available: got %q", a)
	}
}

func TestDrainAssignsOldestFirst(t *testing.T) {
	e := newAssignEnv(t, "round_robin", 1, 1)
	convs := e.pooled(3)
	e.status(0, "available")
	if n := e.h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:departments:drain' AND payload->>'department_id' = $1`, e.support); n != 1 {
		t.Fatalf("drain tasks: %d", n)
	}
	e.drain()
	if a, b := e.assignee(convs[0]), e.assignee(convs[1]); a != e.ids[0] || b != "" {
		t.Fatalf("oldest first: %q %q", a, b)
	}
	// Closing it frees the member: the close drains the pool again.
	e.h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = now() WHERE id = $1`, convs[0])
	if n := e.h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:departments:drain' AND payload->>'department_id' = $1`, e.support); n != 2 {
		t.Fatalf("drain tasks after close: %d", n)
	}
	e.drain()
	if a := e.assignee(convs[1]); a != e.ids[0] {
		t.Fatalf("after close: %q", a)
	}
}

func TestTakeConflict(t *testing.T) {
	e := newAssignEnv(t, "pool", 0, 2)
	convs := e.pooled(1)
	path := "/api/v1/conversations/" + convs[0] + "/take"
	r := e.h.do(call{method: "POST", path: path, token: e.tokens[0]})
	e.h.expect(r, 200, "")
	if a, _ := r.data()["assignee"].(map[string]any); a == nil || a["id"] != e.ids[0] || r.data()["owner_type"] != "human" {
		t.Fatalf("take: %s", r.raw)
	}
	e.h.expect(e.h.do(call{method: "POST", path: path, token: e.tokens[1]}), 409, "CONVERSATION_TAKEN")
	outsider, _ := e.h.invite(e.owner, "outsider@example.com", "agent")
	e.h.expect(e.h.do(call{method: "POST", path: path, token: outsider}), 404, "")
}
