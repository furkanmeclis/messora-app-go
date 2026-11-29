package contacts

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// AllowNewContact is the contact quota check of paths that create a
// contact as a side effect (an API or automation send to a new number): an
// existing contact passes; a new one needs room in the period's quota
// (409 PLAN_LIMIT_REACHED otherwise). q is the caller's transaction.
func (s *Service) AllowNewContact(ctx context.Context, q *db.Queries, phone string) error {
	existing, err := q.ExistingContactPhones(ctx, []string{phone})
	if err != nil || len(existing) > 0 {
		return err
	}
	res, err := entitlements.ReserveContacts(ctx, q, s.plans, []string{phone}, time.Now())
	if err != nil {
		return err
	}
	if !res.Take(phone) {
		// The caller's transaction is still open (and rolls back): the
		// notification gets its own transaction once this one returned,
		// never a second connection held alongside it.
		lctx := context.WithoutCancel(ctx)
		go s.limitReached(lctx, res)
		return res.Err()
	}
	return nil
}

// approaching queues plan.limit_approaching in the creating transaction
// once the reservation reaches 80 % of the contact limit.
func approaching(ctx context.Context, tx pgx.Tx, res *entitlements.ContactReservation) error {
	if !res.Limited {
		return nil
	}
	return notify.PlanLimit(ctx, tx, string(entitlements.Contacts), res.Used, res.Limit, res.Period.Start, false)
}

// limitReached queues plan.limit_reached for a refused contact creation in
// its own transaction: the refused request's transaction rolls back. Call
// it after that transaction ended (or detached from it, AllowNewContact),
// never from inside it.
func (s *Service) limitReached(ctx context.Context, res *entitlements.ContactReservation) {
	if res == nil || !res.Limited {
		return
	}
	err := s.txx(ctx, func(tx pgx.Tx, _ *db.Queries) error {
		return notify.PlanLimit(ctx, tx, string(entitlements.Contacts), res.Used, res.Limit, res.Period.Start, true)
	})
	if err != nil {
		s.log.WarnContext(ctx, "queue the plan limit notification", "err", err)
	}
}

// CampaignQuotaGate refuses a campaign start while the period counts more
// contacts than the plan allows (inbound contacts are never refused and a
// lower tier keeps what exists, so the quota can be exceeded): 409
// PLAN_LIMIT_REACHED, resource contacts, with the period's count.
func (s *Service) CampaignQuotaGate(ctx context.Context, q *db.Queries) error {
	over, used, limit, err := entitlements.QuotaFull(ctx, q, s.plans, time.Now())
	if err != nil || !over {
		return err
	}
	return entitlements.ErrLimitAt(entitlements.Contacts, limit, used)
}
