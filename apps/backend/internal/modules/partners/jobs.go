package partners

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// expireBatch bounds one run's work (the next run goes on).
const expireBatch = 500

// ExpireResult is what one run of the expiry job did.
type ExpireResult struct {
	Customers int
	Credits   int64
}

// ExpireDue writes off the remainders of every lot past its expiry (the
// platform job partners:expire): it finds the companies with such lots as
// the platform role, then expires each customer's lots in that company's
// own transaction (row-level security).
func (s *Service) ExpireDue(ctx context.Context) (ExpireResult, error) {
	var res ExpireResult
	now := s.now()
	tenants, err := s.q.ListTenantsWithDuePartnerLots(pctx(ctx), db.ListTenantsWithDuePartnerLotsParams{Now: now, Lim: expireBatch})
	if err != nil {
		return res, err
	}
	var errs []error
	for _, tid := range tenants {
		tctx := tenant.WithID(ctx, tid)
		customers, err := s.q.ListDuePartnerCustomers(tctx, db.ListDuePartnerCustomersParams{Now: now, Lim: expireBatch})
		if err != nil {
			errs = append(errs, fmt.Errorf("tenant %s: %w", tid, err))
			continue
		}
		for _, cid := range customers {
			n, err := s.Expire(tctx, cid)
			if err != nil {
				errs = append(errs, fmt.Errorf("customer %s: %w", cid, err))
				continue
			}
			if n > 0 {
				res.Customers++
				res.Credits += n
			}
		}
	}
	return res, errors.Join(errs...)
}

// UnsettledAfter is how long a send's outcome may stay unknown: a send
// still reserved this long after it was made (Meta never reported it sent
// or failed) gets its credits released, so the customer is not charged
// for an outcome nobody knows (docs/PARTNERS.md "Settlement").
const UnsettledAfter = 7 * 24 * time.Hour

// unsettledStale reports whether a send's reservation is due for release
// at now.
func unsettledStale(pm db.PartnerMessage, now time.Time) bool {
	return pm.Settlement == SettleReserved && pm.ReservationID != nil && !pm.CreatedAt.After(now.Add(-UnsettledAfter))
}

// ReleaseResult is what one run of the release did.
type ReleaseResult struct {
	Sends   int
	Credits int64
}

// ReleaseUnsettled releases the reservations of sends whose outcome stayed
// unknown for UnsettledAfter (the partners:expire job, after the expiry):
// it finds the companies with such sends as the platform role, then
// settles each send in that company's own transaction, as released, and
// tells the provider (message.unknown).
func (s *Service) ReleaseUnsettled(ctx context.Context) (ReleaseResult, error) {
	var res ReleaseResult
	now := s.now()
	before := now.Add(-UnsettledAfter)
	tenants, err := s.q.ListTenantsWithStalePartnerSends(pctx(ctx), db.ListTenantsWithStalePartnerSendsParams{Before: before, Lim: expireBatch})
	if err != nil {
		return res, err
	}
	var errs []error
	for _, tid := range tenants {
		tctx := tenant.WithID(ctx, tid)
		sends, err := s.q.ListStalePartnerSends(tctx, db.ListStalePartnerSendsParams{Before: before, Lim: expireBatch})
		if err != nil {
			errs = append(errs, fmt.Errorf("tenant %s: %w", tid, err))
			continue
		}
		for _, pm := range sends {
			if !unsettledStale(pm, now) {
				continue
			}
			ok, err := s.releaseUnsettled(tctx, pm.MessageID)
			if err != nil {
				errs = append(errs, fmt.Errorf("send %s: %w", pm.MessageID, err))
				continue
			}
			if ok {
				res.Sends++
				res.Credits += pm.Credits
			}
		}
	}
	return res, errors.Join(errs...)
}

// releaseUnsettled settles one send as released (false: it was settled
// meanwhile). The send's row is locked before the customer's (the lock
// order of settlement).
func (s *Service) releaseUnsettled(ctx context.Context, id uuid.UUID) (bool, error) {
	released := false
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		pm, err := q.SettlePartnerMessage(ctx, db.SettlePartnerMessageParams{MessageID: id, Settlement: SettleReleased})
		if noRows(err) {
			return nil
		}
		if err != nil {
			return err
		}
		if pm.ReservationID != nil {
			err := s.Release(ctx, tx, *pm.ReservationID)
			if ae, ok := apperr.As(err); ok && ae.Code == CodeSettled {
				err = nil
			}
			if err != nil {
				return err
			}
		}
		released = true
		marked, err := q.MarkPartnerMessageEvent(ctx, db.MarkPartnerMessageEventParams{MessageID: id, Event: StateUnknown})
		if noRows(err) {
			return nil
		}
		if err != nil {
			return err
		}
		m, err := q.GetMessage(ctx, id)
		if err != nil {
			return err
		}
		return emitMessage(ctx, tx, m, marked, StateUnknown)
	})
	return released, err
}
