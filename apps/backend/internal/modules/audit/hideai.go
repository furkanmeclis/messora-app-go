package audit

import (
	"encoding/json"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// hiddenModel replaces the model ids in older records (the same value as
// ai.SystemName; that package imports this one).
const hiddenModel = "Messora AI"

// aiChoice reports whether entries of action may hold a chosen provider and
// model.
func aiChoice(action string) bool {
	return strings.HasPrefix(action, "ai.settings.") || strings.HasPrefix(action, "ai.profile.")
}

// HideAI removes AI connections and models from the changes of an audit
// entry ([old, new] pairs): companies could choose them once; which ones
// Messora AI uses is not shown.
func HideAI(action string, changes map[string]any) {
	if !aiChoice(action) {
		return
	}
	for _, key := range []string{"default_model", "model"} {
		models, _ := changes[key].([]any)
		for i := range models {
			if m, _ := models[i].(string); m != "" {
				models[i] = hiddenModel
			}
		}
	}
	for _, key := range []string{"default_provider_id", "provider_id"} {
		ids, _ := changes[key].([]any)
		for i := range ids {
			ids[i] = nil
		}
	}
}

// decodeChanges reads the changes of rows without AI connections and models.
func decodeChanges(rows []db.ListAuditLogsRow) []map[string]any {
	out := make([]map[string]any, len(rows))
	for i, a := range rows {
		_ = json.Unmarshal(a.Changes, &out[i])
		if out[i] == nil {
			out[i] = map[string]any{}
		}
		HideAI(a.Action, out[i])
	}
	return out
}
