//go:build integration

package app

import (
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"
)

// enterDepartmentsMode finishes the setup: Departments mode starts.
func (h *harness) enterDepartmentsMode(owner string) {
	h.t.Helper()
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/departments/settings", token: owner, body: map[string]any{"setup_completed": true}}), 200, "")
}

// placeIn puts a conversation in a department as routing would.
func (h *harness) placeIn(conv, department string) {
	h.t.Helper()
	h.ownerExec(`UPDATE conversations SET department_id = $2, routing_state = 'placed', routing_reason = 'manual' WHERE id = $1`, conv, department)
}

// A member of Sales gets nothing of a Support conversation on any surface
// (departments spec, review focus 1): the list, the conversation, realtime
// sync and subscriptions, search, MCP, and mentions; after a transfer the
// transferrer keeps read-only access.
func TestDepartmentIsolationAcrossSurfaces(t *testing.T) {
	h := newHarness(t)
	h.withSearch()
	owner, _ := h.connect()
	seller, sellerID := h.invite(owner, "satis@example.com", "agent")
	sales := h.createDepartment(owner, "Satış", "sales")
	support := h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	h.inbound("905321110011", "wamid.iso1", "Kargo durumu nedir", time.Now().Add(-time.Minute))
	h.inbound("905321110022", "wamid.iso2", "Kargo ne zaman gelir", time.Now())
	x, y := h.conversationOf("905321110011"), h.conversationOf("905321110022")
	h.placeIn(x, support)
	h.placeIn(y, sales)
	h.enterDepartmentsMode(owner)

	// List and the conversation itself.
	r := h.do(call{method: "GET", path: "/api/v1/conversations", token: seller})
	h.expect(r, 200, "")
	var ids []string
	for _, c := range r.list() {
		ids = append(ids, c.(map[string]any)["id"].(string))
	}
	if slices.Contains(ids, x) || !slices.Contains(ids, y) {
		t.Fatalf("list: %v (x %s, y %s)", ids, x, y)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/conversations/" + x, token: seller}), 404, "NOT_FOUND")
	h.expect(h.do(call{method: "GET", path: "/api/v1/conversations/" + x + "/messages", token: seller}), 404, "NOT_FOUND")
	r = h.do(call{method: "GET", path: "/api/v1/conversations/" + y, token: seller})
	h.expect(r, 200, "")
	if r.data()["access"] != "full" || r.data()["department"].(map[string]any)["code"] != "sales" {
		t.Fatalf("own department: %s", r.raw)
	}

	// Realtime: the other department's channel, the conversation's channel
	// and the unassigned pool are refused.
	since := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)
	h.expect(h.do(call{method: "GET", path: "/api/v1/realtime/sync?channel=" + h.wire("inbox:department:"+support) + "&since=" + since, token: seller}),
		403, "CHANNEL_FORBIDDEN")
	h.expect(h.do(call{method: "GET", path: "/api/v1/realtime/sync?channel=" + h.wire("inbox:department:"+sales) + "&since=" + since, token: seller}), 200, "")
	sub := func(channel string) resp {
		return h.do(call{method: "POST", path: "/api/v1/realtime/subscription-token", token: seller, body: map[string]any{"channel": h.wire(channel)}})
	}
	h.expect(sub("conversation:"+x), 403, "CHANNEL_FORBIDDEN")
	h.expect(sub("inbox:department:"+support), 403, "CHANNEL_FORBIDDEN")
	h.expect(sub("inbox:unassigned"), 403, "CHANNEL_FORBIDDEN")
	h.expect(sub("conversation:"+y), 200, "")
	h.expect(sub("inbox:department:"+sales), 200, "")

	// Search.
	h.indexPending()
	d := h.search(seller, "kargo")
	if hasHit(d, "conversations:Customer 11") || hasHit(d, "messages:Customer 11") || !hasHit(d, "messages:Customer 22") {
		t.Fatalf("search: %v", hitTitles(d))
	}
	if d := h.search(owner, "kargo"); !hasHit(d, "messages:Customer 11") {
		t.Fatalf("owner search: %v", hitTitles(d))
	}

	// MCP, as the member through a connected app.
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	tok := h.mcpConnect(seller, h.mcpClient("Claude", redirect), redirect, "")["access_token"].(string)
	s := h.mcpSession(tok)
	out, isErr := callTool(t, s, "list_conversations", map[string]any{})
	if isErr {
		t.Fatalf("list_conversations: %v", out)
	}
	var mcpIDs []string
	for _, c := range out["data"].([]any) {
		mcpIDs = append(mcpIDs, c.(map[string]any)["id"].(string))
	}
	if slices.Contains(mcpIDs, x) || !slices.Contains(mcpIDs, y) {
		t.Fatalf("MCP list: %v", mcpIDs)
	}
	if bad, isErr := callTool(t, s, "read_conversation", map[string]any{"conversationId": x}); !isErr || bad["error"].(map[string]any)["code"] != "NOT_FOUND" {
		t.Fatalf("MCP read: %v", bad)
	}

	// A mention on X does not reach the member; on Y it does.
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + x + "/notes", token: owner, body: map[string]any{"body": "@satis bakar mısın?"}}), 201, "")
	h.notifyPump()
	mentions := func() int {
		n := 0
		items, _ := h.notifications(seller, "")
		for _, it := range items {
			if it["kind"] == "note.mention" {
				n++
			}
		}
		return n
	}
	if n := mentions(); n != 0 {
		t.Fatalf("mention on another department's conversation: %d", n)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + y + "/notes", token: owner, body: map[string]any{"body": "@satis bakar mısın?"}}), 201, "")
	h.notifyPump()
	if n := mentions(); n != 1 {
		t.Fatalf("mention on own department's conversation: %d", n)
	}
	if ok, err := h.svc.inbox.CanUserRead(h.ctx(), uuid.MustParse(sellerID), uuid.MustParse(x)); err != nil || ok {
		t.Fatalf("push check for X: %v %v", ok, err)
	}

	// The member transfers Y to Support (policy transferrer): read-only.
	var transfer uuid.UUID
	if err := h.owner.QueryRow(h.ctx(), `INSERT INTO conversation_transfers (tenant_id, conversation_id, contact_id, kind, from_department_id, to_department_id,
		actor_type, actor_id, result) SELECT tenant_id, id, contact_id, 'transfer', $2, $3, 'user', $4, 'done' FROM conversations WHERE id = $1 RETURNING id`,
		y, sales, support, sellerID).Scan(&transfer); err != nil {
		t.Fatal(err)
	}
	h.ownerExec(`INSERT INTO conversation_access_grants (tenant_id, conversation_id, user_id, transfer_id)
		SELECT tenant_id, id, $2, $3 FROM conversations WHERE id = $1`, y, sellerID, transfer)
	h.placeIn(y, support)
	r = h.do(call{method: "GET", path: "/api/v1/conversations/" + y, token: seller})
	h.expect(r, 200, "")
	if r.data()["access"] != "read_only" {
		t.Fatalf("after transfer: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + y + "/messages", token: seller,
		body: map[string]any{"type": "text", "text": map[string]any{"body": "Merhaba"}}}), 403, "CONVERSATION_READ_ONLY")
	h.indexPending()
	if d := h.search(seller, "kargo"); !hasHit(d, "messages:Customer 22") {
		t.Fatalf("read-only conversation stays searchable: %v", hitTitles(d))
	}
}
