package whatsapp

import (
	"math"
	"strconv"
	"strings"
)

// DefaultCampaignLimit is how many people a day campaigns write to while
// Meta has not reported the portfolio's messaging limit: the limit a new
// portfolio starts with.
const DefaultCampaignLimit = 250

// CampaignLimit is the messaging limit campaigns of a number keep to.
type CampaignLimit struct {
	// Tier is the tier Limit comes from; when Assumed, what is stored for
	// the number (empty, or a value Messora cannot read).
	Tier string
	// Limit is in unique customers per 24 hours; 0 means no cap.
	Limit int64
	// Assumed tells that Meta has not reported the limit and Limit is
	// DefaultCampaignLimit.
	Assumed bool
}

// CampaignLimitOf decides the limit of a number from its stored tier (own)
// and the tiers of the account's numbers. The limit belongs to the
// portfolio, so a number without a readable tier uses the one another number
// of the account has, the lowest when they differ; only when none has one
// the default applies.
func CampaignLimitOf(own string, account ...string) CampaignLimit {
	if n, ok := parseTier(own); ok {
		return CampaignLimit{Tier: own, Limit: n}
	}
	var known *CampaignLimit
	for _, t := range account {
		n, ok := parseTier(t)
		if ok && (known == nil || known.Limit == 0 || (n > 0 && n < known.Limit)) {
			known = &CampaignLimit{Tier: t, Limit: n}
		}
	}
	if known != nil {
		return *known
	}
	return CampaignLimit{Tier: own, Limit: DefaultCampaignLimit, Assumed: true}
}

// parseTier turns Meta's messaging limit tier (TIER_250, TIER_2K, TIER_10K,
// TIER_100K …) into the number of unique customers per 24 hours, 0 for
// TIER_UNLIMITED; ok is false when the tier is empty or not readable
// (TIER_NOT_SET).
func parseTier(tier string) (limit int64, ok bool) {
	t := strings.TrimPrefix(strings.ToUpper(strings.TrimSpace(tier)), "TIER_")
	if t == "UNLIMITED" {
		return 0, true
	}
	mult := int64(1)
	switch {
	case strings.HasSuffix(t, "K"):
		mult, t = 1000, strings.TrimSuffix(t, "K")
	case strings.HasSuffix(t, "M"):
		mult, t = 1_000_000, strings.TrimSuffix(t, "M")
	}
	n, err := strconv.ParseInt(t, 10, 64)
	if err != nil || n <= 0 || n > math.MaxInt64/mult {
		return 0, false
	}
	return n * mult, true
}
