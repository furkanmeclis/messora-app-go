package queue

import (
	"context"
	"maps"
	"sync"
	"time"

	"github.com/hibiken/asynq"
	"github.com/prometheus/client_golang/prometheus"
	goredis "github.com/redis/go-redis/v9"
)

// An asynq server looks for tasks again only after its poll interval when
// its queues were empty. A reply passes the queue several times (webhook,
// automation, send), so its slots look often; that costs Redis one small
// script call each time.
const (
	interactivePoll    = 100 * time.Millisecond
	interactiveDelayed = 250 * time.Millisecond
	sharedPoll         = 250 * time.Millisecond
	sharedDelayed      = 250 * time.Millisecond
)

// WorkersOptions configures NewWorkers.
type WorkersOptions struct {
	// ServerOptions are those of the shared slots: Concurrency handlers for
	// every queue in Queues but Critical.
	ServerOptions
	// Interactive is the number of handler slots that run Critical and
	// nothing else (0 = Concurrency).
	Interactive int
}

// Workers runs a worker process's queues (docs/ARCHITECTURE.md §10): the
// interactive work (Critical) on slots of its own, everything else on the
// shared ones. A weight in WORKER_QUEUES only orders waiting tasks; when a
// campaign's sends and delivery reports hold the slots, a reply would still
// wait for one of them. With its own slots it never does.
type Workers struct {
	servers []*asynq.Server
}

// NewWorkers builds the servers. A process whose Queues leave Critical out
// has no interactive slots; one that only has Critical has no shared ones.
func NewWorkers(rdb goredis.UniversalClient, o WorkersOptions) *Workers {
	w := &Workers{}
	interactive, shared := split(o)
	if interactive != nil {
		w.servers = append(w.servers, NewServer(rdb, *interactive))
	}
	if shared != nil {
		w.servers = append(w.servers, NewServer(rdb, *shared))
	}
	return w
}

// Slots is how many tasks the process runs at once, on all its servers.
func (o WorkersOptions) Slots() int {
	n := 0
	interactive, shared := split(o)
	for _, s := range []*ServerOptions{interactive, shared} {
		if s != nil {
			n += s.Concurrency
		}
	}
	return n
}

func split(o WorkersOptions) (interactive, shared *ServerOptions) {
	if weight, ok := o.Queues[Critical]; ok {
		i := o.ServerOptions
		i.Queues = map[string]int{Critical: weight}
		if o.Interactive > 0 {
			i.Concurrency = o.Interactive
		}
		i.PollInterval, i.DelayedInterval = interactivePoll, interactiveDelayed
		interactive = &i
	}
	rest := maps.Clone(o.Queues)
	delete(rest, Critical)
	if len(rest) > 0 {
		s := o.ServerOptions
		s.Queues, s.PollInterval, s.DelayedInterval = rest, sharedPoll, sharedDelayed
		shared = &s
	}
	return interactive, shared
}

// Start starts every server with h; when one fails, none is left running.
func (w *Workers) Start(h asynq.Handler) error {
	for i, s := range w.servers {
		if err := s.Start(h); err != nil {
			for _, started := range w.servers[:i] {
				started.Shutdown()
			}
			return err
		}
	}
	return nil
}

// Shutdown stops pulling tasks and waits for the running ones, on all
// servers at the same time (each up to its ShutdownTimeout).
func (w *Workers) Shutdown() {
	var wg sync.WaitGroup
	for _, s := range w.servers {
		wg.Go(s.Shutdown)
	}
	wg.Wait()
}

// Limiters are the tenant limits of a process's slots: the interactive and
// the shared ones are counted apart, so a tenant's campaign never uses up
// what its replies may run, and a flood of one tenant's interactive work
// (say, thousands of messages through the API) still leaves slots to the
// other tenants.
type Limiters struct {
	interactive, shared *TenantLimiter
}

// NewLimiters limits each tenant to share(ctx) of either kind of slots.
func NewLimiters(o WorkersOptions, share func(context.Context) float64) *Limiters {
	n := o.Interactive
	if n <= 0 {
		n = o.Concurrency
	}
	l := &Limiters{interactive: newTenantLimiter(n, share, "interactive"), shared: newTenantLimiter(o.Concurrency, share, "shared")}
	l.interactive.delay, l.interactive.byType = interactiveDeferral, nil
	return l
}

// Register adds the limiters' metrics to reg.
func (l *Limiters) Register(reg prometheus.Registerer) {
	l.interactive.Register(reg)
	l.shared.Register(reg)
}

// Middleware applies the limit of the slots a task runs on.
func (l *Limiters) Middleware(next asynq.Handler) asynq.Handler {
	interactive, shared := l.interactive.Middleware(next), l.shared.Middleware(next)
	return asynq.HandlerFunc(func(ctx context.Context, t *asynq.Task) error {
		if q, _ := asynq.GetQueueName(ctx); q == Critical {
			return interactive.ProcessTask(ctx, t)
		}
		return shared.ProcessTask(ctx, t)
	})
}
