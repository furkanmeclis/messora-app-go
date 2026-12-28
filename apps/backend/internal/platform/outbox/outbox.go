// Package outbox implements the transactional outbox. Producers call Write
// inside the same transaction as their business change; the Relay running in
// the worker publishes committed events at least once. Consumers must be
// idempotent; for queue tasks the TaskID "outbox:<id>" makes re-publication a
// no-op.
package outbox

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus"

	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox/store"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// TaskTopicPrefix marks events that become queue tasks: "task:<task_type>".
const TaskTopicPrefix = "task:"

// TaskTopic returns the outbox topic for an asynq task type.
func TaskTopic(taskType string) string { return TaskTopicPrefix + taskType }

// DBTX is satisfied by pgx.Tx, *pgxpool.Pool and *pgx.Conn.
type DBTX = store.DBTX

// Write records an event, publishable after delay (0 = immediately). Pass the
// caller's transaction so the event commits or rolls back together with the
// business change. The event belongs to ctx's tenant; queue tasks made from
// it run as that tenant.
func Write(ctx context.Context, db DBTX, topic string, payload any, delay time.Duration) (int64, error) {
	if topic == "" {
		return 0, errors.New("outbox: empty topic")
	}
	b, err := json.Marshal(payload)
	if err != nil {
		return 0, fmt.Errorf("outbox: marshal payload: %w", err)
	}
	if delay < 0 {
		delay = 0
	}
	var tid pgtype.UUID
	if id, ok := tenant.FromCtx(ctx); ok {
		tid = pgtype.UUID{Bytes: id, Valid: true}
	}
	return store.New(db).InsertOutboxEvent(ctx, store.InsertOutboxEventParams{
		TenantID:     tid,
		Topic:        topic,
		Payload:      b,
		DelaySeconds: delay.Seconds(),
	})
}

// Event is a claimed outbox row handed to a Publisher.
type Event struct {
	ID int64
	// TenantID is the tenant that wrote the event (uuid.Nil for none).
	TenantID uuid.UUID
	Topic    string
	Payload  []byte
	Attempts int32
}

// Publisher delivers events of one topic family.
type Publisher interface {
	Publish(ctx context.Context, e Event) error
}

// BatchPublisher publishes many events at once, in the order given. It
// returns each one's error, or one error when none may have been published;
// ErrOneByOne when that is because of something in the batch.
type BatchPublisher interface {
	Publisher
	PublishBatch(ctx context.Context, events []Event) ([]error, error)
}

// ErrOneByOne asks for a batch's events to be published one by one: one of
// them made the whole batch fail.
var ErrOneByOne = errors.New("outbox: publish one by one")

// PublisherFunc adapts a function to Publisher.
type PublisherFunc func(ctx context.Context, e Event) error

// Publish implements Publisher.
func (f PublisherFunc) Publish(ctx context.Context, e Event) error { return f(ctx, e) }

// TaskPublisher enqueues "task:<type>" events into asynq with TaskID
// "outbox:<id>", so publishing the same event twice is harmless.
func TaskPublisher(c *asynq.Client) Publisher {
	return PublisherFunc(func(ctx context.Context, e Event) error {
		taskType := strings.TrimPrefix(e.Topic, TaskTopicPrefix)
		err := queue.EnqueueFor(ctx, c, e.TenantID, taskType, e.Payload,
			asynq.TaskID(fmt.Sprintf("outbox:%d", e.ID)),
			asynq.Retention(24*time.Hour), // keep the ID reserved after completion
		)
		if errors.Is(err, queue.ErrDuplicate) {
			return nil
		}
		return err
	})
}

// Router picks a Publisher by topic prefix (longest match wins).
type Router struct {
	routes map[string]Publisher
}

// NewRouter returns an empty router.
func NewRouter() *Router { return &Router{routes: map[string]Publisher{}} }

// Handle registers p for topics starting with prefix.
func (r *Router) Handle(prefix string, p Publisher) { r.routes[prefix] = p }

// lookup returns topic's publisher and the prefix it is registered for.
func (r *Router) lookup(topic string) (Publisher, string) {
	var best string
	var pub Publisher
	for prefix, p := range r.routes {
		if strings.HasPrefix(topic, prefix) && len(prefix) >= len(best) {
			best, pub = prefix, p
		}
	}
	return pub, best
}

// RelayOptions configures a Relay.
type RelayOptions struct {
	BatchSize    int32
	PollInterval time.Duration // fallback when no NOTIFY arrives
	Logger       *slog.Logger
	Registerer   prometheus.Registerer
}

// Relay drains the outbox of every tenant. Its pool must be the system pool
// (messora_system, which bypasses row-level security).
type Relay struct {
	pool   *pgxpool.Pool
	router *Router
	o      RelayOptions

	published prometheus.Counter
	failed    prometheus.Counter
}

