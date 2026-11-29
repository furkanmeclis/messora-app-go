package automation

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

// notifyRunFailed tells the people who manage automations that a run
// failed; failures of one automation coalesce into one notification per
// hour (docs/NOTIFICATIONS.md).
func notifyRunFailed(ctx context.Context, tx pgx.Tx, q *db.Queries, runID uuid.UUID, reason string) error {
	run, err := q.GetAutomationRun(ctx, runID)
	if err != nil {
		return err
	}
	a, err := q.GetAutomation(ctx, run.AutomationID)
	if err != nil {
		return err
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.AutomationFailed, Permission: "automations.manage",
		Params: map[string]string{"automation": a.Name, "reason": reason}, Link: "/automations/" + a.ID.String(),
		GroupKey: a.ID.String(), Key: "run:" + runID.String(),
		Data: map[string]string{"automation_id": a.ID.String(), "run_id": runID.String()}})
}
