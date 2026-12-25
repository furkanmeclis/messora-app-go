package entitlements

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Plan keys of the launch catalogue (migration 00034). The catalogue is
// data: the platform admin may add plans; these keys are what code needs
// to know.
const (
	PlanStarter    = "starter"
	PlanGrowth     = "growth"
	PlanPro        = "pro"
	PlanEnterprise = "enterprise"
	// TrialPlan is the plan of a company during its trial (the growth
	// plan's limits) unless the person chose another offered plan on the
	// website (identity.trialPlan). What happens at the trial's end is billing's.
	TrialPlan = PlanGrowth
	// DefaultKey is the key of a tenant without a plan (the platform's
	// default plan, Default overlaid with platform_settings.default_plan).
	DefaultKey = "default"
)

// Info is what the panel shows about a tenant's plan next to its limits.
type Info struct {
	// Key is the plan's key (DefaultKey without a plan).
	Key    string
	NameTR string
	NameEN string
	// Overrides is the tenant's own limits over the plan (raw JSON object;
	// "{}" when none).
	Overrides          json.RawMessage
	SubscriptionStatus string
	TrialEndsAt        *time.Time
	// ContactTier is the contact tier in effect ("" without tiers).
	ContactTier string
}

// Overridden reports whether the tenant has limits of its own.
func (i Info) Overridden() bool { return len(i.Overrides) > 2 }

type dbEntry struct {
	plan    Plan
	info    Info
	expires time.Time
}

// DBProvider reads each tenant's plan from the plan catalogue
// (tenants.plan_key → plans) and the tenant's own overrides
// (tenants.plan_overrides). A tenant without a plan gets the fallback
// provider's plan (the platform's default plan). Plans are cached per
// tenant for TTL; the platform panel invalidates them when it changes a
// plan or a tenant's assignment (other replicas follow within TTL).
type DBProvider struct {
	q        db.Querier
	fallback Provider
	ttl      time.Duration
	now      func() time.Time
	// staleWait bounds a re-read while an expired plan is at hand: past it
	// the expired plan answers. A first read has nothing to fall back on:
	// it waits as long as the caller does, up to coldWait.
	staleWait, coldWait time.Duration

	mu    sync.Mutex
	cache map[uuid.UUID]dbEntry
	// ext is the plan matrix and the live manifests, shared by every
	// tenant and read again after the TTL or InvalidateAll.
	ext extCatalogue
	// gen is bumped by every invalidation; a read that started before it
	// is not cached (it may have seen the old plan).
	gen uint64
}

// extCatalogue is what the extension states need beyond the tenant's own
// rows: the matrix, the requires and the manifest offers (for extensions
// without a matrix row).
type extCatalogue struct {
	rules    map[string]map[string]string // plan → extension → offer
	requires map[string][]string
	defaults map[string]OfferManifest
	expires  time.Time
}

// DBProviderTTL is how long a tenant's plan is used before it is read again.
const DBProviderTTL = 30 * time.Second

// staleReadWait is how long a re-read may take before the expired plan
// answers instead; coldReadWait bounds a first read (a database that hangs
// must not hold requests for ever).
const (
	staleReadWait = 2 * time.Second
	coldReadWait  = 15 * time.Second
)

// ErrPlanUnavailable is the answer when a tenant's plan cannot be read and
// no earlier plan is known (the database is slow or down): a 503 the
// caller may retry, never a refusal of what it asked for.
var ErrPlanUnavailable = apperr.Unavailable("PLAN_UNAVAILABLE", "The workspace's plan cannot be read right now; try again")

// NewDBProvider reads plans through pool (platform tables, readable
// without a tenant). fallback answers tenants without a plan (nil =
// Default).
func NewDBProvider(pool *pgxpool.Pool, fallback Provider) *DBProvider {
	return newDBProvider(db.New(pool), fallback)
}

func newDBProvider(q db.Querier, fallback Provider) *DBProvider {
	if fallback == nil {
		fallback = Static(Default())
	}
	return &DBProvider{q: q, fallback: fallback, ttl: DBProviderTTL, now: time.Now, staleWait: staleReadWait, coldWait: coldReadWait, cache: map[uuid.UUID]dbEntry{}}
}

// Limits implements Provider.
func (p *DBProvider) Limits(ctx context.Context, id uuid.UUID) (Plan, error) {
	pl, _, err := p.Describe(ctx, id)
	return pl, err
}