// NewRelay builds a relay; call Run in its own goroutine.
func NewRelay(pool *pgxpool.Pool, router *Router, o RelayOptions) *Relay {
	if o.BatchSize <= 0 {
		o.BatchSize = 200
	}
	if o.PollInterval <= 0 {
		o.PollInterval = time.Second
	}
	r := &Relay{
		pool: pool, router: router, o: o,
		published: prometheus.NewCounter(prometheus.CounterOpts{Name: "messora_outbox_published_total", Help: "Outbox events published."}),
		failed:    prometheus.NewCounter(prometheus.CounterOpts{Name: "messora_outbox_publish_failures_total", Help: "Outbox publish attempts that failed and were rescheduled."}),
	}
	if o.Registerer != nil {
		o.Registerer.MustRegister(r.published, r.failed)
		o.Registerer.MustRegister(prometheus.NewGaugeFunc(prometheus.GaugeOpts{
			Name: "messora_outbox_backlog", Help: "Unpublished outbox events.",
		}, func() float64 {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			n, err := store.New(pool).CountUnpublishedOutbox(tenant.System(ctx))
			if err != nil {
				return -1
			}
			return float64(n)
		}))
	}
	return r
}

// lane is a part of the outbox drained on its own.
type lane struct {
	name  string
	tasks *bool // the claim's filter (ClaimOutboxBatch)
}

// Queue tasks do not wait for realtime events: a task takes Redis a
// fraction of a millisecond, an event is an HTTP request to Centrifugo,
// which a slow or hanging Centrifugo turns into seconds. Drained in one
// line, a campaign's events would hold up the reply behind them.
func lanes() []lane {
	tasks, events := true, false
	return []lane{{"tasks", &tasks}, {"events", &events}}
}

// restartDelay is the pause after a failed drain or a lost listener.
const restartDelay = 2 * time.Second

// Run drains until ctx is cancelled. It listens for NOTIFY 'outbox' and also
// polls, so a lost notification only delays publication by PollInterval.
func (r *Relay) Run(ctx context.Context) error {
	ctx = tenant.System(ctx)
	var wakes []chan struct{}
	var wg sync.WaitGroup
	for _, l := range lanes() {
		wake := make(chan struct{}, 1)
		wakes = append(wakes, wake)
		wg.Go(func() { r.drainLoop(ctx, l, wake) })
	}
	for ctx.Err() == nil {
		if err := r.listen(ctx, wakes); err != nil && ctx.Err() == nil {
			r.o.Logger.Warn("outbox listener restarting", "err", err)
			pause(ctx, restartDelay)
		}
	}
	wg.Wait()
	return nil
}

func pause(ctx context.Context, d time.Duration) {
	select {
	case <-ctx.Done():
	case <-time.After(d):
	}
}

// listen wakes the lanes on every notification until the connection fails.
func (r *Relay) listen(ctx context.Context, wakes []chan struct{}) error {
	conn, err := r.pool.Acquire(ctx)
	if err != nil {
		return err
	}
	defer conn.Release()
	if _, err := conn.Exec(ctx, "LISTEN outbox"); err != nil {
		return err
	}
	for {
		if _, err := conn.Conn().WaitForNotification(ctx); err != nil {
			return err
		}
		for _, w := range wakes {
			select {
			case w <- struct{}{}:
			default: // woken already
			}
		}
	}
}

func (r *Relay) drainLoop(ctx context.Context, l lane, wake <-chan struct{}) {
	for ctx.Err() == nil {
		n, err := r.drain(ctx, l.tasks)
		switch {
		case err != nil && ctx.Err() == nil:
			r.o.Logger.Warn("outbox drain failed", "lane", l.name, "err", err)
			pause(ctx, restartDelay)
			continue
		case n >= int(r.o.BatchSize):
			continue
		}
		select {
		case <-ctx.Done():
		case <-wake:
		case <-time.After(r.o.PollInterval):
		}
	}
}

// DrainOnce claims and publishes a single batch of any events. It returns
// how many events were claimed.
func (r *Relay) DrainOnce(ctx context.Context) (int, error) { return r.drain(ctx, nil) }

