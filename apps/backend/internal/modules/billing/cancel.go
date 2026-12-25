package billing

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Cancelling (docs/BILLING.md "Cancelling"): the owner ends the
// subscription. Nothing changes at once: the paid period and its grace days
// (or the trial) run on, no renewal is issued, reminded or charged, and
// then the workspace turns read-only (status canceled) with its data kept.
// Until then the owner can take it back.

// reasonCancelledByOwner is the status reason of an ended subscription.
const reasonCancelledByOwner = "canceled_by_owner"

// chargeRunning is how long an automatic card charge without an answer
// holds a cancellation back (a later success is kept as account credit).
const chargeRunning = time.Hour

// maxCancelsPerHour bounds cancelling and taking back: each sends e-mails.
const maxCancelsPerHour = 5

// cancelDates are the end of a subscription that is not renewed: when the
// paid period (or the trial) ends and when the workspace turns read-only.
type cancelDates struct{ Ends, ReadOnly time.Time }

// cancelDatesOf computes them (false: nothing is running that could end).
func cancelDatesOf(t db.Tenant, sub db.Subscription, graceDays int) (cancelDates, bool) {
	switch t.SubscriptionStatus {
	case StatusTrial:
		if t.TrialEndsAt != nil {
			return cancelDates{*t.TrialEndsAt, *t.TrialEndsAt}, true
		}
	case StatusActive, StatusPastDue:
		if sub.PeriodEnd == nil {
			return cancelDates{}, false
		}
		// The grace of a period that ended already was fixed then.
		if sub.GraceEndsAt != nil {
			return cancelDates{*sub.PeriodEnd, *sub.GraceEndsAt}, true
		}
		return cancelDates{*sub.PeriodEnd, sub.PeriodEnd.AddDate(0, 0, graceDays)}, true
	}
	return cancelDates{}, false
}

// ownerOnly lets only a signed-in owner through: not another role, not a
// support session, an API key, a connected app or the assistant.
func ownerOnly(p *principal.Principal) error {
	if p == nil || p.Kind != principal.KindUser || p.RoleKey != "owner" || p.Support != nil || p.MCP != nil || p.Assistant != nil {
		return apperr.Forbidden(CodeSubscriptionOwnerOnly, "Only an owner of the workspace can cancel the subscription or take the cancellation back.")
	}
	return nil
}

func periodKeyOf(end time.Time) string { return end.UTC().Format(time.RFC3339) }

// CancelSubscription ends the context tenant's subscription with its paid
// period. Repeating it changes nothing.
func (s *Service) CancelSubscription(ctx context.Context, actor *principal.Principal) error {
	if err := ownerOnly(actor); err != nil {
		return err
	}
	id := tenant.ID(ctx)
	return s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, fx *effects) error {
		sub, err := s.ensure(ctx, q)
		if err != nil {
			return err
		}
		t, err := q.GetTenantForUpdate(ctx, id)
		if err != nil {
			return err
		}
		_, pricing, err := s.settings(ctx)
		if err != nil {
			return err
		}
		now := s.now()
		dates, ok := cancelDatesOf(t, sub, pricing.API.GraceDays)
		if !ok || !now.Before(dates.ReadOnly) {
			return &apperr.Error{Status: http.StatusConflict, Code: CodeSubscriptionNotRunning, Message: "There is no running subscription to cancel."}
		}
		if sub.CancelRequestedAt != nil {
			return nil
		}
		n, err := q.CountRecentCancellations(ctx)
		if err != nil {
			return err
		}
		if n >= maxCancelsPerHour {
			return apperr.RateLimited("RATE_LIMITED", "Too many changes. Try again later.", time.Hour)
		}
		voided, err := s.voidForCancel(ctx, q, sub, now)
		if err != nil {
			return err
		}
		by := actor.ID
		sub.CancelRequestedAt, sub.CancelRequestedBy = &now, &by
		// A plan or cycle waiting for the next renewal has none to wait for.
		sub.PendingPlanKey, sub.PendingCycle, sub.PendingContactTier = nil, nil, nil
		if err := s.save(ctx, q, &sub); err != nil {
			return err
		}
		ch := map[string]any{"ends_at": dates.Ends, "read_only_at": dates.ReadOnly}
		if len(voided) > 0 {
			ch["voided_proformas"] = voided
		}
		if err := s.auditCancel(ctx, q, id, "cancel", ch); err != nil {
			return err
		}
		fx.later(func(ctx context.Context) { s.mailCancelled(ctx, id, templates.SubscriptionCancelScheduled, dates) })
		return nil
	})
}

