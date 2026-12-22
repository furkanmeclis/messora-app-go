package billing

import (
	"context"
	"errors"
	"fmt"
	"regexp"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Extension benefits (docs/BILLING.md "Extensions"): a code of kind
// extension or a referral reward gives an extension free (a right of
// source promo or referral) or a discount on its proforma lines
// (tenant_extension_discounts), for some months or for good.

// PromoExtension is the code kind that carries an extension benefit (a
// bonus code: redeemed under Billing → Redeem a code).
const PromoExtension = rewards.Extension

var extKeyPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,39}$`)

// extBenefit is a validated extension benefit: value is basis points
// (percent) or US cents (amount), nil for free; months nil is for good.
type extBenefit struct {
	key, benefit  string
	value, months *int64
}

// extensionBenefitOf validates an API extension benefit.
func extensionBenefitOf(b *api.ExtensionBenefit) (extBenefit, error) {
	const f = "rules.extension_benefit"
	if b == nil {
		return extBenefit{}, apperr.Validation(f, "Choose the extension and what the code gives.")
	}
	out := extBenefit{key: b.Extension, benefit: string(b.Benefit)}
	if !extKeyPattern.MatchString(b.Extension) {
		return out, apperr.Validation(f+".extension", "Choose an extension.")
	}
	if b.Months != nil {
		if *b.Months < 1 || *b.Months > rewards.MaxExtensionMonths {
			return out, apperr.Validation(f+".months", fmt.Sprintf("Between 1 and %d months, or empty for good.", rewards.MaxExtensionMonths))
		}
		out.months = i64(*b.Months)
	}
	switch out.benefit {
	case rewards.BenefitFree:
		if b.Percent != nil || b.Amount != nil {
			return out, apperr.Validation(f, "A free extension has no percentage or amount.")
		}
	case rewards.BenefitPercent:
		if b.Percent == nil {
			return out, apperr.Validation(f+".percent", "Enter the percentage.")
		}
		bp, err := ParseRateBP(*b.Percent)
		if err != nil || bp <= 0 {
			return out, apperr.Validation(f+".percent", "A percentage between 0.01 and 100.")
		}
		out.value = &bp
	case rewards.BenefitAmount:
		if b.Amount == nil {
			return out, apperr.Validation(f+".amount", "Enter the amount in dollars.")
		}
		k, err := ParseKurus(*b.Amount)
		if err != nil || k <= 0 || k > maxCodeAmountKurus {
			return out, apperr.Validation(f+".amount", "Enter a dollar amount above zero.")
		}
		out.value = &k
	default:
		return out, apperr.Validation(f+".benefit", "Choose free, a percentage or an amount.")
	}
	return out, nil
}

// checkExtensionKnown refuses a benefit for an extension Messora does not
// have.
func checkExtensionKnown(ctx context.Context, q *db.Queries, key string) error {
	known, err := q.ExtensionKnown(ctx, key)
	if err != nil {
		return err
	}
	if !known {
		return apperr.Validation("rules.extension_benefit.extension", fmt.Sprintf("There is no extension %q.", key))
	}
	return nil
}

// benefitReward is the reward of an extension benefit.
func benefitReward(key, benefit *string, value, months *int64) rewards.Reward {
	r := rewards.Reward{Kind: rewards.Extension, Value: deref64(value), Months: int(deref64(months))}
	if key != nil {
		r.Extension = *key
	}
	if benefit != nil {
		r.Benefit = *benefit
	}
	return r
}

// benefitToAPI renders a stored extension benefit (nil without one).
func benefitToAPI(key, benefit *string, value, months *int64) *api.ExtensionBenefit {
	if key == nil || benefit == nil {
		return nil
	}
	out := &api.ExtensionBenefit{Extension: *key, Benefit: api.ExtensionBenefitBenefit(*benefit), Months: intPtr(months)}
	switch *benefit {
	case rewards.BenefitPercent:
		out.Percent = percentPtr(value)
	case rewards.BenefitAmount:
		out.Amount = amountPtr(value)
	}
	return out
}

// RewardBenefitToAPI renders an extension reward (referral tiers).
func RewardBenefitToAPI(r rewards.Reward) *api.ExtensionBenefit {
	if r.Kind != rewards.Extension {
		return nil
	}
	var value, months *int64
	if r.Value != 0 {
		value = &r.Value
	}
	if r.Months != 0 {
		m := int64(r.Months)
		months = &m
	}
	return benefitToAPI(&r.Extension, &r.Benefit, value, months)
}

// RewardOfBenefit validates an API extension benefit into a reward
// (referral tiers).
func RewardOfBenefit(b *api.ExtensionBenefit) (rewards.Reward, error) {
	e, err := extensionBenefitOf(b)
	if err != nil {
		return rewards.Reward{}, err
	}
	return benefitReward(&e.key, &e.benefit, e.value, e.months), nil
}

// discountedLine takes discount d off an extension line l: a percentage
// of it, or d's dollar amount in the company's currency, never below
// MinPayableCents; the descriptions say how much.
func discountedLine(l line, d db.TenantExtensionDiscount, pr Prices) line {
	var off int64
	var mark string
	switch {
	case d.PercentBp != nil:
		off = DiscountCents(l.NetKurus, PromoPercent, *d.PercentBp, 0)
		mark = " (−" + FormatRateBP(*d.PercentBp) + "%)"
	case d.AmountCents != nil:
		off = DiscountCents(l.NetKurus, PromoFixed, 0, pr.List(*d.AmountCents))
		mark = " (−" + FormatKurus(off) + " " + pr.Currency + ")"
	}
	if off <= 0 {
		return l
	}
	out := l
	out.NetKurus -= off
	out.UnitKurus = out.NetKurus / max(out.Quantity, 1)
	out.Descriptions = make(map[string]string, len(l.Descriptions))
	for lang, s := range l.Descriptions {
		out.Descriptions[lang] = s + mark
	}
	out.DescriptionTR, out.DescriptionEN = out.Descriptions["tr"], out.Descriptions["en"]
	return out
}

// discounted applies the context company's running discount on l's
// extension (none: l unchanged); issued lines keep the price they were
// issued at.
func (s *Service) discounted(ctx context.Context, q *db.Queries, l line, pr Prices) (line, error) {
	d, err := q.GetExtensionDiscountAt(ctx, db.GetExtensionDiscountAtParams{ExtensionKey: l.Extension, At: s.now()})
	if errors.Is(err, pgx.ErrNoRows) {
		return l, nil
	}
	if err != nil {
		return l, err
	}
	return discountedLine(l, d, pr), nil
}

// ExtensionNames are extension key's names per panel language for company
// id (its locales; nil when it cannot be read: callers fall back to the
// key).
func (s *Service) ExtensionNames(ctx context.Context, id uuid.UUID, key string) map[string]string {
	var out map[string]string
	err := s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, _ *effects) error {
		e, err := s.extension(ctx, q, key, "")
		out = e.names
		return err
	})
	if err != nil {
		return nil
	}
	return out
}
