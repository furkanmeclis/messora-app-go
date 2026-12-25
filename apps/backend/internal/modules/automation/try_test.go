package automation

import (
	"slices"
	"testing"
)

// What a skipped AI step would have answered makes later steps uncertain,
// in conditions and in texts, and nothing else.
func TestUnknownsOfStepsNotCarriedOut(t *testing.T) {
	u := unknowns{}
	reply := func(text string) *Step { return &Step{Type: "reply", Text: text} }
	if u.usedBy(reply("{{var:intent}}")) {
		t.Fatal("nothing is unknown yet")
	}
	u.after(&Step{Type: "ai_detect_intent"})
	u.after(&Step{Type: "ai_generate_message", Variable: "offer"})
	u.after(&Step{Type: "ai_extract_fields", Fields: []ExtractField{{Key: "name"}, {Key: "attr:size"}}})
	cond := func(field string) *Step {
		return &Step{Type: "condition", If: &Condition{Field: field, Operator: "is_set"}, Then: []Step{*reply("{{var:offer}}")}}
	}
	for name, c := range map[string]struct {
		step *Step
		want bool
	}{
		"condition on the intent":        {cond("var.intent"), true},
		"condition on an attribute":      {cond("contact.attr:size"), true},
		"condition on something known":   {cond("message.body"), false}, // the step under it speaks for itself
		"reply with the written message": {reply("Hi, {{var:offer}}"), true},
		"reply with the name read":       {reply("Hi {{first_name}}"), true},
		"reply with a known value":       {reply("Hi {{phone}}"), false},
		"plain reply":                    {reply("intent"), false},
	} {
		if got := u.usedBy(c.step); got != c.want {
			t.Errorf("%s: %v", name, got)
		}
	}
}

func TestConditionsAbove(t *testing.T) {
	got := conditionsAbove([]Step{
		{ID: "a", Type: "condition",
			Then: []Step{{ID: "b", Type: "condition", Else: []Step{{ID: "c", Type: "reply"}}}, {ID: "d", Type: "reply"}},
			Else: []Step{{ID: "e", Type: "reply"}}},
		{ID: "f", Type: "reply"},
	})
	for id, want := range map[string][]string{"a": nil, "b": {"a"}, "c": {"a", "b"}, "d": {"a"}, "e": {"a"}, "f": nil} {
		if !slices.Equal(got[id], want) {
			t.Errorf("%s: %v, want %v", id, got[id], want)
		}
	}
}
