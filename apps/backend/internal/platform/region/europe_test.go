package region

import (
	"slices"
	"testing"
)

func TestEurope(t *testing.T) {
	if !slices.IsSorted(europe) {
		t.Fatal("the list is searched: keep it in order")
	}
	for _, c := range europe {
		if !Valid(c) {
			t.Errorf("%s is no country", c)
		}
	}
	for c, want := range map[string]bool{"DE": true, "FR": true, "NO": true, "CH": true, "GB": true, "": true, "XX": true, "TR": false, "US": false, "AZ": false} {
		if Europe(c) != want {
			t.Errorf("Europe(%q) = %v", c, !want)
		}
	}
}
