//go:build integration

package app

import (
	"testing"
)

// templateBody is a template the fake Graph API accepts.
func templateBody(h *harness, tok, name string) map[string]any {
	h.t.Helper()
	acc := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: tok}).list()[0].(map[string]any)["id"]
	return map[string]any{"account_id": acc, "name": name, "language": "tr", "category": "UTILITY",
		"components": []any{map[string]any{"type": "BODY", "text": "Siparişiniz yolda"}}}
}

// A manager's template waits for the company's approval: 202 with the
// pending request, nothing sent to Meta.
func TestManagerTemplateNeedsApproval(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	manager, _ := h.invite(owner, "manager@example.com", "manager")
	r := h.do(call{method: "POST", path: "/api/v1/templates", token: manager, body: templateBody(h, owner, "order_update")})
	h.expect(r, 202, "")
	if d := r.data(); d["status"] != "pending" || d["action_type"] != "template.create" || d["summary"] != "order_update (tr)" {
		t.Fatalf("request: %v", d)
	}
	if n := len(h.meta.CreatedTemplates()); n != 0 {
		t.Fatalf("%d templates sent to Meta", n)
	}
	// The manager sees their own requests; the list of all is the admins'.
	mine := h.do(call{method: "GET", path: "/api/v1/approvals?mine=true", token: manager})
	h.expect(mine, 200, "")
	if len(mine.list()) != 1 {
		t.Fatalf("mine: %s", mine.raw)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/approvals", token: manager}), 403, "")
	all := h.do(call{method: "GET", path: "/api/v1/approvals?status=pending", token: owner})
	h.expect(all, 200, "")
	if len(all.list()) != 1 {
		t.Fatalf("all: %s", all.raw)
	}
	// Drafts are the manager's too.
	h.expect(h.do(call{method: "POST", path: "/api/v1/template-drafts", token: manager, body: map[string]any{
		"name": "draft_one", "language": "tr", "category": "UTILITY", "components": []any{map[string]any{"type": "BODY", "text": "Merhaba"}}}}), 201, "")
}

// An admin approves: the template goes to Meta as the requester and the
// requester sees approved.
func TestAdminApprovesThenSubmitted(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	manager, managerID := h.invite(owner, "manager@example.com", "manager")
	r := h.do(call{method: "POST", path: "/api/v1/templates", token: manager, body: templateBody(h, owner, "order_update")})
	h.expect(r, 202, "")
	id := r.data()["id"].(string)
	// Owners and admins hear of it; the requester does not.
	h.notifyPump()
	if n := len(h.notificationsOf(owner, "approval.requested")); n != 1 {
		t.Fatalf("owner's approval.requested: %d", n)
	}
	if n := len(h.notificationsOf(manager, "approval.requested")); n != 0 {
		t.Fatalf("requester's approval.requested: %d", n)
	}
	d := h.do(call{method: "POST", path: "/api/v1/approvals/" + id + "/decision", token: owner, body: map[string]any{"approve": true}})
	h.expect(d, 200, "")
	if d.data()["status"] != "approved" || d.data()["result"] == nil {
		t.Fatalf("decision: %s", d.raw)
	}
	if n := len(h.meta.CreatedTemplates()); n != 1 {
		t.Fatalf("%d templates sent to Meta", n)
	}
	g := h.do(call{method: "GET", path: "/api/v1/approvals/" + id, token: manager})
	h.expect(g, 200, "")
	if g.data()["status"] != "approved" || g.data()["requester"].(map[string]any)["id"] != managerID {
		t.Fatalf("requester sees: %s", g.raw)
	}
	h.notifyPump()
	if got := h.notificationsOf(manager, "approval.decided"); len(got) != 1 || got[0]["title"] != "Approval request: approved" {
		t.Fatalf("requester's approval.decided: %v", got)
	}
	// The audit log names the requester as the one who created it.
	if n := h.count(`SELECT count(*) FROM audit_logs WHERE action = 'template.create' AND actor_id = $1`, managerID); n != 1 {
		t.Fatalf("audit entries as the requester: %d", n)
	}
	// Deciding again conflicts.
	h.expect(h.do(call{method: "POST", path: "/api/v1/approvals/" + id + "/decision", token: owner, body: map[string]any{"approve": false}}), 409, "CONFLICT")
}

func TestRejectedShowsReason(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	manager, _ := h.invite(owner, "manager@example.com", "manager")
	r := h.do(call{method: "POST", path: "/api/v1/templates", token: manager, body: templateBody(h, owner, "order_update")})
	h.expect(r, 202, "")
	id := r.data()["id"].(string)
	h.expect(h.do(call{method: "POST", path: "/api/v1/approvals/" + id + "/decision", token: owner,
		body: map[string]any{"approve": false, "reason": "Wrong category"}}), 200, "")
	g := h.do(call{method: "GET", path: "/api/v1/approvals/" + id, token: manager})
	h.expect(g, 200, "")
	if g.data()["status"] != "rejected" || g.data()["reason"] != "Wrong category" {
		t.Fatalf("requester sees: %s", g.raw)
	}
	if n := len(h.meta.CreatedTemplates()); n != 0 {
		t.Fatalf("%d templates sent to Meta", n)
	}
}

func TestAlwaysAllowRoleSkips(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	manager, _ := h.invite(owner, "manager@example.com", "manager")
	p := h.do(call{method: "POST", path: "/api/v1/approval-policies", token: owner,
		body: map[string]any{"action_type": "template.create", "role_key": "manager"}})
	h.expect(p, 201, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: manager, body: templateBody(h, owner, "order_update")}), 201, "")
	if n := len(h.meta.CreatedTemplates()); n != 1 {
		t.Fatalf("%d templates sent to Meta", n)
	}
	l := h.do(call{method: "GET", path: "/api/v1/approval-policies", token: owner})
	h.expect(l, 200, "")
	if len(l.list()) != 1 {
		t.Fatalf("policies: %s", l.raw)
	}
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/approval-policies/" + p.data()["id"].(string), token: owner}), 204, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: manager, body: templateBody(h, owner, "order_update2")}), 202, "")
}

func TestAgentCannotCreateTemplates(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: agent, body: templateBody(h, owner, "order_update")}), 403, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/approval-policies", token: agent,
		body: map[string]any{"action_type": "template.create", "role_key": "agent"}}), 403, "")
}

// approval.requested and approval.decided reach a subscribed endpoint.
func TestApprovalWebhooks(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	manager, _ := h.invite(owner, "manager@example.com", "manager")
	h.allowLocalReceivers()
	rc := newHookReceiver(t)
	h.createEndpoint(owner, rc, "approval.requested", "approval.decided")
	r := h.do(call{method: "POST", path: "/api/v1/templates", token: manager, body: templateBody(h, owner, "order_update")})
	h.expect(r, 202, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/approvals/" + r.data()["id"].(string) + "/decision", token: owner,
		body: map[string]any{"approve": false, "reason": "Wrong category"}}), 200, "")
	h.pumpWebhooks()
	if n := len(rc.requests()); n != 2 {
		t.Fatalf("%d deliveries", n)
	}
	if n := h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'approval.decided'
		AND payload -> 'data' ->> 'status' = 'rejected' AND payload -> 'data' ->> 'reason' = 'Wrong category'`); n != 1 {
		t.Fatalf("approval.decided events: %d", n)
	}
}
