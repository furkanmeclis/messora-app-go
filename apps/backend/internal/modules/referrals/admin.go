package referrals

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The platform admin panel's side: lists across companies, the review
// queue, rewards, settings, statistics and codes. Every decision is
// recorded in the platform audit log.

func admin(ctx context.Context) (*principal.Principal, error) {
	p := principal.From(ctx)
	if p == nil || !p.Platform {
		return nil, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	return p, nil
}

func errRateLimited(after time.Duration) error {
	return apperr.RateLimited("RATE_LIMITED", "Too many attempts. Please wait and try again.", after)
}

func limitOf(p *int) int32 {
	if p == nil || *p < 1 || *p > 1000 {
		return 200
	}
	return int32(*p)
}

func searchOf(p *api.PlatformSearch) *string {
	if p == nil {
		return nil
	}
	s := strings.TrimSpace(*p)
	if s == "" {
		return nil
	}
	return &s
}

// ── Referrals ──────────────────────────────────────────────────────────────

func platformReferral(r db.PlatformGetReferralRow) api.PlatformReferral {
	out := api.PlatformReferral{Id: r.ID, Code: r.Code, Status: api.ReferralStatus(r.Status), Flags: r.Flags, Reason: r.Reason,
		EmailDomain: r.EmailDomain, RefereeTrialDays: int(r.RefereeTrialDays), FirstPaidAt: r.FirstPaidAt, HoldUntil: r.HoldUntil,
		QualifiedAt: r.QualifiedAt, DecidedAt: r.DecidedAt, CreatedAt: r.CreatedAt,
		Referrer: api.TenantRef{Id: r.TenantID, Name: r.ReferrerName, Slug: r.ReferrerSlug},
		Referee:  api.TenantRef{Id: r.RefereeTenantID, Name: r.RefereeName, Slug: r.RefereeSlug}}
	if out.Flags == nil {
		out.Flags = []string{}
	}
	if r.SignupIp != nil {
		ip := r.SignupIp.String()
		out.SignupIp = &ip
	}
	return out
}

// PlatformReferrals lists the referrals of every company.
func (s *Service) PlatformReferrals(ctx context.Context, p api.ListPlatformReferralsParams) ([]api.PlatformReferral, error) {
	if _, err := admin(ctx); err != nil {
		return nil, err
	}
	params := db.PlatformListReferralsParams{TenantID: p.TenantId, Search: searchOf(p.Q), Lim: limitOf(p.Limit)}
	if p.Status != nil {
		st := string(*p.Status)
		params.Status = &st
	}
	if p.Flagged != nil {
		params.Flagged = *p.Flagged
	}
	rows, err := s.q.PlatformListReferrals(pctx(ctx), params)
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformReferral, len(rows))
	for i, r := range rows {
		out[i] = platformReferral(db.PlatformGetReferralRow(r))
	}
	return out, nil
}

func (s *Service) platformReferral(ctx context.Context, id uuid.UUID) (api.PlatformReferral, error) {
	r, err := s.q.PlatformGetReferral(pctx(ctx), id)
	if errors.Is(err, pgx.ErrNoRows) {
		return api.PlatformReferral{}, apperr.NotFound("Referral not found.")
	}
	if err != nil {
		return api.PlatformReferral{}, err
	}
	return platformReferral(r), nil
}

// decision runs fn on referral id, locked, in a transaction scoped to the
// inviting company.
func (s *Service) decision(ctx context.Context, id uuid.UUID, fn func(ctx context.Context, q *db.Queries, r db.Referral) error) (db.Referral, error) {
	var r db.Referral
	err := s.tx(ctx, func(ctx context.Context, q *db.Queries) error {
		var err error
		r, err = q.GetReferralForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Referral not found.")
		}
		if err != nil {
			return err
		}
		if err := q.SetTenantLocal(ctx, r.TenantID.String()); err != nil {
			return err
		}
		return fn(ctx, q, r)
	})
	return r, err
}

// Approve makes a referral in review count (the monthly limit does not
// apply) and grants the tiers it reaches.
func (s *Service) Approve(ctx context.Context, id uuid.UUID, reason string) (api.PlatformReferral, error) {
	by, err := admin(ctx)
	if err != nil {
		return api.PlatformReferral{}, err
	}
	r, err := s.decision(ctx, id, func(ctx context.Context, q *db.Queries, r db.Referral) error {
		if r.Status != StatusReview {
			return apperr.Conflict("REFERRAL_NOT_IN_REVIEW", "Only a referral waiting for review can be approved.")
		}
		st, err := settingsWith(ctx, q)
		if err != nil {
			return err
		}
		if reason = strings.TrimSpace(reason); reason != "" {
			r.Reason = truncate("Approved: "+reason, 500)
		}
		return s.qualify(ctx, q, r, st, by, s.clock())
	})
	if err != nil {
		return api.PlatformReferral{}, err
	}
	if _, _, err := s.grantPending(ctx, &r.TenantID); err != nil {
		s.o.Logger.WarnContext(ctx, "grant referral rewards", "tenant_id", r.TenantID, "err", err)
	}
	return s.platformReferral(ctx, id)
}

