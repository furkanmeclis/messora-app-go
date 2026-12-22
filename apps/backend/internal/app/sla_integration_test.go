//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/sla"
)

type slaSetup struct {
	h               *harness
	owner, agent    string
	agentID, leadID string
	support, conv   string
}

// newSLASetup: Departments mode with one department (Destek, the default)
// whose targets are 30 minutes for the first answer and 60 for the next,
// warned 15 minutes before; Ayşe is its member, Mehmet its lead; a
// customer wrote and the conversation is Ayşe's.
func newSLASetup(t *testing.T) slaSetup {
	h := newHarness(t)
	owner, _ := h.connect()
	s := slaSetup{h: h, owner: owner}
	s.support = h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + s.support + "/default", token: owner}), 200, "")
	h.enterDepartmentsMode(owner)
	var leadTok string
	s.agent, s.agentID = h.invite(owner, "ayse@example.com", "agent")
	leadTok, s.leadID = h.invite(owner, "mehmet@example.com", "agent")
	_ = leadTok
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + s.support + "/members", token: owner, body: map[string]any{
		"members": []map[string]any{{"user_id": s.agentID, "role": "member"}, {"user_id": s.leadID, "role": "lead"}}}}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + s.support + "/sla-policies", token: owner, body: map[string]any{
		"policies": []map[string]any{{"ticket_priority": nil, "first_response_minutes": 30, "next_response_minutes": 60,
			"resolution_minutes": 1440, "warn_before_minutes": 15}}}}), 200, "")
	h.inbound(testCustomer, "wamid.sla1", "siparişim nerede", time.Now())
	h.pump(h.ctx(), 1) // routing places it in the default department
	s.conv = h.conversationOf(testCustomer)
	h.ownerExec(`UPDATE conversations SET assignee_id = $2 WHERE id = $1`, s.conv, s.agentID)
	return s
}

func (s slaSetup) clocks() []map[string]any {
	s.h.t.Helper()
	r := s.h.do(call{method: "GET", path: "/api/v1/conversations/" + s.conv + "/sla", token: s.owner})
	s.h.expect(r, 200, "")
	var out []map[string]any
	for _, c := range r.data()["clocks"].([]any) {
		out = append(out, c.(map[string]any))
	}
	return out
}

func (s slaSetup) tick(at time.Time) sla.TickResult {
	s.h.t.Helper()
	s.h.svc.sla.SetClock(func() time.Time { return at })
	defer s.h.svc.sla.SetClock(time.Now)
	res, err := s.h.svc.sla.Tick(s.h.ctx())
	if err != nil {
		s.h.t.Fatal(err)
	}
	return res
}

func (s slaSetup) reply(text string) {
	s.h.t.Helper()
	s.h.expect(s.h.do(call{method: "POST", path: "/api/v1/conversations/" + s.conv + "/messages", token: s.owner,
		body: map[string]any{"type": "text", "text": map[string]any{"body": text}}}), 202, "")
}

func TestFirstResponseMetByReply(t *testing.T) {
	s := newSLASetup(t)
	c := s.clocks()
	if len(c) != 1 || c[0]["kind"] != "first_response" || c[0]["state"] != "running" || c[0]["target_minutes"].(float64) != 30 {
		t.Fatalf("clocks: %v", c)
	}
	due, _ := time.Parse(time.RFC3339Nano, c[0]["due_at"].(string))
	started, _ := time.Parse(time.RFC3339Nano, c[0]["started_at"].(string))
	if due.Sub(started) != 30*time.Minute {
		t.Fatalf("due %v after start %v", due, started)
	}
	s.reply("Kargoda, yarın sizde")
	c = s.clocks()
	if c[0]["state"] != "met" || c[0]["met_at"] == nil || c[0]["breached"] != false {
		t.Fatalf("after reply: %v", c)
	}
	r := s.h.do(call{method: "GET", path: "/api/v1/conversations/" + s.conv + "/sla", token: s.owner})
	if w := r.data()["window"].(map[string]any); w["open"] != true {
		t.Fatalf("window: %v", w)
	}
	// The customer's next message starts a next-response clock.
	s.h.inbound(testCustomer, "wamid.sla2", "teşekkürler, ya fatura?", time.Now())
	c = s.clocks()
	if len(c) != 2 || c[1]["kind"] != "next_response" || c[1]["target_minutes"].(float64) != 60 || c[1]["state"] != "running" {
		t.Fatalf("next: %v", c)
	}
}

