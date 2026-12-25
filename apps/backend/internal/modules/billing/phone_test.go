package billing

import "testing"

func TestPhoneLike(t *testing.T) {
	for v, want := range map[string]bool{
		"+90 212 000 00 00": true, "(0212) 000-00-00": true, "05320000000": true,
		"abc": false, "123": false, "0532 ext 5 000000": false,
	} {
		if phoneLike(v) != want {
			t.Errorf("%q: want %v", v, want)
		}
	}
}
