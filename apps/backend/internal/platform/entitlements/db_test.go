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

// fakePlans answers GetTenantPlan from rows and the extension queries
// from the maps below (the rest of db.Querier is not used by the
// provider). Tenant-scoped queries read the context's tenant.
type fakePlans struct {
	db.Querier
	mu    sync.Mutex
	rows  map[uuid.UUID]db.GetTenantPlanRow
	reads int
	fail  error
	// delay makes each read take this long (or until its context ends).
	delay time.Duration

	// The matrix and the live manifests (platform), read catalogueReads
	// times.
	rules          []db.ExtensionPlanRule
	requires       []db.ListLiveExtensionRequiresRow
	catalogueReads int
	// Per tenant: installations (key → status), rights and grants.
	installs map[uuid.UUID]map[string]string
	rights   map[uuid.UUID][]db.TenantExtensionRight
	grants   map[uuid.UUID][]db.ListActiveFeatureGrantsRow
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

// ListActiveFeatureGrants answers the tenant's grants active at now (the
// grants themselves are tested against PostgreSQL in the billing suite).
func (f *fakePlans) ListActiveFeatureGrants(ctx context.Context, now time.Time) ([]db.ListActiveFeatureGrantsRow, error) {
	id, _ := tenant.FromCtx(ctx)
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []db.ListActiveFeatureGrantsRow
	for _, g := range f.grants[id] {
		if g.ExpiresAt.After(now) {
			out = append(out, g)
		}
	}
	return out, nil
}

func (f *fakePlans) ListAllPlanRules(context.Context) ([]db.ExtensionPlanRule, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.catalogueReads++
	if f.fail != nil {
		return nil, f.fail
	}
	return f.rules, nil
}

func (f *fakePlans) ListLiveExtensionRequires(context.Context) ([]db.ListLiveExtensionRequiresRow, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.fail != nil {
		return nil, f.fail
	}
	return f.requires, nil
}

func (f *fakePlans) ListTenantExtensionStatuses(ctx context.Context) ([]db.ListTenantExtensionStatusesRow, error) {
	id, _ := tenant.FromCtx(ctx)
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []db.ListTenantExtensionStatusesRow
	for k, st := range f.installs[id] {
		out = append(out, db.ListTenantExtensionStatusesRow{ExtensionKey: k, Status: st})
	}
	return out, nil
}

func (f *fakePlans) ListRightsNotEndedAt(ctx context.Context, at time.Time) ([]db.TenantExtensionRight, error) {
	id, _ := tenant.FromCtx(ctx)
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []db.TenantExtensionRight
	for _, r := range f.rights[id] {
		if r.EndsAt == nil || r.EndsAt.After(at) {
			out = append(out, r)
		}
	}
	return out, nil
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
	},
		// Starter includes webhooks in the matrix and a has installed it.
		rules:    []db.ExtensionPlanRule{{PlanKey: "starter", ExtensionKey: "webhooks", State: OfferIncluded}},
		installs: map[uuid.UUID]map[string]string{a: {"webhooks": "active"}},
	}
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

// planRow is a catalogue plan row for the extension tests.
func planRow(id uuid.UUID, key, features string) db.GetTenantPlanRow {
	return db.GetTenantPlanRow{ID: id, PlanKey: ptrTo(key), PlanOverrides: []byte(`{}`), SubscriptionStatus: "active",
		PlanLimits: []byte(`{}`), PlanFeatures: []byte(features)}
}

