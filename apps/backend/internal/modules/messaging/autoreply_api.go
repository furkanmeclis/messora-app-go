package messaging

import (
	"context"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// AutoReplyToAPI is a stored decision about a customer message as the API
// shows it.
func AutoReplyToAPI(k db.AutoReplyCheck) *api.MessageAutoReply {
	out := &api.MessageAutoReply{Automatic: k.Verdict == "automatic", Pending: k.Verdict == "undecided", DecidedBy: api.MessageAutoReplyDecidedBy(k.DecidedBy),
		Signals: make([]api.AutoReplySignal, len(k.Signals)), Phrase: k.Phrase, DelaySeconds: k.DelaySeconds}
	for i, s := range k.Signals {
		out.Signals[i] = api.AutoReplySignal(s)
	}
	return out
}

// AutoReplies reads the decisions about the customer texts among rows.
// A message the signals took for a real one carries none: there is nothing
// to explain.
func AutoReplies(ctx context.Context, q *db.Queries, rows []db.Message) (map[uuid.UUID]*api.MessageAutoReply, error) {
	var ids []uuid.UUID
	for _, m := range rows {
		if m.Direction == "inbound" && m.Type == "text" {
			ids = append(ids, m.ID)
		}
	}
	if len(ids) == 0 {
		return nil, nil
	}
	checks, err := q.ListAutoReplyChecks(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[uuid.UUID]*api.MessageAutoReply, len(checks))
	for _, k := range checks {
		if k.Verdict == "real" && k.DecidedBy == "signals" {
			continue
		}
		out[k.MessageID] = AutoReplyToAPI(k)
	}
	return out, nil
}
