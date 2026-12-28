// Package system checks the installation: whether every component of the
// stack is up and talking to each other (the platform admin's system
// health page and the internal /status endpoint), and the failed jobs.
// Companies never see it: the installation's internals are the platform's.
package system

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5/pgxpool"
	goredis "github.com/redis/go-redis/v9"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/centrifugo"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/health"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/lock"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/scheduler"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Monitor answers the uptime monitor's probes and the public status
// (internal/modules/status) for the system health page.
type Monitor func(ctx context.Context) ([]api.MonitorProbe, api.PublicStatus, error)

// Handler serves the system health page and the failed-jobs (dead letter)
// view.
type Handler struct {
	version string
	checker *health.Checker
	jobs    *FailedJobs
	q       *db.Queries
	log     *slog.Logger
	pool    *pgxpool.Pool
	rdb     goredis.UniversalClient
	insp    *asynq.Inspector
	monitor Monitor
}

// NewHandler wires every component check.
func NewHandler(version string, pool *pgxpool.Pool, rdb goredis.UniversalClient, insp *asynq.Inspector, cf *centrifugo.Client, log *slog.Logger) *Handler {
	c := health.NewChecker(3*time.Second).
		Add("postgres", health.Postgres(pool)).
		Add("schema", schemaCheck(pool)).
		Add("redis", health.Redis(rdb)).
		Add("worker", workerCheck(insp)).
		Add("scheduler", schedulerCheck(rdb)).
		Add("centrifugo", centrifugoCheck(cf))
	return &Handler{version: version, checker: c, jobs: NewFailedJobs(insp), q: db.New(pool), log: log, pool: pool, rdb: rdb, insp: insp}
}

// AddCheck adds a component check (e.g. storage) to the health page and
// the internal /status endpoint. Call it before serving.
func (h *Handler) AddCheck(name string, c health.Check) { h.checker.Add(name, c) }

// SetMonitor connects the uptime monitor. Call it before serving.
func (h *Handler) SetMonitor(m Monitor) { h.monitor = m }

// FailedJobs is the dead letter, for the platform admin panel
// (PlatformScope) and tests.
func (h *Handler) FailedJobs() *FailedJobs { return h.jobs }

// FailedJobsTotal is the number of ctx's tenant's failed jobs in every
// queue.
func (h *Handler) FailedJobsTotal(ctx context.Context) (int, error) {
	sc, err := TenantScope(ctx)
	if err != nil {
		return 0, err
	}
	counts, err := h.jobs.Count(sc)
	total := 0
	for _, n := range counts {
		total += n
	}
	return total, err
}

