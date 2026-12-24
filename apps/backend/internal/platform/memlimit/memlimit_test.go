package memlimit

import "testing"

func TestParse(t *testing.T) {
	for raw, want := range map[string]int64{
		"max\n":                 0,
		"":                      0,
		"0\n":                   0,
		"9223372036854775807\n": 0,
		"1000000\n":             850000,
	} {
		got, ok := parse(raw)
		if got != want || ok != (want != 0) {
			t.Errorf("parse(%q) = %d, %v; want %d", raw, got, ok, want)
		}
	}
}