func TestNotesDoNotMeetSLA(t *testing.T) {
	s := newSLASetup(t)
	s.h.expect(s.h.do(call{method: "POST", path: "/api/v1/conversations/" + s.conv + "/notes", token: s.owner,
		body: map[string]any{"body": "kargo firmasına soruldu"}}), 201, "")
	if c := s.clocks(); c[0]["state"] != "running" {
		t.Fatalf("a note met the target: %v", c)
	}
}

func TestClockPausesWhenClosed(t *testing.T) {
	s := newSLASetup(t)
	s.h.expect(s.h.do(call{method: "POST", path: "/api/v1/conversations/" + s.conv + "/close", token: s.owner}), 200, "")
	// Hours later the paused clock has not breached.
	if res := s.tick(time.Now().Add(3 * time.Hour)); res.Paused != 1 || res.Breached != 0 {
		t.Fatalf("tick: %+v", res)
	}
	if c := s.clocks(); c[0]["state"] != "paused" || c[0]["due_at"] != nil {
		t.Fatalf("closed: %v", c)
	}
	s.h.expect(s.h.do(call{method: "POST", path: "/api/v1/conversations/" + s.conv + "/reopen", token: s.owner}), 200, "")
	if res := s.tick(time.Now()); res.Resumed != 1 || res.Breached != 0 {
		t.Fatalf("tick: %+v", res)
	}
	c := s.clocks()
	due, _ := time.Parse(time.RFC3339Nano, c[0]["due_at"].(string))
	if c[0]["state"] != "running" || time.Until(due) < 25*time.Minute {
		t.Fatalf("resumed: %v", c)
	}
}

