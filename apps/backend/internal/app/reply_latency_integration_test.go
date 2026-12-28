//go:build integration

package app

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"net/http"
	"net/http/httptest"
	"net/http/httputil"
	"net/url"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/centrifugo"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// attemptLog is one run of a send task: when it was picked from the queue,
// when it ended and why it was put back ("" = it went through).
type attemptLog struct {
	picked, ended time.Time
	deferred      string // "share", "rate" or "other"
}

// latencyProbe follows single messages through the worker.
type latencyProbe struct {
	mu        sync.Mutex
	published map[string]time.Time // message id → its task entered the queue
	attempts  map[string][]attemptLog
	meta      map[string]time.Time // message id → the request reached Meta
	calls     map[string]int       // message id → requests to Meta
	seen      map[string]time.Time // message id → the inbox was told about it
	took      map[string][]time.Duration
	failed    map[string]int // "<type> <queue>: <outcome>" → runs
}

func newLatencyProbe() *latencyProbe {
	return &latencyProbe{published: map[string]time.Time{}, attempts: map[string][]attemptLog{}, meta: map[string]time.Time{},
		calls: map[string]int{}, seen: map[string]time.Time{}, took: map[string][]time.Duration{}, failed: map[string]int{}}
}

func payloadID(payload []byte, key string) string {
	var p map[string]any
	_ = json.Unmarshal(payload, &p)
	id, _ := p[key].(string)
	return id
}

// publisher notes when a send task enters the queue.
func (p *latencyProbe) publisher(next outbox.Publisher) outbox.Publisher {
	return outbox.PublisherFunc(func(ctx context.Context, e outbox.Event) error {
		if e.Topic == outbox.TaskTopic(messaging.TypeSend) {
			p.mu.Lock()
			p.published[payloadID(e.Payload, "message_id")] = time.Now()
			p.mu.Unlock()
		}
		return next.Publish(ctx, e)
	})
}

// middleware notes every attempt of a send task. It must be the outermost.
func (p *latencyProbe) middleware(next asynq.Handler) asynq.Handler {
	return asynq.HandlerFunc(func(ctx context.Context, t *asynq.Task) error {
		a := attemptLog{picked: time.Now()}
		err := next.ProcessTask(ctx, t)
		a.ended = time.Now()
		q, _ := asynq.GetQueueName(ctx)
		key, outcome := t.Type()+" "+q, "ok"
		if err != nil {
			outcome = "deferred"
			if queue.IsFailure(err) {
				outcome = err.Error()
			}
		}
		p.mu.Lock()
		p.failed[key+": "+outcome]++
		if outcome != "deferred" {
			p.took[key] = append(p.took[key], a.ended.Sub(a.picked))
		}
		p.mu.Unlock()
		if t.Type() != messaging.TypeSend {
			return err
		}
		var ra *queue.RetryAfterError
		switch {
		case err == nil:
		case errors.As(err, &ra) && strings.Contains(ra.Reason, "share"):
			a.deferred = "share"
		case errors.As(err, &ra) && strings.Contains(ra.Reason, "rate limit"):
			a.deferred = "rate"
		default:
			a.deferred = "other"
		}
		id := payloadID(t.Payload(), "message_id")
		p.mu.Lock()
		p.attempts[id] = append(p.attempts[id], a)
		p.mu.Unlock()
		return err
	})
}

// slowMeta is the Meta fake behind a realistic answer time.
func (p *latencyProbe) slowMeta(t *testing.T, target string, accepted func(m whatsapp.Message, wamid string)) string {
	u, err := url.Parse(target)
	if err != nil {
		t.Fatal(err)
	}
	proxy := httputil.NewSingleHostReverseProxy(u)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || !strings.HasSuffix(r.URL.Path, "/messages") {
			proxy.ServeHTTP(w, r)
			return
		}
		at := time.Now()
		body, _ := io.ReadAll(r.Body)
		var m whatsapp.Message
		_ = json.Unmarshal(body, &m)
		if id := m.BizOpaqueCallbackData; id != "" {
			p.mu.Lock()
			if p.calls[id]++; p.calls[id] == 1 {
				p.meta[id] = at
			}
			p.mu.Unlock()
		}
		time.Sleep(250*time.Millisecond + rand.N(300*time.Millisecond))
		r.Body = io.NopCloser(bytes.NewReader(body))
		rec := httptest.NewRecorder()
		proxy.ServeHTTP(rec, r)
		for k, v := range rec.Header() {
			w.Header()[k] = v
		}
		w.WriteHeader(rec.Code)
		_, _ = w.Write(rec.Body.Bytes())
		var res struct {
			Messages []struct {
				ID string `json:"id"`
			} `json:"messages"`
		}
		if json.Unmarshal(rec.Body.Bytes(), &res) == nil && len(res.Messages) == 1 {
			accepted(m, res.Messages[0].ID)
		}
	}))
	t.Cleanup(srv.Close)
	return srv.URL
}

