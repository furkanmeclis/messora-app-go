package registry

import "testing"

// The first published version seeds the settings row's price model and
// trial from its manifest (the admin's price wins afterwards).
func TestSeedPricing(t *testing.T) {
	for _, c := range []struct {
		manifest string
		model    string
		trial    int32
	}{
		{`{}`, "free", 0},
		{`{"pricing":[{"id":"f","model":"free","trial_days":7}]}`, "free", 0},
		{`{"pricing":[{"id":"o","model":"one_time"}]}`, "one_time", 0},
		{`{"pricing":[{"id":"o","model":"one_time","trial_days":3},{"id":"m","model":"subscription","interval":"month","trial_days":14}]}`, "subscription", 14},
	} {
		if m, tr := SeedPricing([]byte(c.manifest)); m != c.model || tr != c.trial {
			t.Errorf("%s: %s %d, want %s %d", c.manifest, m, tr, c.model, c.trial)
		}
	}
}
