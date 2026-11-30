package referrals

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// TickResult is what one run of the job did (logs and tests).
type TickResult struct {
	Qualified, Review, Cancelled, Rejected int
	// Granted rewards; Waiting ones the company cannot get yet.
	Granted, Waiting int
}

// tickBatch bounds one run's work (the next run goes on).
const tickBatch = 500

// Tick decides the referrals whose hold ended and grants the pending
// rewards (the platform job, referrals:tick).
func (s *Service) Tick(ctx context.Context) (TickResult, error) {
	var res TickResult
	now := s.clock()
	ids, err := s.q.ListDueReferrals(pctx(ctx), db.ListDueReferralsParams{Now: &now, Lim: tickBatch})
	if err != nil {
		return res, err
	}
	var errs []error
	for _, id := range ids {
		status, err := s.decide(ctx, id)
		if err != nil {
			errs = append(errs, fmt.Errorf("referral %s: %w", id, err))
			continue
		}
		switch status {
		case StatusQualified:
			res.Qualified++
		case StatusReview:
			res.Review++
		case StatusCancelled:
			res.Cancelled++
		case StatusRejected:
			res.Rejected++
		}
	}
	g, w, err := s.grantPending(ctx, nil)
	res.Granted, res.Waiting = g, w
	if err != nil {
		errs = append(errs, err)
	}
	return res, errors.Join(errs...)
}

// decide ends the hold of referral id: cancelled when the invited company
// was closed or refunded, rejected for the same card, review when a rule
// matched or the monthly limit is reached, qualified otherwise.
func (s *Service) decide(ctx context.Context, id uuid.UUID) (string, error) {
	var status string
	err := s.tx(ctx, func(ctx context.Context, q *db.Queries) error {
		r, err := q.GetReferralForUpdate(ctx, id)
		if err != nil {
			return err
		}
		now := s.clock()
		if r.Status != StatusOnHold || r.HoldUntil == nil || r.HoldUntil.After(now) {
			return nil
		}
		if err := q.SetTenantLocal(ctx, r.TenantID.String()); err != nil {
			return err
		}
		t, err := q.GetTenant(ctx, r.RefereeTenantID)
		if err != nil {
			return err
		}
		if t.Status != "active" {
			status = StatusCancelled
			return cancel(ctx, q, r, "The invited company was closed during the hold period", now)
		}
		since := r.CreatedAt
		if r.FirstPaidAt != nil {
			since = *r.FirstPaidAt
		}
		refunded, err := q.HasCardRefundSince(ctx, db.HasCardRefundSinceParams{TenantID: r.RefereeTenantID, Since: since})
		if err != nil {
			return err
		}
		if refunded {
			status = StatusCancelled
			return cancel(ctx, q, r, "Refunded during the hold period", now)
		}
		same, err := sameCard(ctx, q, r)
		if err != nil {
			return err
		}
		if same {
			status = StatusRejected
			p := updateOf(r)
			p.Status, p.Flags, p.Reason, p.DecidedAt = StatusRejected, appendFlag(r.Flags, FlagSameCard), "Blocked: both companies pay with the same card", &now
			if _, err := q.UpdateReferral(ctx, p); err != nil {
				return err
			}
			return s.auditReferral(ctx, q, r, "referral_reject", nil, map[string]any{"flags": p.Flags, "reason": p.Reason})
		}
		st, err := settingsWith(ctx, q)
		if err != nil {
			return err
		}
		n, err := q.CountQualifiedReferralsSince(ctx, db.CountQualifiedReferralsSinceParams{TenantID: r.TenantID, Since: ptr(MonthStart(now))})
		if err != nil {
			return err
		}
		flags := r.Flags
		if int(n) >= st.MonthlyCap {
			flags = appendFlag(flags, FlagMonthlyCap)
		}
		if len(flags) > 0 {
			status = StatusReview
			p := updateOf(r)
			p.Status, p.Flags = StatusReview, flags
			if _, err := q.UpdateReferral(ctx, p); err != nil {
				return err
			}
			return s.auditReferral(ctx, q, r, "referral_review", nil, map[string]any{"flags": flags})
		}
		status = StatusQualified
		return s.qualify(ctx, q, r, st, nil, now)
	})
	if err != nil {
		return "", err
	}
	return status, nil
}

func appendFlag(flags []string, f string) []string {
	if slices.Contains(flags, f) {
		return flags
	}
	return append(slices.Clone(flags), f)
}

// sameCard compares the stored cards of both companies (saved_cards is
// read under row-level security, so the transaction's scope moves to each
// company and back to the inviting one).
func sameCard(ctx context.Context, q *db.Queries, r db.Referral) (bool, error) {
	read := func(id uuid.UUID) ([]CardMark, error) {
		if err := q.SetTenantLocal(ctx, id.String()); err != nil {
			return nil, err
		}
		rows, err := q.ListCardMarks(ctx)
		if err != nil {
			return nil, err
		}
		out := make([]CardMark, len(rows))
		for i, c := range rows {
			out[i] = CardMark{Last4: c.Last4, Bank: c.Bank}
			if c.ExpiryMonth != nil && c.ExpiryYear != nil {
				out[i].Month, out[i].Year, out[i].HasExpiration = *c.ExpiryMonth, *c.ExpiryYear, true
			}
		}
		return out, nil
	}
	a, err := read(r.RefereeTenantID)
	if err != nil {
		return false, err
	}
	b, err := read(r.TenantID)
	if err != nil {
		return false, err
	}
	return SameCard(a, b), nil
}

