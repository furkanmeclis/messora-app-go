//go:build integration

package outbox_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5"
	"github.com/prometheus/client_golang/prometheus"

	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

func TestOutboxIsTransactionalAndIdempotent(t *testing.T) {
	ctx := tenant.WithID(context.Background(), tenant.DefaultID)
	db := testutil.TenantDB(t)
	pool := db.App
	rdb := testutil.Redis(t)
	client := queue.NewClient(rdb)
	defer client.Close()
	insp := queue.NewInspector(rdb)
	defer insp.Close()

	router := outbox.NewRouter()
	router.Handle(outbox.TaskTopicPrefix, outbox.TaskPublisher(client))
	relay := outbox.NewRelay(db.System, router, outbox.RelayOptions{Logger: testutil.DiscardLogger(), Registerer: prometheus.NewRegistry()})

	// Rolled-back transaction: the event must never exist.
	rollback := errors.New("business failure")
	err := database.InTx(ctx, pool, func(tx pgx.Tx) error {
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(queue.TypeOutboxCleanup), map[string]string{"k": "rolled-back"}, 0); err != nil {
			return err
		}
		return rollback
	})
	if !errors.Is(err, rollback) {
		t.Fatal(err)
	}

	// Committed transaction.
	var id int64
	if err := database.InTx(ctx, pool, func(tx pgx.Tx) error {
		var err error
		id, err = outbox.Write(ctx, tx, outbox.TaskTopic(queue.TypeOutboxCleanup), map[string]string{"k": "v"}, 0)
		return err
	}); err != nil {
		t.Fatal(err)
	}

	n, err := relay.DrainOnce(ctx)
	if err != nil || n != 1 {
		t.Fatalf("drain: n=%d err=%v (rolled-back event must not be visible)", n, err)
	}
	taskID := fmt.Sprintf("outbox:%d", id)
	info, err := insp.GetTaskInfo(queue.Route(queue.TypeOutboxCleanup), taskID)
	if err != nil {
		t.Fatalf("task not enqueued: %v", err)
	}
	var payload map[string]string
	if err := json.Unmarshal(info.Payload, &payload); err != nil || payload["k"] != "v" || info.Type != queue.TypeOutboxCleanup {
		t.Fatalf("unexpected task %s %s", info.Type, info.Payload)
	}
	// The task carries the writer's tenant.
	if info.Headers[queue.TenantHeader] != tenant.DefaultID.String() {
		t.Fatalf("task headers %v, want the tenant", info.Headers)
	}

	var published *time.Time
	if err := pool.QueryRow(ctx, "SELECT published_at FROM outbox_events WHERE id=$1", id).Scan(&published); err != nil || published == nil {
		t.Fatalf("not marked published: %v", err)
	}

	// Simulate "published to Redis but commit lost": un-publish the row and
	// drain again. The TaskID must make the second publication a no-op.
	if _, err := pool.Exec(ctx, "UPDATE outbox_events SET published_at=NULL WHERE id=$1", id); err != nil {
		t.Fatal(err)
	}
	if n, err := relay.DrainOnce(ctx); err != nil || n != 1 {
		t.Fatalf("redrain: %d %v", n, err)
	}
	qi, err := insp.GetQueueInfo(queue.Route(queue.TypeOutboxCleanup))
	if err != nil || qi.Pending != 1 {
		t.Fatalf("duplicate task created: pending=%d err=%v", qi.Pending, err)
	}
}

