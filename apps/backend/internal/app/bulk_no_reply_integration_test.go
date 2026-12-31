//go:build integration

package app

import (
	"fmt"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
)

const noReplyManyPath = "/api/v1/conversations/no-reply-needed"

func (h *harness) noReplyMany(token string, body map[string]any) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: noReplyManyPath, token: token, body: body})
}

// noReplied marks and returns marked, skipped, handed over and the batch.
func (h *harness) noReplied(token string, body map[string]any) (marked, skipped, handed int, batch string) {
	h.t.Helper()
	r := h.noReplyMany(token, body)
	h.expect(r, 200, "")
	d := r.data()
	batch, _ = d["batch_id"].(string)
	return int(d["marked"].(float64)), int(d["skipped"].(float64)), int(d["handed_over"].(float64)), batch
}

func (h *harness) undoNoReply(token, batch string) (restored, skipped int) {
	h.t.Helper()
	r := h.do(call{method: "POST", path: noReplyManyPath + "/" + batch + "/undo", token: token})
	h.expect(r, 200, "")
	return int(r.data()["restored"].(float64)), int(r.data()["skipped"].(float64))
}

// waitingIDs are the waiting conversations as the owner sees them.
func (h *harness) waitingIDs(owner, more string) []string {
	h.t.Helper()
	out := ids(h.conversations(owner, "?waiting=true&limit=100"+more))
	slices.Sort(out)
	return out
}

func (h *harness) wantWaiting(owner string, want ...string) {
	h.t.Helper()
	if got := h.waitingIDs(owner, ""); !slices.Equal(got, sorted(want...)) {
		h.t.Fatalf("waiting: %v, want %v", got, sorted(want...))
	}
}

// waiters are customers who wrote an hour and more ago and wait since.
func (h *harness) waiters(n int) []string {
	h.t.Helper()
	out := make([]string, n)
	for i := range out {
		phone := fmt.Sprintf("9055500000%02d", i+1)
		h.inbound(phone, "wamid.first."+phone, "Merhaba", time.Now().Add(-time.Duration(60+i)*time.Minute))
		out[i] = h.conversationOf(phone)
	}
	return out
}

// escalated leaves a conversation as the AI hands it over.
func (h *harness) escalated(conv string) {
	h.t.Helper()
	h.ownerExec(`WITH h AS (INSERT INTO conversation_handoffs (tenant_id, conversation_id, from_type, to_type, actor_type, reason)
			SELECT tenant_id, id, 'ai', 'pool', 'ai', 'customer_request' FROM conversations WHERE id = $1 RETURNING id)
		UPDATE conversations SET owner_type = 'human', pending_handoff_id = (SELECT id FROM h) WHERE id = $1`, conv)
}

// decided stores a decision about a message as the recognition does.
func (h *harness) decided(wamid, verdict string) {
	h.t.Helper()
	h.ownerExec(`INSERT INTO auto_reply_checks (message_id, tenant_id, contact_id, phone_number_id, verdict, decided_by, text_hash)
		SELECT id, tenant_id, contact_id, phone_number_id, $2, 'signals', 'x' FROM messages WHERE wamid = $1
		ON CONFLICT (message_id) DO UPDATE SET verdict = excluded.verdict`, wamid, verdict)
}

