package rewards

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

func TestValidate(t *testing.T) {
	ok := []Reward{
		{Kind: AICredits, Credits: 1},
		{Kind: MessageBalance, BalanceCents: 1},
		{Kind: TrialDays, Days: MaxDays},
		{Kind: Feature, Days: 7, Feature: entitlements.PublicAPI},
		{Kind: PeriodExtension, Months: 1},
		{Kind: PeriodExtension, Months: MaxMonths},
		{Kind: PeriodExtension, Days: 30},
	}
	for _, r := range ok {
		if err := r.Validate(); err != nil {
			t.Errorf("%+v: %v", r, err)
		}
	}
	bad := []Reward{
		{Kind: AICredits},
		{Kind: MessageBalance, BalanceCents: MaxBalance + 1},
		{Kind: TrialDays, Days: 0},
		{Kind: TrialDays, Days: MaxDays + 1},
		{Kind: Feature, Days: 7, Feature: "teleport"},
		{Kind: Feature, Feature: entitlements.PublicAPI},
		{Kind: "money"},
		{Kind: PeriodExtension},
		{Kind: PeriodExtension, Days: 10, Months: 1},
		{Kind: PeriodExtension, Months: MaxMonths + 1},
		{Kind: PeriodExtension, Months: -1},
		{Kind: PeriodExtension, Days: MaxDays + 1},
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

// fakePeriod is billing's subscription state for the period extension.
type fakePeriod struct {
	can          bool
	end          time.Time
	days, months int
	calls        int
}

func (f *fakePeriod) CanExtendPeriod(context.Context, *db.Queries, uuid.UUID) (bool, error) {
	return f.can, nil
}

func (f *fakePeriod) ExtendPeriod(_ context.Context, _ *db.Queries, _ uuid.UUID, days, months int, _ string) (time.Time, error) {
	f.calls++
	f.days, f.months = days, months
	if months > 0 {
		f.end = f.end.AddDate(0, months, 0)
	} else {
		f.end = f.end.AddDate(0, 0, days)
	}
	return f.end, nil
}

func TestPeriodExtension(t *testing.T) {
	ctx := context.Background()
	id := uuid.New()
	end := time.Date(2026, 12, 15, 9, 0, 0, 0, time.UTC)
	p := &fakePeriod{can: true, end: end}
	s := New(Options{Period: p})
	g, err := s.Grant(ctx, nil, id, Reward{Kind: PeriodExtension, Months: 1}, Source{Kind: SourceReferral, Label: "tier 10"})
	if err != nil {
		t.Fatal(err)
	}
	want := time.Date(2027, 1, 15, 9, 0, 0, 0, time.UTC)
	if p.calls != 1 || p.months != 1 || p.days != 0 || g.PeriodEndsAt == nil || !g.PeriodEndsAt.Equal(want) || !g.PlanChanged || g.Months != 1 {
		t.Fatalf("granted %+v, period %+v", g, p)
	}
	var m map[string]any
	if err := json.Unmarshal(g.JSON(), &m); err != nil || m["kind"] != PeriodExtension || m["period_ends_at"] != "2027-01-15T09:00:00Z" || m["months"] != float64(1) {
		t.Fatalf("json %v %v", m, err)
	}
	// Nothing to extend now: not applicable, nothing called.
	p.can = false
	if _, err := s.Grant(ctx, nil, id, Reward{Kind: PeriodExtension, Days: 7}, Source{}); !errors.Is(err, ErrNotApplicable) || p.calls != 1 {
		t.Fatalf("not applicable: %v (%d calls)", err, p.calls)
	}
	// Without billing's period: not applicable.
	if err := New(Options{}).Check(ctx, nil, id, Reward{Kind: PeriodExtension, Days: 7}); !errors.Is(err, ErrNotApplicable) {
		t.Fatalf("no period: %v", err)
	}
}
