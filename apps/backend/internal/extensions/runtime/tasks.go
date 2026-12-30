package runtime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Register adds the extensions queue's handlers to mux.
func (s *Service) Register(mux *asynq.ServeMux) {
	mux.HandleFunc(connect.TypeConnect, s.handleConnect)
	mux.HandleFunc(connect.TypeCheck, s.handleConnect)
	mux.HandleFunc(connect.TypeDisconnect, s.handleDisconnect)
	mux.HandleFunc(connect.TypeDelivery, s.handleDelivery)
	mux.HandleFunc(connect.TypeAction, s.handleAction)
	mux.HandleFunc(connect.TypeOperation, s.handleOperation)
	mux.HandleFunc(connect.TypeRuntime, s.handleRuntime)
	mux.HandleFunc(connect.TypeStoreSync, s.handleStoreSync)
	mux.HandleFunc(connect.TypeStoreLookup, s.handleStoreLookup)
}

// lastAttempt reports whether a failing task is not retried again.
func lastAttempt(ctx context.Context) bool {
	n, ok1 := asynq.GetRetryCount(ctx)
	limit, ok2 := asynq.GetMaxRetry(ctx)
	return ok1 && ok2 && n >= limit
}

// retryable turns a runtime error into the task's answer: permanent
// errors and the last attempt end the task (nil after recording), others
// are retried by the queue (a rate limit after its wait).
func retryable(ctx context.Context, err error) error {
	if err == nil || sdk.IsPermanent(err) || lastAttempt(ctx) {
		return nil
	}
	var e *sdk.Error
	if errors.As(err, &e) && e.RetryAfter > 0 {
		return &queue.RetryAfterError{After: e.RetryAfter, Reason: message(err)}
	}
	return err
}

func message(err error) string {
	var e *sdk.Error
	m := err.Error()
	if errors.As(err, &e) {
		m = e.Message
	}
	if r := []rune(m); len(r) > 500 {
		m = string(r[:500])
	}
	return m
}

// handleConnect connects or checks a connection: Connect proves the
// credentials and (re)registers what is missing at the third party.
func (s *Service) handleConnect(ctx context.Context, t *asynq.Task) error {
	var p connect.ConnectionTask
	if err := json.Unmarshal(t.Payload(), &p); err != nil {
		return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
	}
	return s.connect(ctx, p)
}

func (s *Service) connect(ctx context.Context, p connect.ConnectionTask) error {
	l, err := s.load(ctx, s.q, p.ConnectionID)
	if errors.Is(err, pgx.ErrNoRows) || errors.Is(err, errNoRuntime) {
		return nil
	}
	if err != nil {
		return err
	}
	if l.row.Status == connect.StatusRemoving || l.row.Status == connect.StatusPending {
		return nil
	}
	setup, cerr := l.rt.Connect(ctx, l.conn, s.host(l))
	var info sdk.StoreInfo
	adapter, isStore := l.store()
	if cerr == nil && isStore {
		info, cerr = adapter.StoreInfo(ctx, l.conn)
	}
	if cerr != nil {
		s.log.WarnContext(ctx, "extensions: connect failed", "extension", l.row.ExtensionKey, "connection", l.row.ID,
			"code", sdk.CodeOf(cerr), "err", cerr)
		_, err := s.q.SetExtensionConnectionStatus(ctx, db.SetExtensionConnectionStatusParams{ID: l.row.ID, Status: connect.StatusFailing,
			ErrorCode: sdk.CodeOf(cerr), ErrorMessage: message(cerr)})
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		// A connection that cannot be set up waits for its next check;
		// the first attempt is retried a little for passing errors.
		if n, _ := asynq.GetRetryCount(ctx); n < 2 {
			return retryable(ctx, cerr)
		}
		return nil
	}
	if len(setup.Credentials) > 0 {
		if err := connect.StoreCredentials(ctx, s.q, s.o.Sealer, l.row, setup.Credentials, nil); err != nil {
			return err
		}
	}
	if len(setup.Remote) > 0 {
		if err := s.q.SetExtensionConnectionRemote(ctx, db.SetExtensionConnectionRemoteParams{ID: l.row.ID, Remote: setup.Remote}); err != nil {
			return err
		}
	}
	_, err = s.q.SetExtensionConnectionStatus(ctx, db.SetExtensionConnectionStatusParams{ID: l.row.ID, Status: connect.StatusActive})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err == nil {
		s.refreshLists(ctx, l)
	}
	if err != nil || !isStore {
		return err
	}
	return s.openStore(ctx, l, info)
}

