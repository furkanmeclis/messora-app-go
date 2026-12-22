package billing

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Discount and bonus codes (docs/BILLING.md "Discount and bonus codes").
//
// A discount code (percent or fixed) takes money off plan periods: the
// period proforma of a first purchase or of a returning company (entered
// with the plan choice), and the renewals that follow, for one period, N
// periods or for good. The discount is a line of its own in the prices'
// terms, so the tax, the proforma's total and what PayTR or a transfer pays all follow
// from the discounted net; it never leaves less than MinPayableCents to
// pay. Prorated upgrades, AI credit packs and top-ups get no discount.
//
// Life of a discount: reserved with the proforma it was entered on;
// active once that proforma is paid (a period used); every later period
// proforma of an eligible plan and cycle carries it and uses a period
// when it is paid; completed when its periods are used. A period whose
// plan or cycle the code does not cover gets no discount and uses no
// period. Voiding the proforma of a reserved discount (replaced, cancelled,
// expired, voided by an admin) releases it; a card refund does not (it
// does not undo what the payment delivered either); a platform admin may
// release any redemption, which frees its place in the limits and stops a
// discount on later periods.
//
// A bonus code grants a right at once through the rewards service and is
// completed on the spot; it may be redeemed next to a discount (only
// discounts do not stack).
//
// Limits never go over under parallel requests: redeeming locks the code
// row (SELECT … FOR UPDATE), so redemptions of one code count one after
// the other; promo_codes.redemption_count has a CHECK against
// max_redemptions and promo_redemptions a unique index for one live
// discount per company.

// Code kinds.
const (
	PromoPercent   = "percent"
	PromoFixed     = "fixed"
	PromoAICredits = rewards.AICredits
	// PromoMessageBalance is retired (rewards.MessageBalance): earlier
	// codes keep the kind, none is made or redeemed any more.
	PromoMessageBalance = rewards.MessageBalance
	PromoTrialDays      = rewards.TrialDays
	PromoFeature        = rewards.Feature
)

// Discount durations.
const (
	DurationOnce      = "once"
	DurationRepeating = "repeating"
	DurationForever   = "forever"
)

// Redemption statuses.
const (
	RedemptionReserved  = "reserved"
	RedemptionActive    = "active"
	RedemptionCompleted = "completed"
	RedemptionReleased  = "released"
)

// Error codes of codes.
const (
	CodeNotFound      = "CODE_NOT_FOUND"
	CodeInactive      = "CODE_INACTIVE"
	CodeNotStarted    = "CODE_NOT_STARTED"
	CodeExpired       = "CODE_EXPIRED"
	CodeLimitReached  = "CODE_LIMIT_REACHED"
	CodeAlreadyUsed   = "CODE_ALREADY_USED"
	CodeNotApplicable = "CODE_NOT_APPLICABLE"
	CodeNotStackable  = "CODE_NOT_STACKABLE"
)

// MinPayableCents is what a discounted period always leaves to pay (VAT
// excluded): a free period is a trial or an admin's extension, not a code.
const MinPayableCents = 100

// isDiscount reports a discount kind.
func isDiscount(kind string) bool { return kind == PromoPercent || kind == PromoFixed }

var codeRe = regexp.MustCompile(`^[A-Z0-9][A-Z0-9_-]{2,39}$`)

// NormalizeCode is a code as stored (upper-case, trimmed) and whether it
// can be one.
func NormalizeCode(s string) (string, bool) {
	c := strings.ToUpper(strings.TrimSpace(s))
	return c, codeRe.MatchString(c)
}

// DiscountCents is the discount of a code on a period's list price: percentBP basis points of it rounded half up, or amount; at
// most what leaves MinPayableCents to pay.
func DiscountCents(net int64, kind string, percentBP, amount int64) int64 {
	var d int64
	switch kind {
	case PromoPercent:
		d = roundHalfUp(ratOf(net*percentBP, 10_000))
	case PromoFixed:
		d = amount
	}
	return max(0, min(d, net-MinPayableCents))
}

// codePeriods is how many periods a discount code applies to (nil:
// forever).
func codePeriods(c db.PromoCode) *int64 {
	switch deref(c.Duration, "") {
	case DurationOnce:
		one := int64(1)
		return &one
	case DurationRepeating:
		return c.DurationPeriods
	}
	return nil
}

// Code states (api.PromoCodeState).
const (
	stateActive    = "active"
	stateInactive  = "inactive"
	stateScheduled = "scheduled"
	stateExpired   = "expired"
	stateExhausted = "exhausted"
)

// CodeState is whether c can be redeemed at now.
func CodeState(c db.PromoCode, batchActive bool, now time.Time) string {
	switch {
	case !c.Active || !batchActive:
		return stateInactive
	case c.EndsAt != nil && !now.Before(*c.EndsAt):
		return stateExpired
	case c.StartsAt != nil && now.Before(*c.StartsAt):
		return stateScheduled
	case c.MaxRedemptions != nil && c.RedemptionCount >= *c.MaxRedemptions:
		return stateExhausted
	}
	return stateActive
}