// Describe returns the tenant's plan and what the panel shows about it.
// A failed or slow re-read keeps the last known plan (stale); a first read
// waits as long as the caller does and, failing, answers
// ErrPlanUnavailable: a database hiccup never loosens or tightens anyone's
// limits silently, nor reads as a refusal.
func (p *DBProvider) Describe(ctx context.Context, id uuid.UUID) (Plan, Info, error) {
	p.mu.Lock()
	now := p.now()
	e, ok := p.cache[id]
	gen := p.gen
	p.mu.Unlock()
	if ok && now.Before(e.expires) {
		return e.plan, e.info, nil
	}
	var (
		rctx   context.Context
		cancel context.CancelFunc
	)
	if ok {
		rctx, cancel = context.WithTimeout(context.WithoutCancel(ctx), p.staleWait)
	} else {
		rctx, cancel = context.WithTimeout(ctx, p.coldWait)
	}
	defer cancel()
	pl, info, until, err := p.read(rctx, id, now)
	if err != nil {
		if ok {
			return e.plan, e.info, nil
		}
		return Plan{}, Info{}, err
	}
	exp := now.Add(p.ttl)
	if until != nil && until.Before(exp) {
		exp = *until // a granted feature or an extension right ends sooner
	}
	p.mu.Lock()
	if p.gen == gen {
		p.cache[id] = dbEntry{plan: pl, info: info, expires: exp}
	}
	p.mu.Unlock()
	return pl, info, nil
}

// Invalidate drops the cached plans of ids (a tenant's plan changed).
func (p *DBProvider) Invalidate(ids ...uuid.UUID) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.gen++
	for _, id := range ids {
		delete(p.cache, id)
	}
}

// InvalidateAll drops every cached plan (a catalogue plan changed).
func (p *DBProvider) InvalidateAll() {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.gen++
	p.cache = map[uuid.UUID]dbEntry{}
	p.ext = extCatalogue{}
}

// ErrUnknownTenant is returned for a tenant id that does not exist.
var ErrUnknownTenant = errors.New("entitlements: unknown tenant")

// SetClock replaces the clock (tests: granted features end with it).
func (p *DBProvider) SetClock(now func() time.Time) {
	p.mu.Lock()
	p.now = now
	p.mu.Unlock()
	p.InvalidateAll()
}

// read builds the tenant's plan at now; until is when the first of its
// granted features or extension rights ends (nil without either).
func (p *DBProvider) read(ctx context.Context, id uuid.UUID, now time.Time) (Plan, Info, *time.Time, error) {
	pl, info, catalogued, err := p.readPlan(ctx, id)
	if err != nil {
		return pl, info, nil, err
	}
	pl, granted, until, err := p.withGrants(ctx, id, pl, now)
	if err != nil || !catalogued {
		// Without a catalogue plan (self-host, the default plan) there is
		// no extension system: features decide.
		return pl, info, until, err
	}
	pl, until, err = p.withExtensions(ctx, id, pl, info, granted, until, now)
	return pl, info, until, err
}

// withExtensions sets the tenant's extension states (Plan.Extensions):
// its installations, the matrix of its plan, its rights valid at now,
// its granted features and its overrides (preflight F-13). until is
// brought forward to the first right that ends or starts.
func (p *DBProvider) withExtensions(ctx context.Context, id uuid.UUID, pl Plan, info Info, granted map[Feature]bool,
	until *time.Time, now time.Time) (Plan, *time.Time, error) {
	cat, err := p.extCatalogue(ctx, now)
	if err != nil {
		return pl, until, err
	}
	tctx := tenant.WithID(ctx, id)
	rows, err := p.q.ListTenantExtensionStatuses(tctx)
	if err != nil {
		return pl, until, unavailable(err)
	}
	rights, err := p.q.ListRightsNotEndedAt(tctx, now)
	if err != nil {
		return pl, until, unavailable(err)
	}
	var ov struct {
		Features map[Feature]bool `json:"features"`
	}
	if err := json.Unmarshal(info.Overrides, &ov); err != nil {
		return pl, until, fmt.Errorf("entitlements: overrides of %s: %w", id, err)
	}
	in := StateInput{PlanKey: pl.Key, Installed: make(map[string]string, len(rows)), Rules: cat.rules[pl.Key],
		Defaults: cat.defaults, Rights: make(map[string]bool, len(rights)), Grants: granted, Overrides: ov.Features,
		Requires: cat.requires}
	for _, r := range rows {
		in.Installed[r.ExtensionKey] = r.Status
	}
	for _, r := range rights {
		// A right that starts later changes the states when it starts; one
		// valid now, when it ends.
		edge := r.EndsAt
		if r.StartsAt.After(now) {
			edge = &r.StartsAt
		} else {
			in.Rights[r.ExtensionKey] = true
		}
		if edge != nil && (until == nil || edge.Before(*until)) {
			t := *edge
			until = &t
		}
	}
	pl.Extensions = computeStates(in)
	pl.Offers = computeOffers(in)
	for _, f := range rides {
		if v, ok := ov.Features[f]; ok && !v {
			if pl.RidersBlocked == nil {
				pl.RidersBlocked = map[Feature]bool{}
			}
			pl.RidersBlocked[f] = true
		}
	}
	return pl, until, nil
}

