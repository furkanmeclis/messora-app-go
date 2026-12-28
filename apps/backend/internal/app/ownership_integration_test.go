//go:build integration

package app

import (
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
)

func (h *harness) replyAs(token, conv, text string) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: token,
		body: map[string]any{"type": "text", "text": map[string]any{"body": text}}})
}

// assigneeOf is the ID of who has the conversation, "" for nobody.
func (h *harness) assigneeOf(conv string) string {
	h.t.Helper()
	return h.str("SELECT coalesce(assignee_id::text, '') FROM conversations WHERE id = $1", conv)
}

func (h *harness) conversationSeen(token, conv string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/conversations/" + conv, token: token})
	h.expect(r, 200, "")
	return r.data()
}

func (h *harness) handOver(token string, body map[string]any) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: "/api/v1/conversations/handover", token: token, body: body})
}

// waitSince makes the customer of a conversation wait since at.
func (h *harness) waitSince(conv string, at time.Time) {
	h.t.Helper()
	h.ownerExec(`UPDATE conversations SET waiting_since = $2 WHERE id = $1`, conv, at)
}

func (h *harness) announceWaiting() int {
	h.t.Helper()
	n, err := h.svc.inbox.AnnounceWaiting(h.ctx())
	if err != nil {
		h.t.Fatal(err)
	}
	h.notifyPump()
	return n
}

func (h *harness) noticesOf(token, kind string) []map[string]any {
	h.t.Helper()
	all, _ := h.notifications(token, "")
	return slices.DeleteFunc(all, func(n map[string]any) bool { return n["kind"] != kind })
}