// The provider computes each tenant's extension states from its
// installations, the matrix, rights, grants, overrides and requires.
func TestDBProviderReadsExtensions(t *testing.T) {
	g, s := uuid.New(), uuid.New()
	now := time.Date(2026, 12, 22, 12, 0, 0, 0, time.UTC)
	gRow := planRow(g, "growth", `{"public_api": true, "webhooks": true, "ai_agents": true, "mcp_server": true}`)
	gRow.PlanOverrides = []byte(`{"features": {"ai_assistant": false, "mcp_support": false}}`)
	f := &fakePlans{
		rows: map[uuid.UUID]db.GetTenantPlanRow{g: gRow, s: planRow(s, "starter", `{}`)},
		rules: []db.ExtensionPlanRule{
			{PlanKey: "growth", ExtensionKey: "public-api", State: OfferIncluded},
			{PlanKey: "growth", ExtensionKey: "webhooks", State: OfferPurchasable},
			{PlanKey: "growth", ExtensionKey: "ai-agents", State: OfferIncluded},
			{PlanKey: "growth", ExtensionKey: "mcp", State: OfferIncluded},
			{PlanKey: "growth", ExtensionKey: "mcp-campaigns", State: OfferIncluded},
			{PlanKey: "growth", ExtensionKey: "ai-assistant", State: OfferIncluded},
			{PlanKey: "starter", ExtensionKey: "public-api", State: OfferPurchasable},
			{PlanKey: "starter", ExtensionKey: "mcp", State: OfferPurchasable},
			{PlanKey: "starter", ExtensionKey: "mcp-campaigns", State: OfferIncluded},
		},
		requires: []db.ListLiveExtensionRequiresRow{
			{Key: "mcp-campaigns", Runtime: "builtin", Requires: []byte(`["mcp"]`), Plans: []byte(`{}`), Pricing: []byte(`[]`)},
			{Key: "ai-assistant", Runtime: "builtin", Requires: []byte(`["mcp"]`), Plans: []byte(`{}`), Pricing: []byte(`[]`)},
			{Key: "ecommerce-starter", Runtime: "none", Requires: []byte(`[]`), Plans: []byte(`{}`), Pricing: []byte(`[{"id":"free","model":"free"}]`)},
		},
		installs: map[uuid.UUID]map[string]string{
			g: {"public-api": "active", "webhooks": "active", "ai-agents": "paused", "mcp": "active", "mcp-campaigns": "active",
				"ai-assistant": "active", "ecommerce-starter": "active"},
			s: {"public-api": "active", "mcp": "active", "mcp-campaigns": "active"},
		},
		rights: map[uuid.UUID][]db.TenantExtensionRight{s: {
			{ExtensionKey: "public-api", Source: "purchase", StartsAt: now.Add(-time.Hour)},
		}},
		grants: map[uuid.UUID][]db.ListActiveFeatureGrantsRow{g: {{Feature: "webhooks", ExpiresAt: now.Add(time.Hour)}}},
	}
	p := newDBProvider(f, nil)
	p.now = func() time.Time { return now }
	ctx := context.Background()

	pg, err := p.Limits(ctx, g)
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]ExtState{"public-api": ExtActive, "webhooks": ExtActive /* granted */, "ai-agents": ExtPaused,
		"mcp": ExtActive, "mcp-campaigns": ExtActive, "ai-assistant": ExtNotEntitled /* override false */, "ecommerce-starter": ExtActive}
	for k, w := range want {
		if st := pg.Extension(k); st != w {
			t.Errorf("growth %s = %s, want %s", k, st, w)
		}
	}
	if !pg.Has(PublicAPI) || !pg.Has(Webhooks) || pg.Has(AIAgents) || !pg.Has(MCPCampaigns) || pg.Has(AIAssistant) || pg.Has(MCPInbox) {
		t.Fatalf("growth features: %v", pg.FeatureList())
	}
	// Riders come with mcp (not in growth's features here); the
	// override false of mcp_support blocks only that one.
	if !pg.Has(MCPInsights) || !pg.Has(MCPMarket) || pg.Has(MCPSupport) {
		t.Fatalf("growth riders: %v", pg.FeatureList())
	}
	ps, err := p.Limits(ctx, s)
	if err != nil {
		t.Fatal(err)
	}
	// A purchased right entitles public-api; mcp is not entitled, so the
	// included campaigns pack is requires_inactive.
	if ps.Extension("public-api") != ExtActive || ps.Extension("mcp") != ExtNotEntitled || ps.Extension("mcp-campaigns") != ExtRequiresInactive {
		t.Fatalf("starter: %v", ps.Extensions)
	}
	// The offers: purchasable public-api with a purchase is owned; the
	// included campaigns pack stays included; the free pack is included.
	if ps.Offer("public-api") != OfferOwned || ps.Offer("mcp") != OfferPurchasable || ps.Offer("mcp-campaigns") != OfferIncluded ||
		ps.Offer("ecommerce-starter") != OfferIncluded {
		t.Fatalf("starter offers: %v", ps.Offers)
	}
	if pg.Offer("webhooks") != OfferOwned || pg.Offer("ai-assistant") != OfferHidden {
		t.Fatalf("growth offers: %v", pg.Offers)
	}
	// The matrix and manifests are read once for every tenant.
	if f.catalogueReads != 1 {
		t.Fatalf("catalogue reads = %d", f.catalogueReads)
	}
	p.InvalidateAll()
	if _, err := p.Limits(ctx, s); err != nil || f.catalogueReads != 2 {
		t.Fatalf("after InvalidateAll: %v, %d reads", err, f.catalogueReads)
	}
}