func TestBulkNoReplyChosen(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	_, veliID := h.invite(owner, "veli@example.com", "agent")
	c := h.waiters(6)
	pool, mine, foreign, answered, handed, other := c[0], c[1], c[2], c[3], c[4], c[5]
	h.ownerExec("UPDATE conversations SET assignee_id = $2 WHERE id = $1", mine, aliID)
	h.ownerExec("UPDATE conversations SET assignee_id = $2 WHERE id = $1", foreign, veliID)
	h.expect(h.replyAs(owner, answered, "Buyurun"), 202, "")
	h.escalated(handed)
	var since time.Time
	if err := h.owner.QueryRow(h.ctx(), "SELECT waiting_since FROM conversations WHERE id = $1", mine).Scan(&since); err != nil {
		t.Fatal(err)
	}
	h.ownerExec("DELETE FROM outbox_events")

	// Counting changes nothing. What Ali may not see is skipped like any
	// other, and a conversation named twice counts once.
	choice := map[string]any{"conversation_ids": []string{pool, pool, mine, foreign, answered, handed, uuid.NewString()}, "dry_run": true}
	if m, s, w, b := h.noReplied(ali, choice); m != 2 || s != 4 || w != 1 || b != "" {
		t.Fatalf("dry run: %d %d %d %q", m, s, w, b)
	}
	h.wantWaiting(owner, pool, mine, foreign, handed, other)
	delete(choice, "dry_run")
	m, s, w, batch := h.noReplied(ali, choice)
	if m != 2 || s != 4 || w != 1 || batch == "" {
		t.Fatalf("marked: %d %d %d %q", m, s, w, batch)
	}
	h.wantWaiting(owner, foreign, handed, other)
	for _, id := range []string{pool, mine} {
		if n := h.outboxCount("rt:inbox:all", id); n != 1 {
			t.Fatalf("%d events for %s", n, id)
		}
	}
	h.want(2, `SELECT count(*) FROM conversation_activity WHERE kind = 'no_reply_needed' AND actor_type = 'user' AND actor_id = $1`, aliID)
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'conversation.bulk_no_reply' AND (changes->>'marked')::int = 2`)
	// Nothing goes to customers.
	h.want(0, `SELECT count(*) FROM outbox_events WHERE topic LIKE 'task:whatsapp:%' OR topic LIKE 'task:messag%'`)
	// Again: nothing left.
	if m, _, _, b := h.noReplied(ali, choice); m != 0 || b != "" {
		t.Fatalf("second time: %d %q", m, b)
	}
	h.want(1, "SELECT count(*) FROM no_reply_batches")

	// The customer who writes again is back; only the other one is restored,
	// since when they waited.
	h.inbound("905550000001", "wamid.again", "Bir sorum daha var", time.Now())
	h.wantWaiting(owner, pool, foreign, handed, other)
	h.expect(h.do(call{method: "POST", path: noReplyManyPath + "/" + batch + "/undo", token: owner}), 404, "")
	if r, s := h.undoNoReply(ali, batch); r != 1 || s != 1 {
		t.Fatalf("undo: %d %d", r, s)
	}
	h.wantWaiting(owner, pool, mine, foreign, handed, other)
	h.want(1, "SELECT count(*) FROM conversations WHERE id = $1 AND waiting_since = $2 AND no_reply_at IS NULL AND no_reply_from IS NULL", mine, since)
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'conversation.bulk_no_reply_undo'`)
	if r, s := h.undoNoReply(ali, batch); r != 0 || s != 1 {
		t.Fatalf("undo twice: %d %d", r, s)
	}

	// Handed over ones only when asked for.
	if m, _, w, _ := h.noReplied(owner, map[string]any{"conversation_ids": []string{handed}, "include_handed_over": true}); m != 1 || w != 1 {
		t.Fatalf("handed over: %d %d", m, w)
	}
	h.wantWaiting(owner, pool, mine, foreign, other)

	// A mark taken back and set again by hand is no longer the batch's.
	_, _, _, batch = h.noReplied(owner, map[string]any{"conversation_ids": []string{other}})
	for _, on := range []bool{false, true} {
		h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + other + "/no-reply-needed", token: owner, body: map[string]any{"no_reply_needed": on}}), 200, "")
	}
	if r, _ := h.undoNoReply(owner, batch); r != 0 {
		t.Fatalf("undid what somebody did by hand: %d", r)
	}

	many := make([]string, 501)
	for i := range many {
		many[i] = uuid.NewString()
	}
	for _, body := range []map[string]any{{}, {"conversation_ids": []string{other}, "filter": map[string]any{}}, {"conversation_ids": many}} {
		h.expect(h.noReplyMany(owner, body), 422, "VALIDATION_ERROR")
	}
	h.expect(h.noReplyMany("", map[string]any{"filter": map[string]any{}}), 401, "")
	h.expect(h.do(call{method: "POST", path: noReplyManyPath + "/" + uuid.NewString() + "/undo", token: owner}), 404, "")
}

