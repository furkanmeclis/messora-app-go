package audit

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// hiddenModel replaces the model ids of the platform's keys (the same value
// as ai.SystemName; that package imports this one).
const hiddenModel = "Messora AI"

// OwnAI knows the company's own AI connections and their models, to tell
// them from the platform's keys in older records. Companies could choose a
// key and a model of the platform once; they do not see which those are.
type OwnAI struct {
	connections map[string]bool
	models      map[string]bool
}

// LoadOwnAI reads the company's connections (deleted ones included) and
// models.
func LoadOwnAI(ctx context.Context, q db.Querier) (*OwnAI, error) {
	ids, err := q.KnownAIConnections(ctx)
	if err != nil {
		return nil, err
	}
	models, err := q.KnownAIModels(ctx)
	if err != nil {
		return nil, err
	}
	out := &OwnAI{connections: map[string]bool{}, models: map[string]bool{}}
	for _, id := range ids {
		out.connections[id.String()] = true
	}
	for _, m := range models {
		out.models[m] = true
	}
	return out, nil
}

// Own reports whether id is one of the company's connections.
func (o *OwnAI) Own(id string) bool { return o.connections[id] }

// aiChoice reports whether entries of action may hold a chosen provider and
// model.
func aiChoice(action string) bool {
	return strings.HasPrefix(action, "ai.settings.") || strings.HasPrefix(action, "ai.profile.")
}

// Hide removes the platform's keys and models from the changes of an audit
// entry ([old, new] pairs).
func (o *OwnAI) Hide(action string, changes map[string]any) {
	if !aiChoice(action) {
		return
	}
	for provider, model := range map[string]string{"default_provider_id": "default_model", "provider_id": "model"} {
		ids, _ := changes[provider].([]any)
		models, _ := changes[model].([]any)
		for i := range models {
			m, _ := models[i].(string)
			own := o.models[m]
			if i < len(ids) {
				id, _ := ids[i].(string)
				own = own || (id != "" && o.Own(id))
			}
			if m != "" && !own {
				models[i] = hiddenModel
			}
		}
		for i := range ids {
			if id, _ := ids[i].(string); id != "" && !o.Own(id) {
				ids[i] = nil
			}
		}
	}
}

// decodeChanges reads the changes of rows without the platform's keys.
func decodeChanges(ctx context.Context, q db.Querier, rows []db.ListAuditLogsRow) ([]map[string]any, error) {
	var own *OwnAI
	out := make([]map[string]any, len(rows))
	for i, a := range rows {
		_ = json.Unmarshal(a.Changes, &out[i])
		if out[i] == nil {
			out[i] = map[string]any{}
		}
		if !aiChoice(a.Action) {
			continue
		}
		if own == nil {
			var err error
			if own, err = LoadOwnAI(ctx, q); err != nil {
				return nil, err
			}
		}
		own.Hide(a.Action, out[i])
	}
	return out, nil
}
