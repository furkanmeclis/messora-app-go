package departments

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func TestSeesAllTemplates(t *testing.T) {
	cases := []struct {
		p    *principal.Principal
		want bool
	}{
		{&principal.Principal{Kind: principal.KindUser, RoleKey: "owner"}, true},
		{&principal.Principal{Kind: principal.KindUser, RoleKey: "admin"}, true},
		{&principal.Principal{Kind: principal.KindUser, RoleKey: "agent"}, false},
		{&principal.Principal{Kind: principal.KindAPIKey}, true},
	}
	for _, c := range cases {
		if got := SeesAllTemplates(c.p); got != c.want {
			t.Errorf("%+v: %v", c.p, got)
		}
	}
	calls := 0
	in := func() (bool, error) { calls++; return false, nil }
	if ok, _ := templateVisible(&principal.Principal{Kind: principal.KindUser, RoleKey: "agent"}, in); ok || calls != 1 {
		t.Fatal("an agent needs the template opened to the department")
	}
	if ok, _ := templateVisible(&principal.Principal{Kind: principal.KindUser, RoleKey: "owner"}, in); !ok || calls != 1 {
		t.Fatal("an owner sees every template")
	}
}