// Whoever answers a conversation nobody has takes it; somebody's stays
// theirs, and an API key takes none.
func TestReplyTakesTheConversation(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	h.inbound(testCustomer, "wamid.own1", "Merhaba", time.Now())
	conv := h.conversationOf(testCustomer)

	h.expect(h.replyAs(ali, conv, "Hoş geldiniz"), 202, "")
	if got := h.assigneeOf(conv); got != aliID {
		t.Fatalf("assignee %q, want Ali", got)
	}
	h.want(1, `SELECT count(*) FROM conversation_events WHERE conversation_id = $1 AND kind = 'assigned' AND actor_id = $2`, conv, aliID)
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'conversation.assigned' AND entity_id = $1`, conv)
	// The owner answers, too: it stays Ali's.
	h.expect(h.replyAs(owner, conv, "Ek bilgi"), 202, "")
	if got := h.assigneeOf(conv); got != aliID {
		t.Fatalf("assignee %q after the owner's reply, want Ali", got)
	}
	h.want(1, `SELECT count(*) FROM conversation_events WHERE conversation_id = $1 AND kind = 'assigned'`, conv)

	r := h.do(call{method: "POST", path: "/api/v1/api-keys", token: owner, body: map[string]any{"name": "Bot",
		"scopes": []string{"conversations.read", "conversations.reply", "messages.send"}}})
	h.expect(r, 201, "")
	h.inbound("905321110077", "wamid.own2", "Selam", time.Now())
	other := h.conversationOf("905321110077")
	h.expect(h.do(call{method: "POST", path: "/api/v1/messages", token: r.data()["secret"].(string), body: map[string]any{
		"to": "+905321110077", "type": "text", "text": map[string]any{"body": "Otomatik"}}}), 202, "")
	if got := h.assigneeOf(other); got != "" {
		t.Fatalf("an API key took the conversation: %q", got)
	}
}

// Of several who answer at the same moment exactly one gets it; all
// messages go out. They are members who see every conversation: an agent
// whose request starts after a colleague's reply no longer sees it.
func TestTwoRepliesAtOnceAssignOne(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	tokens := []string{owner}
	for _, m := range []string{"a@example.com", "b@example.com", "c@example.com"} {
		tok, _ := h.invite(owner, m, "admin")
		tokens = append(tokens, tok)
	}
	h.inbound(testCustomer, "wamid.race", "Merhaba", time.Now())
	conv := h.conversationOf(testCustomer)
	var wg sync.WaitGroup
	statuses := make([]int, len(tokens))
	for i, tok := range tokens {
		wg.Add(1)
		go func() {
			defer wg.Done()
			statuses[i] = h.replyAs(tok, conv, "Buyurun").status
		}()
	}
	wg.Wait()
	for _, s := range statuses {
		if s != 202 {
			t.Fatalf("replies: %v", statuses)
		}
	}
	if h.assigneeOf(conv) == "" {
		t.Fatal("nobody has it")
	}
	h.want(1, `SELECT count(*) FROM conversation_events WHERE conversation_id = $1 AND kind = 'assigned'`, conv)
	h.want(len(tokens), `SELECT count(*) FROM messages WHERE direction = 'outbound'`)
}

func TestHandOverInBulk(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	veli, veliID := h.invite(owner, "veli@example.com", "agent")
	var convs []string
	for _, n := range []string{"905321110001", "905321110002", "905321110003"} {
		h.inbound(n, "wamid.ho"+n, "Merhaba", time.Now())
		convs = append(convs, h.conversationOf(n))
	}
	h.ownerExec(`UPDATE conversations SET assignee_id = $1`, aliID)
	h.ownerExec(`UPDATE conversations SET status = 'closed' WHERE id = $1`, convs[2])

	// The number to confirm.
	r := h.do(call{method: "GET", path: "/api/v1/conversations/assignees", token: owner})
	h.expect(r, 200, "")
	for _, a := range r.list() {
		if m := a.(map[string]any); m["id"] == aliID && m["open"] != float64(2) {
			t.Fatalf("open conversations: %v", m)
		}
	}
	toVeli := map[string]any{"from_user_id": aliID, "to": "user", "assignee_id": veliID}
	// An agent moves their own, not somebody else's.
	h.expect(h.handOver(veli, toVeli), 403, "FORBIDDEN")
	h.expect(h.handOver(owner, map[string]any{"from_user_id": aliID, "to": "user", "assignee_id": aliID}), 422, "VALIDATION_ERROR")
	h.expect(h.handOver(owner, map[string]any{"from_user_id": aliID, "to": "department", "department_id": uuid.NewString()}), 409, "DEPARTMENTS_MODE_OFF")

	r = h.handOver(owner, toVeli)
	h.expect(r, 200, "")
	if r.data()["moved"] != float64(2) {
		t.Fatalf("moved: %s", r.raw)
	}
	if h.assigneeOf(convs[0]) != veliID || h.assigneeOf(convs[1]) != veliID || h.assigneeOf(convs[2]) != aliID {
		t.Fatal("the open ones are not Veli's, or the closed one moved")
	}
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'conversation.bulk_handover' AND entity_id = $1 AND changes->>'moved' = '2'`, aliID)
	h.notifyPump()
	if n := h.noticesOf(veli, "conversation.bulk_handover"); len(n) != 1 {
		t.Fatalf("Veli's notifications: %v", n)
	}
	if n := h.noticesOf(veli, "conversation.assigned"); len(n) != 0 {
		t.Fatalf("one notification per conversation: %v", n)
	}
	// Back to the pool, by the person themself.
	r = h.handOver(veli, map[string]any{"from_user_id": veliID, "to": "pool"})
	h.expect(r, 200, "")
	if r.data()["moved"] != float64(2) || h.assigneeOf(convs[0]) != "" {
		t.Fatalf("pool: %s", r.raw)
	}
	// Nothing left: no entry about nothing.
	r = h.handOver(ali, map[string]any{"from_user_id": aliID, "to": "pool"})
	h.expect(r, 200, "")
	if r.data()["moved"] != float64(0) {
		t.Fatalf("again: %s", r.raw)
	}
	h.want(2, `SELECT count(*) FROM audit_logs WHERE action = 'conversation.bulk_handover'`)
}

// To a department: placed there, never back with the person relieved.
func TestHandOverToDepartment(t *testing.T) {
	s := newSLASetup(t)
	h := s.h
	sales := h.createDepartment(s.owner, "Satış", "sales")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: s.owner, body: map[string]any{
		"members": []map[string]any{{"user_id": s.agentID, "role": "member"}, {"user_id": s.leadID, "role": "lead"}}}}), 200, "")
	r := h.handOver(s.owner, map[string]any{"from_user_id": s.agentID, "to": "department", "department_id": sales})
	h.expect(r, 200, "")
	if r.data()["moved"] != float64(1) {
		t.Fatalf("moved: %s", r.raw)
	}
	if h.assigneeOf(s.conv) == s.agentID {
		t.Fatal("still with the person relieved")
	}
	h.want(1, `SELECT count(*) FROM conversations WHERE id = $1 AND department_id = $2`, s.conv, sales)
}

