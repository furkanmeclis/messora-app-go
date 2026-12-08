package entitlements

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// fakePlans answers GetTenantPlan from rows (the rest of db.Querier is
// not used by the provider).
type fakePlans struct {
	db.Querier
	mu    sync.Mutex
	rows  map[uuid.UUID]db.GetTenantPlanRow
	reads int
	fail  error
	// delay makes each read take this long (or until its context ends).
	delay time.Duration
}

func (f *fakePlans) GetTenantPlan(ctx context.Context, id uuid.UUID) (db.GetTenantPlanRow, error) {
	f.mu.Lock()
	delay := f.delay
	f.mu.Unlock()
	if delay > 0 {
		select {
		case <-time.After(delay):
		case <-ctx.Done():
			return db.GetTenantPlanRow{}, ctx.Err()
		}
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.reads++
	if f.fail != nil {
		return db.GetTenantPlanRow{}, f.fail
	}
	r, ok := f.rows[id]
	if !ok {
		return r, pgx.ErrNoRows
	}
	return r, nil
}

// ListActiveFeatureGrants answers no granted features (the grants are
// tested against PostgreSQL in the billing suite).
func (f *fakePlans) ListActiveFeatureGrants(context.Context, time.Time) ([]db.ListActiveFeatureGrantsRow, error) {
	return nil, nil
}

func (f *fakePlans) set(id uuid.UUID, r db.GetTenantPlanRow) {
	f.mu.Lock()
	f.rows[id] = r
	f.mu.Unlock()
}

func ptrTo[T any](v T) *T { return &v }

const starterLimits = `{"users": 2, "phone_numbers": 1, "ai_credits_per_month": 300, "api_key_requests_per_minute": 0}`

func TestDBProviderComposesPlanAndOverrides(t *testing.T) {
	a, b, c := uuid.New(), uuid.New(), uuid.New()
	f := &fakePlans{rows: map[uuid.UUID]db.GetTenantPlanRow{
		a: {ID: a, PlanKey: ptrTo("starter"), PlanOverrides: []byte(`{}`), SubscriptionStatus: "active",
			PlanLimits: []byte(starterLimits), PlanFeatures: []byte(`{"webhooks": true, "public_api": false}`),
			PlanNameTr: ptrTo("Başlangıç"), PlanNameEn: ptrTo("Starter")},
		b: {ID: b, PlanKey: ptrTo("enterprise"), PlanOverrides: []byte(`{"users": 40, "features": {"custom_domain": false}}`),
			PlanLimits: []byte(`{"users": 0}`), PlanFeatures: []byte(`{"custom_smtp": true, "custom_domain": true}`)},
		c: {ID: c, PlanOverrides: []byte(`{}`), SubscriptionStatus: "trial"},
	}}
	p := newDBProvider(f, Static(Default()))
	ctx := context.Background()

	pa, info, err := p.Describe(ctx, a)
	if err != nil {
		t.Fatal(err)
	}
	if pa.Key != "starter" || pa.Users != 2 || pa.AICreditsPerMonth != 300 || info.NameTR != "Başlangıç" || info.Overridden() {
		t.Fatalf("starter: %+v %+v", pa, info)
	}
	// A feature the catalogue does not name is off; budgets ≤ 0 keep the
	// default; unnamed limits keep the base.
	if pa.Has(PublicAPI) || !pa.Has(Webhooks) || pa.Has(CustomSMTP) || pa.APIKeyRequestsPerMinute != 300 || pa.WebhookEndpoints != 50 {
		t.Fatalf("starter features/budgets: %+v", pa)
	}
	pb, info, _ := p.Describe(ctx, b)
	if pb.Key != "enterprise" || pb.Users != 40 || !pb.Has(CustomSMTP) || pb.Has(CustomDomain) || !info.Overridden() {
		t.Fatalf("enterprise with overrides: %+v", pb)
	}
	pc, info, _ := p.Describe(ctx, c)
	if pc.Key != DefaultKey || !pc.Has(CustomSMTP) || info.SubscriptionStatus != "trial" {
		t.Fatalf("no plan: %+v %+v", pc, info)
	}
	if _, err := p.Limits(ctx, uuid.New()); !errors.Is(err, ErrUnknownTenant) {
		t.Fatalf("unknown tenant: %v", err)
	}
}

func TestDBProviderCachesAndInvalidates(t *testing.T) {
	id := uuid.New()
	f := &fakePlans{rows: map[uuid.UUID]db.GetTenantPlanRow{id: {ID: id, PlanKey: ptrTo("starter"), PlanOverrides: []byte(`{}`),
		PlanLimits: []byte(starterLimits), PlanFeatures: []byte(`{}`)}}}
	p := newDBProvider(f, nil)
	now := time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC)
	p.now = func() time.Time { return now }
	ctx := context.Background()
	for range 5 {
		if pl, _ := p.Limits(ctx, id); pl.Users != 2 {
			t.Fatalf("users = %d", pl.Users)
		}
	}
	if f.reads != 1 {
		t.Fatalf("reads = %d, want 1 (cached)", f.reads)
	}
	// A change becomes visible after invalidation…
	f.set(id, db.GetTenantPlanRow{ID: id, PlanKey: ptrTo("growth"), PlanOverrides: []byte(`{}`), PlanLimits: []byte(`{"users": 5}`), PlanFeatures: []byte(`{}`)})
	p.Invalidate(id)
	if pl, _ := p.Limits(ctx, id); pl.Key != "growth" || pl.Users != 5 {
		t.Fatalf("after Invalidate: %+v", pl)
	}
	// …or after the TTL.
	f.set(id, db.GetTenantPlanRow{ID: id, PlanKey: ptrTo("pro"), PlanOverrides: []byte(`{}`), PlanLimits: []byte(`{"users": 12}`), PlanFeatures: []byte(`{}`)})
	if pl, _ := p.Limits(ctx, id); pl.Key != "growth" {
		t.Fatal("re-read before the TTL")
	}
	now = now.Add(DBProviderTTL + time.Second)
	if pl, _ := p.Limits(ctx, id); pl.Key != "pro" {
		t.Fatalf("after the TTL: %s", pl.Key)
	}
	// A failed read keeps the last known plan.
	now = now.Add(DBProviderTTL + time.Second)
	f.fail = errors.New("database down")
	if pl, err := p.Limits(ctx, id); err != nil || pl.Key != "pro" {
		t.Fatalf("stale on failure: %v %v", pl.Key, err)
	}
	// Without a known plan the failure is reported.
	if _, err := p.Limits(ctx, uuid.New()); err == nil {
		t.Fatal("no error without a cached plan")
	}
	f.fail = nil
	p.InvalidateAll()
	if pl, _ := p.Limits(ctx, id); pl.Key != "pro" || f.reads < 4 {
		t.Fatalf("after InvalidateAll: %s (%d reads)", pl.Key, f.reads)
	}
}