func TestOutboxUnknownTopicIsRetriedNotDropped(t *testing.T) {
	ctx := tenant.WithID(context.Background(), tenant.DefaultID)
	db := testutil.TenantDB(t)
	pool := db.App
	relay := outbox.NewRelay(db.System, outbox.NewRouter(), outbox.RelayOptions{Logger: testutil.DiscardLogger()})

	id, err := outbox.Write(ctx, pool, "realtime:campaign.updated", map[string]int{"x": 1}, 0)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := relay.DrainOnce(ctx); err != nil {
		t.Fatal(err)
	}
	var attempts int
	var lastErr *string
	var availableIn float64
	if err := pool.QueryRow(ctx, `SELECT attempts, last_error, extract(epoch from available_at - now()) FROM outbox_events WHERE id=$1 AND published_at IS NULL`, id).
		Scan(&attempts, &lastErr, &availableIn); err != nil {
		t.Fatalf("event must stay unpublished: %v", err)
	}
	if attempts != 1 || lastErr == nil || availableIn <= 0 {
		t.Fatalf("expected backoff: attempts=%d err=%v in=%f", attempts, lastErr, availableIn)
	}
	// Not yet available: the next drain must not pick it up.
	if n, _ := relay.DrainOnce(ctx); n != 0 {
		t.Fatalf("backoff not respected, drained %d", n)
	}
}

