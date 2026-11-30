// Package referrals is the referral programme (docs/BILLING.md "Referral
// programme", docs/PHASE-19.md P3).
//
// Every workspace has one invitation code (created on first use) and a
// sign-up link with it (?invite=CODE). A company that signs up with a
// working code becomes a referral of the inviting company:
//
//   - at sign-up it gets the programme's advantage: extra trial days, and
//     a discount code applied on its own to its first plan proforma
//     (billing.ReferralHooks.FirstPurchaseCode; the code's own rules hold);
//   - the anti-abuse rules run: the same owner address (aliases folded),
//     the same company e-mail domain (public providers excepted) or an
//     address the inviting company's members use block it; another
//     invited company from the same address or too many sign-ups in a day
//     send it to review later;
//   - its first paid plan period starts the hold (14 days by default); a
//     card refund in the hold cancels it, and so does a closed company;
//   - when the hold ends (referrals:tick) it counts towards the inviting
//     company's tiers unless a rule matched (the same card, a review flag)
//     or the company reached its monthly limit: then a platform admin
//     approves or rejects it;
//   - a reached tier's reward is granted once through the rewards service
//     (billing.Service.GrantRewardTx): AI credits, message balance, trial
//     days, a feature for some days or a period extension ("1 month
//     free"). A reward the company cannot get now (an overdue renewal)
//     stays pending and is tried again by the tick.
//
// The inviting company is never named to the invited one, and the invited
// one only masked to the inviting one.
package referrals

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Statuses (referrals.status).
const (
	StatusSignedUp  = "signed_up"
	StatusOnHold    = "on_hold"
	StatusReview    = "review"
	StatusQualified = "qualified"
	StatusRejected  = "rejected"
	StatusCancelled = "cancelled"
	StatusRevoked   = "revoked"
)

// Reward statuses (referral_rewards.status).
const (
	RewardPending = "pending"
	RewardGranted = "granted"
	RewardRevoked = "revoked"
)

// TypeTick is the platform job: holds that ended are decided, pending
// rewards granted.
const TypeTick = "referrals:tick"

// SettingKey is the platform setting of the programme.
const SettingKey = "referral_programme"

// PanelPath is the workspace's referrals page; AdminPath the platform
// admin panel's.
const (
	PanelPath = "/settings/referrals"
	AdminPath = "/referrals"
)

// InviteParam is the sign-up link's query parameter.
const InviteParam = "invite"

// Options wire the service.
type Options struct {
	Billing  *billing.Service
	Identity *identity.Service
	// Limiter limits the public invitation lookup (optional).
	Limiter *ratelimit.Limiter
	Logger  *slog.Logger
}

// Service implements the programme.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	o    Options
	now  func() time.Time
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{pool: pool, q: db.New(pool), o: o}
}

// SetClock replaces the clock (tests; by default the billing clock).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

func (s *Service) clock() time.Time {
	switch {
	case s.now != nil:
		return s.now()
	case s.o.Billing != nil:
		return s.o.Billing.Now()
	}
	return time.Now()
}

// ── Transactions ───────────────────────────────────────────────────────────

func pctx(ctx context.Context) context.Context { return tenant.Platform(ctx) }

// tx runs fn in a platform transaction.
func (s *Service) tx(ctx context.Context, fn func(ctx context.Context, q *db.Queries) error) error {
	c := pctx(ctx)
	t, err := s.pool.Begin(c)
	if err != nil {
		return err
	}
	defer func() { _ = t.Rollback(c) }()
	if err := fn(c, s.q.WithTx(t)); err != nil {
		return err
	}
	return t.Commit(c)
}

// tenantTx is a platform transaction scoped to one company (its audit
// log).
func (s *Service) tenantTx(ctx context.Context, id uuid.UUID, fn func(ctx context.Context, q *db.Queries) error) error {
	return s.tx(ctx, func(ctx context.Context, q *db.Queries) error {
		if err := q.SetTenantLocal(ctx, id.String()); err != nil {
			return err
		}
		return fn(ctx, q)
	})
}

// ── Settings ───────────────────────────────────────────────────────────────

// Settings are the programme's settings (the defaults until saved).
func (s *Service) Settings(ctx context.Context) (api.ReferralSettings, error) {
	return settingsWith(ctx, s.q)
}

func settingsWith(ctx context.Context, q *db.Queries) (api.ReferralSettings, error) {
	raw, err := q.GetPlatformSetting(tenant.System(ctx), SettingKey)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return DefaultSettings(), nil
	case err != nil:
		return api.ReferralSettings{}, err
	}
	var v api.ReferralSettings
	if json.Unmarshal(raw, &v) != nil {
		return DefaultSettings(), nil
	}
	if v, err = ValidateSettings(v); err != nil {
		return DefaultSettings(), nil
	}
	return v, nil
}

// discountOf describes the programme's first-purchase discount (nil
// without one, or when its code is gone or is not a discount).
func discountOf(ctx context.Context, q *db.Queries, st api.ReferralSettings, now time.Time) *api.ReferralDiscount {
	if st.RefereeDiscountCode == nil {
		return nil
	}
	c, err := q.GetPromoCodeByCode(ctx, *st.RefereeDiscountCode)
	if err != nil || !c.Active || !c.BatchActive || (c.Kind != billing.PromoPercent && c.Kind != billing.PromoFixed) || c.Duration == nil {
		return nil
	}
	if (c.EndsAt != nil && !now.Before(*c.EndsAt)) || (c.MaxRedemptions != nil && c.RedemptionCount >= *c.MaxRedemptions) {
		return nil
	}
	out := api.ReferralDiscount{Duration: api.PromoDuration(*c.Duration)}
	if c.PercentBp != nil {
		p := billing.FormatRateBP(*c.PercentBp)
		out.Percent = &p
	}
	if c.AmountKurus != nil {
		a := api.Amount(billing.FormatKurus(*c.AmountKurus))
		out.Amount = &a
	}
	if c.DurationPeriods != nil {
		n := int(*c.DurationPeriods)
		out.DurationPeriods = &n
	}
	return &out
}
