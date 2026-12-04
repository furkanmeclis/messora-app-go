package referrals

import (
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func TestCodes(t *testing.T) {
	seen := map[string]bool{}
	for range 500 {
		c, err := NewCode()
		if err != nil {
			t.Fatal(err)
		}
		n, ok := NormalizeCode(c)
		if !ok || n != c || len(c) != CodeLength {
			t.Fatalf("code %q (%q %v)", c, n, ok)
		}
		if seen[c] {
			t.Fatalf("repeated code %q", c)
		}
		seen[c] = true
	}
	for in, want := range map[string]string{" k7m2-qx9p ": "K7M2QX9P", "ab cd ef": "ABCDEF"} {
		if got, ok := NormalizeCode(in); !ok || got != want {
			t.Errorf("%q → %q %v", in, got, ok)
		}
	}
	for _, bad := range []string{"", "ABC", "ABCDEFGHIJKLMNOPQ", "ABC$DEF", "ŞEKERLER"} {
		if _, ok := NormalizeCode(bad); ok {
			t.Errorf("%q accepted", bad)
		}
	}
}

func TestMaskName(t *testing.T) {
	for in, want := range map[string]string{
		"Acme Gıda Ltd. Şti.": "Ac** Gı** Lt** Şt**",
		"Ö":                   "Ö",
		"":                    "***",
		"  X  Y ":             "X Y",
		"(Mavi) Ajans":        "(** Aj**",
		"3M":                  "3M**",
	} {
		if got := MaskName(in); got != want {
			t.Errorf("%q → %q, want %q", in, got, want)
		}
	}
}

func TestCanonicalEmail(t *testing.T) {
	for in, want := range map[string][2]string{
		"Ali.Veli+ref@GMail.com":  {"aliveli", "gmail.com"},
		"ali.veli@googlemail.com": {"aliveli", "gmail.com"},
		"ayse+x@acme.com.tr":      {"ayse", "acme.com.tr"},
		"ay.se@acme.com.tr":       {"ay.se", "acme.com.tr"},
		"broken":                  {"broken", ""},
	} {
		l, d := CanonicalEmail(in)
		if l != want[0] || d != want[1] {
			t.Errorf("%q → %q %q", in, l, d)
		}
	}
}

func TestSignupFlags(t *testing.T) {
	members := []string{"owner@acme.com.tr", "ali.veli@gmail.com"}
	cases := []struct {
		name  string
		facts SignupFacts
		want  []string
		block bool
	}{
		{"a stranger", SignupFacts{Email: "deniz@other.com", Members: members, Threshold: 5}, nil, false},
		{"the same owner through a Gmail alias", SignupFacts{Email: "AliVeli+new@gmail.com", Members: members, Threshold: 5},
			[]string{FlagSameEmail}, true},
		{"the same company domain", SignupFacts{Email: "muhasebe@acme.com.tr", Members: members, Threshold: 5}, []string{FlagSameDomain}, true},
		{"a public provider is no company domain", SignupFacts{Email: "someone@gmail.com", Members: members, Threshold: 5}, nil, false},
		{"from the inviting company's address", SignupFacts{Email: "deniz@other.com", Members: members, SessionIP: true, Threshold: 5},
			[]string{FlagSameIP}, true},
		{"another invited company from the address", SignupFacts{Email: "deniz@other.com", Members: members, RepeatIP: true, Threshold: 5},
			[]string{FlagRepeatIP}, false},
		{"too many sign-ups in a day", SignupFacts{Email: "deniz@other.com", Members: members, RecentSignups: 5, Threshold: 5},
			[]string{FlagVelocity}, false},
		{"just below the threshold", SignupFacts{Email: "deniz@other.com", Members: members, RecentSignups: 4, Threshold: 5}, nil, false},
		{"several", SignupFacts{Email: "x@acme.com.tr", Members: members, SessionIP: true, RepeatIP: true, RecentSignups: 9, Threshold: 5},
			[]string{FlagSameDomain, FlagSameIP, FlagRepeatIP, FlagVelocity}, true},
	}
	for _, c := range cases {
		got := SignupFlags(c.facts)
		if !slices.Equal(got, c.want) || Blocked(got) != c.block {
			t.Errorf("%s: %v (blocked %v), want %v (%v)", c.name, got, Blocked(got), c.want, c.block)
		}
	}
	if !PublicDomain("Hotmail.com") || PublicDomain("acme.com.tr") {
		t.Fatal("public domains")
	}
	if Blocking(FlagMonthlyCap) || Blocking(FlagRepeatIP) || !Blocking(FlagSameCard) {
		t.Fatal("blocking flags")
	}
}

func TestSameCard(t *testing.T) {
	a := []CardMark{{Last4: "4242", Month: 12, Year: 2030, Bank: "Garanti", HasExpiration: true}}
	if !SameCard(a, []CardMark{{Last4: "4242", Month: 12, Year: 2030, Bank: "garanti", HasExpiration: true}}) {
		t.Fatal("same card not found")
	}
	for _, b := range [][]CardMark{
		{{Last4: "4242", Month: 11, Year: 2030, Bank: "Garanti", HasExpiration: true}},
		{{Last4: "1111", Month: 12, Year: 2030, Bank: "Garanti", HasExpiration: true}},
		{{Last4: "4242", Month: 12, Year: 2030, Bank: "Akbank", HasExpiration: true}},
		nil,
	} {
		if SameCard(a, b) {
			t.Errorf("%v matched", b)
		}
	}
}

func credits(n int64) api.ReferralReward {
	return api.ReferralReward{Kind: rewards.AICredits, Credits: &n}
}

func TestTiers(t *testing.T) {
	// Out of order on purpose: the rules sort them.
	tiers := []api.ReferralTier{
		{Referrals: 10, Reward: api.ReferralReward{Kind: rewards.PeriodExtension, Months: ptr(1)}},
		{Referrals: 1, Reward: credits(500)},
		{Referrals: 3, Reward: credits(2000)},
	}
	tierNums := func(ts []api.ReferralTier) []int {
		var out []int
		for _, t := range ts {
			out = append(out, t.Referrals)
		}
		return out
	}
	for count, want := range map[int][]int{0: nil, 1: {1}, 2: {1}, 3: {1, 3}, 9: {1, 3}, 10: {1, 3, 10}, 50: {1, 3, 10}} {
		if got := tierNums(Reached(tiers, count)); !slices.Equal(got, want) {
			t.Errorf("%d paying: reached %v, want %v", count, got, want)
		}
	}
	for count, want := range map[int]int{0: 1, 1: 3, 2: 3, 3: 10, 9: 10} {
		if n := Next(tiers, count); n == nil || n.Referrals != want {
			t.Errorf("%d paying: next %v, want %d", count, n, want)
		}
	}
	if Next(tiers, 10) != nil || Next(nil, 0) != nil {
		t.Fatal("no next tier after the last")
	}
}

func TestMonthStart(t *testing.T) {
	// 31 October 22:30 UTC is already 1 November in Istanbul.
	got := MonthStart(time.Date(2026, 10, 31, 22, 30, 0, 0, time.UTC))
	if want := time.Date(2026, 10, 31, 21, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Fatalf("month start %v, want %v", got.UTC(), want)
	}
}

func TestRewardOf(t *testing.T) {
	bal := api.Amount("250.00")
	ok := map[string]api.ReferralReward{
		"credits":   credits(500),
		"balance":   {Kind: rewards.MessageBalance, Balance: &bal},
		"trial":     {Kind: rewards.TrialDays, Days: ptr(14)},
		"feature":   {Kind: rewards.Feature, Days: ptr(30), Feature: ptr("public_api")},
		"one month": {Kind: rewards.PeriodExtension, Months: ptr(1)},
		"15 days":   {Kind: rewards.PeriodExtension, Days: ptr(15)},
	}
	for name, r := range ok {
		if _, err := RewardOf(r); err != nil {
			t.Errorf("%s: %v", name, err)
		}
	}
	if r, _ := RewardOf(ok["balance"]); r.BalanceCents != 25000 {
		t.Fatalf("balance %d", r.BalanceCents)
	}
	bad := map[string]api.ReferralReward{
		"no credits":     {Kind: rewards.AICredits},
		"no balance":     {Kind: rewards.MessageBalance},
		"no feature":     {Kind: rewards.Feature, Days: ptr(3)},
		"both lengths":   {Kind: rewards.PeriodExtension, Days: ptr(3), Months: ptr(1)},
		"too many":       {Kind: rewards.PeriodExtension, Months: ptr(13)},
		"unknown kind":   {Kind: "money"},
		"no extension":   {Kind: rewards.PeriodExtension},
		"negative trial": {Kind: rewards.TrialDays, Days: ptr(-1)},
	}
	for name, r := range bad {
		if _, err := RewardOf(r); !errors.Is(err, rewards.ErrInvalid) {
			t.Errorf("%s accepted: %v", name, err)
		}
	}
}

func TestValidateSettings(t *testing.T) {
	def := DefaultSettings()
	v, err := ValidateSettings(def)
	if err != nil || v.Enabled || v.HoldDays != 14 || v.MonthlyCap != 10 || len(v.Tiers) != 3 {
		t.Fatalf("defaults: %+v %v", v, err)
	}
	// Tiers are sorted and keep only their kind's fields; the code is
	// normalized.
	in := def
	code := " ilk10 "
	in.RefereeDiscountCode = &code
	in.Tiers = []api.ReferralTier{
		{Referrals: 5, Reward: api.ReferralReward{Kind: rewards.PeriodExtension, Months: ptr(2), Days: ptr(0), Credits: ptr[int64](9)}},
		{Referrals: 2, Reward: credits(100)},
	}
	v, err = ValidateSettings(in)
	if err != nil || *v.RefereeDiscountCode != "ILK10" || v.Tiers[0].Referrals != 2 || v.Tiers[1].Reward.Credits != nil || v.Tiers[1].Reward.Days != nil {
		t.Fatalf("cleaned: %+v %v", v, err)
	}
	empty := "  "
	in.RefereeDiscountCode = &empty
	if v, err := ValidateSettings(in); err != nil || v.RefereeDiscountCode != nil {
		t.Fatalf("empty code: %v %v", v.RefereeDiscountCode, err)
	}
	bad := map[string]func(*api.ReferralSettings){
		"hold":      func(s *api.ReferralSettings) { s.HoldDays = 91 },
		"cap":       func(s *api.ReferralSettings) { s.MonthlyCap = 0 },
		"trial":     func(s *api.ReferralSettings) { s.RefereeTrialDays = -1 },
		"window":    func(s *api.ReferralSettings) { s.IpWindowDays = 0 },
		"threshold": func(s *api.ReferralSettings) { s.DailySignupThreshold = 0 },
		"duplicate tier": func(s *api.ReferralSettings) {
			s.Tiers = []api.ReferralTier{{Referrals: 2, Reward: credits(1)}, {Referrals: 2, Reward: credits(2)}}
		},
		"tier zero":  func(s *api.ReferralSettings) { s.Tiers = []api.ReferralTier{{Referrals: 0, Reward: credits(1)}} },
		"bad reward": func(s *api.ReferralSettings) { s.Tiers = []api.ReferralTier{{Referrals: 1, Reward: credits(0)}} },
		"bad code":   func(s *api.ReferralSettings) { c := "x"; s.RefereeDiscountCode = &c },
		"many tiers": func(s *api.ReferralSettings) { s.Tiers = make([]api.ReferralTier, 21) },
		"unknown kind": func(s *api.ReferralSettings) {
			s.Tiers = []api.ReferralTier{{Referrals: 1, Reward: api.ReferralReward{Kind: "cash"}}}
		},
	}
	for name, mut := range bad {
		s := DefaultSettings()
		mut(&s)
		_, err := ValidateSettings(s)
		var e *apperr.Error
		if !errors.As(err, &e) || e.Code != "VALIDATION_ERROR" {
			t.Errorf("%s accepted: %v", name, err)
		}
	}
}

func TestPanelStatus(t *testing.T) {
	// The inviting company never sees that a referral is under review.
	if panelStatus(StatusReview) != StatusOnHold || panelStatus(StatusQualified) != StatusQualified {
		t.Fatal("panel status")
	}
}
