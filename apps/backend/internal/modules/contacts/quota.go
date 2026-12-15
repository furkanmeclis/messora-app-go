package contacts

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// AllowNewContact is the contact quota check of paths that create a
// contact as a side effect (an API or automation send to a new number): a
// contact that counts already passes; any other needs room in the period's quota
// (409 PLAN_LIMIT_REACHED otherwise, an entitlements.Refusal). tx is the
// caller's transaction: plan.limit_approaching is queued in it; a refusal
// is reported by the transaction's owner once it ended
// (notify.Limits.ReportRefusal), since this transaction usually rolls back.
func (s *Service) AllowNewContact(ctx context.Context, tx pgx.Tx, phone string) error {
	counts, err := db.New(tx).ContactCounts(ctx, phone)
	if err != nil || counts {
		return err
	}
	return s.take(ctx, tx, phone)
}

// AllowContact is AllowNewContact for a message to a contact that exists,
// with or without a phone: one only imported from a phone does not count
// yet, writing to them is what counts them.
func (s *Service) AllowContact(ctx context.Context, tx pgx.Tx, c db.Contact) error {
	if c.Counted {
		return nil
	}
	counts, err := db.New(tx).ContactAnswered(ctx, c.ID)
	if err != nil || counts {
		return err
	}
	return s.take(ctx, tx, entitlements.QuotaKey(c.PhoneE164, c.ID))
}

func (s *Service) take(ctx context.Context, tx pgx.Tx, key string) error {
	res, err := entitlements.ReserveContacts(ctx, db.New(tx), s.plans, []string{key}, time.Now())
	if err != nil {
		return err
	}
	if !res.Take(key) {
		return res.Err()
	}
	return approaching(ctx, tx, res)
}

// approaching queues plan.limit_approaching in the creating transaction
// once the reservation reaches 80 % of the contact limit.
func approaching(ctx context.Context, tx pgx.Tx, res *entitlements.ContactReservation) error {
	if !res.Limited {
		return nil
	}
	return notify.PlanLimit(ctx, tx, notify.Usage{Resource: notify.LimitContacts, Used: res.Used, Limit: res.Limit, Period: res.Period.Start})
}

// CampaignRoom is the contact limit a campaign must keep to. The period
// may count more than the plan allows: inbound contacts are never refused,
// and a lower tier keeps what exists.
func (s *Service) CampaignRoom(ctx context.Context, q *db.Queries) (entitlements.CampaignRoom, error) {
	return entitlements.RoomForCampaign(ctx, q, s.plans, time.Now())
}

// ReserveRecipients prepares counting those of ids that do not count yet,
// in the transaction that queues their campaign messages (they count once
// the message is stored): nil when nobody is new. The caller Takes their
// QuotaKey, and ReportRecipients at the end.
func (s *Service) ReserveRecipients(ctx context.Context, q *db.Queries, ids []uuid.UUID) (*entitlements.ContactReservation, error) {
	fresh, err := q.UncountedContacts(ctx, ids)
	if err != nil || len(fresh) == 0 {
		return nil, err
	}
	keys := make([]string, len(fresh))
	for i, c := range fresh {
		keys[i] = entitlements.QuotaKey(c.PhoneE164, c.ID)
	}
	return entitlements.ReserveContacts(ctx, q, s.plans, keys, time.Now())
}

// ReportRecipients queues the plan limit notification a reservation calls
// for; refused: somebody found no room.
func (s *Service) ReportRecipients(ctx context.Context, tx pgx.Tx, res *entitlements.ContactReservation, refused bool) error {
	if res == nil || !res.Limited {
		return nil
	}
	return notify.PlanLimit(ctx, tx, notify.Usage{Resource: notify.LimitContacts, Used: res.Used, Limit: res.Limit, Period: res.Period.Start, Reached: refused})
}
