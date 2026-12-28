//go:build integration

package app

import (
	"context"
	"fmt"
	"math/rand/v2"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
)

const readManyPath = "/api/v1/conversations/read"

func (h *harness) readMany(token string, body map[string]any) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: readManyPath, token: token, body: body})
}

// readCount marks conversations read and returns how many.
func (h *harness) readCount(token string, body map[string]any) int {
	h.t.Helper()
	r := h.readMany(token, body)
	h.expect(r, 200, "")
	return int(r.data()["count"].(float64))
}

// unreadIDs are the unread conversations as the owner sees them.
func (h *harness) unreadIDs(owner string) []string {
	h.t.Helper()
	out := ids(h.conversations(owner, "?unread=true&limit=100"))
	slices.Sort(out)
	return out
}

func sorted(ids ...string) []string {
	slices.Sort(ids)
	return ids
}

// Chosen conversations are read in one request: only those the member sees,
// with an event each, one audit entry, their notifications, and no receipt
// to any customer.
func TestBulkReadChosen(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	_, veliID := h.invite(owner, "veli@example.com", "agent")
	for i := 1; i <= 4; i++ {
		h.inbound(fmt.Sprintf("90555000000%d", i), fmt.Sprintf("wamid.b%d", i), "Merhaba", time.Now().Add(-time.Duration(i)*time.Minute))
	}
	pool, mine, foreign, other := h.conversationOf("905550000001"), h.conversationOf("905550000002"), h.conversationOf("905550000003"), h.conversationOf("905550000004")
	for conv, who := range map[string]string{mine: aliID, foreign: veliID} {
		h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner, body: map[string]any{"assignee_id": who}}), 200, "")
	}
	h.notifyPump()
	all := sorted(pool, mine, foreign, other)
	if _, n := h.notifications(ali, ""); n == 0 {
		t.Fatal("Ali has no notification to read")
	}

	// Counting changes nothing; what Ali may not see does not count, and is
	// no error that would tell him it exists.
	choice := map[string]any{"conversation_ids": []string{pool, mine, foreign, uuid.Must(uuid.NewV7()).String()}, "dry_run": true}
	if n := h.readCount(ali, choice); n != 2 {
		t.Fatalf("dry run: %d", n)
	}
	if got := h.unreadIDs(owner); !slices.Equal(got, all) {
		t.Fatalf("after the dry run %v", got)
	}
	h.exec("DELETE FROM outbox_events")
	delete(choice, "dry_run")
	if n := h.readCount(ali, choice); n != 2 {
		t.Fatalf("read %d", n)
	}
	if got := h.unreadIDs(owner); !slices.Equal(got, sorted(foreign, other)) {
		t.Fatalf("unread %v", got)
	}
	for _, id := range []string{pool, mine} {
		if n := h.outboxCount("rt:inbox:all", id); n != 1 {
			t.Fatalf("%d events for %s", n, id)
		}
	}
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'conversation.bulk_read'`)
	h.want(0, `SELECT count(*) FROM outbox_events WHERE topic LIKE '%'||$1`, messaging.TypeMarkRead)
	h.drain()
	if got := h.meta.MarkReads(); len(got) != 0 {
		t.Fatalf("receipts %v", got)
	}
	if _, n := h.notifications(ali, "?unread=true"); n != 0 {
		t.Fatalf("Ali still has %v unread notifications", n)
	}
	// Again: nothing left, no second audit entry.
	if n := h.readCount(ali, choice); n != 0 {
		t.Fatalf("second time %d", n)
	}
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'conversation.bulk_read'`)

	// Exactly one way to choose; an API key reads nothing for the team.
	h.expect(h.readMany(owner, map[string]any{}), 422, "VALIDATION_ERROR")
	h.expect(h.readMany(owner, map[string]any{"conversation_ids": []string{other}, "filter": map[string]any{}}), 422, "VALIDATION_ERROR")
	h.expect(h.readMany(owner, map[string]any{"filter": map[string]any{"assignee": "someone"}}), 422, "VALIDATION_ERROR")
	h.expect(h.readMany("", map[string]any{"filter": map[string]any{}}), 401, "")
}