// A tenant without a plan (self-host, the default plan) has no extension
// system: its features decide.
func TestNoPlanKeepsFeatures(t *testing.T) {
	id := uuid.New()
	f := &fakePlans{rows: map[uuid.UUID]db.GetTenantPlanRow{id: {ID: id, PlanOverrides: []byte(`{}`)}}}
	p := newDBProvider(f, nil)
	pl, err := p.Limits(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	if pl.Extensions != nil || !pl.Has(PublicAPI) || !pl.Has(AIAssistant) || pl.Require(MCPCampaigns) != nil {
		t.Fatalf("no plan: %+v", pl)
	}
	if f.catalogueReads != 0 {
		t.Fatal("the matrix was read for a tenant without a plan")
	}
}

// The cached plan ends with the first right that ends, before the TTL.
func TestCacheEndsWithRight(t *testing.T) {
	id := uuid.New()
	now := time.Date(2026, 12, 22, 12, 0, 0, 0, time.UTC)
	ends := now.Add(10 * time.Second)
	f := &fakePlans{
		rows:     map[uuid.UUID]db.GetTenantPlanRow{id: planRow(id, "starter", `{}`)},
		rules:    []db.ExtensionPlanRule{{PlanKey: "starter", ExtensionKey: "public-api", State: OfferPurchasable}},
		installs: map[uuid.UUID]map[string]string{id: {"public-api": "active"}},
		rights: map[uuid.UUID][]db.TenantExtensionRight{id: {
			{ExtensionKey: "public-api", Source: "trial", StartsAt: now.Add(-time.Hour), EndsAt: &ends},
		}},
	}
	p := newDBProvider(f, nil)
	p.now = func() time.Time { return now }
	ctx := context.Background()
	if pl, _ := p.Limits(ctx, id); !pl.Has(PublicAPI) {
		t.Fatalf("trial: %v", pl.Extensions)
	}
	now = ends.Add(time.Second) // well inside the TTL
	if pl, _ := p.Limits(ctx, id); pl.Has(PublicAPI) || pl.Extension("public-api") != ExtNotEntitled {
		t.Fatalf("after the trial: %v", pl.Extensions)
	}
	// A purchase that starts in 10 s: not yet, then at once (not a TTL
	// later); a right that ended earlier stays out.
	starts := now.Add(10 * time.Second)
	f.mu.Lock()
	f.rights[id] = append(f.rights[id], db.TenantExtensionRight{ExtensionKey: "public-api", Source: "purchase", StartsAt: starts})
	f.mu.Unlock()
	p.Invalidate(id)
	if pl, _ := p.Limits(ctx, id); pl.Has(PublicAPI) {
		t.Fatalf("before the purchase starts: %v", pl.Extensions)
	}
	now = starts.Add(time.Second)
	if pl, _ := p.Limits(ctx, id); !pl.Has(PublicAPI) {
		t.Fatalf("after the purchase starts: %v", pl.Extensions)
	}
}