func TestNoReplyNeeded(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	at := time.Now().Add(-2 * time.Hour)
	h.inbound(testCustomer, "wamid.nr1", "Teşekkürler", at)
	conv := h.conversationOf(testCustomer)
	h.waitSince(conv, at)
	set := func(on bool) resp {
		return h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/no-reply-needed", token: owner, body: map[string]any{"no_reply_needed": on}})
	}
	if c := h.conversationSeen(owner, conv); c["overdue"] != true || len(h.conversations(owner, "?waiting=true")) != 1 || len(h.conversations(owner, "?overdue=true")) != 1 {
		t.Fatalf("not waiting: %v", c)
	}
	h.expect(set(true), 200, "")
	h.expect(set(true), 200, "")
	if c := h.conversationSeen(owner, conv); c["no_reply_needed"] != true || c["overdue"] != false {
		t.Fatalf("still waits: %v", c)
	}
	if len(h.conversations(owner, "?waiting=true")) != 0 || len(h.conversations(owner, "?overdue=true")) != 0 || h.announceWaiting() != 0 {
		t.Fatal("still in the waiting list")
	}
	h.want(1, `SELECT count(*) FROM conversation_activity WHERE conversation_id = $1 AND kind = 'no_reply_needed'`, conv)
	// Taken back: waits since the same moment.
	h.expect(set(false), 200, "")
	if len(h.conversations(owner, "?waiting=true")) != 1 || len(h.conversations(owner, "?overdue=true")) != 1 {
		t.Fatal("not back in the waiting list")
	}
	h.expect(set(true), 200, "")
	h.inbound(testCustomer, "wamid.nr2", "Bir sorum daha var", time.Now())
	if c := h.conversationSeen(owner, conv); c["no_reply_needed"] == true || c["overdue"] != false || len(h.conversations(owner, "?waiting=true")) != 1 {
		t.Fatalf("a new message does not wait anew: %v", c)
	}
	h.expect(h.replyAs(owner, conv, "Buyurun"), 202, "")
	h.expect(set(true), 409, "NOT_WAITING")
}

// "No reply needed" stops the department's response clock, and a later
// message starts a fresh one.
func TestNoReplyNeededStopsClock(t *testing.T) {
	s := newSLASetup(t)
	h := s.h
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + s.conv + "/no-reply-needed", token: s.owner,
		body: map[string]any{"no_reply_needed": true}}), 200, "")
	if res := s.tick(time.Now().Add(2 * time.Hour)); res.Breached != 0 {
		t.Fatalf("breached: %+v", res)
	}
	h.inbound(testCustomer, "wamid.sla2", "bir de şu var", time.Now())
	h.want(1, `SELECT count(*) FROM sla_clocks WHERE state = 'running' AND kind <> 'resolution'`)
}

func TestWaitingAlerts(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	veli, _ := h.invite(owner, "veli@example.com", "agent")
	now := time.Now()
	h.inbound("905321110001", "wamid.w1", "Merhaba", now)
	h.inbound("905321110002", "wamid.w2", "Merhaba", now)
	taken, free := h.conversationOf("905321110001"), h.conversationOf("905321110002")
	h.ownerExec(`UPDATE conversations SET assignee_id = $2 WHERE id = $1`, taken, aliID)
	if h.announceWaiting() != 0 {
		t.Fatal("announced at once")
	}
	h.waitSince(taken, now.Add(-45*time.Minute))
	h.waitSince(free, now.Add(-15*time.Minute))
	if n := h.announceWaiting(); n != 2 {
		t.Fatalf("announced %d, want 2", n)
	}
	if n := h.noticesOf(ali, "conversation.waiting"); len(n) != 1 {
		t.Fatalf("Ali's waits: %v", n)
	}
	if n := h.noticesOf(veli, "conversation.waiting"); len(n) != 0 {
		t.Fatalf("Veli hears of Ali's: %v", n)
	}
	if n := h.noticesOf(veli, "conversation.unassigned"); len(n) != 1 {
		t.Fatalf("nobody has taken: %v", n)
	}
	// Once per wait.
	if n := h.announceWaiting(); n != 0 {
		t.Fatalf("announced again: %d", n)
	}
	// A flood gathers in the same notification.
	for i, n := range []string{"905321110003", "905321110004", "905321110005"} {
		h.inbound(n, "wamid.flood"+n, "Merhaba", now)
		h.waitSince(h.conversationOf(n), now.Add(-time.Duration(15+i)*time.Minute))
	}
	if n := h.announceWaiting(); n != 3 {
		t.Fatalf("announced %d, want 3", n)
	}
	if n := h.noticesOf(veli, "conversation.unassigned"); len(n) != 1 || n[0]["count"] != float64(4) {
		t.Fatalf("not gathered: %v", n)
	}
	// The company's setting.
	r := h.do(call{method: "GET", path: "/api/v1/settings/waiting-alerts", token: owner})
	h.expect(r, 200, "")
	if d := r.data(); d["waiting_enabled"] != true || d["waiting_minutes"] != float64(30) || d["unassigned_minutes"] != float64(10) {
		t.Fatalf("defaults: %s", r.raw)
	}
	body := map[string]any{"waiting_enabled": false, "waiting_minutes": 60, "unassigned_enabled": false, "unassigned_minutes": 20}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/waiting-alerts", token: ali, body: body}), 403, "FORBIDDEN")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/waiting-alerts", token: owner, body: body}), 200, "")
	h.inbound("905321110006", "wamid.w6", "Merhaba", now)
	h.waitSince(h.conversationOf("905321110006"), now.Add(-2*time.Hour))
	if n := h.announceWaiting(); n != 0 {
		t.Fatalf("switched off, announced %d", n)
	}
	body["waiting_minutes"] = 2
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/waiting-alerts", token: owner, body: body}), 422, "VALIDATION_ERROR")
}

