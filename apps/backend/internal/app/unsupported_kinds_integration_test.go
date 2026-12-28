//go:build integration

package app

import (
	"fmt"
	"os"
	"strings"
	"testing"
	"time"
)

func (h *harness) inboundUnsupported(from, wamid string, unsupported any, at time.Time) {
	h.t.Helper()
	if code := h.webhook(appEvent(testPNID, "messages", obj{
		"contacts": []any{obj{"wa_id": from, "profile": obj{"name": "Customer"}}},
		"messages": []any{obj{"from": from, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "unsupported", "unsupported": unsupported,
			"errors": []any{obj{"code": 131051, "title": "Message type unknown", "message": "Message type unknown"}}}}})); code != 200 {
		h.t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
}

// A message the customer deleted is an event: it is in the history, and the
// conversation stays as it was. A poll is a message nobody answered.
func TestUnsupportedKinds(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	start := time.Now().Add(-10 * time.Minute)
	h.inbound(testCustomer, "wamid.k1", "Merhaba", start)
	h.processWebhooks()
	conv := h.conversationOf(testCustomer)
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/close", token: owner}), 200, "")
	h.exec(`UPDATE conversations SET unread_count = 0, waiting_since = NULL`)
	before := h.conversation(owner, conv)
	h.exec(`DELETE FROM outbox_events`)

	h.inboundUnsupported(testCustomer, "wamid.k2", obj{"type": "revoke", "raw_type": "revoke"}, start.Add(time.Minute))
	after := h.conversation(owner, conv)
	for _, k := range []string{"status", "unread_count", "waiting_since", "overdue", "last_message_at", "last_inbound_at", "assignee", "closed_at"} {
		if fmt.Sprint(before[k]) != fmt.Sprint(after[k]) {
			t.Errorf("%s: %v, before %v", k, after[k], before[k])
		}
	}
	if m := after["last_message"].(map[string]any); m["type"] != "text" || m["body"] != "Merhaba" {
		t.Errorf("last message: %v", m)
	}
	h.want(0, `SELECT count(*) FROM outbox_events WHERE topic LIKE 'task:automation%'`)
	h.want(0, `SELECT count(*) FROM notifications`)
	history := func() []any {
		r := h.do(call{method: "GET", path: "/api/v1/conversations/" + conv + "/messages", token: owner})
		h.expect(r, 200, "")
		return r.list()
	}
	kinds := func() (out []string) {
		for _, x := range history() {
			m := x.(map[string]any)
			out = append(out, fmt.Sprintf("%v:%v", m["type"], m["unsupported_kind"]))
		}
		return out
	}
	if got := strings.Join(kinds(), " "); got != "unsupported:revoke text:<nil>" {
		t.Fatalf("history: %s", got)
	}

	// A poll reopens the conversation and waits for an answer.
	h.inboundUnsupported(testCustomer, "wamid.k3", obj{"type": "poll_creation"}, start.Add(2*time.Minute))
	poll := h.conversation(owner, conv)
	if poll["status"] != "open" || poll["unread_count"] != float64(1) || poll["waiting_since"] == nil {
		t.Fatalf("after a poll: %v", poll)
	}
	if m := poll["last_message"].(map[string]any); m["unsupported_kind"] != "poll_creation" {
		t.Fatalf("last message: %v", m)
	}
	// So does what nobody knows yet, in a form nobody knows.
	h.inboundUnsupported(testCustomer, "wamid.k4", "something new", start.Add(3*time.Minute))
	if c := h.conversation(owner, conv); c["unread_count"] != float64(2) {
		t.Fatalf("after an unknown kind: %v", c)
	}
	h.inboundUnsupported(testCustomer, "wamid.k5", obj{"type": "edit"}, start.Add(4*time.Minute))
	if c := h.conversation(owner, conv); c["unread_count"] != float64(2) {
		t.Fatalf("after an edit: %v", c)
	}
	// Somebody who only deleted a message is no conversation.
	h.inboundUnsupported("905321119988", "wamid.k6", obj{"type": "revoke"}, start)
	if cs := h.conversations(owner, ""); len(cs) != 1 {
		t.Fatalf("conversations: %v", cs)
	}
}

// Rows stored before the kind was: the migration takes it from the raw
// event and puts the conversation back.
func TestUnsupportedKindsBackfill(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	at := time.Now().Add(-10 * time.Minute)
	h.inbound(testCustomer, "wamid.b1", "Merhaba", at)
	h.processWebhooks()
	h.inboundUnsupported(testCustomer, "wamid.b2", obj{"type": "revoke"}, at.Add(time.Minute))
	h.exec(`UPDATE messages SET payload = payload - 'unsupported' WHERE wamid = 'wamid.b2'`)
	h.exec(`UPDATE conversations SET unread_count = 2, last_message_at = now(), last_message_id = (SELECT id FROM messages WHERE wamid = 'wamid.b2')`)
	raw, err := os.ReadFile("../../migrations/00281_unsupported_kinds.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(raw)
	h.ownerExec(sql[strings.Index(sql, "ALTER TABLE messages NO FORCE"):strings.Index(sql, "-- +goose Down")])
	c := h.conversation(owner, h.conversationOf(testCustomer))
	if m := c["last_message"].(map[string]any); m["body"] != "Merhaba" || c["unread_count"] != float64(1) {
		t.Fatalf("conversation: %v", c)
	}
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.b2' AND message_unsupported_kind(type, payload) = 'revoke'`)
}
