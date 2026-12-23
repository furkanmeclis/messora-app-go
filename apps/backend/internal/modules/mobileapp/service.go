package mobileapp

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Options configure the service.
type Options struct {
	// Store holds the source maps (the private store).
	Store storage.Store
	// TempDir is the writable scratch directory for uploads (the
	// container's root filesystem is read-only); empty means os.TempDir.
	TempDir string
	// Limiter bounds the error reports of one installation.
	Limiter *ratelimit.Limiter
	// Alerts tells the platform admins about a new (or regressed) issue.
	Alerts alerts.Raiser
	Logger *slog.Logger
	// Viewer describes the caller as a viewer of the inbox (nil: without
	// Departments mode).
	Viewer func(ctx context.Context, p *principal.Principal) (conversations.Viewer, error)
}

// Service is the module's logic.
type Service struct {
	pool *pgxpool.Pool
	o    Options
	log  *slog.Logger
	now  func() time.Time

	mu            sync.Mutex
	versions      Versions
	versionsUntil time.Time

	maps *mapCache

	// sync stores reports before Ingest returns (tests); otherwise one
	// goroutine stores them from a bounded queue.
	sync  bool
	once  sync.Once
	queue chan []Report
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{pool: pool, o: o, log: o.Logger, now: time.Now, maps: newMapCache(mapCacheBytes),
		queue: make(chan []Report, 64)}
}

// Synchronous makes Ingest store reports before it returns (tests).
func (s *Service) Synchronous() *Service { s.sync = true; return s }

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

// Retention is how long reports are kept; an issue without reports for
// that long goes too.
const Retention = 90 * 24 * time.Hour

// Prune removes reports and issues older than Retention (the monitor's
// maintenance).
func (s *Service) Prune(ctx context.Context) error {
	cutoff := s.now().Add(-Retention)
	ctx = systemCtx(ctx)
	if _, err := s.pool.Exec(ctx, `DELETE FROM mobile_error_events WHERE received_at < $1`, cutoff); err != nil {
		return err
	}
	_, err := s.pool.Exec(ctx, `DELETE FROM mobile_error_issues WHERE last_seen < $1`, cutoff)
	return err
}