// realtimeServer is Centrifugo with the answer time of one on the same
// network; it notes when the inbox hears about a new customer message.
func (p *latencyProbe) realtimeServer(t *testing.T) *centrifugo.Client {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		time.Sleep(2 * time.Millisecond)
		type publication struct {
			Data struct {
				Type      string `json:"type"`
				MessageID string `json:"message_id"`
				Direction string `json:"direction"`
			} `json:"data"`
		}
		note := func(pub publication) {
			if pub.Data.Type != realtime.TypeMessageCreated || pub.Data.Direction != "inbound" {
				return
			}
			p.mu.Lock()
			if _, ok := p.seen[pub.Data.MessageID]; !ok {
				p.seen[pub.Data.MessageID] = time.Now()
			}
			p.mu.Unlock()
		}
		w.Header().Set("Content-Type", "application/json")
		if strings.HasSuffix(r.URL.Path, "/batch") {
			var batch struct {
				Commands []struct {
					Publish publication `json:"publish"`
				} `json:"commands"`
			}
			if err := json.Unmarshal(body, &batch); err != nil {
				t.Errorf("batch: %v", err)
			}
			for _, c := range batch.Commands {
				time.Sleep(100 * time.Microsecond)
				note(c.Publish)
			}
			_, _ = w.Write([]byte(`{"replies":[` + strings.TrimSuffix(strings.Repeat(`{"publish":{}},`, len(batch.Commands)), ",") + `]}`))
			return
		}
		var pub publication
		if json.Unmarshal(body, &pub) == nil {
			note(pub)
		}
		_, _ = w.Write([]byte(`{"result":{}}`))
	}))
	t.Cleanup(srv.Close)
	cf, err := centrifugo.New(config.CentrifugoConfig{APIURL: srv.URL + "/api", APIKey: "x"})
	if err != nil {
		t.Fatal(err)
	}
	return cf
}

type spread struct{ p50, p95, max time.Duration }

func spreadOf(ds []time.Duration) spread {
	if len(ds) == 0 {
		return spread{}
	}
	s := slices.Sorted(slices.Values(ds))
	at := func(q float64) time.Duration { return s[min(len(s)-1, int(q*float64(len(s))))].Round(time.Millisecond) }
	return spread{at(0.5), at(0.95), s[len(s)-1].Round(time.Millisecond)}
}

func (s spread) String() string { return fmt.Sprintf("p50 %-7s p95 %-7s max %s", s.p50, s.p95, s.max) }

// An agent's replies and the customers' messages do not wait for a campaign:
// thousands of campaign messages and their delivery reports run through a
// real worker (the wiring, queues and settings of RunWorker) while agents
// answer and customers write. The time from saving a reply to calling Meta
// is measured and split by where it was spent.
//
// MESSORA_REPLY_RECIPIENTS and MESSORA_REPLY_SECONDS make the run larger
// (docs/PERFORMANCE.md).
func TestRepliesDoNotWaitForACampaign(t *testing.T) { repliesDuringACampaign(t, false) }

// The same when everybody the campaign reaches answers with an automatic
// message: each is looked at again on the slots the replies use.
func TestRepliesDoNotWaitForAutomaticReplies(t *testing.T) { repliesDuringACampaign(t, true) }

