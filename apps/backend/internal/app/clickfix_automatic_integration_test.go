//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// clickfixAI is a workspace whose number has an AI profile that answers, and
// a connection of that number.
func clickfixAI(t *testing.T) (*clickfixEnv, clickfixConn) {
	t.Helper()
	return clickfixWith(t, func(h *harness) aiEnv { return h.setupAI(nil) })
}

func clickfixWith(t *testing.T, setup func(h *harness) aiEnv) (*clickfixEnv, clickfixConn) {
	t.Helper()
	h := newHarnessWith(t, func(c *config.Config) { c.ClickFix.ClientSecret = clickfixSecret })
	h.allowLocalReceivers()
	ae := setup(h)
	e := &clickfixEnv{harness: h, tok: ae.owner, number: ae.phoneID}
	e.install()
	return e, e.link(uuid.New(), e.number)
}

// drain runs the tasks and delivers the events, until nothing is left.
func (e *clickfixEnv) drain() {
	e.t.Helper()
	for range 50 {
		if e.pumpWebhooks(); e.pump(e.ctx(), 4) == 0 {
			return
		}
	}
	e.t.Fatal("tasks keep coming")
}

func (e *clickfixEnv) say(wamid, body string) {
	e.t.Helper()
	e.inbound(testCustomer, wamid, body, time.Now())
	e.drain()
}

// by is a text as ClickFix sends it.
func by(kind, body string) map[string]any {
	return map[string]any{"type": "text", "text": map[string]any{"body": body}, "sender": map[string]any{"kind": kind, "id": "cf-1", "name": "Ali"}}
}

func (e *clickfixEnv) owners(c clickfixConn, ai, automations string) {
	e.t.Helper()
	e.expect(e.do(call{method: "PATCH", path: "/api/v1/clickfix/connections/" + c.id, token: e.tok, body: map[string]any{
		"numbers": []any{map[string]any{"id": e.number, "ai_replies": ai, "automations": automations}}}}), 200, "")
}

// queued puts an automatic reply of Messora's AI in the send queue.
func (e *clickfixEnv) queued(body string) string {
	e.t.Helper()
	return e.str(`INSERT INTO messages (phone_number_id, contact_id, direction, type, body, payload, status, source, sent_by)
		SELECT phone_number_id, contact_id, 'outbound', 'text', $1, jsonb_build_object('messaging_product', 'whatsapp', 'type', 'text', 'text', jsonb_build_object('body', $1::text)),
		'pending', 'ai', 'ai' FROM conversations RETURNING id::text`, body)
}

func (e *clickfixEnv) pauses(c clickfixConn) []bool {
	e.t.Helper()
	var out []bool
	for _, d := range e.events(c, "conversation.automatic_replies_changed") {
		out = append(out, d["paused"].(bool))
	}
	return out
}

func inList(t *testing.T, r resp, id any) map[string]any {
	t.Helper()
	for _, v := range r.list() {
		if m := v.(map[string]any); m["id"] == id {
			return m
		}
	}
	t.Fatalf("%v is not in %s", id, r.raw)
	return nil
}

