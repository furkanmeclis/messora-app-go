package contacts

import (
	"context"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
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
		return res.Err()
	}
	return nil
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