// "All that match" follows the filters of the list, and leaves alone what
// arrived after the member saw the number.
func TestBulkReadMatchingFilter(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	for i := 1; i <= 5; i++ {
		h.inbound(fmt.Sprintf("90555000000%d", i), fmt.Sprintf("wamid.f%d", i), "Merhaba", time.Now().Add(-time.Duration(i)*time.Minute))
	}
	c := func(i int) string { return h.conversationOf(fmt.Sprintf("90555000000%d", i)) }
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + c(1) + "/assignment", token: owner, body: map[string]any{"assignee_id": aliID}}), 200, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + c(2) + "/close", token: owner}), 200, "")
	h.ownerExec(`UPDATE conversations SET waiting_since = NULL WHERE id = $1`, c(3))
	h.ownerExec(`UPDATE conversations SET last_inbound_at = now() - interval '2 days' WHERE id = $1`, c(4))

	// Whatever the filter, the number is that of the unread list.
	for _, f := range []struct {
		body map[string]any
		q    string
	}{
		{map[string]any{}, ""},
		{map[string]any{"status": "open"}, "status=open"},
		{map[string]any{"status": "closed"}, "status=closed"},
		{map[string]any{"assignee": "me"}, "assignee=me"},
		{map[string]any{"assignee": "unassigned"}, "assignee=unassigned"},
		{map[string]any{"assignee": aliID}, "assignee=" + aliID},
		{map[string]any{"waiting": true}, "waiting=true"},
		{map[string]any{"overdue": true}, "overdue=true"},
		{map[string]any{"q": "Customer 03"}, "q=Customer+03"},
		{map[string]any{"q": "0555 000 00 05"}, "q=0555+000+00+05"},
		{map[string]any{"window": "closed"}, "window=closed"},
		{map[string]any{"window": "open"}, "window=open"},
		{map[string]any{"ai": "ai"}, "ai=ai"},
	} {
		for who, token := range map[string]string{"owner": owner, "agent": ali} {
			want := len(h.conversations(token, "?unread=true&limit=100&"+f.q))
			if got := h.readCount(token, map[string]any{"filter": f.body, "dry_run": true}); got != want {
				t.Errorf("%s, %v: %d, the list has %d", who, f.body, got, want)
			}
		}
	}

	r := h.readMany(ali, map[string]any{"filter": map[string]any{"status": "open"}, "dry_run": true})
	h.expect(r, 200, "")
	if r.data()["count"] != float64(4) {
		t.Fatalf("dry run %s", r.raw)
	}
	h.inbound("905550000003", "wamid.late", "Bir şey daha", time.Now())
	if n := h.readCount(ali, map[string]any{"filter": map[string]any{"status": "open"}, "as_of": r.data()["as_of"]}); n != 3 {
		t.Fatalf("read %d, want 3", n)
	}
	if got := h.unreadIDs(owner); !slices.Equal(got, sorted(c(2), c(3))) {
		t.Fatalf("unread %v", got)
	}
}

// Departments mode: a member reads in bulk what their department has, not
// another department's, nor what they only read after a transfer.
func TestBulkReadDepartments(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	seller, sellerID := h.invite(owner, "satis@example.com", "agent")
	sales, support := h.createDepartment(owner, "Satış", "sales"), h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	for i := 1; i <= 3; i++ {
		h.inbound(fmt.Sprintf("90555000000%d", i), fmt.Sprintf("wamid.d%d", i), "Merhaba", time.Now())
	}
	own, foreign, granted := h.conversationOf("905550000001"), h.conversationOf("905550000002"), h.conversationOf("905550000003")
	h.placeIn(own, sales)
	h.placeIn(foreign, support)
	h.placeIn(granted, support)
	h.enterDepartmentsMode(owner)
	var transfer uuid.UUID
	if err := h.owner.QueryRow(h.ctx(), `INSERT INTO conversation_transfers (tenant_id, conversation_id, contact_id, kind, from_department_id, to_department_id,
		actor_type, actor_id, result) SELECT tenant_id, id, contact_id, 'transfer', $2, $3, 'user', $4, 'done' FROM conversations WHERE id = $1 RETURNING id`,
		granted, sales, support, sellerID).Scan(&transfer); err != nil {
		t.Fatal(err)
	}
	h.ownerExec(`INSERT INTO conversation_access_grants (tenant_id, conversation_id, user_id, transfer_id)
		SELECT tenant_id, id, $2, $3 FROM conversations WHERE id = $1`, granted, sellerID, transfer)
	if got := ids(h.conversations(seller, "")); len(got) != 2 {
		t.Fatalf("the seller sees %v", got)
	}

	// The list for some conversations answers with the visible ones only.
	if got := ids(h.conversations(seller, "?ids="+own+","+foreign)); !slices.Equal(got, []string{own}) {
		t.Fatalf("ids: %v", got)
	}
	if n := h.readCount(seller, map[string]any{"conversation_ids": []string{own, foreign, granted}, "dry_run": true}); n != 1 {
		t.Fatalf("chosen: %d", n)
	}
	if n := h.readCount(seller, map[string]any{"filter": map[string]any{}}); n != 1 {
		t.Fatalf("all: %d", n)
	}
	if got := h.unreadIDs(owner); !slices.Equal(got, sorted(foreign, granted)) {
		t.Fatalf("unread %v", got)
	}
}