// "All that match" follows the filters of the list, and leaves alone who
// wrote after the member saw the number.
func TestBulkNoReplyMatchingFilter(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	c := h.waiters(6)
	h.ownerExec("UPDATE conversations SET assignee_id = $2 WHERE id = $1", c[0], aliID)
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + c[1] + "/close", token: owner}), 200, "")
	h.escalated(c[5])
	h.decided("wamid.first.905550000004", "automatic")
	h.readCount(owner, map[string]any{"conversation_ids": []string{c[2]}})
	for _, f := range []struct {
		body map[string]any
		q    string
	}{
		{map[string]any{}, ""},
		{map[string]any{"status": "open"}, "&status=open"},
		{map[string]any{"status": "closed"}, "&status=closed"},
		{map[string]any{"assignee": "me"}, "&assignee=me"},
		{map[string]any{"assignee": "unassigned"}, "&assignee=unassigned"},
		{map[string]any{"overdue": true}, "&overdue=true"},
		{map[string]any{"unread": true}, "&unread=true"},
		{map[string]any{"q": "Customer 03"}, "&q=Customer+03"},
		{map[string]any{"ai": "waiting_human"}, "&ai=waiting_human"},
		{map[string]any{"auto_replies": true}, "&auto_replies=true"},
	} {
		for who, token := range map[string]string{"owner": owner, "agent": ali} {
			want := len(h.waitingIDs(token, f.q))
			if got, skipped, _, _ := h.noReplied(token, map[string]any{"filter": f.body, "dry_run": true, "include_handed_over": true}); got != want || skipped != 0 {
				t.Errorf("%s, %v: %d (%d skipped), the list has %d", who, f.body, got, skipped, want)
			}
		}
	}

	r := h.noReplyMany(ali, map[string]any{"filter": map[string]any{"waiting": true}, "dry_run": true})
	h.expect(r, 200, "")
	if d := r.data(); d["marked"] != float64(4) || d["handed_over"] != float64(1) {
		t.Fatalf("dry run %s", r.raw)
	}
	h.inbound("905550000003", "wamid.late", "Bir şey daha", time.Now())
	if m, s, _, _ := h.noReplied(ali, map[string]any{"filter": map[string]any{"waiting": true}, "as_of": r.data()["as_of"]}); m != 3 || s != 2 {
		t.Fatalf("marked %d, skipped %d", m, s)
	}
	h.wantWaiting(owner, c[2], c[5])
}

// Departments mode: not another department's, nor what the member only reads
// after a transfer. The response clock stops and goes on.
func TestBulkNoReplyDepartments(t *testing.T) {
	s := newSLASetup(t)
	h := s.h
	seller, sellerID := h.invite(s.owner, "satis@example.com", "agent")
	sales := h.createDepartment(s.owner, "Satış", "sales")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: s.owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	h.inbound("905550000001", "wamid.d1", "Merhaba", time.Now())
	own := h.conversationOf("905550000001")
	h.placeIn(own, sales)
	if m, skipped, _, _ := h.noReplied(seller, map[string]any{"conversation_ids": []string{own, s.conv}}); m != 1 || skipped != 1 {
		t.Fatalf("marked %d, skipped %d", m, skipped)
	}
	h.wantWaiting(s.owner, s.conv)

	running := `SELECT count(*) FROM sla_clocks WHERE subject_id = $1 AND kind <> 'resolution' AND state = 'running'`
	h.want(1, running, s.conv)
	m, _, _, batch := h.noReplied(s.owner, map[string]any{"filter": map[string]any{}})
	if m != 1 {
		t.Fatalf("marked %d", m)
	}
	h.want(0, running, s.conv)
	if r, _ := h.undoNoReply(s.owner, batch); r != 1 {
		t.Fatalf("restored %d", r)
	}
	h.want(1, running, s.conv)
}

