//go:build integration

package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math/rand/v2"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
)

// userIDOf is the WhatsApp user id of a phone, in webhooks that name it.
func userIDOf(phone string) string { return "TR." + phone[1:] }

// statusesOf is one webhook with a status for each message.
func statusesOf(status string, code int, ms ...sentMsg) []byte {
	return eventsOf(status, code, ms, nil)
}

// eventsOf is one webhook with a status for each of ms and an answer from
// each of replies: "STOP" from a phone that ends in 1, an away message from
// one that ends in 2, 3, 5 or 8, a text from the others.
func eventsOf(status string, code int, ms, replies []sentMsg) []byte {
	msgs, senders := make([]any, len(replies)), make([]any, len(replies))
	for i, m := range replies {
		text := "Evet"
		if m.phone[len(m.phone)-1] == '1' {
			text = "STOP"
		} else if strings.Contains("2358", m.phone[len(m.phone)-1:]) {
			text = awayText
		}
		msgs[i] = map[string]any{"from": m.phone[1:], "from_user_id": userIDOf(m.phone), "id": "wamid.reply." + m.id,
			"timestamp": fmt.Sprint(time.Now().Unix()), "type": "text", "text": map[string]string{"body": text}}
		senders[i] = map[string]any{"wa_id": m.phone[1:], "user_id": userIDOf(m.phone), "profile": map[string]string{"name": "Test"}}
	}
	sts := make([]any, len(ms))
	for i, m := range ms {
		st := map[string]any{"id": m.wamid, "status": status, "timestamp": fmt.Sprint(time.Now().Unix()), "recipient_id": m.phone[1:], "recipient_user_id": userIDOf(m.phone),
			"biz_opaque_callback_data": m.id}
		if code != 0 {
			st["errors"] = []any{map[string]any{"code": code, "title": "Message failed"}}
		}
		sts[i] = st
	}
	b, _ := json.Marshal(map[string]any{"object": "whatsapp_business_account", "entry": []any{map[string]any{"id": testWABA,
		"changes": []any{map[string]any{"field": "messages", "value": map[string]any{"messaging_product": "whatsapp",
			"metadata": map[string]string{"display_phone_number": "15550000000", "phone_number_id": testPNID},
			"contacts": senders, "messages": msgs, "statuses": sts}}}}}})
	return b
}

// The dispatcher, the sends, the status webhooks and the answers of the same
// people to one campaign, all at once: nobody runs into a deadlock and the counters stay exact.
func TestCampaignDispatchSendAndWebhooksDoNotDeadlock(t *testing.T) {
	dispatchSendAndWebhooks(t, false)
}

// The same with automatic replies left out of the campaign, decided again
// and corrected by the team meanwhile.
func TestCampaignAndAutomaticRepliesDoNotDeadlock(t *testing.T) {
	dispatchSendAndWebhooks(t, true)
}

