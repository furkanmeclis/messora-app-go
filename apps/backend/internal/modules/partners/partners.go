// Package partners is the notification provider programme
// (docs/PARTNERS.md, docs/PHASE-20.md): a software company that sends
// WhatsApp notifications to its own customers from its own number.
//
//   - Applications: the website's form posts an application
//     (POST /partner-applications, public); a platform admin approves it,
//     which opens the provider workspace and invites the applicant as its
//     owner (or enables a workspace the applicant owns) and assigns a plan
//     with the partner feature, or rejects it with a reason. The applicant
//     is e-mailed at each step.
//   - Sub-customers: records inside the provider's workspace (not
//     workspaces of their own), keyed by the provider's external_id.
//   - The credit ledger: lots with a required expiry, spent soonest expiry
//     first (FEFO), reservations held while a send is in flight, consumed
//     or released, append-only entries, and a job that writes expired
//     remainders off (partners:expire). Reserve, Consume and Release are
//     the API of the sending path (Phase 20 P2).
//   - The template tariff: what one send of a template costs a
//     sub-customer, per template and optionally per language; 1 without
//     one.
//
// Every /partner/* operation needs the plan's partner feature (the API
// guard answers 403 PARTNER_NOT_ENABLED otherwise) and the partner.read,
// partner.manage or partner.send permission (API key scopes).
package partners

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Permissions (API key scopes). partner.manage allows every operation;
// partner.send only sending, a send's status and the templates.
const (
	PermissionRead   = "partner.read"
	PermissionManage = "partner.manage"
	PermissionSend   = "partner.send"
)

// TypeExpire is the platform job (every five minutes) that writes the
// expired remainders of lots off.
const TypeExpire = "partners:expire"

// AdminPath is the platform admin panel's page of the applications.
const AdminPath = "/providers"

// Error codes.
const (
	CodeInsufficientCredits = "INSUFFICIENT_CREDITS"
	CodeExpiryRequired      = "CREDIT_EXPIRY_REQUIRED"
	CodeDecided             = "PARTNER_APPLICATION_DECIDED"
	CodeSettled             = "PARTNER_RESERVATION_SETTLED"
)

// ErrInsufficient is the 402 of a reservation or a negative adjustment
// that asks for more credits than the customer has available.
func ErrInsufficient(available int64) *apperr.Error {
	return &apperr.Error{Status: http.StatusPaymentRequired, Code: CodeInsufficientCredits,
		Message: "The customer has " + strconv.FormatInt(available, 10) + " credits available",
		Details: []apperr.Detail{{Field: "available", Code: "credits", Message: strconv.FormatInt(available, 10)}}}
}

func errExpiry(message string) *apperr.Error {
	return &apperr.Error{Status: http.StatusUnprocessableEntity, Code: CodeExpiryRequired, Message: message, Field: "expires_at"}
}

var errCustomerNotFound = apperr.NotFound("Customer not found")

// Options wire the service.
type Options struct {
	// Identity sends the applicant's e-mails (platform sender) and tells
	// the support team about new applications.
	Identity *identity.Service
	// CreateWorkspace opens a workspace from the platform panel and, with
	// an owner address, invites its owner (platform.Service.CreateTenant).
	CreateWorkspace func(ctx context.Context, admin *principal.Principal, req api.CreatePlatformTenantRequest) (api.PlatformTenantCreated, error)
	// SetPlan assigns a plan to a workspace (plans.Service.SetTenantPlan).
	SetPlan func(ctx context.Context, id uuid.UUID, req api.SetTenantPlanRequest) (api.PlatformTenantPlan, error)
	// PlanFeatures returns the features of a plan of the catalogue (the
	// moved ones from the plan × extension matrix) and whether it may be
	// assigned (active).
	PlanFeatures func(ctx context.Context, key string) (features map[string]bool, active bool, err error)
	// InstallPublicAPI installs the public-api extension in a provider's
	// workspace on approval (providers work through API keys); created is
	// false when it was installed already. Nil: approvals install nothing.
	InstallPublicAPI func(ctx context.Context, tenantID uuid.UUID) (created bool, err error)
	// Limiter limits the public application form (optional).
	Limiter *ratelimit.Limiter
	// DocsURL is the API reference an approved applicant is pointed to
	// (optional).
	DocsURL string
	// Messaging queues the Partner API's sends (POST /partner/messages).
	Messaging *messaging.Service
	// Timezone is the workspace's time zone (the daily limit's day);
	// UTC without one.
	Timezone func(ctx context.Context) string
	Logger   *slog.Logger
}

// Service implements the module.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	o    Options
	now  func() time.Time
}

// New returns the service on the application pool.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{pool: pool, q: db.New(pool), o: o, now: time.Now}
}

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

// SetOptions replaces the wiring that depends on services created later
// (the platform and plans services).
func (s *Service) SetOptions(fn func(o *Options)) { fn(&s.o) }

// ── Transactions ───────────────────────────────────────────────────────────

// tx runs fn in a transaction of ctx (the request's tenant).
func (s *Service) tx(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	t, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = t.Rollback(ctx) }()
	if err := fn(t, s.q.WithTx(t)); err != nil {
		return err
	}
	return t.Commit(ctx)
}

// pctx is ctx as platform work.
func pctx(ctx context.Context) context.Context { return tenant.Platform(ctx) }

func noRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }

// actor is who changes the ledger: the member or the API key of the
// request, or the system (jobs).
type actor struct {
	kind string
	id   *uuid.UUID
}

var systemActor = actor{kind: "system"}

func actorOf(ctx context.Context) actor {
	p := principal.From(ctx)
	if p == nil {
		return systemActor
	}
	id := p.ID
	if p.Kind == principal.KindAPIKey {
		return actor{kind: "api_key", id: &id}
	}
	return actor{kind: "user", id: &id}
}

func ptr[T any](v T) *T { return &v }

func deref[T any](p *T) T {
	var zero T
	if p == nil {
		return zero
	}
	return *p
}
