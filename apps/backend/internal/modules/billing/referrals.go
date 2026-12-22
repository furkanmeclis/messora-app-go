package billing

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The referral programme's side of billing (docs/BILLING.md "Referral
// programme"): the hooks it hears payments and refunds through, the
// discount a referred company's first purchase gets on its own, and the
// period extension reward ("1 month free").

// ReferralHooks is the referral programme as billing sees it. Each call
// runs inside billing's platform transaction scoped to the company (q),
// so what the programme records commits or rolls back with the payment.
type ReferralHooks interface {
	// FirstPurchaseCode is the discount code a referred company's first
	// plan proforma gets when it enters none ("" for none).
	FirstPurchaseCode(ctx context.Context, q *db.Queries, tenantID uuid.UUID) (string, error)
	// Paid tells that a plan period proforma of the company was paid.
	Paid(ctx context.Context, q *db.Queries, f db.Proforma, at time.Time) error
	// Refunded tells that a card payment of the company was refunded.
	Refunded(ctx context.Context, q *db.Queries, tenantID uuid.UUID, at time.Time) error
}

// SetReferrals installs the referral programme's hooks (wired after the
// programme's service exists).
func (s *Service) SetReferrals(h ReferralHooks) { s.o.Referrals = h }

// Now is the billing clock (the referral programme measures its hold
// with it, so tests move both together).
func (s *Service) Now() time.Time { return s.now() }

// autoDiscount reserves the referral discount for a first plan proforma
// entered without a code; a code that does not apply (expired, used up,
// another plan) is silently left out.
func (s *Service) autoDiscount(ctx context.Context, q *db.Queries, id uuid.UUID, plan, cycle string, net int64, pr Prices) (*codeUse, error) {
	if s.o.Referrals == nil {
		return nil, nil
	}
	code, err := s.o.Referrals.FirstPurchaseCode(ctx, q, id)
	if err != nil || code == "" {
		return nil, err
	}
	use, err := s.reserveDiscount(ctx, q, nil, code, plan, cycle, net, pr)
	if _, ok := apperr.As(err); ok {
		return nil, nil
	}
	return use, err
}

// GrantRewardTx gives tenant id a reward and lets record store what was
// given in the same transaction (the referral programme marks its reward
// row granted with it).
func (s *Service) GrantRewardTx(ctx context.Context, id uuid.UUID, r rewards.Reward, src rewards.Source,
	record func(ctx context.Context, q *db.Queries, g rewards.Granted) error) (rewards.Granted, error) {
	var out rewards.Granted
	err := s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, fx *effects) error {
		sub, err := s.lockForReward(ctx, q, r)
		if err != nil {
			return err
		}
		if out, err = s.rewardsFor(fx).Grant(ctx, q, id, r, src); err != nil {
			return err
		}
		if out.PlanChanged {
			fx.invalidate = append(fx.invalidate, id)
		}
		s.afterReward(ctx, q, sub, id, fx, src.Label)
		ch := map[string]any{"kind": r.Kind, "source": src.Kind, "label": src.Label}
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.reward", EntityType: "tenant", EntityID: &id, Changes: ch}); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "tenant.reward", EntityType: "tenant", EntityID: &id, Tenant: &id, Changes: ch}); err != nil {
			return err
		}
		if record != nil {
			return record(ctx, q, out)
		}
		return nil
	})
	return out, err
}

// ── The period extension ───────────────────────────────────────────────────

type periodAdapter struct {
	s  *Service
	fx *effects
}

// extendable is what a period extension changes: a running trial, or a
// running paid period (active, or canceled before its end) whose renewal
// carries no payment yet.
type extendable struct {
	t       db.Tenant
	sub     *db.Subscription
	trial   bool
	renewal *db.Proforma // the unpaid renewal of the current period
}

func (a periodAdapter) state(ctx context.Context, q *db.Queries, id uuid.UUID) (extendable, bool, error) {
	t, sub, err := trialState(ctx, q, id)
	if err != nil {
		return extendable{}, false, err
	}
	e := extendable{t: t, sub: sub}
	now := a.s.now()
	switch t.SubscriptionStatus {
	case StatusTrial:
		e.trial = true
		return e, true, nil
	case StatusActive, StatusCanceled:
	default:
		return e, false, nil // overdue or read-only: after the next payment
	}
	if sub == nil || sub.PeriodEnd == nil || !now.Before(*sub.PeriodEnd) {
		return e, false, nil
	}
	r, err := q.GetRenewalProforma(ctx, sub.PeriodEnd)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
	case err != nil:
		return e, false, err
	case r.Status == "open" || r.Status == "partially_paid":
		if r.PaidKurus > 0 {
			// Money is on the renewal of this period: the extension waits
			// until it is paid (the period then moves on and is extended).
			return e, false, nil
		}
		// So does a renewal an automatic card charge is running for.
		last, err := q.LastRecurringPayment(ctx, r.ID)
		if err == nil && last.Status == "pending" {
			return e, false, nil
		} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return e, false, err
		}
		e.renewal = &r
	}
	return e, true, nil
}

// CanExtendPeriod implements rewards.Period.
func (a periodAdapter) CanExtendPeriod(ctx context.Context, q *db.Queries, id uuid.UUID) (bool, error) {
	_, ok, err := a.state(ctx, q, id)
	return ok, err
}

// ExtendPeriod implements rewards.Period. A paid period ends later; its
// unpaid renewal is voided (a discount reserved on it is released) and
// issued again for the new end by the billing job, renewal_lead_days
// before it, and an automatic renewal charges that one. A discount in
// effect keeps its periods: the free days are not a paid period.
func (a periodAdapter) ExtendPeriod(ctx context.Context, q *db.Queries, id uuid.UUID, days, months int, reason string) (time.Time, error) {
	e, ok, err := a.state(ctx, q, id)
	if err != nil {
		return time.Time{}, err
	}
	if !ok {
		return time.Time{}, rewards.ErrNotApplicable
	}
	shift := func(t time.Time) time.Time {
		if months > 0 {
			return addMonths(t, months)
		}
		return t.AddDate(0, 0, days)
	}
	now := a.s.now()
	var end time.Time
	if e.trial {
		base := now
		if e.t.TrialEndsAt != nil && e.t.TrialEndsAt.After(now) {
			base = *e.t.TrialEndsAt
		}
		end = shift(base)
		if _, err := q.SetTenantTrialEnd(ctx, db.SetTenantTrialEndParams{ID: id, TrialEndsAt: &end}); err != nil {
			return time.Time{}, err
		}
	} else {
		if e.renewal != nil {
			if _, err := a.s.voidProforma(ctx, q, e.renewal.ID, "replaced: the period was extended ("+truncate(reason, 300)+")"); err != nil {
				return time.Time{}, err
			}
		}
		old := *e.sub.PeriodEnd
		end = shift(old)
		e.sub.PeriodEnd = &end
		if err := a.s.save(ctx, q, e.sub); err != nil {
			return time.Time{}, err
		}
		// Bought extensions run with the period, so they renew with it.
		moved, err := moveRenewingRights(ctx, q, &old, e.sub.GraceEndsAt, end)
		if err != nil {
			return time.Time{}, err
		}
		ch := map[string]any{"period_end": []time.Time{old, end}, "reason": reason, "extension_rights_moved": moved}
		if e.renewal != nil {
			ch["voided_renewal"] = e.renewal.Number
		}
		if err := a.s.auditChange(ctx, q, id, "billing.period_extend", ch); err != nil {
			return time.Time{}, err
		}
	}
	a.fx.invalidate = append(a.fx.invalidate, id)
	return end, nil
}
