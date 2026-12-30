package connect

import (
	"context"
	"encoding/json"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// QueueOperation records an action and hands it to messora-extensions in
// the caller's transaction. ID (made when zero) is the idempotency key of
// its calls.
func QueueOperation(ctx context.Context, tx pgx.Tx, q *db.Queries, p db.InsertExtensionOperationParams, params, event map[string]string) (db.ExtensionOperation, error) {
	if p.ID == uuid.Nil {
		id, err := uuid.NewV7()
		if err != nil {
			return db.ExtensionOperation{}, err
		}
		p.ID = id
	}
	if params == nil {
		params = map[string]string{}
	}
	if event == nil {
		event = map[string]string{}
	}
	var err error
	if p.Params, err = json.Marshal(params); err != nil {
		return db.ExtensionOperation{}, err
	}
	if p.Event, err = json.Marshal(event); err != nil {
		return db.ExtensionOperation{}, err
	}
	p.Kind = OperationAction
	op, err := q.InsertExtensionOperation(ctx, p)
	if err != nil {
		return op, err
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeOperation), OperationTask{ConnectionID: p.ConnectionID, OperationID: op.ID}, 0)
	return op, err
}