// Reject ends a referral before it counts.
func (s *Service) Reject(ctx context.Context, id uuid.UUID, reason string) (api.PlatformReferral, error) {
	by, err := admin(ctx)
	if err != nil {
		return api.PlatformReferral{}, err
	}
	reason = strings.TrimSpace(reason)
	_, err = s.decision(ctx, id, func(ctx context.Context, q *db.Queries, r db.Referral) error {
		switch r.Status {
		case StatusSignedUp, StatusOnHold, StatusReview:
		default:
			return apperr.Conflict("REFERRAL_DECIDED", "This referral was decided already; revoke a counting one instead.")
		}
		now := s.clock()
		p := updateOf(r)
		p.Status, p.Reason, p.DecidedAt, p.DecidedBy = StatusRejected, truncate(reason, 500), &now, &by.ID
		if _, err := q.UpdateReferral(ctx, p); err != nil {
			return err
		}
		return s.auditReferral(ctx, q, r, "referral_reject", by, map[string]any{"reason": reason, "from": r.Status})
	})
	if err != nil {
		return api.PlatformReferral{}, err
	}
	return s.platformReferral(ctx, id)
}

// Revoke stops a counting referral from counting; rewards of tiers no
// longer reached that were not granted are revoked.
func (s *Service) Revoke(ctx context.Context, id uuid.UUID, reason string) (api.PlatformReferral, error) {
	by, err := admin(ctx)
	if err != nil {
		return api.PlatformReferral{}, err
	}
	reason = strings.TrimSpace(reason)
	_, err = s.decision(ctx, id, func(ctx context.Context, q *db.Queries, r db.Referral) error {
		if r.Status != StatusQualified {
			return apperr.Conflict("REFERRAL_NOT_QUALIFIED", "Only a referral that counts can be revoked.")
		}
		now := s.clock()
		p := updateOf(r)
		p.Status, p.Reason, p.DecidedAt, p.DecidedBy = StatusRevoked, truncate(reason, 500), &now, &by.ID
		if _, err := q.UpdateReferral(ctx, p); err != nil {
			return err
		}
		count, err := q.CountQualifiedReferrals(ctx, r.TenantID)
		if err != nil {
			return err
		}
		ws, err := q.ListTenantReferralRewards(ctx, r.TenantID)
		if err != nil {
			return err
		}
		var revoked []int64
		for _, w := range ws {
			if w.Status == RewardPending && w.Tier > count {
				if _, err := q.UpdateReferralReward(ctx, db.UpdateReferralRewardParams{ID: w.ID, Status: RewardRevoked, Granted: w.Granted,
					Attempts: w.Attempts, LastError: w.LastError, GrantedAt: w.GrantedAt, RevokedAt: &now,
					RevokeReason: truncate("The referral was revoked: "+reason, 500)}); err != nil {
					return err
				}
				revoked = append(revoked, w.Tier)
			}
		}
		return s.auditReferral(ctx, q, r, "referral_revoke", by, map[string]any{"reason": reason, "rewards_revoked": revoked})
	})
	if err != nil {
		return api.PlatformReferral{}, err
	}
	return s.platformReferral(ctx, id)
}

// ── Rewards ────────────────────────────────────────────────────────────────

func platformReward(w db.PlatformListReferralRewardsRow) api.PlatformReferralReward {
	item := rewardItem(db.ReferralReward{ID: w.ID, TenantID: w.TenantID, Tier: w.Tier, ReferralID: w.ReferralID, Kind: w.Kind, Spec: w.Spec,
		Status: w.Status, Granted: w.Granted, GrantedAt: w.GrantedAt, CreatedAt: w.CreatedAt})
	return api.PlatformReferralReward{Id: item.Id, Tier: item.Tier, Reward: item.Reward, Status: item.Status, Granted: item.Granted,
		GrantedAt: item.GrantedAt, CreatedAt: item.CreatedAt, Tenant: api.TenantRef{Id: w.TenantID, Name: w.TenantName, Slug: w.TenantSlug},
		ReferralId: w.ReferralID, Attempts: w.Attempts, LastError: w.LastError, RevokedAt: w.RevokedAt, RevokeReason: w.RevokeReason}
}

