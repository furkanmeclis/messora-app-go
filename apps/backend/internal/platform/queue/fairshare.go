package queue

import (
	"context"
	"math"
	"math/rand/v2"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/prometheus/client_golang/prometheus"
)

// TenantLimiter keeps one tenant from holding every handler slot of a worker
// process (docs/ARCHITECTURE.md §10.1). A tenant may always run up to its
// share of the process's concurrency. Beyond it, a task still runs while
// the worker has idle slots to spare (half of the slots outside the share,
// the headroom), so a tenant alone on a quiet worker is never slowed down.
// Only when the worker is that busy is a task over its tenant's share
// deferred (RetryAfterError, which costs no retry budget) and sent back to
// the queue, freeing the slot for the next task — usually another tenant's.
// Deferred tasks come back one after the other, as fast as the tenant's own
// slots finish work (line). Tenant A's ten-thousand-message campaign
// therefore delays tenant B's message by the time it takes the headroom
// slots to skip A's waiting tasks, not by the time it takes to send them,
// and B finds an idle slot at once when it arrives behind nothing.
//
// The limit is per process: each worker replica keeps the headroom free for
// the other tenants. Counting in memory needs no Redis round trip per task
// and cannot leak a slot when a process dies. Platform tasks (no tenant)
// are not limited.
//
// An AI turn (ai:reply) answers a customer but runs for seconds, so it stays
// off the interactive slots. On the shared ones it is measured against the
// tenant's other AI turns only: its campaign does not defer it. The same goes
// for what a campaign's messages must not hold up themselves (apart): the task
// that queues its next ones and their delivery reports, a few milliseconds each.
type TenantLimiter struct {
	concurrency int
	share       func(context.Context) float64
	delay       func() time.Duration // nil: the tenant's line

	mu      sync.Mutex
	running map[uuid.UUID]int
	apart   map[apartKey]int // those of running that are counted by type
	byType  func(taskType string) bool
	lines   map[uuid.UUID]*line
	total   int // tenant tasks running in this process

	deferred prometheus.Counter
}

// MinTenantShare and MaxTenantShare bound the configured share.
const (
	MinTenantShare = 0.05
	MaxTenantShare = 1.0
)

// NewTenantLimiter limits each tenant to share(ctx) of concurrency handler
// slots (at least one). share is read on every task, so a changed platform
// setting applies at once; nil means the whole process (no limit).
func NewTenantLimiter(concurrency int, share func(context.Context) float64) *TenantLimiter {
	return newTenantLimiter(concurrency, share, "shared")
}

func newTenantLimiter(concurrency int, share func(context.Context) float64, slots string) *TenantLimiter {
	return &TenantLimiter{
		concurrency: max(concurrency, 1), share: share, running: map[uuid.UUID]int{}, apart: map[apartKey]int{}, byType: countedApart,
		lines: map[uuid.UUID]*line{},
		deferred: prometheus.NewCounter(prometheus.CounterOpts{
			Name:        "messora_tasks_tenant_deferred_total",
			Help:        "Tasks deferred because their tenant already ran its share of a worker's slots (interactive or shared).",
			ConstLabels: prometheus.Labels{"slots": slots},
		}),
	}
}

// interactiveDeferral is shorter than the shared slots' delay: somebody
// waits for the task.
func interactiveDeferral() time.Duration {
	return 200*time.Millisecond + rand.N(300*time.Millisecond) //nolint:gosec // jitter
}

// countedApart reports whether a task on the shared slots is measured against
// the tenant's other tasks of its type instead of all of them.
func countedApart(taskType string) bool {
	switch taskType {
	case "ai:reply", "campaign:dispatch", "whatsapp:webhook":
		return true
	}
	return false
}

type apartKey struct {
	tenant   uuid.UUID
	taskType string
}

// line paces the return of a tenant's deferred tasks. Sent back all at the same
// moment, hundreds of them would find the few slots of their tenant taken
// again and leave those idle until the next wave: a campaign alone on a worker
// then sends one message per slot and second.
//
// asynq keeps the time a task returns in whole seconds, rounded down: those due
// in the same second return together when it begins, and one due in the current
// second returns when the server next looks (sharedDelayed). So each second
// gets as many tasks as the slots can take in it, and those of them that find
// no slot yet look again within it.
type line struct {
	took time.Duration // how long the tenant's tasks run, on average, but those counted apart
	last time.Time     // when the last one in line returns
	look time.Time     // the current look, and how many wait for the next
	near int
}

const (
	// maxLine bounds the wait of a deferred task: slots may get free sooner
	// than the average says. Whoever stands behind returns at any time in its
	// second half.
	maxLine = 5 * time.Second
	// unknownTook is assumed until a task of the tenant has ended.
	unknownTook = 100 * time.Millisecond
	// atOnce is the shortest delay RetryDelay honours.
	atOnce = time.Nanosecond
)

