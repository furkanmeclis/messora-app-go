package runtime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
)

const (
	// orderWait is how long work waits for an earlier piece of the same
	// contact before it looks again.
	orderWait = 2 * time.Second
	// listsEvery is how often the choices and people are read again.
	listsEvery = 15 * time.Minute
)

// operationKey is the idempotency key of an operation's calls: the same for
// every automatic retry, another one after a retry by hand of a refusal.
func operationKey(op db.ExtensionOperation) uuid.UUID {
	if op.RetrySeq == 0 {
		return op.ID
	}
	return uuid.NewSHA1(op.ID, []byte(strconv.Itoa(int(op.RetrySeq))))
}

// handleOperation does a recorded piece of work and records how it ended:
// an automation's step or a member's action (in the contact's order), or a
// refresh of a contact's record.
func (s *Service) handleOperation(ctx context.Context, t *asynq.Task) error {
	var p connect.OperationTask
	if err := json.Unmarshal(t.Payload(), &p); err != nil {
		return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
	}
	op, err := s.q.GetExtensionOperation(ctx, p.OperationID)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && op.Status != connect.OperationPending) {
		return nil
	}
	if err != nil {
		return err
	}
	finish := func(status, code, msg string) error {
		return s.q.FinishExtensionOperation(ctx, db.FinishExtensionOperationParams{ID: op.ID, Status: status, ErrorCode: code, Error: msg})
	}
	l, err := s.load(ctx, s.q, op.ConnectionID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if errors.Is(err, errNoRuntime) || (err == nil && l.row.Status == connect.StatusRemoving) {
		return finish(connect.OperationFailed, sdk.CodeRevoked, "the connection was removed")
	}
	if err != nil {
		return err
	}
	contact := uuid.Nil
	if op.ContactID != nil {
		contact = *op.ContactID
	}
	if op.Kind == connect.OperationRefresh {
		// Somebody waits for it: one attempt, the next view asks again.
		r, ok := l.rt.(sdk.Refresher)
		if !ok {
			return finish(connect.OperationFailed, sdk.CodeInvalid, "nothing to read")
		}
		if err := r.RefreshContact(ctx, l.conn, s.host(l), contact); err != nil {
			s.log.WarnContext(ctx, "extensions: refresh failed", "extension", l.row.ExtensionKey, "connection", l.row.ID,
				"operation", op.ID, "code", sdk.CodeOf(err), "err", err)
			return finish(connect.OperationFailed, sdk.CodeOf(err), message(err))
		}
		return finish(connect.OperationDone, "", "")
	}

	if _, ok := l.manifest.points.Action(op.Action); !ok {
		return finish(connect.OperationFailed, sdk.CodeInvalid, "the extension has no such action any more")
	}
	if waits, err := s.q.ExtensionOperationWaits(ctx, op.ID); err != nil {
		return err
	} else if waits {
		return &queue.RetryAfterError{After: orderWait, Reason: "earlier work for the same contact"}
	}
	a := sdk.Action{ID: op.Action, Key: operationKey(op), ContactID: contact, Params: map[string]string{}, Event: map[string]string{}}
	if op.RunID != nil {
		a.RunID = *op.RunID
	}
	if err := errors.Join(json.Unmarshal(op.Params, &a.Params), json.Unmarshal(op.Event, &a.Event)); err != nil {
		return finish(connect.OperationFailed, sdk.CodeInvalid, "the values cannot be read")
	}
	res, aerr := l.rt.Action(ctx, l.conn, s.host(l), a)
	if aerr == nil {
		s.log.InfoContext(ctx, "extensions: action done", "extension", l.row.ExtensionKey, "action", op.Action, "operation", op.ID,
			"connection", l.row.ID, "result", res)
		return finish(connect.OperationDone, "", "")
	}
	s.log.WarnContext(ctx, "extensions: action failed", "extension", l.row.ExtensionKey, "action", op.Action, "operation", op.ID,
		"connection", l.row.ID, "code", sdk.CodeOf(aerr), "err", aerr)
	if r := retryable(ctx, aerr); r != nil {
		if err := s.q.AttemptExtensionOperation(ctx, db.AttemptExtensionOperationParams{ID: op.ID, ErrorCode: sdk.CodeOf(aerr), Error: message(aerr)}); err != nil {
			return err
		}
		return r
	}
	return finish(connect.OperationFailed, sdk.CodeOf(aerr), message(aerr))
}

// refreshLists reads the choices and the people; the last ones stay when
// the third party does not answer.
func (s *Service) refreshLists(ctx context.Context, l loaded) {
	r, ok := l.rt.(sdk.Refresher)
	if !ok {
		return
	}
	if err := r.RefreshLists(ctx, l.conn, s.host(l)); err != nil {
		s.log.WarnContext(ctx, "extensions: lists not read", "extension", l.row.ExtensionKey, "connection", l.row.ID,
			"code", sdk.CodeOf(err), "err", err)
	}
}

// refreshStaleLists is refreshLists when the stored lists are old.
func (s *Service) refreshStaleLists(ctx context.Context, l loaded) {
	if _, ok := l.rt.(sdk.Refresher); !ok {
		return
	}
	rows, err := s.q.ListExtensionOptions(ctx, l.row.ID)
	if err != nil {
		return
	}
	for _, r := range rows {
		if time.Since(r.SyncedAt) < listsEvery {
			return
		}
	}
	s.refreshLists(ctx, l)
}
