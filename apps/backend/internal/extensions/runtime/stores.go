package runtime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/modules/commerce"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// Reading stores (docs/COMMERCE.md §2). A task reads one page, stores it
// with the cursor and queues the next one after the wait the rate limit
// asks for.
const (
	// syncEvery is the catch-up's interval.
	syncEvery = 15 * time.Minute
	// fullEvery: products are read in full once a week, which finds the
	// ones the store no longer has.
	fullEvery = 7 * 24 * time.Hour
	// ordersBack is how far back the import reads orders.
	ordersBack = 180 * 24 * time.Hour
	// overlap: a catch-up reads a little before the last run's start again
	// (the store's clock is not Messora's).
	overlap = 5 * time.Minute
	// pageLimit and pageTimeout bound one page. The timeout stays below the
	// three minutes a claim holds a store.
	pageLimit   = 50
	pageTimeout = 150 * time.Second
	// liveTimeout bounds a live lookup: the AI waits five seconds.
	liveTimeout = 4 * time.Second
	// restartAfter failures of one page the run starts from the beginning
	// (a cursor the store no longer accepts).
	restartAfter = 5
	// defaultPerMinute is the rate limit of a manifest that names none.
	defaultPerMinute = 60
)

// store returns the connection's adapter when its extension is a store:
// the code has one, and the manifest declares it and has the permission.
func (l loaded) store() (sdk.StoreAdapter, bool) {
	a, ok := l.rt.(sdk.StoreAdapter)
	return a, ok && l.manifest.points.Contributes.Store != nil && l.manifest.permits(registry.PermStoresWrite)
}

// pause is the wait that keeps requests within the manifest's limit.
func (l loaded) pause(requests int) time.Duration {
	perMinute := l.manifest.Limits.RequestsPerMinute
	if perMinute < 1 {
		perMinute = defaultPerMinute
	}
	return time.Duration(max(requests, 1)) * time.Minute / time.Duration(perMinute)
}

// openStore creates or updates a connection's store and starts its import.
func (s *Service) openStore(ctx context.Context, l loaded, info sdk.StoreInfo) error {
	decl := l.manifest.points.Contributes.Store
	st, err := s.commerce.SaveStore(ctx, l.row, info, decl.AILookups)
	if err != nil {
		return err
	}
	for _, r := range decl.Resources {
		if err := s.q.EnsureStoreSync(ctx, db.EnsureStoreSyncParams{StoreID: st.ID, Resource: r}); err != nil {
			return err
		}
	}
	return s.queueSync(ctx, l.row.ID, 0)
}

func (s *Service) queueSync(ctx context.Context, connection uuid.UUID, wait time.Duration) error {
	_, err := outbox.Write(ctx, s.o.Pool, outbox.TaskTopic(connect.TypeStoreSync), connect.ConnectionTask{ConnectionID: connection}, wait)
	return err
}

// tickStores queues the stores whose next page or catch-up is due and
// whose task is missing (a restart, a new run); tidy deletes old orders
// and lookups. A second task for a store does no harm: one claims the
// page, the other finds nothing to do.
func (s *Service) tickStores(ctx context.Context, tidy bool) error {
	due, err := s.q.ListDueStoreSyncs(ctx)
	if err != nil {
		return err
	}
	for _, id := range due {
		if err := s.queueSync(ctx, id, 0); err != nil {
			return err
		}
	}
	if !tidy {
		return nil
	}
	if _, err := s.q.DeleteOldStoreOrders(ctx); err != nil {
		return err
	}
	_, err = s.q.DeleteOldStoreLookups(ctx)
	return err
}

// claimSync takes the store's next due resource, pgx.ErrNoRows when there
// is none or another worker reads the store.
func (s *Service) claimSync(ctx context.Context, store uuid.UUID) (y db.StoreSync, err error) {
	err = database.InTx(ctx, s.o.Pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		if _, err := q.LockStore(ctx, store); err != nil {
			return err
		}
		y, err = q.ClaimStoreSync(ctx, store)
		return err
	})
	return y, err
}

