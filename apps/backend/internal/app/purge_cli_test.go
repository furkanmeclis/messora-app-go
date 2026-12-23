package app

import "testing"

func TestParsePurge(t *testing.T) {
	for _, args := range [][]string{nil, {"tenant"}, {"company"}, {"company", "--account", "x"}, {"account", "--account", "x", "--accounts"},
		{"company", "--company", "x", "extra"}} {
		if _, _, err := parsePurge(args); err == nil {
			t.Errorf("%v accepted", args)
		}
	}
	r, which, err := parsePurge([]string{"company", "--company", " demo ", "--accounts"})
	if err != nil || which != "demo" || r.Execute || !r.IncludeAccounts {
		t.Fatalf("%+v %q %v", r, which, err)
	}
	if r, _, err = parsePurge([]string{"account", "--account", "a@example.com", "--execute"}); err != nil || !r.Execute {
		t.Fatalf("%+v %v", r, err)
	}
}
