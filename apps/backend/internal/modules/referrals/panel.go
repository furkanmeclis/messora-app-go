package referrals

import (
	"context"
	"encoding/json"
	"errors"
	"net/url"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The workspace's referrals page.

// panelLimit bounds the referrals the page lists.
const panelLimit = 500

// Link is the sign-up link of code at the shared app host.
func (s *Service) Link(code string) string {
	base := ""
	if s.o.Identity != nil {
		base = s.o.Identity.Hosts().SharedURL()
	}
	return base + "/signup?" + InviteParam + "=" + url.QueryEscape(code)
}

// Overview is the context workspace's code, referrals and rewards.
func (s *Service) Overview(ctx context.Context) (api.ReferralOverview, error) {
	id := tenant.ID(ctx)
	var out api.ReferralOverview
	err := s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries) error {
		st, err := settingsWith(ctx, q)
		if err != nil {
			return err
		}
		code, err := ensureCode(ctx, q, id)
		if err != nil {
			return err
		}
		qualified, err := q.CountQualifiedReferrals(ctx, id)
		if err != nil {
			return err
		}
		disc := discountOf(ctx, q, st, s.clock())
		out = api.ReferralOverview{Enabled: st.Enabled, Code: code.Code, CodeActive: code.Active, Link: s.Link(code.Code),
			HoldDays: st.HoldDays, MonthlyCap: st.MonthlyCap, RefereeTrialDays: st.RefereeTrialDays, RefereeDiscount: disc,
			Tiers: st.Tiers, Qualified: int(qualified), Referrals: []api.ReferralItem{}, Rewards: []api.ReferralRewardItem{}}
		if out.Tiers == nil {
			out.Tiers = []api.ReferralTier{}
		}
		if t := Next(st.Tiers, int(qualified)); t != nil {
			out.NextTier = &struct {
				Referrals int                `json:"referrals"`
				Remaining int                `json:"remaining"`
				Reward    api.ReferralReward `json:"reward"`
			}{Referrals: t.Referrals, Remaining: t.Referrals - int(qualified), Reward: t.Reward}
		}
		rows, err := q.ListTenantReferrals(ctx, db.ListTenantReferralsParams{TenantID: id, Lim: panelLimit})
		if err != nil {
			return err
		}
		for _, r := range rows {
			out.Referrals = append(out.Referrals, api.ReferralItem{Id: r.ID, Company: MaskName(r.RefereeName), Status: panelStatus(r.Status),
				SignedUpAt: r.CreatedAt, PaidAt: r.FirstPaidAt, HoldUntil: r.HoldUntil, QualifiedAt: r.QualifiedAt})
		}
		ws, err := q.ListTenantReferralRewards(ctx, id)
		if err != nil {
			return err
		}
		for _, w := range ws {
			out.Rewards = append(out.Rewards, rewardItem(w))
		}
		// This workspace was invited itself: what it got.
		me, err := q.GetReferralByReferee(ctx, id)
		switch {
		case errors.Is(err, pgx.ErrNoRows):
		case err != nil:
			return err
		case me.Status != StatusRejected:
			out.Invited = &struct {
				Discount  *api.ReferralDiscount `json:"discount"`
				TrialDays int                   `json:"trial_days"`
			}{TrialDays: int(me.RefereeTrialDays)}
			if me.FirstPaidAt == nil && st.Enabled {
				out.Invited.Discount = disc
			}
		}
		return nil
	})
	return out, err
}

// panelStatus is a referral's status as the inviting company sees it: the
// review is "on hold" too (the rules stay the platform's).
func panelStatus(status string) api.ReferralStatus {
	if status == StatusReview {
		return api.ReferralStatus(StatusOnHold)
	}
	return api.ReferralStatus(status)
}

func rewardItem(w db.ReferralReward) api.ReferralRewardItem {
	var spec api.ReferralReward
	_ = json.Unmarshal(w.Spec, &spec)
	return api.ReferralRewardItem{Id: w.ID, Tier: int(w.Tier), Reward: spec, Status: api.ReferralRewardStatus(w.Status),
		Granted: grantedOf(w.Granted), GrantedAt: w.GrantedAt, CreatedAt: w.CreatedAt}
}

// grantedOf renders what a reward gave (rewards.Granted JSON).
func grantedOf(raw []byte) api.ReferralGranted {
	var g rewards.Granted
	var out api.ReferralGranted
	if json.Unmarshal(raw, &g) != nil {
		return out
	}
	if g.Credits > 0 {
		out.Credits, out.CreditsExpireAt = &g.Credits, g.CreditsExpireAt
	}
	if g.BalanceKurus > 0 {
		b := api.Amount(billing.FormatKurus(g.BalanceKurus))
		out.Balance = &b
	}
	out.TrialEndsAt, out.PeriodEndsAt = g.TrialEndsAt, g.PeriodEndsAt
	if g.Feature != "" {
		out.Feature, out.FeatureExpiresAt = &g.Feature, g.FeatureExpiresAt
	}
	return out
}
