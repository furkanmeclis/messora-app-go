package tickets

import "testing"

func TestPhoneDigits(t *testing.T) {
	for in, want := range map[string]string{"0555 101 51 03": "5551015103", "+90 555 101 51 03": "905551015103", "00905551015103": "905551015103",
		"5103": "5103", "12": "", "can ozturk": "", "TR 5551": ""} {
		got := ""
		if d := phoneDigits(in); d != nil {
			got = *d
		}
		if got != want {
			t.Errorf("phoneDigits(%q) = %q, want %q", in, got, want)
		}
	}
}
