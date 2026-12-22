package billing

import (
	"context"
	"errors"
	"slices"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// DecorateOffers adds the context company's billing view to the Market's
// offers (key → offer; extensions.Options.DecorateOffers): the price of a
// purchasable or owned extension in the workspace's currency (converted
// like the plan catalogue's prices), its trial and whether the company can
// still start it, and the company's current right (or a purchase waiting
// for the first plan proforma).
func (s *Service) DecorateOffers(ctx context.Context, offers map[string]*api.ExtensionOffer) error {
	if len(offers) == 0 {
		return nil
	}
	return s.tenantTx(ctx, tenant.ID(ctx), func(ctx context.Context, q *db.Queries, _ *effects) error {
		settings, err := q.ListExtensionSettings(ctx)
		if err != nil {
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
		now := s.now()
		rights, err := q.ListRightsAt(ctx, now)
		if err != nil {
			return err
		}
		tried, err := q.ListTriedExtensions(ctx)
		if err != nil {
			return err
		}
		cycle, pending := CycleMonthly, []string(nil)
		switch sub, err := q.GetSubscription(ctx); {
		case err == nil:
			cycle, pending = sub.BillingCycle, sub.PendingExtensions
		case !errors.Is(err, pgx.ErrNoRows):
			return err
		}
		for _, st := range settings {
			o := offers[st.Key]
			if o == nil {
				continue
			}
			e := extInfo{key: st.Key, model: st.PriceModel, month: st.PriceMonthCents, year: st.PriceYearCents, once: st.PriceOnceCents}
			sold := o.State == api.ExtensionOfferStatePurchasable || o.State == api.ExtensionOfferStateOwned
			if sold && rated {
				o.Price = e.offerPrice(pr)
			}
			if o.Price != nil && st.TrialDays > 0 {
				days := int(st.TrialDays)
				avail := o.State == api.ExtensionOfferStatePurchasable && !slices.Contains(tried, st.Key)
				o.TrialDays, o.TrialAvailable = &days, &avail
			}
			o.Right = currentRight(st.Key, rights, pending)
			if o.Right != nil && o.Right.Source == api.ExtensionRightSourcePurchase && rated {
				term := cycle
				if o.Right.Model != nil && *o.Right.Model == api.ExtensionRightModelOneTime {
					term = TermOnce
				}
				if p, ok := e.price(term, pr); ok {
					a, c := FormatKurus(p), api.BillingCurrency(pr.Currency)
					o.Right.Price, o.Right.Currency = &a, &c
				}
			}
		}
		return nil
	})
}

// offerPrice is e's list price in pr's currency (nil: free or not priced).
func (e extInfo) offerPrice(pr Prices) *api.ExtensionPrice {
	out := &api.ExtensionPrice{Currency: api.BillingCurrency(pr.Currency)}
	amount := func(term string) *api.Amount {
		p, ok := e.price(term, pr)
		if !ok {
			return nil
		}
		a := FormatKurus(p)
		return &a
	}
	switch e.model {
	case ModelOneTime:
		out.Model, out.Once = api.ExtensionPriceModelOneTime, amount(TermOnce)
		if out.Once == nil {
			return nil
		}
	case ModelSubscription:
		out.Model, out.Month, out.Year = api.ExtensionPriceModelSubscription, amount(CycleMonthly), amount(CycleYearly)
		if out.Month == nil {
			return nil
		}
	default:
		return nil
	}
	return out
}

// currentRight is the company's right to key among rights (valid now): a
// bought one first, a permanent one over one that ends, else the one that
// ends last; without one a purchase waiting in pending. nil: neither.
func currentRight(key string, rights []db.TenantExtensionRight, pending []string) *api.ExtensionRight {
	var best *db.TenantExtensionRight
	better := func(r, b *db.TenantExtensionRight) bool {
		if (r.Source == "purchase") != (b.Source == "purchase") {
			return r.Source == "purchase"
		}
		switch {
		case b.EndsAt == nil:
			return false
		case r.EndsAt == nil:
			return true
		}
		return r.EndsAt.After(*b.EndsAt)
	}
	for i := range rights {
		r := &rights[i]
		if r.ExtensionKey == key && (best == nil || better(r, best)) {
			best = r
		}
	}
	if best != nil {
		out := &api.ExtensionRight{Source: api.ExtensionRightSource(best.Source), State: api.ExtensionRightStateActive,
			EndsAt: best.EndsAt, CancelAtPeriodEnd: best.CancelAtPeriodEnd}
		if best.Model != nil {
			m := api.ExtensionRightModel(*best.Model)
			out.Model = &m
		}
		return out
	}
	if slices.Contains(pending, key) {
		m := api.ExtensionRightModel(ModelSubscription)
		return &api.ExtensionRight{Source: api.ExtensionRightSourcePurchase, State: api.ExtensionRightStatePending, Model: &m}
	}
	return nil
}
