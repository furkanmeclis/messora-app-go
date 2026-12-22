package automation

import (
	"context"
	"encoding/json"
	"fmt"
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
	// Setup are the values the member chooses after installing: their
	// step fields may be empty, and the automation cannot be switched on
	// until they are set.
	Setup     []SetupItem
	CreatedBy *uuid.UUID
}

func (d Draft) compile() (compiled, error) {
	var trig any
	if len(d.Trigger) > 0 {
		trig = d.Trigger
	}
	return definition(d.TriggerType, trig, d.Steps, d.Setup)
}

// CheckDraft validates a draft the way the editor validates a saved
// automation, without storing it (the registry's checks). Every setup
// item names a step field that is still empty.
func CheckDraft(d Draft) error {
	c, err := d.compile()
	if err != nil {
		return err
	}
	if len(c.pending) != len(d.Setup) {
		return fmt.Errorf("automation: setup items must name existing, empty step fields")
	}
	return nil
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

// RestoreDisabled puts an automation back to the draft in place (same id,
// so its run history and links stay) and switches it off, the state
// installing left it in. Runs in progress follow the old program; they are
// stopped.
func RestoreDisabled(ctx context.Context, q *db.Queries, id uuid.UUID, d Draft) (db.Automation, error) {
	def, err := d.compile()
	if err != nil {
		return db.Automation{}, err
	}
	name, desc, off := truncateRunes(strings.TrimSpace(d.Name), 120), truncateRunes(d.Description, 500), false
	a, err := q.UpdateAutomation(ctx, db.UpdateAutomationParams{ID: id, Name: &name, Description: &desc, Active: &off,
		TriggerType: &d.TriggerType, Trigger: def.trigger, Steps: def.steps, Program: def.program, Layout: []byte("{}"),
		Setup: def.setup})
	if err != nil {
		return db.Automation{}, err
	}
	if _, err := q.CancelRunsOfAutomation(ctx, id); err != nil {
		return db.Automation{}, err
	}
	return a, nil
}