// A person switches it off for themself.
func TestWaitingAlertsOffForOnePerson(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, _ := h.invite(owner, "ali@example.com", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: ali, body: map[string]any{
		"events": []map[string]any{{"kind": "conversation.unassigned", "in_app": false, "push": false, "email": false, "mobile_push": false}}}}), 200, "")
	h.inbound(testCustomer, "wamid.off", "Merhaba", time.Now())
	h.waitSince(h.conversationOf(testCustomer), time.Now().Add(-time.Hour))
	h.announceWaiting()
	if n := h.noticesOf(ali, "conversation.unassigned"); len(n) != 0 {
		t.Fatalf("Ali: %v", n)
	}
	if n := h.noticesOf(owner, "conversation.unassigned"); len(n) != 1 {
		t.Fatalf("owner: %v", n)
	}
}

func TestOverduePerPerson(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	_, aliID := h.invite(owner, "ali@example.com", "agent")
	for i, n := range []string{"905321110001", "905321110002"} {
		h.inbound(n, "wamid.od"+n, "Merhaba", time.Now())
		h.waitSince(h.conversationOf(n), time.Now().Add(-time.Duration(i)*time.Hour))
	}
	h.ownerExec(`UPDATE conversations SET assignee_id = $1`, aliID)
	r := h.do(call{method: "GET", path: "/api/v1/conversations/assignees", token: owner})
	h.expect(r, 200, "")
	seen := false
	for _, a := range r.list() {
		if m := a.(map[string]any); m["id"] == aliID {
			seen = true
			if m["open"] != float64(2) || m["overdue"] != float64(1) {
				t.Fatalf("Ali: %v", m)
			}
		}
	}
	if !seen {
		t.Fatal("Ali is not listed")
	}
	if got := h.conversations(owner, "?overdue=true"); len(got) != 1 || got[0]["overdue"] != true {
		t.Fatalf("overdue: %v", got)
	}
}

// Managers start a conversation, agents do not.
func TestManagerSendsFirstMessage(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	manager, _ := h.invite(owner, "mgr@example.com", "manager")
	agent, _ := h.invite(owner, "ali@example.com", "agent")
	if !slices.Contains(h.permissionsOf(manager), "messages.send") {
		t.Fatal("managers lack messages.send")
	}
	if slices.Contains(h.permissionsOf(agent), "messages.send") {
		t.Fatal("agents have messages.send")
	}
	body := map[string]any{"to": "+905321119988", "type": "text", "text": map[string]any{"body": "Merhaba"}}
	h.expect(h.do(call{method: "POST", path: "/api/v1/messages", token: agent, body: body}), 403, "FORBIDDEN")
	if r := h.do(call{method: "POST", path: "/api/v1/messages", token: manager, body: body}); r.status == 403 {
		t.Fatalf("manager: %s", r.raw)
	}
}