// deferral is how long a task of tenant id over limit waits.
func (l *TenantLimiter) deferral(id uuid.UUID, limit int, now time.Time) time.Duration {
	if l.delay != nil {
		return l.delay()
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	n := l.line(id)
	// How often one of the slots gets free that the tenant holds when it is
	// alone, less a little: no slot shall wait for a task.
	step := max(n.took*4/5/time.Duration(max(1, l.concurrency-l.Headroom(limit))), time.Millisecond)
	next := now.Truncate(time.Second).Add(time.Second)
	if look := now.Truncate(sharedDelayed); !look.Equal(n.look) {
		n.look, n.near = look, 0
	}
	if time.Duration(n.near+1)*step <= next.Sub(now) {
		n.near++
		return atOnce
	}
	if n.last.Before(next) {
		n.last = next
	}
	if n.last.Sub(now) > maxLine {
		return maxLine/2 + rand.N(maxLine/2) //nolint:gosec // jitter
	}
	n.last = n.last.Add(step)
	return n.last.Sub(now)
}

func (l *TenantLimiter) line(id uuid.UUID) *line {
	n := l.lines[id]
	if n == nil {
		n = &line{took: unknownTook}
		l.lines[id] = n
	}
	return n
}

// ran notes how long a task of tenant id ran.
func (l *TenantLimiter) ran(id uuid.UUID, took time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	n := l.line(id)
	n.took += (took - n.took) / 16
}

// Register adds the limiter's metrics to reg.
func (l *TenantLimiter) Register(reg prometheus.Registerer) { reg.MustRegister(l.deferred) }

// Limit is the number of handler slots one tenant may hold.
func (l *TenantLimiter) Limit(ctx context.Context) int {
	s := MaxTenantShare
	if l.share != nil {
		s = l.share(ctx)
	}
	if math.IsNaN(s) || s <= 0 {
		s = MaxTenantShare
	}
	s = math.Min(math.Max(s, MinTenantShare), MaxTenantShare)
	return max(1, int(math.Ceil(float64(l.concurrency)*s)))
}

// Headroom is the number of slots a tenant over its share must leave idle:
// half of the slots outside the share (at least one).
func (l *TenantLimiter) Headroom(limit int) int {
	return max(1, (l.concurrency-limit+1)/2)
}

// Acquire takes a slot for tenant id while it holds fewer than limit, or,
// beyond that, while taking it leaves the headroom idle. force takes it
// regardless (a task on its last attempt: deferring it would archive it,
// since asynq archives a task whose retries are spent whatever the error).
func (l *TenantLimiter) Acquire(id uuid.UUID, limit int, force bool) bool {
	return l.acquire(id, limit, force, "")
}

func (l *TenantLimiter) acquire(id uuid.UUID, limit int, force bool, apart string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	mine := l.running[id]
	if apart != "" {
		mine = l.apart[apartKey{id, apart}]
	}
	if !force && limit < l.concurrency && mine >= limit && l.concurrency-l.total-1 < l.Headroom(limit) {
		return false
	}
	if apart != "" {
		l.apart[apartKey{id, apart}]++
	}
	l.running[id]++
	l.total++
	return true
}

// Release returns a slot of tenant id.
func (l *TenantLimiter) Release(id uuid.UUID) { l.release(id, "") }

func (l *TenantLimiter) release(id uuid.UUID, apart string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if apart != "" {
		if l.apart[apartKey{id, apart}]--; l.apart[apartKey{id, apart}] <= 0 {
			delete(l.apart, apartKey{id, apart})
		}
	}
	if l.running[id] == 0 {
		return
	}
	l.total--
	if l.running[id] == 1 {
		delete(l.running, id)
		if n := l.lines[id]; n != nil && n.last.Before(time.Now()) {
			delete(l.lines, id) // nobody stands in it
		}
		return
	}
	l.running[id]--
}

// Running returns how many tasks of tenant id run now.
func (l *TenantLimiter) Running(id uuid.UUID) int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.running[id]
}

// Middleware applies the limit to every task with a tenant.
func (l *TenantLimiter) Middleware(next asynq.Handler) asynq.Handler {
	return asynq.HandlerFunc(func(ctx context.Context, t *asynq.Task) error {
		id, ok := TaskTenant(t)
		if !ok {
			return next.ProcessTask(ctx, t)
		}
		retried, _ := asynq.GetRetryCount(ctx)
		maxRetry, okMax := asynq.GetMaxRetry(ctx)
		last := okMax && retried >= maxRetry
		apart, limit := "", l.Limit(ctx)
		if l.byType != nil && l.byType(t.Type()) {
			apart = t.Type()
		}
		if !l.acquire(id, limit, last, apart) {
			l.deferred.Inc()
			return &RetryAfterError{After: l.deferral(id, limit, time.Now()), Reason: "tenant at its share of the worker"}
		}
		defer func(start time.Time) {
			if apart == "" {
				l.ran(id, time.Since(start))
			}
			l.release(id, apart)
		}(time.Now())
		return next.ProcessTask(ctx, t)
	})
}