// handleStoreSync reads the next page of a store.
func (s *Service) handleStoreSync(ctx context.Context, t *asynq.Task) error {
	var p connect.ConnectionTask
	if err := json.Unmarshal(t.Payload(), &p); err != nil {
		return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
	}
	l, err := s.load(ctx, s.q, p.ConnectionID)
	if errors.Is(err, pgx.ErrNoRows) || errors.Is(err, errNoRuntime) {
		return nil
	}
	if err != nil {
		return err
	}
	adapter, ok := l.store()
	if !ok {
		return nil
	}
	st, err := s.q.GetStoreByConnection(ctx, l.row.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	y, err := s.claimSync(ctx, st.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}

	starting := y.RunStartedAt == nil
	if starting {
		s.startRun(&y)
	}
	pctx, cancel := context.WithTimeout(ctx, pageTimeout)
	defer cancel()
	page, perr := s.readPage(pctx, adapter, l, &st, y, starting)
	if perr == nil {
		perr = s.savePage(pctx, st, &y, page)
	}
	var wait time.Duration
	switch {
	case perr != nil:
		if ctx.Err() != nil {
			// The service stops: the claim ends by itself, the page is
			// read again.
			return ctx.Err()
		}
		wait = failRun(&y, perr)
		s.log.WarnContext(ctx, "extensions: store page not read", "extension", l.row.ExtensionKey, "connection", l.row.ID,
			"resource", y.Resource, "failures", y.Failures, "code", y.ErrorCode, "err", perr)
	case page.Next != "":
		y.Cursor, y.Failures, y.ErrorCode, y.ErrorMessage = page.Next, 0, "", ""
		wait = l.pause(page.Requests)
	default:
		if err := s.finishRun(ctx, st, &y); err != nil {
			return err
		}
		wait = syncEvery
	}
	if err := s.q.SaveStoreSync(ctx, db.SaveStoreSyncParams{Mode: y.Mode, RunStartedAt: y.RunStartedAt, ChangesSince: y.ChangesSince,
		Cursor: y.Cursor, Items: y.Items, Skipped: y.Skipped, SyncedTo: y.SyncedTo, LastFullAt: y.LastFullAt, LastSuccessAt: y.LastSuccessAt,
		Failures: y.Failures, ErrorCode: y.ErrorCode, ErrorMessage: y.ErrorMessage, FullStarted: starting && y.Mode == modeFull,
		WaitSeconds: wait.Seconds(), StoreID: y.StoreID, Resource: y.Resource}); err != nil {
		return err
	}
	// Both resources share the limit; the next task takes whichever is due.
	next := l.pause(page.Requests)
	var e *sdk.Error
	if errors.As(perr, &e) && e.RetryAfter > next {
		next = e.RetryAfter
	}
	if err := s.q.PaceStoreSyncs(ctx, db.PaceStoreSyncsParams{StoreID: st.ID, WaitSeconds: next.Seconds()}); err != nil {
		return err
	}
	if next > time.Minute {
		return nil // the tick queues it when it is due
	}
	return s.queueSync(ctx, l.row.ID, next)
}

// Modes of a run.
const (
	modeFull    = "full"
	modeChanges = "changes"
)

// startRun decides what a new run reads: everything the first time, when
// it was asked for and, for products, once a week; else what changed.
func (s *Service) startRun(y *db.StoreSync) {
	now := time.Now().UTC()
	y.RunStartedAt, y.Cursor, y.Items, y.Skipped = &now, "", 0, 0
	y.Mode, y.ChangesSince = modeFull, nil
	weekly := y.Resource == sdk.ResourceProducts && (y.LastFullAt == nil || now.Sub(*y.LastFullAt) > fullEvery)
	if !y.FullRequested && !weekly && y.SyncedTo != nil {
		since := y.SyncedTo.Add(-overlap)
		y.Mode, y.ChangesSince = modeChanges, &since
	}
}

// readPage asks the adapter for the run's next page. A full run first
// reads the store's own data again (its currency may have changed).
func (s *Service) readPage(ctx context.Context, a sdk.StoreAdapter, l loaded, st *db.Store, y db.StoreSync, starting bool) (sdk.Page, error) {
	if starting && y.Mode == modeFull {
		info, err := a.StoreInfo(ctx, l.conn)
		if err != nil {
			return sdk.Page{}, err
		}
		if *st, err = s.commerce.SaveStore(ctx, l.row, info, l.manifest.points.Contributes.Store.AILookups); err != nil {
			return sdk.Page{}, err
		}
	}
	r := sdk.PageRequest{Resource: y.Resource, Cursor: y.Cursor, Limit: pageLimit}
	if y.ChangesSince != nil {
		r.Since = *y.ChangesSince
	}
	if y.Resource == sdk.ResourceOrders {
		r.From = y.RunStartedAt.Add(-ordersBack)
	}
	page, err := a.StorePage(ctx, l.conn, r)
	if err == nil && page.Next != "" && (page.Next == y.Cursor || len(page.Next) > 2000) {
		return page, sdk.Errorf(sdk.CodeInvalid, true, "the store's list does not move on")
	}
	return page, err
}

// savePage stores a page. Data that cannot be used is counted and left
// out; only Messora's own errors stop the page.
func (s *Service) savePage(ctx context.Context, st db.Store, y *db.StoreSync, page sdk.Page) error {
	items, skipped := int64(0), int64(0)
	for _, p := range page.Products {
		items++
		saved, err := s.commerce.SaveProduct(ctx, st, p)
		if errors.Is(err, commerce.ErrInvalid) {
			skipped++
			continue
		}
		if err != nil {
			return err
		}
		if !saved {
			// A webhook brought a newer version; the store has the product.
			if err := s.q.TouchStoreProduct(ctx, db.TouchStoreProductParams{StoreID: st.ID, ExternalID: p.ExternalID}); err != nil {
				return err
			}
		}
	}
	for _, o := range page.Orders {
		items++
		if _, err := s.commerce.SaveOrder(ctx, st, o); errors.Is(err, commerce.ErrInvalid) {
			skipped++
		} else if err != nil {
			return err
		}
	}
	y.Items, y.Skipped = y.Items+items, y.Skipped+skipped
	return nil
}

// finishRun ends a run after its last page.
func (s *Service) finishRun(ctx context.Context, st db.Store, y *db.StoreSync) error {
	started, now := *y.RunStartedAt, time.Now().UTC()
	if y.Mode == modeFull {
		if y.Resource == sdk.ResourceProducts {
			if _, err := s.q.DeleteUnseenStoreProducts(ctx, db.DeleteUnseenStoreProductsParams{StoreID: st.ID, Before: started.Add(-overlap)}); err != nil {
				return err
			}
		}
		y.LastFullAt = &now
	}
	y.SyncedTo, y.LastSuccessAt, y.RunStartedAt = &started, &now, nil
	y.Cursor, y.Failures, y.ErrorCode, y.ErrorMessage = "", 0, "", ""
	return nil
}

// failRun records a page that failed and returns the wait before it is
// read again: the store's own, else one to sixty minutes. The run goes on
// from its cursor; after several permanent failures it starts again.
func failRun(y *db.StoreSync, err error) time.Duration {
	y.Failures++
	y.ErrorCode, y.ErrorMessage = sdk.CodeOf(err), message(err)
	if errors.Is(err, context.DeadlineExceeded) {
		y.ErrorCode, y.ErrorMessage = sdk.CodeUnreachable, "the store answers too slowly"
	}
	if y.Cursor != "" && sdk.IsPermanent(err) && y.Failures%restartAfter == 0 {
		y.Cursor = ""
	}
	wait := min(time.Minute<<min(y.Failures-1, 6), time.Hour)
	var e *sdk.Error
	if errors.As(err, &e) && e.RetryAfter > 0 {
		wait = e.RetryAfter
	}
	return wait
}

// storeChange stores what a webhook changed and reports whether it was
// about the store model. A change that cannot be read never holds up the
// automations: the next catch-up brings it.
func (s *Service) storeChange(ctx context.Context, l loaded, d sdk.Delivery) bool {
	adapter, ok := l.store()
	if !ok {
		return false
	}
	st, err := s.q.GetStoreByConnection(ctx, l.row.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return false // not open yet: the import brings it
	}
	var ch sdk.Change
	if err == nil {
		if ch, err = adapter.StoreChange(ctx, l.conn, d); err == nil {
			err = s.saveChange(ctx, st, l.manifest.points.Contributes.Store.Resources, ch)
		}
	}
	if err != nil {
		s.log.WarnContext(ctx, "extensions: store change not read", "extension", l.row.ExtensionKey, "connection", l.row.ID,
			"topic", d.Topic, "err", err)
		if err := s.q.StoreCatchUpSoon(ctx, st.ID); err != nil {
			s.log.ErrorContext(ctx, "extensions: store catch-up", "connection", l.row.ID, "err", err)
		}
		return false
	}
	return !ch.Empty()
}

func (s *Service) saveChange(ctx context.Context, st db.Store, resources []string, ch sdk.Change) error {
	var errs []error
	if slices.Contains(resources, sdk.ResourceProducts) {
		for _, p := range ch.Products {
			_, err := s.commerce.SaveProduct(ctx, st, p)
			errs = append(errs, err)
		}
		for _, id := range ch.DeletedProducts {
			errs = append(errs, s.commerce.DeleteProduct(ctx, st, id))
		}
	}
	if slices.Contains(resources, sdk.ResourceOrders) {
		for _, o := range ch.Orders {
			_, err := s.commerce.SaveOrder(ctx, st, o)
			errs = append(errs, err)
		}
		for _, id := range ch.DeletedOrders {
			errs = append(errs, s.commerce.DeleteOrder(ctx, st, id))
		}
	}
	return errors.Join(errs...)
}

// handleStoreLookup reads one order from its store now (the AI waits for
// it). It is never retried: the AI answers from the stored order then.
func (s *Service) handleStoreLookup(ctx context.Context, t *asynq.Task) error {
	var p connect.LookupTask
	if err := json.Unmarshal(t.Payload(), &p); err != nil {
		return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
	}
	k, err := s.q.GetStoreLookup(ctx, p.LookupID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if k.Status != commerce.LookupPending {
		return nil
	}
	status := commerce.LookupFailed
	if time.Since(k.RequestedAt) < time.Minute {
		if status, err = s.liveLookup(ctx, k); err != nil {
			s.log.WarnContext(ctx, "extensions: live lookup failed", "connection", k.ConnectionID, "err", err)
		}
	}
	return s.q.FinishStoreLookup(ctx, db.FinishStoreLookupParams{ID: k.ID, Status: status})
}

func (s *Service) liveLookup(ctx context.Context, k db.GetStoreLookupRow) (string, error) {
	l, err := s.load(ctx, s.q, k.ConnectionID)
	if err != nil {
		return commerce.LookupFailed, err
	}
	adapter, ok := l.store()
	if !ok || l.row.Status != connect.StatusActive {
		return commerce.LookupFailed, nil
	}
	st, err := s.q.GetStoreByConnection(ctx, l.row.ID)
	if err != nil {
		return commerce.LookupFailed, err
	}
	lctx, cancel := context.WithTimeout(ctx, liveTimeout)
	defer cancel()
	o, err := adapter.StoreOrder(lctx, l.conn, sdk.OrderRef{ExternalID: k.ExternalID, Number: k.Number})
	if perr := s.q.PaceStoreSyncs(ctx, db.PaceStoreSyncsParams{StoreID: st.ID, WaitSeconds: l.pause(1).Seconds()}); perr != nil {
		return commerce.LookupFailed, perr
	}
	if errors.Is(err, sdk.ErrNotFound) {
		if k.ExternalID != "" {
			if err := s.commerce.DeleteOrder(ctx, st, k.ExternalID); err != nil {
				return commerce.LookupFailed, err
			}
		}
		return commerce.LookupNotFound, nil
	}
	if err != nil {
		return commerce.LookupFailed, err
	}
	if _, err := s.commerce.SaveOrder(ctx, st, o); err != nil {
		return commerce.LookupFailed, err
	}
	return commerce.LookupDone, nil
}
