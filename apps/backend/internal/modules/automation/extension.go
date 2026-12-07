package automation

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// Draft is an automation an extension's content pack adds
// (docs/EXTENSIONS.md): the editor's trigger and steps.
type Draft struct {
	Name, Description string
	TriggerType       string
	Trigger, Steps    json.RawMessage
	CreatedBy         *uuid.UUID
}

func (d Draft) compile() (compiled, error) {
	var trig any
	if len(d.Trigger) > 0 {
		trig = d.Trigger
	}
	return definition(d.TriggerType, trig, d.Steps, nil)
}

// CheckDraft validates a draft the way the editor validates a saved
// automation, without storing it (the registry's checks).
func CheckDraft(d Draft) error {
	_, err := d.compile()
	return err
}

// CreateDisabled stores the draft as a normal, inactive automation in the
// caller's transaction. Nothing runs until a member switches it on.
func CreateDisabled(ctx context.Context, q *db.Queries, d Draft) (db.Automation, error) {
	def, err := d.compile()
	if err != nil {
		return db.Automation{}, err
	}
	return q.InsertAutomation(ctx, db.InsertAutomationParams{Name: truncateRunes(strings.TrimSpace(d.Name), 120),
		Description: truncateRunes(d.Description, 500), Active: false, TriggerType: d.TriggerType, Trigger: def.trigger,
		Steps: def.steps, Program: def.program, Layout: []byte("{}"), CreatedBy: d.CreatedBy, Setup: def.setup})
}
