package automation

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
)

const officeHours = `{"mon":[{"start":"09:00","end":"18:00"}],"tue":[{"start":"09:00","end":"18:00"}]}`

func TestOutsideHoursCondition(t *testing.T) {
	s := &Service{zone: func(context.Context) string { return "Europe/Istanbul" }}
	for _, c := range []struct {
		at      string // UTC; Istanbul is three hours ahead
		outside bool
	}{
		{"2026-12-21T05:59:00Z", true},  // Monday 08:59
		{"2026-12-21T06:00:00Z", false}, // Monday 09:00
		{"2026-12-21T15:00:00Z", true},  // Monday 18:00
		{"2026-12-23T09:00:00Z", true},  // Wednesday noon, a closed day
	} {
		at, err := time.Parse(time.RFC3339, c.at)
		if err != nil {
			t.Fatal(err)
		}
		s.now = func() time.Time { return at }
		rc := runCtx{ev: trigger.Event{Type: trigger.MessageReceived}}
		for op, want := range map[string]bool{"is_true": c.outside, "is_false": !c.outside} {
			got, err := s.evalCondition(context.Background(), nil, Condition{Field: "message.outside_hours", Operator: op, Value: officeHours}, rc)
			if err != nil || got != want {
				t.Errorf("%s %s = %v, %v; want %v", c.at, op, got, err, want)
			}
		}
	}
}

func TestValidateOutsideHours(t *testing.T) {
	cond := func(op, value string) []Step {
		return []Step{{Type: "condition", If: &Condition{Field: "message.outside_hours", Operator: op, Value: value},
			Then: []Step{{Type: "reply", Text: "Kapalıyız"}}}}
	}
	for _, op := range []string{"is_true", "is_false"} {
		if _, err := Compile(cond(op, officeHours)); err != nil {
			t.Errorf("%s: %v", op, err)
		}
	}
	for name, steps := range map[string][]Step{
		"operator":  cond("equals", officeHours),
		"no hours":  cond("is_true", ""),
		"null":      cond("is_true", "null"),
		"no day":    cond("is_true", "{}"),
		"not json":  cond("is_true", "09-18"),
		"backwards": cond("is_true", `{"mon":[{"start":"18:00","end":"09:00"}]}`),
		"too long":  cond("is_true", officeHours+strings.Repeat(" ", maxHoursLen)),
	} {
		if _, err := Compile(steps); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}
