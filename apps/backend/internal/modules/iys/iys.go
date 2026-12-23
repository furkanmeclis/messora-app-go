// Package iys is the İYS extension (docs/IYS.md): the company's İYS
// settings and integrator credentials, the status lookup behind
// consent.MarketingGuard, the opt-out reports to İYS, the marketing
// template checks, the evidence export and the platform requirement.
//
// The extension is built in (extensions/iys, runtime: builtin): the core
// calls it through consent.MarketingGuard and consent.ObserveOptOuts.
package iys

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/platformcfg"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Key is the extension's key.
const Key = "iys"

// Notifier delivers the İYS notifications (notify kinds iys.*) in tx. to
// empty: everyone who manages İYS (owners and admins).
type Notifier interface {
	NotifyIYS(ctx context.Context, tx outbox.DBTX, kind string, to []uuid.UUID, params map[string]string, link string) error
}

// notifySend is the default Notifier: the notification centre.
type notifySend struct{}

func (notifySend) NotifyIYS(ctx context.Context, tx outbox.DBTX, kind string, to []uuid.UUID, params map[string]string, link string) error {
	e := notify.Event{Kind: notify.Kind(kind), Users: to, Params: params, Link: link}
	if len(to) == 0 {
		e.Permission = PermissionManage
	}
	return notify.Send(ctx, tx, e)
}

// Permissions of the İYS pages.
const (
	PermissionRead   = "iys.read"
	PermissionManage = "iys.manage"
)

// Options are the service's dependencies.
type Options struct {
	Sealer *crypto.Sealer
	// HTTP is the client of the integrator calls (safehttp in production).
	HTTP *http.Client
	// Plans answers the tenant's plan (the extension's state).
	Plans func() entitlements.Provider
	// Runtime holds the platform settings (the İYS requirement).
	Runtime *platformcfg.Source
	// PlatformTx runs fn as the platform role (platform admin endpoints).
	PlatformTx func(ctx context.Context, fn func(q *db.Queries) error) error
	// InvalidateRuntime drops this replica's cached platform settings.
	InvalidateRuntime func()
	Notifier          Notifier
	// WebhookBaseURL is the hooks host (NetGSM's consent-change address).
	WebhookBaseURL string
	// BaseURLs override the integrators' API addresses (tests).
	BaseURLs map[string]string
	Logger   *slog.Logger
	Now      func() time.Time
}

// Service is the İYS module.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	o    Options
	enf  *Enforcement
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.Notifier == nil {
		o.Notifier = notifySend{}
	}
	if o.HTTP == nil {
		o.HTTP = safehttp.New(safehttp.Options{Timeout: 15 * time.Second, MaxResponseBytes: 1 << 20}).HTTPClient()
	}
	s := &Service{pool: pool, o: o}
	if pool != nil {
		s.q = db.New(pool)
	}
	s.enf = NewEnforcement(func(ctx context.Context) bool { return o.Runtime.Get(ctx).IYS.Required },
		func(ctx context.Context, id uuid.UUID) (bool, error) {
			if s.q == nil {
				return false, nil
			}
			return s.q.IsIysExempt(ctx, id)
		})
	return s
}

// UseEndpoints points the integrator calls at another client and base URLs
// (tests and staging fakes); call it before the service is used.
func (s *Service) UseEndpoints(c *http.Client, bases map[string]string) {
	s.o.HTTP, s.o.BaseURLs = c, bases
}

// Enforcement is the platform requirement.
func (s *Service) Enforcement() *Enforcement { return s.enf }

// tx runs fn in a transaction of the context's tenant.
func (s *Service) tx(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	return database.InTx(ctx, s.pool, func(tx pgx.Tx) error { return fn(tx, s.q.WithTx(tx)) })
}

// extensionState is the İYS extension's state in the tenant: "" when the
// plan has no extension system (every built-in is then available).
func (s *Service) extensionState(ctx context.Context, tenantID uuid.UUID) (entitlements.ExtState, error) {
	if s.o.Plans == nil {
		return "", nil
	}
	p, err := s.o.Plans().Limits(ctx, tenantID)
	if err != nil {
		return "", err
	}
	return p.Extension(Key), nil
}

// active reports whether the extension may run in the tenant.
func active(st entitlements.ExtState) bool { return st == "" || st == entitlements.ExtActive }

// ensureActive refuses with 403 EXTENSION_NOT_ACTIVE when the extension
// is not active in the request's tenant.
func (s *Service) ensureActive(ctx context.Context) error {
	st, err := s.extensionState(ctx, tenant.ID(ctx))
	if err != nil {
		return err
	}
	if !active(st) {
		return entitlements.ErrExtension(Key, st)
	}
	return nil
}
