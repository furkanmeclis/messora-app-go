//go:build integration

package app

import (
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

const handoffText = "Sorunuzu ekibimize ilettim."

// The profile's message goes out once with the handoff, is no answer, and
// stays away where nothing may be sent.
func TestAIHandoffMessage(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(map[string]any{"handoff_options": map[string]any{"message": handoffText, "assign_to": nil, "ask_first": false}})
	env.script.answer(aiEscalate("no_info"))
	h.say("wamid.h1", "Kurulumu kim yapacak?")
	id := h.conversationOf(testCustomer)
	if sent := h.metaTexts(); len(sent) != 1 || !strings.Contains(sent[0], handoffText) {
		t.Fatalf("sent %v", sent)
	}
	if n := h.count("SELECT count(*) FROM conversations WHERE waiting_since IS NOT NULL AND owner_type = 'human' AND pending_handoff_id IS NOT NULL"); n != 1 {
		t.Fatal("the customer does not wait any more")
	}
	// Writing on in the hands of the team brings no second message.
	h.say("wamid.h2", "Merhaba?")
	if n := len(h.metaTexts()); n != 1 {
		t.Fatalf("sent %d times", n)
	}
	if n := len(h.handoffs(env.owner, id)); n != 1 {
		t.Fatalf("%d handoffs", n)
	}
	r := h.do(call{method: "GET", path: "/api/v1/ai/usage/summary?from=" + time.Now().Add(-time.Hour).UTC().Format(time.RFC3339) + "&to=" + time.Now().Add(time.Hour).UTC().Format(time.RFC3339), token: env.owner})
	h.expect(r, 200, "")
	if rs, _ := r.data()["escalation_reasons"].([]any); len(rs) != 1 || rs[0].(map[string]any)["reason"] != "no_answer" || rs[0].(map[string]any)["count"] != float64(1) {
		t.Fatalf("reasons: %v", r.data()["escalation_reasons"])
	}
}

func TestAIHandoffMessageNeedsTheWindow(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(map[string]any{"handoff_options": map[string]any{"message": handoffText, "assign_to": nil, "ask_first": false}})
	h.inbound(testCustomer, "wamid.w1", "Kargom nerede?", time.Now())
	if _, err := h.pool.Exec(h.ctx(), "UPDATE conversations SET last_inbound_at = now() - interval '25 hours'"); err != nil {
		t.Fatal(err)
	}
	h.drain()
	if n := len(h.metaTexts()); n != 0 {
		t.Fatalf("sent %d", n)
	}
	if hs := h.handoffs(env.owner, h.conversationOf(testCustomer)); len(hs) != 1 {
		t.Fatalf("%d handoffs", len(hs))
	}
}

// A handed over conversation gets the person the profile names; one who can
// no longer take it leaves it in the pool.
func TestAIHandoffAssigns(t *testing.T) {
	for _, active := range []bool{true, false} {
		h := newHarness(t)
		env := h.setupAI(nil)
		var member uuid.UUID
		if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM users ORDER BY created_at LIMIT 1").Scan(&member); err != nil {
			t.Fatal(err)
		}
		body := map[string]any{"name": "Destek", "phone_number_id": env.phoneID, "auto_reply": true,
			"handoff_options": map[string]any{"message": "", "assign_to": uuid.NewString(), "ask_first": false}}
		path := "/api/v1/ai/profiles/" + env.profileID
		h.expect(h.do(call{method: "PUT", path: path, token: env.owner, body: body}), 422, "")
		body["handoff_options"].(map[string]any)["assign_to"] = member.String()
		h.expect(h.do(call{method: "PUT", path: path, token: env.owner, body: body}), 200, "")
		// A client that does not know the options keeps them.
		delete(body, "handoff_options")
		r := h.do(call{method: "PUT", path: path, token: env.owner, body: body})
		h.expect(r, 200, "")
		if o := r.data()["handoff_options"].(map[string]any); o["assign_to"] != member.String() {
			t.Fatalf("options: %v", o)
		}
		if !active {
			h.ownerExec("UPDATE ai_profiles SET handoff_options = jsonb_set(handoff_options, '{assign_to}', to_jsonb(gen_random_uuid()::text))")
		}
		env.script.answer(aiEscalate("no_info"))
		h.say("wamid.a1", "Masa adisyon takibi var mı?")
		want := 0
		if active {
			want = 1
		}
		if n := h.count("SELECT count(*) FROM conversations WHERE owner_type = 'human' AND pending_handoff_id IS NOT NULL AND assignee_id = '" + member.String() + "'"); n != want {
			t.Fatalf("active %v: assigned %d", active, n)
		}
		if n := h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload->>'kind' = 'conversation.handoff'"); (n > 0) != active {
			t.Fatalf("active %v: %d notifications", active, n)
		}
	}
}