// Who answers automatically is chosen by number: the other side is refused,
// and what it had waiting is dropped when the owner changes.
func TestClickfixAutomaticReplyOwner(t *testing.T) {
	e, c := clickfixAI(t)
	e.automation(e.tok, map[string]any{"name": "Karşılama", "active": true, "trigger_type": "message_received", "trigger": map[string]any{"match": "any"},
		"steps": []any{map[string]any{"type": "reply", "text": "Hoş geldiniz"}, map[string]any{"type": "add_tag", "tag": "geldi"}}})
	greetings := `SELECT count(*) FROM messages WHERE body = 'Hoş geldiniz'`

	// Messora by default.
	e.say("wamid.o1", "Kargom nerede?")
	e.want(1, `SELECT count(*) FROM messages WHERE source = 'ai'`)
	e.want(1, greetings)
	path := "/conversations/" + e.conversationOf(testCustomer) + "/messages"
	e.expect(e.as(c, "POST", path, by("ai", "ClickFix AI")), 409, "AUTOMATIC_REPLIES_NOT_OWNED")
	e.expect(e.as(c, "POST", path, by("automation", "ClickFix akışı")), 409, "AUTOMATIC_REPLIES_NOT_OWNED")

	// ClickFix's AI, Messora's automations: the waiting AI answer goes.
	id := e.queued("Bekleyen")
	e.owners(c, "clickfix", "messora")
	e.want(1, `SELECT count(*) FROM messages WHERE id = $1 AND status = 'skipped' AND error_code = 'automatic_replies_stopped'`, id)
	e.say("wamid.o2", "Hâlâ bekliyorum")
	e.want(1, `SELECT count(*) FROM messages WHERE source = 'ai' AND status <> 'skipped'`)
	e.want(2, greetings)
	r := e.as(c, "POST", path, by("ai", "ClickFix AI"))
	e.expect(r, 202, "")
	if a := one(t, e.events(c, "message.sent"), r.data()["id"])["author"].(map[string]any); a["system"] != "clickfix" || a["kind"] != "ai" || a["id"] != "cf-1" || a["name"] != "Ali" {
		t.Fatalf("author: %v", a)
	}
	if v := e.conversation(e.tok, e.conversationOf(testCustomer)); v["owner_type"] == "ai" || v["automatic_replies"].(map[string]any)["ai_replies"] != "clickfix" ||
		v["automatic_replies"].(map[string]any)["paused"] != false {
		t.Fatalf("conversation: %v", v)
	}
	// One that slipped into the queue is checked again when it is sent.
	id = e.queued("Kaçan")
	if err := e.deliver(id); err != nil {
		t.Fatal(err)
	}
	e.want(1, `SELECT count(*) FROM messages WHERE id = $1 AND status = 'skipped'`, id)

	// Back to Messora, and nobody's automations: ClickFix's waiting answer
	// goes, the automation's other steps run.
	e.exec(`UPDATE messages SET status = 'pending' WHERE sender_kind = 'ai'`)
	e.exec(`DELETE FROM contact_tags`)
	e.owners(c, "messora", "off")
	e.want(1, `SELECT count(*) FROM messages WHERE sender_kind = 'ai' AND status = 'skipped'`)
	e.say("wamid.o3", "Merhaba?")
	e.want(2, `SELECT count(*) FROM messages WHERE source = 'ai' AND status <> 'skipped'`)
	e.want(2, greetings)
	if !e.hasTag(testCustomer, "geldi") {
		t.Fatal("the automation's other steps did not run")
	}

	// Nobody answers; people of both sides still write. The AI cannot be
	// given the conversation.
	e.owners(c, "off", "off")
	e.say("wamid.o4", "Kimse yok mu?")
	e.want(2, `SELECT count(*) FROM messages WHERE source = 'ai' AND status <> 'skipped'`)
	e.expect(e.as(c, "POST", path, by("ai", "ClickFix AI")), 409, "AUTOMATIC_REPLIES_NOT_OWNED")
	e.expect(e.as(c, "POST", path, by("agent", "Buradayım")), 202, "")
	conv := "/api/v1/conversations/" + e.conversationOf(testCustomer)
	e.expect(e.do(call{method: "PUT", path: conv + "/ai-mode", token: e.tok, body: map[string]any{"mode": "auto_reply"}}), 409, "AUTOMATIC_REPLIES_NOT_OWNED")

	// Without the connection Messora answers again.
	e.expect(e.do(call{method: "DELETE", path: "/api/v1/clickfix/connections/" + c.id, token: e.tok}), 204, "")
	e.want(0, `SELECT count(*) FROM conversations WHERE automatic_replies_paused_at IS NOT NULL`)
	e.say("wamid.o5", "Merhaba")
	e.want(3, greetings)
}

