package billing

import (
	"fmt"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Contact tiers in billing (docs/BILLING.md "Contact tiers"): a plan's
// price is its list price plus the chosen tier's price for the cycle;
// proformas show the tier as its own line, upgrades between tiers are
// prorated like plan upgrades and a lower tier waits for the renewal.

// PlanTiers is the contact tiers of p (none when unset or unreadable).
func PlanTiers(p db.Plan) []entitlements.ContactTier {
	t, err := entitlements.ParseContactTiers(p.ContactTiers)
	if err != nil {
		return nil
	}
	return t
}

// TierPrice is a tier's dollar price for one period of cycle in cents.
func TierPrice(t entitlements.ContactTier, cycle string) (int64, bool) {
	return TierPriceIn(USDPrices, t, cycle)
}

// TierPriceIn is a tier's price for one period of cycle in pr's currency:
// the yearly price, else ten monthly prices.
func TierPriceIn(pr Prices, t entitlements.ContactTier, cycle string) (int64, bool) {
	monthly, err := ParseKurus(t.MonthlyUSD)
	if err != nil || monthly < 0 {
		return 0, false
	}
	if cycle == CycleYearly {
		if t.YearlyUSD != nil {
			y, err := ParseKurus(*t.YearlyUSD)
			return pr.List(y), err == nil && y >= 0
		}
		return pr.List(monthly) * 10, true
	}
	return pr.List(monthly), true
}

// ValidPrice reports a decimal price of zero or more.
func ValidPrice(s string) bool {
	k, err := ParseKurus(s)
	return err == nil && k >= 0
}

// tierOf is the tier key of the plan p resolves to (nil without tiers).
func tierOf(p *db.Plan, key *string) (*entitlements.ContactTier, error) {
	if p == nil {
		return nil, nil
	}
	tiers := PlanTiers(*p)
	if len(tiers) == 0 {
		return nil, nil
	}
	t, _, _ := entitlements.FindTier(tiers, key)
	return &t, nil
}

// chooseTier is the tier of plan want a change asks for: the requested
// key (it must exist), else the current tier on the same plan, else the
// smallest tier allowing at least the current tier's contacts.
func chooseTier(want db.Plan, requested *string, cur *db.Plan, curTier *entitlements.ContactTier) (*entitlements.ContactTier, error) {
	tiers := PlanTiers(want)
	if len(tiers) == 0 {
		if requested != nil && *requested != "" {
			return nil, apperr.Validation("contact_tier", "This plan has no contact tiers.")
		}
		return nil, nil
	}
	if requested != nil && *requested != "" {
		for _, t := range tiers {
			if t.Key == *requested {
				return &t, nil
			}
		}
		return nil, apperr.Validation("contact_tier", "Choose one of the plan's contact tiers.")
	}
	if curTier != nil && cur != nil && cur.Key == want.Key {
		t, _, _ := entitlements.FindTier(tiers, &curTier.Key)
		return &t, nil
	}
	if curTier != nil {
		need := curTier.MaxContacts
		if need == entitlements.Unlimited {
			t := tiers[len(tiers)-1]
			return &t, nil
		}
		t, _ := entitlements.TierFitting(tiers, need)
		return &t, nil
	}
	t := tiers[0]
	return &t, nil
}

// TermsPrice is the price of one period of plan p with tier t (nil: none)
// in cycle: custom (the company's own price) covers everything; otherwise
// the plan's price plus the tier's.
func TermsPrice(p db.Plan, t *entitlements.ContactTier, cycle string, custom *int64) (plan, tier int64, ok bool) {
	return TermsPriceIn(USDPrices, p, t, cycle, custom)
}

// TermsPriceIn is TermsPrice in pr's currency (custom already in it).
func TermsPriceIn(pr Prices, p db.Plan, t *entitlements.ContactTier, cycle string, custom *int64) (plan, tier int64, ok bool) {
	plan, ok = PlanPriceIn(pr, p, cycle, custom)
	if !ok || custom != nil || t == nil {
		return plan, 0, ok
	}
	tier, ok = TierPriceIn(pr, *t, cycle)
	return plan, tier, ok
}

func tierKey(t *entitlements.ContactTier) *string {
	if t == nil {
		return nil
	}
	k := t.Key
	return &k
}

// tierRange renders a tier's contacts ("1.001–5.000 kişi", "5,001+ contacts").
func tierRange(tiers []entitlements.ContactTier, t entitlements.ContactTier) (string, string) {
	minC := int64(0)
	for i, x := range tiers {
		if x.Key == t.Key {
			minC = entitlements.TierMin(tiers, i)
		}
	}
	if t.MaxContacts == entitlements.Unlimited {
		return fmt.Sprintf("%s+ kişi", groupTR(max(minC, 1))), fmt.Sprintf("%s+ contacts", groupEN(max(minC, 1)))
	}
	return fmt.Sprintf("%s–%s kişi", groupTR(minC), groupTR(t.MaxContacts)), fmt.Sprintf("%s–%s contacts", groupEN(minC), groupEN(t.MaxContacts))
}

func group(n int64, sep string) string {
	s := fmt.Sprint(n)
	out := ""
	for i, r := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			out += sep
		}
		out += string(r)
	}
	return out
}

func groupTR(n int64) string { return group(n, ".") }
func groupEN(n int64) string { return group(n, ",") }

// tierLine is a proforma line for a tier's price.
func tierLine(p db.Plan, t entitlements.ContactTier, cycle string, price int64) line {
	tr, en := cycleWord(cycle)
	rtr, ren := tierRange(PlanTiers(p), t)
	return line{DescriptionTR: fmt.Sprintf("Kişi aralığı %s · %s", rtr, tr), DescriptionEN: fmt.Sprintf("Contact tier %s · %s", ren, en),
		Quantity: 1, UnitKurus: price, NetKurus: price}
}

// termsLines are a period's lines: the plan and, when it costs something,
// the tier.
func termsLines(p db.Plan, t *entitlements.ContactTier, cycle string, plan, tier int64, start, end *time.Time) []line {
	out := []line{planLine(p, cycle, plan, start, end)}
	if t != nil && tier > 0 {
		out = append(out, tierLine(p, *t, cycle, tier))
	}
	return out
}

// ContactTierToAPI renders tier i of tiers (dollar prices).
func ContactTierToAPI(tiers []entitlements.ContactTier, i int) api.ContactTier {
	return ContactTierToAPIIn(USDPrices, tiers, i)
}

// ContactTierToAPIIn renders tier i of tiers with prices in pr's currency.
func ContactTierToAPIIn(pr Prices, tiers []entitlements.ContactTier, i int) api.ContactTier {
	t := tiers[i]
	y, _ := TierPriceIn(pr, t, CycleYearly)
	m, _ := TierPriceIn(pr, t, CycleMonthly)
	return api.ContactTier{Key: t.Key, MinContacts: entitlements.TierMin(tiers, i), MaxContacts: t.MaxContacts,
		MonthlyPrice: FormatKurus(m), YearlyPrice: FormatKurus(y)}
}

// ContactTiersToAPI renders a plan's tiers (dollar prices).
func ContactTiersToAPI(tiers []entitlements.ContactTier) []api.ContactTier {
	return ContactTiersToAPIIn(USDPrices, tiers)
}

// ContactTiersToAPIIn renders a plan's tiers in pr's currency.
func ContactTiersToAPIIn(pr Prices, tiers []entitlements.ContactTier) []api.ContactTier {
	out := make([]api.ContactTier, len(tiers))
	for i := range tiers {
		out[i] = ContactTierToAPIIn(pr, tiers, i)
	}
	return out
}
