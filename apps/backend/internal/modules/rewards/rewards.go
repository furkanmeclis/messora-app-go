// Package rewards grants a company rights instead of money: AI credits,
// trial days, a plan feature for some days or a free period extension. Bonus
// codes (billing, docs/BILLING.md "Discount and bonus codes") use it, and
// the referral programme grants its rewards through the same API.
//
// # API
//
//	r := rewards.Reward{Kind: rewards.AICredits, Credits: 500}
//	r := rewards.Reward{Kind: rewards.PeriodExtension, Months: 1}  // "1 month free"
//	if err := r.Validate(); err != nil { … }             // shape only
//	err := svc.Check(ctx, q, tenantID, r)                  // can this company get it now?
//	g, err := svc.Grant(ctx, q, tenantID, r, rewards.Source{Kind: rewards.SourcePromoCode, ID: redemptionID, Label: "code SPRING25"})
//
// Check and Grant run inside the caller's platform transaction scoped to
// the company (q with app.tenant_id set to tenantID): the grant commits or
// rolls back with whatever the caller records next to it (a redemption,
// a referral reward). Granted describes what was given; when
// Granted.PlanChanged is true the caller drops the company's cached plan
// after the commit (a trial or a feature changed). Outside a transaction,
// billing.Service.GrantReward opens one.
//
// What each kind does:
//
//   - ai_credits: a lot of Credits AI credits (source "grant") that
//     expires after CreditValidityMonths (the billing pricing setting);
//   - trial_days: Days added to a running trial; a trial that ended
//     without a payment (read-only, never paid) starts again for Days;
//     any other company gets ErrNotApplicable;
//   - feature: Feature switched on for Days on top of the plan (a running
//     grant of the same feature is extended), whatever the plan includes;
//   - extension: an extension free (a right of source promo or referral,
//     for Months or for good) or at a discount on its proforma lines
//     (Value basis points or US cents off, for Months or for good). The
//     company installs it itself; the plan's offer does not matter.
package rewards

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/credits"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// Kinds of rewards.
const (
	AICredits = "ai_credits"
	TrialDays = "trial_days"
	Feature   = "feature"
	// PeriodExtension moves the end of the current period (and so the
	// next renewal) by Days or Months without a payment.
	PeriodExtension = "period_extension"
	// Extension gives an extension free or at a discount (Benefit).
	Extension = "extension"
	// MessageBalance is retired: Messora does not pay Meta's message fees
	// (every company pays Meta itself), so there is no message balance to
	// give. Codes and referral tiers made earlier may still carry it; it
	// never validates (ErrRetired).
	MessageBalance = "message_balance"
)

// Kinds lists every reward kind that can be granted.
var Kinds = []string{AICredits, TrialDays, Feature, PeriodExtension, Extension}

// Benefits of an extension reward.
const (
	BenefitFree    = "free"
	BenefitPercent = "percent"
	BenefitAmount  = "amount"
)

// MaxExtensionMonths bounds an extension reward's Months.
const MaxExtensionMonths = 120