// Many conversations are announced once per channel, not one by one, both
// ways.
func TestBulkNoReplyAnnouncesManyOnce(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.inbound(testCustomer, "wamid.m1", "Merhaba", time.Now())
	h.ownerExec(`WITH src AS (SELECT * FROM conversations WHERE id = $1), c AS (
			INSERT INTO contacts (tenant_id, phone_e164, name) SELECT src.tenant_id, '+90555' || lpad(n::text, 7, '0'), 'Customer ' || n
			FROM src, generate_series(1, 1250) n RETURNING id, tenant_id)
		INSERT INTO conversations (tenant_id, contact_id, phone_number_id, last_message_at, last_inbound_at, waiting_since)
		SELECT c.tenant_id, c.id, src.phone_number_id, now(), now(), now() FROM c, src`, h.conversationOf(testCustomer))
	once := func(what string) {
		t.Helper()
		h.want(1, `SELECT count(*) FROM outbox_events WHERE topic = 'rt:inbox:all'`)
		h.want(1, `SELECT count(*) FROM outbox_events WHERE topic = 'rt:inbox:unassigned' AND NOT payload ? 'conversation_id'`)
		if t.Failed() {
			t.Fatal(what)
		}
	}
	h.exec("DELETE FROM outbox_events")
	m, _, _, batch := h.noReplied(owner, map[string]any{"filter": map[string]any{}})
	if m != 1251 {
		t.Fatalf("marked %d", m)
	}
	once("marked")
	h.wantWaiting(owner)
	h.exec("DELETE FROM outbox_events")
	if r, s := h.undoNoReply(owner, batch); r != 1251 || s != 0 {
		t.Fatalf("restored %d, skipped %d", r, s)
	}
	once("restored")
}

// Two members at the same time, while customers write: each conversation
// belongs to one of them, and whoever wrote last is never lost.
func TestBulkNoReplyAtTheSameTime(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, _ := h.invite(owner, "ali@example.com", "agent")
	c := h.waiters(30)
	r := h.noReplyMany(owner, map[string]any{"filter": map[string]any{}, "dry_run": true})
	h.expect(r, 200, "")
	body := map[string]any{"filter": map[string]any{}, "as_of": r.data()["as_of"]}
	var wg sync.WaitGroup
	var marked [2]int
	for i, token := range []string{owner, ali} {
		wg.Go(func() {
			r := h.noReplyMany(token, body)
			if r.status != 200 {
				t.Errorf("%d %s", r.status, r.raw)
				return
			}
			marked[i] = int(r.data()["marked"].(float64))
		})
	}
	wg.Go(func() {
		for i := range 10 {
			phone := fmt.Sprintf("9055500000%02d", i+1)
			h.inbound(phone, "wamid.new."+phone, "Bir sorum daha var", time.Now())
		}
	})
	wg.Wait()
	h.wantWaiting(owner, c[:10]...)
	h.want(marked[0]+marked[1], "SELECT count(*) FROM no_reply_items")
	h.want(marked[0]+marked[1], "SELECT coalesce(sum(marked), 0) FROM no_reply_batches")
	h.want(20, `SELECT count(*) FROM conversations c JOIN no_reply_items i ON i.conversation_id = c.id AND i.no_reply_at = c.no_reply_at`)
}

// The filter tells who waits only because of automatic replies.
func TestAutoReplyFilter(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	c := h.waiters(6)
	first := func(i int) string { return fmt.Sprintf("wamid.first.9055500000%02d", i+1) }
	for i, verdict := range []string{"automatic", "real", "undecided", "", "automatic", "automatic"} {
		if verdict != "" {
			h.decided(first(i), verdict)
		}
	}
	// A real one after the automatic one.
	h.inbound("905550000005", "wamid.more", "Kargom nerede?", time.Now())
	// An answer of ours that failed: they wait since their last message.
	h.ownerExec(`INSERT INTO messages (tenant_id, phone_number_id, contact_id, direction, type, body, status, status_rank, source)
		SELECT tenant_id, phone_number_id, contact_id, 'outbound', 'text', 'Buyurun', 'failed', 9, 'panel' FROM conversations WHERE id = $1`, c[5])
	if got := h.waitingIDs(owner, "&auto_replies=true"); !slices.Equal(got, []string{c[0]}) {
		t.Fatalf("automatic: %v, want %s", got, c[0])
	}
	// The filter alone means waiting; live updates ask for some by id.
	if got := ids(h.conversations(owner, "?auto_replies=true&phone_number_id="+phoneID+"&ids="+c[0]+","+c[1])); !slices.Equal(got, []string{c[0]}) {
		t.Fatalf("by id: %v", got)
	}
	// Reading everything under the filter reads nothing else.
	if n := h.readCount(owner, map[string]any{"filter": map[string]any{"auto_replies": true}}); n != 1 {
		t.Fatalf("read %d", n)
	}
}