func TestAllowAddAndLimitDetails(t *testing.T) {
	p := Default()
	p.StorageBytes, p.PhoneNumbers = 100, 3
	if err := p.AllowAdd(Storage, 60, 40); err != nil {
		t.Fatalf("exactly at the limit: %v", err)
	}
	e, ok := apperr.As(p.AllowAdd(Storage, 60, 41))
	if !ok || e.Details[0].Message != "100" || e.Details[1].Field != "current" || e.Details[1].Message != "60" {
		t.Fatalf("over: %+v", e)
	}
	if e, ok := apperr.As(p.Allow(PhoneNumbers, 3)); !ok || e.Status != 409 {
		t.Fatalf("count at the limit: %v", e)
	}
	if p.Limited(Contacts) || !p.Limited(PhoneNumbers) {
		t.Fatal("Limited")
	}
	if got := p.FeatureList(); len(got) != len(AllFeatures)-1 { // all but partner
		t.Fatalf("features: %v", got)
	}
	// For answers the default outside a tenant (platform work).
	if pl, _ := For(tenant.Platform(context.Background()), Static(Plan{Key: "x"})); pl.Key != "default" {
		t.Fatalf("platform: %s", pl.Key)
	}
}

// A slow plan read: the first read waits for it (there is nothing else to
// answer with), a re-read falls back to the expired plan, and a first read
// that cannot finish is ErrPlanUnavailable (503), not a refusal.
func TestDBProviderSlowReads(t *testing.T) {
	id := uuid.New()
	f := &fakePlans{rows: map[uuid.UUID]db.GetTenantPlanRow{id: {ID: id, PlanKey: ptrTo("starter"), PlanOverrides: []byte(`{}`),
		PlanLimits: []byte(starterLimits), PlanFeatures: []byte(`{}`)}}}
	p := newDBProvider(f, nil)
	p.staleWait = 20 * time.Millisecond
	now := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	p.now = func() time.Time { return now }
	ctx := context.Background()

	// First read, slower than a re-read may take: still answered.
	f.delay = 200 * time.Millisecond
	if pl, err := p.Limits(ctx, id); err != nil || pl.Key != "starter" {
		t.Fatalf("slow first read: %+v %v", pl, err)
	}

	// Re-read after the TTL, as slow: the expired plan answers at once.
	f.set(id, db.GetTenantPlanRow{ID: id, PlanKey: ptrTo("growth"), PlanOverrides: []byte(`{}`), PlanLimits: []byte(`{"users": 5}`), PlanFeatures: []byte(`{}`)})
	now = now.Add(DBProviderTTL + time.Second)
	start := time.Now()
	if pl, err := p.Limits(ctx, id); err != nil || pl.Key != "starter" {
		t.Fatalf("slow re-read: %+v %v", pl, err)
	}
	if d := time.Since(start); d > 150*time.Millisecond {
		t.Fatalf("slow re-read waited %v", d)
	}

	// A first read that cannot finish within the caller's deadline.
	other := uuid.New()
	f.set(other, db.GetTenantPlanRow{ID: other, PlanOverrides: []byte(`{}`)})
	short, cancel := context.WithTimeout(ctx, 30*time.Millisecond)
	defer cancel()
	_, err := p.Limits(short, other)
	if !errors.Is(err, ErrPlanUnavailable) || !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("first read past the deadline: %v", err)
	}
	if e, ok := apperr.As(err); !ok || e.Status != 503 || e.Code != "PLAN_UNAVAILABLE" {
		t.Fatalf("first read past the deadline is not a 503: %v", err)
	}
	// …and the same for a database that fails.
	f.delay, f.fail = 0, errors.New("database down")
	if _, err := p.Limits(ctx, other); !errors.Is(err, ErrPlanUnavailable) {
		t.Fatalf("failed first read: %v", err)
	}
	// An unknown tenant stays ErrUnknownTenant.
	f.fail = nil
	if _, err := p.Limits(ctx, uuid.New()); !errors.Is(err, ErrUnknownTenant) || errors.Is(err, ErrPlanUnavailable) {
		t.Fatalf("unknown tenant: %v", err)
	}
}