func repliesDuringACampaign(t *testing.T, autoReplies bool) {
	env := func(k string, def int) int {
		if n, err := strconv.Atoi(os.Getenv(k)); err == nil && n > 0 {
			return n
		}
		return def
	}
	recipients, seconds := env("MESSORA_REPLY_RECIPIENTS", 400), env("MESSORA_REPLY_SECONDS", 10)
	const customers = 40

	probe := newLatencyProbe()
	var cfg *config.Config
	h := newHarnessWith(t, func(c *config.Config) { cfg = c })
	token, _ := h.connectWithLimit("TIER_UNLIMITED")
	if autoReplies {
		h.autoReplies(token, "", autoSettings("apply", "unread", "notifications", "campaign", "automation"))
	}
	ctx, cancel := context.WithCancel(h.ctx())
	defer cancel()

	// Meta reports sent, delivered and (for some) read, each in a webhook
	// of its own, a moment after it accepted the message; now and then the
	// reports arrive in the wrong order.
	var reports sync.WaitGroup
	hook := func(body []byte) {
		if code, err := whatsapptest.Deliver(context.WithoutCancel(ctx), h.srv.URL+"/webhooks/whatsapp", testAppSecret, body); err != nil || code != 200 {
			t.Errorf("webhook: %d %v", code, err)
		}
	}
	read := map[string]bool{} // message id → Meta reported it read
	var readMu sync.Mutex
	workerCfg := *cfg
	workerCfg.Meta.GraphBaseURL = probe.slowMeta(t, h.meta.URL, func(m whatsapp.Message, wamid string) {
		states := []string{"sent", "delivered"}
		if rand.N(100) < 40 {
			states = append(states, "read")
			readMu.Lock()
			read[m.BizOpaqueCallbackData] = true
			readMu.Unlock()
		}
		if rand.N(100) < 20 {
			slices.Reverse(states)
		}
		reports.Go(func() {
			for _, st := range states {
				time.Sleep(100*time.Millisecond + rand.N(400*time.Millisecond))
				hook(whatsapptest.StatusUpdate(testPNID, wamid, st, strings.TrimPrefix(m.To, "+"), m.BizOpaqueCallbackData, time.Now(), 0))
			}
			if autoReplies && strings.HasPrefix(strings.TrimPrefix(m.To, "+"), "90572") {
				hook(whatsapptest.InboundText(testPNID, strings.TrimPrefix(m.To, "+"), "wamid.auto."+m.BizOpaqueCallbackData, awayText, "", time.Now()))
			}
		})
	})
	workerCfg.Worker = config.WorkerConfig{Concurrency: 20, CampaignReservedPercent: 20,
		Queues: map[string]int{queue.Critical: 6, queue.Campaigns: 3, queue.Default: 3, queue.AI: 2, queue.Bulk: 1}}

	// The customers the agents talk to: their 24-hour window is open.
	for i := range customers {
		h.webhook(whatsapptest.InboundText(testPNID, fmt.Sprintf("90571%07d", i), fmt.Sprintf("wamid.open%d", i), "hi", "", time.Now()))
	}
	tag := h.seedTagged(recipients, "+90572", "audience")
	h.drain()

	// The worker's own pool, as large as in production (RunWorker).
	pool, err := database.Open(ctx, database.PoolOptions{DSN: h.pool.Config().ConnString(), MaxConns: workerConns(20, workersOptions(workerCfg.Worker).Slots()), TenantScoped: true}, 10*time.Second, testutil.DiscardLogger())
	if err != nil {
		t.Fatal(err)
	}
	fast := crypto.Argon2Params{MemoryKiB: 8 * 1024, Iterations: 1, Parallelism: 1, SaltLen: 16, KeyLen: 32}
	svc, err := newServicesWith(&workerCfg, pool, h.rdb, testutil.DiscardLogger(), h.mail, fast)
	if err != nil {
		t.Fatal(err)
	}
	svc.messaging.SetThrottle(svc.throttle)
	stop := startTestWorker(t, h, &workerCfg, svc, pool, probe)
	stopped := false
	defer func() {
		if !stopped {
			stop()
		}
	}()

	campaign := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	start := time.Now()
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + campaign + "/start", token: token}), 200, "")
	for h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status_rank >= 3", campaign) < 50 {
		if time.Since(start) > 30*time.Second {
			t.Fatal("the campaign did not start")
		}
		time.Sleep(50 * time.Millisecond)
	}

	// Four replies and four customer messages a second.
	saved := map[string]bool{}
	wrote := map[string]time.Time{}
	tick := time.NewTicker(250 * time.Millisecond)
	defer tick.Stop()
	for i := range seconds * 4 {
		<-tick.C
		phone := fmt.Sprintf("90571%07d", i%customers)
		r := h.send(token, map[string]any{"to": "+" + phone, "type": "text", "text": map[string]any{"body": fmt.Sprintf("reply %d", i)}})
		h.expect(r, 202, "")
		saved[r.data()["id"].(string)] = true
		wamid := fmt.Sprintf("wamid.live%d", i)
		wrote[wamid] = time.Now()
		hook(whatsapptest.InboundText(testPNID, phone, wamid, fmt.Sprintf("question %d", i), "", time.Now()))
	}
	sentMeanwhile := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status_rank >= 3", campaign)
	window := time.Since(start)
	if h.status(campaign) != "running" {
		t.Logf("the campaign ended before the last reply; use more recipients")
	}

	// Everything ends: the campaign, the replies and every report.
	deadline := time.Now().Add(2*time.Minute + time.Duration(recipients)*300*time.Millisecond)
	for h.status(campaign) != "completed" {
		if time.Now().After(deadline) {
			t.Fatalf("the campaign did not finish: %s", h.status(campaign))
		}
		time.Sleep(100 * time.Millisecond)
	}
	campaignTook := time.Since(start)
	reports.Wait()
	for h.count("SELECT count(*) FROM webhook_events WHERE status = 'pending'") > 0 ||
		h.count("SELECT count(*) FROM messages WHERE direction = 'outbound' AND status_rank < 3") > 0 {
		if time.Now().After(deadline) {
			t.Fatal("webhooks or replies were left behind")
		}
		time.Sleep(100 * time.Millisecond)
	}
	settled := time.Since(start)
	if autoReplies {
		for h.count("SELECT count(*) FROM outbox_events WHERE published_at IS NULL AND topic IN ('task:autoreply:recheck', 'task:autoreply:settle')") > 0 ||
			h.count("SELECT count(*) FROM auto_reply_checks WHERE held") > 0 {
			if time.Now().After(deadline) {
				t.Fatal("automatic replies were left undecided")
			}
			time.Sleep(100 * time.Millisecond)
		}
		if n := h.count("SELECT count(*) FROM auto_reply_checks"); n < recipients*9/10 {
			t.Errorf("only %d automatic replies were looked at", n)
		}
	}
	stop()
	stopped = true

	probe.mu.Lock()
	defer probe.mu.Unlock()
	stages := map[string][]time.Duration{}
	add := func(stage string, d time.Duration) { stages[stage] = append(stages[stage], max(d, 0)) }
	for id := range saved {
		// The database runs on this machine: one clock.
		var at time.Time
		if err := h.pool.QueryRow(h.ctx(), "SELECT created_at FROM messages WHERE id = $1", id).Scan(&at); err != nil {
			t.Fatal(err)
		}
		meta, ok := probe.meta[id]
		if !ok {
			t.Fatalf("reply %s never reached Meta", id)
		}
		as := probe.attempts[id]
		add("total", meta.Sub(at))
		add("outbox", probe.published[id].Sub(at))
		add("queue", as[0].picked.Sub(probe.published[id]))
		var share, rate time.Duration
		last := as[0]
		for i := 1; i < len(as) && !as[i].picked.After(meta); i++ {
			switch as[i-1].deferred {
			case "share":
				share += as[i].picked.Sub(as[i-1].picked)
			default:
				rate += as[i].picked.Sub(as[i-1].picked)
			}
			last = as[i]
		}
		add("tenant share", share)
		add("rate limit", rate)
		add("checks and database", meta.Sub(last.picked))
	}
	for wamid, at := range wrote {
		var id string
		if err := h.pool.QueryRow(h.ctx(), "SELECT id::text FROM messages WHERE wamid = $1", wamid).Scan(&id); err != nil {
			t.Fatalf("customer message %s: %v", wamid, err)
		}
		on, ok := probe.seen[id]
		if !ok {
			t.Fatalf("the inbox never heard about %s", wamid)
		}
		add("inbound", on.Sub(at))
	}
	t.Logf("campaign: %d of %d sent in the first %s, done in %s, reports settled after %s; database pool waits: %d (%s)", sentMeanwhile, recipients,
		window.Round(time.Second), campaignTook.Round(time.Second), settled.Round(time.Second), pool.Stat().EmptyAcquireCount(), pool.Stat().EmptyAcquireWaitTime().Round(time.Millisecond))
	t.Logf("%d replies, saved → Meta:       %s", len(saved), spreadOf(stages["total"]))
	for _, s := range []string{"outbox", "queue", "tenant share", "rate limit", "checks and database"} {
		t.Logf("    %-20s %s", s, spreadOf(stages[s]))
	}
	t.Logf("%d customer messages, received → inbox: %s", len(wrote), spreadOf(stages["inbound"]))

	for k, d := range probe.took {
		t.Logf("  %-34s %5d runs, %s", k, len(d), spreadOf(d))
	}
	for k, n := range probe.failed {
		if !strings.HasSuffix(k, ": ok") {
			t.Logf("  %5d × %s", n, k)
		}
	}

	// Nothing was sent twice, and every state is the furthest Meta reported.
	for id, n := range probe.calls {
		if n != 1 {
			t.Errorf("message %s was sent %d times", id, n)
		}
	}
	h.assertExactlyOnce(campaign, recipients)
	readMu.Lock()
	defer readMu.Unlock()
	rows, err := h.pool.Query(h.ctx(), "SELECT id::text, status FROM messages WHERE campaign_id = $1", campaign)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var id, status string
		if err := rows.Scan(&id, &status); err != nil {
			t.Fatal(err)
		}
		if want := map[bool]string{true: "read", false: "delivered"}[read[id]]; status != want {
			t.Errorf("message %s is %q, Meta said %q", id, status, want)
		}
	}
	if os.Getenv("MESSORA_REPLY_MEASURE") == "" {
		if got := spreadOf(stages["total"]).p95; got > 2*time.Second {
			t.Errorf("replies: p95 %s, want at most 2s", got)
		}
		if got := spreadOf(stages["inbound"]).p95; got > 2*time.Second {
			t.Errorf("customer messages: p95 %s, want at most 2s", got)
		}
	}
}
