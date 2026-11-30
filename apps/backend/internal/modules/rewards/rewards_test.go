package rewards

import (
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

func TestValidate(t *testing.T) {
	ok := []Reward{
		{Kind: AICredits, Credits: 1},
		{Kind: MessageBalance, BalanceKurus: 1},
		{Kind: TrialDays, Days: MaxDays},
		{Kind: Feature, Days: 7, Feature: entitlements.PublicAPI},
	}
	for _, r := range ok {
		if err := r.Validate(); err != nil {
			t.Errorf("%+v: %v", r, err)
		}
	}
	bad := []Reward{
		{Kind: AICredits},
		{Kind: MessageBalance, BalanceKurus: MaxBalance + 1},
		{Kind: TrialDays, Days: 0},
		{Kind: TrialDays, Days: MaxDays + 1},
		{Kind: Feature, Days: 7, Feature: "teleport"},
		{Kind: Feature, Feature: entitlements.PublicAPI},
		{Kind: "money"},
	}
	for _, r := range bad {
		if err := r.Validate(); !errors.Is(err, ErrInvalid) {
			t.Errorf("%+v accepted: %v", r, err)
		}
	}
}

func TestGrantedJSON(t *testing.T) {
	end := time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC)
	g := Granted{Kind: Feature, Feature: "public_api", FeatureExpiresAt: &end, PlanChanged: true}
	var m map[string]any
	if err := json.Unmarshal(g.JSON(), &m); err != nil {
		t.Fatal(err)
	}
	if m["kind"] != Feature || m["feature"] != "public_api" || m["feature_expires_at"] != "2026-12-31T00:00:00Z" {
		t.Fatalf("json %v", m)
	}
	if _, ok := m["PlanChanged"]; ok {
		t.Fatal("PlanChanged is not stored")
	}
	if _, ok := m["credits"]; ok {
		t.Fatal("empty fields are left out")
	}
}