// handleDisconnect removes what a connection set up at the third party,
// then the connection and its credentials (on the last attempt whatever
// the third party answers: credentials are never kept for an unreachable
// store).
func (s *Service) handleDisconnect(ctx context.Context, t *asynq.Task) error {
	var p connect.ConnectionTask
	if err := json.Unmarshal(t.Payload(), &p); err != nil {
		return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
	}
	l, err := s.load(ctx, s.q, p.ConnectionID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err == nil && l.row.Status != connect.StatusRemoving {
		return nil // reconnected meanwhile? never: removing is final; stale task
	}
	if err == nil {
		if derr := l.rt.Disconnect(ctx, l.conn); derr != nil {
			s.log.WarnContext(ctx, "extensions: disconnect at the third party failed", "extension", l.row.ExtensionKey,
				"connection", l.row.ID, "err", derr)
			if r := retryable(ctx, derr); r != nil {
				return r
			}
		}
	} else if !errors.Is(err, errNoRuntime) {
		if !lastAttempt(ctx) {
			return err
		}
	}
	_, err = s.q.DeleteExtensionConnection(ctx, p.ConnectionID)
	return err
}

// handleDelivery processes a recorded webhook once.
func (s *Service) handleDelivery(ctx context.Context, t *asynq.Task) error {
	var p connect.DeliveryTask
	if err := json.Unmarshal(t.Payload(), &p); err != nil {
		return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
	}
	d, err := s.q.GetExtensionDelivery(ctx, p.DeliveryID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if d.Status != "received" {
		return nil
	}
	l, err := s.load(ctx, s.q, p.ConnectionID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if errors.Is(err, errNoRuntime) || (err == nil && l.row.Status == connect.StatusRemoving) {
		return s.q.FinishExtensionDelivery(ctx, db.FinishExtensionDeliveryParams{ID: d.ID, Status: "ignored", Error: "connection removed"})
	}
	if err != nil {
		return err
	}
	var perr error
	if err := s.serially(ctx, l.row.ID, func() {
		stored := s.storeChange(ctx, l, sdk.Delivery{ID: d.ID, Topic: d.Topic, DedupKey: d.DedupKey, Payload: d.Payload})
		perr = l.rt.Process(ctx, l.conn, s.host(l), sdk.Delivery{ID: d.ID, Topic: d.Topic, DedupKey: d.DedupKey, Payload: d.Payload})
		if stored && errors.Is(perr, sdk.ErrIgnore) {
			perr = nil
		}
	}); err != nil {
		return err
	}
	switch {
	case perr == nil:
		return s.q.FinishExtensionDelivery(ctx, db.FinishExtensionDeliveryParams{ID: d.ID, Status: "processed"})
	case errors.Is(perr, sdk.ErrIgnore):
		return s.q.FinishExtensionDelivery(ctx, db.FinishExtensionDeliveryParams{ID: d.ID, Status: "ignored"})
	}
	if r := retryable(ctx, perr); r != nil {
		if err := s.q.FailExtensionDeliveryAttempt(ctx, db.FailExtensionDeliveryAttemptParams{ID: d.ID, Error: message(perr)}); err != nil {
			return err
		}
		return r
	}
	s.log.WarnContext(ctx, "extensions: webhook not processed", "extension", l.row.ExtensionKey, "connection", l.row.ID,
		"topic", d.Topic, "err", perr)
	return s.q.FinishExtensionDelivery(ctx, db.FinishExtensionDeliveryParams{ID: d.ID, Status: "failed", Error: message(perr)})
}

// handleAction runs an automation's extension_action written before the
// work was recorded in extension_operations (tasks of an older version).
func (s *Service) handleAction(ctx context.Context, t *asynq.Task) error {
	var p connect.ActionTask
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
	if l.row.Status == connect.StatusRemoving || l.row.ExtensionKey != p.Extension {
		return nil
	}
	if _, ok := l.manifest.points.Action(p.Action); !ok {
		s.log.WarnContext(ctx, "extensions: unknown action", "extension", p.Extension, "action", p.Action)
		return nil
	}
	res, aerr := l.rt.Action(ctx, l.conn, s.host(l), sdk.Action{ID: p.Action, Key: uuid.NewSHA1(p.RunID, []byte(p.StepID+":"+p.Action)),
		Params: p.Params, RunID: p.RunID, ContactID: p.ContactID, Event: p.Event})
	if aerr != nil {
		s.log.WarnContext(ctx, "extensions: action failed", "extension", p.Extension, "action", p.Action, "run", p.RunID,
			"connection", l.row.ID, "code", sdk.CodeOf(aerr), "err", aerr)
		return retryable(ctx, aerr)
	}
	s.log.InfoContext(ctx, "extensions: action done", "extension", p.Extension, "action", p.Action, "run", p.RunID,
		"connection", l.row.ID, "result", res)
	return nil
}

// handleRuntime runs a runtime's scheduled job.
func (s *Service) handleRuntime(ctx context.Context, t *asynq.Task) error {
	var p connect.RuntimeTask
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
	if l.row.Status == connect.StatusRemoving {
		return nil
	}
	return retryable(ctx, l.rt.Task(ctx, l.conn, s.host(l), p.Name, p.Data))
}

// Tick checks and tidies the connections of every workspace that has
// some: active connections whose check is due are probed, failing ones
// connected again (which repairs them), unfinished clean-ups queued again,
// old deliveries and abandoned authorizations deleted. The service runs it
// every minute.
func (s *Service) Tick(ctx context.Context) error {
	tenants, err := s.q.ConnectionTenants(tenant.System(ctx))
	if err != nil {
		return err
	}
	tidy := time.Since(s.tidied) > time.Hour
	if tidy {
		s.tidied = time.Now()
	}
	var errs []error
	for _, id := range tenants {
		if err := errors.Join(s.tickTenant(tenant.WithID(ctx, id)), s.tickStores(tenant.WithID(ctx, id), tidy)); err != nil {
			errs = append(errs, fmt.Errorf("tenant %s: %w", id, err))
		}
	}
	return errors.Join(errs...)
}

func (s *Service) tickTenant(ctx context.Context) error {
	due, err := s.q.ListProbeDueExtensionConnections(ctx, s.o.ProbeEvery.Seconds())
	if err != nil {
		return err
	}
	for _, c := range due {
		if c.Status == connect.StatusFailing {
			if err := s.connect(ctx, connect.ConnectionTask{ConnectionID: c.ID}); err != nil {
				s.log.WarnContext(ctx, "extensions: reconnect", "connection", c.ID, "err", err)
			}
			continue
		}
		s.probe(ctx, c)
	}
	removing, err := s.q.ListRemovingExtensionConnections(ctx)
	if err != nil {
		return err
	}
	for _, c := range removing {
		if err := s.q.TouchExtensionConnection(ctx, c.ID); err != nil {
			return err
		}
		if _, err := outbox.Write(ctx, s.o.Pool, outbox.TaskTopic(connect.TypeDisconnect), connect.ConnectionTask{ConnectionID: c.ID}, 0); err != nil {
			return err
		}
	}
	if _, err := s.q.DeleteStaleRemovingExtensionConnections(ctx); err != nil {
		return err
	}
	if _, err := s.q.DeleteExpiredExtensionConnects(ctx); err != nil {
		return err
	}
	if _, err = s.q.DeleteOldExtensionDeliveries(ctx); err != nil {
		return err
	}
	if _, err = s.q.FailLostExtensionOperations(ctx); err != nil {
		return err
	}
	_, err = s.q.DeleteOldExtensionOperations(ctx)
	return err
}

// probe runs a connection's health check and records the verdict.
func (s *Service) probe(ctx context.Context, c db.ExtensionConnection) {
	l, err := s.load(ctx, s.q, c.ID)
	if err != nil {
		return
	}
	pctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	p := db.SetExtensionConnectionStatusParams{ID: c.ID, Status: connect.StatusActive}
	if perr := l.rt.Probe(pctx, l.conn); perr != nil {
		p.Status, p.ErrorCode, p.ErrorMessage = connect.StatusFailing, sdk.CodeOf(perr), message(perr)
		s.log.WarnContext(ctx, "extensions: health check failed", "extension", c.ExtensionKey, "connection", c.ID, "err", perr)
	}
	if _, err := s.q.SetExtensionConnectionStatus(ctx, p); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		s.log.ErrorContext(ctx, "extensions: record health", "connection", c.ID, "err", err)
	}
	if p.Status == connect.StatusActive {
		s.refreshStaleLists(ctx, l)
	}
	if _, isStore := l.store(); isStore && p.Status == connect.StatusActive {
		// Connected before its extension filled the store model: connecting
		// again opens the store.
		if _, err := s.q.GetStoreByConnection(ctx, c.ID); errors.Is(err, pgx.ErrNoRows) {
			if err := s.connect(ctx, connect.ConnectionTask{ConnectionID: c.ID}); err != nil {
				s.log.WarnContext(ctx, "extensions: open store", "connection", c.ID, "err", err)
			}
		}
	}
}

// serially runs fn while holding the connection's delivery lock, so a
// connection's webhooks are processed one at a time. A store sends related
// webhooks together (WooCommerce: order.created and order.updated of one
// order within milliseconds); processed side by side, both read the same
// record before either writes it, and a status change is missed or a task
// is scheduled twice.
func (s *Service) serially(ctx context.Context, connection uuid.UUID, fn func()) error {
	c, err := s.o.Pool.Acquire(ctx)
	if err != nil {
		return err
	}
	defer c.Release()
	key := "messora.extension_deliveries:" + connection.String()
	if _, err := c.Exec(ctx, "SELECT pg_advisory_lock(hashtextextended($1, 0))", key); err != nil {
		return err
	}
	defer func() {
		// A context cancelled by now must not keep the lock held on a pooled
		// connection.
		uctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		if _, err := c.Exec(uctx, "SELECT pg_advisory_unlock(hashtextextended($1, 0))", key); err != nil {
			c.Conn().Close(uctx) //nolint:errcheck // closing drops the session's locks
		}
	}()
	fn()
	return nil
}