func (r *Relay) drain(ctx context.Context, tasks *bool) (int, error) {
	ctx = tenant.System(ctx)
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	q := store.New(tx)
	rows, err := q.ClaimOutboxBatch(ctx, store.ClaimOutboxBatchParams{Tasks: tasks, BatchSize: r.o.BatchSize})
	if err != nil {
		return 0, err
	}
	events := make([]Event, len(rows))
	lines := make([]string, len(rows))
	for i, row := range rows {
		events[i] = Event{ID: row.ID, Topic: row.Topic, Payload: row.Payload, Attempts: row.Attempts}
		if row.TenantID.Valid {
			events[i].TenantID = row.TenantID.Bytes
		}
		lines[i] = events[i].TenantID.String() + " " + row.Line
	}
	var errs []error
	if tasks != nil && !*tasks {
		errs = r.publishEvents(ctx, events, lines)
	} else {
		errs = make([]error, len(events))
		for i, e := range events {
			errs[i] = r.publish(ctx, e)
		}
	}
	var done []int64
	for i, perr := range errs {
		e := events[i]
		switch {
		case perr == nil:
			done = append(done, e.ID)
			continue
		case errors.Is(perr, errHeld):
			continue // stays as it is, behind the one that failed
		}
		r.failed.Inc()
		msg := perr.Error()
		delay := retryDelaySeconds(e.Attempts)
		r.o.Logger.Error("outbox publish failed", "outbox_id", e.ID, "topic", e.Topic, "attempt", e.Attempts+1, "retry_in_s", delay, "err", perr)
		if err := q.MarkOutboxFailed(ctx, store.MarkOutboxFailedParams{ID: e.ID, LastError: &msg, RetryInSeconds: delay}); err != nil {
			return 0, err
		}
	}
	if len(done) > 0 {
		if err := q.MarkOutboxPublished(ctx, done); err != nil {
			return 0, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	r.published.Add(float64(len(done)))
	return len(rows), nil
}

func (r *Relay) publish(ctx context.Context, e Event) error {
	pub, _ := r.router.lookup(e.Topic)
	if pub == nil {
		return fmt.Errorf("no publisher for topic %q", e.Topic)
	}
	return pub.Publish(ctx, e)
}

// holdAttempts is how many failures of an event hold back the later ones of
// its line (ClaimOutboxBatch has the same number).
const holdAttempts = 5

// errHeld is an event not tried because one before it in its line failed.
var errHeld = errors.New("outbox: an earlier event of the line failed")

// eventBatch and eventBatchBytes are how many events, and bytes of them, go
// out in one request at most. A larger event goes alone.
const (
	eventBatch      = 100
	eventBatchBytes = 512 << 10
)

// nextBatch returns how many of the events of go out in the next request.
func nextBatch(events []Event, of []int) int {
	size := 0
	for n, i := range of {
		if size += len(events[i].Payload); n == eventBatch || n > 0 && size > eventBatchBytes {
			return n
		}
	}
	return len(of)
}

// publishEvents publishes the events lane and returns each event's error.
// They go out in the order given, many in one request where the publisher
// can (one request each is too slow when a campaign's recipients answer at
// once). After a failure the rest of the line waits; only what the same
// request already published stays published.
func (r *Relay) publishEvents(ctx context.Context, events []Event, lines []string) []error {
	errs := make([]error, len(events))
	failed := map[string]bool{}
	settle := func(i int, err error) {
		switch {
		case err != nil && failed[lines[i]]:
			errs[i] = errHeld
		case err != nil:
			errs[i] = err
			failed[lines[i]] = events[i].Attempts < holdAttempts
		}
	}
	oneByOne := func(of []int) {
		for _, i := range of {
			if failed[lines[i]] {
				errs[i] = errHeld
				continue
			}
			settle(i, r.publish(ctx, events[i]))
		}
	}
	type group struct {
		to BatchPublisher
		of []int
	}
	groups := map[string]*group{} // by the publisher's prefix
	var order []*group
	var single []int
	for i, e := range events {
		pub, prefix := r.router.lookup(e.Topic)
		b, ok := pub.(BatchPublisher)
		if !ok {
			single = append(single, i)
			continue
		}
		g := groups[prefix]
		if g == nil {
			g = &group{to: b}
			groups[prefix], order = g, append(order, g)
		}
		g.of = append(g.of, i)
	}
	for _, g := range order {
		for len(g.of) > 0 {
			n := nextBatch(events, g.of)
			of := g.of[:n]
			g.of = g.of[n:]
			var try []int
			for _, i := range of {
				if failed[lines[i]] {
					errs[i] = errHeld
				} else {
					try = append(try, i)
				}
			}
			if len(try) == 0 {
				continue
			}
			batch := make([]Event, len(try))
			for n, i := range try {
				batch[n] = events[i]
			}
			got, err := g.to.PublishBatch(ctx, batch)
			if errors.Is(err, ErrOneByOne) {
				oneByOne(try)
				continue
			}
			for n, i := range try {
				if err != nil {
					settle(i, err)
				} else {
					settle(i, got[n])
				}
			}
		}
	}
	oneByOne(single)
	return errs
}

// retryDelaySeconds: 1, 2, 4 … capped at 300 s. Events are never dropped.
func retryDelaySeconds(attempts int32) float64 {
	d := 1.0
	for i := int32(0); i < attempts && d < 300; i++ {
		d *= 2
	}
	if d > 300 {
		d = 300
	}
	return d
}

// CleanupHandler deletes events published more than retention ago, in
// batches, so a large backlog never holds a long lock. pool is the system
// pool: the cleanup covers every tenant.
func CleanupHandler(pool *pgxpool.Pool, retention time.Duration, log *slog.Logger) asynq.HandlerFunc {
	return func(ctx context.Context, _ *asynq.Task) error {
		ctx = tenant.System(ctx)
		cutoff := pgtype.Timestamptz{Time: time.Now().Add(-retention).UTC(), Valid: true}
		var total int64
		for {
			n, err := store.New(pool).DeletePublishedOutboxBefore(ctx, store.DeletePublishedOutboxBeforeParams{Cutoff: cutoff, BatchSize: 5000})
			if err != nil {
				return err
			}
			total += n
			if n < 5000 {
				break
			}
		}
		log.InfoContext(ctx, "outbox cleanup finished", "deleted", total)
		return nil
	}
}
