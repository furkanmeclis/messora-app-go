package settings

import "testing"

// The audit log names what changed; a save that changed nothing has no entry.
func TestChanges(t *testing.T) {
	a := Settings{DateFormat: "dd.MM.yyyy"}
	if ch := changes(a, a); len(ch) != 0 {
		t.Fatalf("no change: %v", ch)
	}
	b := a
	b.Setup.Steps = []string{"organization"}
	b.Setup.Suggestions.Templates = []string{"order_update"}
	ch := changes(a, b)
	if len(ch) != 2 || ch["setup_steps"] == nil || ch["setup_suggestions.templates"] == nil {
		t.Fatalf("set-up steps and suggestions: %v", ch)
	}
}
