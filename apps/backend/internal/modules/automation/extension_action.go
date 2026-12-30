package automation

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// extensionAction hands an extension_action to messora-extensions (the
// extensions queue, in the run's transaction): the engine never calls a
// third party itself. The step acts on its connection, else on the
// connection of the extension event that started the run; the options'
// placeholders are filled now and the work is recorded (extension_operations,
// shown on the extension's page). The extensions service runs it at least
// once and retries a failing third party (docs/EXTENSIONS.md §3.3).
func extensionAction(ctx context.Context, tx pgx.Tx, q *db.Queries, st *Step, rc runCtx, next int) stepResult {
	conn := st.ConnectionID
	if conn == nil && rc.ev.Extension == st.Extension {
		conn = rc.ev.ConnectionID
	}
	if conn == nil {
		// An extension with a single account needs no choice.
		only, err := q.OnlyExtensionConnection(ctx, st.Extension)
		if errors.Is(err, pgx.ErrNoRows) {
			return stepResult{outcome: "skipped", next: next, detail: map[string]any{"reason": "no_connection"}}
		}
		if err != nil {
			return stepResult{err: err}
		}
		conn = &only.ID
	}
	c, err := q.GetExtensionConnection(ctx, *conn)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (c.ExtensionKey != st.Extension || c.Status == connect.StatusRemoving)) {
		return stepResult{outcome: "skipped", next: next, detail: map[string]any{"reason": "connection_removed"}}
	}
	if err != nil {
		return stepResult{err: err}
	}
	params := make(map[string]string, len(st.Params))
	for k, v := range st.Params {
		params[k] = rc.fill(v)
	}
	var event map[string]string
	if rc.ev.Extension == st.Extension && rc.ev.ConnectionID != nil && *rc.ev.ConnectionID == c.ID {
		event = rc.ev.Data
	}
	contact, run := rc.contact.ID, rc.id
	op, err := connect.QueueOperation(ctx, tx, q, db.InsertExtensionOperationParams{ConnectionID: c.ID, Action: st.Action,
		Source: connect.SourceAutomation, ContactID: &contact, RunID: &run, StepID: st.ID}, params, event)
	if err != nil {
		return stepResult{err: err}
	}
	return stepResult{outcome: "ok", next: next, detail: map[string]any{"queued": true, "connection_id": c.ID, "action": st.Action, "operation_id": op.ID}}
}

// ExtensionPoints checks an automation's extension trigger and actions
// against the workspace's installed extensions (the extensions module):
// the extension is installed, declares the event or action, the options
// are its own (select values among its choices, required ones set) and the
// connection is one of its connections.
type ExtensionPoints interface {
	// active: the automation is on, so the trigger's required options are
	// set (a draft may leave them open).
	CheckTrigger(ctx context.Context, extension, event string, conn *uuid.UUID, params map[string]string, active bool) error
	CheckAction(ctx context.Context, extension, action string, conn *uuid.UUID, params map[string]string) error
}

// SetExtensionPoints installs the check of extension triggers and actions;
// without it they are refused.
func (s *Service) SetExtensionPoints(p ExtensionPoints) { s.points = p }

// errNoExtensions refuses extension triggers and actions when nothing can
// check them.
var errNoExtensions = apperr.Validation("trigger_type", "Extensions are not available.")

// checkExtensions checks a saved definition's extension trigger and
// actions; active: the automation is on after the change.
func (s *Service) checkExtensions(ctx context.Context, typ string, trig, steps []byte, active bool) error {
	if err := s.checkTrigger(ctx, typ, trig, active); err != nil {
		return err
	}
	var st []Step
	if err := json.Unmarshal(steps, &st); err != nil {
		return apperr.Validation("steps", "Invalid steps.")
	}
	var walk func([]Step) error
	walk = func(list []Step) error {
		for _, x := range list {
			if x.Type == ExtensionAction {
				if s.points == nil {
					return apperr.Validation("steps", "Extensions are not available.")
				}
				if err := s.points.CheckAction(ctx, x.Extension, x.Action, x.ConnectionID, x.Params); err != nil {
					return err
				}
			}
			if err := walk(x.Then); err != nil {
				return err
			}
			if err := walk(x.Else); err != nil {
				return err
			}
		}
		return nil
	}
	return walk(st)
}

// checkTrigger checks an extension trigger (nothing for the others).
func (s *Service) checkTrigger(ctx context.Context, typ string, trig []byte, active bool) error {
	if typ == trigger.ExtensionEvent {
		var t Trigger
		if err := json.Unmarshal(trig, &t); err != nil {
			return apperr.Validation("trigger", "Invalid trigger.")
		}
		if s.points == nil {
			return errNoExtensions
		}
		if err := s.points.CheckTrigger(ctx, t.Extension, t.Event, t.ConnectionID, t.Params, active); err != nil {
			return err
		}
	}
	return nil
}