func TestReopenNeverBreachesAtOnce(t *testing.T) {
	s := newSLASetup(t)
	// The clock started two hours ago and the conversation was closed
	// before any tick paused it; the customer writes again.
	s.h.ownerExec(`UPDATE sla_clocks SET started_at = now() - interval '2 hours', running_since = now() - interval '2 hours'`)
	s.h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = now() - interval '110 minutes' WHERE id = $1`, s.conv)
	s.h.inbound(testCustomer, "wamid.sla3", "hâlâ bekliyorum", time.Now())
	if res := s.tick(time.Now()); res.Breached != 0 {
		t.Fatalf("breached at once: %+v", res)
	}
	c := s.clocks()
	if len(c) != 2 || c[0]["state"] != "stopped" || c[1]["kind"] != "next_response" || c[1]["state"] != "running" {
		t.Fatalf("clocks: %v", c)
	}
}

func TestTransferKeepsFirstResponse(t *testing.T) {
	s := newSLASetup(t)
	sales := s.h.createDepartment(s.owner, "Satış", "sales")
	s.h.expect(s.h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/sla-policies", token: s.owner, body: map[string]any{
		"policies": []map[string]any{{"ticket_priority": nil, "first_response_minutes": 5, "next_response_minutes": 10, "resolution_minutes": nil, "warn_before_minutes": 1}}}}), 200, "")
	before := s.clocks()[0]
	s.h.expect(s.h.do(call{method: "POST", path: "/api/v1/conversations/" + s.conv + "/transfer", token: s.owner,
		body: map[string]any{"department_id": sales}}), 200, "")
	after := s.clocks()
	if len(after) != 1 || after[0]["id"] != before["id"] || after[0]["target_minutes"].(float64) != 30 || after[0]["state"] != "running" {
		t.Fatalf("first response changed: %v", after)
	}
	// A next-response clock follows the new department from now.
	s.reply("bakıyorum")
	s.h.inbound(testCustomer, "wamid.sla4", "peki", time.Now())
	if c := s.clocks(); c[1]["target_minutes"].(float64) != 10 {
		t.Fatalf("next: %v", c)
	}
	s.h.expect(s.h.do(call{method: "POST", path: "/api/v1/conversations/" + s.conv + "/transfer", token: s.owner,
		body: map[string]any{"department_id": s.support}}), 200, "")
	c := s.clocks()
	if len(c) != 3 || c[1]["state"] != "stopped" || c[2]["kind"] != "next_response" || c[2]["target_minutes"].(float64) != 60 {
		t.Fatalf("re-targeted: %v", c)
	}
}

func TestWarnAssigneeThenLead(t *testing.T) {
	s := newSLASetup(t)
	s.h.allowLocalReceivers()
	s.h.createEndpoint(s.owner, newHookReceiver(t), "sla.warning", "sla.breached")
	notified := func(user string) int {
		return s.h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload->>'kind' = 'sla.warning'
			AND payload->'users' ? $1`, user)
	}
	if res := s.tick(time.Now().Add(10 * time.Minute)); res.Warned != 0 {
		t.Fatalf("too early: %+v", res)
	}
	if res := s.tick(time.Now().Add(16 * time.Minute)); res.Warned != 1 || notified(s.agentID) != 1 || notified(s.leadID) != 0 {
		t.Fatalf("assignee: %+v", res)
	}
	s.tick(time.Now().Add(18 * time.Minute))
	if notified(s.leadID) != 0 {
		t.Fatal("the lead was told too early")
	}
	if res := s.tick(time.Now().Add(22 * time.Minute)); res.Warned != 1 || notified(s.leadID) != 1 || notified(s.agentID) != 1 {
		t.Fatalf("lead: %+v", res)
	}
	if n := s.h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'sla.warning'`); n != 1 {
		t.Fatalf("webhooks: %d", n)
	}
}

func TestBreachIsPermanent(t *testing.T) {
	s := newSLASetup(t)
	s.h.allowLocalReceivers()
	s.h.createEndpoint(s.owner, newHookReceiver(t), "sla.warning", "sla.breached")
	if res := s.tick(time.Now().Add(31 * time.Minute)); res.Breached != 1 {
		t.Fatalf("tick: %+v", res)
	}
	c := s.clocks()
	if c[0]["state"] != "breached" || c[0]["breached"] != true {
		t.Fatalf("clock: %v", c)
	}
	for _, u := range []string{s.agentID, s.leadID} {
		if n := s.h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload->>'kind' = 'sla.breached'
			AND payload->'users' ? $1`, u); n != 1 {
			t.Fatalf("%s not told", u)
		}
	}
	// A late answer is recorded but the breach stays.
	s.reply("geç cevap")
	c = s.clocks()
	if c[0]["state"] != "breached" || c[0]["breached"] != true || c[0]["met_at"] == nil {
		t.Fatalf("after reply: %v", c)
	}
	if res := s.tick(time.Now().Add(2 * time.Hour)); res.Breached != 0 {
		t.Fatalf("breached twice: %+v", res)
	}
	r := s.h.do(call{method: "GET", path: "/api/v1/sla/report?from=" + time.Now().Add(-24*time.Hour).UTC().Format(time.RFC3339) +
		"&to=" + time.Now().Add(24*time.Hour).UTC().Format(time.RFC3339), token: s.owner})
	s.h.expect(r, 200, "")
	rows := r.list()
	if len(rows) != 1 || rows[0].(map[string]any)["breaches"].(float64) != 1 || rows[0].(map[string]any)["assignee_id"] != s.agentID {
		t.Fatalf("report: %s", r.raw)
	}
	if n := s.h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'sla.breached'`); n != 1 {
		t.Fatalf("webhooks: %d", n)
	}
}

func TestWindowClosingIsNotBreach(t *testing.T) {
	s := newSLASetup(t)
	s.reply("tamam")
	s.h.ownerExec(`UPDATE conversations SET last_inbound_at = now() - interval '22 hours 30 minutes' WHERE id = $1`, s.conv)
	res := s.tick(time.Now())
	if res.Windows != 1 || res.Breached != 0 {
		t.Fatalf("tick: %+v", res)
	}
	if n := s.h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver'
		AND payload->>'kind' = 'conversation.window_closing' AND payload->'users' ? $1`, s.agentID); n != 1 {
		t.Fatal("the assignee was not told")
	}
	if res := s.tick(time.Now()); res.Windows != 0 {
		t.Fatal("told twice")
	}
}

func TestSLANeedsExtension(t *testing.T) {
	s := newSLASetup(t)
	s.h.uninstall("departments-sla")
	departmentErr(t, s.h.do(call{method: "GET", path: "/api/v1/conversations/" + s.conv + "/sla", token: s.owner}), "departments-sla", "not_installed")
	// Clocks do not move while it is off; the rows stay.
	if res := s.tick(time.Now().Add(time.Hour)); res.Breached != 0 {
		t.Fatalf("tick: %+v", res)
	}
	if n := s.h.count(`SELECT count(*) FROM sla_clocks`); n != 1 {
		t.Fatal("clocks lost")
	}
}