func TestRelayRunWakesOnNotify(t *testing.T) {
	ctx, cancel := context.WithCancel(tenant.WithID(context.Background(), tenant.DefaultID))
	defer cancel()
	db := testutil.TenantDB(t)
	pool := db.App

	got := make(chan int64, 1)
	router := outbox.NewRouter()
	router.Handle("test:", outbox.PublisherFunc(func(_ context.Context, e outbox.Event) error {
		if e.TenantID != tenant.DefaultID {
			t.Errorf("event tenant %s", e.TenantID)
		}
		got <- e.ID
		return nil
	}))
	// A long poll interval proves delivery came from LISTEN/NOTIFY.
	relay := outbox.NewRelay(db.System, router, outbox.RelayOptions{Logger: testutil.DiscardLogger(), PollInterval: time.Minute})
	go func() { _ = relay.Run(ctx) }()
	time.Sleep(500 * time.Millisecond) // let LISTEN register

	start := time.Now()
	id, err := outbox.Write(ctx, pool, "test:ping", nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	select {
	case gid := <-got:
		if gid != id {
			t.Fatalf("got %d want %d", gid, id)
		}
		if time.Since(start) > 5*time.Second {
			t.Fatalf("too slow: %s", time.Since(start))
		}
	case <-time.After(10 * time.Second):
		t.Fatal("relay did not wake on NOTIFY")
	}
}

func TestCleanupDeletesOnlyOldPublished(t *testing.T) {
	ctx := context.Background()
	db := testutil.TenantDB(t)
	pool := db.Owner
	if _, err := pool.Exec(ctx, `
		INSERT INTO outbox_events (topic, published_at) VALUES
		  ('t', now() - interval '8 days'),
		  ('t', now() - interval '1 day'),
		  ('t', NULL)`); err != nil {
		t.Fatal(err)
	}
	h := outbox.CleanupHandler(db.System, 7*24*time.Hour, testutil.DiscardLogger())
	if err := h.ProcessTask(ctx, asynq.NewTask(queue.TypeOutboxCleanup, nil)); err != nil {
		t.Fatal(err)
	}
	var left int
	_ = pool.QueryRow(ctx, "SELECT count(*) FROM outbox_events").Scan(&left)
	if left != 2 {
		t.Fatalf("left %d rows, want 2 (recent published + unpublished)", left)
	}
}

// The application role cannot write an event of another tenant, nor one
// without a tenant, and sees only its own tenant's events.
func TestOutboxIsTenantScoped(t *testing.T) {
	db := testutil.TenantDB(t)
	var other uuid.UUID
	if err := db.Owner.QueryRow(context.Background(), `INSERT INTO tenants (slug, name) VALUES ('other', 'Other') RETURNING id`).Scan(&other); err != nil {
		t.Fatal(err)
	}
	a := tenant.WithID(context.Background(), tenant.DefaultID)
	b := tenant.WithID(context.Background(), other)
	if _, err := outbox.Write(a, db.App, "test:a", nil, 0); err != nil {
		t.Fatal(err)
	}
	if _, err := outbox.Write(context.Background(), db.App, "test:none", nil, 0); !errors.Is(err, tenant.ErrNoTenant) {
		t.Fatalf("write without a tenant: %v", err)
	}
	if _, err := outbox.Write(tenant.System(context.Background()), db.App, "test:none", nil, 0); err == nil {
		t.Fatal("the app role wrote an event without a tenant")
	}
	var n int
	if err := db.App.QueryRow(b, "SELECT count(*) FROM outbox_events").Scan(&n); err != nil || n != 0 {
		t.Fatalf("tenant B sees %d events of A (%v)", n, err)
	}
	if _, err := db.App.Exec(b, "INSERT INTO outbox_events (tenant_id, topic) VALUES ($1, 'test:forged')", tenant.DefaultID); err == nil {
		t.Fatal("tenant B wrote an event as tenant A")
	}
}

// A hanging Centrifugo and a pile of realtime events do not hold up tasks,
// and the events still arrive, in order.
func TestSlowEventsDoNotDelayTasks(t *testing.T) {
	ctx, cancel := context.WithCancel(tenant.WithID(context.Background(), tenant.DefaultID))
	db := testutil.TenantDB(t)
	const events = 60
	if _, err := db.Owner.Exec(ctx, `INSERT INTO outbox_events (tenant_id, topic, payload)
		SELECT $1, 'slow:event', '{}' FROM generate_series(1, $2::int)`, tenant.DefaultID, events); err != nil {
		t.Fatal(err)
	}
	var got []int64
	first, all := make(chan struct{}, events), make(chan struct{})
	task := make(chan time.Time, 1)
	router := outbox.NewRouter()
	router.Handle("slow:", outbox.PublisherFunc(func(_ context.Context, e outbox.Event) error {
		first <- struct{}{}
		time.Sleep(50 * time.Millisecond)
		if got = append(got, e.ID); len(got) == events {
			close(all)
		}
		return nil
	}))
	router.Handle(outbox.TaskTopicPrefix, outbox.PublisherFunc(func(context.Context, outbox.Event) error {
		task <- time.Now()
		return nil
	}))
	relay := outbox.NewRelay(db.System, router, outbox.RelayOptions{Logger: testutil.DiscardLogger()})
	done := make(chan struct{})
	go func() { defer close(done); _ = relay.Run(ctx) }()
	defer func() { cancel(); <-done }()

	<-first
	start := time.Now()
	if _, err := outbox.Write(ctx, db.App, outbox.TaskTopic("whatsapp:send"), nil, 0); err != nil {
		t.Fatal(err)
	}
	select {
	case at := <-task:
		// One line for both would take 60 × 50 ms.
		if d := at.Sub(start); d > 1500*time.Millisecond {
			t.Errorf("the task waited %s behind realtime events", d)
		}
	case <-time.After(20 * time.Second):
		t.Fatal("the task was never published")
	}
	select {
	case <-all:
	case <-time.After(20 * time.Second):
		t.Fatal("realtime events were left behind")
	}
	if !slices.IsSorted(got) {
		t.Errorf("events out of order: %v", got)
	}
}

// batches is a publisher of many events at once; refuse decides about each,
// whole about the request.
type batches struct {
	mu     sync.Mutex
	got    []outbox.Event
	sizes  []int
	alone  int
	refuse func(outbox.Event) error
	whole  func([]outbox.Event) error
}

func (b *batches) Publish(_ context.Context, e outbox.Event) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.alone++
	return b.take(e)
}

func (b *batches) take(e outbox.Event) error {
	if err := b.refuse(e); err != nil {
		return err
	}
	b.got = append(b.got, e)
	return nil
}

func (b *batches) PublishBatch(_ context.Context, events []outbox.Event) ([]error, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.sizes = append(b.sizes, len(events))
	if err := b.whole(events); err != nil {
		return nil, err
	}
	errs := make([]error, len(events))
	for i, e := range events {
		errs[i] = b.take(e)
	}
	return errs, nil
}

