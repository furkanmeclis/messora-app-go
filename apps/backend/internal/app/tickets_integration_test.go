//go:build integration

package app

import (
	"strings"
	"testing"
	"time"
)

// openTicket opens a ticket through the API and returns it.
func (h *harness) openTicket(token string, body map[string]any) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/tickets", token: token, body: body})
	h.expect(r, 201, "")
	return r.data()
}

var orderUpdate = map[string]any{"type": "template", "template": map[string]any{"name": "order_update", "language": "en"}}

// A ticket without a conversation starts one on the chosen number with
// a template; the conversation becomes the ticket's and the message is
// linked.
func TestTicketWithoutConversationStartsOne(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	support := h.createDepartment(owner, "Destek", "support")
	contact := h.ticketContact("+905321234500")
	tk := h.openTicket(owner, map[string]any{"subject": "Değişim talebi", "contact_id": contact, "department_id": support, "priority": "high"})
	if tk["number"].(float64) != 1001 || tk["conversation_id"] != nil || tk["department"].(map[string]any)["code"] != "support" {
		t.Fatalf("ticket: %v", tk)
	}
	id := tk["id"].(string)
	// The list finds a ticket by its customer's name and number too.
	h.ownerExec(`UPDATE contacts SET name = 'Zerrin Aksoy' WHERE id = $1`, contact)
	for q, want := range map[string]int{"zerrin": 1, "5321234500": 1, "nobody": 0} {
		r := h.do(call{method: "GET", path: "/api/v1/tickets?q=" + q, token: owner})
		h.expect(r, 200, "")
		if len(r.list()) != want {
			t.Fatalf("search %q: %s", q, r.raw)
		}
	}
	path := "/api/v1/tickets/" + id + "/messages"
	h.expect(h.do(call{method: "POST", path: path, token: owner, body: map[string]any{"message": orderUpdate}}), 422, "VALIDATION_ERROR")
	r := h.do(call{method: "POST", path: path, token: owner, body: map[string]any{"message": orderUpdate, "phone_number_id": phoneID}})
	h.expect(r, 202, "")
	msg := r.data()["id"].(string)
	r = h.do(call{method: "GET", path: "/api/v1/tickets/" + id, token: owner})
	h.expect(r, 200, "")
	conv, _ := r.data()["conversation_id"].(string)
	if conv == "" {
		t.Fatalf("no conversation: %s", r.raw)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND department_id = $2 AND assignee_id IS NOT NULL`, conv, support); n != 1 {
		t.Fatal("the new conversation is not in the ticket's department or not assigned to the sender")
	}
	if n := h.count(`SELECT count(*) FROM ticket_messages WHERE ticket_id = $1 AND message_id = $2`, id, msg); n != 1 {
		t.Fatal("the message is not linked")
	}
	r = h.do(call{method: "GET", path: "/api/v1/conversations/" + conv + "/tickets", token: owner})
	h.expect(r, 200, "")
	if len(r.list()) != 1 {
		t.Fatalf("conversation tickets: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/tickets/" + id + "/events", token: owner})
	h.expect(r, 200, "")
	var kinds []string
	for _, e := range r.list() {
		kinds = append(kinds, e.(map[string]any)["kind"].(string))
	}
	if strings.Join(kinds, ",") != "created,message_sent" {
		t.Fatalf("events: %v", kinds)
	}
}

// Outside the 24-hour window only a template goes out: a text answers 422
// OUTSIDE_SERVICE_WINDOW with window_closed (template_required).
func TestTicketMessageOutsideWindowNeedsTemplate(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	contact := h.ticketContact("+905321234501")
	tk := h.openTicket(owner, map[string]any{"subject": "Fatura", "contact_id": contact})
	r := h.do(call{method: "POST", path: "/api/v1/tickets/" + tk["id"].(string) + "/messages", token: owner, body: map[string]any{
		"phone_number_id": phoneID, "message": map[string]any{"type": "text", "text": map[string]any{"body": "Merhaba"}}}})
	h.expect(r, 422, "OUTSIDE_SERVICE_WINDOW")
	if !strings.Contains(string(r.raw), `"code":"window_closed"`) || !strings.Contains(string(r.raw), "template_required") {
		t.Fatalf("detail: %s", r.raw)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE contact_id = $1`, contact); n != 0 {
		t.Fatal("a refused message started a conversation")
	}
}

