//go:build integration

package app

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
)

// routingEnv is a workspace with an active message_received automation
// and the AI's inbound hook replaced by a counter.
type routingEnv struct {
	h        *harness
	owner    string
	aiCalls  int
	inputs   []messaging.RoutingInput
	deferred bool
}

func newRoutingEnv(t *testing.T) *routingEnv {
	h := newHarness(t)
	owner, _ := h.connect()
	env := &routingEnv{h: h, owner: owner}
	h.automation(owner, map[string]any{"name": "Price", "active": true, "trigger_type": "message_received",
		"trigger": map[string]any{"match": "contains", "keywords": []string{"fiyat"}},
		"steps":   []any{map[string]any{"type": "add_tag", "tag": "asked-price"}}})
	h.svc.messaging.SetInboundHook(func(context.Context, pgx.Tx, *db.Queries, db.Conversation, db.Message, messaging.InboundParts) error {
		env.aiCalls++
		return nil
	})
	h.svc.messaging.SetRoutingHook(func(_ context.Context, _ pgx.Tx, _ *db.Queries, _ db.Conversation, _ db.Message, in messaging.RoutingInput) (bool, error) {
		env.inputs = append(env.inputs, in)
		return env.deferred, nil
	})
	return env
}

func (e *routingEnv) evaluations() int {
	return e.h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:automation:evaluate'`)
}

func (e *routingEnv) resume(conv string) int {
	e.h.t.Helper()
	ctx := e.h.ctx()
	tx, err := e.h.pool.Begin(ctx)
	if err != nil {
		e.h.t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := db.New(tx)
	c, err := q.GetConversation(ctx, mustUUID(conv))
	if err != nil {
		e.h.t.Fatal(err)
	}
	n, err := e.h.svc.messaging.ResumeInbound(ctx, tx, q, c)
	if err != nil {
		e.h.t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		e.h.t.Fatal(err)
	}
	return n
}

func TestDeferredSkipsTriggersAndAI(t *testing.T) {
	env := newRoutingEnv(t)
	env.deferred = true
	env.h.inbound(testCustomer, "wamid.rt1", "fiyat nedir?", time.Now())
	if n := env.evaluations(); n != 0 || env.aiCalls != 0 {
		t.Fatalf("deferred: %d evaluations, %d AI calls", n, env.aiCalls)
	}
	if n := env.h.count(`SELECT count(*) FROM messages WHERE wamid = 'wamid.rt1'`); n != 1 {
		t.Fatal("message not stored")
	}
	if len(env.inputs) != 1 || !env.inputs[0].NewContact || env.inputs[0].Reopened {
		t.Fatalf("input: %+v", env.inputs)
	}
	// Without deferral the message goes on at once.
	env.deferred = false
	env.h.inbound(testCustomer, "wamid.rt2", "fiyat?", time.Now())
	if n := env.evaluations(); n != 1 || env.aiCalls != 1 {
		t.Fatalf("not deferred: %d evaluations, %d AI calls", n, env.aiCalls)
	}
}

func TestResumeInboundEmitsOnce(t *testing.T) {
	env := newRoutingEnv(t)
	env.deferred = true
	env.h.inbound(testCustomer, "wamid.rr1", "fiyat nedir?", time.Now().Add(-time.Second))
	env.h.inbound(testCustomer, "wamid.rr2", "fiyat?", time.Now())
	conv := env.h.conversationOf(testCustomer)
	if n := env.resume(conv); n != 2 {
		t.Fatalf("resumed %d", n)
	}
	if n := env.resume(conv); n != 0 {
		t.Fatalf("resumed again: %d", n)
	}
	if n := env.evaluations(); n != 2 || env.aiCalls != 2 {
		t.Fatalf("after resume: %d evaluations, %d AI calls", n, env.aiCalls)
	}
}

func TestHookSeesReopen(t *testing.T) {
	env := newRoutingEnv(t)
	env.h.inbound(testCustomer, "wamid.ro1", "merhaba", time.Now().Add(-time.Hour))
	conv := env.h.conversationOf(testCustomer)
	closed := time.Now().Add(-30 * time.Minute).UTC().Truncate(time.Microsecond)
	env.h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = $2 WHERE id = $1`, conv, closed)
	env.h.inbound(testCustomer, "wamid.ro2", "yine ben", time.Now())
	if len(env.inputs) != 2 {
		t.Fatalf("inputs: %+v", env.inputs)
	}
	in := env.inputs[1]
	if !in.Reopened || in.PrevClosedAt == nil || !in.PrevClosedAt.Equal(closed) || in.NewContact {
		t.Fatalf("reopen input: %+v", in)
	}
}

// routingMode is a workspace in Departments mode with Sales (the default)
// and Support, an active message_received automation and the routing
// hook of the router.
func routingMode(t *testing.T) (h *harness, owner, sales, support, number string) {
	h = newHarness(t)
	owner, _ = h.connect()
	sales = h.createDepartment(owner, "Satış", "sales")
	support = h.createDepartment(owner, "Destek", "support")
	h.enterDepartmentsMode(owner)
	h.automation(owner, map[string]any{"name": "Price", "active": true, "trigger_type": "message_received",
		"trigger": map[string]any{"match": "contains", "keywords": []string{"fiyat"}},
		"steps":   []any{map[string]any{"type": "add_tag", "tag": "asked-price"}}})
	if err := h.pool.QueryRow(h.ctx(), `SELECT id::text FROM phone_numbers LIMIT 1`).Scan(&number); err != nil {
		t.Fatal(err)
	}
	return h, owner, sales, support, number
}

func (h *harness) evaluations() int {
	return h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:automation:evaluate'`)
}