// codeErr is the error of a code's state.
func codeErr(state string) error {
	switch state {
	case stateInactive:
		return apperr.Conflict(CodeInactive, "This code is no longer valid.")
	case stateExpired:
		return apperr.Conflict(CodeExpired, "This code has expired.")
	case stateScheduled:
		return apperr.Conflict(CodeNotStarted, "This code is not valid yet.")
	case stateExhausted:
		return apperr.Conflict(CodeLimitReached, "This code has been used up.")
	}
	return nil
}

func errCodeNotFound() error {
	return &apperr.Error{Status: http.StatusNotFound, Code: CodeNotFound, Message: "There is no such code."}
}

func errNotApplicable(msg string) error { return apperr.Conflict(CodeNotApplicable, msg) }

// CodeCovers reports whether a discount code covers plan and cycle.
func CodeCovers(c db.PromoCode, plan, cycle string) bool {
	return (len(c.PlanKeys) == 0 || slices.Contains(c.PlanKeys, plan)) && (len(c.Cycles) == 0 || slices.Contains(c.Cycles, cycle))
}

// codeAmount is a code's dollar value in pr's currency: the TL value it
// was made with (codes of before the change to dollars), else the dollar
// value at the TL price rate to the kuruş.
func codeAmount(pr Prices, cents, kurus *int64) *int64 {
	if pr.Currency == TRY {
		if kurus != nil {
			return kurus
		}
		if cents != nil {
			v := pr.Exact(*cents)
			return &v
		}
	}
	return cents
}

// discountOn is the discount c gives a period of plan and cycle priced
// net in pr's currency, or why it gives none.
func discountOn(c db.PromoCode, plan, cycle string, net int64, pr Prices) (int64, error) {
	if !CodeCovers(c, plan, cycle) {
		return 0, errNotApplicable("This code is not valid for this plan or billing cycle.")
	}
	if m := codeAmount(pr, c.MinAmountCents, c.MinAmountKurus); m != nil && net < *m {
		return 0, errNotApplicable(fmt.Sprintf("This code needs a purchase of at least %s.", Money(*m, pr.Currency)))
	}
	d := DiscountCents(net, c.Kind, deref64(c.PercentBp), deref64(codeAmount(pr, c.AmountCents, c.AmountKurus)))
	if d <= 0 {
		return 0, errNotApplicable("This code takes nothing off this price.")
	}
	return d, nil
}

func deref64(p *int64) int64 {
	if p == nil {
		return 0
	}
	return *p
}

// discountLine is the proforma line of a discount (negative net).
func discountLine(c db.PromoCode, red db.PromoRedemption, amount int64) line {
	tr, en := "İndirim · "+c.Code+" kodu", "Discount · code "+c.Code
	if c.Kind == PromoPercent && c.PercentBp != nil {
		p := FormatRateBP(*c.PercentBp)
		tr, en = tr+" (%"+p+")", en+" ("+p+"%)"
	}
	if red.PeriodsTotal != nil && *red.PeriodsTotal > 1 {
		n := red.PeriodsUsed + 1
		tr += fmt.Sprintf(" · %d/%d. dönem", n, *red.PeriodsTotal)
		en += fmt.Sprintf(" · period %d of %d", n, *red.PeriodsTotal)
	}
	return line{Kind: lineDiscount, DescriptionTR: tr, DescriptionEN: en, Quantity: 1, UnitKurus: -amount, NetKurus: -amount}
}

// ── Looking a code up ──────────────────────────────────────────────────────

// findCode reads the code raw names and checks its state; lock takes the
// code's row lock (redeeming) and re-checks under it.
func (s *Service) findCode(ctx context.Context, q *db.Queries, raw string, lock bool) (db.PromoCode, error) {
	code, ok := NormalizeCode(raw)
	if !ok {
		return db.PromoCode{}, errCodeNotFound()
	}
	row, err := q.GetPromoCodeByCode(ctx, code)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.PromoCode{}, errCodeNotFound()
	}
	if err != nil {
		return db.PromoCode{}, err
	}
	c := promoOf(row)
	if lock {
		if c, err = q.LockPromoCode(ctx, c.ID); err != nil {
			return db.PromoCode{}, err
		}
	}
	if err := codeErr(CodeState(c, row.BatchActive, s.now())); err != nil {
		return db.PromoCode{}, err
	}
	return c, nil
}

