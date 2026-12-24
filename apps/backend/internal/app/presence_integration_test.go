//go:build integration

package app

import (
	"slices"
	"testing"
	"time"
)

// presenceSetup is Departments mode with Support and two members of it.
func presenceSetup(t *testing.T) (h *harness, owner, support, aTok, aID, bTok, bID string) {
	h = newHarness(t)
	owner, _ = h.connect()
	support = h.createDepartment(owner, "Destek", "support")
	h.enterDepartmentsMode(owner)
	aTok, aID = h.invite(owner, "a@example.com", "agent")
	bTok, bID = h.invite(owner, "b@example.com", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + support + "/members", token: owner, body: map[string]any{
		"members": []map[string]any{{"user_id": aID, "role": "member"}, {"user_id": bID, "role": "lead"}}}}), 200, "")
	return
}

func TestSetStatusWritesHistory(t *testing.T) {
	h, owner, support, aTok, aID, _, _ := presenceSetup(t)
	r := h.do(call{method: "GET", path: "/api/v1/me/status", token: aTok})
	h.expect(r, 200, "")
	if r.data()["status"] != "offline" {
		t.Fatalf("initial: %s", r.raw)
	}
	back := time.Now().Add(30 * time.Minute).UTC().Format(time.RFC3339)
	for _, body := range []map[string]any{{"status": "available"}, {"status": "break", "back_at": back}, {"status": "break", "back_at": back}} {
		h.expect(h.do(call{method: "PUT", path: "/api/v1/me/status", token: aTok, body: body}), 200, "")
	}
	if n := h.count(`SELECT count(*) FROM member_status_history WHERE user_id = $1`, aID); n != 2 {
		t.Fatalf("history rows: %d", n)
	}
	if n := h.count(`SELECT count(*) FROM member_status_history WHERE user_id = $1 AND ended_at IS NULL AND status = 'break'`, aID); n != 1 {
		t.Fatal("the open row is not the break")
	}
	if n := h.countRows(`SELECT count(*) FROM outbox_events WHERE topic LIKE 'rt:%inbox:department:` + support + `' AND payload->>'type' = 'presence.updated'`); n != 3 {
		t.Fatalf("presence events: %d", n)
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/status", token: aTok, body: map[string]any{"status": "lunch"}}), 422, "")
	r = h.do(call{method: "GET", path: "/api/v1/departments/" + support + "/presence", token: owner})
	h.expect(r, 200, "")
	found := false
	for _, m := range r.list() {
		if m := m.(map[string]any); m["user_id"] == aID && m["status"] == "break" && m["back_at"] != nil {
			found = true
		}
	}
	if !found {
		t.Fatalf("presence: %s", r.raw)
	}
	from := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)
	to := time.Now().Add(time.Hour).UTC().Format(time.RFC3339)
	r = h.do(call{method: "GET", path: "/api/v1/departments/reports/presence?from=" + from + "&to=" + to, token: owner})
	h.expect(r, 200, "")
	if len(r.list()) != 2 {
		t.Fatalf("report: %s", r.raw)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/departments/reports/presence?from=" + from + "&to=" + to, token: aTok}), 403, "")
}

func TestSweepMarksOffline(t *testing.T) {
	h, _, _, aTok, aID, bTok, bID := presenceSetup(t)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/status", token: aTok, body: map[string]any{"status": "available"}}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/status", token: bTok, body: map[string]any{"status": "available"}}), 200, "")
	h.ownerExec(`UPDATE user_sessions SET last_seen_at = now() - interval '11 minutes' WHERE user_id = $1`, aID)
	h.ownerExec(`UPDATE user_sessions SET last_seen_at = now() - interval '9 minutes' WHERE user_id = $1`, bID)
	n, err := h.svc.departments.PresenceSweep(h.ctx())
	if err != nil || n != 1 {
		t.Fatalf("swept %d, %v", n, err)
	}
	if c := h.count(`SELECT count(*) FROM member_status WHERE user_id = $1 AND status = 'offline' AND auto`, aID); c != 1 {
		t.Fatal("a is not offline")
	}
	if c := h.count(`SELECT count(*) FROM member_status WHERE user_id = $1 AND status = 'available'`, bID); c != 1 {
		t.Fatal("b changed")
	}
}

func TestAvailableTriggersDrain(t *testing.T) {
	h, _, support, aTok, _, _, _ := presenceSetup(t)
	drains := func() int {
		return h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:departments:drain' AND payload->>'department_id' = $1`, support)
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/status", token: aTok, body: map[string]any{"status": "busy"}}), 200, "")
	if n := drains(); n != 0 {
		t.Fatalf("busy drained: %d", n)
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/status", token: aTok, body: map[string]any{"status": "available"}}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/status", token: aTok, body: map[string]any{"status": "available"}}), 200, "")
	if n := drains(); n != 1 {
		t.Fatalf("drains: %d", n)
	}
}

// A lead without users.manage finds who can join their department; the
// list leaves out its members, invited people and other leads' callers.
func TestDepartmentMemberCandidates(t *testing.T) {
	h, owner, support, aTok, _, bTok, _ := presenceSetup(t)
	_, cID := h.invite(owner, "c@example.com", "agent")
	path := "/api/v1/departments/" + support + "/member-candidates"
	ids := func(token string) []string {
		t.Helper()
		r := h.do(call{method: "GET", path: path, token: token})
		h.expect(r, 200, "")
		var out []string
		for _, m := range r.list() {
			out = append(out, m.(map[string]any)["user_id"].(string))
		}
		return out
	}
	// The owner and c are not in the department; its two agents are.
	for _, token := range []string{owner, bTok} {
		if got := ids(token); len(got) != 2 || !slices.Contains(got, cID) {
			t.Fatalf("candidates: %v", got)
		}
	}
	h.expect(h.do(call{method: "GET", path: path, token: aTok}), 403, "")
	h.ownerExec(`UPDATE tenant_memberships SET status = 'disabled' WHERE user_id = $1`, cID)
	if got := ids(owner); slices.Contains(got, cID) {
		t.Fatalf("a disabled member is offered: %v", got)
	}
}
