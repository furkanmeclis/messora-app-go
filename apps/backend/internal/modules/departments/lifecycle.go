package departments

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// StateFunc runs inside the transaction that installs (active true) or
// uninstalls (active false) an extension; it never deletes data (D19).
type StateFunc = func(ctx context.Context, tx pgx.Tx, active bool) error

// ExtensionHooks is the extension core's install and uninstall hook
// (extensions.Service.OnStateChange).
type ExtensionHooks interface {
	OnStateChange(key string, fn StateFunc)
}

// TypeRelease lets the held messages of every pending conversation go on
// after Departments was uninstalled.
const TypeRelease = "departments:release"

// RegisterLifecycle hooks the package's lifecycle to the core (D20).
// Uninstalling any extension of the package keeps every row: departments,
// members, rules, transfers, tickets, notes, clocks and grants stay, and
// the gates fall back to today's behaviour. Uninstalling Departments also
// releases the conversations waiting for routing; installing it again
// with the setup finished places the open conversations that arrived
// meanwhile (the setup's backfill). The core refuses to uninstall
// Departments while a sub-extension that requires it is installed. A nil
// ext registers nothing.
func (s *Service) RegisterLifecycle(ext ExtensionHooks) {
	if ext == nil {
		return
	}
	ext.OnStateChange(KeyDepartments, s.onDepartments)
}

// onDepartments is Departments' state hook.
func (s *Service) onDepartments(ctx context.Context, tx pgx.Tx, active bool) error {
	if !active {
		_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeRelease), map[string]any{}, 0)
		return err
	}
	st, err := db.New(tx).GetDepartmentSettings(ctx)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && st.SetupCompletedAt == nil) {
		return nil
	}
	if err != nil {
		return err
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeBackfill), map[string]any{}, 0)
	return err
}

// HandleRelease runs task TypeRelease: while Departments is not active,
// each pending conversation leaves routing (no department) and its held
// messages go on as without the extension. A reinstall before the task
// runs leaves them pending.
func (r *Router) HandleRelease(ctx context.Context, _ []byte) error {
	if ok, err := r.s.gate.Active(ctx, KeyDepartments); err != nil || ok {
		return err
	}
	ids, err := db.New(r.s.pool).PendingConversationIDs(ctx)
	if err != nil {
		return err
	}
	for _, id := range ids {
		if err := r.s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			c, err := q.ReleasePendingConversation(ctx, id)
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			if err != nil || r.resume == nil {
				return err
			}
			_, err = r.resume(ctx, tx, q, c)
			return err
		}); err != nil {
			return err
		}
	}
	if len(ids) == 1000 {
		raw, _ := json.Marshal(map[string]any{})
		return r.HandleRelease(ctx, raw)
	}
	return nil
}