// extCatalogue returns the matrix and the live manifests' requires and
// offers, read once per TTL for every tenant (platform tables).
func (p *DBProvider) extCatalogue(ctx context.Context, now time.Time) (extCatalogue, error) {
	p.mu.Lock()
	c, gen := p.ext, p.gen
	p.mu.Unlock()
	if c.rules != nil && now.Before(c.expires) {
		return c, nil
	}
	sctx := tenant.System(ctx)
	rules, err := p.q.ListAllPlanRules(sctx)
	if err != nil {
		return c, unavailable(err)
	}
	live, err := p.q.ListLiveExtensionRequires(sctx)
	if err != nil {
		return c, unavailable(err)
	}
	c = extCatalogue{rules: map[string]map[string]string{}, requires: map[string][]string{},
		defaults: map[string]OfferManifest{}, expires: now.Add(p.ttl)}
	for _, r := range rules {
		if c.rules[r.PlanKey] == nil {
			c.rules[r.PlanKey] = map[string]string{}
		}
		c.rules[r.PlanKey][r.ExtensionKey] = r.State
	}
	for _, v := range live {
		var req []string
		if len(v.Requires) > 0 {
			if err := json.Unmarshal(v.Requires, &req); err != nil {
				return c, fmt.Errorf("entitlements: requires of %s: %w", v.Key, err)
			}
		}
		if len(req) > 0 {
			c.requires[v.Key] = req
		}
		m, err := ManifestOffer(v.Plans, v.Pricing, v.PriceModel)
		if err != nil {
			return c, fmt.Errorf("entitlements: offer of %s: %w", v.Key, err)
		}
		c.defaults[v.Key] = m
	}
	p.mu.Lock()
	if p.gen == gen {
		p.ext = c
	}
	p.mu.Unlock()
	return c, nil
}

// withGrants switches on the features granted to the tenant at now
// (rewards: tenant_feature_grants) on top of its plan and overrides, and
// returns them (they entitle moved features' extensions).
func (p *DBProvider) withGrants(ctx context.Context, id uuid.UUID, pl Plan, now time.Time) (Plan, map[Feature]bool, *time.Time, error) {
	grants, err := p.q.ListActiveFeatureGrants(tenant.WithID(ctx, id), now)
	if err != nil {
		return pl, nil, nil, unavailable(err)
	}
	if len(grants) == 0 {
		return pl, nil, nil, nil
	}
	// The plan's map may be shared (the default plan): copy it.
	f := make(map[Feature]bool, len(pl.Features)+len(grants))
	for k, v := range pl.Features {
		f[k] = v
	}
	var until *time.Time
	granted := make(map[Feature]bool, len(grants))
	for _, g := range grants {
		f[Feature(g.Feature)] = true
		granted[Feature(g.Feature)] = true
		if until == nil || g.ExpiresAt.Before(*until) {
			t := g.ExpiresAt
			until = &t
		}
	}
	pl.Features = f
	return pl, granted, until, nil
}

// readPlan reads the tenant's plan and overrides; catalogued reports
// whether it is on a catalogue plan (and so has the extension system).
func (p *DBProvider) readPlan(ctx context.Context, id uuid.UUID) (pl Plan, info Info, catalogued bool, err error) {
	pl, info, err = p.readPlanRow(ctx, id)
	return pl, info, err == nil && info.Key != DefaultKey, err
}