func dispatchSendAndWebhooks(t *testing.T, autoReplies bool) {
	people := 400
	if v, err := strconv.Atoi(os.Getenv("MESSORA_DEADLOCK_PEOPLE")); err == nil && v > 0 {
		people = v
	}
	// More connections than what runs at once below (up to 17), as the worker
	// has (workerConns): a task may read something on a second connection while
	// its transaction holds locks, and with none left all wait for each other.
	h := newHarnessWith(t, func(cfg *config.Config) { cfg.Database.MaxConns = 24 })
	token, _ := h.connectWithLimit("TIER_UNLIMITED")
	h.svc.campaigns.TickInterval = 0
	// Withheld messages are part of the test, a pause for them is not.
	h.protection(token, map[string]any{"enabled": false})
	if autoReplies {
		h.autoReplies(token, "", autoSettings("apply", "unread", "notifications", "campaign", "automation"))
		h.automation(token, map[string]any{"name": "Any", "active": true, "trigger_type": "message_received", "trigger": map[string]any{"match": "any"},
			"steps": []any{map[string]any{"type": "add_tag", "tag": "yazdi"}}})
		h.automation(token, map[string]any{"name": "Reply", "active": true, "trigger_type": "campaign_reply",
			"steps": []any{map[string]any{"type": "add_tag", "tag": "cevapladi"}}})
		// Some rechecks find the time to wait over, others do not.
		h.svc.autoReplies.SetClock(func() time.Time { return time.Now().Add(time.Duration(rand.IntN(2)) * time.Minute) })
	}
	tag := h.seedTagged(people, "+90573", "crowd")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 100})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	for h.status(id) != "running" {
		h.pump(h.ctx(), 1)
	}

	ctx, cancel := context.WithTimeout(h.ctx(), time.Duration(people)*300*time.Millisecond)
	defer cancel()
	// Deadlocks are tried again in place (database.RetryDeadlock), so the
	// server's own count is what tells.
	deadlocks := func() (n int64) {
		t.Helper()
		if err := h.owner.QueryRow(h.ctx(), "SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()").Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	before := deadlocks()
	// again runs one task until it is through, as the queue would.
	again := func(kind string, task func() error) {
		for ctx.Err() == nil {
			err := task()
			var r *messaging.ErrRetry
			if errors.As(err, &r) {
				time.Sleep(min(r.After, 20*time.Millisecond))
				continue
			}
			if err != nil && ctx.Err() == nil {
				t.Errorf("%s: %v", kind, err)
			}
			return
		}
	}

	sends, statuses := make(chan uuid.UUID, people), make(chan []byte, 8*people)
	var sending, reporting, background sync.WaitGroup
	stop := make(chan struct{})
	every := func(d time.Duration, f func()) {
		background.Go(func() {
			for {
				f()
				select {
				case <-stop:
					return
				case <-time.After(d):
				}
			}
		})
	}
	// Two dispatcher chains (the reaper starts one when it believes the other
	// lost), and the jobs that touch the counters.
	for range 2 {
		every(time.Millisecond, func() {
			again("dispatch", func() error {
				var gen int32
				if err := h.pool.QueryRow(ctx, "SELECT dispatch_gen FROM campaigns WHERE id = $1", id).Scan(&gen); err != nil {
					return err
				}
				return h.svc.campaigns.Dispatch(ctx, uuid.MustParse(id), gen)
			})
		})
	}
	// Somebody changes the plan for the people Meta puts off.
	attempts := 2
	every(10*time.Millisecond, func() {
		attempts = 3 - attempts
		again("plan", func() error {
			_, err := h.svc.campaigns.SetResendPlan(ctx, uuid.MustParse(id), campaigns.ResendPlan{Mode: campaigns.ResendAuto, Attempts: int32(attempts)}, nil) //nolint:gosec // 1 or 2
			return err
		})
	})
	every(20*time.Millisecond, func() { again("fold", func() error { return h.svc.campaigns.FoldCounters(ctx) }) })
	every(50*time.Millisecond, func() {
		again("reconcile", func() error {
			n, err := h.svc.campaigns.ReconcileCounters(ctx)
			if err == nil && n != 0 {
				t.Errorf("the reconciler found drift in %d campaign(s)", n)
			}
			return err
		})
	})
	if autoReplies {
		decided := func() (ids []uuid.UUID, err error) {
			rows, err := h.pool.Query(ctx, "SELECT message_id FROM auto_reply_checks ORDER BY random() LIMIT 20")
			if err != nil {
				return nil, err
			}
			return pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
		}
		for range 2 {
			every(time.Millisecond, func() {
				again("recheck", func() error {
					ids, err := decided()
					for _, m := range ids {
						err = errors.Join(err, h.svc.autoReplies.Recheck(ctx, m))
					}
					return err
				})
			})
		}
		every(20*time.Millisecond, func() {
			var conv, m string
			if err := h.pool.QueryRow(ctx, `SELECT v.id::text, k.message_id::text FROM auto_reply_checks k
				JOIN conversations v ON v.contact_id = k.contact_id AND v.phone_number_id = k.phone_number_id
				ORDER BY random() LIMIT 1`).Scan(&conv, &m); err != nil {
				return // nobody has answered yet
			}
			if r := h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/messages/" + m + "/auto-reply", token: token,
				body: map[string]any{"automatic": rand.IntN(2) == 0}}); r.status != 200 {
				t.Errorf("correction: %d %s", r.status, r.raw)
			}
		})
	}
	// The queued sends, each once (not the confirmations of an opt-out).
	sending.Go(func() {
		defer close(sends)
		for queued := 0; queued < people && ctx.Err() == nil; {
			rows, err := h.pool.Query(ctx, `UPDATE outbox_events SET published_at = now()
				WHERE published_at IS NULL AND topic = $1 AND payload ? 'campaign_id' RETURNING (payload->>'message_id')::uuid`, "task:"+messaging.TypeSend)
			if err != nil {
				t.Error(err)
				return
			}
			ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
			if err != nil {
				t.Error(err)
				return
			}
			for _, m := range ids {
				sends <- m
			}
			queued += len(ids)
			time.Sleep(2 * time.Millisecond)
		}
	})
	for range 4 {
		sending.Go(func() {
			var batch, answered []sentMsg
			// Everybody writes again, many in one webhook, while their first
			// answers are decided again.
			writeAgain := func(least int) {
				if !autoReplies || len(answered) < max(least, 1) {
					return
				}
				for round := range 3 {
					again := slices.Clone(answered)
					rand.Shuffle(len(again), func(i, j int) { again[i], again[j] = again[j], again[i] })
					for i := range again {
						again[i].id += fmt.Sprintf(".%d", round)
					}
					statuses <- eventsOf("", 0, nil, again)
				}
				answered = nil
			}
			report := func(least int) {
				if len(batch) < max(least, 1) {
					return
				}
				shuffle := func() []sentMsg {
					rand.Shuffle(len(batch), func(i, j int) { batch[i], batch[j] = batch[j], batch[i] })
					return slices.Clone(batch)
				}
				// Meta reports in any order, and several messages at once; the
				// people answer meanwhile, in the same webhook or another.
				with := rand.IntN(4)
				for i, st := range rand.Perm(3) {
					var replies []sentMsg
					if i == with {
						replies = shuffle()
					}
					statuses <- eventsOf([]string{"sent", "delivered", "read"}[st], 0, shuffle(), replies)
				}
				if with == 3 {
					statuses <- eventsOf("", 0, nil, shuffle())
				}
				answered = append(answered, batch...)
				batch = nil
				writeAgain(12)
			}
			for m := range sends {
				again("send", func() error { return h.svc.messaging.Send(ctx, m) })
				s := sentMsg{id: m.String()}
				if err := h.pool.QueryRow(ctx, `SELECT coalesce(m.wamid, ''), c.phone_e164 FROM messages m JOIN contacts c ON c.id = m.contact_id
					WHERE m.id = $1`, m).Scan(&s.wamid, &s.phone); err != nil || s.wamid == "" {
					t.Errorf("message %s was not accepted: %v", m, err)
					continue
				}
				if s.phone[len(s.phone)-1] == '7' { // every tenth is refused later
					statuses <- statusesOf("failed", 131026, s)
					continue
				}
				if s.phone[len(s.phone)-1] == '3' { // and another tenth put off
					statuses <- statusesOf("failed", 131049, s)
					continue
				}
				batch = append(batch, s)
				report(3)
			}
			report(1)
			writeAgain(1)
		})
	}
	for range 4 {
		reporting.Go(func() {
			for body := range statuses {
				var event uuid.UUID
				if err := h.pool.QueryRow(ctx, `INSERT INTO webhook_events (payload_sha256, body) VALUES (sha256(convert_to(gen_random_uuid()::text, 'UTF8')), $1)
					RETURNING id`, body).Scan(&event); err != nil {
					t.Error(err)
					continue
				}
				again("webhook", func() error { return h.svc.messaging.ProcessWebhook(ctx, event, 0, 100) })
			}
		})
	}
	sending.Wait()
	close(statuses)
	reporting.Wait()
	close(stop)
	background.Wait()
	if ctx.Err() != nil {
		t.Error("not done in time")
	}

	// A connection reports its count at most ten seconds after its last use.
	time.Sleep(11 * time.Second)
	if n := deadlocks() - before; n != 0 {
		t.Errorf("%d deadlocks", n)
	}
	auto := int64(0)
	if autoReplies {
		h.svc.autoReplies.SetClock(func() time.Time { return time.Now().Add(time.Minute) })
		if err := h.svc.autoReplies.Sweep(h.ctx()); err != nil {
			t.Fatal(err)
		}
		if n := h.count("SELECT count(*) FROM auto_reply_checks WHERE held OR verdict = 'undecided'"); n != 0 {
			t.Errorf("%d messages still wait", n)
		}
		auto = int64(h.count(`SELECT count(*) FROM campaign_recipients r WHERE campaign_id = $1 AND replied_at IS NULL
			AND EXISTS (SELECT 1 FROM auto_reply_checks k WHERE k.recipient_id = r.id AND k.verdict = 'automatic')`, id))
		if auto == 0 {
			t.Error("nobody answered only automatically")
		}
		if n := h.count(`SELECT count(*) FROM campaign_recipients r JOIN auto_reply_checks k ON k.message_id = r.reply_message_id
			WHERE r.campaign_id = $1 AND k.verdict = 'automatic'`, id); n != 0 {
			t.Errorf("%d automatic messages count as a reply", n)
		}
		t.Logf("%d people answered only automatically", auto)
	}
	h.assertExactlyOnce(id, people)
	c := h.countersMatchRecompute(id)
	all, tenth := int64(people), int64(people/10)
	if c["recipients"] != all || c["sent"] != all || c["o_read"] != all-2*tenth || c["o_failed"] != tenth || c["r_retry"] != tenth ||
		c["replied"] != all-2*tenth-auto || c["opted_out"] != tenth || c["m_pending"] != 0 || c["m_sending"] != 0 {
		t.Errorf("counters %v", c)
	}
}