// voidForCancel voids the open plan proforma and the open renewal nothing
// was paid on, so neither can be paid by accident; one with money on it
// stays open (paying the rest renews the subscription). A card charge in
// progress decides first.
func (s *Service) voidForCancel(ctx context.Context, q *db.Queries, sub db.Subscription, now time.Time) ([]string, error) {
	var open []db.Proforma
	if f, err := q.GetOpenPlanProforma(ctx); err == nil {
		open = append(open, f)
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	if sub.PeriodEnd != nil {
		r, err := q.GetRenewalProforma(ctx, sub.PeriodEnd)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if err == nil && (r.Status == "open" || r.Status == "partially_paid") && (len(open) == 0 || open[0].ID != r.ID) {
			open = append(open, r)
		}
	}
	var voided []string
	for _, f := range open {
		last, err := q.LastRecurringPayment(ctx, f.ID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if err == nil && last.Status == "pending" && now.Sub(last.CreatedAt) < chargeRunning {
			return nil, &apperr.Error{Status: http.StatusConflict, Code: CodeCardChargeRunning,
				Message: "A card payment is being processed for this subscription. Try again in a few minutes."}
		}
		if f.PaidKurus > 0 {
			continue
		}
		if _, err := s.voidProforma(ctx, q, f.ID, "the subscription was cancelled"); err != nil {
			return nil, err
		}
		voided = append(voided, f.Number)
		if f.Renewal && sub.PeriodEnd != nil {
			key := periodKeyOf(*sub.PeriodEnd)
			if err := q.ReopenRenewalEvent(ctx, db.ReopenRenewalEventParams{Key: key, Voided: key + ":cancelled:" + f.ID.String()}); err != nil {
				return nil, err
			}
		}
	}
	return voided, nil
}

// ResumeSubscription takes the cancellation back while the subscription
// still runs; inside the renewal window the renewal is issued right away.
func (s *Service) ResumeSubscription(ctx context.Context, actor *principal.Principal) error {
	if err := ownerOnly(actor); err != nil {
		return err
	}
	id := tenant.ID(ctx)
	err := s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, fx *effects) error {
		sub, err := s.ensure(ctx, q)
		if err != nil {
			return err
		}
		t, err := q.GetTenantForUpdate(ctx, id)
		if err != nil {
			return err
		}
		_, pricing, err := s.settings(ctx)
		if err != nil {
			return err
		}
		dates, ok := cancelDatesOf(t, sub, pricing.API.GraceDays)
		if sub.CancelRequestedAt == nil || !ok || !s.now().Before(dates.ReadOnly) {
			return &apperr.Error{Status: http.StatusConflict, Code: CodeSubscriptionNotEnding,
				Message: "There is no cancellation to take back. If the subscription is over, choose a plan to start again."}
		}
		// A plan chosen in the grace days gives way to the renewal.
		if f, err := q.GetOpenPlanProforma(ctx); err == nil {
			if t.SubscriptionStatus != StatusTrial && f.Kind == KindSubscription && !f.Renewal && f.PaidKurus == 0 {
				if _, err := s.voidProforma(ctx, q, f.ID, "the cancellation was taken back"); err != nil {
					return err
				}
			}
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		sub.CancelRequestedAt, sub.CancelRequestedBy = nil, nil
		if t.SubscriptionStatus == StatusActive {
			sub.GraceEndsAt, sub.StatusReason = nil, "" // the job sets them again while the renewal is unpaid
		}
		if err := s.save(ctx, q, &sub); err != nil {
			return err
		}
		if err := s.auditCancel(ctx, q, id, "cancel_undo", nil); err != nil {
			return err
		}
		fx.later(func(ctx context.Context) { s.mailCancelled(ctx, id, templates.SubscriptionCancelUndone, dates) })
		return nil
	})
	if err != nil {
		return err
	}
	// The job would do it within its next run; the page shows it at once.
	if _, err := s.Tick(ctx); err != nil {
		s.o.Logger.WarnContext(ctx, "billing run after a cancellation was taken back", "tenant_id", id, "err", err)
	}
	return nil
}

// auditCancel records a cancellation step in the company's and the
// platform's audit log.
func (s *Service) auditCancel(ctx context.Context, q *db.Queries, id uuid.UUID, step string, ch map[string]any) error {
	if err := s.auditChange(ctx, q, id, "billing.subscription_"+step, ch); err != nil {
		return err
	}
	return audit.Record(ctx, q, audit.Entry{Action: "tenant.subscription_" + step, EntityType: "tenant", EntityID: &id, Tenant: &id, Changes: ch})
}

// tickCancelled is the billing job for a cancelled subscription with a paid
// period: no renewal; bought extensions run on through the grace days like
// the plan, then the subscription is over.
func (s *Service) tickCancelled(ctx context.Context, q *db.Queries, id uuid.UUID, sub *db.Subscription, status string, graceDays int,
	now time.Time, fx *effects, res *TickResult) error {
	end := *sub.PeriodEnd
	if now.Before(end) {
		return nil
	}
	if sub.GraceEndsAt == nil {
		grace := end.AddDate(0, 0, graceDays)
		sub.GraceEndsAt, sub.StatusReason = &grace, reasonCancelledByOwner
		if err := s.save(ctx, q, sub); err != nil {
			return err
		}
		if _, err := q.ExtendRenewingRights(ctx, db.ExtendRenewingRightsParams{ToAt: &grace, FromAt: &end}); err != nil {
			return err
		}
		fx.invalidate = append(fx.invalidate, id)
	}
	if now.Before(*sub.GraceEndsAt) {
		return nil
	}
	return s.endCancelled(ctx, q, id, sub, status, end, now, fx, res)
}

// endCancelled turns the workspace of a cancelled subscription read-only.
func (s *Service) endCancelled(ctx context.Context, q *db.Queries, id uuid.UUID, sub *db.Subscription, status string, ended, now time.Time,
	fx *effects, res *TickResult) error {
	sub.ReadOnlySince, sub.StatusReason = &now, reasonCancelledByOwner
	if err := s.save(ctx, q, sub); err != nil {
		return err
	}
	if err := s.setStatus(ctx, q, id, status, StatusCanceled, "cancelled by the owner", fx); err != nil {
		return err
	}
	res.Transitions = append(res.Transitions, status+"→canceled")
	n, err := q.InsertBillingEvent(ctx, db.InsertBillingEventParams{Kind: "read_only", Key: "cancelled:" + periodKeyOf(ended)})
	if err != nil {
		return err
	}
	if n == 1 {
		fx.later(func(ctx context.Context) {
			s.mailCancelled(ctx, id, templates.SubscriptionCancelEnded, cancelDates{ended, now})
		})
	}
	return nil
}

// mailCancelled e-mails the owners and the billing contact about a step of
// the cancellation.
func (s *Service) mailCancelled(ctx context.Context, id uuid.UUID, stage string, d cancelDates) {
	at := s.now()
	s.notify(ctx, id, templates.SubscriptionCancelled, func(c templates.Common, link func(string) string, loc *time.Location) templates.Data {
		return templates.SubscriptionCancelledData{Common: c, Stage: stage, At: at.In(loc), EndsAt: d.Ends.In(loc), ReadOnlyAt: d.ReadOnly.In(loc),
			BillingURL: link(BillingPath)}
	})
}

// CancelBillingSubscription implements api.ServerInterface.
func (h *Handler) CancelBillingSubscription(w http.ResponseWriter, r *http.Request) {
	h.cancelStep(w, r, h.svc.CancelSubscription)
}

// ResumeBillingSubscription implements api.ServerInterface.
func (h *Handler) ResumeBillingSubscription(w http.ResponseWriter, r *http.Request) {
	h.cancelStep(w, r, h.svc.ResumeSubscription)
}