// Many conversations are announced once per channel, not one by one.
func TestBulkReadAnnouncesManyOnce(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.inbound(testCustomer, "wamid.m1", "Merhaba", time.Now())
	h.ownerExec(`WITH src AS (SELECT * FROM conversations WHERE id = $1), c AS (
			INSERT INTO contacts (tenant_id, phone_e164, name) SELECT src.tenant_id, '+90555' || lpad(n::text, 7, '0'), 'Customer ' || n
			FROM src, generate_series(1, 250) n RETURNING id, tenant_id)
		INSERT INTO conversations (tenant_id, contact_id, phone_number_id, last_message_at, last_inbound_at, unread_count)
		SELECT c.tenant_id, c.id, src.phone_number_id, now(), now(), 1 FROM c, src`, h.conversationOf(testCustomer))
	h.exec("DELETE FROM outbox_events")
	if n := h.readCount(owner, map[string]any{"filter": map[string]any{}}); n != 251 {
		t.Fatalf("read %d", n)
	}
	if got := h.unreadIDs(owner); len(got) != 0 {
		t.Fatalf("unread %v", got)
	}
	h.want(1, `SELECT count(*) FROM outbox_events WHERE topic = 'rt:inbox:all'`)
	h.want(1, `SELECT count(*) FROM outbox_events WHERE topic = 'rt:inbox:unassigned' AND NOT payload ? 'conversation_id'`)
	h.want(0, `SELECT count(*) FROM outbox_events WHERE topic LIKE 'rt:conversation:%'`)
}

// ids narrows the list to some conversations, still under its filters.
func TestListConversationsByID(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.inbound("905550000001", "wamid.i1", "one", time.Now().Add(-time.Minute))
	h.inbound("905550000002", "wamid.i2", "two", time.Now())
	h.inbound("905550000003", "wamid.i3", "three", time.Now())
	a, b := h.conversationOf("905550000001"), h.conversationOf("905550000002")
	if got := ids(h.conversations(owner, "?ids="+a+","+b)); !slices.Equal(got, []string{b, a}) {
		t.Fatalf("ids %v", got)
	}
	if got := ids(h.conversations(owner, "?waiting=true&ids="+a+","+b)); !slices.Equal(got, []string{a, b}) {
		t.Fatalf("waiting %v", got)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + a + "/close", token: owner}), 200, "")
	if got := ids(h.conversations(owner, "?status=open&ids="+a+","+b)); !slices.Equal(got, []string{b}) {
		t.Fatalf("open %v", got)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/conversations?ids=x", token: owner}), 422, "")
}

// Bulk reads while webhooks bring messages of the same customers, several at
// once and in any order: nobody runs into a deadlock, every read answers and
// every message is there.
func TestBulkReadWhileMessagesArrive(t *testing.T) {
	const people, rounds = 40, 60
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	customers := make([]sentMsg, people)
	for i := range customers {
		phone := fmt.Sprintf("9055500%05d", i*10)
		h.inbound(phone, "wamid.first."+phone, "Merhaba", time.Now())
		customers[i] = sentMsg{phone: "+" + phone}
	}
	// Of one member: their notifications are written and read, too.
	h.ownerExec("UPDATE conversations SET assignee_id = $1", aliID)

	// Tried again in place, so the server's own count is what tells.
	deadlocks := func() (n int64) {
		t.Helper()
		if err := h.owner.QueryRow(h.ctx(), "SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()").Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	before := deadlocks()
	ctx, cancel := context.WithTimeout(h.ctx(), 2*time.Minute)
	defer cancel()
	var arriving, reading sync.WaitGroup
	for w := range 4 {
		arriving.Go(func() {
			for r := range rounds {
				some := make([]sentMsg, 8)
				for i, c := range rand.Perm(people)[:len(some)] {
					some[i] = sentMsg{id: fmt.Sprintf("%d.%d.%d", w, r, i), phone: customers[c].phone}
				}
				var event uuid.UUID
				if err := h.pool.QueryRow(ctx, `INSERT INTO webhook_events (payload_sha256, body) VALUES (sha256(convert_to(gen_random_uuid()::text, 'UTF8')), $1)
					RETURNING id`, eventsOf("", 0, nil, some)).Scan(&event); err != nil {
					t.Error(err)
					return
				}
				if err := h.svc.messaging.ProcessWebhook(ctx, event, 0, 100); err != nil {
					t.Errorf("webhook: %v", err)
				}
			}
		})
	}
	stop := make(chan struct{})
	var read atomic.Int64
	for range 3 {
		reading.Go(func() {
			for {
				select {
				case <-stop:
					return
				case <-time.After(150 * time.Millisecond): // under the request limit
				}
				r := h.readMany(ali, map[string]any{"filter": map[string]any{}})
				if r.status != 200 {
					t.Errorf("bulk read: %d %s", r.status, r.raw)
					return
				}
				read.Add(int64(r.data()["count"].(float64)))
			}
		})
	}
	arriving.Wait()
	close(stop)
	reading.Wait()
	if read.Load() < people {
		t.Errorf("only %d read", read.Load())
	}
	// A connection reports its count at most ten seconds after its last use.
	time.Sleep(11 * time.Second)
	if n := deadlocks() - before; n != 0 {
		t.Errorf("%d deadlocks", n)
	}
	h.want(people+4*rounds*8, "SELECT count(*) FROM messages WHERE direction = 'inbound'")
	h.want(0, "SELECT count(*) FROM conversations WHERE unread_count < 0")
	h.readCount(ali, map[string]any{"filter": map[string]any{}})
	h.want(0, "SELECT count(*) FROM conversations WHERE unread_count <> 0")
}
