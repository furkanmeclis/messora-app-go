//go:build integration

package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math/rand/v2"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
)

// statusesOf is one webhook with a status for each message.
func statusesOf(status string, code int, ms ...sentMsg) []byte {
	sts := make([]any, len(ms))
	for i, m := range ms {
		st := map[string]any{"id": m.wamid, "status": status, "timestamp": fmt.Sprint(time.Now().Unix()), "recipient_id": m.phone[1:],
			"biz_opaque_callback_data": m.id}
		if code != 0 {
			st["errors"] = []any{map[string]any{"code": code, "title": "Message failed"}}
		}
		sts[i] = st
	}
	b, _ := json.Marshal(map[string]any{"object": "whatsapp_business_account", "entry": []any{map[string]any{"id": testWABA,
		"changes": []any{map[string]any{"field": "messages", "value": map[string]any{"messaging_product": "whatsapp",
			"metadata": map[string]string{"display_phone_number": "15550000000", "phone_number_id": testPNID}, "statuses": sts}}}}}})
	return b
}

// The dispatcher, the sends and the status webhooks of one campaign, all at
// once: nobody runs into a deadlock and the counters stay exact.
func TestCampaignDispatchSendAndWebhooksDoNotDeadlock(t *testing.T) {
	const people = 400
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_UNLIMITED")
	h.svc.campaigns.TickInterval = 0
	// Withheld messages are part of the test, a pause for them is not.
	h.protection(token, map[string]any{"enabled": false})
	tag := h.seedTagged(people, "+90573", "crowd")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 100})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	for h.status(id) != "running" {
		h.pump(h.ctx(), 1)
	}

	ctx, cancel := context.WithTimeout(h.ctx(), 2*time.Minute)
	defer cancel()
	var deadlocks atomic.Int64
	var kinds sync.Map
	// again runs one task until it is through, as the queue would.
	again := func(kind string, task func() error) {
		for ctx.Err() == nil {
			err := task()
			var pg *pgconn.PgError
			if errors.As(err, &pg) && pg.Code == "40P01" {
				deadlocks.Add(1)
				n, _ := kinds.LoadOrStore(kind, new(atomic.Int64))
				n.(*atomic.Int64).Add(1)
				continue
			}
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

	sends, statuses := make(chan uuid.UUID, people), make(chan []byte, 4*people)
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
	// The queued sends, each once.
	sending.Go(func() {
		defer close(sends)
		for queued := 0; queued < people && ctx.Err() == nil; {
			rows, err := h.pool.Query(ctx, `UPDATE outbox_events SET published_at = now()
				WHERE published_at IS NULL AND topic = $1 RETURNING (payload->>'message_id')::uuid`, "task:"+messaging.TypeSend)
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
	for range 4 { // fewer than the pool's connections, with the others
		sending.Go(func() {
			var batch []sentMsg
			report := func(least int) {
				if len(batch) < max(least, 1) {
					return
				}
				// Meta reports in any order, and several messages at once.
				for _, st := range rand.Perm(3) {
					rand.Shuffle(len(batch), func(i, j int) { batch[i], batch[j] = batch[j], batch[i] })
					statuses <- statusesOf([]string{"sent", "delivered", "read"}[st], 0, batch...)
				}
				batch = nil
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
				batch = append(batch, s)
				report(3)
			}
			report(1)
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

	if n := deadlocks.Load(); n != 0 {
		kinds.Range(func(k, v any) bool {
			t.Logf("deadlocks in %s: %d", k, v.(*atomic.Int64).Load())
			return true
		})
		t.Errorf("%d deadlocks", n)
	}
	h.assertExactlyOnce(id, people)
	c := h.countersMatchRecompute(id)
	if c["recipients"] != people || c["sent"] != people || c["o_read"] != people*9/10 || c["o_failed"] != people/10 || c["m_pending"] != 0 || c["m_sending"] != 0 {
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
