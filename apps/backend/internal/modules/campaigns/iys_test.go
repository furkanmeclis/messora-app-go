package campaigns

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
)

func stateOf(marketing string) consent.State {
	return consent.StateOf(db.Contact{MarketingConsent: marketing, ServiceConsent: "unknown"})
}

func TestRequirementOffSuggestsOnly(t *testing.T) {
	r := sendRules{category: consent.Marketing}
	if d := r.decideGroup(stateOf("unknown"), false, false, true); !d.Allowed() {
		t.Fatalf("requirement off blocked: %+v", d)
	}
	in, un := r.iysGroups([]contacts.ConsentGroup{{State: stateOf("unknown"), TurkeyPhone: true, N: 3},
		{State: stateOf("opted_in"), TurkeyPhone: true, N: 2}, {State: stateOf("unknown"), N: 4}})
	if in != 5 || un != 3 {
		t.Fatalf("in scope %d, unconsented %d", in, un)
	}
}

func TestIYSRuleInGroups(t *testing.T) {
	req := sendRules{category: consent.Marketing, turkey: consent.TurkeyRule{Required: true}}
	if d := req.decideGroup(stateOf("unknown"), false, false, true); d.Allowed() || d.Reason != consent.ReasonIYSRequired {
		t.Fatalf("required: %+v", d)
	}
	if d := req.decideGroup(stateOf("opted_in"), false, false, true); !d.Allowed() {
		t.Fatalf("recorded consent: %+v", d)
	}
	if d := req.decideGroup(stateOf("unknown"), false, false, false); !d.Allowed() {
		t.Fatalf("+49: %+v", d)
	}
	only := req
	only.consentedOnly = true
	if d := only.decideGroup(stateOf("unknown"), false, false, true); d.Allowed() || d.Reason != consent.ReasonIYSNoConsent {
		t.Fatalf("consented only: %+v", d)
	}
	util := sendRules{category: consent.Utility, turkey: consent.TurkeyRule{Required: true}}
	if d := util.decideGroup(stateOf("unknown"), false, false, true); !d.Allowed() {
		t.Fatalf("utility: %+v", d)
	}
	active := sendRules{category: consent.Marketing, turkey: consent.TurkeyRule{Required: true, ExtensionActive: true}}
	if d := active.decideGroup(stateOf("unknown"), false, false, true); !d.Allowed() {
		t.Fatalf("with the extension groups wait for İYS: %+v", d)
	}
}
