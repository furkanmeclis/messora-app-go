//go:build integration

package app

import (
	"testing"
	"time"
)

// Archiving with a target moves the open conversations (transfer rows of
// kind archive) and open tickets (archive_moved), the routing rules, and
// keeps closed work and memberships with the archived department.
func TestArchiveMovesOpenWork(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	sales := h.createDepartment(owner, "Satış", "sales")
	support := h.createDepartment(owner, "Destek", "support")
	h.enterDepartmentsMode(owner)
	_, agentID := h.invite(owner, "agent@example.com", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": agentID, "role": "member"}}}}), 200, "")
	h.inbound("905321110031", "wamid.ar1", "fiyat?", time.Now())
	h.inbound("905321110032", "wamid.ar2", "teşekkürler", time.Now())
	open, closed := h.conversationOf("905321110031"), h.conversationOf("905321110032")
	h.placeIn(open, sales)
	h.placeIn(closed, sales)
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + closed + "/close", token: owner}), 200, "")
	contact := h.ticketContact("+905321110033")
	tk := h.openTicket(owner, map[string]any{"subject": "Teklif", "contact_id": contact, "department_id": sales})
	h.ownerExec(`INSERT INTO department_number_rules (tenant_id, phone_number_id, department_id) VALUES ($1, $2, $3)`, h.tenantID, phoneID, sales)

	r := h.do(call{method: "POST", path: "/api/v1/departments/" + sales + "/archive", token: owner, body: map[string]any{"target_department_id": support}})
	h.expect(r, 200, "")
	d := r.data()
	if d["moved_conversations"].(float64) != 1 || d["moved_tickets"].(float64) != 1 || d["department"].(map[string]any)["status"] != "archived" {
		t.Fatalf("archive: %s", r.raw)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND department_id = $2 AND routing_reason = 'archive'`, open, support); n != 1 {
		t.Fatal("the open conversation did not move")
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND department_id = $2`, closed, sales); n != 1 {
		t.Fatal("the closed conversation moved")
	}
	if n := h.count(`SELECT count(*) FROM conversation_transfers WHERE conversation_id = $1 AND kind = 'archive' AND from_department_id = $2
		AND to_department_id = $3`, open, sales, support); n != 1 {
		t.Fatal("no archive transfer")
	}
	if n := h.count(`SELECT count(*) FROM ticket_events WHERE ticket_id = $1 AND kind = 'archive_moved'`, tk["id"]); n != 1 {
		t.Fatal("no ticket event")
	}
	if n := h.count(`SELECT count(*) FROM tickets WHERE id = $1 AND department_id = $2`, tk["id"], support); n != 1 {
		t.Fatal("the ticket did not move")
	}
	if n := h.count(`SELECT count(*) FROM department_number_rules WHERE department_id = $1`, support); n != 1 {
		t.Fatal("the number rule did not move")
	}
	if n := h.count(`SELECT count(*) FROM department_members WHERE department_id = $1`, sales); n != 1 {
		t.Fatal("memberships were dropped")
	}
	// The closed conversation still names the archived department.
	r = h.do(call{method: "GET", path: "/api/v1/conversations/" + closed, token: owner})
	h.expect(r, 200, "")
	if dep, _ := r.data()["department"].(map[string]any); dep == nil || dep["code"] != "sales" {
		t.Fatalf("closed conversation: %s", r.raw)
	}
}

func TestArchiveDefaultNeedsTarget(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	sales := h.createDepartment(owner, "Satış", "sales")
	support := h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + sales + "/default", token: owner}), 200, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + sales + "/archive", token: owner, body: map[string]any{}}), 409, "DEPARTMENT_IS_DEFAULT")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + sales + "/archive", token: owner,
		body: map[string]any{"target_department_id": sales}}), 422, "VALIDATION_ERROR")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + sales + "/archive", token: owner,
		body: map[string]any{"target_department_id": support}}), 200, "")
	if n := h.count(`SELECT count(*) FROM departments WHERE id = $1 AND is_default AND status = 'active'`, support); n != 1 {
		t.Fatal("the target is not the default")
	}
	if n := h.count(`SELECT count(*) FROM departments WHERE is_default`); n != 1 {
		t.Fatal("not exactly one default")
	}
	// An archived target is refused.
	other := h.createDepartment(owner, "Muhasebe", "accounting")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + other + "/archive", token: owner,
		body: map[string]any{"target_department_id": sales}}), 422, "VALIDATION_ERROR")
}

func TestDeleteRefusedWhenUsed(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.createDepartment(owner, "Genel", "general") // the first department is the default
	sales := h.createDepartment(owner, "Satış", "sales")
	h.inbound("905321110041", "wamid.del1", "merhaba", time.Now())
	h.placeIn(h.conversationOf("905321110041"), sales)
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/departments/" + sales, token: owner}), 409, "DEPARTMENT_IN_USE")
	// A ticket alone also keeps it.
	support := h.createDepartment(owner, "Destek", "support")
	h.openTicket(owner, map[string]any{"subject": "x", "contact_id": h.ticketContact("+905321110042"), "department_id": support})
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/departments/" + support, token: owner}), 409, "DEPARTMENT_IN_USE")
}

func TestDeleteUnused(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.createDepartment(owner, "Genel", "general") // the first department is the default
	agent, agentID := h.invite(owner, "agent@example.com", "agent")
	sales := h.createDepartment(owner, "Satış", "sales")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": agentID, "role": "lead"}}}}), 200, "")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/departments/" + sales, token: agent}), 403, "")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/departments/" + sales, token: owner}), 204, "")
	if n := h.count(`SELECT count(*) FROM departments WHERE id = $1`, sales); n != 0 {
		t.Fatal("still there")
	}
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/departments/" + sales, token: owner}), 404, "NOT_FOUND")
}

func TestRestore(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.createDepartment(owner, "Genel", "general") // the first department is the default
	sales := h.createDepartment(owner, "Satış", "sales")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + sales + "/archive", token: owner, body: map[string]any{}}), 200, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + sales + "/archive", token: owner, body: map[string]any{}}), 409, "DEPARTMENT_ARCHIVED")
	r := h.do(call{method: "POST", path: "/api/v1/departments/" + sales + "/restore", token: owner})
	h.expect(r, 200, "")
	if r.data()["status"] != "active" || r.data()["archived_at"] != nil {
		t.Fatalf("restore: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + sales + "/restore", token: owner}), 200, "")
	if n := h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'department.archived'`); n > 1 {
		t.Fatal("archived twice")
	}
}
