//go:build integration

package app

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// tryFlow tries a flow and returns the result with its steps by id.
func (h *harness) tryFlow(token string, body map[string]any) (map[string]any, map[string]map[string]any) {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/automations/try", token: token, body: body})
	h.expect(r, 200, "")
	steps := map[string]map[string]any{}
	for _, x := range r.data()["steps"].([]any) {
		m := x.(map[string]any)
		steps[m["step_id"].(string)] = m
	}
	return r.data(), steps
}

// footprint counts the rows a try could leave behind.
func (h *harness) footprint() [9]int {
	h.t.Helper()
	var out [9]int
	for i, table := range []string{"contacts", "messages", "conversations", "automations", "automation_runs", "tags", "contact_tags", "outbox_events", "ai_usage"} {
		out[i] = h.count("SELECT count(*) FROM " + table)
	}
	return out
}

// A try tells the way through the flow with the engine's own rules and
// leaves nothing behind.
func TestAutomationTryLeavesNothingBehind(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.addMarketingTemplate()
	h.say("wamid.try-0", "merhaba")
	contact := h.contactID("+" + testCustomer)
	flow := map[string]any{"trigger_type": "message_received", "trigger": map[string]any{"match": "contains", "keywords": []string{"fiyat"}},
		"message": "Fiyat nedir?", "contact_id": contact,
		"steps": []any{
			map[string]any{"id": "tag", "type": "add_tag", "tag": "soran"},
			map[string]any{"id": "if", "type": "condition", "if": map[string]any{"field": "contact.tag", "operator": "equals", "value": "soran"},
				"then": []any{map[string]any{"id": "yes", "type": "reply", "text": "Cevap: {{message}}"}},
				"else": []any{map[string]any{"id": "no", "type": "reply", "text": "Hayır"}}},
			map[string]any{"id": "wait", "type": "delay", "seconds": 90000},
			map[string]any{"id": "late", "type": "reply", "text": "Hâlâ orada mısınız?"},
			map[string]any{"id": "promo", "type": "send_template", "template": map[string]any{"name": "spring_sale", "language": "en"}},
			map[string]any{"id": "promo2", "type": "send_template", "include_unknown_consent": true,
				"template": map[string]any{"name": "spring_sale", "language": "en"}},
			map[string]any{"id": "hook", "type": "http_request", "url": "https://hooks.example.com/{{first_name}}"},
			map[string]any{"id": "human", "type": "handoff_to_human", "text": "Lütfen bakın"},
		}}
	before := h.footprint()
	res, steps := h.tryFlow(token, flow)
	if res["matched"] != true || res["ended"] != "completed" {
		t.Fatalf("try: %v", res)
	}
	// The tag of the first step counts for the condition after it.
	if steps["if"]["detail"].(map[string]any)["result"] != true || steps["no"] != nil {
		t.Fatalf("condition: %v", res)
	}
	if s := steps["yes"]; s["outcome"] != "ok" || s["message_text"] != "Cevap: Fiyat nedir?" || s["can_perform"] != true ||
		s["detail"].(map[string]any)["message_id"] != nil {
		t.Fatalf("reply: %v", s)
	}
	// More than a day later the window is closed.
	if steps["wait"]["outcome"] != "waiting" || steps["late"]["outcome"] != "skipped" {
		t.Fatalf("after the wait: %v %v", steps["wait"], steps["late"])
	}
	// Marketing needs recorded consent, or the step's deliberate choice.
	if s := steps["promo"]; s["outcome"] != "skipped" || s["detail"].(map[string]any)["reason"] != "CONSENT_UNKNOWN" {
		t.Fatalf("marketing without consent: %v", s)
	}
	if s := steps["promo2"]; s["outcome"] != "ok" || s["message_text"] != "Spring sale!" {
		t.Fatalf("marketing by choice: %v", s)
	}
	if s := steps["hook"]; s["outcome"] != "not_run" || s["can_perform"] != true ||
		!strings.HasPrefix(s["detail"].(map[string]any)["url"].(string), "https://hooks.example.com/") {
		t.Fatalf("http: %v", s)
	}
	if steps["human"]["outcome"] != "ok" {
		t.Fatalf("handoff: %v", steps["human"])
	}
	if after := h.footprint(); after != before {
		t.Fatalf("the try left something behind: %v, before %v", after, before)
	}
	h.drain()
	if len(h.meta.Sent()) != 0 {
		t.Fatal("the try sent a message")
	}

	// No match: nothing is looked at.
	flow["message"] = "teşekkürler"
	if res, steps := h.tryFlow(token, flow); res["matched"] != false || res["ended"] != "not_started" || len(steps) != 0 {
		t.Fatalf("no match: %v", res)
	}

	// A made-up contact; its number may not be a real contact's.
	delete(flow, "contact_id")
	flow["message"] = "fiyat"
	flow["sample"] = map[string]any{"name": "Ayşe Yılmaz", "marketing_consent": "opted_out"}
	before = h.footprint()
	_, steps = h.tryFlow(token, flow)
	if steps["yes"]["outcome"] != "ok" || steps["yes"]["can_perform"] != false {
		t.Fatalf("sample reply: %v", steps["yes"])
	}
	if s := steps["promo2"]; s["outcome"] != "skipped" || s["detail"].(map[string]any)["reason"] != "CONTACT_OPTED_OUT" {
		t.Fatalf("a refusal is never overruled: %v", s)
	}
	if after := h.footprint(); after != before {
		t.Fatalf("the sample stayed: %v, before %v", after, before)
	}
	flow["sample"] = map[string]any{"phone": "+" + testCustomer}
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations/try", token: token, body: flow}), 422, "VALIDATION_ERROR")

	// Nor that of a contact in the trash, whom the lists do not show.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + h.contactID("+"+testCustomer), token: token}), 204, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations/try", token: token, body: flow}), 409, "CONTACT_IN_TRASH")

	// Agents do not manage automations.
	agent, _ := h.invite(token, "agent@example.com", "agent")
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations/try", token: agent, body: flow}), 403, "")
}