// Meta has the message when PostgreSQL ends the transaction that records it:
// only the record is tried again, in place, and the message is neither
// unknown nor sent twice.
func TestAcceptedMessageIsRecordedAfterADeadlock(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	tag := h.seedTagged(1, "+90574", "one")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	// The first two tries to record the acceptance end like a deadlock.
	if _, err := h.owner.Exec(h.ctx(), `CREATE SEQUENCE accept_tries; GRANT USAGE ON SEQUENCE accept_tries TO messora_app;
		CREATE FUNCTION accept_deadlock() RETURNS trigger LANGUAGE plpgsql AS $$
		BEGIN
			IF nextval('accept_tries') <= 2 THEN
				RAISE EXCEPTION 'deadlock detected' USING ERRCODE = '40P01';
			END IF;
			RETURN NEW;
		END $$;
		CREATE TRIGGER accept_deadlock BEFORE UPDATE ON messages FOR EACH ROW WHEN (OLD.status = 'sending' AND NEW.status = 'sent')
			EXECUTE FUNCTION accept_deadlock()`); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.assertExactlyOnce(id, 1)
	if n := h.count("SELECT last_value FROM accept_tries"); n != 3 {
		t.Fatalf("recorded at try %d, want 3", n)
	}
	if c := h.countersMatchRecompute(id); c["sent"] != 1 || c["o_unknown"] != 0 || c["m_sent"] != 1 {
		t.Fatalf("counters %v", c)
	}
}

