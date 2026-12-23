//go:build integration

package app

import (
	"strings"
	"testing"
	"time"
)

func TestScopeNeedsExtension(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.apiKey(owner, "departments.read", "conversations.transfer")
	key := h.apiKey(owner, "departments.read")
	h.uninstall("departments")
	for _, scope := range []string{"departments.read", "conversations.transfer", "conversations.route"} {
		r := h.do(call{method: "POST", path: "/api/v1/api-keys", token: owner, body: map[string]any{"name": "k", "scopes": []string{scope}}})
		h.expect(r, 422, "VALIDATION_ERROR")
		if !strings.Contains(string(r.raw), "scope_requires_extension") {
			t.Fatalf("%s: %s", scope, r.raw)
		}
	}
	h.apiKey(owner, "contacts.read")
	// An existing key keeps its scope; the extension gate refuses the call.
	h.expect(h.do(call{method: "GET", path: "/api/v1/departments", token: key}), 403, "EXTENSION_NOT_ACTIVE")
}

func TestPayloadsCarryDepartment(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.allowLocalReceivers()
	h.createEndpoint(owner, newHookReceiver(t), "message.received")
	support := h.createDepartment(owner, "Destek", "support")
	h.ownerExec(`UPDATE departments SET is_default = (id = $1)`, support)
	h.enterDepartmentsMode(owner)
	h.inbound(testCustomer, "wamid.pl1", "merhaba", time.Now())
	conv := h.conversationOf(testCustomer)
	h.placeIn(conv, support)
	h.inbound(testCustomer, "wamid.pl2", "yine", time.Now().Add(time.Second))
	var withDept int
	_ = h.pool.QueryRow(h.ctx(), `SELECT count(*) FROM outgoing_webhook_events WHERE type = 'message.received' AND payload->'data'->'department'->>'code' = 'support'`).Scan(&withDept)
	if withDept != 1 {
		t.Fatalf("events with the department: %d", withDept)
	}
	h.uninstall("departments")
	h.inbound(testCustomer, "wamid.pl3", "tekrar", time.Now().Add(2*time.Second))
	var without int
	_ = h.pool.QueryRow(h.ctx(), `SELECT count(*) FROM outgoing_webhook_events WHERE type = 'message.received' AND NOT payload->'data' ? 'department'`).Scan(&without)
	if without < 1 {
		t.Fatal("the field stays after uninstall")
	}
}