// PlatformRewards lists the rewards of every company.
func (s *Service) PlatformRewards(ctx context.Context, p api.ListPlatformReferralRewardsParams) ([]api.PlatformReferralReward, error) {
	if _, err := admin(ctx); err != nil {
		return nil, err
	}
	params := db.PlatformListReferralRewardsParams{TenantID: p.TenantId, Lim: limitOf(p.Limit)}
	if p.Status != nil {
		st := string(*p.Status)
		params.Status = &st
	}
	rows, err := s.q.PlatformListReferralRewards(pctx(ctx), params)
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformReferralReward, len(rows))
	for i, w := range rows {
		out[i] = platformReward(w)
	}
	return out, nil
}

// RevokeReward stops a pending reward or marks a granted one revoked
// (what it gave is not taken back).
func (s *Service) RevokeReward(ctx context.Context, id uuid.UUID, reason string) (api.PlatformReferralReward, error) {
	by, err := admin(ctx)
	if err != nil {
		return api.PlatformReferralReward{}, err
	}
	reason = strings.TrimSpace(reason)
	var tid uuid.UUID
	err = s.tx(ctx, func(ctx context.Context, q *db.Queries) error {
		w, err := q.GetReferralRewardForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Reward not found.")
		}
		if err != nil {
			return err
		}
		if w.Status == RewardRevoked {
			return apperr.Conflict("REWARD_REVOKED", "This reward was revoked already.")
		}
		tid = w.TenantID
		now := s.clock()
		if _, err := q.UpdateReferralReward(ctx, db.UpdateReferralRewardParams{ID: w.ID, Status: RewardRevoked, Granted: w.Granted,
			Attempts: w.Attempts, LastError: w.LastError, GrantedAt: w.GrantedAt, RevokedAt: &now, RevokeReason: truncate(reason, 500)}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "tenant.referral_reward_revoke", EntityType: "referral_reward", EntityID: &w.ID,
			Tenant: &tid, Actor: by, Changes: map[string]any{"tier": w.Tier, "kind": w.Kind, "was": w.Status, "reason": reason}})
	})
	if err != nil {
		return api.PlatformReferralReward{}, err
	}
	rows, err := s.q.PlatformListReferralRewards(pctx(ctx), db.PlatformListReferralRewardsParams{TenantID: &tid, Lim: 1000})
	if err != nil {
		return api.PlatformReferralReward{}, err
	}
	for _, w := range rows {
		if w.ID == id {
			return platformReward(w), nil
		}
	}
	return api.PlatformReferralReward{}, apperr.NotFound("Reward not found.")
}

// ── Settings ───────────────────────────────────────────────────────────────

// PlatformSettings are the settings for the admin panel.
func (s *Service) PlatformSettings(ctx context.Context) (api.ReferralSettings, error) {
	if _, err := admin(ctx); err != nil {
		return api.ReferralSettings{}, err
	}
	return s.Settings(pctx(ctx))
}

// SaveSettings replaces the programme's settings.
func (s *Service) SaveSettings(ctx context.Context, v api.ReferralSettings) (api.ReferralSettings, error) {
	by, err := admin(ctx)
	if err != nil {
		return v, err
	}
	if v, err = ValidateSettings(v); err != nil {
		return v, err
	}
	err = s.tx(ctx, func(ctx context.Context, q *db.Queries) error {
		for _, t := range v.Tiers {
			b := t.Reward.ExtensionBenefit
			if t.Reward.Kind != api.ReferralRewardKindExtension || b == nil {
				continue
			}
			known, err := q.ExtensionKnown(ctx, b.Extension)
			if err != nil {
				return err
			}
			if !known {
				return apperr.Validation("tiers", fmt.Sprintf("Tier %d: there is no extension %q.", t.Referrals, b.Extension))
			}
		}
		if v.RefereeDiscountCode != nil {
			c, err := q.GetPromoCodeByCode(ctx, *v.RefereeDiscountCode)
			if errors.Is(err, pgx.ErrNoRows) {
				return apperr.Validation("referee_discount_code", "There is no such code.")
			}
			if err != nil {
				return err
			}
			if c.Kind != billing.PromoPercent && c.Kind != billing.PromoFixed {
				return apperr.Validation("referee_discount_code", "Choose a discount code (percent or fixed), not a bonus code.")
			}
		}
		raw, _ := json.Marshal(v)
		if err := q.UpsertPlatformSetting(ctx, db.UpsertPlatformSettingParams{Key: SettingKey, Value: raw}); err != nil {
			return err
		}
		var ch map[string]any
		_ = json.Unmarshal(raw, &ch)
		return audit.Record(ctx, q, audit.Entry{Action: "platform.referral_settings_update", EntityType: "platform_settings", Actor: by, Changes: ch})
	})
	return v, err
}

// ── Statistics ─────────────────────────────────────────────────────────────

