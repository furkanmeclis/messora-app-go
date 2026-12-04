package entitlements

import (
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
)

// Contact tiers (docs/ENTITLEMENTS.md "Contact tiers and
// quota"): a plan may be sold in contact ranges, each with its own price
// on top of the plan's. The company's chosen tier (subscriptions.
// contact_tier; the first tier when none is chosen) sets the plan's
// Contacts limit. Prices are billing's (US dollars as decimal strings). The
// stored JSON may still hold the lira prices of before (monthly_price,
// yearly_price); nothing reads them, and a tier without monthly_usd has no
// price.

// ContactTier is one range of a plan (plans.contact_tiers).
type ContactTier struct {
	Key string `json:"key"`
	// MaxContacts is the range's upper end; 0 = no limit (last tier only).
	MaxContacts int64 `json:"max_contacts"`
	// MonthlyUSD is added to the plan's monthly price ("0.00" for the tier
	// the plan includes).
	MonthlyUSD string `json:"monthly_usd"`
	// YearlyUSD is added to the yearly price; nil = ten monthly prices.
	YearlyUSD *string `json:"yearly_usd"`
}

// MaxContactTiers bounds a plan's tiers.
const MaxContactTiers = 20

var tierKey = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,29}$`)

// ErrTiers is an invalid tier list.
var ErrTiers = errors.New("entitlements: invalid contact tiers")

// ParseContactTiers reads plans.contact_tiers (empty or null = no tiers).
func ParseContactTiers(raw []byte) ([]ContactTier, error) {
	if len(raw) == 0 || string(raw) == "null" {
		return nil, nil
	}
	var out []ContactTier
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("%w: %w", ErrTiers, err)
	}
	return out, nil
}

// ValidateContactTiers checks the shape of a tier list: unique keys,
// strictly increasing upper ends, only the last tier without a limit.
// Prices are checked by billing (validPrice).
func ValidateContactTiers(tiers []ContactTier, validPrice func(string) bool) error {
	if len(tiers) > MaxContactTiers {
		return fmt.Errorf("%w: at most %d tiers", ErrTiers, MaxContactTiers)
	}
	seen := map[string]bool{}
	var last int64
	for i, t := range tiers {
		if !tierKey.MatchString(t.Key) || seen[t.Key] {
			return fmt.Errorf("%w: tier %d needs its own key (a-z, 0-9, - and _)", ErrTiers, i+1)
		}
		seen[t.Key] = true
		switch {
		case t.MaxContacts < 0:
			return fmt.Errorf("%w: tier %s has a negative limit", ErrTiers, t.Key)
		case t.MaxContacts == Unlimited && i != len(tiers)-1:
			return fmt.Errorf("%w: only the last tier may have no limit", ErrTiers)
		case t.MaxContacts != Unlimited && t.MaxContacts <= last:
			return fmt.Errorf("%w: each tier must allow more contacts than the one before", ErrTiers)
		}
		last = t.MaxContacts
		if validPrice != nil {
			if !validPrice(t.MonthlyUSD) || (t.YearlyUSD != nil && !validPrice(*t.YearlyUSD)) {
				return fmt.Errorf("%w: tier %s needs a price (e.g. 0 or 12.00)", ErrTiers, t.Key)
			}
		}
	}
	return nil
}

// TierMin is the first contact count of tier i (the range's lower end).
func TierMin(tiers []ContactTier, i int) int64 {
	if i <= 0 || i > len(tiers) {
		return 0
	}
	return tiers[i-1].MaxContacts + 1
}

// FindTier returns the tier with key, or the first tier when key is nil or
// unknown (a tier the plan no longer has). ok is false without tiers.
func FindTier(tiers []ContactTier, key *string) (ContactTier, int, bool) {
	if len(tiers) == 0 {
		return ContactTier{}, -1, false
	}
	if key != nil {
		for i, t := range tiers {
			if t.Key == *key {
				return t, i, true
			}
		}
	}
	return tiers[0], 0, true
}

// TierFitting is the smallest tier allowing at least n contacts (the last
// tier when none does).
func TierFitting(tiers []ContactTier, n int64) (ContactTier, bool) {
	for _, t := range tiers {
		if t.MaxContacts == Unlimited || t.MaxContacts >= n {
			return t, true
		}
	}
	if len(tiers) == 0 {
		return ContactTier{}, false
	}
	return tiers[len(tiers)-1], true
}

// WithTier applies a tier's contact limit to p.
func WithTier(p Plan, t ContactTier) Plan {
	p.Contacts = t.MaxContacts
	p.ContactTier = t.Key
	return p
}
