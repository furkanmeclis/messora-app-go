package referrals

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
)

// The programme as billing sees it (billing.ReferralHooks): each call runs
// in billing's platform transaction scoped to the invited company, so what
// it records commits with the payment or the refund.

var _ billing.ReferralHooks = (*Service)(nil)

// FirstPurchaseCode implements billing.ReferralHooks: the programme's
// discount code for an invited company that never paid for a plan period.
func (s *Service) FirstPurchaseCode(ctx context.Context, q *db.Queries, id uuid.UUID) (string, error) {
	r, err := q.GetReferralByReferee(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if r.Status != StatusSignedUp {
		return "", nil
	}
	st, err := settingsWith(ctx, q)
	if err != nil || !st.Enabled || st.RefereeDiscountCode == nil {
		return "", err
	}
	paid, err := q.HasPaidSubscription(ctx)
	if err != nil || paid {
		return "", err
	}
	return *st.RefereeDiscountCode, nil
}

// Paid implements billing.ReferralHooks: the invited company's first paid
// plan period starts the hold.
func (s *Service) Paid(ctx context.Context, q *db.Queries, f db.Proforma, at time.Time) error {
	r, err := q.GetReferralByRefereeForUpdate(ctx, f.TenantID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil || r.Status != StatusSignedUp {
		return err
	}
	st, err := settingsWith(ctx, q)
	if err != nil {
		return err
	}
	until := at.AddDate(0, 0, st.HoldDays)
	p := updateOf(r)
	p.Status, p.FirstPaidAt, p.FirstProformaID, p.HoldUntil = StatusOnHold, &at, &f.ID, &until
	if _, err := q.UpdateReferral(ctx, p); err != nil {
		return err
	}
	referrer := r.TenantID
	return audit.Record(ctx, q, audit.Entry{Action: "tenant.referral_paid", EntityType: "referral", EntityID: &r.ID, Tenant: &referrer,
		Changes: map[string]any{"referee": r.RefereeTenantID, "proforma": f.Number, "hold_until": until}})
}

// Refunded implements billing.ReferralHooks: a refund during the hold (or
// the review) cancels the referral.
func (s *Service) Refunded(ctx context.Context, q *db.Queries, id uuid.UUID, at time.Time) error {
	r, err := q.GetReferralByRefereeForUpdate(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil || (r.Status != StatusOnHold && r.Status != StatusReview) {
		return err
	}
	return cancel(ctx, q, r, "Refunded during the hold period", at)
}

// cancel ends a referral that will not count (refunded, closed).
func cancel(ctx context.Context, q *db.Queries, r db.Referral, reason string, at time.Time) error {
	p := updateOf(r)
	p.Status, p.Reason, p.DecidedAt = StatusCancelled, reason, &at
	if _, err := q.UpdateReferral(ctx, p); err != nil {
		return err
	}
	referrer := r.TenantID
	return audit.Record(ctx, q, audit.Entry{Action: "tenant.referral_cancel", EntityType: "referral", EntityID: &r.ID, Tenant: &referrer,
		Changes: map[string]any{"referee": r.RefereeTenantID, "reason": reason}})
}

// updateOf is r as an update (the caller changes what it changes).
func updateOf(r db.Referral) db.UpdateReferralParams {
	return db.UpdateReferralParams{ID: r.ID, Status: r.Status, Flags: r.Flags, Reason: r.Reason, FirstPaidAt: r.FirstPaidAt,
		FirstProformaID: r.FirstProformaID, HoldUntil: r.HoldUntil, QualifiedAt: r.QualifiedAt, DecidedAt: r.DecidedAt, DecidedBy: r.DecidedBy}
}
