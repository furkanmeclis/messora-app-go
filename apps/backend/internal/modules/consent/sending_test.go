package consent

import "testing"

// Marketing needs recorded consent unless unknown consent is included on
// purpose, which a blocking company still refuses; a refusal always blocks.
func TestForSending(t *testing.T) {
	for _, c := range []struct {
		name           string
		company        Policy
		include        bool
		unknown, given bool
	}{
		{"default", Policy{}, false, false, true},
		{"included on purpose", Policy{}, true, true, true},
		{"company blocks", Policy{BlockUnknownMarketing: true}, true, false, true},
	} {
		t.Run(c.name, func(t *testing.T) {
			p := c.company.ForSending(c.include)
			for status, want := range map[Status]bool{"unknown": c.unknown, "opted_in": c.given, "opted_out": false} {
				if got := Decide(State{Marketing: CategoryStatus{Status: status}}, Marketing, p).Allowed(); got != want {
					t.Errorf("%s: allowed %v, want %v", status, got, want)
				}
			}
			if !Decide(State{Marketing: CategoryStatus{Status: "unknown"}}, Utility, p).Allowed() {
				t.Error("the rule is for marketing only")
			}
		})
	}
}
