//go:build integration

package app

import (
	"strings"
	"testing"
	"time"
)

// The Departmanlar package's extensions, removable in this order.
var departmentsPackage = []string{"mcp-tickets", "mcp-departments", "departments-tickets", "departments-notes", "departments-sla", "departments"}

func (h *harness) extUninstall(tok, key string) resp {
	h.t.Helper()
	return h.do(call{method: "DELETE", path: "/api/v1/extensions/" + key + "/installation", token: tok})
}

func (h *harness) extInstall(tok, key string) {
	h.t.Helper()
	d := h.do(call{method: "GET", path: "/api/v1/extensions/" + key, token: tok})
	h.expect(d, 200, "")
	r := h.do(call{method: "POST", path: "/api/v1/extensions/" + key + "/installation", token: tok,
		body: map[string]any{"accept_privacy": true, "privacy_version": d.data()["privacy"].(map[string]any)["version"]}})
	if r.status != 201 && r.status != 200 {
		h.t.Fatalf("install %s: %d %s", key, r.status, r.raw)
	}
}

// Uninstalling the package keeps every row; while it is off a new
// conversation gets no department and no conversation.routed; installing
// it again places that conversation by its number rule, and the endpoint
// still subscribed hears of it (departments spec review focus 3).
func TestReinstallRestoresEverything(t *testing.T) {
	h := newHarness(t)
	h.allowLocalReceivers()
	owner, phoneID := h.connect()
	general := h.createDepartment(owner, "Genel", "general")
	support := h.createDepartment(owner, "Destek", "support")
	h.enterDepartmentsMode(owner)
	_, agentID := h.invite(owner, "agent@example.com", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + support + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": agentID, "role": "lead"}}}}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + support + "/sla-policies", token: owner, body: map[string]any{
		"policies": []map[string]any{{"ticket_priority": nil, "first_response_minutes": 30, "next_response_minutes": 60,
			"resolution_minutes": nil, "warn_before_minutes": 15}}}}), 200, "")
	recv := newHookReceiver(t)
	h.createEndpoint(owner, recv, "conversation.routed")
	// A conversation in Support with a clock, a ticket, a department note
	// and a transfer.
	h.inbound("905321110051", "wamid.lc1", "iade", time.Now())
	h.pump(h.ctx(), 1)
	conv := h.conversationOf("905321110051")
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/transfer", token: owner,
		body: map[string]any{"department_id": support}}), 200, "")
	h.inbound("905321110051", "wamid.lc1b", "?", time.Now())
	h.openTicket(owner, map[string]any{"subject": "İade", "contact_id": h.ticketContact("+905321110052"), "department_id": support})
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/notes", token: owner,
		body: map[string]any{"body": "@support iade onayı", "audience": "department"}}), 201, "")
	// From now on the number's conversations go to Support.
	h.ownerExec(`INSERT INTO department_number_rules (tenant_id, phone_number_id, department_id) VALUES ($1, $2, $3)`, h.tenantID, phoneID, support)
	// A conversation still waiting for routing when the package goes.
	h.inbound("905321110053", "wamid.lc2", "merhaba", time.Now())
	waiting := h.conversationOf("905321110053")

	tables := []string{"departments", "department_members", "department_number_rules", "department_settings", "conversation_transfers",
		"tickets", "ticket_events", "conversation_notes", "note_mentions", "sla_policies", "sla_clocks", "webhook_endpoints"}
	counts := map[string]int{}
	for _, tb := range tables {
		counts[tb] = h.count(`SELECT count(*) FROM ` + tb)
	}
	if counts["sla_clocks"] == 0 || counts["conversation_transfers"] == 0 || counts["note_mentions"] == 0 {
		t.Fatalf("setup: %v", counts)
	}

	r := h.extUninstall(owner, "departments")
	h.expect(r, 409, "EXTENSION_HAS_DEPENDENTS")
	for _, k := range departmentsPackage {
		h.expect(h.extUninstall(owner, k), 200, "")
	}
	h.pump(h.ctx(), 1)
	for _, tb := range tables {
		if n := h.count(`SELECT count(*) FROM ` + tb); n != counts[tb] {
			t.Fatalf("%s: %d rows, had %d", tb, n, counts[tb])
		}
	}
	if n := h.count(`SELECT count(*) FROM sla_clocks WHERE state = 'running'`); n != 0 {
		t.Fatal("clocks run while SLA is off")
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'none' AND department_id IS NULL`, waiting); n != 1 {
		t.Fatal("the waiting conversation was not released")
	}
	if n := h.count(`SELECT count(*) FROM deferred_inbound_messages WHERE conversation_id = $1`, waiting); n != 0 {
		t.Fatal("its messages are still held")
	}
	// While off: a new customer has no department and no routing.
	h.inbound("905321110054", "wamid.lc3", "fiyat", time.Now())
	h.pump(h.ctx(), 1)
	fresh := h.conversationOf("905321110054")
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND department_id IS NULL AND routing_state = 'none'`, fresh); n != 1 {
		t.Fatal("routed while uninstalled")
	}
	if n := h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'conversation.routed' AND payload->'data'->>'conversation_id' = $1`,
		fresh); n != 0 {
		t.Fatal("conversation.routed while uninstalled")
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/conversations/" + fresh, token: owner}), 200, "")

	// (The MCP packs need the platform's MCP switch, off in tests.)
	for _, k := range []string{"departments", "departments-sla", "departments-notes", "departments-tickets"} {
		h.extInstall(owner, k)
	}
	h.pump(h.ctx(), 1)
	for _, tb := range []string{"departments", "department_members", "department_number_rules", "department_settings", "tickets",
		"conversation_notes", "note_mentions", "sla_policies", "sla_clocks", "webhook_endpoints"} {
		if n := h.count(`SELECT count(*) FROM ` + tb); n != counts[tb] {
			t.Fatalf("after reinstall %s: %d rows, had %d", tb, n, counts[tb])
		}
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = ANY($1::uuid[]) AND department_id = $2`, []string{fresh, waiting}, support); n != 2 {
		t.Fatal("the open conversations of the off time were not placed by their number rule")
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND department_id = $2`, conv, support); n != 1 {
		t.Fatal("the old conversation moved")
	}
	_ = general
	// The endpoint, still subscribed, hears of the next routing.
	h.inbound("905321110055", "wamid.lc4", "kargo", time.Now())
	h.pump(h.ctx(), 1)
	next := h.conversationOf("905321110055")
	if n := h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'conversation.routed' AND payload->'data'->>'conversation_id' = $1`,
		next); n != 1 {
		t.Fatal("no conversation.routed after reinstall")
	}
}

func TestUninstallMainRefusedWithSubs(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	r := h.extUninstall(owner, "departments")
	h.expect(r, 409, "EXTENSION_HAS_DEPENDENTS")
	for _, d := range []string{"departments-tickets", "departments-notes", "departments-sla", "mcp-departments"} {
		if !strings.Contains(string(r.raw), `"code":"`+d+`"`) {
			t.Fatalf("%s not named: %s", d, r.raw)
		}
	}
}