func TestRoutingPlacesByNumberAndResumes(t *testing.T) {
	h, owner, _, support, number := routingMode(t)
	r := h.do(call{method: "PUT", path: "/api/v1/departments/routing", token: owner, body: map[string]any{
		"methods":      []map[string]any{{"method": "number", "enabled": true}},
		"number_rules": []map[string]any{{"phone_number_id": number, "department_id": support}}, "tag_rules": []any{}}})
	h.expect(r, 200, "")
	if m := r.data()["methods"].([]any); len(m) != 4 || m[0].(map[string]any)["method"] != "number" || m[1].(map[string]any)["enabled"] != false {
		t.Fatalf("routing: %s", r.raw)
	}
	h.inbound(testCustomer, "wamid.route1", "fiyat nedir?", time.Now())
	conv := h.conversationOf(testCustomer)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'pending'`, conv); n != 1 {
		t.Fatal("not pending")
	}
	if n := h.evaluations(); n != 0 {
		t.Fatalf("automations ran before routing: %d", n)
	}
	h.pump(h.ctx(), 2)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'placed' AND routing_reason = 'number' AND department_id = $2`,
		conv, support); n != 1 {
		t.Fatal("not placed by number")
	}
	if n := h.count(`SELECT count(*) FROM messages WHERE wamid = 'wamid.route1' AND department_id = $1`, support); n != 1 {
		t.Fatal("message department not filled")
	}
	if n := h.evaluations(); n != 1 {
		t.Fatalf("automations after routing: %d", n)
	}
	transfers := func() int {
		return h.count(`SELECT count(*) FROM conversation_transfers WHERE conversation_id = $1 AND kind = 'route' AND detail ? 'tried'`, conv)
	}
	if transfers() != 1 {
		t.Fatal("transfer row")
	}

	// Placing is idempotent: the task again changes nothing.
	payload := []byte(`{"conversation_id":"` + conv + `","message_id":"` + uuid.Nil.String() + `"}`)
	if err := h.svc.router.HandleRoute(h.ctx(), payload); err != nil || transfers() != 1 {
		t.Fatalf("second route: %v, %d transfers", err, transfers())
	}
	// A next message of the open conversation keeps its department.
	h.inbound(testCustomer, "wamid.route2", "fiyat?", time.Now())
	if n := h.evaluations(); n != 2 || h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'placed'`, conv) != 1 {
		t.Fatalf("second message: %d evaluations", n)
	}
	// Rules name active departments only.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/routing", token: owner, body: map[string]any{
		"methods": []any{}, "number_rules": []map[string]any{{"phone_number_id": number, "department_id": uuid.NewString()}}, "tag_rules": []any{}}}),
		422, "VALIDATION_ERROR")
}

func TestRoutingDefaultAndCampaignReply(t *testing.T) {
	h, owner, sales, support, number := routingMode(t)
	h.inbound(testCustomer, "wamid.def1", "merhaba", time.Now().Add(-time.Hour))
	h.pump(h.ctx(), 2)
	conv := h.conversationOf(testCustomer)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_reason = 'default' AND department_id = $2`, conv, sales); n != 1 {
		t.Fatal("not placed in the default")
	}
	// A campaign with Support as its reply department reached the
	// customer: the reply goes to Support at once, without routing.
	h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = now() WHERE id = $1`, conv)
	cid := h.campaignReached(number, "Promo", time.Now().Add(-time.Hour))
	h.ownerExec(`UPDATE campaigns SET reply_department_id = $2, reply_window_hours = 72 WHERE id = $1`, cid, support)
	h.inbound(testCustomer, "wamid.camp1", "kampanya için yazıyorum", time.Now())
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'placed' AND routing_reason = 'campaign' AND department_id = $2`,
		conv, support); n != 1 {
		t.Fatal("campaign reply not in Support")
	}
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + cid, token: owner})
	h.expect(r, 200, "")
	if r.data()["reply_department_id"] != support || r.data()["reply_window_hours"] != float64(72) {
		t.Fatalf("campaign: %s", r.raw)
	}
	// Outside Departments mode a campaign cannot name a reply department.
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/departments/settings", token: owner, body: map[string]any{"setup_completed": false}}), 200, "")
	r = h.do(call{method: "POST", path: "/api/v1/tags", token: owner, body: map[string]any{"name": "vip"}})
	h.expect(r, 201, "")
	r = h.do(call{method: "POST", path: "/api/v1/campaigns", token: owner, body: map[string]any{"name": "Promo 2", "template_name": "order_update",
		"template_language": "en", "audience": map[string]any{"tag_id": r.data()["id"]}, "reply_department_id": support}})
	h.expect(r, 422, "VALIDATION_ERROR")
	if !strings.Contains(string(r.raw), "extension_inactive") {
		t.Fatalf("refusal: %s", r.raw)
	}
}