func (b *batches) topics(topic string) (ids []int64) {
	b.mu.Lock()
	defer b.mu.Unlock()
	for _, e := range b.got {
		if strings.HasPrefix(e.Topic, topic) {
			ids = append(ids, e.ID)
		}
	}
	return ids
}

// batched starts a relay for topics "rt:" and returns a way to write events
// and one to wait until n have gone out.
func batched(t *testing.T, b *batches) (db *testutil.DB, write func(topics ...string), arrived func(topic string, n int)) {
	t.Helper()
	if b.refuse == nil {
		b.refuse = func(outbox.Event) error { return nil }
	}
	if b.whole == nil {
		b.whole = func([]outbox.Event) error { return nil }
	}
	ctx, cancel := context.WithCancel(tenant.WithID(context.Background(), tenant.DefaultID))
	db = testutil.TenantDB(t)
	router := outbox.NewRouter()
	router.Handle("rt:", b)
	relay := outbox.NewRelay(db.System, router, outbox.RelayOptions{Logger: testutil.DiscardLogger(), PollInterval: 50 * time.Millisecond})
	done := make(chan struct{})
	started := false
	t.Cleanup(func() {
		cancel()
		if started {
			<-done
		}
	})
	write = func(topics ...string) {
		t.Helper()
		if err := database.InTx(ctx, db.App, func(tx pgx.Tx) error {
			for _, topic := range topics {
				if _, err := outbox.Write(ctx, tx, topic, nil, 0); err != nil {
					return err
				}
			}
			return nil
		}); err != nil {
			t.Fatal(err)
		}
		if !started {
			started = true
			go func() { defer close(done); _ = relay.Run(ctx) }()
		}
	}
	arrived = func(topic string, n int) {
		t.Helper()
		for deadline := time.Now().Add(20 * time.Second); len(b.topics(topic)) != n; time.Sleep(10 * time.Millisecond) {
			if time.Now().After(deadline) {
				t.Fatalf("%d events of %s arrived, want %d", len(b.topics(topic)), topic, n)
			}
		}
	}
	return db, write, arrived
}

// Realtime events go out many at a time, in the order written.
func TestEventsGoOutInBatches(t *testing.T) {
	b := &batches{}
	_, write, arrived := batched(t, b)
	var topics []string
	for range 100 {
		topics = append(topics, "rt:a", "rt:campaign:all", "rt:campaign:one")
	}
	write(topics...)
	arrived("rt:", 300)
	if ids := b.topics("rt:"); !slices.IsSorted(ids) {
		t.Errorf("out of order: %v", ids)
	}
	if len(b.sizes) > 5 || b.alone > 0 {
		t.Errorf("300 events took requests of %v and %d alone", b.sizes, b.alone)
	}
}