var extensionKey = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,39}$`)

// Sources of grants (tenant_feature_grants.source).
const (
	SourcePromoCode = "promo_code"
	SourceReferral  = "referral"
	SourceAdmin     = "admin"
)

// Bounds of one reward.
const (
	MaxDays   = 366
	MaxMonths = 12
)

// Reward is a right to grant.
type Reward struct {
	Kind string
	// Credits is the AI credits of an ai_credits reward.
	Credits int64
	// Days is the length of a trial_days, feature or period_extension
	// reward.
	Days int
	// Months is the length of a period_extension reward (instead of Days),
	// or of an extension reward (0: for good).
	Months int
	// Feature is the plan feature of a feature reward.
	Feature entitlements.Feature
	// Extension, Benefit and Value describe an extension reward: the
	// extension's key, BenefitFree (no Value), BenefitPercent (Value basis
	// points, 1–10,000) or BenefitAmount (Value US cents off each line).
	Extension string
	Benefit   string
	Value     int64
}

// Source names what grants a reward (audit, notes, feature grants).
type Source struct {
	Kind  string // SourcePromoCode, SourceReferral, SourceAdmin
	ID    *uuid.UUID
	Label string // e.g. "code SPRING25"
	By    *uuid.UUID
}

// Granted is what a reward gave (stored with the redemption as JSON).
type Granted struct {
	Kind            string     `json:"kind"`
	Credits         int64      `json:"credits,omitempty"`
	CreditsExpireAt *time.Time `json:"credits_expire_at,omitempty"`
	// BalanceKurus is the message balance a reward gave before the kind
	// was retired (read from earlier records only).
	BalanceKurus     int64      `json:"balance_kurus,omitempty"`
	TrialEndsAt      *time.Time `json:"trial_ends_at,omitempty"`
	Feature          string     `json:"feature,omitempty"`
	FeatureExpiresAt *time.Time `json:"feature_expires_at,omitempty"`
	// PeriodEndsAt is the new end of the extended period (or trial).
	PeriodEndsAt *time.Time `json:"period_ends_at,omitempty"`
	Days         int        `json:"days,omitempty"`
	Months       int        `json:"months,omitempty"`
	// Extension and ExtensionBenefit name what an extension reward gave;
	// ExtensionEndsAt is when its right or discount ends (nil: for good).
	Extension        string     `json:"extension,omitempty"`
	ExtensionBenefit string     `json:"extension_benefit,omitempty"`
	ExtensionEndsAt  *time.Time `json:"extension_ends_at,omitempty"`
	// PlanChanged: the caller drops the company's cached plan after the
	// commit.
	PlanChanged bool `json:"-"`
}

// JSON renders g for storage.
func (g Granted) JSON() []byte {
	b, _ := json.Marshal(g)
	return b
}

// ErrInvalid is a reward that cannot exist (a programming or input error).
var ErrInvalid = errors.New("rewards: invalid reward")

// ErrRetired is a reward of a retired kind (message_balance); it wraps
// ErrInvalid.
var ErrRetired = fmt.Errorf("%w: the message balance is retired", ErrInvalid)

// ErrNotApplicable is a reward the company cannot get now (e.g. trial days
// for a paying company).
var ErrNotApplicable = errors.New("rewards: not applicable to this company now")

// Validate checks the reward's shape.
func (r Reward) Validate() error {
	switch r.Kind {
	case AICredits:
		if r.Credits <= 0 || r.Credits > credits.MaxGrant {
			return fmt.Errorf("%w: credits between 1 and %d", ErrInvalid, credits.MaxGrant)
		}
	case MessageBalance:
		return ErrRetired
	case TrialDays:
		if r.Days < 1 || r.Days > MaxDays {
			return fmt.Errorf("%w: between 1 and %d days", ErrInvalid, MaxDays)
		}
	case Feature:
		if r.Days < 1 || r.Days > MaxDays {
			return fmt.Errorf("%w: between 1 and %d days", ErrInvalid, MaxDays)
		}
		if !entitlements.Grantable(r.Feature) {
			return fmt.Errorf("%w: unknown feature %q", ErrInvalid, r.Feature)
		}
	case PeriodExtension:
		switch {
		case r.Days > 0 && r.Months > 0:
			return fmt.Errorf("%w: days or months, not both", ErrInvalid)
		case r.Months != 0 && (r.Months < 1 || r.Months > MaxMonths):
			return fmt.Errorf("%w: between 1 and %d months", ErrInvalid, MaxMonths)
		case r.Months == 0 && (r.Days < 1 || r.Days > MaxDays):
			return fmt.Errorf("%w: between 1 and %d days, or 1 to %d months", ErrInvalid, MaxDays, MaxMonths)
		}
	case Extension:
		if !extensionKey.MatchString(r.Extension) {
			return fmt.Errorf("%w: unknown extension %q", ErrInvalid, r.Extension)
		}
		if r.Months < 0 || r.Months > MaxExtensionMonths {
			return fmt.Errorf("%w: between 1 and %d months, or for good", ErrInvalid, MaxExtensionMonths)
		}
		switch r.Benefit {
		case BenefitFree:
			if r.Value != 0 {
				return fmt.Errorf("%w: a free extension has no value", ErrInvalid)
			}
		case BenefitPercent:
			if r.Value < 1 || r.Value > 10000 {
				return fmt.Errorf("%w: a percent between 0.01 and 100", ErrInvalid)
			}
		case BenefitAmount:
			if r.Value < 1 {
				return fmt.Errorf("%w: an amount above zero", ErrInvalid)
			}
		default:
			return fmt.Errorf("%w: unknown benefit %q", ErrInvalid, r.Benefit)
		}
	default:
		return fmt.Errorf("%w: unknown kind %q", ErrInvalid, r.Kind)
	}
	return nil
}

// Trial moves a company's trial (billing's subscription state).
type Trial interface {
	// CanExtendTrial reports whether tenant id is in a trial or in a
	// trial that ended unpaid.
	CanExtendTrial(ctx context.Context, q *db.Queries, id uuid.UUID) (bool, error)
	// ExtendTrial adds days to the trial (restarting an ended one) and
	// returns its new end.
	ExtendTrial(ctx context.Context, q *db.Queries, id uuid.UUID, days int, reason string) (time.Time, error)
}

// Period extends a company's paid period or trial (billing's subscription
// state).
type Period interface {
	// CanExtendPeriod reports whether tenant id has a running paid period
	// or trial that can be extended now.
	CanExtendPeriod(ctx context.Context, q *db.Queries, id uuid.UUID) (bool, error)
	// ExtendPeriod moves the end of the running period (or trial) by days
	// or months and returns the new end.
	ExtendPeriod(ctx context.Context, q *db.Queries, id uuid.UUID, days, months int, reason string) (time.Time, error)
}

// Options wires the service.
type Options struct {
	Credits *credits.Service
	Trial   Trial
	Period  Period
	// CreditValidityMonths is how long granted AI credits stay usable.
	CreditValidityMonths func(ctx context.Context) int
}

// Service grants rewards.
type Service struct {
	o   Options
	now func() time.Time
}

// New returns the service.
func New(o Options) *Service {
	if o.CreditValidityMonths == nil {
		o.CreditValidityMonths = func(context.Context) int { return 12 }
	}
	return &Service{o: o, now: time.Now}
}

// SetClock replaces the clock (tests; billing passes its own).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

// Check reports whether the company q is scoped to (tenant id) can get r
// now: ErrInvalid or ErrNotApplicable when not.
func (s *Service) Check(ctx context.Context, q *db.Queries, id uuid.UUID, r Reward) error {
	if err := r.Validate(); err != nil {
		return err
	}
	switch r.Kind {
	case AICredits:
		if s.o.Credits == nil {
			return fmt.Errorf("%w: AI credits are not available", ErrNotApplicable)
		}
	case TrialDays:
		if s.o.Trial == nil {
			return fmt.Errorf("%w: trials are not available", ErrNotApplicable)
		}
		ok, err := s.o.Trial.CanExtendTrial(ctx, q, id)
		if err != nil {
			return err
		}
		if !ok {
			return fmt.Errorf("%w: only a trial (or one that ended unpaid) can be extended", ErrNotApplicable)
		}
	case PeriodExtension:
		if s.o.Period == nil {
			return fmt.Errorf("%w: periods cannot be extended", ErrNotApplicable)
		}
		ok, err := s.o.Period.CanExtendPeriod(ctx, q, id)
		if err != nil {
			return err
		}
		if !ok {
			return fmt.Errorf("%w: no running period or trial to extend now", ErrNotApplicable)
		}
	case Extension:
		known, err := q.ExtensionKnown(ctx, r.Extension)
		if err != nil {
			return err
		}
		if !known {
			return fmt.Errorf("%w: unknown extension %q", ErrInvalid, r.Extension)
		}
	}
	return nil
}

// Grant gives r to the company q is scoped to (tenant id), in the caller's
// transaction.
func (s *Service) Grant(ctx context.Context, q *db.Queries, id uuid.UUID, r Reward, src Source) (Granted, error) {
	if err := s.Check(ctx, q, id, r); err != nil {
		return Granted{}, err
	}
	now := s.now()
	note := "Reward"
	if src.Label != "" {
		note = "Reward: " + src.Label
	}
	g := Granted{Kind: r.Kind}
	switch r.Kind {
	case AICredits:
		exp := now.AddDate(0, s.o.CreditValidityMonths(ctx), 0)
		if _, err := s.o.Credits.Grant(ctx, q, credits.Grant{Credits: r.Credits, Source: "grant", StartsAt: now, ExpiresAt: &exp,
			Note: note, CreatedBy: src.By}); err != nil {
			return Granted{}, err
		}
		g.Credits, g.CreditsExpireAt = r.Credits, &exp
	case TrialDays:
		end, err := s.o.Trial.ExtendTrial(ctx, q, id, r.Days, note)
		if err != nil {
			return Granted{}, err
		}
		g.TrialEndsAt, g.PlanChanged = &end, true
	case Feature:
		start := now
		// A running grant of the same feature is extended, not overlapped.
		last, err := q.LatestFeatureGrantEnd(ctx, db.LatestFeatureGrantEndParams{Feature: string(r.Feature), Now: now})
		if err == nil && last.After(start) {
			start = last
		} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return Granted{}, err
		}
		end := start.AddDate(0, 0, r.Days)
		kind := src.Kind
		if kind == "" {
			kind = SourceAdmin
		}
		if _, err := q.InsertFeatureGrant(ctx, db.InsertFeatureGrantParams{Feature: string(r.Feature), StartsAt: start, ExpiresAt: end,
			Source: kind, SourceID: src.ID, Note: truncate(note, 500)}); err != nil {
			return Granted{}, err
		}
		g.Feature, g.FeatureExpiresAt, g.PlanChanged = string(r.Feature), &end, true
	case PeriodExtension:
		end, err := s.o.Period.ExtendPeriod(ctx, q, id, r.Days, r.Months, note)
		if err != nil {
			return Granted{}, err
		}
		g.PeriodEndsAt, g.Days, g.Months, g.PlanChanged = &end, r.Days, r.Months, true
	case Extension:
		var end *time.Time
		if r.Months > 0 {
			e := now.AddDate(0, r.Months, 0)
			end = &e
		}
		if err := grantExtension(ctx, q, r, src, now, end, truncate(note, 500)); err != nil {
			return Granted{}, err
		}
		g.Extension, g.ExtensionBenefit, g.ExtensionEndsAt, g.Months, g.PlanChanged = r.Extension, r.Benefit, end, r.Months, true
	}
	return g, nil
}

// grantExtension gives the extension free (a right) or at a discount (a
// discount row) from now to end (nil: for good).
func grantExtension(ctx context.Context, q *db.Queries, r Reward, src Source, now time.Time, end *time.Time, note string) error {
	source := "admin"
	switch src.Kind {
	case SourcePromoCode:
		source = "promo"
	case SourceReferral:
		source = "referral"
	}
	if r.Benefit == BenefitFree {
		_, err := q.InsertRight(ctx, db.InsertRightParams{ExtensionKey: r.Extension, Source: source, StartsAt: now, EndsAt: end,
			Discount: []byte("{}"), Note: note, CreatedBy: src.By})
		return err
	}
	p := db.InsertExtensionDiscountParams{ExtensionKey: r.Extension, Source: source, StartsAt: now, EndsAt: end, Note: note}
	v := r.Value
	if r.Benefit == BenefitPercent {
		p.PercentBp = &v
	} else {
		p.AmountCents = &v
	}
	_, err := q.InsertExtensionDiscount(ctx, p)
	return err
}

func truncate(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}