func (p *DBProvider) readPlanRow(ctx context.Context, id uuid.UUID) (Plan, Info, error) {
	row, err := p.q.GetTenantPlan(tenant.System(ctx), id)
	if errors.Is(err, pgx.ErrNoRows) {
		return Plan{}, Info{}, ErrUnknownTenant
	}
	if err != nil {
		return Plan{}, Info{}, unavailable(err)
	}
	base, err := p.fallback.Limits(ctx, id)
	if err != nil {
		return Plan{}, Info{}, err
	}
	info := Info{Key: DefaultKey, Overrides: json.RawMessage(row.PlanOverrides), SubscriptionStatus: row.SubscriptionStatus,
		TrialEndsAt: row.TrialEndsAt}
	if len(info.Overrides) == 0 {
		info.Overrides = json.RawMessage("{}")
	}
	pl := base
	pl.Key = DefaultKey
	if row.PlanKey != nil && row.PlanLimits != nil {
		if pl, err = FromCatalogue(base, row.PlanLimits, row.PlanFeatures); err != nil {
			return Plan{}, Info{}, fmt.Errorf("entitlements: plan %s: %w", *row.PlanKey, err)
		}
		pl.Key, info.Key = *row.PlanKey, *row.PlanKey
		info.NameTR, info.NameEN = deref(row.PlanNameTr), deref(row.PlanNameEn)
		// A plan sold in contact tiers: the company's tier (the first one
		// until it chooses) sets the contact limit.
		tiers, err := ParseContactTiers(row.PlanContactTiers)
		if err != nil {
			return Plan{}, Info{}, fmt.Errorf("entitlements: plan %s: %w", *row.PlanKey, err)
		}
		if len(tiers) > 0 {
			key, err := p.q.GetSubscriptionContactTier(tenant.WithID(ctx, id))
			if err != nil && !errors.Is(err, pgx.ErrNoRows) {
				return Plan{}, Info{}, unavailable(err)
			}
			t, _, _ := FindTier(tiers, key)
			pl = WithTier(pl, t)
			info.ContactTier = t.Key
		}
	}
	if info.Overridden() {
		key := pl.Key
		if pl, err = Overlay(pl, info.Overrides); err != nil {
			return Plan{}, Info{}, fmt.Errorf("entitlements: overrides of %s: %w", id, err)
		}
		pl.Key = key
	}
	return pl, info, nil
}

// unavailable marks a failed read of the plan tables as ErrPlanUnavailable
// (keeping err for errors.Is and the log).
func unavailable(err error) error {
	return fmt.Errorf("entitlements: read plan: %w: %w", ErrPlanUnavailable, err)
}

// FromCatalogue builds a catalogue plan: limits (a JSON object with the
// field names of Plan) over base, and exactly the features the plan lists
// as true (a feature the plan does not mention is not included, so a new
// feature is never switched on by accident).
func FromCatalogue(base Plan, limits, features []byte) (Plan, error) {
	p := base
	p.Features = nil
	if len(limits) > 0 {
		if err := json.Unmarshal(limits, &p); err != nil {
			return Plan{}, err
		}
	}
	p.Features = map[Feature]bool{}
	if len(features) > 0 {
		var f map[Feature]bool
		if err := json.Unmarshal(features, &f); err != nil {
			return Plan{}, err
		}
		for k, v := range f {
			if v {
				p.Features[k] = true
			}
		}
	}
	if p.SessionRequestsPerMinute <= 0 {
		p.SessionRequestsPerMinute = base.SessionRequestsPerMinute
	}
	if p.APIKeyRequestsPerMinute <= 0 {
		p.APIKeyRequestsPerMinute = base.APIKeyRequestsPerMinute
	}
	return p, nil
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// Describer is a Provider that also tells what the panel shows about the
// plan (DBProvider).
type Describer interface {
	Provider
	Describe(ctx context.Context, id uuid.UUID) (Plan, Info, error)
}

// DescribeWith returns the tenant's plan and info from p; a provider that
// cannot describe (tests, fakes) yields an Info with the plan's key.
func DescribeWith(ctx context.Context, p Provider, id uuid.UUID) (Plan, Info, error) {
	if d, ok := p.(Describer); ok {
		return d.Describe(ctx, id)
	}
	pl, err := p.Limits(ctx, id)
	return pl, Info{Key: pl.Key, Overrides: json.RawMessage("{}")}, err
}

// Check enforces the plan's limit of r inside the caller's transaction q:
// when the plan caps r it takes the tenant's lock for r (so concurrent
// creations count one after the other), counts with count and answers
// 409 PLAN_LIMIT_REACHED when one more would exceed the limit. Without a
// cap nothing is counted.
func Check(ctx context.Context, q db.Querier, p Provider, r Resource, count func() (int64, error)) error {
	plan, err := For(ctx, p)
	if err != nil {
		return err
	}
	if !plan.Limited(r) {
		return nil
	}
	if err := q.LockTenantPlanCounter(ctx, string(r)); err != nil {
		return err
	}
	n, err := count()
	if err != nil {
		return err
	}
	return plan.Allow(r, n)
}

// CheckAdd is Check for adding n of r at once (a WhatsApp account brings
// all of its numbers): 409 when current + n would exceed the limit.
func CheckAdd(ctx context.Context, q db.Querier, p Provider, r Resource, n int64, count func() (int64, error)) error {
	plan, err := For(ctx, p)
	if err != nil {
		return err
	}
	if !plan.Limited(r) || n <= 0 {
		return nil
	}
	if err := q.LockTenantPlanCounter(ctx, string(r)); err != nil {
		return err
	}
	cur, err := count()
	if err != nil {
		return err
	}
	return plan.AllowAdd(r, cur, n)
}