// GetPlatformSystemHealth implements api.ServerInterface: every component
// check with its detail, the queues, the failed jobs of every company,
// versions and the monitor's probes. Platform admins only (the guard).
func (h *Handler) GetPlatformSystemHealth(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	results, ok := h.checker.Run(ctx)
	out := api.PlatformSystemHealth{Version: h.version, Healthy: ok, CheckedAt: time.Now().UTC(),
		Components: make(map[string]api.ComponentStatus, len(results)), Probes: []api.MonitorProbe{}}
	out.Versions.App = h.version
	out.FailedJobs.ByQueue = map[string]int{}
	for k, v := range results {
		c := api.ComponentStatus{Status: api.ComponentStatusStatus(v.Status), Detail: v.Detail}
		if v.Error != "" {
			e := v.Error
			c.Error = &e
		}
		out.Components[k] = c
		switch d := v.Detail.(type) {
		case database.SchemaStatus:
			out.Versions.SchemaCurrent, out.Versions.SchemaTarget = &d.Current, &d.Target
		case []centrifugo.NodeInfo:
			if len(d) > 0 {
				out.Versions.Centrifugo = &d[0].Version
			}
		}
	}
	if counts, err := h.jobs.Count(PlatformScope()); err == nil {
		for q, n := range counts {
			out.FailedJobs.ByQueue[q] = n
			out.FailedJobs.Total += int64(n)
		}
	}
	if out.Versions.SchemaCurrent == nil {
		if st, err := database.Status(tenant.System(ctx), h.pool); err == nil {
			out.Versions.SchemaCurrent, out.Versions.SchemaTarget = &st.Current, &st.Target
		}
	}
	out.Queues = h.queues()
	out.Versions.Postgres, out.Versions.Redis = h.serverVersions(ctx)
	if h.monitor != nil {
		probes, st, err := h.monitor(ctx)
		if err != nil {
			h.log.WarnContext(ctx, "monitor state", "err", err)
		} else {
			out.Probes, out.Status = probes, st
		}
	}
	if out.Status.Components == nil {
		out.Status = api.PublicStatus{Status: api.StatusLevelOperational, Components: []api.PublicStatusComponent{},
			Incidents: []api.PublicStatusIncident{}, Maintenances: []api.PublicStatusIncident{}, UpdatedAt: out.CheckedAt}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// queues reads every queue's counters (the inspector takes no context).
func (h *Handler) queues() []api.QueueHealth {
	out := []api.QueueHealth{}
	for _, q := range queue.AllQueues {
		info, err := h.insp.GetQueueInfo(q)
		if err != nil {
			continue // a queue that never had a task does not exist yet
		}
		out = append(out, api.QueueHealth{Name: q, Pending: info.Pending, Active: info.Active, Scheduled: info.Scheduled,
			Retry: info.Retry, Archived: info.Archived, LatencySeconds: info.Latency.Seconds(), Paused: info.Paused})
	}
	return out
}

// serverVersions are PostgreSQL's and Redis's versions (nil when unknown).
func (h *Handler) serverVersions(ctx context.Context) (pg, redis *string) {
	var v string
	if err := h.pool.QueryRow(tenant.System(ctx), "SHOW server_version").Scan(&v); err == nil {
		pg = &v
	}
	if info, err := h.rdb.Info(ctx, "server").Result(); err == nil {
		for _, line := range strings.Split(info, "\n") {
			if rv, ok := strings.CutPrefix(strings.TrimSpace(line), "redis_version:"); ok {
				redis = &rv
			}
		}
	}
	return pg, redis
}

// ReadyHandler serves the same checks on the internal port: 200 only when
// every component — including worker, scheduler and Centrifugo — is healthy.
func (h *Handler) ReadyHandler(w http.ResponseWriter, r *http.Request) { h.checker.ReadyHandler(w, r) }

func schemaCheck(pool *pgxpool.Pool) health.Check {
	return func(ctx context.Context) (any, error) {
		st, err := database.Status(ctx, pool)
		if err != nil {
			return nil, err
		}
		if !st.UpToDate() {
			return st, errors.New("migrations pending")
		}
		return st, nil
	}
}

type workerDetail struct {
	Servers int `json:"servers"`
	Workers int `json:"active_tasks"`
	// Interactive is the number of slots that run replies and customers'
	// messages.
	Interactive int `json:"interactive_slots"`
	// Unserved are the message queues no worker process listens to.
	Unserved []string       `json:"unserved_queues,omitempty"`
	Queues   map[string]int `json:"pending_by_queue"`
}

// workersOf sums up the connected servers. A worker process runs two of
// them (queue.Workers) and counts once.
func workersOf(servers []*asynq.ServerInfo) workerDetail {
	type process struct {
		host string
		pid  int
	}
	processes, served := map[process]bool{}, map[string]bool{}
	d := workerDetail{Queues: map[string]int{}}
	for _, s := range servers {
		processes[process{s.Host, s.PID}] = true
		d.Workers += len(s.ActiveWorkers)
		for q := range s.Queues {
			served[q] = true
		}
		if _, ok := s.Queues[queue.Critical]; ok {
			d.Interactive += s.Concurrency
		}
	}
	d.Servers = len(processes)
	// Messages and their delivery reports stop when one of these is left
	// out of every WORKER_QUEUES.
	for _, q := range []string{queue.Critical, queue.Campaigns} {
		if !served[q] {
			d.Unserved = append(d.Unserved, q)
		}
	}
	return d
}

func (d workerDetail) err() error {
	switch {
	case d.Servers == 0:
		return errors.New("no worker process is connected to the queue")
	case len(d.Unserved) > 0:
		return fmt.Errorf("no worker process serves %s (WORKER_QUEUES)", strings.Join(d.Unserved, ", "))
	}
	return nil
}

func workerCheck(insp *asynq.Inspector) health.Check {
	return func(ctx context.Context) (any, error) {
		type result struct {
			d   workerDetail
			err error
		}
		ch := make(chan result, 1)
		go func() { // the inspector API takes no context
			servers, err := insp.Servers()
			if err != nil {
				ch <- result{err: err}
				return
			}
			d := workersOf(servers)
			for _, q := range queue.AllQueues {
				if info, err := insp.GetQueueInfo(q); err == nil {
					d.Queues[q] = info.Pending
				}
			}
			ch <- result{d: d}
		}()
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case r := <-ch:
			if r.err != nil {
				return nil, r.err
			}
			return r.d, r.d.err()
		}
	}
}

func schedulerCheck(rdb goredis.UniversalClient) health.Check {
	return func(ctx context.Context) (any, error) {
		held, err := lock.IsHeldByAnyone(ctx, rdb, scheduler.LeaderKey)
		if err != nil {
			return nil, err
		}
		if !held {
			return map[string]bool{"leader": false}, errors.New("no scheduler holds the leader lease")
		}
		return map[string]bool{"leader": true}, nil
	}
}

func centrifugoCheck(cf *centrifugo.Client) health.Check {
	return func(ctx context.Context) (any, error) {
		nodes, err := cf.Info(ctx)
		if err != nil {
			return nil, err
		}
		if len(nodes) == 0 {
			return nil, errors.New("no centrifugo nodes reported")
		}
		return nodes, nil
	}
}

// WorkerCheck fails when no worker process is connected to the queue.
func WorkerCheck(insp *asynq.Inspector) health.Check { return workerCheck(insp) }

// SchedulerCheck fails when no scheduler holds the leader lease.
func SchedulerCheck(rdb goredis.UniversalClient) health.Check { return schedulerCheck(rdb) }

// CentrifugoCheck fails when Centrifugo does not answer.
func CentrifugoCheck(cf *centrifugo.Client) health.Check { return centrifugoCheck(cf) }

// Pending is each queue's pending tasks (queues never used are left out).
func Pending(insp *asynq.Inspector) func() (map[string]int, error) {
	return func() (map[string]int, error) {
		out := map[string]int{}
		for _, q := range queue.AllQueues {
			if info, err := insp.GetQueueInfo(q); err == nil {
				out[q] = info.Pending
			}
		}
		return out, nil
	}
}
