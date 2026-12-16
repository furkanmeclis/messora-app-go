package whatsapp

import "testing"

func TestCampaignLimitOf(t *testing.T) {
	for _, c := range []struct {
		own     string
		account []string
		want    CampaignLimit
	}{
		// Known tiers and unlimited.
		{own: "TIER_50", want: CampaignLimit{Tier: "TIER_50", Limit: 50}},
		{own: "TIER_250", want: CampaignLimit{Tier: "TIER_250", Limit: 250}},
		{own: "TIER_1K", want: CampaignLimit{Tier: "TIER_1K", Limit: 1000}},
		{own: "tier_2k", want: CampaignLimit{Tier: "tier_2k", Limit: 2000}},
		{own: "TIER_10K", want: CampaignLimit{Tier: "TIER_10K", Limit: 10_000}},
		{own: "TIER_100K", want: CampaignLimit{Tier: "TIER_100K", Limit: 100_000}},
		{own: "TIER_1M", want: CampaignLimit{Tier: "TIER_1M", Limit: 1_000_000}},
		{own: "TIER_UNLIMITED", want: CampaignLimit{Tier: "TIER_UNLIMITED"}},
		// Unknown or unreadable: the default, with the tier as stored.
		{own: "", want: CampaignLimit{Limit: 250, Assumed: true}},
		{own: "  ", want: CampaignLimit{Tier: "  ", Limit: 250, Assumed: true}},
		{own: "TIER_NOT_SET", want: CampaignLimit{Tier: "TIER_NOT_SET", Limit: 250, Assumed: true}},
		{own: "TIER_", want: CampaignLimit{Tier: "TIER_", Limit: 250, Assumed: true}},
		{own: "TIER_0", want: CampaignLimit{Tier: "TIER_0", Limit: 250, Assumed: true}},
		{own: "TIER_-5K", want: CampaignLimit{Tier: "TIER_-5K", Limit: 250, Assumed: true}},
		{own: "TIER_9223372036854775807K", want: CampaignLimit{Tier: "TIER_9223372036854775807K", Limit: 250, Assumed: true}},
		{own: "garbage", want: CampaignLimit{Tier: "garbage", Limit: 250, Assumed: true}},
		// The limit is the portfolio's: another number of the account knows it.
		{own: "", account: []string{"", "TIER_2K"}, want: CampaignLimit{Tier: "TIER_2K", Limit: 2000}},
		{own: "TIER_NOT_SET", account: []string{"TIER_NOT_SET", "TIER_UNLIMITED"}, want: CampaignLimit{Tier: "TIER_UNLIMITED"}},
		{own: "", account: []string{"TIER_UNLIMITED", "TIER_10K", "TIER_2K"}, want: CampaignLimit{Tier: "TIER_2K", Limit: 2000}},
		{own: "", account: []string{"", "TIER_NOT_SET"}, want: CampaignLimit{Limit: 250, Assumed: true}},
		// A number that knows it keeps its own.
		{own: "TIER_10K", account: []string{"TIER_2K", "TIER_10K"}, want: CampaignLimit{Tier: "TIER_10K", Limit: 10_000}},
		{own: "TIER_UNLIMITED", account: []string{"TIER_2K"}, want: CampaignLimit{Tier: "TIER_UNLIMITED"}},
	} {
		if got := CampaignLimitOf(c.own, c.account...); got != c.want {
			t.Errorf("%q with %q: %+v, want %+v", c.own, c.account, got, c.want)
		}
	}
}