// A message of the ticket's conversation is sent there and linked; a
// customer reply tells the ticket's assignee; changes reach webhooks.
func TestTicketMessageLinked(t *testing.T) {
	h := newHarness(t)
	h.allowLocalReceivers()
	owner, _ := h.connect()
	_, agentID := h.invite(owner, "agent@example.com", "agent")
	h.inbound(testCustomer, "wamid.tm1", "kargo nerede", time.Now())
	conv := h.conversationOf(testCustomer)
	var contact string
	if err := h.pool.QueryRow(h.ctx(), `SELECT contact_id::text FROM conversations WHERE id = $1`, conv).Scan(&contact); err != nil {
		t.Fatal(err)
	}
	recv := newHookReceiver(t)
	h.createEndpoint(owner, recv, "ticket.created", "ticket.updated", "ticket.status_changed")
	tk := h.openTicket(owner, map[string]any{"subject": "Kargo", "contact_id": contact, "conversation_id": conv})
	id := tk["id"].(string)
	r := h.do(call{method: "POST", path: "/api/v1/tickets/" + id + "/messages", token: owner, body: map[string]any{
		"message": map[string]any{"type": "text", "text": map[string]any{"body": "Bakıyoruz"}}}})
	h.expect(r, 202, "")
	if n := h.count(`SELECT count(*) FROM ticket_messages WHERE ticket_id = $1`, id); n != 1 {
		t.Fatal("not linked")
	}
	// Linking the customer's message by hand, and refusing another contact's.
	var inbound string
	if err := h.pool.QueryRow(h.ctx(), `SELECT id::text FROM messages WHERE wamid = 'wamid.tm1'`).Scan(&inbound); err != nil {
		t.Fatal(err)
	}
	r = h.do(call{method: "POST", path: "/api/v1/tickets/" + id + "/links", token: owner, body: map[string]any{"message_ids": []string{inbound}}})
	h.expect(r, 200, "")
	if r.data()["linked"].(float64) != 1 || len(r.data()["message_ids"].([]any)) != 2 {
		t.Fatalf("links: %s", r.raw)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/tickets/" + id, token: owner, body: map[string]any{
		"assignee_id": agentID, "status": "waiting_customer"}}), 200, "")
	if n := h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload->>'kind' = 'ticket.assigned'
		AND payload->'users' ? $1`, agentID); n != 1 {
		t.Fatal("the assignee was not told")
	}
	h.inbound(testCustomer, "wamid.tm2", "hâlâ gelmedi", time.Now())
	if n := h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload->>'kind' = 'ticket.customer_replied'
		AND payload->'users' ? $1`, agentID); n != 1 {
		t.Fatal("the assignee was not told of the reply")
	}
	for _, typ := range []string{"ticket.created", "ticket.updated", "ticket.status_changed"} {
		if n := h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = $1 AND payload->'data'->'ticket'->>'id' = $2`, typ, id); n != 1 {
			t.Fatalf("%s: %d", typ, n)
		}
	}
	if n := h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'ticket.status_changed'
		AND payload->'data'->>'previous_status' = 'open'`); n != 1 {
		t.Fatal("no previous status")
	}
}

// Every tickets endpoint answers 403 EXTENSION_NOT_ACTIVE without the
// extension, and ticket notes need departments-notes too.
func TestTicketsNeedExtension(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	contact := h.ticketContact("+905321234502")
	tk := h.openTicket(owner, map[string]any{"subject": "Not", "contact_id": contact})
	notes := "/api/v1/tickets/" + tk["id"].(string) + "/notes"
	h.expect(h.do(call{method: "POST", path: notes, token: owner, body: map[string]any{"body": "iç not"}}), 201, "")
	h.uninstall("departments-notes")
	departmentErr(t, h.do(call{method: "POST", path: notes, token: owner, body: map[string]any{"body": "iç not"}}), "departments-notes", "not_installed")
	h.expect(h.do(call{method: "GET", path: notes, token: owner}), 200, "")
	h.uninstall("departments-tickets")
	departmentErr(t, h.do(call{method: "GET", path: "/api/v1/tickets", token: owner}), "departments-tickets", "not_installed")
	departmentErr(t, h.do(call{method: "POST", path: "/api/v1/tickets", token: owner, body: map[string]any{"subject": "x", "contact_id": contact}}),
		"departments-tickets", "not_installed")
	departmentErr(t, h.do(call{method: "GET", path: "/api/v1/tickets/" + tk["id"].(string), token: owner}), "departments-tickets", "not_installed")
	// The data stays.
	if n := h.count(`SELECT count(*) FROM tickets`); n != 1 {
		t.Fatalf("tickets: %d", n)
	}
}