// Tidying up once: only waits that nothing but automatic replies began, that
// are nobody's and that the team was not asked about.
func TestWaitingCleanup(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	_, aliID := h.invite(owner, "ali@example.com", "agent")
	c := h.waiters(14)
	first := func(i int) string { return fmt.Sprintf("wamid.first.9055500000%02d", i+1) }
	phone := func(i int) string { return fmt.Sprintf("9055500000%02d", i+1) }
	for i := range c {
		h.decided(first(i), "automatic")
	}
	h.inbound(phone(1), "wamid.auto2", "Şu an müsait değiliz", time.Now())
	h.decided("wamid.auto2", "automatic") // 0 and 1 go
	h.inbound(phone(2), "wamid.real", "Fiyat alabilir miyim?", time.Now())
	h.decided("wamid.real", "real")
	h.inbound(phone(3), "wamid.undecided", "Fiyat alabilir miyim?", time.Now())
	h.decided("wamid.undecided", "undecided")
	h.inbound(phone(4), "wamid.unchecked", "Fiyat alabilir miyim?", time.Now())
	h.ownerExec("UPDATE conversations SET assignee_id = $2 WHERE id = $1", c[5], aliID)
	h.escalated(c[6])
	h.ownerExec("UPDATE conversations SET owner_type = 'human' WHERE id = $1", c[7])
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + c[8] + "/close", token: owner}), 200, "")
	// One a member said needs an answer after all.
	for _, on := range []bool{true, false} {
		h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + c[9] + "/no-reply-needed", token: owner, body: map[string]any{"no_reply_needed": on}}), 200, "")
	}
	// One whose real message came late, out of order.
	h.inbound(phone(10), "wamid.before", "Fiyat alabilir miyim?", time.Now().Add(-5*time.Hour))
	// One whose answer failed.
	h.ownerExec(`INSERT INTO messages (tenant_id, phone_number_id, contact_id, direction, type, body, status, status_rank, source)
		SELECT tenant_id, phone_number_id, contact_id, 'outbound', 'text', 'Buyurun', 'failed', 9, 'panel' FROM conversations WHERE id = $1`, c[11])
	// A picture and a poll have no decision: nobody looked at them.
	h.ownerExec("DELETE FROM auto_reply_checks WHERE message_id = (SELECT id FROM messages WHERE wamid = $1)", first(12))
	h.ownerExec("UPDATE messages SET type = 'image' WHERE wamid = $1", first(12))
	h.inboundUnsupported(phone(13), "wamid.poll", map[string]any{"type": "poll_creation"}, time.Now())
	h.exec("DELETE FROM outbox_events")

	stay := []string{c[2], c[3], c[4], c[5], c[6], c[7], c[9], c[10], c[11], c[12], c[13]}
	messages := h.count("SELECT count(*) FROM messages")
	run := func(o waitingCleanup) string {
		t.Helper()
		var out strings.Builder
		if err := cleanUpWaiting(h.ctx(), h.svc.inbox, []uuid.UUID{h.tenantID}, o, &out); err != nil {
			t.Fatal(err)
		}
		return strings.Join(strings.Fields(out.String()), " ")
	}
	wantOut := func(what, got, want string) {
		t.Helper()
		if !strings.Contains(got, want) {
			t.Fatalf("%s: %q lacks %q", what, got, want)
		}
	}
	// Counting changes nothing.
	wantOut("dry run", run(waitingCleanup{}), h.tenantID.String()+" 2 7 1 2 1 total 2")
	h.wantWaiting(owner, append([]string{c[0], c[1]}, stay...)...)
	wantOut("run", run(waitingCleanup{Execute: true}), "total 2")
	h.wantWaiting(owner, stay...)
	h.want(1, "SELECT count(*) FROM no_reply_batches WHERE kind = 'cleanup' AND marked = 2 AND created_by IS NULL")
	h.want(1, "SELECT count(*) FROM audit_logs WHERE action = 'conversation.no_reply_cleanup' AND (changes->>'marked')::int = 2 AND actor_type = 'system'")
	h.want(2, "SELECT count(*) FROM conversations WHERE status = 'open' AND no_reply_at IS NOT NULL AND no_reply_from IS NOT NULL AND closed_at IS NULL")
	h.want(messages, "SELECT count(*) FROM messages")
	h.want(0, "SELECT count(*) FROM outbox_events WHERE topic LIKE 'task:%'")
	// A second run changes nothing.
	wantOut("again", run(waitingCleanup{Execute: true}), "total 0")
	h.want(1, "SELECT count(*) FROM no_reply_batches WHERE kind = 'cleanup'")
	h.want(1, "SELECT count(*) FROM audit_logs WHERE action = 'conversation.no_reply_cleanup'")

	// A customer who writes is back at once.
	h.inbound(phone(1), "wamid.back", "Fiyat alabilir miyim?", time.Now())
	h.wantWaiting(owner, append([]string{c[1]}, stay...)...)
	// Taking it back restores the other one, since when they had waited.
	wantOut("undo, counted", run(waitingCleanup{Undo: true}), "total 1")
	wantOut("undo", run(waitingCleanup{Undo: true, Execute: true}), "total 1")
	h.wantWaiting(owner, append([]string{c[0], c[1]}, stay...)...)
	h.want(1, "SELECT count(*) FROM conversations c JOIN messages m ON m.wamid = $2 WHERE c.id = $1 AND c.waiting_since = m.occurred_at", c[0], first(0))
	wantOut("undo again", run(waitingCleanup{Undo: true, Execute: true}), "total 0")
	// And it can be run once more.
	if n, err := h.svc.inbox.CleanUpWaits(h.ctx()); err != nil || n != 1 {
		t.Fatalf("%d %v", n, err)
	}
	if n, err := h.svc.inbox.CountWaitCleanup(h.ctx()); err != nil || n[conversations.CleanupAutomatic] != 0 {
		t.Fatalf("%v %v", n, err)
	}
	// "This is a person after all" brings the wait back.
	h.autoReplies(owner, "", autoSettings("label"))
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + c[0] + "/messages/" + h.idOf(first(0)) + "/auto-reply", token: owner,
		body: map[string]any{"automatic": false}}), 200, "")
	h.wantWaiting(owner, append([]string{c[0], c[1]}, stay...)...)
}