func TestSetupCompleteEntersMode(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agentToken, agentID := h.invite(owner, "agent@example.com", "agent")
	sales := h.createDepartment(owner, "Satış", "sales")
	support := h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + support + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": agentID, "role": "member"}}}}), 200, "")
	// Three open conversations and a closed one before the mode.
	h.inbound("905550000011", "wamid.bf1", "merhaba", time.Now())
	h.inbound("905550000012", "wamid.bf2", "merhaba", time.Now())
	h.inbound("905550000013", "wamid.bf3", "merhaba", time.Now())
	closed := h.conversationOf("905550000013")
	h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = now() WHERE id = $1`, closed)
	if n := len(h.do(call{method: "GET", path: "/api/v1/conversations", token: agentToken}).list()); n != 3 {
		t.Fatalf("before the mode the agent sees the unassigned inbox: %d", n)
	}
	// The number rule sends one of them to Support; the tag rule nothing.
	tag := h.do(call{method: "POST", path: "/api/v1/tags", token: owner, body: map[string]any{"name": "vip"}})
	h.expect(tag, 201, "")
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO contact_tags (contact_id, tag_id)
		SELECT id, $1 FROM contacts WHERE phone_e164 = '+905550000012'`, tag.data()["id"]); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/routing", token: owner, body: map[string]any{
		"methods":      []map[string]any{{"method": "tag", "enabled": true}, {"method": "ai", "enabled": true}},
		"number_rules": []any{}, "tag_rules": []map[string]any{{"tag_id": tag.data()["id"], "department_id": support}}}}), 200, "")

	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/setup/complete", token: owner,
		body: map[string]any{"default_department_id": uuid.NewString(), "ai_reply": "off"}}), 422, "VALIDATION_ERROR")
	r := h.do(call{method: "POST", path: "/api/v1/departments/setup/complete", token: owner,
		body: map[string]any{"default_department_id": sales, "ai_reply": "off"}})
	h.expect(r, 200, "")
	by := r.data()["by_reason"].(map[string]any)
	if r.data()["placed"] != float64(2) || by["tag"] != float64(1) || by["default"] != float64(1) || by["number"] != float64(0) {
		t.Fatalf("setup: %s", r.raw)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND department_id IS NULL`, closed); n != 1 {
		t.Fatal("a closed conversation was placed")
	}
	if n := h.count(`SELECT count(*) FROM conversation_transfers WHERE detail->>'backfill' = 'true' AND reason = 'ai'`); n != 0 {
		t.Fatal("the backfill used AI")
	}
	s := h.do(call{method: "GET", path: "/api/v1/departments/setup", token: owner})
	h.expect(s, 200, "")
	if b := s.data()["backfill"].(map[string]any); b["pending"] != float64(0) || b["placed"] != float64(2) || s.data()["completed_at"] == nil {
		t.Fatalf("setup state: %s", s.raw)
	}
	// In the mode the Support agent sees Support's conversation only.
	list := h.do(call{method: "GET", path: "/api/v1/conversations", token: agentToken}).list()
	if len(list) != 1 || list[0].(map[string]any)["id"] != h.conversationOf("905550000012") {
		t.Fatalf("in the mode: %v", list)
	}
	// Finishing again places nothing new.
	r = h.do(call{method: "POST", path: "/api/v1/departments/setup/complete", token: owner,
		body: map[string]any{"default_department_id": sales, "ai_reply": "on"}})
	h.expect(r, 200, "")
	if r.data()["placed"] != float64(0) {
		t.Fatalf("again: %s", r.raw)
	}
}

// Finishing the setup leaves a conversation with the member who had it,
// also while they are offline; someone outside the department loses it,
// and the history says so.
func TestSetupKeepsAssignees(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	_, member := h.invite(owner, "member@example.com", "agent")
	_, outsider := h.invite(owner, "outsider@example.com", "agent")
	_, seller := h.invite(owner, "seller@example.com", "agent")
	dept := h.createDepartment(owner, "Destek", "support")
	sales := h.createDepartment(owner, "Satış", "sales")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": seller, "role": "member"}}}}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + dept + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": member, "role": "lead"}}}}), 200, "")
	h.inbound("905550000021", "wamid.keep1", "merhaba", time.Now())
	h.inbound("905550000022", "wamid.keep2", "merhaba", time.Now())
	h.inbound("905550000023", "wamid.keep3", "merhaba", time.Now())
	own, elsewhere, nowhere := h.conversationOf("905550000021"), h.conversationOf("905550000022"), h.conversationOf("905550000023")
	h.ownerExec(`UPDATE conversations SET assignee_id = $2 WHERE id = $1`, own, member)
	h.ownerExec(`UPDATE conversations SET assignee_id = $2 WHERE id = $1`, elsewhere, seller)
	h.ownerExec(`UPDATE conversations SET assignee_id = $2 WHERE id = $1`, nowhere, outsider)
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/setup/complete", token: owner,
		body: map[string]any{"default_department_id": dept, "ai_reply": "off"}}), 200, "")
	// A member of the default department, one of another department (the
	// conversation goes there), and one of none: everyone keeps theirs.
	for _, want := range []struct{ conv, who, dept string }{{own, member, dept}, {elsewhere, seller, sales}, {nowhere, outsider, dept}} {
		if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND assignee_id = $2 AND department_id = $3`, want.conv, want.who, want.dept); n != 1 {
			t.Fatalf("setting up took a conversation away or misplaced it: %+v", want)
		}
	}
	if n := h.count(`SELECT count(*) FROM conversation_events WHERE kind = 'unassigned'`); n != 0 {
		t.Fatal("setting up removed an assignee")
	}
}

