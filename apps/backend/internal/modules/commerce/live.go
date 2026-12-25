package commerce

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// Statuses of a live lookup (store_lookups.status).
const (
	LookupPending  = "pending"
	LookupDone     = "done"
	LookupNotFound = "not_found"
	LookupFailed   = "failed"
)

const (
	// freshFor: an order read within this time is not read again.
	freshFor = time.Minute
	// liveWait is how long the AI waits for the store, checked every
	// livePoll.
	liveWait = 5 * time.Second
	livePoll = 150 * time.Millisecond
)

// refresh has an order read from the store before the AI answers about
// it. This application never calls a store: it writes the request, the
// extensions service reads the order into the model, and this waits a few
// seconds for it. Whatever comes of it, the caller then reads the stored
// order, again by the customer's own phone number: a number that is
// somebody else's order takes the same way as one that does not exist.
func (s *Service) refresh(ctx context.Context, phone, number string) error {
	var reqs []db.RequestStoreLookupParams
	ref, err := s.q.LookupOrderRef(ctx, db.LookupOrderRefParams{Phone: phone, Number: number})
	switch {
	case err == nil && time.Since(ref.SyncedAt) < freshFor:
		return nil
	case err == nil:
		reqs = append(reqs, db.RequestStoreLookupParams{StoreID: ref.StoreID, ExternalID: ref.ExternalID})
	case errors.Is(err, pgx.ErrNoRows):
		stores, err := s.q.ListLiveStores(ctx)
		if err != nil {
			return err
		}
		for _, st := range stores {
			reqs = append(reqs, db.RequestStoreLookupParams{StoreID: st.ID, Number: number})
		}
	default:
		return err
	}
	var ids []uuid.UUID
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		for _, r := range reqs {
			id, err := q.RequestStoreLookup(ctx, r)
			if errors.Is(err, pgx.ErrNoRows) {
				continue
			}
			if err != nil {
				return err
			}
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(connect.TypeStoreLookup), connect.LookupTask{LookupID: id}, 0); err != nil {
				return err
			}
			ids = append(ids, id)
		}
		return nil
	})
	if err != nil || len(ids) == 0 {
		return err
	}
	end := time.NewTimer(liveWait)
	defer end.Stop()
	poll := time.NewTicker(livePoll)
	defer poll.Stop()
	for {
		n, err := s.q.CountPendingStoreLookups(ctx, ids)
		if err != nil || n == 0 {
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-end.C:
			return nil
		case <-poll.C:
		}
	}
}