// qualify makes r count and records the rewards of the tiers the inviting
// company reaches (granted after the commit by grantPending). by is the
// platform admin who approved it (nil for the job).
func (s *Service) qualify(ctx context.Context, q *db.Queries, r db.Referral, st api.ReferralSettings, by *principal.Principal, now time.Time) error {
	p := updateOf(r)
	p.Status, p.QualifiedAt = StatusQualified, &now
	if by != nil {
		p.DecidedAt, p.DecidedBy = &now, &by.ID
	}
	if _, err := q.UpdateReferral(ctx, p); err != nil {
		return err
	}
	count, err := q.CountQualifiedReferrals(ctx, r.TenantID)
	if err != nil {
		return err
	}
	var tiers []int
	for _, t := range Reached(st.Tiers, int(count)) {
		spec, _ := json.Marshal(t.Reward)
		row, err := q.InsertReferralReward(ctx, db.InsertReferralRewardParams{TenantID: r.TenantID, Tier: int64(t.Referrals), ReferralID: &r.ID,
			Kind: string(t.Reward.Kind), Spec: spec})
		if errors.Is(err, pgx.ErrNoRows) {
			continue // this tier was rewarded before
		}
		if err != nil {
			return err
		}
		tiers = append(tiers, int(row.Tier))
	}
	return s.auditReferral(ctx, q, r, "referral_qualify", by, map[string]any{"qualified": count, "tiers": tiers})
}

func (s *Service) auditReferral(ctx context.Context, q *db.Queries, r db.Referral, action string, by *principal.Principal, ch map[string]any) error {
	referrer := r.TenantID
	if ch == nil {
		ch = map[string]any{}
	}
	ch["referee"] = r.RefereeTenantID
	return audit.Record(ctx, q, audit.Entry{Action: "tenant." + action, EntityType: "referral", EntityID: &r.ID, Tenant: &referrer, Actor: by,
		Changes: ch})
}

// ── Granting ───────────────────────────────────────────────────────────────

// errGone stops a grant whose reward was granted or revoked meanwhile.
var errGone = errors.New("referrals: the reward is no longer pending")

// grantPending grants the pending rewards (of one company, or of all):
// how many were granted and how many wait.
func (s *Service) grantPending(ctx context.Context, tenantID *uuid.UUID) (granted, waiting int, err error) {
	rows, err := s.q.ListPendingReferralRewards(pctx(ctx), db.ListPendingReferralRewardsParams{TenantID: tenantID, Lim: tickBatch})
	if err != nil {
		return 0, 0, err
	}
	var errs []error
	for _, row := range rows {
		ok, err := s.grant(ctx, row.ID, row.TenantID)
		switch {
		case err != nil:
			errs = append(errs, fmt.Errorf("reward %s: %w", row.ID, err))
		case ok:
			granted++
		default:
			waiting++
		}
	}
	return granted, waiting, errors.Join(errs...)
}

// grant gives one pending reward; false when the company cannot get it
// now (it stays pending with the reason).
func (s *Service) grant(ctx context.Context, id, tenantID uuid.UUID) (bool, error) {
	var w db.ReferralReward
	err := s.tx(ctx, func(ctx context.Context, q *db.Queries) error {
		var err error
		w, err = q.GetReferralRewardForUpdate(ctx, id)
		return err
	})
	if err != nil || w.Status != RewardPending {
		return false, err
	}
	var spec api.ReferralReward
	if err := json.Unmarshal(w.Spec, &spec); err != nil {
		return false, s.failed(ctx, w, "the reward cannot be read: "+err.Error())
	}
	rw, err := RewardOf(spec)
	if err != nil {
		return false, s.failed(ctx, w, err.Error())
	}
	src := rewards.Source{Kind: rewards.SourceReferral, ID: &w.ID, Label: fmt.Sprintf("referral tier %d", w.Tier)}
	g, err := s.o.Billing.GrantRewardTx(ctx, tenantID, rw, src, func(ctx context.Context, q *db.Queries, g rewards.Granted) error {
		cur, err := q.GetReferralRewardForUpdate(ctx, id)
		if err != nil {
			return err
		}
		if cur.Status != RewardPending {
			return errGone
		}
		now := s.clock()
		if _, err := q.UpdateReferralReward(ctx, db.UpdateReferralRewardParams{ID: id, Status: RewardGranted, Granted: g.JSON(),
			Attempts: cur.Attempts + 1, LastError: "", GrantedAt: &now, RevokeReason: cur.RevokeReason}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "tenant.referral_reward", EntityType: "referral_reward", EntityID: &id, Tenant: &tenantID,
			Changes: map[string]any{"tier": cur.Tier, "kind": cur.Kind}})
	})
	switch {
	case errors.Is(err, errGone):
		return false, nil
	case errors.Is(err, rewards.ErrNotApplicable) || errors.Is(err, rewards.ErrInvalid):
		return false, s.failed(ctx, w, err.Error())
	case err != nil:
		_ = s.failed(ctx, w, err.Error())
		return false, err
	}
	s.mailRewarded(ctx, tenantID, int(w.Tier), rw, g)
	return true, nil
}

// failed records an attempt that did not grant w (it stays pending).
func (s *Service) failed(ctx context.Context, w db.ReferralReward, msg string) error {
	return s.tx(ctx, func(ctx context.Context, q *db.Queries) error {
		cur, err := q.GetReferralRewardForUpdate(ctx, w.ID)
		if err != nil || cur.Status != RewardPending {
			return err
		}
		_, err = q.UpdateReferralReward(ctx, db.UpdateReferralRewardParams{ID: w.ID, Status: cur.Status, Granted: cur.Granted, Attempts: cur.Attempts + 1,
			LastError: truncate(msg, 500), GrantedAt: cur.GrantedAt, RevokedAt: cur.RevokedAt, RevokeReason: cur.RevokeReason})
		return err
	})
}

func truncate(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}
