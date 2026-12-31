package registry

import (
	"errors"
	"testing"
)

// A connection's key never starts a campaign, whatever a manifest says.
func TestConnectionKeyNeverStartsCampaigns(t *testing.T) {
	if err := (APIKey{Scopes: []string{"messages.send", ScopeCampaignsStart}}).Check(); !errors.Is(err, ErrStartScope) {
		t.Fatalf("campaigns.start: %v", err)
	}
	if err := (APIKey{Scopes: []string{"messages.send", "campaigns.create"}}).Check(); err != nil {
		t.Fatal(err)
	}
}

// The extensions made for some workspaces are published closed.
func TestSeedRollout(t *testing.T) {
	exts, err := LoadDir("../../../../../extensions")
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range exts {
		want := RolloutAll
		if e.Key == "easytrade-crm" || e.Key == "clickfix" {
			want = RolloutWorkspaces
		}
		if got := SeedRollout(e.Manifest); got != want {
			t.Errorf("%s: %s", e.Key, got)
		}
	}
}