func promoOf(r db.GetPromoCodeByCodeRow) db.PromoCode {
	return db.PromoCode{ID: r.ID, Code: r.Code, BatchID: r.BatchID, Kind: r.Kind, PercentBp: r.PercentBp, AmountCents: r.AmountCents, AmountKurus: r.AmountKurus, MinAmountKurus: r.MinAmountKurus,
		Credits: r.Credits, Days: r.Days, Feature: r.Feature, Duration: r.Duration, DurationPeriods: r.DurationPeriods, PlanKeys: r.PlanKeys,
		Cycles: r.Cycles, StartsAt: r.StartsAt, EndsAt: r.EndsAt, MaxRedemptions: r.MaxRedemptions, PerCompanyLimit: r.PerCompanyLimit,
		FirstPurchaseOnly: r.FirstPurchaseOnly, MinAmountCents: r.MinAmountCents, RedemptionCount: r.RedemptionCount, Active: r.Active,
		Note: r.Note, CreatedBy: r.CreatedBy, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
		ExtensionKey: r.ExtensionKey, ExtensionBenefit: r.ExtensionBenefit, ExtensionValue: r.ExtensionValue, ExtensionMonths: r.ExtensionMonths}
}

// checkCompany checks the company's own limits on c: how often it used
// it, a first purchase, one discount at a time.
func (s *Service) checkCompany(ctx context.Context, q *db.Queries, c db.PromoCode) error {
	n, err := q.CountTenantCodeRedemptions(ctx, c.ID)
	if err != nil {
		return err
	}
	if n >= c.PerCompanyLimit {
		return apperr.Conflict(CodeAlreadyUsed, "This workspace has already used this code.")
	}
	if c.FirstPurchaseOnly {
		paid, err := q.HasPaidSubscription(ctx)
		if err != nil {
			return err
		}
		if paid {
			return errNotApplicable("This code is for a first purchase only.")
		}
	}
	if isDiscount(c.Kind) {
		if _, err := q.GetLiveDiscount(ctx); err == nil {
			return apperr.Conflict(CodeNotStackable, "A discount is already in effect for this workspace; discounts do not combine.")
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
	}
	return nil
}

// record inserts a redemption of c and counts it on the code.
func (s *Service) record(ctx context.Context, q *db.Queries, c db.PromoCode, status string, actor *principal.Principal) (db.PromoRedemption, error) {
	var periods *int64
	if isDiscount(c.Kind) {
		periods = codePeriods(c)
	}
	red, err := q.InsertPromoRedemption(ctx, db.InsertPromoRedemptionParams{CodeID: c.ID, Code: c.Code, Kind: c.Kind, Status: status,
		PeriodsTotal: periods, Reward: []byte("{}"), RedeemedBy: actorID(actor)})
	if isOneDiscount(err) {
		return red, apperr.Conflict(CodeNotStackable, "A discount is already in effect for this workspace; discounts do not combine.")
	}
	if err != nil {
		return red, err
	}
	if _, err := q.AddPromoRedemptionCount(ctx, db.AddPromoRedemptionCountParams{ID: c.ID, Delta: 1}); err != nil {
		return red, err
	}
	return red, nil
}

func (s *Service) auditRedemption(ctx context.Context, q *db.Queries, action string, red db.PromoRedemption, ch map[string]any) error {
	tid := red.TenantID
	ch["code"], ch["kind"] = red.Code, red.Kind
	if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing." + action, EntityType: "promo_redemption", EntityID: &red.ID, Changes: ch}); err != nil {
		return err
	}
	return audit.Record(ctx, q, audit.Entry{Action: "tenant." + action, EntityType: "promo_redemption", EntityID: &red.ID, Tenant: &tid, Changes: ch})
}

// ── Discounts on proformas ─────────────────────────────────────────────────

// reserveDiscount checks code raw for a period of plan and cycle priced
// net and reserves it for the proforma about to be issued.
func (s *Service) reserveDiscount(ctx context.Context, q *db.Queries, actor *principal.Principal, raw, plan, cycle string, net int64, pr Prices) (*codeUse, error) {
	c, err := s.findCode(ctx, q, raw, true)
	if err != nil {
		return nil, err
	}
	if !isDiscount(c.Kind) {
		return nil, errNotApplicable("This is a bonus code: redeem it under Billing → Redeem a code.")
	}
	if err := s.checkCompany(ctx, q, c); err != nil {
		return nil, err
	}
	if _, err := discountOn(c, plan, cycle, net, pr); err != nil {
		return nil, err
	}
	red, err := s.record(ctx, q, c, RedemptionReserved, actor)
	if err != nil {
		return nil, err
	}
	if err := s.auditRedemption(ctx, q, "code_reserve", red, map[string]any{"plan": plan, "billing_cycle": cycle}); err != nil {
		return nil, err
	}
	return &codeUse{code: c, red: red}, nil
}

// codeUse is a discount a proforma is issued with.
type codeUse struct {
	code db.PromoCode
	red  db.PromoRedemption
}