// A request is limited in bytes too; an event larger than that goes alone.
func TestLargeEventsGoOutInSmallerBatches(t *testing.T) {
	b := &batches{}
	db, write, arrived := batched(t, b)
	ctx := tenant.WithID(context.Background(), tenant.DefaultID)
	if err := database.InTx(ctx, db.App, func(tx pgx.Tx) error {
		for _, size := range []int{200 << 10, 200 << 10, 200 << 10, 600 << 10, 10} {
			if _, err := outbox.Write(ctx, tx, "rt:a", map[string]string{"x": strings.Repeat("x", size)}, 0); err != nil {
				return err
			}
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	write("rt:a")
	arrived("rt:a", 6)
	if want := []int{2, 1, 1, 2}; !slices.Equal(b.sizes, want) || !slices.IsSorted(b.topics("rt:a")) {
		t.Errorf("requests of %v events, want %v", b.sizes, want)
	}
}

// While Centrifugo does not answer nothing is lost, and afterwards every
// channel goes on in order, with what was written meanwhile.
func TestEventsKeepTheirOrderAfterAnOutage(t *testing.T) {
	down := 2
	b := &batches{whole: func([]outbox.Event) error {
		if down--; down >= 0 {
			return errors.New("connection refused")
		}
		return nil
	}}
	_, write, arrived := batched(t, b)
	write("rt:a", "rt:campaign:all", "rt:campaign:one", "rt:a", "rt:campaign:all")
	time.Sleep(300 * time.Millisecond)
	write("rt:a", "rt:campaign:one", "rt:b")
	arrived("rt:", 8)
	for _, topic := range []string{"rt:a", "rt:b", "rt:campaign:"} {
		if ids := b.topics(topic); !slices.IsSorted(ids) {
			t.Errorf("%s out of order: %v", topic, ids)
		}
	}
}

// One event that spoils the request goes alone: the later ones of its
// channel wait for it, the others do not.
func TestAnEventThatSpoilsABatch(t *testing.T) {
	bad, spoiled := int64(0), true
	is := func(e outbox.Event) bool { return e.Topic == "rt:a" && (bad == 0 || bad == e.ID) }
	b := &batches{}
	b.refuse = func(e outbox.Event) error {
		if spoiled && is(e) {
			bad = e.ID
			return errors.New("refused")
		}
		return nil
	}
	b.whole = func(events []outbox.Event) error {
		if spoiled && slices.ContainsFunc(events, is) {
			return outbox.ErrOneByOne
		}
		return nil
	}
	_, write, arrived := batched(t, b)
	write("rt:b", "rt:a", "rt:a", "rt:b")
	arrived("rt:b", 2)
	write("rt:a", "rt:b")
	arrived("rt:b", 3)
	if ids := b.topics("rt:a"); len(ids) > 0 {
		t.Errorf("%v passed the event before them", ids)
	}
	b.mu.Lock()
	spoiled = false
	b.mu.Unlock()
	arrived("rt:a", 3)
	if ids := b.topics("rt:a"); !slices.IsSorted(ids) {
		t.Errorf("out of order: %v", ids)
	}
}

// An event Centrifugo never takes does not silence its channel for good.
func TestAnEventThatAlwaysFailsLetsTheOthersPass(t *testing.T) {
	ctx, cancel := context.WithCancel(tenant.WithID(context.Background(), tenant.DefaultID))
	db := testutil.TenantDB(t)
	bad, err := outbox.Write(ctx, db.App, "rt:a", nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := outbox.Write(ctx, db.App, "rt:a", nil, 0); err != nil {
		t.Fatal(err)
	}
	attempts := func(n int) {
		if _, err := db.Owner.Exec(ctx, "UPDATE outbox_events SET attempts = $2, available_at = now() + CASE WHEN $2 = 5 THEN interval '0' ELSE interval '1 minute' END WHERE id = $1", bad, n); err != nil {
			t.Fatal(err)
		}
	}
	got := make(chan int64, 2)
	router := outbox.NewRouter()
	router.Handle("rt:", outbox.PublisherFunc(func(_ context.Context, e outbox.Event) error {
		if e.ID == bad {
			return errors.New("refused")
		}
		got <- e.ID
		return nil
	}))
	attempts(4)
	relay := outbox.NewRelay(db.System, router, outbox.RelayOptions{Logger: testutil.DiscardLogger(), PollInterval: 50 * time.Millisecond})
	done := make(chan struct{})
	go func() { defer close(done); _ = relay.Run(ctx) }()
	defer func() { cancel(); <-done }()
	select {
	case <-got:
		t.Fatal("the later event passed the one that is tried again soon")
	case <-time.After(500 * time.Millisecond):
	}
	attempts(5) // due now: its sixth failure
	select {
	case <-got:
	case <-time.After(10 * time.Second):
		t.Fatal("one event holds its channel for ever")
	}
}
