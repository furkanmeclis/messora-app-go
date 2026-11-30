package referrals

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Codes ──────────────────────────────────────────────────────────────────

// ensureCode returns tenant id's code, creating it the first time.
func ensureCode(ctx context.Context, q *db.Queries, id uuid.UUID) (db.ReferralCode, error) {
	for range 8 {
		c, err := q.GetReferralCode(ctx, id)
		if err == nil {
			return c, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return c, err
		}
		code, err := NewCode()
		if err != nil {
			return c, err
		}
		// A taken code (or a code another request just created) inserts
		// nothing: read again or try another.
		if _, err := q.InsertReferralCode(ctx, db.InsertReferralCodeParams{TenantID: id, Code: code}); err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return c, err
		}
	}
	return db.ReferralCode{}, errors.New("referrals: could not assign a code")
}

// working is the inviting company of code raw when it invites now.
func working(ctx context.Context, q *db.Queries, raw string) (db.GetReferralCodeByCodeRow, bool, error) {
	code, ok := NormalizeCode(raw)
	if !ok {
		return db.GetReferralCodeByCodeRow{}, false, nil
	}
	c, err := q.GetReferralCodeByCode(ctx, code)
	if errors.Is(err, pgx.ErrNoRows) {
		return c, false, nil
	}
	if err != nil {
		return c, false, err
	}
	return c, c.Active && c.TenantStatus == "active", nil
}

// ── The sign-up ────────────────────────────────────────────────────────────

// Signup implements identity.Options.Referral: a sign-up with code in.Code
// becomes a referral of the code's company. q is the sign-up's platform
// transaction (scoped to the new company); nothing here changes that
// scope. A code that does not work is ignored.
func (s *Service) Signup(ctx context.Context, q *db.Queries, in identity.ReferralSignup) (func(context.Context), error) {
	st, err := settingsWith(ctx, q)
	if err != nil || !st.Enabled {
		return nil, err
	}
	c, ok, err := working(ctx, q, in.Code)
	if err != nil || !ok || c.TenantID == in.TenantID {
		return nil, err
	}
	now := s.clock()
	window := now.AddDate(0, 0, -st.IpWindowDays)
	members, err := q.ListTenantMemberEmails(ctx, c.TenantID)
	if err != nil {
		return nil, err
	}
	facts := SignupFacts{Email: in.Email, Members: members, Threshold: st.DailySignupThreshold}
	var ip = &in.IP
	if !in.IP.IsValid() {
		ip = nil
	}
	if ip != nil {
		n, err := q.CountTenantSessionsFromIP(ctx, db.CountTenantSessionsFromIPParams{TenantID: c.TenantID, Ip: ip, Since: window})
		if err != nil {
			return nil, err
		}
		facts.SessionIP = n > 0
		if n, err = q.CountReferralsFromIP(ctx, db.CountReferralsFromIPParams{TenantID: c.TenantID, Ip: ip, Since: window}); err != nil {
			return nil, err
		}
		facts.RepeatIP = n > 0
	}
	recent, err := q.CountReferralsSince(ctx, db.CountReferralsSinceParams{TenantID: c.TenantID, Since: now.Add(-24 * time.Hour)})
	if err != nil {
		return nil, err
	}
	facts.RecentSignups = int(recent)
	flags := SignupFlags(facts)
	status, reason, trial := StatusSignedUp, "", 0
	if Blocked(flags) {
		status, reason = StatusRejected, "Blocked at sign-up: "+strings.Join(flags, ", ")
	} else {
		trial = st.RefereeTrialDays
	}
	if flags == nil {
		flags = []string{}
	}
	r, err := q.InsertReferral(ctx, db.InsertReferralParams{TenantID: c.TenantID, RefereeTenantID: in.TenantID, Code: c.Code, Status: status,
		Flags: flags, Reason: reason, SignupIp: ip, EmailDomain: EmailDomain(in.Email), RefereeTrialDays: int64(trial)})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	// The invited company's advantage: extra trial days.
	if trial > 0 {
		t, err := q.GetTenant(ctx, in.TenantID)
		if err != nil {
			return nil, err
		}
		if t.SubscriptionStatus == "trial" && t.TrialEndsAt != nil {
			end := t.TrialEndsAt.AddDate(0, 0, trial)
			if _, err := q.SetTenantTrialEnd(ctx, db.SetTenantTrialEndParams{ID: in.TenantID, TrialEndsAt: &end}); err != nil {
				return nil, err
			}
		}
	}
	referrer := c.TenantID
	if err := audit.Record(ctx, q, audit.Entry{Action: "tenant.referral_signup", EntityType: "referral", EntityID: &r.ID, Tenant: &referrer,
		Changes: map[string]any{"code": c.Code, "referee": in.TenantID, "status": status, "flags": flags, "trial_days": trial}}); err != nil {
		return nil, err
	}
	if status == StatusRejected {
		return nil, nil
	}
	name := ""
	if t, err := q.GetTenant(ctx, in.TenantID); err == nil {
		name = t.Name
	}
	hold := st.HoldDays
	return func(ctx context.Context) { s.mailJoined(ctx, referrer, MaskName(name), hold) }, nil
}

// signupLimit is the budget of the public invitation lookup per address.
var signupLimit = ratelimit.PerMinute(30)

// Invite tells the sign-up page what code gives a new company; it never
// names the inviting company.
func (s *Service) Invite(ctx context.Context, raw string) (api.SignupInvite, error) {
	if ip := principal.Meta(ctx).IP; ip.IsValid() && s.o.Limiter != nil {
		res, err := s.o.Limiter.Allow(ctx, "referral_invite:ip:"+ip.String(), signupLimit)
		if err != nil {
			return api.SignupInvite{}, err
		}
		if !res.Allowed {
			return api.SignupInvite{}, errRateLimited(res.RetryAfter)
		}
	}
	out := api.SignupInvite{}
	c := pctx(ctx)
	st, err := settingsWith(c, s.q)
	if err != nil || !st.Enabled {
		return out, err
	}
	_, ok, err := working(c, s.q, raw)
	if err != nil || !ok {
		return out, err
	}
	out.Valid, out.TrialDays, out.Discount = true, st.RefereeTrialDays, discountOf(c, s.q, st, s.clock())
	return out, nil
}