// discountDraft applies a discount to a period proforma about to be
// issued: d.promo (just reserved), else the company's active discount
// while it has periods left and covers the plan and cycle.
func (s *Service) discountDraft(ctx context.Context, q *db.Queries, d *draft) error {
	if d.kind != KindSubscription || d.planKey == nil || d.cycle == nil {
		return nil
	}
	use := d.promo
	if use == nil {
		red, err := q.GetLiveDiscount(ctx)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if red.Status != RedemptionActive || (red.PeriodsTotal != nil && red.PeriodsUsed >= *red.PeriodsTotal) {
			return nil
		}
		c, err := q.GetPromoCode(ctx, red.CodeID)
		if err != nil {
			return err
		}
		use = &codeUse{code: c, red: red}
	}
	amount, err := discountOn(use.code, *d.planKey, *d.cycle, d.net-d.extensions, d.prices)
	if err != nil {
		if d.promo != nil {
			return err
		}
		return nil // this period is not covered: no discount, no period used
	}
	d.lines = append(d.lines, discountLine(use.code, use.red, amount))
	d.net -= amount
	d.discount, d.redemption = amount, &use.red.ID
	return nil
}

// inCurrency is f's discount when f is in currency, else 0.
func inCurrency(f db.Proforma, currency string) int64 {
	if f.Currency != currency {
		return 0
	}
	return f.DiscountKurus
}

// discountPaid counts a paid period proforma's discount on its
// redemption.
func (s *Service) discountPaid(ctx context.Context, q *db.Queries, f db.Proforma) error {
	if f.PromoRedemptionID == nil || f.DiscountKurus <= 0 {
		return nil
	}
	red, err := q.GetPromoRedemptionForUpdate(ctx, *f.PromoRedemptionID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	status := red.Status
	used := red.PeriodsUsed + 1
	if status == RedemptionReserved || status == RedemptionActive {
		status = RedemptionActive
		if red.PeriodsTotal != nil && used >= *red.PeriodsTotal {
			status = RedemptionCompleted
		}
	}
	red, err = q.UpdatePromoRedemption(ctx, db.UpdatePromoRedemptionParams{ID: red.ID, Status: status, PeriodsUsed: used,
		DiscountKurus: red.DiscountKurus + inCurrency(f, TRY), DiscountCents: red.DiscountCents + inCurrency(f, USD), Reward: red.Reward, ReleasedAt: red.ReleasedAt, ReleaseReason: red.ReleaseReason})
	if err != nil {
		return err
	}
	return s.auditRedemption(ctx, q, "code_period", red, map[string]any{"proforma": f.Number, "discount": FormatKurus(f.DiscountKurus), "currency": f.Currency,
		"periods_used": used, "status": status})
}

// voidProforma voids an unpaid proforma and releases the discount reserved
// with it.
func (s *Service) voidProforma(ctx context.Context, q *db.Queries, id uuid.UUID, reason string) (db.Proforma, error) {
	f, err := q.VoidProforma(ctx, db.VoidProformaParams{ID: id, Reason: reason})
	if err != nil || f.PromoRedemptionID == nil {
		return f, err
	}
	red, err := q.GetPromoRedemptionForUpdate(ctx, *f.PromoRedemptionID)
	if errors.Is(err, pgx.ErrNoRows) {
		return f, nil
	}
	if err != nil {
		return f, err
	}
	if red.Status == RedemptionReserved && red.ProformaID != nil && *red.ProformaID == f.ID {
		if _, err := s.release(ctx, q, red, "proforma "+f.Number+" voided: "+truncate(reason, 400)); err != nil {
			return f, err
		}
	}
	return f, nil
}

// release frees a redemption's place in the code's limits.
func (s *Service) release(ctx context.Context, q *db.Queries, red db.PromoRedemption, reason string) (db.PromoRedemption, error) {
	if red.Status == RedemptionReleased {
		return red, nil
	}
	now := s.now()
	out, err := q.UpdatePromoRedemption(ctx, db.UpdatePromoRedemptionParams{ID: red.ID, Status: RedemptionReleased, PeriodsUsed: red.PeriodsUsed,
		DiscountKurus: red.DiscountKurus, DiscountCents: red.DiscountCents, Reward: red.Reward, ReleasedAt: &now, ReleaseReason: truncate(reason, 500)})
	if err != nil {
		return out, err
	}
	if _, err := q.LockPromoCode(ctx, red.CodeID); err != nil {
		return out, err
	}
	if _, err := q.AddPromoRedemptionCount(ctx, db.AddPromoRedemptionCountParams{ID: red.CodeID, Delta: -1}); err != nil {
		return out, err
	}
	return out, s.auditRedemption(ctx, q, "code_release", out, map[string]any{"reason": reason})
}

// ── Rewards ────────────────────────────────────────────────────────────────

// rewardsFor is the rewards service inside a billing transaction (its
// trial changes report to fx).
func (s *Service) rewardsFor(fx *effects) *rewards.Service {
	r := rewards.New(rewards.Options{Credits: s.o.Credits, Trial: trialAdapter{s: s, fx: fx},
		Period: periodAdapter{s: s, fx: fx},
		CreditValidityMonths: func(ctx context.Context) int {
			_, pricing, err := s.settings(ctx)
			if err != nil || pricing.API.AiCreditValidityMonths < 1 {
				return 12
			}
			return pricing.API.AiCreditValidityMonths
		}})
	r.SetClock(s.now)
	return r
}

// GrantReward gives tenant id a reward in a transaction of its own (the
// referral programme's entry point; codes grant inside their redemption's
// transaction).
func (s *Service) GrantReward(ctx context.Context, id uuid.UUID, r rewards.Reward, src rewards.Source) (rewards.Granted, error) {
	var out rewards.Granted
	err := s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, fx *effects) error {
		sub, err := s.lockForReward(ctx, q, r)
		if err != nil {
			return err
		}
		out, err = s.rewardsFor(fx).Grant(ctx, q, id, r, src)
		if err != nil {
			return err
		}
		if out.PlanChanged {
			fx.invalidate = append(fx.invalidate, id)
		}
		s.afterReward(ctx, q, sub, id, fx, src.Label)
		ch := map[string]any{"kind": r.Kind, "source": src.Kind, "label": src.Label}
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.reward", EntityType: "tenant", EntityID: &id, Changes: ch}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "tenant.reward", EntityType: "tenant", EntityID: &id, Tenant: &id, Changes: ch})
	})
	return out, err
}

