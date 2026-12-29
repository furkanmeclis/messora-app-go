package campaigns

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func TestResendPlanRules(t *testing.T) {
	start := time.Date(2026, 3, 10, 9, 0, 0, 0, time.UTC)
	at := func(h float64) *time.Time { v := start.Add(time.Duration(h * float64(time.Hour))); return &v }
	for name, tc := range map[string]struct {
		plan  ResendPlan
		field string // "" when it is fine
	}{
		"automatic":                      {ResendPlan{Mode: ResendAuto}, ""},
		"no mode":                        {ResendPlan{}, "mode"},
		"once more":                      {ResendPlan{Mode: ResendAuto, Attempts: 1}, ""},
		"three times":                    {ResendPlan{Mode: ResendAuto, Attempts: 3}, "attempts"},
		"a chosen time":                  {ResendPlan{Mode: ResendAt, At: at(24)}, ""},
		"the minute it took to save":     {ResendPlan{Mode: ResendAt, At: at(24 - 1.0/60)}, ""},
		"within the first day":           {ResendPlan{Mode: ResendAt, At: at(23.9)}, "at"},
		"no time":                        {ResendPlan{Mode: ResendAt}, "at"},
		"a time that does not count":     {ResendPlan{Mode: ResendAuto, At: at(30)}, "at"},
		"after a month":                  {ResendPlan{Mode: ResendAt, At: at(24 * 32)}, "at"},
		"last date":                      {ResendPlan{Mode: ResendAuto, Until: at(25)}, ""},
		"last date before any try":       {ResendPlan{Mode: ResendAuto, Until: at(24)}, "until"},
		"last date before the time":      {ResendPlan{Mode: ResendAt, At: at(48), Until: at(47)}, "until"},
		"last date too far":              {ResendPlan{Mode: ResendAuto, Until: at(24 * 33)}, "until"},
		"off":                            {ResendPlan{Mode: ResendOff}, ""},
		"off with a last date":           {ResendPlan{Mode: ResendOff, Until: at(48)}, "until"},
		"off with a time":                {ResendPlan{Mode: ResendOff, At: at(48)}, "at"},
		"last date with the latest time": {ResendPlan{Mode: ResendAt, At: at(24 * 31), Until: at(24 * 32)}, ""},
	} {
		p, err := tc.plan.normal()
		if err == nil {
			err = p.checkStart(start)
		}
		got := ""
		if e, ok := apperr.As(err); ok {
			got = e.Field
		} else if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if want := tc.field; (want == "") != (got == "") || (want != "" && got != "resend_plan."+want) {
			t.Errorf("%s: field %q, want %q", name, got, want)
		}
		if err == nil && (p.Attempts < 1 || p.Attempts > maxResends) {
			t.Errorf("%s: %d attempts", name, p.Attempts)
		}
	}
}

func TestResendPlanDecides(t *testing.T) {
	now := time.Date(2026, 3, 10, 9, 0, 0, 0, time.UTC)
	in := func(h int) *time.Time { v := now.Add(time.Duration(h) * time.Hour); return &v }
	if !(ResendPlan{Mode: ResendAuto}).allows(now) || (ResendPlan{Mode: ResendOff}).allows(now) {
		t.Error("auto tries again, off does not")
	}
	// A try a day from now would come after the last date.
	if (ResendPlan{Mode: ResendAuto, Until: in(20)}).allows(now) || !(ResendPlan{Mode: ResendAuto, Until: in(25)}).allows(now) {
		t.Error("the last date counts from the next try")
	}
	c := db.Campaign{ResendAt: in(30)}
	if got := tryAt(c, in(10)); !got.Equal(*in(30)) {
		t.Errorf("before the chosen time: %v", got)
	}
	if got := tryAt(c, in(40)); !got.Equal(*in(40)) { // the second try keeps its own day
		t.Errorf("after the chosen time: %v", got)
	}
	if tryAt(c, nil) != nil || !tryAt(db.Campaign{}, in(10)).Equal(*in(10)) {
		t.Error("nobody waits, or no time chosen")
	}
	if lastDatePassed(db.Campaign{}, now) || lastDatePassed(db.Campaign{ResendUntil: in(1)}, now) || !lastDatePassed(db.Campaign{ResendUntil: in(0)}, now) {
		t.Error("last date")
	}
}
