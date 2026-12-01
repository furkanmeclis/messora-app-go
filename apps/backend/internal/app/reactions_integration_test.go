//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// history returns a conversation's messages, newest first, by id.
func (h *harness) history(token, conversation string) ([]map[string]any, map[string]map[string]any) {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/conversations/" + conversation + "/messages", token: token})
	h.expect(r, 200, "")
	list := make([]map[string]any, len(r.list()))
	byID := map[string]map[string]any{}
	for i, x := range r.list() {
		list[i] = x.(map[string]any)
		byID[list[i]["id"].(string)] = list[i]
	}
	return list, byID
}

// reactionsOf returns the emoji per direction of a message's reactions.
func reactionsOf(t *testing.T, m map[string]any) map[string]map[string]any {
	t.Helper()
	out := map[string]map[string]any{}
	rs, ok := m["reactions"].([]any)
	if !ok {
		t.Fatalf("reactions missing: %v", m)
	}
	for _, x := range rs {
		r := x.(map[string]any)
		d := r["direction"].(string)
		if out[d] != nil {
			t.Fatalf("two reactions of one side: %v", rs)
		}
		out[d] = r
	}
	return out
}

// updatedEvents counts message.updated (reactions) events for message on
// the conversation's channel.
func (h *harness) updatedEvents(conversation, message string) int {
	h.t.Helper()
	n := 0
	for _, e := range h.rtEvents() {
		if e.channel == realtime.ConversationChannel(uuid.MustParse(conversation)) && e.body["type"] == realtime.TypeMessageUpdated &&
			e.body["message_id"] == message {
			if e.body["changed"] != realtime.ChangedReactions || e.body["conversation_id"] != conversation {
				h.t.Fatalf("message.updated event %v", e.body)
			}
			n++
		}
	}
	return n
}