// lockForReward takes the subscription's lock before an extension reward
// is granted, so the billing job cannot issue the renewal meanwhile (nil:
// another kind, nothing to lock).
func (s *Service) lockForReward(ctx context.Context, q *db.Queries, r rewards.Reward) (*db.Subscription, error) {
	if r.Kind != rewards.Extension {
		return nil, nil
	}
	sub, err := s.ensure(ctx, q)
	if err != nil {
		return nil, err
	}
	return &sub, nil
}

// afterReward re-issues the open, unpaid renewal once an extension reward
// is granted (sub from lockForReward; nil: nothing to do): a free right
// takes the extension's line off, a discount applies to it at once.
func (s *Service) afterReward(ctx context.Context, q *db.Queries, sub *db.Subscription, id uuid.UUID, fx *effects, label string) {
	if sub != nil {
		s.reissueRenewalOrLog(ctx, q, sub, id, fx, "extension reward "+label)
	}
}

type trialAdapter struct {
	s  *Service
	fx *effects
}

// trialState reads what decides a trial extension.
func trialState(ctx context.Context, q *db.Queries, id uuid.UUID) (db.Tenant, *db.Subscription, error) {
	t, err := q.GetTenantForUpdate(ctx, id)
	if err != nil {
		return t, nil, err
	}
	sub, err := q.GetSubscriptionForUpdate(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return t, nil, nil
	}
	if err != nil {
		return t, nil, err
	}
	return t, &sub, nil
}

// endedTrial reports a trial that ended without any paid period.
func endedTrial(t db.Tenant, sub *db.Subscription) bool {
	return t.SubscriptionStatus == StatusReadOnly && (sub == nil || (sub.PeriodEnd == nil && sub.StatusReason == "trial_ended"))
}

// CanExtendTrial implements rewards.Trial.
func (a trialAdapter) CanExtendTrial(ctx context.Context, q *db.Queries, id uuid.UUID) (bool, error) {
	t, sub, err := trialState(ctx, q, id)
	if err != nil {
		return false, err
	}
	return t.SubscriptionStatus == StatusTrial || endedTrial(t, sub), nil
}

// ExtendTrial implements rewards.Trial.
func (a trialAdapter) ExtendTrial(ctx context.Context, q *db.Queries, id uuid.UUID, days int, reason string) (time.Time, error) {
	t, sub, err := trialState(ctx, q, id)
	if err != nil {
		return time.Time{}, err
	}
	now := a.s.now()
	var end time.Time
	switch {
	case t.SubscriptionStatus == StatusTrial:
		base := now
		if t.TrialEndsAt != nil && t.TrialEndsAt.After(now) {
			base = *t.TrialEndsAt
		}
		end = base.AddDate(0, 0, days)
	case endedTrial(t, sub):
		end = now.AddDate(0, 0, days)
		if sub != nil {
			sub.ReadOnlySince, sub.StatusReason = nil, ""
			if err := a.s.save(ctx, q, sub); err != nil {
				return time.Time{}, err
			}
		}
		if err := a.s.setStatus(ctx, q, id, t.SubscriptionStatus, StatusTrial, reason, a.fx); err != nil {
			return time.Time{}, err
		}
	default:
		return time.Time{}, rewards.ErrNotApplicable
	}
	if _, err := q.SetTenantTrialEnd(ctx, db.SetTenantTrialEndParams{ID: id, TrialEndsAt: &end}); err != nil {
		return time.Time{}, err
	}
	a.fx.invalidate = append(a.fx.invalidate, id)
	return end, nil
}