// A message taken as automatic afterwards, by a member or by a later look,
// ends the wait by the same rule, so that none pile up.
func TestLateAutoReplyEndsWait(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.autoReplies(owner, "", autoSettings("label"))
	c := h.waiters(4)
	automatic := func(conv, wamid string) {
		t.Helper()
		h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/messages/" + h.idOf(wamid) + "/auto-reply", token: owner,
			body: map[string]any{"automatic": true}}), 200, "")
	}
	first := func(i int) string { return fmt.Sprintf("wamid.first.9055500000%02d", i+1) }
	// All of it automatic: over.
	automatic(c[0], first(0))
	h.wantWaiting(owner, c[1:]...)
	// A real message after it: they wait since that one.
	h.inbound("905550000002", "wamid.real", "Kargom nerede?", time.Now().Add(-time.Minute))
	automatic(c[1], first(1))
	h.want(1, "SELECT count(*) FROM conversations c JOIN messages m ON m.wamid = 'wamid.real' WHERE c.id = $1 AND c.waiting_since = m.occurred_at", c[1])
	// So does a poll, whose content WhatsApp keeps.
	h.inboundUnsupported("905550000003", "wamid.poll", map[string]any{"type": "poll_creation"}, time.Now().Add(-time.Minute))
	automatic(c[2], first(2))
	// The team was asked and nobody has taken it: it stays.
	h.escalated(c[3])
	automatic(c[3], first(3))
	h.wantWaiting(owner, c[1:]...)
}
