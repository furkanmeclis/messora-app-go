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
	// They use the panel, so they are not offline, and nothing was chosen.
	if r.data()["status"] != "available" || r.data()["auto"] != true {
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

// used makes the member's session as if last used so long ago; the next
// request is a use of the panel.
func (h *harness) used(userID string, ago time.Duration) {
	h.t.Helper()
	h.ownerExec(`UPDATE user_sessions SET last_seen_at = now() - make_interval(secs => $2) WHERE user_id = $1`, userID, ago.Seconds())
}

func (h *harness) myStatus(token string) (status string, auto bool) {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/me/status", token: token})
	h.expect(r, 200, "")
	return r.data()["status"].(string), r.data()["auto"].(bool)
}

// statusOf is how a colleague sees a member.
func (h *harness) statusOf(token, userID string) string {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/colleagues", token: token})
	h.expect(r, 200, "")
	for _, x := range r.list() {
		if m := x.(map[string]any); m["id"] == userID {
			return m["status"].(string)
		}
	}
	h.t.Fatalf("no colleague %s: %s", userID, r.raw)
	return ""
}

func (h *harness) setStatus(token string, body map[string]any) {
	h.t.Helper()
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/status", token: token, body: body}), 200, "")
}

// The status is the core's: without Departments it works, follows real use
// and keeps no history.
func TestStatusWithoutDepartments(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	h.uninstall("departments")
	h.expect(h.do(call{method: "GET", path: "/api/v1/departments", token: owner}), 403, "EXTENSION_NOT_ACTIVE")
	tok, id := h.invite(owner, "mehmet@example.com", "agent")
	if st, auto := h.myStatus(tok); st != "available" || !auto {
		t.Fatalf("nothing chosen: %s %v", st, auto)
	}
	if st := h.statusOf(owner, id); st != "available" {
		t.Fatalf("who uses the app is not offline: %s", st)
	}
	h.used(id, 11*time.Minute)
	if st := h.statusOf(owner, id); st != "offline" {
		t.Fatalf("away: %s", st)
	}
	if st, _ := h.myStatus(tok); st != "available" {
		t.Fatalf("back: %s", st)
	}
	if st := h.statusOf(owner, id); st != "available" {
		t.Fatalf("back, for the others: %s", st)
	}
	// What they chose stays, during the absence and after it.
	h.setStatus(tok, map[string]any{"status": "busy"})
	h.used(id, 2*time.Hour)
	if st := h.statusOf(owner, id); st != "offline" {
		t.Fatalf("busy and away: %s", st)
	}
	if st, auto := h.myStatus(tok); st != "busy" || auto || h.statusOf(owner, id) != "busy" {
		t.Fatalf("busy and back: %s", st)
	}
	// Offline is chosen for now, not for the next visit.
	h.setStatus(tok, map[string]any{"status": "offline"})
	h.used(id, 2*time.Minute)
	if st, _ := h.myStatus(tok); st != "offline" {
		t.Fatalf("they chose offline: %s", st)
	}
	h.used(id, 11*time.Minute)
	if st, _ := h.myStatus(tok); st != "available" {
		t.Fatalf("back after offline: %s", st)
	}
	if n := h.count(`SELECT count(*) FROM member_status_history`); n != 0 {
		t.Fatalf("%d lines of history without Departments", n)
	}
	if n := h.countRows(`SELECT count(*) FROM outbox_events WHERE topic LIKE 'rt:%inbox:department:%' AND payload->>'type' = 'presence.updated'`); n != 0 {
		t.Fatalf("%d department events", n)
	}
	// Another workspace sees nobody of this one.
	other := h.tenant("statusother")
	stranger := other.ownerSession("owner@statusother.test", "Other")
	if r := other.do(call{method: "GET", path: "/api/v1/colleagues", token: stranger}); len(r.list()) != 0 {
		t.Fatalf("colleagues across workspaces: %s", r.raw)
	}
}

// In Departments mode the sweep stores offline; the return restores what the
// member chose, and automatic assignment goes on reading the stored status.
func TestStatusReturnsInDepartments(t *testing.T) {
	h, _, _, aTok, aID, bTok, bID := presenceSetup(t)
	stored := func(id string) string {
		var st string
		if err := h.pool.QueryRow(h.ctx(), `SELECT coalesce((SELECT status FROM member_status WHERE user_id = $1), 'none')`, id).Scan(&st); err != nil {
			t.Fatal(err)
		}
		return st
	}
	sweep := func() {
		t.Helper()
		if _, err := h.svc.departments.PresenceSweep(h.ctx()); err != nil {
			t.Fatal(err)
		}
	}
	back := time.Now().Add(30 * time.Minute).UTC().Format(time.RFC3339)
	h.setStatus(aTok, map[string]any{"status": "break", "back_at": back})
	h.used(aID, 11*time.Minute)
	sweep()
	if st := stored(aID); st != "offline" {
		t.Fatalf("swept: %s", st)
	}
	if st, auto := h.myStatus(aTok); st != "break" || auto || stored(aID) != "break" {
		t.Fatalf("the break is theirs again: %s, stored %s", st, stored(aID))
	}
	// A break whose end has passed is over when they come back.
	h.used(aID, 11*time.Minute)
	sweep()
	h.ownerExec(`UPDATE member_status SET chosen_back_at = now() - interval '1 minute' WHERE user_id = $1`, aID)
	if st, _ := h.myStatus(aTok); st != "available" || stored(aID) != "available" {
		t.Fatalf("after the break: %s, stored %s", st, stored(aID))
	}
	// Who never chose has a status to be assigned by once they are here.
	if st := stored(bID); st != "none" {
		t.Fatalf("b: %s", st)
	}
	h.used(bID, 2*time.Minute)
	h.myStatus(bTok)
	if st := stored(bID); st != "available" {
		t.Fatalf("b is here: %s", st)
	}
}