// rewardOf is the reward of a bonus code.
func rewardOf(c db.PromoCode) rewards.Reward {
	if c.Kind == PromoExtension {
		return benefitReward(c.ExtensionKey, c.ExtensionBenefit, c.ExtensionValue, c.ExtensionMonths)
	}
	r := rewards.Reward{Kind: c.Kind, Credits: deref64(c.Credits), Days: int(deref64(c.Days))}
	if c.Feature != nil {
		r.Feature = entitlements.Feature(*c.Feature)
	}
	return r
}

func rewardErr(err error) error {
	if errors.Is(err, rewards.ErrRetired) {
		return apperr.Conflict(CodeInactive, "This code is no longer valid.")
	}
	if errors.Is(err, rewards.ErrNotApplicable) {
		msg := "This code cannot be used by this workspace now."
		if strings.Contains(err.Error(), "trial") {
			msg = "This code extends a trial; this workspace is not in a trial."
		}
		return errNotApplicable(msg)
	}
	if errors.Is(err, rewards.ErrInvalid) {
		return errNotApplicable("This code cannot be used: " + err.Error())
	}
	return err
}

// ── Workspace: preview, redeem, list ───────────────────────────────────────

// Preview checks a code for the context tenant without using it and
// quotes each listed plan.
func (s *Service) Preview(ctx context.Context, req api.PromoCodePreviewRequest) (api.PromoCodePreview, error) {
	id := tenant.ID(ctx)
	var out api.PromoCodePreview
	err := s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, fx *effects) error {
		c, err := s.findCode(ctx, q, req.Code, false)
		if err != nil {
			return err
		}
		if err := s.checkCompany(ctx, q, c); err != nil {
			return err
		}
		_, pricing, err := s.settings(ctx)
		if err != nil {
			return err
		}
		pr, rated, err := s.viewPrices(ctx, q, pricing)
		if err != nil {
			return err
		}
		out = previewOf(c, pr)
		if !isDiscount(c.Kind) {
			return rewardErr(s.rewardsFor(fx).Check(ctx, q, id, rewardOf(c)))
		}
		cycle := CycleMonthly
		if req.BillingCycle != nil {
			cycle = string(*req.BillingCycle)
		}
		if req.Plans == nil || !rated {
			return nil
		}
		tax, err := buyerTax(ctx, q, pricing, s.now())
		if err != nil {
			return err
		}
		for _, pl := range *req.Plans {
			p, err := q.GetPlan(ctx, pl.PlanKey)
			if errors.Is(err, pgx.ErrNoRows) {
				continue
			}
			if err != nil {
				return err
			}
			tier, err := chooseTier(p, pl.ContactTier, nil, nil)
			if err != nil {
				return err
			}
			pp, tp, ok := TermsPriceIn(pr, p, tier, cycle, nil)
			if !ok || pp <= 0 || p.CustomPricing {
				continue
			}
			price := pp + tp
			qt := api.PromoQuote{PlanKey: p.Key, ContactTier: tierKey(tier), BillingCycle: api.BillingCycle(cycle), Price: FormatKurus(price),
				Discount: FormatKurus(0)}
			d, derr := discountOn(c, p.Key, cycle, price, pr)
			if derr != nil {
				code := CodeNotApplicable
				qt.Reason = &code
				d = 0
			}
			tot := Taxed(price-d, tax.RateBP, tax.Included)
			qt.Applicable, qt.Discount, qt.Net, qt.Vat, qt.Total = derr == nil, FormatKurus(d), FormatKurus(tot.Net), FormatKurus(tot.VAT), FormatKurus(tot.Total)
			out.Quotes = append(out.Quotes, qt)
		}
		return nil
	})
	if err != nil {
		return api.PromoCodePreview{}, err
	}
	return out, nil
}

func previewOf(c db.PromoCode, pr Prices) api.PromoCodePreview {
	amount := c.AmountCents
	if pr.Currency == TRY && !pr.Rate.IsZero() {
		amount = codeAmount(pr, c.AmountCents, c.AmountKurus)
	}
	return api.PromoCodePreview{Code: c.Code, Kind: api.PromoCodeKind(c.Kind), Percent: percentPtr(c.PercentBp), Amount: amountPtr(amount),
		Currency: api.BillingCurrency(pr.Currency),
		Credits:  c.Credits, Days: intPtr(c.Days), Feature: c.Feature, Duration: durationPtr(c.Duration), DurationPeriods: intPtr(c.DurationPeriods),
		ExtensionBenefit: benefitToAPI(c.ExtensionKey, c.ExtensionBenefit, c.ExtensionValue, c.ExtensionMonths),
		Quotes:           []api.PromoQuote{}}
}

