package automation

import (
	"encoding/json"
	"strings"
)

// SetupItem is an open setup item of an automation
// (automations.setup).
type SetupItem struct {
	StepID string `json:"step_id"`
	Field  string `json:"field"`
	Label  string `json:"label"`
}

// findStep returns the step with id.
func findStep(steps []Step, id string) *Step {
	var found *Step
	walkSteps(steps, "", func(s *Step, _ string) {
		if s.ID == id && found == nil {
			found = s
		}
	})
	return found
}

// filled reports whether a step's field has a value.
func filled(s *Step, field string) bool {
	switch field {
	case "template":
		return s.Template != nil && strings.TrimSpace(s.Template.Name) != "" && strings.TrimSpace(s.Template.Language) != ""
	case "assignee_id":
		return s.AssigneeID != nil
	case "group_id":
		return s.GroupID != nil
	case "group_ids":
		return len(s.GroupIDs) > 0
	case "tags":
		return len(s.Tags) > 0
	}
	raw, _ := json.Marshal(s)
	var m map[string]any
	_ = json.Unmarshal(raw, &m)
	v, ok := m[field]
	if !ok || v == nil {
		return false
	}
	if str, ok := v.(string); ok {
		return strings.TrimSpace(str) != ""
	}
	return true
}

// PendingSetup returns the setup items still open for steps: the step
// exists and the field is empty. Items of removed steps are dropped.
func PendingSetup(steps []Step, items []SetupItem) []SetupItem {
	out := []SetupItem{}
	for _, it := range items {
		if s := findStep(steps, it.StepID); s != nil && !filled(s, it.Field) {
			out = append(out, it)
		}
	}
	return out
}

// SetupStepIDs are the steps with open setup items (compiled leniently).
func SetupStepIDs(items []SetupItem) map[string]bool {
	ids := map[string]bool{}
	for _, it := range items {
		ids[it.StepID] = true
	}
	return ids
}