// Every trigger type can be tried without giving the event.
func TestAutomationTryEveryTrigger(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	for typ, trig := range map[string]map[string]any{
		"message_received": {"match": "exact", "keywords": []string{"stok"}}, "new_contact": {}, "tag_added": {"tag": "vip"},
		"message_status": {"status": "read"}, "conversation_closed": {}, "subscription_request": {"subscription": "stop"},
		"window_closing": {"minutes": 60}, "no_reply": {"minutes": 30, "no_reply_from": "agent"}, "campaign_reply": {},
		"reaction": {"reaction": "negative"}, "ai_escalation": {"reasons": []string{"low_confidence"}},
	} {
		res, steps := h.tryFlow(token, map[string]any{"trigger_type": typ, "trigger": trig,
			"steps": []any{map[string]any{"id": "a", "type": "reply", "text": "Merhaba"}}})
		if res["matched"] != true || steps["a"] == nil {
			t.Errorf("%s: %v", typ, res)
		} else if out := steps["a"]["outcome"]; typ != "tag_added" && typ != "message_status" && out != "ok" {
			t.Errorf("%s: reply %v", typ, steps["a"])
		}
	}
}

// Only the step a person asks for runs: the AI is asked once, its answer
// decides the branch, and nothing is stored on the contact.
func TestAutomationTryPerformsOneStep(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	s := h.setupAIOnly(token)
	calls := 0
	s.answer(func(ai.Request) (ai.Response, error) {
		calls++
		return structured(map[string]any{"intent": "price", "confidence": 0.9}), nil
	})
	h.say("wamid.try-p", "merhaba")
	contact := h.contactID("+" + testCustomer)
	flow := map[string]any{"trigger_type": "message_received", "message": "fiyat?", "contact_id": contact,
		"steps": []any{
			map[string]any{"id": "intent", "type": "ai_detect_intent", "intents": []string{"price"}},
			map[string]any{"id": "if", "type": "condition", "if": map[string]any{"field": "var.intent", "operator": "equals", "value": "price"},
				"then": []any{map[string]any{"id": "yes", "type": "reply", "text": "Fiyat listesi"}},
				"else": []any{map[string]any{"id": "no", "type": "add_tag", "tag": "diger"}}},
			map[string]any{"id": "end", "type": "add_tag", "tag": "son"},
		}}
	_, steps := h.tryFlow(token, flow)
	if calls != 0 || steps["intent"]["outcome"] != "not_run" || steps["intent"]["can_perform"] != true {
		t.Fatalf("%d AI calls: %v", calls, steps["intent"])
	}
	if steps["if"]["uncertain"] != true || steps["no"]["uncertain"] != true || steps["end"]["uncertain"] != false {
		t.Fatalf("uncertain steps: %v", steps)
	}

	flow["perform_step_id"] = "intent"
	_, steps = h.tryFlow(token, flow)
	if calls != 1 || steps["intent"]["performed"] != true || steps["intent"]["vars"].(map[string]any)["intent"] != "price" ||
		steps["yes"] == nil || steps["yes"]["uncertain"] != false {
		t.Fatalf("%d AI calls: %v", calls, steps)
	}
	if h.count("SELECT count(*) FROM ai_usage WHERE purpose = 'automation' AND automation_run_id IS NULL AND contact_id = $1", contact) != 1 {
		t.Fatal("the AI request is not recorded")
	}
	if h.count("SELECT count(*) FROM audit_logs WHERE action = 'automation.try_step'") != 1 {
		t.Fatal("the performed step is not audited")
	}

	// Its answer is kept for the next try; now the reply is really sent.
	flow["results"] = map[string]any{"intent": steps["intent"]["vars"]}
	flow["perform_step_id"] = "yes"
	_, steps = h.tryFlow(token, flow)
	if calls != 1 || steps["yes"]["performed"] != true || steps["yes"]["outcome"] != "ok" {
		t.Fatalf("%d AI calls: %v", calls, steps)
	}
	h.drain()
	if sent := h.meta.Sent(); len(sent) != 1 || sent[0].Message.To != testCustomer {
		t.Fatalf("sent: %+v", sent)
	}
	if h.hasTag(testCustomer, "son") || h.count("SELECT count(*) FROM automation_runs") != 0 {
		t.Fatal("another step ran")
	}

	// A step off the path cannot be carried out.
	flow["perform_step_id"] = "no"
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations/try", token: token, body: flow}), 422, "VALIDATION_ERROR")
}