func percentPtr(bp *int64) *string {
	if bp == nil {
		return nil
	}
	v := FormatRateBP(*bp)
	return &v
}

func intPtr(v *int64) *int {
	if v == nil {
		return nil
	}
	i := int(*v)
	return &i
}

func durationPtr(d *string) *api.PromoDuration {
	if d == nil {
		return nil
	}
	v := api.PromoDuration(*d)
	return &v
}

// Redeem uses a code for the context tenant: a bonus code grants its
// right; a discount code during a paid period applies to the renewals.
func (s *Service) Redeem(ctx context.Context, actor *principal.Principal, raw string) (api.PromoRedemption, error) {
	id := tenant.ID(ctx)
	var red db.PromoRedemption
	var c db.PromoCode
	err := s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, fx *effects) error {
		var err error
		if c, err = s.findCode(ctx, q, raw, true); err != nil {
			return err
		}
		if err := s.checkCompany(ctx, q, c); err != nil {
			return err
		}
		if isDiscount(c.Kind) {
			red, err = s.redeemForRenewals(ctx, q, actor, id, c, fx)
			return err
		}
		rw := s.rewardsFor(fx)
		r := rewardOf(c)
		sub, err := s.lockForReward(ctx, q, r)
		if err != nil {
			return err
		}
		if err := rewardErr(rw.Check(ctx, q, id, r)); err != nil {
			return err
		}
		if red, err = s.record(ctx, q, c, RedemptionCompleted, actor); err != nil {
			return err
		}
		g, err := rw.Grant(ctx, q, id, r, rewards.Source{Kind: rewards.SourcePromoCode, ID: &red.ID, Label: "code " + c.Code, By: actorID(actor)})
		if err != nil {
			return rewardErr(err)
		}
		if g.PlanChanged {
			fx.invalidate = append(fx.invalidate, id)
		}
		s.afterReward(ctx, q, sub, id, fx, "code "+c.Code)
		if red, err = q.UpdatePromoRedemption(ctx, db.UpdatePromoRedemptionParams{ID: red.ID, Status: red.Status, PeriodsUsed: red.PeriodsUsed,
			DiscountKurus: red.DiscountKurus, DiscountCents: red.DiscountCents, Reward: g.JSON(), ReleasedAt: red.ReleasedAt, ReleaseReason: red.ReleaseReason}); err != nil {
			return err
		}
		var ch map[string]any
		_ = json.Unmarshal(red.Reward, &ch)
		if ch == nil {
			ch = map[string]any{}
		}
		return s.auditRedemption(ctx, q, "code_redeem", red, ch)
	})
	if err != nil {
		return api.PromoRedemption{}, err
	}
	return redemptionToAPI(red, c), nil
}

// redeemForRenewals attaches a discount code to a paying company's next
// renewals (an unpaid renewal is issued again with it).
func (s *Service) redeemForRenewals(ctx context.Context, q *db.Queries, actor *principal.Principal, id uuid.UUID, c db.PromoCode,
	fx *effects) (db.PromoRedemption, error) {
	sub, err := s.ensure(ctx, q)
	if err != nil {
		return db.PromoRedemption{}, err
	}
	t, err := q.GetTenantForUpdate(ctx, id)
	if err != nil {
		return db.PromoRedemption{}, err
	}
	now := s.now()
	if sub.PeriodEnd == nil || !now.Before(*sub.PeriodEnd) || (t.SubscriptionStatus != StatusActive && t.SubscriptionStatus != StatusPastDue) {
		return db.PromoRedemption{}, errNotApplicable("Choose a plan under Billing and enter the discount code there.")
	}
	pr, err := s.buyerPrices(ctx, q)
	if err != nil {
		return db.PromoRedemption{}, err
	}
	tm, err := s.renewalTerms(ctx, q, pr, sub, t)
	if err != nil {
		return db.PromoRedemption{}, err
	}
	if !tm.priced {
		return db.PromoRedemption{}, errNotApplicable("This workspace's plan has no list price; a code cannot apply to it.")
	}
	if _, err := discountOn(c, tm.plan.Key, tm.cycle, tm.price(), pr); err != nil {
		return db.PromoRedemption{}, err
	}
	red, err := s.record(ctx, q, c, RedemptionActive, actor)
	if err != nil {
		return red, err
	}
	if err := s.auditRedemption(ctx, q, "code_redeem", red, map[string]any{"applies_to": "renewals"}); err != nil {
		return red, err
	}
	// An unpaid renewal is issued again with the discount.
	if renewal, err := q.GetRenewalProforma(ctx, sub.PeriodEnd); err == nil && renewal.Status == "open" && renewal.PaidKurus == 0 {
		if err := s.reissueRenewal(ctx, q, &sub, t, renewal, fx); err != nil {
			return red, err
		}
	} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return red, err
	}
	return red, nil
}