// An agent of either side silences both AIs until the pause is lifted, or
// the conversation is closed and the customer writes again.
func TestClickfixPause(t *testing.T) {
	e, c := clickfixAI(t)
	ai := func(n int) {
		t.Helper()
		e.want(n, `SELECT count(*) FROM messages WHERE source = 'ai' AND status <> 'skipped'`)
	}
	e.say("wamid.p1", "Kargom nerede?")
	ai(1)
	conv := "/conversations/" + e.conversationOf(testCustomer)
	id := e.queued("Bekleyen")

	// ClickFix's agent writes.
	r := e.as(c, "POST", conv+"/messages", by("agent", "Ben bakıyorum"))
	e.expect(r, 202, "")
	e.want(1, `SELECT count(*) FROM messages WHERE id = $1 AND status = 'skipped'`, id)
	v := e.conversation(e.tok, e.conversationOf(testCustomer))
	if v["owner_type"] == "ai" || v["assignee"] != nil || v["automatic_replies"].(map[string]any)["paused"] != true {
		t.Fatalf("conversation: %v", v)
	}
	if got := e.pauses(c); len(got) != 1 || !got[0] {
		t.Fatalf("events: %v", got)
	}
	if a := e.events(c, "conversation.automatic_replies_changed")[0]["actor"].(map[string]any); a["connection_id"] != c.id {
		t.Fatalf("actor: %v", a)
	}
	list := e.do(call{method: "GET", path: "/api/v1" + conv + "/messages", token: e.tok})
	if m := inList(t, list, r.data()["id"]); m["connection_author"].(map[string]any)["name"] != "Ali" || m["author"] != nil {
		t.Fatalf("message: %v", m)
	}
	e.say("wamid.p2", "Teşekkürler, ne zaman?")
	ai(1)
	e.expect(e.as(c, "POST", conv+"/messages", by("ai", "ClickFix AI")), 409, "AUTOMATIC_REPLIES_NOT_OWNED")
	e.owners(c, "clickfix", "clickfix")
	e.expect(e.as(c, "POST", conv+"/messages", by("ai", "ClickFix AI")), 409, "AUTOMATIC_REPLIES_PAUSED")
	e.expect(e.as(c, "POST", conv+"/messages", by("automation", "Akış")), 409, "AUTOMATIC_REPLIES_PAUSED")
	e.owners(c, "messora", "messora")

	// Lifted in ClickFix: the AI answers what waits. Saying it twice tells
	// it once.
	for range 2 {
		r = e.as(c, "PUT", conv+"/automatic-replies", map[string]any{"paused": false})
		e.expect(r, 200, "")
	}
	if r.data()["automatic_replies"].(map[string]any)["paused"] != false {
		t.Fatalf("%s", r.raw)
	}
	e.drain()
	ai(2)

	// An agent in Messora, twice: one event. A reaction is no answer.
	before := len(e.pauses(c))
	if before != 2 {
		t.Fatalf("events: %v", e.pauses(c))
	}
	last := e.str(`SELECT id::text FROM messages WHERE direction = 'inbound' ORDER BY id DESC LIMIT 1`)
	e.expect(e.as(c, "POST", conv+"/messages", map[string]any{"type": "reaction", "reaction": map[string]any{"message_id": last, "emoji": "👍"},
		"sender": map[string]any{"kind": "agent"}}), 202, "")
	if n := len(e.pauses(c)); n != before {
		t.Fatal("a reaction paused the conversation")
	}
	for range 2 {
		e.expect(e.do(call{method: "POST", path: "/api/v1" + conv + "/messages", token: e.tok,
			body: map[string]any{"type": "text", "text": map[string]any{"body": "Panelden"}}}), 202, "")
	}
	if got := e.pauses(c); len(got) != 3 || !got[2] {
		t.Fatalf("events: %v", got)
	}
	e.say("wamid.p3", "Peki")
	ai(2)

	// Closed, and the customer writes again.
	e.expect(e.do(call{method: "POST", path: "/api/v1" + conv + "/close", token: e.tok}), 200, "")
	e.say("wamid.p4", "Yeni bir sorum var")
	ai(3)
	if got := e.pauses(c); len(got) != 4 || got[3] {
		t.Fatalf("events: %v", got)
	}

	// By hand in the panel, and by giving the conversation to the AI.
	e.expect(e.do(call{method: "PUT", path: "/api/v1" + conv + "/automatic-replies", token: e.tok, body: map[string]any{"paused": true}}), 200, "")
	e.say("wamid.p5", "Alo")
	ai(3)
	e.expect(e.do(call{method: "PUT", path: "/api/v1" + conv + "/ai-mode", token: e.tok, body: map[string]any{"mode": "auto_reply"}}), 200, "")
	e.drain()
	ai(4)
	if got := e.pauses(c); len(got) != 6 || got[5] {
		t.Fatalf("events: %v", got)
	}
}

