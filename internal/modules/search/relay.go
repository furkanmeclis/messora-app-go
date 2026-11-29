package search

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus"

	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// RelayOptions configures a Relay.
type RelayOptions struct {
	// Batch is how many queued records one round claims (default 1000).
	Batch int
	// PerTask is how many records one search:sync task carries (default 200).
	PerTask int
	// Poll is the pause after a round that found less than a batch.
	Poll       time.Duration
	Logger     *slog.Logger
	Registerer prometheus.Registerer
}

// Relay drains search_outbox into tenant-tagged search:sync tasks. Its pool
// is the system pool (it reads every tenant's queue). While the engine is
// down it leaves the queue alone: the rows wait, coalesced per record, and
// are indexed when it is back. Without an engine it empties the queue (a
// later reconcile reindexes everything anyway).
type Relay struct {
	pool   *pgxpool.Pool
	client *asynq.Client
	engine *Engine
	o      RelayOptions

	relayed prometheus.Counter
	backlog prometheus.Gauge
}

// NewRelay returns the relay; Run it in its own goroutine.
func NewRelay(sysPool *pgxpool.Pool, client *asynq.Client, engine *Engine, o RelayOptions) *Relay {
	if o.Batch <= 0 {
		o.Batch = 1000
	}
	if o.PerTask <= 0 {
		o.PerTask = 200
	}
	if o.Poll <= 0 {
		o.Poll = 500 * time.Millisecond
	}
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	r := &Relay{pool: sysPool, client: client, engine: engine, o: o,
		relayed: prometheus.NewCounter(prometheus.CounterOpts{Name: "messora_search_relayed_total", Help: "Changed records handed to search:sync tasks."}),
		backlog: prometheus.NewGauge(prometheus.GaugeOpts{Name: "messora_search_backlog", Help: "Records waiting in search_outbox (last round)."}),
	}
	if o.Registerer != nil {
		o.Registerer.MustRegister(r.relayed, r.backlog)
	}
	return r
}

// Run drains until ctx ends.
func (r *Relay) Run(ctx context.Context) error {
	ctx = tenant.System(ctx)
	for {
		wait := r.o.Poll
		n, err := r.Round(ctx)
		switch {
		case errors.Is(err, errEngineDown):
			wait = 5 * time.Second
		case err != nil && ctx.Err() == nil:
			r.o.Logger.WarnContext(ctx, "search relay", "err", err)
			wait = 2 * time.Second
		case n >= r.o.Batch:
			wait = 0
		}
		if wait > 0 {
			select {
			case <-ctx.Done():
				return nil
			case <-time.After(wait):
			}
		} else if ctx.Err() != nil {
			return nil
		}
	}
}

var errEngineDown = errors.New("search: engine unavailable")

// Round claims up to one batch and enqueues it; it returns how many
// records it handled.
func (r *Relay) Round(ctx context.Context) (int, error) {
	ctx = tenant.System(ctx)
	if r.engine != nil {
		if !r.engine.Healthy(ctx) {
			return 0, errEngineDown
		}
		if !r.engine.Ensured() {
			if err := r.engine.EnsureIndexes(ctx); err != nil {
				return 0, err
			}
		}
	}
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	rows, err := tx.Query(ctx, `DELETE FROM search_outbox WHERE (tenant_id, entity, entity_id) IN (
			SELECT tenant_id, entity, entity_id FROM search_outbox ORDER BY queued_at LIMIT $1 FOR UPDATE SKIP LOCKED)
		RETURNING tenant_id, entity, entity_id`, r.o.Batch)
	if err != nil {
		return 0, err
	}
	byTenant := map[uuid.UUID][]Item{}
	n := 0
	for rows.Next() {
		var t uuid.UUID
		var it Item
		if err := rows.Scan(&t, &it.Entity, &it.ID); err != nil {
			rows.Close()
			return 0, err
		}
		byTenant[t] = append(byTenant[t], it)
		n++
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, err
	}
	if r.engine != nil {
		for t, items := range byTenant {
			for len(items) > 0 {
				k := min(len(items), r.o.PerTask)
				b, _ := json.Marshal(SyncPayload{Items: items[:k]})
				// Rolled back with the claim when enqueueing fails; tasks
				// already enqueued are harmless repeats (idempotent).
				if err := queue.EnqueueFor(ctx, r.client, t, TypeSync, b); err != nil {
					return 0, fmt.Errorf("search: enqueue sync: %w", err)
				}
				items = items[k:]
			}
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	r.relayed.Add(float64(n))
	if n > 0 {
		var left int64
		if err := r.pool.QueryRow(ctx, `SELECT count(*) FROM (SELECT 1 FROM search_outbox LIMIT 100000) s`).Scan(&left); err == nil {
			r.backlog.Set(float64(left))
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return n, err
		}
	}
	return n, nil
}