// Not knowing asks one question first, and hands over the second time.
func TestAIAsksOnceBeforeItHandsOver(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(map[string]any{"handoff_options": map[string]any{"message": "", "assign_to": nil, "ask_first": true},
		"handoff": map[string]any{"on_request": true, "on_low_confidence": 0.6, "on_no_answer": true, "on_critical_intents": []string{}, "on_unauthorized_action": true}})
	env.script.answer(aiAsksBack("Hangi ürünü soruyorsunuz?"))
	h.say("wamid.q1", "Ne kadar?")
	id := h.conversationOf(testCustomer)
	if sent := h.metaTexts(); len(sent) != 1 || !strings.Contains(sent[0], "Hangi ürünü") || len(h.handoffs(env.owner, id)) != 0 {
		t.Fatalf("sent %v", sent)
	}
	if !strings.Contains(env.script.turns()[0].System, "asking_back") {
		t.Fatal("the model does not know that it may ask")
	}
	h.say("wamid.q2", "Şu işte")
	if len(h.metaTexts()) != 1 || len(h.handoffs(env.owner, id)) != 1 {
		t.Fatalf("sent %v, handoffs %d", h.metaTexts(), len(h.handoffs(env.owner, id)))
	}
}

// A greeting of the other side's app that the AI has no answer to asks for
// nobody; a real message after it does.
func TestAILeavesAutomaticMessages(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	env.script.answer(aiEscalate("nothing to answer"))
	h.inbound(testCustomer, "wamid.g1", awayText, time.Now())
	var msg uuid.UUID
	if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM messages WHERE wamid = 'wamid.g1'").Scan(&msg); err != nil {
		t.Fatal(err)
	}
	h.ownerExec("DELETE FROM auto_reply_checks")
	h.ownerExec(`INSERT INTO auto_reply_checks (tenant_id, message_id, contact_id, phone_number_id, verdict, decided_by, signals, text_hash)
		SELECT tenant_id, id, contact_id, phone_number_id, 'automatic', 'signals', '{phrase,timing}', 'x' FROM messages WHERE wamid = 'wamid.g1'`)
	h.drain()
	id := h.conversationOf(testCustomer)
	if c := h.conversation(env.owner, id); len(env.script.turns()) != 1 || len(h.handoffs(env.owner, id)) != 0 || c["owner_type"] != "ai" || c["ai_status"] != "idle" {
		t.Fatalf("turns %d, handoffs %d, %v %v", len(env.script.turns()), len(h.handoffs(env.owner, id)), c["owner_type"], c["ai_status"])
	}
	h.say("wamid.g2", "Fiyat alabilir miyim?")
	if len(h.handoffs(env.owner, id)) != 1 {
		t.Fatal("a real message is left alone")
	}
}

// "Don't write to me" in the customer's own words stops marketing and is no
// question for the AI.
func TestAskingToStopInOwnWords(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	h.say("wamid.s1", "bir daha mesaj atmayın bana")
	if n := h.count("SELECT count(*) FROM contacts WHERE marketing_consent = 'opt_out_requested'"); n != 1 {
		t.Fatal("no opt-out request")
	}
	if len(env.script.turns()) != 0 || len(h.metaTexts()) != 0 {
		t.Fatal("the AI answered it")
	}
}

// aiEscalate is a model that hands over; aiAsksBack one that asks.
func aiEscalate(why string) func(ai.Request) (ai.Response, error) {
	return aiReply("", 0.2, "question", map[string]any{"escalate": true, "escalate_reason": why})
}

func aiAsksBack(question string) func(ai.Request) (ai.Response, error) {
	return aiReply(question, 0.2, "question", map[string]any{"asking_back": true})
}
