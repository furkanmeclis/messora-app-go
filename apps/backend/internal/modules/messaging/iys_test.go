package messaging

import (
	"context"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
)

type fakeGuard struct {
	rule         consent.TurkeyRule
	live, cached map[string]consent.IYSStatus
	liveCalls    int
	cachedCalls  int
}

func (g *fakeGuard) Rule(context.Context, *db.Queries) (consent.TurkeyRule, error) {
	return g.rule, nil
}
func (g *fakeGuard) Statuses(context.Context, *db.Queries, []string) (map[string]consent.IYSStatus, error) {
	g.liveCalls++
	return g.live, nil
}
func (g *fakeGuard) CachedStatuses(context.Context, *db.Queries, []string) (map[string]consent.IYSStatus, error) {
	g.cachedCalls++
	return g.cached, nil
}

func trPhone(p string) db.Contact { return db.Contact{PhoneE164: &p} }

func TestRecheckBlocksNewRet(t *testing.T) {
	g := &fakeGuard{rule: consent.TurkeyRule{Required: true, ExtensionActive: true},
		live:   map[string]consent.IYSStatus{"+905320000001": consent.IYSNone},
		cached: map[string]consent.IYSStatus{"+905320000001": consent.IYSRet}}
	c := trPhone("+905320000001")
	d, err := turkeyDecision(context.Background(), nil, g, c, consent.Marketing, consent.State{}, false)
	if err != nil || d.Verdict != consent.Warn || d.Reason != "iys_unknown" {
		t.Fatalf("queue: %+v %v", d, err)
	}
	d, err = turkeyDecision(context.Background(), nil, g, c, consent.Marketing, consent.State{}, true)
	if err != nil || d.Verdict != consent.Block || d.Reason != "iys_ret" || g.liveCalls != 1 || g.cachedCalls != 1 {
		t.Fatalf("recheck: %+v %v live %d cached %d", d, err, g.liveCalls, g.cachedCalls)
	}
}

func TestTurkeyOnlyForMarketingToTurkey(t *testing.T) {
	g := &fakeGuard{rule: consent.TurkeyRule{Required: true}}
	for _, c := range []struct {
		contact  db.Contact
		category string
		block    bool
	}{
		{trPhone("+905320000001"), consent.Marketing, true},
		{trPhone("+905320000001"), consent.Utility, false},
		{trPhone("+4915112345678"), consent.Marketing, false},
		{db.Contact{}, consent.Marketing, false},
	} {
		d, err := turkeyDecision(context.Background(), nil, g, c.contact, c.category, consent.State{}, false)
		if err != nil || (d.Verdict == consent.Block) != c.block {
			t.Errorf("%v %s: %+v %v", c.contact.PhoneE164, c.category, d, err)
		}
		if c.block && d.Reason != "iys_required" {
			t.Errorf("reason %q", d.Reason)
		}
	}
}

func TestGuardOffIsToday(t *testing.T) {
	d, err := turkeyDecision(context.Background(), nil, consent.Guard(), trPhone("+905320000001"), consent.Marketing, consent.State{}, false)
	if err != nil || d.Verdict != consent.Allow {
		t.Fatalf("%+v %v", d, err)
	}
}
