//go:build integration

package app

import "testing"

func (h *harness) quickReply(token string, body map[string]any, status int, code string) resp {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/quick-replies", token: token, body: body})
	h.expect(r, status, code)
	return r
}

func TestQuickReplyCRUD(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "agent@example.com", "agent")

	r := h.quickReply(owner, map[string]any{"shortcut": "/Hours", "body": "Merhaba {{contact.name}}, 09:00-18:00."}, 201, "")
	id := r.data()["id"].(string)
	if r.data()["shortcut"] != "hours" || r.data()["title"] != "hours" || r.data()["media_asset_id"] != nil {
		t.Fatalf("created: %s", r.raw)
	}

	// Agents read and use them.
	l := h.do(call{method: "GET", path: "/api/v1/quick-replies", token: agent})
	h.expect(l, 200, "")
	if len(l.list()) != 1 || l.list()[0].(map[string]any)["id"] != id {
		t.Fatalf("list: %s", l.raw)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/quick-replies/" + id, token: agent}), 200, "")

	r = h.do(call{method: "PATCH", path: "/api/v1/quick-replies/" + id, token: owner, body: map[string]any{"title": "Opening hours", "body": "Updated"}})
	h.expect(r, 200, "")
	if r.data()["title"] != "Opening hours" || r.data()["body"] != "Updated" || r.data()["shortcut"] != "hours" {
		t.Fatalf("updated: %s", r.raw)
	}
	if n := h.count("SELECT count(*) FROM audit_logs WHERE entity_id = $1 AND action LIKE 'quick_reply.%'", id); n != 2 {
		t.Fatalf("%d audit entries, want create + update", n)
	}

	h.expect(h.do(call{method: "DELETE", path: "/api/v1/quick-replies/" + id, token: owner}), 204, "")
	h.expect(h.do(call{method: "GET", path: "/api/v1/quick-replies/" + id, token: owner}), 404, "NOT_FOUND")
	if l := h.do(call{method: "GET", path: "/api/v1/quick-replies", token: owner}); len(l.list()) != 0 {
		t.Fatalf("list after delete: %s", l.raw)
	}
	h.quickReply(owner, map[string]any{"shortcut": "", "body": "x"}, 422, "")
	h.quickReply(owner, map[string]any{"shortcut": "typo", "body": "Merhaba {{first_name}}"}, 422, "")
}

func TestQuickReplyShortcutUniqueCaseInsensitive(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.quickReply(owner, map[string]any{"shortcut": "Hello", "body": "one"}, 201, "")
	h.quickReply(owner, map[string]any{"shortcut": "hELLO", "body": "two"}, 409, "QUICK_REPLY_SHORTCUT_TAKEN")
	other := h.quickReply(owner, map[string]any{"shortcut": "bye", "body": "three"}, 201, "")
	// Renaming onto a taken shortcut collides too.
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/quick-replies/" + other.data()["id"].(string), token: owner,
		body: map[string]any{"shortcut": "HELLO"}}), 409, "QUICK_REPLY_SHORTCUT_TAKEN")
}

func TestAgentCannotWrite(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	made := h.quickReply(owner, map[string]any{"shortcut": "hi", "body": "hello"}, 201, "")
	id := made.data()["id"].(string)

	h.quickReply(agent, map[string]any{"shortcut": "nope", "body": "x"}, 403, "")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/quick-replies/" + id, token: agent, body: map[string]any{"body": "y"}}), 403, "")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/quick-replies/" + id, token: agent}), 403, "")
	h.expect(h.do(call{method: "GET", path: "/api/v1/quick-replies/" + id, token: agent}), 200, "")
}

func TestQuickRepliesAreTenantScoped(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.quickReply(owner, map[string]any{"shortcut": "mine", "body": "x"}, 201, "")
	other := h.tenant("qrbeta")
	token := other.ownerSession("owner@qrbeta.test", "Beta Owner")
	other.enrolTOTP(token)
	if l := other.do(call{method: "GET", path: "/api/v1/quick-replies", token: token}); len(l.list()) != 0 {
		t.Fatalf("another workspace sees %s", l.raw)
	}
	// The same shortcut is free in the other workspace.
	other.quickReply(token, map[string]any{"shortcut": "mine", "body": "y"}, 201, "")
}
