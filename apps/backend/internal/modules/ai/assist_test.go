package ai

import "testing"

func TestCapOutput(t *testing.T) {
	for _, c := range [][3]int64{{8192, 4096, 4096}, {8192, 16000, 8192}, {8192, 0, 8192}, {100, 4096, 100}} {
		if got := capOutput(c[0], c[1]); got != c[2] {
			t.Errorf("want %d, model %d: %d", c[0], c[1], got)
		}
	}
}
