//go:build integration

package app

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// Spam protection stops two campaigns of one account again and again, for
// account webhooks and for refused messages, while they are resumed, sent,
// reported on and answered: no deadlock, and in the end everybody got the
// message exactly once.
func TestCampaignProtectionStopsDoNotDeadlock(t *testing.T) {
	const people = 250 // of each campaign
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_UNLIMITED")
	h.svc.campaigns.TickInterval = 0
	// Opt-outs are evaluated each time; the stops come from the other signals.
	h.protection(token, map[string]any{"opt_out_rate_pct": 100})
	var ids []string
	for i, prefix := range []string{"+90576", "+90577"} {
		tag := h.seedTagged(people, prefix, "crowd "+prefix)
		ids = append(ids, h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 20}))
		h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + ids[i] + "/start", token: token}), 200, "")
	}

	ctx, cancel := context.WithTimeout(h.ctx(), 2*time.Minute)
	defer cancel()
	deadlocks := func() (n int64) {
		t.Helper()
		if err := h.owner.QueryRow(h.ctx(), "SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()").Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	before := deadlocks()
	process := func(body []byte) {
		var event uuid.UUID
		if err := h.pool.QueryRow(ctx, `INSERT INTO webhook_events (payload_sha256, body) VALUES (sha256(convert_to(gen_random_uuid()::text, 'UTF8')), $1)
			RETURNING id`, body).Scan(&event); err != nil {
			if ctx.Err() == nil {
				t.Error(err)
			}
			return
		}
		for ctx.Err() == nil {
			err := h.svc.messaging.ProcessWebhook(ctx, event, 0, 100)
			var r *messaging.ErrRetry
			if errors.As(err, &r) {
				time.Sleep(min(r.After, 20*time.Millisecond))
				continue
			}
			if err != nil && ctx.Err() == nil {
				t.Errorf("webhook: %v", err)
			}
			return
		}
	}
	ended := func() bool {
		var left int
		err := h.pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM campaigns WHERE status <> 'completed')
			+ (SELECT count(*) FROM messages WHERE campaign_id IS NOT NULL AND status IN ('pending', 'held', 'deferred', 'sending'))`).Scan(&left)
		return ctx.Err() != nil || err == nil && left == 0
	}
	var wg sync.WaitGroup
	until := func(pause time.Duration, f func()) {
		wg.Go(func() {
			for !ended() {
				f()
				time.Sleep(pause)
			}
		})
	}

	// The dispatchers and the sends, in two workers.
	for range 2 {
		until(time.Millisecond, func() { h.pump(ctx, 4) })
	}
	// The reaper: a message may be held just as its campaign goes on.
	until(200*time.Millisecond, func() {
		if _, err := h.svc.campaigns.Reap(ctx, h.svc.messaging.Send); err != nil && ctx.Err() == nil {
			t.Errorf("reaper: %v", err)
		}
	})
	// Two account webhooks at a time, each of which stops both campaigns.
	var rounds atomic.Int64
	for range 2 {
		until(10*time.Millisecond, func() {
			if rounds.Add(1) <= 40 {
				process(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RESTRICTION", map[string]any{"restriction_info": []any{
					map[string]any{"restriction_type": "RESTRICTED_BIZ_INITIATED_MESSAGING"}}}))
			}
		})
	}
	until(5*time.Millisecond, func() {
		for _, id := range ids {
			_, err := h.svc.campaigns.Resume(ctx, uuid.MustParse(id), nil)
			if err != nil && h.pool.Ping(ctx) == nil && h.status(id) == "paused" {
				t.Errorf("resume: %v", err)
			}
		}
	})
	// Meta reports on several messages of both campaigns at once, in any
	// order; every tenth is refused with 131048 and every tenth answers STOP.
	reports := make(chan []byte, 4*people)
	wg.Go(func() {
		defer close(reports)
		for done := false; !done; time.Sleep(3 * time.Millisecond) {
			done = ended() // once more after the end: the last ones
			rows, err := h.pool.Query(ctx, `SELECT m.id::text, m.wamid, c.phone_e164 FROM messages m JOIN contacts c ON c.id = m.contact_id
				WHERE m.status = 'sent' AND m.campaign_id IS NOT NULL AND m.wamid IS NOT NULL ORDER BY random() LIMIT 8`)
			if err != nil {
				continue
			}
			ms, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (m sentMsg, err error) {
				err = r.Scan(&m.id, &m.wamid, &m.phone)
				return m, err
			})
			if err != nil || len(ms) == 0 {
				continue
			}
			var good, refused, answers []sentMsg
			for _, m := range ms {
				switch m.phone[len(m.phone)-1] {
				case '7':
					refused = append(refused, m)
				case '1':
					answers = append(answers, m)
					fallthrough
				default:
					good = append(good, m)
				}
			}
			reports <- eventsOf("delivered", 0, good, answers)
			if len(refused) > 0 {
				reports <- statusesOf("failed", 131048, refused...)
			}
		}
	})
	for range 3 {
		wg.Go(func() {
			for body := range reports {
				process(body)
			}
		})
	}
	wg.Wait()
	if ctx.Err() != nil {
		t.Fatalf("not done in time: %s, %s", h.status(ids[0]), h.status(ids[1]))
	}

	// A connection reports its count at most ten seconds after its last use.
	time.Sleep(11 * time.Second)
	if n := deadlocks() - before; n != 0 {
		t.Errorf("%d deadlocks", n)
	}
	account, refused := 0, 0
	for _, id := range ids {
		stops := func(rule string) int {
			return h.count("SELECT count(*) FROM campaign_pauses WHERE campaign_id = $1 AND reason = 'spam_protection' AND detail ->> 'rule' = $2", id, rule)
		}
		account += stops(campaigns.RuleAccountRestriction)
		refused += stops(campaigns.RuleSpamRateLimit)
		h.assertExactlyOnce(id, people)
		if c := h.countersMatchRecompute(id); c["recipients"] != people || c["sent"] != people || c["m_pending"] != 0 || c["m_sending"] != 0 {
			t.Errorf("counters %v", c)
		}
	}
	if t.Logf("%d stops for the account, %d for 131048", account, refused); account < 5 {
		t.Error("too few stops to show anything")
	}
}