// Codes lists the context tenant's redemptions.
func (s *Service) Codes(ctx context.Context) ([]api.PromoRedemption, error) {
	id := tenant.ID(ctx)
	var out []api.PromoRedemption
	err := s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, _ *effects) error {
		rows, err := q.ListTenantPromoRedemptions(ctx, 200)
		if err != nil {
			return err
		}
		out = make([]api.PromoRedemption, len(rows))
		for i, r := range rows {
			out[i] = redemptionToAPI(db.PromoRedemption{ID: r.ID, TenantID: r.TenantID, CodeID: r.CodeID, Code: r.Code, Kind: r.Kind, Status: r.Status,
				PeriodsTotal: r.PeriodsTotal, PeriodsUsed: r.PeriodsUsed, DiscountKurus: r.DiscountKurus, DiscountCents: r.DiscountCents, ProformaID: r.ProformaID, Reward: r.Reward,
				RedeemedBy: r.RedeemedBy, ReleasedAt: r.ReleasedAt, ReleaseReason: r.ReleaseReason, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt},
				db.PromoCode{Kind: r.Kind, PercentBp: r.PercentBp, AmountCents: r.AmountCents, Credits: r.Credits, Days: r.Days, Feature: r.Feature,
					Duration: r.Duration, ExtensionKey: r.ExtensionKey, ExtensionBenefit: r.ExtensionBenefit, ExtensionValue: r.ExtensionValue,
					ExtensionMonths: r.ExtensionMonths})
		}
		return nil
	})
	return out, err
}

// GrantedBalance is the message balance a reward gave before the kind was
// retired, and its currency (always lira: the balance was retired before
// the change to dollars).
func GrantedBalance(g rewards.Granted) (*api.Amount, *api.BillingCurrency) {
	amount, cur := g.BalanceKurus, api.BillingCurrencyTRY
	if amount <= 0 {
		return nil, nil
	}
	return amountPtr(&amount), &cur
}

func redemptionToAPI(r db.PromoRedemption, c db.PromoCode) api.PromoRedemption {
	out := api.PromoRedemption{Id: r.ID, Code: r.Code, Kind: api.PromoCodeKind(r.Kind), Status: api.PromoRedemptionStatus(r.Status),
		Percent: percentPtr(c.PercentBp), Amount: amountPtr(c.AmountCents), Credits: c.Credits, Days: intPtr(c.Days), Feature: c.Feature,
		Duration: durationPtr(c.Duration), PeriodsTotal: r.PeriodsTotal, PeriodsUsed: r.PeriodsUsed, DiscountTotal: FormatKurus(r.DiscountCents),
		DiscountTotalTry: FormatKurus(r.DiscountKurus),
		ProformaId:       r.ProformaID, CreatedAt: r.CreatedAt, ReleasedAt: r.ReleasedAt, ReleaseReason: r.ReleaseReason,
		ExtensionBenefit: benefitToAPI(c.ExtensionKey, c.ExtensionBenefit, c.ExtensionValue, c.ExtensionMonths)}
	var g rewards.Granted
	if json.Unmarshal(r.Reward, &g) == nil {
		if g.Credits > 0 {
			out.Reward.Credits, out.Reward.CreditsExpireAt = &g.Credits, g.CreditsExpireAt
		}
		out.Reward.Balance, out.Reward.BalanceCurrency = GrantedBalance(g)
		out.Reward.TrialEndsAt = g.TrialEndsAt
		if g.Feature != "" {
			out.Reward.Feature, out.Reward.FeatureExpiresAt = &g.Feature, g.FeatureExpiresAt
		}
		if g.Extension != "" {
			b := api.PromoRewardExtensionBenefit(g.ExtensionBenefit)
			out.Reward.Extension, out.Reward.ExtensionBenefit, out.Reward.ExtensionEndsAt = &g.Extension, &b, g.ExtensionEndsAt
		}
	}
	return out
}

// ── Codes for batches ──────────────────────────────────────────────────────

// batchAlphabet has no 0/O, 1/I/L or U: codes are read aloud and typed.
const batchAlphabet = "23456789ABCDEFGHJKMNPQRSTVWXYZ"

// BatchCode is a random code PREFIX-XXXXXXXX.
func BatchCode(prefix string) (string, error) {
	b := make([]byte, 8)
	n := big.NewInt(int64(len(batchAlphabet)))
	for i := range b {
		k, err := rand.Int(rand.Reader, n)
		if err != nil {
			return "", err
		}
		b[i] = batchAlphabet[k.Int64()]
	}
	return strings.ToUpper(prefix) + "-" + string(b), nil
}
