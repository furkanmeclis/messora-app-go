package errtrack

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Sources and kinds of errors.
const (
	SourceServer = "server"
	SourceWorker = "worker"
	SourceWeb    = "web"

	KindPanic     = "panic"
	KindError     = "error"
	KindUnhandled = "unhandled"
	KindRejection = "rejection"
)

// Limits of what is stored.
const (
	maxMessage = 1000
	maxStack   = 16000
	maxRoute   = 300
)

// Retention is how long a group not seen is kept.
const Retention = 30 * 24 * time.Hour

// Event is one error occurrence.
type Event struct {
	Source, Kind string
	Message      string
	Stack        string
	Route        string
	RequestID    string
}

// Group is a fingerprint's row.
type Group struct {
	ID          uuid.UUID
	Fingerprint string
	Source      string
	Kind        string
	Message     string
	Route       string
	Stack       string
	Request     string
	Release     string
	Count       int64
	Status      string
	FirstSeen   time.Time
	LastSeen    time.Time
}

// Recorder stores error events. Record never blocks the caller: events go
// through a bounded buffer to one writer goroutine (dropped when full).
type Recorder struct {
	pool    *pgxpool.Pool
	release string
	log     *slog.Logger
	alerts  alerts.Raiser
	now     func() time.Time
	// sync writes inline (tests).
	sync bool

	once sync.Once
	ch   chan Event
}

// New returns a recorder; release is the running version.
func New(pool *pgxpool.Pool, release string, raiser alerts.Raiser, log *slog.Logger) *Recorder {
	if log == nil {
		log = slog.Default()
	}
	return &Recorder{pool: pool, release: release, log: log, alerts: raiser, now: time.Now, ch: make(chan Event, 256)}
}

// Synchronous makes Record write before it returns (tests).
func (r *Recorder) Synchronous() *Recorder { r.sync = true; return r }

// SetClock replaces the clock (tests).
func (r *Recorder) SetClock(now func() time.Time) { r.now = now }

// Record queues ev (scrubbed and grouped when stored).
func (r *Recorder) Record(ev Event) {
	if r == nil {
		return
	}
	if r.sync {
		if _, _, err := r.Store(context.Background(), ev); err != nil {
			r.log.Warn("store error event", "err", err)
		}
		return
	}
	r.once.Do(func() { go r.loop() })
	select {
	case r.ch <- ev:
	default: // a storm of errors: drop rather than slow requests down
	}
}

func (r *Recorder) loop() {
	for ev := range r.ch {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		if _, _, err := r.Store(ctx, ev); err != nil {
			r.log.Warn("store error event", "err", err)
		}
		cancel()
	}
}

func clip(s string, n int) string {
	if len(s) <= n {
		return s
	}
	s = s[:n]
	for !utf8.ValidString(s) {
		s = s[:len(s)-1]
	}
	return s
}

// Store scrubs ev, adds it to its group and reports whether the group is
// new (or was resolved and came back): such a group raises an error_new
// alert.
func (r *Recorder) Store(ctx context.Context, ev Event) (Group, bool, error) {
	ctx = tenant.System(context.WithoutCancel(ctx))
	msg := clip(strings.TrimSpace(Scrub(ev.Message)), maxMessage)
	if msg == "" {
		msg = "(no message)"
	}
	stack := clip(Scrub(ev.Stack), maxStack)
	route := clip(Scrub(ev.Route), maxRoute)
	fp := Fingerprint(ev.Source, ev.Kind, msg, stack)
	now := r.now()
	var g Group
	var inserted bool
	var prevStatus string
	err := r.pool.QueryRow(ctx, `WITH prev AS (SELECT status FROM error_events WHERE fingerprint = $1)
		INSERT INTO error_events AS e (fingerprint, source, kind, message, route, sample_stack, sample_request, release, first_seen, last_seen)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
		ON CONFLICT (fingerprint) DO UPDATE SET count = e.count + 1, last_seen = EXCLUDED.last_seen, message = EXCLUDED.message,
		  route = EXCLUDED.route, sample_stack = EXCLUDED.sample_stack, sample_request = EXCLUDED.sample_request,
		  release = EXCLUDED.release, status = CASE WHEN e.status = 'resolved' THEN 'open' ELSE e.status END
		RETURNING id, fingerprint, source, kind, message, route, sample_stack, sample_request, release, count, status, first_seen,
		  last_seen, (xmax = 0), coalesce((SELECT status FROM prev), '')`,
		fp, ev.Source, ev.Kind, msg, route, stack, clip(ev.RequestID, 200), clip(r.release, 100), now).
		Scan(&g.ID, &g.Fingerprint, &g.Source, &g.Kind, &g.Message, &g.Route, &g.Stack, &g.Request, &g.Release, &g.Count, &g.Status,
			&g.FirstSeen, &g.LastSeen, &inserted, &prevStatus)
	if err != nil {
		return Group{}, false, err
	}
	fresh := inserted || prevStatus == "resolved"
	if fresh && r.alerts != nil {
		title := clip(g.Message, 120)
		kindEN, kindTR := "New error", "Yeni hata"
		if !inserted {
			kindEN, kindTR = "Error is back", "Hata yeniden görüldü"
		}
		if _, err := r.alerts.Raise(ctx, alerts.Alert{Kind: alerts.ErrorNew, Key: "error:" + g.Fingerprint,
			Title: kindEN + ": " + title, TitleTR: kindTR + ": " + title, PanelPath: "/errors/" + g.ID.String(),
			Fields: []alerts.Field{{Label: "Source", LabelTR: "Kaynak", Value: g.Source}, {Label: "Kind", LabelTR: "Tür", Value: g.Kind},
				{Label: "Route", LabelTR: "Yol", Value: g.Route, Mono: true}, {Label: "Release", LabelTR: "Sürüm", Value: g.Release, Mono: true}}}); err != nil {
			r.log.Warn("raise error alert", "err", err)
		}
	}
	return g, fresh, nil
}

// Reporter is the httpx reporter of the API's panics and 500 answers.
func (r *Recorder) Reporter() httpx.Reporter {
	return func(_ context.Context, rep httpx.ErrorReport) {
		kind := KindError
		if rep.Kind == "panic" {
			kind = KindPanic
		}
		route := rep.Route
		if route != "" && rep.Method != "" {
			route = rep.Method + " " + route
		}
		r.Record(Event{Source: SourceServer, Kind: kind, Message: rep.Message, Stack: rep.Stack, Route: route, RequestID: rep.RequestID})
	}
}

// TaskMiddleware records panics of background tasks (asynq turns them
// into errors and retries the task).
func (r *Recorder) TaskMiddleware(next asynq.Handler) asynq.Handler {
	return asynq.HandlerFunc(func(ctx context.Context, t *asynq.Task) (err error) {
		defer func() {
			if p := recover(); p != nil {
				r.Record(Event{Source: SourceWorker, Kind: KindPanic, Message: fmt.Sprint(p), Stack: stackTrace(), Route: t.Type()})
				panic(p)
			}
		}()
		return next.ProcessTask(ctx, t)
	})
}

// Prune removes groups not seen for Retention.
func (r *Recorder) Prune(ctx context.Context) error {
	_, err := r.pool.Exec(tenant.System(ctx), `DELETE FROM error_events WHERE last_seen < $1`, r.now().Add(-Retention))
	return err
}
