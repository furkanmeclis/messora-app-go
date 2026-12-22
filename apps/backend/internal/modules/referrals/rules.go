package referrals

import (
	"crypto/rand"
	"fmt"
	"math/big"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The pure rules of the programme (unit-tested): codes, masking, the
// anti-abuse checks, the tiers and the settings.

// ── Codes ──────────────────────────────────────────────────────────────────

// codeAlphabet has no 0/O, 1/I/L or U: codes are read aloud and typed.
const codeAlphabet = "23456789ABCDEFGHJKMNPQRSTVWXYZ"

// CodeLength is the length of a generated code.
const CodeLength = 8

// NewCode is a random invitation code.
func NewCode() (string, error) {
	b := make([]byte, CodeLength)
	n := big.NewInt(int64(len(codeAlphabet)))
	for i := range b {
		k, err := rand.Int(rand.Reader, n)
		if err != nil {
			return "", err
		}
		b[i] = codeAlphabet[k.Int64()]
	}
	return string(b), nil
}

// NormalizeCode is a code as stored (upper-case, without spaces or
// dashes) and whether it can be one.
func NormalizeCode(s string) (string, bool) {
	c := strings.Map(func(r rune) rune {
		switch {
		case r == ' ' || r == '-':
			return -1
		case r >= 'a' && r <= 'z':
			return r - 'a' + 'A'
		}
		return r
	}, strings.TrimSpace(s))
	if len(c) < 6 || len(c) > 16 {
		return c, false
	}
	for _, r := range c {
		if (r < 'A' || r > 'Z') && (r < '0' || r > '9') {
			return c, false
		}
	}
	return c, true
}

// ── Masking ────────────────────────────────────────────────────────────────

// MaskName hides a company's name from the company that invited it: the
// first two letters of each word, then "**" ("Acme Gıda Ltd." → "Ac** Gı**
// Lt**"; one-letter words stay).
func MaskName(name string) string {
	words := strings.Fields(name)
	if len(words) == 0 {
		return "***"
	}
	out := make([]string, 0, len(words))
	for _, w := range words {
		r := []rune(w)
		keep := 0
		for i, c := range r {
			if i >= 2 {
				break
			}
			if unicode.IsLetter(c) || unicode.IsDigit(c) {
				keep = i + 1
			} else {
				break
			}
		}
		if len(r) <= 1 {
			out = append(out, w)
			continue
		}
		if keep == 0 {
			keep = 1
		}
		out = append(out, string(r[:keep])+"**")
	}
	return strings.Join(out, " ")
}

// ── Anti-abuse ─────────────────────────────────────────────────────────────

// Flags (referrals.flags): the first four block a referral, the others
// send it to the review queue when its hold ends.
const (
	FlagSameEmail  = "same_email"  // the invited owner's address is a member's (aliases folded)
	FlagSameDomain = "same_domain" // the invited owner's company domain is a member's
	FlagSameIP     = "same_ip"     // signed up from an address the inviting company uses
	FlagSameCard   = "same_card"   // both companies stored the same card
	FlagRepeatIP   = "repeat_ip"   // another invited company signed up from the address
	FlagVelocity   = "velocity"    // more sign-ups with the code in a day than the threshold
	FlagMonthlyCap = "monthly_cap" // the inviting company reached its monthly limit
)

// Blocking reports flags that block a referral.
func Blocking(flag string) bool {
	return flag == FlagSameEmail || flag == FlagSameDomain || flag == FlagSameIP || flag == FlagSameCard
}

// publicDomains are mail providers anyone can sign up with: the same
// domain says nothing there.
var publicDomains = map[string]bool{
	"gmail.com": true, "googlemail.com": true, "hotmail.com": true, "hotmail.com.tr": true, "outlook.com": true,
	"outlook.com.tr": true, "live.com": true, "msn.com": true, "yahoo.com": true, "yahoo.com.tr": true, "ymail.com": true,
	"icloud.com": true, "me.com": true, "mac.com": true, "aol.com": true, "proton.me": true, "protonmail.com": true,
	"pm.me": true, "yandex.com": true, "yandex.com.tr": true, "yandex.ru": true, "mail.ru": true, "gmx.com": true,
	"gmx.de": true, "gmx.net": true, "web.de": true, "zoho.com": true, "mynet.com": true, "superonline.com": true,
	"ttmail.com": true, "windowslive.com": true, "tutanota.com": true, "fastmail.com": true, "hey.com": true,
}

// PublicDomain reports a public mail provider.
func PublicDomain(domain string) bool { return publicDomains[strings.ToLower(domain)] }

// CanonicalEmail folds the aliases of an address: lower-case, no "+tag",
// and for Gmail no dots in the local part.
func CanonicalEmail(email string) (local, domain string) {
	e := strings.ToLower(strings.TrimSpace(email))
	at := strings.LastIndexByte(e, '@')
	if at < 0 {
		return e, ""
	}
	local, domain = e[:at], e[at+1:]
	if i := strings.IndexByte(local, '+'); i >= 0 {
		local = local[:i]
	}
	if domain == "googlemail.com" {
		domain = "gmail.com"
	}
	if domain == "gmail.com" {
		local = strings.ReplaceAll(local, ".", "")
	}
	return local, domain
}

// SignupFacts are what the sign-up checks look at.
type SignupFacts struct {
	// Email is the invited company's owner's address; Members the
	// inviting company's members' addresses.
	Email   string
	Members []string
	// SessionIP: the sign-up came from an address the inviting company's
	// members used within the window; RepeatIP: another company invited
	// with the code signed up from it within the window.
	SessionIP, RepeatIP bool
	// RecentSignups is how many companies signed up with the code in the
	// last day; Threshold the most that go without review.
	RecentSignups, Threshold int
}

// SignupFlags are the rules a sign-up matches, in a stable order.
func SignupFlags(f SignupFacts) []string {
	var out []string
	local, domain := CanonicalEmail(f.Email)
	sameEmail, sameDomain := false, false
	for _, m := range f.Members {
		ml, md := CanonicalEmail(m)
		if ml == local && md == domain {
			sameEmail = true
		}
		if domain != "" && md == domain && !PublicDomain(domain) {
			sameDomain = true
		}
	}
	if sameEmail {
		out = append(out, FlagSameEmail)
	}
	if sameDomain {
		out = append(out, FlagSameDomain)
	}
	if f.SessionIP {
		out = append(out, FlagSameIP)
	}
	if f.RepeatIP {
		out = append(out, FlagRepeatIP)
	}
	if f.Threshold > 0 && f.RecentSignups >= f.Threshold {
		out = append(out, FlagVelocity)
	}
	return out
}

// Blocked reports whether flags block the referral.
func Blocked(flags []string) bool { return slices.ContainsFunc(flags, Blocking) }

// EmailDomain is the domain of an address (lower-case).
func EmailDomain(email string) string {
	_, d := CanonicalEmail(email)
	return d
}

// CardMark is a stored card as the same-card rule compares it.
type CardMark struct {
	Last4         string
	Month, Year   int32
	Bank          string
	HasExpiration bool
}

// SameCard reports a card both lists hold.
func SameCard(a, b []CardMark) bool {
	for _, x := range a {
		for _, y := range b {
			if x.Last4 == y.Last4 && x.HasExpiration == y.HasExpiration && x.Month == y.Month && x.Year == y.Year &&
				strings.EqualFold(x.Bank, y.Bank) {
				return true
			}
		}
	}
	return false
}

// ── Tiers ──────────────────────────────────────────────────────────────────

// Reached are the tiers count paying referrals reach (ascending).
func Reached(tiers []api.ReferralTier, count int) []api.ReferralTier {
	var out []api.ReferralTier
	for _, t := range sortedTiers(tiers) {
		if t.Referrals <= count {
			out = append(out, t)
		}
	}
	return out
}

// Next is the first tier count does not reach (nil when every one is).
func Next(tiers []api.ReferralTier, count int) *api.ReferralTier {
	for _, t := range sortedTiers(tiers) {
		if t.Referrals > count {
			return &t
		}
	}
	return nil
}

func sortedTiers(tiers []api.ReferralTier) []api.ReferralTier {
	s := slices.Clone(tiers)
	sort.SliceStable(s, func(i, j int) bool { return s[i].Referrals < s[j].Referrals })
	return s
}

// MonthStart is the start of the calendar month of t in Istanbul (the
// monthly limit counts referrals that qualified since).
func MonthStart(t time.Time) time.Time {
	l := istanbul
	x := t.In(l)
	return time.Date(x.Year(), x.Month(), 1, 0, 0, 0, 0, l)
}

var istanbul = func() *time.Location {
	l, err := time.LoadLocation("Europe/Istanbul")
	if err != nil {
		return time.FixedZone("TRT", 3*3600)
	}
	return l
}()

// ── Rewards ────────────────────────────────────────────────────────────────

// RewardOf is the rewards service's reward of a tier's reward.
func RewardOf(r api.ReferralReward) (rewards.Reward, error) {
	out := rewards.Reward{Kind: string(r.Kind)}
	switch out.Kind {
	case rewards.AICredits:
		out.Credits = deref(r.Credits)
	case rewards.TrialDays:
		out.Days = derefInt(r.Days)
	case rewards.Feature:
		out.Days = derefInt(r.Days)
		if r.Feature != nil {
			out.Feature = entitlements.Feature(*r.Feature)
		}
	case rewards.PeriodExtension:
		out.Days, out.Months = derefInt(r.Days), derefInt(r.Months)
	case rewards.Extension:
		if r.ExtensionBenefit == nil {
			return out, fmt.Errorf("%w: choose the extension and what it gives", rewards.ErrInvalid)
		}
		b, err := billing.RewardOfBenefit(r.ExtensionBenefit)
		if err != nil {
			return out, fmt.Errorf("%w: %s", rewards.ErrInvalid, err.Error())
		}
		out = b
	}
	return out, out.Validate()
}

// rewardSpec keeps only the fields of r's kind.
func rewardSpec(r api.ReferralReward) api.ReferralReward {
	out := api.ReferralReward{Kind: r.Kind}
	switch string(r.Kind) {
	case rewards.AICredits:
		out.Credits = r.Credits
	case rewards.TrialDays:
		out.Days = r.Days
	case rewards.Feature:
		out.Days, out.Feature = r.Days, r.Feature
	case rewards.PeriodExtension:
		out.Days, out.Months = r.Days, r.Months
		if out.Months != nil && *out.Months > 0 {
			out.Days = nil
		}
	case rewards.Extension:
		out.ExtensionBenefit = r.ExtensionBenefit
	}
	return out
}

func deref(p *int64) int64 {
	if p == nil {
		return 0
	}
	return *p
}

func derefInt(p *int) int {
	if p == nil {
		return 0
	}
	return *p
}

func ptr[T any](v T) *T { return &v }

// ── Settings ───────────────────────────────────────────────────────────────

// DefaultSettings are the settings before a platform admin changes them:
// the programme is off until it is switched on; 14 days of hold
// (docs/PHASE-19.md), at most 10 referrals a month count, and three tiers
// (1 → 500 AI credits, 3 → 2,000 AI credits, 10 → one month free).
func DefaultSettings() api.ReferralSettings {
	return api.ReferralSettings{
		Enabled: false, RefereeTrialDays: 14, HoldDays: 14, MonthlyCap: 10, IpWindowDays: 30, DailySignupThreshold: 5,
		Tiers: []api.ReferralTier{
			{Referrals: 1, Reward: api.ReferralReward{Kind: rewards.AICredits, Credits: ptr[int64](500)}},
			{Referrals: 3, Reward: api.ReferralReward{Kind: rewards.AICredits, Credits: ptr[int64](2000)}},
			{Referrals: 10, Reward: api.ReferralReward{Kind: rewards.PeriodExtension, Months: ptr(1)}},
		},
	}
}

// ValidateSettings checks v and returns it cleaned (tiers ascending, each
// reward with only its kind's fields, the discount code normalized).
func ValidateSettings(v api.ReferralSettings) (api.ReferralSettings, error) {
	switch {
	case v.RefereeTrialDays < 0 || v.RefereeTrialDays > 90:
		return v, apperr.Validation("referee_trial_days", "Between 0 and 90 days")
	case v.HoldDays < 0 || v.HoldDays > 90:
		return v, apperr.Validation("hold_days", "Between 0 and 90 days")
	case v.MonthlyCap < 1 || v.MonthlyCap > 1000:
		return v, apperr.Validation("monthly_cap", "Between 1 and 1000")
	case v.IpWindowDays < 1 || v.IpWindowDays > 365:
		return v, apperr.Validation("ip_window_days", "Between 1 and 365 days")
	case v.DailySignupThreshold < 1 || v.DailySignupThreshold > 1000:
		return v, apperr.Validation("daily_signup_threshold", "Between 1 and 1000")
	case len(v.Tiers) > 20:
		return v, apperr.Validation("tiers", "At most 20 tiers")
	}
	if v.RefereeDiscountCode != nil {
		c := strings.TrimSpace(*v.RefereeDiscountCode)
		if c == "" {
			v.RefereeDiscountCode = nil
		} else {
			n, ok := billing.NormalizeCode(c)
			if !ok {
				return v, apperr.Validation("referee_discount_code", "Not a code")
			}
			v.RefereeDiscountCode = &n
		}
	}
	tiers := sortedTiers(v.Tiers)
	for i, t := range tiers {
		if t.Referrals < 1 || t.Referrals > 1000 {
			return v, apperr.Validation("tiers", "A tier needs 1 to 1000 paying referrals")
		}
		if i > 0 && tiers[i-1].Referrals == t.Referrals {
			return v, apperr.Validation("tiers", fmt.Sprintf("Two tiers for %d referrals", t.Referrals))
		}
		tiers[i].Reward = rewardSpec(t.Reward)
		if _, err := RewardOf(tiers[i].Reward); err != nil {
			return v, apperr.Validation("tiers", fmt.Sprintf("Tier %d: %s", t.Referrals, strings.TrimPrefix(err.Error(), "rewards: invalid reward: ")))
		}
	}
	v.Tiers = tiers
	return v, nil
}
