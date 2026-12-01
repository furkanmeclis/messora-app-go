package partners

import (
	"context"
	"errors"
	"fmt"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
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
