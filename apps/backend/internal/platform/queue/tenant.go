package queue

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// TenantHeader is the task header naming the tenant a task belongs to. The
// outbox relay sets it from the outbox row (outbox.TaskPublisher) and the
// scheduler's fan-out sets it on every periodic task (TypeTenantFanOut).
const TenantHeader = "messora-tenant"

// TypeTenantFanOut is the scheduler's platform task that turns one slot of
// a periodic job into one task per active tenant (scheduler.FanOutHandler).
const TypeTenantFanOut = "platform:tenant_fanout"

// platformTasks may run without a tenant header. They run as tenant.System
// and touch only platform tables or, on the system pool, do cross-tenant
// maintenance of infrastructure tables (the outbox); the uptime monitor
// writes only the platform's status tables. Every other task
// without a tenant is refused (TenantMiddleware). Keep the list short.
var platformTasks = map[string]bool{
	TypeTenantFanOut:  true,
	TypeOutboxCleanup: true,
	// Search engine upkeep: index settings and the purge of deleted
	// tenants' documents (search module; no database rows).
	TypeSearchMaintenance: true,
	// The TCMB exchange rate fetch (billing, platform settings only).
	TypeFXFetch: true,
	// The published prices of Meta and the AI providers (pricewatch):
	// platform tables only; it changes no price.
	TypePriceCheck:    true,
	TypeStatusMonitor: true,
	// The support inbox's e-mail tickets (no company) and KVKK deadline
	// alerts (support.TypeInboxTick; platform role).
	TypeSupportInboxTick: true,
	// Pending custom domains are re-checked (platform tables only).
	TypeDomainVerify: true,
	// The companies' messages per day, counted in one statement on the
	// system pool (platform module; docs/DATABASE_DESIGN.md §6).
	TypeTenantActivity: true,
	// Company data requests (privacy module): the tick reads every
	// company's requests with the platform role; a run scopes itself to
	// the request's company (row-level security, or the system pool for
	// an erasure).
	TypePrivacyTick: true,
	TypePrivacyRun:  true,
	// The permanent purge of a company or account (system pool).
	TypePrivacyPurge: true,
	// The referral programme (referrals module): holds that ended are
	// decided and pending rewards granted, each in a transaction scoped to
	// the inviting company.
	TypeReferralsTick: true,
	// Provider credits (partners module): finds the companies with lots
	// past their expiry, then writes each one's off in that company's own
	// transaction.
	TypePartnersExpire: true,
	// The index status of the public website's pages (google module):
	// platform tables only, read from Search Console.
	TypeGoogleIndexTick: true,
	// The stored Search Console and Analytics figures of the public
	// website (google module): platform tables only.
	TypeGoogleDataTick: true,
	// The sign_up event for Google Analytics (google module): platform
	// tables only.
	TypeGoogleSignupsTick: true,
}

// TypeGoogleIndexTick is the Google index status job
// (google.TypeIndexTick).
const TypeGoogleIndexTick = "google:index_tick"

// TypeGoogleDataTick is the job behind the stored Search Console and
// Analytics figures (google.TypeDataTick).
const TypeGoogleDataTick = "google:data_tick"

// TypeGoogleSignupsTick is the job that sends the sign_up events
// (google.TypeSignupsTick).
const TypeGoogleSignupsTick = "google:signups_tick"

// TypePartnersExpire is the provider credit expiry job
// (partners.TypeExpire).
const TypePartnersExpire = "partners:expire"

// TypeReferralsTick is the referral programme's job (referrals.TypeTick).
const TypeReferralsTick = "referrals:tick"

// TypePrivacyTick, TypePrivacyRun and TypePrivacyPurge are the data
// request and purge jobs (privacy.TypeTick, TypeRun, TypePurge; named here so the allowlist does
// not import privacy).
const (
	TypePrivacyTick  = "privacy:tick"
	TypePrivacyRun   = "privacy:run"
	TypePrivacyPurge = "privacy:purge"
)

// TypeTenantActivity counts the companies' messages per day
// (platform.Service.CountActivity).
const TypeTenantActivity = "platform:tenant_activity"

// TypeDomainVerify re-checks the DNS of custom domains added in the last
// week and not verified yet (platform.Service.RecheckPendingDomains).
const TypeDomainVerify = "platform:domain_verify"

// TypeSupportInboxTick is the support inbox's platform job
// (support.TypeInboxTick; named here so the allowlist does not import
// support).
const TypeSupportInboxTick = "support:inbox_tick"

// TypeFXFetch is billing's exchange rate job (billing.TypeFXFetch; named
// here so the allowlist does not import billing).
const TypeFXFetch = "billing:fx_fetch"

// TypePriceCheck compares our price tables with the pages Meta and the AI
// providers publish (pricewatch.TypeCheck).
const TypePriceCheck = "platform:price_check"

// IsPlatformTask reports whether taskType may run without a tenant.
func IsPlatformTask(taskType string) bool { return platformTasks[taskType] }

// PlatformTasks returns the task types allowed to run without a tenant.
func PlatformTasks() []string {
	out := make([]string, 0, len(platformTasks))
	for t := range platformTasks {
		out = append(out, t)
	}
	return out
}

// EnqueueFor is Enqueue for a task of one tenant: the tenant travels in the
// task header and the worker runs the handler as that tenant.
func EnqueueFor(ctx context.Context, c *asynq.Client, tenantID uuid.UUID, taskType string, payload []byte, opts ...asynq.Option) error {
	var headers map[string]string
	if tenantID != uuid.Nil {
		headers = map[string]string{TenantHeader: tenantID.String()}
	}
	return enqueue(ctx, c, asynq.NewTaskWithHeaders(taskType, payload, headers), opts...)
}

// TaskTenant returns the tenant named by a task's header.
func TaskTenant(t *asynq.Task) (uuid.UUID, bool) {
	id, err := uuid.Parse(t.Headers()[TenantHeader])
	return id, err == nil && id != uuid.Nil
}

// TaskContext returns ctx scoped to the task's tenant, or marked as system
// work (tenant.System) for a task without one. Only TenantMiddleware
// decides whether a tenant-less task may run at all.
func TaskContext(ctx context.Context, t *asynq.Task) context.Context {
	if id, ok := TaskTenant(t); ok {
		return tenant.WithID(ctx, id)
	}
	return tenant.System(ctx)
}

// ErrNoTaskTenant is returned (wrapped in asynq.SkipRetry, so the task goes
// straight to the dead letter) for a tenant task that carries no tenant.
var ErrNoTaskTenant = fmt.Errorf("queue: task without a tenant")

// TenantMiddleware runs every handler as its task's tenant. A task without
// a tenant header runs only when its type is a platform task
// (IsPlatformTask), as tenant.System; any other is refused and archived:
// running it as some default tenant would mix tenants' data.
func TenantMiddleware(next asynq.Handler) asynq.Handler {
	return asynq.HandlerFunc(func(ctx context.Context, t *asynq.Task) error {
		if id, ok := TaskTenant(t); ok {
			return next.ProcessTask(tenant.WithID(ctx, id), t)
		}
		if IsPlatformTask(t.Type()) {
			return next.ProcessTask(tenant.System(ctx), t)
		}
		return fmt.Errorf("%w: %w: %s", asynq.SkipRetry, ErrNoTaskTenant, t.Type())
	})
}