func TestReactionsAttachToTheirMessage(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, agentID := h.invite(owner, "agent@example.com", "agent")
	t0 := time.Now().Add(-time.Hour)
	h.inbound(testCustomer, "wamid.q1", "Kargom nerede?", t0)
	conv := h.conversationOf(testCustomer)
	reply := func(token string, body map[string]any) resp {
		return h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: token, body: body})
	}

	// Our reply, sent: it has a wamid the customer can react to.
	r := reply(agent, map[string]any{"type": "text", "text": map[string]any{"body": "Yarın teslim"}})
	h.expect(r, 202, "")
	outID := r.data()["id"].(string)
	if rs, ok := r.data()["reactions"].([]any); !ok || len(rs) != 0 || r.data()["reaction"] != nil {
		t.Fatalf("a new message has no reactions: %s", r.raw)
	}
	if err := h.deliver(outID); err != nil {
		t.Fatal(err)
	}
	outWAMID := h.message(owner, outID)["wamid"].(string)

	// The customer reacts: the emoji is on our message, not a row of its own.
	h.webhook(whatsapptest.InboundReaction(testPNID, testCustomer, "wamid.re1", outWAMID, "👍", t0.Add(time.Minute)))
	list, byID := h.history(agent, conv)
	if len(list) != 2 {
		t.Fatalf("history must not list the attached reaction: %v", list)
	}
	rs := reactionsOf(t, byID[outID])
	if len(rs) != 1 || rs["inbound"]["emoji"] != "👍" || rs["inbound"]["at"] == nil {
		t.Fatalf("reaction not attached: %v", byID[outID])
	}
	if by := rs["inbound"]["by"].(map[string]any); by["type"] != "contact" || by["name"] == "" || by["member_id"] != nil {
		t.Fatalf("customer reaction author: %v", by)
	}
	if n := h.updatedEvents(conv, outID); n != 1 {
		t.Fatalf("message.updated for the target: %d", n)
	}
	// The reaction message itself names its target.
	var reactionID uuid.UUID
	if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM messages WHERE wamid = 'wamid.re1'").Scan(&reactionID); err != nil {
		t.Fatal(err)
	}
	rm := h.message(owner, reactionID.String())
	if d := rm["reaction"].(map[string]any); d["target_message_id"] != outID || d["target_wamid"] != outWAMID || d["emoji"] != "👍" {
		t.Fatalf("reaction details: %v", rm)
	}
	if got := h.message(owner, outID); len(got["reactions"].([]any)) != 1 {
		t.Fatalf("GET /messages shows reactions: %v", got)
	}

	// A new emoji replaces the old one.
	h.webhook(whatsapptest.InboundReaction(testPNID, testCustomer, "wamid.re2", outWAMID, "❤️", t0.Add(2*time.Minute)))
	_, byID = h.history(agent, conv)
	if rs := reactionsOf(t, byID[outID]); len(rs) != 1 || rs["inbound"]["emoji"] != "❤️" {
		t.Fatalf("replacement: %v", byID[outID])
	}
	// An empty emoji removes it.
	h.webhook(whatsapptest.InboundReaction(testPNID, testCustomer, "wamid.re3", outWAMID, "", t0.Add(3*time.Minute)))
	list, byID = h.history(agent, conv)
	if len(list) != 2 || len(reactionsOf(t, byID[outID])) != 0 {
		t.Fatalf("removal: %v", list)
	}
	if n := h.updatedEvents(conv, outID); n != 3 {
		t.Fatalf("each change is announced: %d", n)
	}

	// We react to the customer's message from the conversation (its id).
	inID := ""
	for _, m := range list {
		if m["direction"] == "inbound" {
			inID = m["id"].(string)
		}
	}
	r = reply(agent, map[string]any{"type": "reaction", "reaction": map[string]any{"message_id": inID, "emoji": "🙏"}})
	h.expect(r, 202, "")
	ourReaction := r.data()["id"].(string)
	if d := r.data()["reaction"].(map[string]any); d["target_message_id"] != inID || d["target_wamid"] != "wamid.q1" || d["emoji"] != "🙏" {
		t.Fatalf("outbound reaction details: %s", r.raw)
	}
	if err := h.deliver(ourReaction); err != nil {
		t.Fatal(err)
	}
	sent := h.meta.Sent()
	if last := sent[len(sent)-1].Message; last.Type != "reaction" || last.Reaction == nil || last.Reaction.MessageID != "wamid.q1" {
		t.Fatalf("sent to Meta: %+v", last)
	}
	// The customer reacts to their own message too: two badges.
	h.webhook(whatsapptest.InboundReaction(testPNID, testCustomer, "wamid.re4", "wamid.q1", "😂", t0.Add(4*time.Minute)))
	list, byID = h.history(agent, conv)
	rs = reactionsOf(t, byID[inID])
	if len(list) != 2 || len(rs) != 2 || rs["outbound"]["emoji"] != "🙏" || rs["inbound"]["emoji"] != "😂" {
		t.Fatalf("both sides: %v", byID[inID])
	}
	if by := rs["outbound"]["by"].(map[string]any); by["type"] != "member" || by["member_id"] != agentID || by["name"] != "User agent" {
		t.Fatalf("member reaction author: %v", by)
	}
	if h.updatedEvents(conv, inID) != 2 {
		t.Fatal("outbound reaction not announced on its target")
	}
	// Ours replaced through the developer API (POST /messages, by wamid):
	// the latest counts, attributed to system for an API key.
	h.do(call{method: "POST", path: "/api/v1/auth/reauth", token: owner, body: map[string]any{"password": ownerPassword}})
	r = h.do(call{method: "POST", path: "/api/v1/api-keys", token: owner, body: map[string]any{"name": "crm", "scopes": []string{"messages.send"}}})
	h.expect(r, 201, "")
	key := r.data()["secret"].(string)
	r = h.do(call{method: "POST", path: "/api/v1/messages", token: key, noBFF: true, body: map[string]any{
		"to": "+" + testCustomer, "type": "reaction", "reaction": map[string]any{"message_id": "wamid.q1", "emoji": "👌"}}})
	h.expect(r, 202, "")
	apiReaction := r.data()["id"].(string)
	if d := r.data()["reaction"].(map[string]any); d["target_message_id"] != inID {
		t.Fatalf("POST /messages reaction details: %s", r.raw)
	}
	_, byID = h.history(agent, conv)
	if rs := reactionsOf(t, byID[inID]); rs["outbound"]["emoji"] != "👌" || rs["outbound"]["by"].(map[string]any)["type"] != "system" {
		t.Fatalf("API reaction: %v", byID[inID])
	}
	// A reaction Meta refuses no longer shows: the previous one is back.
	if err := h.deliver(apiReaction); err != nil {
		t.Fatal(err)
	}
	apiWAMID := h.message(owner, apiReaction)["wamid"].(string)
	before := h.updatedEvents(conv, inID)
	h.webhook(whatsapptest.StatusUpdate(testPNID, apiWAMID, "failed", testCustomer, apiReaction, time.Now(), 131047))
	_, byID = h.history(agent, conv)
	if rs := reactionsOf(t, byID[inID]); rs["outbound"]["emoji"] != "🙏" {
		t.Fatalf("failed reaction still shown: %v", byID[inID])
	}
	if h.updatedEvents(conv, inID) != before+1 {
		t.Fatal("failed reaction not announced on its target")
	}

	// A reaction to a message older than our history stays a row of its
	// own, without a target id.
	h.webhook(whatsapptest.InboundReaction(testPNID, testCustomer, "wamid.re5", "wamid.ancient", "🔥", t0.Add(5*time.Minute)))
	list, _ = h.history(agent, conv)
	if len(list) != 3 || list[0]["type"] != "reaction" {
		t.Fatalf("fallback row: %v", list)
	}
	if d := list[0]["reaction"].(map[string]any); d["target_message_id"] != nil || d["target_wamid"] != "wamid.ancient" || d["emoji"] != "🔥" {
		t.Fatalf("fallback details: %v", list[0])
	}

	// Only messages of the conversation that reached WhatsApp take reactions.
	h.expect(reply(agent, map[string]any{"type": "reaction", "reaction": map[string]any{"message_id": uuid.NewString(), "emoji": "👍"}}), 422, "VALIDATION_ERROR")
	h.expect(reply(agent, map[string]any{"type": "reaction", "reaction": map[string]any{"message_id": ourReaction, "emoji": "👍"}}), 422, "VALIDATION_ERROR")
	r = reply(agent, map[string]any{"type": "text", "text": map[string]any{"body": "Henüz gönderilmedi"}})
	h.expect(r, 202, "")
	h.expect(reply(agent, map[string]any{"type": "reaction", "reaction": map[string]any{"message_id": r.data()["id"], "emoji": "👍"}}), 422, "VALIDATION_ERROR")

	// Reactions do not open the service window or count as the latest
	// customer message of the conversation's window.
	if h.count("SELECT count(*) FROM conversations WHERE id = $1 AND last_inbound_at < now() - interval '30 minutes'", conv) != 1 {
		t.Fatal("a reaction opened the window")
	}
}
