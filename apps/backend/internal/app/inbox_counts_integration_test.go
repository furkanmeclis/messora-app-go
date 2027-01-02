//go:build integration

package app

import (
	"fmt"
	"strings"
	"testing"
)

// tabs reads the numbers on the inbox's tabs; -1: left out.
func (h *harness) tabs(token string) (all, mine, unassigned int) {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/conversations/counts", token: token})
	h.expect(r, 200, "")
	n := func(k string) int {
		if v, ok := r.data()[k].(float64); ok {
			return int(v)
		}
		return -1
	}
	return n("all"), n("mine"), n("unassigned")
}

// listedCount is how many conversations the list shows with the query q.
func (h *harness) listedCount(token, q string) int {
	h.t.Helper()
	n, cursor := 0, ""
	for {
		r := h.do(call{method: "GET", path: "/api/v1/conversations?limit=100&" + q + cursor, token: token})
		h.expect(r, 200, "")
		n += len(r.list())
		next, _ := r.body["meta"].(map[string]any)["next_cursor"].(string)
		if next == "" {
			return n
		}
		cursor = "&cursor=" + next
	}
}

// The numbers are those of the list, for every kind of viewer: each
// combination of who has a conversation, its department, routing, status,
// who wrote in it and who may still read it after a transfer.
func TestInboxTabCountsAreTheLists(t *testing.T) {
	h := newHarness(t)
	owner, phone := h.connect()
	seller, sellerID := h.invite(owner, "satis@example.com", "agent")
	_, otherID := h.invite(owner, "destek@example.com", "agent")
	nobodys, _ := h.invite(owner, "yeni@example.com", "agent")
	sales := h.createDepartment(owner, "Satış", "sales")
	support := h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")

	tx, err := h.owner.Begin(h.ctx())
	if err != nil {
		t.Fatal(err)
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := tx.Exec(h.ctx(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	// Campaigns and transfers are only referred to here.
	exec(`SET LOCAL session_replication_role = replica`)
	exec(`CREATE TEMP TABLE made (n int, contact uuid, message uuid, conversation uuid, assignee uuid, department uuid,
		routing text, status text, wrote text, granted text, notification_only bool) ON COMMIT DROP`)
	exec(`INSERT INTO made SELECT row_number() OVER (), uuidv7(), uuidv7(), uuidv7(), x.* FROM (
		SELECT a, d, r, s, w, g, o FROM unnest(ARRAY[NULL, $1, $2]::uuid[]) a, unnest(ARRAY[NULL, $3, $4]::uuid[]) d,
			unnest(ARRAY['none', 'pending']) r, unnest(ARRAY['open', 'closed']) s, unnest(ARRAY['customer', 'team', 'campaign']) w,
			unnest(ARRAY['none', 'member', 'department', 'both', 'revoked']) g, unnest(ARRAY[false, true]) o
		WHERE (r = 'none' OR g IN ('none', 'both')) AND (s = 'open' OR (r = 'none' AND g = 'none')) AND (NOT o OR (r = 'none' AND g = 'none' AND w = 'customer' AND s = 'open'))) x`,
		sellerID, otherID, sales, support)
	exec(`INSERT INTO phone_numbers (id, account_id, phone_number_id, tenant_id, notification_only)
		SELECT uuidv7(), account_id, '999000111', tenant_id, true FROM phone_numbers WHERE id = $1`, phone)
	exec(`INSERT INTO contacts (id, phone_e164, tenant_id) SELECT contact, '+90555' || lpad(n::text, 7, '0'), $1 FROM made`, h.tenantID)
	exec(`INSERT INTO messages (id, phone_number_id, contact_id, direction, type, body, status, campaign_id, tenant_id)
		SELECT message, p.id, contact, CASE wrote WHEN 'customer' THEN 'inbound' ELSE 'outbound' END, 'text', 'Merhaba', 'sent',
			CASE wrote WHEN 'campaign' THEN uuidv7() END, p.tenant_id FROM made JOIN phone_numbers p ON p.notification_only = made.notification_only`)
	exec(`INSERT INTO conversations (id, contact_id, phone_number_id, status, assignee_id, department_id, routing_state, last_message_id, last_inbound_at, tenant_id)
		SELECT conversation, contact, p.id, made.status, assignee, department, routing, message, CASE wrote WHEN 'customer' THEN now() END, p.tenant_id
		FROM made JOIN phone_numbers p ON p.notification_only = made.notification_only`)
	exec(`INSERT INTO conversation_access_grants (tenant_id, conversation_id, user_id, transfer_id, revoked_at)
		SELECT $1, conversation, $2::uuid, uuidv7(), CASE granted WHEN 'revoked' THEN now() END FROM made WHERE granted IN ('member', 'both', 'revoked')`, h.tenantID, sellerID)
	exec(`INSERT INTO conversation_access_grants (tenant_id, conversation_id, department_id, transfer_id)
		SELECT $1, conversation, $2::uuid, uuidv7() FROM made WHERE granted IN ('department', 'both')`, h.tenantID, sales)
	if err := tx.Commit(h.ctx()); err != nil {
		t.Fatal(err)
	}

	check := func(mode string) {
		t.Helper()
		for who, token := range map[string]string{"owner": owner, "seller": seller, "no department": nobodys,
			"key": h.apiKey(owner, "conversations.read"), "key for all": h.apiKey(owner, "conversations.read_all")} {
			wantAll, wantUnassigned := h.listedCount(token, "status=open"), h.listedCount(token, "status=open&assignee=unassigned")
			wantMine := 0
			if !strings.HasPrefix(who, "key") {
				wantMine = h.listedCount(token, "status=open&assignee=me")
			}
			all, mine, unassigned := h.tabs(token)
			if all != min(wantAll, 100) || mine != min(wantMine, 100) || unassigned != min(wantUnassigned, 100) {
				t.Errorf("%s, %s: all %d, mine %d, unassigned %d; the list has %d, %d, %d", mode, who, all, mine, unassigned, wantAll, wantMine, wantUnassigned)
			}
			t.Logf("%s, %s: %d, %d, %d", mode, who, wantAll, wantMine, wantUnassigned)
			if who == "seller" && (mine <= 0 || unassigned <= 0 || all <= mine) {
				t.Errorf("%s: the seller's numbers show nothing: %d, %d, %d", mode, all, mine, unassigned)
			}
		}
	}
	check("one team")
	h.enterDepartmentsMode(owner)
	check("departments")
}

// Counting stops at 100, and each tab reads the index of open
// conversations, not the inbox.
func TestInboxTabCountsStopAndUseTheIndex(t *testing.T) {
	h := newHarness(t)
	owner, phone := h.connect()
	h.ownerExec(`WITH c AS (INSERT INTO contacts (phone_e164, tenant_id) SELECT '+90555' || lpad(n::text, 7, '0'), $1 FROM generate_series(1, 120) n RETURNING id)
		INSERT INTO conversations (contact_id, phone_number_id, last_inbound_at, tenant_id) SELECT id, $2, now(), $1 FROM c`, h.tenantID, phone)
	if all, mine, unassigned := h.tabs(owner); all != 100 || mine != 0 || unassigned != 100 {
		t.Fatalf("all %d, mine %d, unassigned %d", all, mine, unassigned)
	}
	tx, err := h.owner.Begin(h.ctx())
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(h.ctx()) }()
	if _, err := tx.Exec(h.ctx(), `SET LOCAL enable_seqscan = off`); err != nil {
		t.Fatal(err)
	}
	for _, who := range []string{"IS NULL", "= uuidv7()"} {
		rows, err := tx.Query(h.ctx(), fmt.Sprintf(`EXPLAIN SELECT 1 FROM conversations
			WHERE tenant_id = '%s' AND status = 'open' AND assignee_id %s AND last_inbound_at IS NOT NULL LIMIT 100`, h.tenantID, who))
		if err != nil {
			t.Fatal(err)
		}
		var plan []string
		for rows.Next() {
			var line string
			if err := rows.Scan(&line); err != nil {
				t.Fatal(err)
			}
			plan = append(plan, line)
		}
		rows.Close()
		if out := strings.Join(plan, "\n"); !strings.Contains(out, "conversations_open_assignee_idx") {
			t.Fatalf("plan:\n%s", out)
		}
	}
}