// Stats are the programme's totals (of the last days, or all time).
func (s *Service) Stats(ctx context.Context, days *int) (api.ReferralStats, error) {
	out := api.ReferralStats{ByKind: []struct {
		Granted int64                  `json:"granted"`
		Kind    api.ReferralRewardKind `json:"kind"`
	}{}}
	if _, err := admin(ctx); err != nil {
		return out, err
	}
	since := time.Unix(0, 0).UTC()
	if days != nil && *days > 0 {
		since = s.clock().AddDate(0, 0, -*days)
	}
	c := pctx(ctx)
	counts, err := s.q.ReferralStatusCounts(c, since)
	if err != nil {
		return out, err
	}
	for _, r := range counts {
		out.Signups += r.N
		switch r.Status {
		case StatusOnHold:
			out.Paying += r.N
		case StatusReview:
			out.Review += r.N
			out.Paying += r.N
		case StatusQualified:
			out.Qualified += r.N
			out.Paying += r.N
		case StatusRevoked:
			out.Revoked += r.N
			out.Paying += r.N
		case StatusRejected:
			out.Rejected += r.N
		case StatusCancelled:
			out.Cancelled += r.N
		}
	}
	ws, err := s.q.ReferralRewardCounts(c, since)
	if err != nil {
		return out, err
	}
	byKind := map[string]int64{}
	var kinds []string
	for _, w := range ws {
		switch w.Status {
		case RewardGranted:
			out.RewardsGranted += w.N
			out.CreditsGranted += w.Credits
			if _, ok := byKind[w.Kind]; !ok {
				kinds = append(kinds, w.Kind)
			}
			byKind[w.Kind] += w.N
		case RewardPending:
			out.RewardsPending += w.N
		}
	}
	for _, k := range kinds {
		out.ByKind = append(out.ByKind, struct {
			Granted int64                  `json:"granted"`
			Kind    api.ReferralRewardKind `json:"kind"`
		}{Granted: byKind[k], Kind: api.ReferralRewardKind(k)})
	}
	return out, nil
}

// ── Codes ──────────────────────────────────────────────────────────────────

func platformCode(r db.PlatformListReferralCodesRow) api.PlatformReferralCode {
	return api.PlatformReferralCode{Tenant: api.TenantRef{Id: r.TenantID, Name: r.TenantName, Slug: r.TenantSlug}, Code: r.Code,
		Active: r.Active, DisabledReason: r.DisabledReason, Referrals: r.ReferralCount, Qualified: r.QualifiedCount, CreatedAt: r.CreatedAt}
}

// PlatformCodes lists the companies' codes.
func (s *Service) PlatformCodes(ctx context.Context, p api.ListPlatformReferralCodesParams) ([]api.PlatformReferralCode, error) {
	if _, err := admin(ctx); err != nil {
		return nil, err
	}
	rows, err := s.q.PlatformListReferralCodes(pctx(ctx), db.PlatformListReferralCodesParams{Search: searchOf(p.Q), Lim: limitOf(p.Limit)})
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformReferralCode, len(rows))
	for i, r := range rows {
		out[i] = platformCode(r)
	}
	return out, nil
}

// SetCodeActive switches company id's code on or off (creating it first
// if it has none).
func (s *Service) SetCodeActive(ctx context.Context, id uuid.UUID, req api.ReferralCodeUpdate) (api.PlatformReferralCode, error) {
	by, err := admin(ctx)
	if err != nil {
		return api.PlatformReferralCode{}, err
	}
	reason := ""
	if req.Reason != nil && !req.Active {
		reason = truncate(strings.TrimSpace(*req.Reason), 500)
	}
	var code string
	err = s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries) error {
		if _, err := q.GetTenant(ctx, id); errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Workspace not found.")
		} else if err != nil {
			return err
		}
		if _, err := ensureCode(ctx, q, id); err != nil {
			return err
		}
		c, err := q.SetReferralCodeActive(ctx, db.SetReferralCodeActiveParams{TenantID: id, Active: req.Active, DisabledReason: reason})
		if err != nil {
			return err
		}
		code = c.Code
		return audit.Record(ctx, q, audit.Entry{Action: "tenant.referral_code_update", EntityType: "tenant", EntityID: &id, Tenant: &id, Actor: by,
			Changes: map[string]any{"code": c.Code, "active": req.Active, "reason": reason}})
	})
	if err != nil {
		return api.PlatformReferralCode{}, err
	}
	rows, err := s.q.PlatformListReferralCodes(pctx(ctx), db.PlatformListReferralCodesParams{Search: &code, Lim: 10})
	if err != nil {
		return api.PlatformReferralCode{}, err
	}
	for _, r := range rows {
		if r.TenantID == id {
			return platformCode(r), nil
		}
	}
	return api.PlatformReferralCode{}, apperr.NotFound("Code not found.")
}