// Whoever holds a campaign or a contact does not keep others from writing
// rows that refer to them (a campaign's messages).
func TestLockedCampaignAndContactTakeNewMessages(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	tag := h.seedTagged(1, "+90575", "one")
	id := uuid.MustParse(h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}}))
	ctx := h.ctx()
	var contact uuid.UUID
	if err := h.pool.QueryRow(ctx, "SELECT id FROM contacts WHERE phone_e164 LIKE '+90575%'").Scan(&contact); err != nil {
		t.Fatal(err)
	}
	holder, err := h.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = holder.Rollback(ctx) }()
	q := db.New(holder)
	if _, err := q.LockCampaign(ctx, id); err != nil {
		t.Fatal(err)
	}
	if _, err := q.LockContact(ctx, contact); err != nil {
		t.Fatal(err)
	}
	writer, err := h.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = writer.Rollback(ctx) }()
	if _, err := writer.Exec(ctx, "SET LOCAL lock_timeout = '2s'"); err != nil {
		t.Fatal(err)
	}
	if _, err := writer.Exec(ctx, `INSERT INTO messages (id, phone_number_id, contact_id, direction, type, body, payload, status, status_rank, source, campaign_id)
		SELECT gen_random_uuid(), phone_number_id, $2, 'outbound', 'template', '', '{}', 'pending', 0, 'campaign', id FROM campaigns WHERE id = $1`, id, contact); err != nil {
		t.Fatalf("a message waits for the locked campaign or contact: %v", err)
	}
}
