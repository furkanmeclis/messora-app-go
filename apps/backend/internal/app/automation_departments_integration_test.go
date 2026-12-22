//go:build integration

package app

import (
	"testing"
	"time"
)

// Review focus 5: in Departments mode an automation cannot give a Support
// conversation to somebody only in Sales.
func TestAutomationAssignOutsideDepartmentRefused(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.allowLocalReceivers()
	h.createEndpoint(owner, newHookReceiver(t), "conversation.assigned")
	support := h.createDepartment(owner, "Destek", "support")
	sales := h.createDepartment(owner, "Satış", "sales")
	h.ownerExec(`UPDATE departments SET is_default = (id = $1)`, support)
	h.enterDepartmentsMode(owner)
	_, sellerID := h.invite(owner, "satis@example.com", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner, body: map[string]any{
		"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	h.automation(owner, map[string]any{"name": "Assign", "active": true, "trigger_type": "message_received",
		"trigger": map[string]any{"match": "any"}, "steps": []any{map[string]any{"type": "assign", "assignee_id": sellerID}}})
	h.inbound(testCustomer, "wamid.aa1", "merhaba", time.Now())
	h.drain()
	conv := h.conversationOf(testCustomer)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND department_id = $2 AND assignee_id IS NULL`, conv, support); n != 1 {
		t.Fatal("the conversation changed")
	}
	if n := h.count(`SELECT count(*) FROM automation_run_steps WHERE action = 'assign' AND outcome = 'failed'
		AND detail->>'reason' = 'assignee_not_in_department'`); n != 1 {
		t.Fatal("no refused step")
	}
	if n := h.count(`SELECT count(*) FROM conversation_activity WHERE conversation_id = $1 AND kind = 'automation_refused'`, conv); n != 1 {
		t.Fatal("no refusal on the timeline")
	}
	if n := h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'conversation.assigned'`); n != 0 {
		t.Fatalf("conversation.assigned events: %d", n)
	}
}

func TestAutomationTransfersByDepartment(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	support := h.createDepartment(owner, "Destek", "support")
	sales := h.createDepartment(owner, "Satış", "sales")
	h.ownerExec(`UPDATE departments SET is_default = (id = $1)`, support)
	h.enterDepartmentsMode(owner)
	h.automation(owner, map[string]any{"name": "To sales", "active": true, "trigger_type": "message_received",
		"trigger": map[string]any{"match": "contains", "keywords": []string{"fiyat"}},
		"steps": []any{map[string]any{"type": "condition",
			"if":   map[string]any{"field": "conversation.department", "operator": "equals", "value": "support"},
			"then": []any{map[string]any{"type": "transfer_to_department", "department_id": sales, "note": "fiyat sorusu"}}}}})
	h.inbound(testCustomer, "wamid.at1", "fiyat nedir", time.Now())
	h.drain()
	conv := h.conversationOf(testCustomer)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND department_id = $2`, conv, sales); n != 1 {
		t.Fatal("not transferred")
	}
	if n := h.count(`SELECT count(*) FROM conversation_transfers WHERE conversation_id = $1 AND kind = 'transfer' AND actor_type = 'automation'
		AND result = 'done' AND note = 'fiyat sorusu'`, conv); n != 1 {
		t.Fatal("no automation transfer row")
	}
	// Without the extension the step fails and says why.
	h.uninstall("departments")
	h.ownerExec(`UPDATE conversations SET department_id = $2 WHERE id = $1`, conv, support)
	h.inbound(testCustomer, "wamid.at2", "fiyat yine", time.Now().Add(time.Second))
	h.drain()
	if n := h.count(`SELECT count(*) FROM automation_run_steps WHERE action = 'transfer_to_department' AND outcome = 'failed'
		AND detail->>'reason' = 'extension_inactive'`); n != 1 {
		t.Fatal("no extension_inactive failure")
	}
	if n := h.count(`SELECT count(*) FROM automations WHERE active`); n != 1 {
		t.Fatal("the flow was switched off")
	}
}