func TestRouteUsesCompanyDefault(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	owner := env.owner
	h.createDepartment(owner, "Satış", "sales")
	support := h.createDepartment(owner, "Destek", "support")
	h.enterDepartmentsMode(owner)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/routing", token: owner, body: map[string]any{
		"methods": []map[string]any{{"method": "ai", "enabled": true}}, "number_rules": []any{}, "tag_rules": []any{}}}), 200, "")
	var model string
	reply := env.script.next
	env.script.next = func(req ai.Request) (ai.Response, error) {
		if req.Output != nil && req.Output.Name == ai.RouteSchemaName {
			model = req.Model
			return structured(map[string]any{"department": "support", "confidence": 0.92}), nil
		}
		return reply(req)
	}
	h.say("wamid.airoute1", "Kargom hâlâ gelmedi")
	conv := h.conversationOf(testCustomer)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_reason = 'ai' AND department_id = $2`, conv, support); n != 1 {
		t.Fatal("not placed by AI")
	}
	if model != "fake-small" {
		t.Fatalf("model %q", model)
	}
	if n := h.count(`SELECT count(*) FROM ai_usage WHERE purpose = 'route' AND route_outcome = 'matched' AND department_id = $1 AND conversation_id = $2`,
		support, conv); n != 1 {
		t.Fatal("usage row")
	}
	// The held AI turn answered after the placement.
	if n := h.count(`SELECT count(*) FROM ai_usage WHERE purpose = 'reply' AND conversation_id = $1`, conv); n != 1 {
		t.Fatalf("reply turns: %d", n)
	}
}

func TestDepartmentProfileAnswers(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	support := h.createDepartment(owner, "Destek", "support")
	h.enterDepartmentsMode(owner)
	// Without AI access a department cannot have an AI profile.
	r := h.do(call{method: "PATCH", path: "/api/v1/departments/" + support, token: owner, body: map[string]any{"ai_profile_id": uuid.NewString()}})
	h.expect(r, 422, "VALIDATION_ERROR")
	if !strings.Contains(string(r.raw), "ai_access_required") {
		t.Fatalf("refusal: %s", r.raw)
	}

	h.useAIEmulator()
	h.svc.inbox.SetDebounce(0)
	h.platformAI("fake-small")
	h.enableAI(owner)
	profile := func(name string, number any) string {
		r := h.do(call{method: "POST", path: "/api/v1/ai/profiles", token: owner, body: map[string]any{"name": name, "phone_number_id": number,
			"auto_reply": true, "status": "active", "system_prompt": name, "disclosure_mode": "off"}})
		h.expect(r, 201, "")
		return r.data()["id"].(string)
	}
	numberProfile := profile("Numara", phoneID)
	deptProfile := profile("Destek AI", nil)
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/departments/" + support, token: owner, body: map[string]any{"ai_profile_id": deptProfile}}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/routing", token: owner, body: map[string]any{
		"methods":      []map[string]any{{"method": "number", "enabled": true}},
		"number_rules": []map[string]any{{"phone_number_id": phoneID, "department_id": support}}, "tag_rules": []any{}}}), 200, "")
	s := &aiScript{}
	s.answer(aiReply("Size yardımcı olayım.", 0.9, "other"))
	h.svc.ai.SetFakeScript(s.run)
	h.say("wamid.dprof1", "Merhaba")
	conv := h.conversationOf(testCustomer)
	if n := h.count(`SELECT count(*) FROM ai_usage WHERE purpose = 'reply' AND conversation_id = $1 AND profile_id = $2`, conv, deptProfile); n != 1 {
		t.Fatalf("department profile turns: %d (number profile %s)", n, numberProfile)
	}
}