// A reply of the AI that waits for its time goes too, when ClickFix's agent
// writes and when ClickFix answers from now on.
func TestClickfixStopsHeldReplies(t *testing.T) {
	var after func(time.Duration)
	e, c := clickfixWith(t, func(h *harness) aiEnv {
		env, f := h.paced(false)
		after = f
		return env
	})
	e.say("wamid.h1", "Kargom nerede?")
	e.due()
	if e.heldReplies() != 1 {
		t.Fatal("no reply waits")
	}
	conv := "/conversations/" + e.conversationOf(testCustomer)
	e.expect(e.as(c, "POST", conv+"/messages", by("agent", "Ben bakıyorum")), 202, "")
	if e.heldReplies() != 0 {
		t.Fatal("the reply still waits")
	}
	e.expect(e.as(c, "PUT", conv+"/automatic-replies", map[string]any{"paused": false}), 200, "")
	e.say("wamid.h2", "Orada mısınız?")
	e.due()
	if e.heldReplies() != 1 {
		t.Fatal("no reply waits after the pause")
	}
	e.owners(c, "clickfix", "clickfix")
	if e.heldReplies() != 0 {
		t.Fatal("the reply still waits for a new owner")
	}
	after(2 * time.Minute)
	e.due()
	e.drain()
	e.want(0, `SELECT count(*) FROM messages WHERE source = 'ai'`)
}

// Only a connection names a sender, and it always does; a number without a
// connection has no pause.
func TestClickfixSender(t *testing.T) {
	e := clickfixEnvOf(t)
	e.install()
	c := e.link(uuid.New(), e.number)
	e.inbound(testCustomer, "wamid.s1", "Merhaba", time.Now())
	conv := "/conversations/" + e.conversationOf(testCustomer)
	plain := map[string]any{"type": "text", "text": map[string]any{"body": "x"}}
	e.expect(e.as(c, "POST", conv+"/messages", plain), 422, "SENDER_REQUIRED")
	e.expect(e.do(call{method: "POST", path: "/api/v1" + conv + "/messages", token: e.tok, body: by("agent", "x")}), 422, "")
	first := map[string]any{"to": "+" + testCustomer, "phone_number_id": e.number, "type": "text", "text": map[string]any{"body": "x"}}
	e.expect(e.as(c, "POST", "/messages", first), 422, "SENDER_REQUIRED")
	first["sender"] = map[string]any{"kind": "agent", "name": "Ali"}
	e.expect(e.as(c, "POST", "/messages", first), 202, "")
	e.want(1, `SELECT count(*) FROM conversations WHERE automatic_replies_paused_at IS NOT NULL`)

	if code := e.webhook(whatsapptest.InboundText(secondPNID, "905551112299", "wamid.s2", "Merhaba", "Müşteri", time.Now())); code != 200 {
		t.Fatal(code)
	}
	other := "/api/v1/conversations/" + e.conversationOn(e.second, "905551112299")
	e.expect(e.do(call{method: "PUT", path: other + "/automatic-replies", token: e.tok, body: map[string]any{"paused": true}}), 409, "NUMBER_NOT_CONNECTED")
	e.expect(e.do(call{method: "POST", path: other + "/messages", token: e.tok, body: plain}), 202, "")
	e.want(1, `SELECT count(*) FROM conversations WHERE automatic_replies_paused_at IS NOT NULL`)
	r := e.do(call{method: "GET", path: other, token: e.tok})
	if _, ok := r.data()["automatic_replies"]; ok {
		t.Fatalf("%s", r.raw)
	}
}
