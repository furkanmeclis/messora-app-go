//go:build integration

package app

import (
	"fmt"
	"strings"
	"testing"
	"time"
)

// unread reads the menu's count of conversations with unread messages.
func (h *harness) unread(token string) (int, []any) {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/conversations/unread-count", token: token})
	h.expect(r, 200, "")
	return int(r.data()["unread"].(float64)), r.data()["department_ids"].([]any)
}

// The menu counts what the member's inbox shows: their own conversations
// and those of nobody, in Departments mode those of their departments;
// closed and read ones not at all.
func TestUnreadConversationCount(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	seller, sellerID := h.invite(owner, "satis@example.com", "agent")
	_, otherID := h.invite(owner, "destek@example.com", "agent")
	now := time.Now()
	conv := make([]string, 4)
	for i := range conv {
		from := fmt.Sprintf("90532111002%d", i)
		h.inbound(from, fmt.Sprintf("wamid.un%d", i), "Merhaba", now)
		conv[i] = h.conversationOf(from)
	}
	check := func(what string, wantOwner, wantSeller int) {
		t.Helper()
		if n, _ := h.unread(owner); n != wantOwner {
			t.Fatalf("%s: owner %d, want %d", what, n, wantOwner)
		}
		if n, _ := h.unread(seller); n != wantSeller {
			t.Fatalf("%s: seller %d, want %d", what, n, wantSeller)
		}
		// The same rows as the filtered list (what the app's badge counts).
		for token, want := range map[string]int{owner: wantOwner, seller: wantSeller} {
			r := h.do(call{method: "GET", path: "/api/v1/conversations?status=open&unread=true", token: token})
			h.expect(r, 200, "")
			if len(r.list()) != want {
				t.Fatalf("%s: the list has %d, want %d", what, len(r.list()), want)
			}
		}
	}
	check("nobody's", 4, 4)

	h.ownerExec(`UPDATE conversations SET assignee_id = $2 WHERE id = $1`, conv[0], sellerID)
	h.ownerExec(`UPDATE conversations SET assignee_id = $2 WHERE id = $1`, conv[1], otherID)
	check("assigned", 4, 3)

	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv[2] + "/read", token: seller}), 200, "")
	check("read", 3, 2)
	h.ownerExec(`UPDATE conversations SET status = 'closed' WHERE id = $1`, conv[0])
	check("closed", 2, 1)
	h.ownerExec(`UPDATE conversations SET status = 'open' WHERE id = $1`, conv[0])

	// Departments mode: the other department's conversation is not counted,
	// and the member's channels are named.
	sales := h.createDepartment(owner, "Satış", "sales")
	support := h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	h.placeIn(conv[1], sales)
	h.placeIn(conv[3], support)
	h.enterDepartmentsMode(owner)
	check("departments", 3, 2)
	if _, ids := h.unread(seller); len(ids) != 1 || ids[0] != sales {
		t.Fatalf("seller's departments: %v", ids)
	}
	if _, ids := h.unread(owner); len(ids) != 0 {
		t.Fatalf("the owner sees all, departments: %v", ids)
	}
}

// The count reads the index of unread conversations, not the inbox.
func TestUnreadConversationCountUsesItsIndex(t *testing.T) {
	h := newHarness(t)
	h.connect()
	rows, err := h.owner.Query(h.ctx(), `EXPLAIN SELECT count(*) FROM (SELECT 1 FROM conversations c
		WHERE c.tenant_id = (SELECT id FROM tenants LIMIT 1) AND c.status = 'open' AND c.unread_count > 0 LIMIT 100) x`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var plan []string
	for rows.Next() {
		var line string
		if err := rows.Scan(&line); err != nil {
			t.Fatal(err)
		}
		plan = append(plan, line)
	}
	if out := strings.Join(plan, "\n"); !strings.Contains(out, "conversations_unread_idx") {
		t.Fatalf("plan:\n%s", out)
	}
}
