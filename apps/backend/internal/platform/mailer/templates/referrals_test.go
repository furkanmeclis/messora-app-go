package templates

import (
	"strings"
	"testing"
	"time"
)

// Every stage and reward of the referral e-mail renders in both languages,
// names the invited company only as given (masked) and links the panel.
func TestReferralUpdate(t *testing.T) {
	r := renderer(t)
	until := time.Date(2027, 1, 15, 9, 0, 0, 0, time.UTC)
	panel := "https://app.messora.tech/settings/referrals"
	cases := []ReferralUpdateData{
		{Stage: ReferralJoined, Company: "Ac** Gı**", HoldDays: 14},
		{Stage: ReferralJoined, Company: "Ac**", HoldDays: 0},
		{Stage: ReferralRewarded, Referrals: 1, RewardKind: RewardAICredits, Credits: 500, Until: until},
		{Stage: ReferralRewarded, Referrals: 3, RewardKind: RewardMessageBalance, Balance: Money{Minor: 25000, Currency: "TRY"}},
		{Stage: ReferralRewarded, Referrals: 2, RewardKind: RewardTrialDays, Days: 14},
		{Stage: ReferralRewarded, Referrals: 5, RewardKind: RewardFeature, Feature: "public_api", Days: 30, Until: until},
		{Stage: ReferralRewarded, Referrals: 10, RewardKind: RewardPeriodExtension, Months: 1, Until: until},
		{Stage: ReferralRewarded, Referrals: 10, RewardKind: RewardPeriodExtension, Days: 15, Until: until},
	}
	want := map[string][2]string{
		RewardAICredits:      {"500 AI kredisi", "500 AI credits"},
		RewardMessageBalance: {"mesaj bakiyesi", "message balance"},
		RewardTrialDays:      {"14 gün ek deneme", "14 extra trial days"},
		RewardFeature:        {"30 gün boyunca public_api", "public_api for 30 days"},
	}
	for _, d := range cases {
		d.Common, d.PanelURL = Common{Name: "Ayşe", TenantName: "Acme"}, panel
		for i, loc := range Locales {
			e, err := r.Email(ReferralUpdate, loc, d)
			if err != nil {
				t.Fatalf("%s %s %s: %v", d.Stage, d.RewardKind, loc, err)
			}
			checkHTML(t, e.HTML, e.Subject, e.Preheader)
			if !strings.Contains(e.Text, panel) || !strings.Contains(e.HTML, panel) {
				t.Errorf("%s %s: no panel link", d.Stage, loc)
			}
			if d.Stage == ReferralJoined && !strings.Contains(e.Text, d.Company) {
				t.Errorf("%s: no company", loc)
			}
			if w, ok := want[d.RewardKind]; ok && !strings.Contains(e.Text, w[i]) {
				t.Errorf("%s %s: %q not in\n%s", d.RewardKind, loc, w[i], e.Text)
			}
			if d.RewardKind == RewardPeriodExtension && d.Months == 1 && !strings.Contains(e.Text, map[string]string{"tr": "1 ay ücretsiz", "en": "1 month free"}[loc]) {
				t.Errorf("period extension %s: %s", loc, e.Text)
			}
		}
	}
	bad := []ReferralUpdateData{
		{Stage: ReferralJoined, PanelURL: panel},
		{Stage: ReferralRewarded, Referrals: 0, RewardKind: RewardAICredits, Credits: 1, PanelURL: panel},
		{Stage: ReferralRewarded, Referrals: 1, RewardKind: RewardPeriodExtension, Months: 1, PanelURL: panel},
		{Stage: ReferralRewarded, Referrals: 1, RewardKind: "money", PanelURL: panel},
		{Stage: ReferralJoined, Company: "Ac**"},
		{Stage: "teleported", PanelURL: panel},
	}
	for _, d := range bad {
		if _, err := r.Email(ReferralUpdate, "en", d); err == nil {
			t.Errorf("%+v accepted", d)
		}
	}
}
