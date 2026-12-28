package billing

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Buying extensions (modules as extensions, Stage 2; docs/superpowers/
// specs/2026-12-13-modules-as-extensions-design.md §5.4–5.6, §5.10;
// docs/BILLING.md "Extensions"). The platform admin's price
// (extension_settings, US cents) is converted like a plan's: Turkish
// companies pay it in TL at the TL price rate. A bought extension is a
// right (tenant_extension_rights, source purchase) that billing creates
// when its proforma is paid and extends with the plan's periods.

// KindExtension is a proforma for an extension bought during a paid period
// (prorated to the period's end) or a one-time extension.
const KindExtension = "extension"

// Extension price models (extension_settings.price_model) and the term of
// an extension's line: a subscription's line is monthly or yearly with the
// plan, a one-time extension's line is TermOnce.
const (
	ModelFree         = "free"
	ModelOneTime      = "one_time"
	ModelSubscription = "subscription"
	TermOnce          = "one_time"
)

// Extension purchase error codes (409).
const (
	// CodeExtNotPurchasable: the plan includes the extension, does not
	// offer it, or it is free.
	CodeExtNotPurchasable = "EXTENSION_NOT_PURCHASABLE"
	// CodeExtNotPriced: the platform admin has set no price yet.
	CodeExtNotPriced = "EXTENSION_NOT_PRICED"
	// CodeExtOwned: bought already (or waiting for the first proforma).
	CodeExtOwned = "EXTENSION_OWNED"
	// CodeExtNotSubscribed: no bought subscription to cancel or resume.
	CodeExtNotSubscribed = "EXTENSION_NOT_SUBSCRIBED"
	// CodeExtNeedsPeriod: neither a paid period nor the company's trial
	// (read-only, cancelled): pay the plan first.
	CodeExtNeedsPeriod = "EXTENSION_NEEDS_PERIOD"
	// CodeExtRequires: an extension it requires is not entitled (the
	// installation's code, internal/modules/extensions CodeRequires).
	CodeExtRequires = "EXTENSION_REQUIRES"
)

// Purchase effects.
const (
	EffectPending = "pending"
)

// extLanguages are the panel languages an extension's line is written in.
var extLanguages = []string{"tr", "en", "de", "es", "fr", "it"}

// extWords are the words of an extension's line per language.
var extWords = map[string]struct{ ext, monthly, yearly, once string }{
	"tr": {"Eklenti", "aylık", "yıllık", "tek seferlik"},
	"en": {"Extension", "monthly", "yearly", "one-time"},
	"de": {"Erweiterung", "monatlich", "jährlich", "einmalig"},
	"es": {"Extensión", "mensual", "anual", "pago único"}, //nolint:misspell // Spanish "anual" (yearly)
	"fr": {"Extension", "mensuel", "annuel", "paiement unique"},
	"it": {"Estensione", "mensile", "annuale", "una tantum"},
}

// extensionLine is the proforma line of extension key: names are its name
// per language (from its locales; a missing one is the English, else the
// key), term monthly, yearly or TermOnce, price the line's amount, and a
// subscription's line shows its span (start–end; zero times: none, the
// first plan proforma's period starts when it is paid).
func extensionLine(key string, names map[string]string, term string, price int64, start, end time.Time) line {
	l := line{Quantity: 1, UnitKurus: price, NetKurus: price, Extension: key, Descriptions: map[string]string{}}
	l.ExtModel = ModelSubscription
	if term == TermOnce {
		l.ExtModel = ModelOneTime
	}
	span := ""
	if !start.IsZero() && !end.IsZero() {
		span = " · " + dateTR(start) + " – " + dateTR(end.Add(-time.Second))
	}
	for _, lang := range extLanguages {
		w := extWords[lang]
		name := names[lang]
		if name == "" {
			name = names["en"]
		}
		if name == "" {
			name = key
		}
		t := w.monthly
		switch term {
		case CycleYearly:
			t = w.yearly
		case TermOnce:
			t = w.once
		}
		l.Descriptions[lang] = fmt.Sprintf("%s: %s · %s%s", w.ext, name, t, span)
	}
	l.DescriptionTR, l.DescriptionEN = l.Descriptions["tr"], l.Descriptions["en"]
	return l
}

// prorate is price for the days of start–end left at now, the plan
// upgrades' formula: price × days left ÷ period days, whole days (the rest
// of today counts as a day), half up.
func prorate(price int64, start, end, now time.Time) int64 {
	return Prorate(price, now, start, end)
}

// extInfo is an extension as billing sells it to a company's plan.
type extInfo struct {
	key               string
	model             string
	month, year, once *int64
	names             map[string]string
	// requires are the extensions it needs (newest live manifest).
	requires []string
	// offer is the company's own offer on the plan: the plan's matrix
	// cell, else the manifest's default with the admin's price model,
	// unless the company's feature override includes or hides it
	// (entitlements.OwnOffer, spec §5.10).
	offer string
}

var errExtNotFound = apperr.NotFound("Extension not found.")

// extension reads extension key for a company on planKey ("" = none).
func (s *Service) extension(ctx context.Context, q *db.Queries, key, planKey string) (extInfo, error) {
	row, err := q.GetExtensionBilling(ctx, db.GetExtensionBillingParams{Key: key, PlanKey: planKey})
	if errors.Is(err, pgx.ErrNoRows) {
		return extInfo{}, errExtNotFound
	}
	if err != nil {
		return extInfo{}, err
	}
	out := extInfo{key: key, model: row.PriceModel, month: row.PriceMonthCents, year: row.PriceYearCents, once: row.PriceOnceCents,
		names: map[string]string{}, offer: row.RuleState}
	var locales map[string]map[string]string
	_ = json.Unmarshal(row.Locales, &locales)
	for _, lang := range extLanguages {
		if n := locales[lang][row.NameKey]; n != "" {
			out.names[lang] = n
		}
	}
	m, err := entitlements.ManifestOffer(row.Plans, row.Pricing, row.PriceModel)
	if err != nil {
		return extInfo{}, err
	}
	if out.offer == "" {
		out.offer = entitlements.DefaultOffer(planKey, m)
	} else {
		// A purchasable cell on a free extension reads as included.
		out.offer = entitlements.CellOffer(out.offer, m)
	}
	if err := json.Unmarshal(row.Requires, &out.requires); err != nil {
		return extInfo{}, fmt.Errorf("billing: requires of %s: %w", key, err)
	}
	ov, err := entitlements.FeatureOverrides(row.Overrides)
	if err != nil {
		return extInfo{}, fmt.Errorf("billing: overrides: %w", err)
	}
	out.offer = entitlements.OwnOffer(key, out.offer, ov)
	return out, nil
}

// missingRequires are the extensions e requires that the company is not
// entitled to (neither included nor owned in its plan as the entitlements
// compute it) and does not wait for (pending). nil without Options.Plan
// or without the extension system.
func (s *Service) missingRequires(ctx context.Context, id uuid.UUID, e extInfo, pending []string) ([]string, error) {
	if s.o.Plan == nil || len(e.requires) == 0 {
		return nil, nil
	}
	pl, err := s.o.Plan(ctx, id)
	if err != nil {
		return nil, err
	}
	if pl.Offers == nil {
		return nil, nil
	}
	var out []string
	for _, r := range e.requires {
		if o := pl.Offer(r); o != entitlements.OfferIncluded && o != entitlements.OfferOwned && !slices.Contains(pending, r) {
			out = append(out, r)
		}
	}
	return out, nil
}

func errExtRequires(missing []string) error {
	e := apperr.Conflict(CodeExtRequires, "Get "+strings.Join(missing, ", ")+" first: this extension needs it.")
	for _, m := range missing {
		e.Details = append(e.Details, apperr.Detail{Field: "missing", Code: m, Message: "This extension needs it"})
	}
	return e
}

// price is the extension's price for term (monthly, yearly or TermOnce)
// in pr's currency: the admin's dollar price converted like a plan's (a
// yearly price, else ten monthly prices). false: not sold for term.
func (e extInfo) price(term string, pr Prices) (int64, bool) {
	switch {
	case e.model == ModelOneTime && term == TermOnce:
		if e.once == nil || *e.once <= 0 {
			return 0, false
		}
		return pr.List(*e.once), true
	case e.model == ModelSubscription && term != TermOnce:
		if term == CycleYearly && e.year != nil && *e.year > 0 {
			return pr.List(*e.year), true
		}
		if e.month == nil || *e.month <= 0 {
			return 0, false
		}
		if term == CycleYearly {
			return pr.List(*e.month) * 10, true
		}
		return pr.List(*e.month), true
	}
	return 0, false
}

// lineKeys are the extensions a proforma's lines bill, with their model.
func lineKeys(raw []byte) map[string]string {
	var lines []line
	_ = json.Unmarshal(raw, &lines)
	out := map[string]string{}
	for _, l := range lines {
		if l.Extension != "" {
			out[l.Extension] = l.ExtModel
		}
	}
	return out
}

// ExtensionPurchase is what buying an extension did.
type ExtensionPurchase struct {
	Effect   string
	Proforma *db.Proforma
	// quote prices one period of a pending extension (no proforma yet).
	quote db.Proforma
}

func (r ExtensionPurchase) order() order {
	if r.Proforma != nil {
		return order{kind: orderExtension, effect: r.Effect, f: *r.Proforma}
	}
	return order{kind: orderExtension, effect: r.Effect, f: r.quote}
}

// PurchaseExtension buys extension key for the context company
// (docs/BILLING.md "Extensions"): a one-time extension or a subscription
// during a paid period gets a proforma of kind extension (a subscription
// prorated to the period's end); a subscription without a paid period
// waits in pending_extensions for the next plan proforma. cycle ("" =
// the plan's) must be the plan's cycle during a paid period. consent is
// the buyer's consent to the contracts.
func (s *Service) PurchaseExtension(ctx context.Context, actor *principal.Principal, key, cycle string, consent *api.ContractConsent) (ExtensionPurchase, error) {
	if cycle != "" && cycle != CycleMonthly && cycle != CycleYearly {
		return ExtensionPurchase{}, apperr.Validation("cycle", "Choose monthly or yearly.")
	}
	id := tenant.ID(ctx)
	acc, err := s.accept(ctx, actor, consent)
	if err != nil {
		return ExtensionPurchase{}, err
	}
	var out ExtensionPurchase
	err = s.orderTx(ctx, id, acc, func(ctx context.Context, q *db.Queries, fx *effects) error {
		sub, err := s.ensure(ctx, q)
		if err != nil {
			return err
		}
		t, err := q.GetTenantForUpdate(ctx, id)
		if err != nil {
			return err
		}
		e, err := s.extension(ctx, q, key, deref(t.PlanKey, ""))
		if err != nil {
			return err
		}
		if e.model == ModelFree || e.offer != entitlements.OfferPurchasable {
			return apperr.Conflict(CodeExtNotPurchasable, "Your plan does not sell this extension: it includes it, does not offer it, or it is free.")
		}
		now := s.now()
		if err := s.checkNotOwned(ctx, q, sub, key, now); err != nil {
			return err
		}
		if t.SubscriptionStatus == StatusPastDue {
			return apperr.Conflict("RENEWAL_DUE", "Pay the open renewal first; extensions can be bought afterwards.")
		}
		missing, err := s.missingRequires(ctx, id, e, append(slices.Clone(sub.PendingExtensions), orderedWith(ctx)...))
		if err != nil {
			return err
		}
		if len(missing) > 0 {
			return errExtRequires(missing)
		}
		pr, err := s.buyerPrices(ctx, q)
		if err != nil {
			return err
		}
		if e.model == ModelOneTime {
			price, ok := e.price(TermOnce, pr)
			if !ok {
				return errExtNotPriced()
			}
			if err := s.replaceExtensionProformas(ctx, q, key); err != nil {
				return err
			}
			l, err := s.discounted(ctx, q, extensionLine(key, e.names, TermOnce, price, time.Time{}, time.Time{}), pr)
			if err != nil {
				return err
			}
			f, err := s.issue(ctx, q, &sub, fx, draft{kind: KindExtension, createdBy: actorID(actor), prices: pr, net: l.NetKurus,
				lines: []line{l}})
			if err != nil {
				return err
			}
			out = ExtensionPurchase{Effect: EffectProforma, Proforma: &f}
			return s.auditChange(ctx, q, id, "billing.extension_purchase", map[string]any{"extension": key, "model": e.model, "proforma": f.Number})
		}
		paid := t.SubscriptionStatus == StatusActive && sub.PeriodStart != nil && sub.PeriodEnd != nil && now.Before(*sub.PeriodEnd)
		if !paid && t.SubscriptionStatus != StatusTrial {
			return apperr.Conflict(CodeExtNeedsPeriod, "Pay the plan first; extensions are bought for a paid period.")
		}
		if !paid {
			// The company's trial: a line of the first plan proforma.
			if _, ok := e.price(CycleMonthly, pr); !ok {
				return errExtNotPriced()
			}
			keys := append(slices.Clone(sub.PendingExtensions), key)
			slices.Sort(keys)
			if err := q.SetPendingExtensions(ctx, keys); err != nil {
				return err
			}
			term := cycle
			if term == "" {
				term = sub.BillingCycle
			}
			quote, err := s.quote(ctx, q, draft{kind: KindExtension, cycle: &term, prices: pr}, func() (int64, []line) {
				price, _ := e.price(term, pr)
				return price, []line{extensionLine(key, e.names, term, price, time.Time{}, time.Time{})}
			})
			if err != nil {
				return err
			}
			out = ExtensionPurchase{Effect: EffectPending, quote: quote}
			return s.auditChange(ctx, q, id, "billing.extension_purchase", map[string]any{"extension": key, "model": e.model, "pending": true})
		}
		if cycle != "" && cycle != sub.BillingCycle {
			return apperr.Validation("cycle", "An extension follows the plan's cycle ("+sub.BillingCycle+").")
		}
		f, err := s.issuePeriodExtension(ctx, q, &sub, fx, e, pr, actorID(actor))
		if err != nil {
			return err
		}
		out = ExtensionPurchase{Effect: EffectProforma, Proforma: &f}
		return s.auditChange(ctx, q, id, "billing.extension_purchase", map[string]any{"extension": key, "model": e.model, "proforma": f.Number,
			"prorated": FormatKurus(f.NetKurus)})
	}, func() order { return out.order() })
	return out, err
}

// issuePeriodExtension issues the proforma of extension e (a
// subscription) for the rest of the company's paid period: price × days
// left ÷ period days, due in due_days but never after the period's end;
// it replaces an unpaid one of e.
func (s *Service) issuePeriodExtension(ctx context.Context, q *db.Queries, sub *db.Subscription, fx *effects, e extInfo, pr Prices,
	createdBy *uuid.UUID) (db.Proforma, error) {
	full, ok := e.price(sub.BillingCycle, pr)
	if !ok {
		return db.Proforma{}, errExtNotPriced()
	}
	now := s.now()
	start, end := now, *sub.PeriodEnd
	if sub.PeriodStart.After(now) {
		start = *sub.PeriodStart // a period paid ahead (the end of the trial): all of it
	}
	net := prorate(full, *sub.PeriodStart, end, now)
	if net <= 0 {
		return db.Proforma{}, apperr.Conflict("PERIOD_ENDING", "The period ends today; buy the extension with the next period.")
	}
	if err := s.replaceExtensionProformas(ctx, q, e.key); err != nil {
		return db.Proforma{}, err
	}
	_, pricing, err := s.settings(ctx)
	if err != nil {
		return db.Proforma{}, err
	}
	due := now.AddDate(0, 0, pricing.API.DueDays)
	if due.After(end) {
		due = end
	}
	l, err := s.discounted(ctx, q, extensionLine(e.key, e.names, sub.BillingCycle, net, start, end), pr)
	if err != nil {
		return db.Proforma{}, err
	}
	return s.issue(ctx, q, sub, fx, draft{kind: KindExtension, cycle: &sub.BillingCycle, periodStart: &start, periodEnd: &end, due: &due,
		net: l.NetKurus, createdBy: createdBy, prices: pr, lines: []line{l}})
}

// settlePending settles the extensions bought during the trial when the
// first plan proforma is paid: the ones on it (paid) run with the period
// already; one bought after the proforma was issued gets its own proforma
// for the new period; one the plan does not sell (any more) is dropped and
// recorded (billing.extension_pending_dropped).
func (s *Service) settlePending(ctx context.Context, q *db.Queries, sub *db.Subscription, planKey string, paid []string, fx *effects) error {
	if len(sub.PendingExtensions) == 0 {
		return nil
	}
	var left []string
	for _, k := range sub.PendingExtensions {
		if !slices.Contains(paid, k) {
			left = append(left, k)
		}
	}
	if err := q.SetPendingExtensions(ctx, []string{}); err != nil {
		return err
	}
	sub.PendingExtensions = []string{}
	if len(left) == 0 || sub.PeriodStart == nil || sub.PeriodEnd == nil {
		return nil
	}
	pr, err := s.buyerPrices(ctx, q)
	if err != nil {
		return err
	}
	kept, dropped, err := s.keepPending(ctx, q, left, planKey, sub.BillingCycle, pr, paid)
	if err != nil {
		return err
	}
	for _, e := range requirementsFirst(kept) {
		// A requirement whose proforma could not be issued drops its
		// dependents too: they would be paid for nothing.
		if i := slices.IndexFunc(e.requires, func(r string) bool { _, gone := dropped[r]; return gone }); i >= 0 {
			dropped[e.key] = "requires " + e.requires[i]
			continue
		}
		f, err := s.issuePeriodExtension(ctx, q, sub, fx, e, pr, nil)
		var ae *apperr.Error
		switch {
		case err == nil:
			if err := s.auditChange(ctx, q, sub.TenantID, "billing.extension_purchase", map[string]any{"extension": e.key, "model": e.model,
				"proforma": f.Number, "prorated": FormatKurus(f.NetKurus), "from_trial": true}); err != nil {
				return err
			}
			continue
		case errors.As(err, &ae):
			dropped[e.key] = ae.Message
		default:
			return err
		}
	}
	keys := make([]string, 0, len(dropped))
	for k := range dropped {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	for _, key := range keys {
		if err := s.auditChange(ctx, q, sub.TenantID, "billing.extension_pending_dropped", map[string]any{"extension": key, "reason": dropped[key]}); err != nil {
			return err
		}
	}
	return nil
}

// requirementsFirst orders exts so that every extension comes after the
// ones of exts it requires.
func requirementsFirst(exts []extInfo) []extInfo {
	in := map[string]bool{}
	for _, e := range exts {
		in[e.key] = true
	}
	done := map[string]bool{}
	out := make([]extInfo, 0, len(exts))
	for len(out) < len(exts) {
		n := len(out)
		for _, e := range exts {
			if done[e.key] {
				continue
			}
			ready := true
			for _, r := range e.requires {
				if in[r] && !done[r] && r != e.key {
					ready = false
				}
			}
			if ready {
				done[e.key] = true
				out = append(out, e)
			}
		}
		if len(out) == n { // a cycle: the rest as it is
			for _, e := range exts {
				if !done[e.key] {
					done[e.key] = true
					out = append(out, e)
				}
			}
		}
	}
	return out
}

// keepPending are the extensions of keys (bought during the trial) that
// plan planKey sells as a subscription with a price for cycle, and whose
// requirements the company will have: included in the plan, a right valid
// now, one of have (paid already) or another kept key. A dependent whose
// requirement is dropped is dropped too, so it is never charged for
// nothing. dropped maps each dropped key to why.
func (s *Service) keepPending(ctx context.Context, q *db.Queries, keys []string, planKey, cycle string, pr Prices,
	have []string) ([]extInfo, map[string]string, error) {
	dropped := map[string]string{}
	var kept []extInfo
	for _, key := range keys {
		e, err := s.extension(ctx, q, key, planKey)
		switch {
		case errors.Is(err, errExtNotFound):
			dropped[key] = "not found"
		case err != nil:
			return nil, nil, err
		case e.model != ModelSubscription || e.offer != entitlements.OfferPurchasable:
			dropped[key] = "not sold on the plan"
		default:
			if _, ok := e.price(cycle, pr); !ok {
				dropped[key] = "no price"
				continue
			}
			kept = append(kept, e)
		}
	}
	rights, err := q.ListRightsAt(ctx, s.now())
	if err != nil {
		return nil, nil, err
	}
	ok := map[string]bool{}
	for _, k := range have {
		ok[k] = true
	}
	for _, r := range rights {
		ok[r.ExtensionKey] = true
	}
	included := func(r string) (bool, error) {
		if ok[r] {
			return true, nil
		}
		e, err := s.extension(ctx, q, r, planKey)
		if errors.Is(err, errExtNotFound) {
			return false, nil
		}
		if err != nil {
			return false, err
		}
		ok[r] = e.offer == entitlements.OfferIncluded
		return ok[r], nil
	}
	for changed := true; changed; {
		changed = false
		in := map[string]bool{}
		for _, e := range kept {
			in[e.key] = true
		}
		next := kept[:0:0]
		for _, e := range kept {
			miss := ""
			for _, r := range e.requires {
				if in[r] {
					continue
				}
				has, err := included(r)
				if err != nil {
					return nil, nil, err
				}
				if !has {
					miss = r
					break
				}
			}
			if miss != "" {
				dropped[e.key], changed = "requires "+miss, true
				continue
			}
			next = append(next, e)
		}
		kept = next
	}
	return kept, dropped, nil
}

func errExtNotPriced() error {
	return apperr.Conflict(CodeExtNotPriced, "This extension has no price yet; ask Messora.")
}

// checkNotOwned refuses buying an extension the company has: a permanent
// right, a bought subscription valid now, or one waiting for the first
// plan proforma. A trial, promo or grace right does not stop buying.
func (s *Service) checkNotOwned(ctx context.Context, q *db.Queries, sub db.Subscription, key string, now time.Time) error {
	if slices.Contains(sub.PendingExtensions, key) {
		return apperr.Conflict(CodeExtOwned, "This extension is already on the way: it is a line of the next plan proforma.")
	}
	rights, err := q.ListRightsAt(ctx, now)
	if err != nil {
		return err
	}
	for _, r := range rights {
		if r.ExtensionKey != key {
			continue
		}
		switch {
		case r.EndsAt == nil:
			return apperr.Conflict(CodeExtOwned, "The workspace has this extension for good.")
		case r.Source == "purchase" && r.CancelAtPeriodEnd:
			return apperr.Conflict(CodeExtOwned, "The workspace has bought this extension; undo the cancellation to keep it.")
		case r.Source == "purchase":
			return apperr.Conflict(CodeExtOwned, "The workspace has bought this extension already.")
		}
	}
	return nil
}

// replaceExtensionProformas voids the unpaid extension proformas of key
// before another is issued; one with money on it stops the purchase.
func (s *Service) replaceExtensionProformas(ctx context.Context, q *db.Queries, key string) error {
	open, err := q.ListOpenExtensionProformas(ctx, key)
	if err != nil {
		return err
	}
	for _, f := range open {
		if f.PaidKurus > 0 {
			return apperr.Conflict("PROFORMA_OPEN", fmt.Sprintf("Proforma %s is open with a payment on it; pay it in full first.", f.Number))
		}
		if _, err := s.voidProforma(ctx, q, f.ID, "replaced by a new purchase"); err != nil {
			return err
		}
	}
	return nil
}

// SetExtensionCancel cancels (cancel) or resumes the renewal of a bought
// extension of the context company. Cancelling one that waits for the
// first plan proforma drops it (an open plan proforma is re-issued
// without its line). An open, unpaid renewal is re-issued with the new
// terms; cancelling while the renewal that bills it has money on it is
// refused (PROFORMA_OPEN): pay it first.
func (s *Service) SetExtensionCancel(ctx context.Context, key string, cancel bool) error {
	id := tenant.ID(ctx)
	return s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, fx *effects) error {
		sub, err := s.ensure(ctx, q)
		if err != nil {
			return err
		}
		if cancel && slices.Contains(sub.PendingExtensions, key) {
			keys := slices.DeleteFunc(slices.Clone(sub.PendingExtensions), func(k string) bool { return k == key })
			if err := q.SetPendingExtensions(ctx, keys); err != nil {
				return err
			}
			sub.PendingExtensions = keys
			reissued, err := s.dropPendingLine(ctx, q, fx, &sub, key)
			if err != nil {
				return err
			}
			ch := map[string]any{"extension": key, "pending": true}
			if reissued != nil {
				ch["proforma"] = reissued.Number
			}
			return s.auditChange(ctx, q, id, "billing.extension_cancel", ch)
		}
		if cancel && sub.PeriodEnd != nil {
			r, err := q.GetRenewalProforma(ctx, sub.PeriodEnd)
			if err != nil && !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
			if _, billed := lineKeys(r.Lines)[key]; err == nil && billed && r.PaidKurus > 0 && (r.Status == "open" || r.Status == "partially_paid") {
				return apperr.Conflict("PROFORMA_OPEN", fmt.Sprintf("Renewal %s bills this extension and has a payment on it; pay it in full first, then cancel.", r.Number))
			}
		}
		n, err := q.SetBoughtRightCancel(ctx, db.SetBoughtRightCancelParams{Cancel: cancel, ExtensionKey: key, At: s.now()})
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.Conflict(CodeExtNotSubscribed, "The workspace has no bought subscription of this extension.")
		}
		if err := s.reissueOpenRenewal(ctx, q, &sub, id, fx); err != nil {
			return err
		}
		action := "billing.extension_cancel"
		if !cancel {
			action = "billing.extension_resume"
		}
		return s.auditChange(ctx, q, id, action, map[string]any{"extension": key})
	})
}

// reissueOpenRenewal re-issues the open renewal with nothing paid on it
// (its extension lines changed); a renewal with money on it keeps its
// lines.
func (s *Service) reissueOpenRenewal(ctx context.Context, q *db.Queries, sub *db.Subscription, id uuid.UUID, fx *effects) error {
	if sub.PeriodEnd == nil {
		return nil
	}
	r, err := q.GetRenewalProforma(ctx, sub.PeriodEnd)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if r.Status != "open" || r.PaidKurus > 0 {
		return nil
	}
	t, err := q.GetTenantForUpdate(ctx, id)
	if err != nil {
		return err
	}
	return s.reissueRenewal(ctx, q, sub, t, r, fx)
}

// dropPendingLine re-issues the open first plan proforma without key's
// line once the pending purchase of key is dropped (sub.PendingExtensions
// no longer has it): same plan, cycle, contact tier and code, so nothing
// is charged for it. One with money on it stops the drop (PROFORMA_OPEN).
// nil: no open plan proforma bills key.
func (s *Service) dropPendingLine(ctx context.Context, q *db.Queries, fx *effects, sub *db.Subscription, key string) (*db.Proforma, error) {
	f, err := q.GetOpenPlanProforma(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if _, billed := lineKeys(f.Lines)[key]; !billed || f.Kind != KindSubscription || f.Renewal || f.PlanKey == nil || f.BillingCycle == nil {
		return nil, nil
	}
	if f.PaidKurus > 0 {
		return nil, apperr.Conflict("PROFORMA_OPEN", fmt.Sprintf("Proforma %s bills this extension and has a payment on it; pay it in full first.", f.Number))
	}
	want, err := q.GetPlan(ctx, *f.PlanKey)
	if err != nil {
		return nil, err
	}
	tier, err := tierOf(&want, f.ContactTier)
	if err != nil {
		return nil, err
	}
	code := ""
	if f.PromoRedemptionID != nil {
		red, err := q.GetPromoRedemptionForUpdate(ctx, *f.PromoRedemptionID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if err == nil {
			c, err := q.GetPromoCode(ctx, red.CodeID)
			if err != nil {
				return nil, err
			}
			code = c.Code
		}
	}
	pr, err := s.buyerPrices(ctx, q)
	if err != nil {
		return nil, err
	}
	reason := "replaced: extension " + key + " was dropped"
	nf, err := s.issuePlanProforma(ctx, q, fx, sub, nil, f.CreatedBy, want, tier, *f.BillingCycle, code, pr, reason)
	if _, ok := apperr.As(err); ok && code != "" {
		// The code no longer applies (expired meanwhile): without it.
		nf, err = s.issuePlanProforma(ctx, q, fx, sub, nil, f.CreatedBy, want, tier, *f.BillingCycle, "", pr, reason)
	}
	if err != nil {
		return nil, err
	}
	return &nf, nil
}

// ExtensionSubscription is the context company's state of a bought
// extension (the API's ExtensionSubscription).
func (s *Service) ExtensionSubscription(ctx context.Context, key string) (api.ExtensionSubscription, error) {
	out := api.ExtensionSubscription{Extension: key, State: api.ExtensionSubscriptionStateNone}
	err := s.tenantTx(ctx, tenant.ID(ctx), func(ctx context.Context, q *db.Queries, _ *effects) error {
		sub, err := s.ensure(ctx, q)
		if err != nil {
			return err
		}
		rights, err := q.ListBoughtRightsAt(ctx, s.now())
		if err != nil {
			return err
		}
		for _, r := range rights {
			if r.ExtensionKey != key {
				continue
			}
			out.State, out.EndsAt, out.CancelAtPeriodEnd = api.ExtensionSubscriptionStateActive, r.EndsAt, r.CancelAtPeriodEnd
			if r.Model != nil {
				m := api.ExtensionSubscriptionModel(*r.Model)
				out.Model = &m
			}
			if r.EndsAt == nil {
				return nil // a permanent right wins
			}
		}
		if out.State == api.ExtensionSubscriptionStateNone && slices.Contains(sub.PendingExtensions, key) {
			out.State = api.ExtensionSubscriptionStatePending
			m := api.ExtensionSubscriptionModel(ModelSubscription)
			out.Model = &m
		}
		return nil
	})
	return out, err
}

// ── Lines on plan proformas ─────────────────────────────────────────────────

// pendingLines are the lines of the extensions bought without a paid
// period, for the first proforma of plan p in cycle: each one the plan
// sells as a subscription with a price (an extension the plan includes or
// does not offer is dropped).
func (s *Service) pendingLines(ctx context.Context, q *db.Queries, sub db.Subscription, planKey, cycle string, pr Prices) ([]line, int64, error) {
	var lines []line
	var net int64
	kept, _, err := s.keepPending(ctx, q, sub.PendingExtensions, planKey, cycle, pr, nil)
	if err != nil {
		return nil, 0, err
	}
	for _, e := range kept {
		price, _ := e.price(cycle, pr)
		l, err := s.discounted(ctx, q, extensionLine(e.key, e.names, cycle, price, time.Time{}, time.Time{}), pr)
		if err != nil {
			return nil, 0, err
		}
		lines = append(lines, l)
		net += l.NetKurus
	}
	return lines, net, nil
}

// renewalLines are the lines of the bought subscriptions the renewal of
// the period start–end carries: each right that runs to the current
// period's end and is not cancelled, unless the company's offer on the
// next plan (its override included) includes the extension (nothing to
// pay) or does not offer it, or an extension it requires is not entitled
// (it pauses).
func (s *Service) renewalLines(ctx context.Context, q *db.Queries, sub db.Subscription, planKey, cycle string, pr Prices,
	start, end time.Time) ([]line, int64, error) {
	if sub.PeriodEnd == nil {
		return nil, 0, nil
	}
	rights, err := q.ListRenewingRights(ctx, *sub.PeriodEnd)
	if err != nil {
		return nil, 0, err
	}
	free, err := freeThrough(ctx, q, start, end)
	if err != nil {
		return nil, 0, err
	}
	var lines []line
	var net int64
	seen := map[string]bool{}
	for _, r := range rights {
		if seen[r.ExtensionKey] {
			continue
		}
		seen[r.ExtensionKey] = true
		// A code, referral or admin right that covers the whole next period
		// gives it: the bought subscription lapses at the period's end,
		// never paid twice (spec §5.6).
		if free[r.ExtensionKey] {
			continue
		}
		e, err := s.extension(ctx, q, r.ExtensionKey, planKey)
		if errors.Is(err, errExtNotFound) {
			continue
		}
		if err != nil {
			return nil, 0, err
		}
		if e.offer != entitlements.OfferPurchasable {
			continue
		}
		// An extension whose requirement the company lost would be paid
		// for nothing: it pauses with its right.
		if missing, err := s.missingRequires(ctx, sub.TenantID, e, nil); err != nil {
			return nil, 0, err
		} else if len(missing) > 0 {
			continue
		}
		price, ok := e.price(cycle, pr)
		if !ok {
			continue
		}
		l, err := s.discounted(ctx, q, extensionLine(r.ExtensionKey, e.names, cycle, price, start, end), pr)
		if err != nil {
			return nil, 0, err
		}
		lines = append(lines, l)
		net += l.NetKurus
	}
	return lines, net, nil
}

// freeThrough are the extensions a right given for nothing (a code, a
// referral or the admin) covers from start to end: started by start and
// ending at end or later, or never.
func freeThrough(ctx context.Context, q *db.Queries, start, end time.Time) (map[string]bool, error) {
	rights, err := q.ListRightsNotEndedAt(ctx, start)
	if err != nil {
		return nil, err
	}
	out := map[string]bool{}
	for _, r := range rights {
		switch r.Source {
		case "promo", "referral", "admin":
		default:
			continue
		}
		if !r.StartsAt.After(start) && (r.EndsAt == nil || !r.EndsAt.Before(end)) {
			out[r.ExtensionKey] = true
		}
	}
	return out, nil
}

// ── Fulfilment ─────────────────────────────────────────────────────────────

// grantBought gives the bought subscriptions of keys for the period
// start–end paid by proforma: a right that reaches start is extended to
// end (a renewal, past due included), else a new right starts at start.
func (s *Service) grantBought(ctx context.Context, q *db.Queries, keys []string, start, end time.Time, proforma uuid.UUID) error {
	for _, key := range keys {
		n, err := q.ExtendBoughtRights(ctx, db.ExtendBoughtRightsParams{ToAt: &end, Keys: []string{key}, FromAt: start})
		if err != nil {
			return err
		}
		if n > 0 {
			continue
		}
		model := ModelSubscription
		if _, err := q.InsertRight(ctx, db.InsertRightParams{ExtensionKey: key, Source: "purchase", StartsAt: start, EndsAt: &end,
			Model: &model, ProformaID: &proforma, Discount: []byte(`{}`), Note: "bought"}); err != nil {
			return err
		}
	}
	return nil
}

// fulfilExtension delivers a paid extension proforma: a one-time
// extension's permanent right, or a subscription's right to the period's
// end (an open, unpaid renewal is re-issued with its line). A
// subscription's proforma paid once its period has ended gives nothing:
// what was paid for it is account credit and it is not invoiced (false).
func (s *Service) fulfilExtension(ctx context.Context, q *db.Queries, sub *db.Subscription, f db.Proforma, fx *effects) (bool, error) {
	now := s.now()
	keys := lineKeys(f.Lines)
	for key, model := range keys {
		if model != ModelOneTime && (f.PeriodEnd == nil || !f.PeriodEnd.After(now)) {
			// Paid after the period it was for (or after it lapsed):
			// nothing left to give, so no money is kept for nothing.
			note := truncate(fmt.Sprintf("Extension proforma %s (%s) paid after its period ended: kept as account credit", f.Number, key), 500)
			if err := s.addCredit(ctx, q, sub, f.PaidKurus, f.Currency, "adjustment", nil, &f.ID, note, nil); err != nil {
				return false, err
			}
			return false, audit.RecordInTenant(ctx, q, audit.Entry{Action: "extension.late_payment_credit", EntityType: "proforma", EntityID: &f.ID,
				Changes: map[string]any{"extension": key, "proforma": f.Number, "credit": FormatKurus(f.PaidKurus), "currency": f.Currency}})
		}
	}
	for key, model := range keys {
		p := db.InsertRightParams{ExtensionKey: key, Source: "purchase", StartsAt: now, Model: &model, ProformaID: &f.ID,
			Discount: []byte(`{}`), Note: "proforma " + f.Number}
		if model != ModelOneTime {
			p.EndsAt = f.PeriodEnd
		}
		if _, err := q.InsertRight(ctx, p); err != nil {
			return false, err
		}
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "extension.purchase", EntityType: "extension_right",
			Changes: map[string]any{"extension": key, "model": model, "proforma": f.Number, "ends_at": p.EndsAt}}); err != nil {
			return false, err
		}
	}
	fx.invalidate = append(fx.invalidate, f.TenantID)
	// The extension is paid either way: a renewal that cannot be issued
	// again now keeps its old lines.
	s.reissueRenewalOrLog(ctx, q, sub, f.TenantID, fx, "extension "+f.Number+" paid")
	return true, nil
}

// reissueRenewalOrLog re-issues the open, unpaid renewal in a savepoint:
// a failure leaves the renewal as it was and is logged at Error, never
// failing the caller (a payment, a granted reward).
func (s *Service) reissueRenewalOrLog(ctx context.Context, q *db.Queries, sub *db.Subscription, id uuid.UUID, fx *effects, after string) {
	cur := *sub
	err := s.savepoint(ctx, q, fx, func(q *db.Queries) error {
		return s.reissueOpenRenewal(ctx, q, &cur, id, fx)
	})
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "billing: the open renewal was not re-issued", "tenant_id", id, "after", after, "err", err)
		return
	}
	*sub = cur
}

// moveRenewingRights moves the bought subscriptions that end with the
// period (at old, its end, or at grace, the past due's end; nil: none) to
// the period's new end to, so they renew with it.
func moveRenewingRights(ctx context.Context, q *db.Queries, old, grace *time.Time, to time.Time) (int64, error) {
	var ends []time.Time
	for _, t := range []*time.Time{old, grace} {
		if t != nil {
			ends = append(ends, *t)
		}
	}
	if len(ends) == 0 {
		return 0, nil
	}
	return q.MoveRenewingRights(ctx, db.MoveRenewingRightsParams{ToAt: &to, Ends: ends})
}

// paidLine is what the company paid for right r's current period: the net
// of its line on the paid renewal of the current period, else on the
// right's own proforma, with the span that line was for. false: none.
func paidLine(ctx context.Context, q *db.Queries, sub *db.Subscription, r db.TenantExtensionRight) (int64, time.Time, time.Time, bool, error) {
	none := func(err error) (int64, time.Time, time.Time, bool, error) {
		return 0, time.Time{}, time.Time{}, false, err
	}
	find := func(f db.Proforma) (int64, bool) {
		var lines []line
		_ = json.Unmarshal(f.Lines, &lines)
		for _, l := range lines {
			if l.Extension == r.ExtensionKey {
				return l.NetKurus, true
			}
		}
		return 0, false
	}
	if sub.PeriodStart != nil {
		rn, err := q.GetRenewalProforma(ctx, sub.PeriodStart)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return none(err)
		}
		if err == nil && rn.Status == "paid" && rn.PeriodStart != nil && rn.PeriodEnd != nil {
			if net, ok := find(rn); ok {
				return net, *rn.PeriodStart, *rn.PeriodEnd, true, nil
			}
		}
	}
	if r.ProformaID == nil {
		return none(nil)
	}
	f, err := q.GetProforma(ctx, *r.ProformaID)
	if errors.Is(err, pgx.ErrNoRows) {
		return none(nil)
	}
	if err != nil {
		return none(err)
	}
	net, ok := find(f)
	if !ok || f.Status != "paid" {
		return none(nil)
	}
	// The first plan proforma's line ran from the right's start; an
	// extension bought mid-period, its proforma's span.
	start, end := r.StartsAt, sub.PeriodEnd
	if f.PeriodStart != nil && f.PeriodEnd != nil {
		start, end = *f.PeriodStart, f.PeriodEnd
	}
	if end == nil {
		return none(nil)
	}
	return net, start, *end, true, nil
}

// creditIncluded ends the bought subscriptions the new plan includes
// (an upgrade, spec §5.6 "never pay twice"): the unused days of each are
// account credit, applied to the next proforma.
func (s *Service) creditIncluded(ctx context.Context, q *db.Queries, sub *db.Subscription, planKey string, f db.Proforma) error {
	if sub.PeriodStart == nil || sub.PeriodEnd == nil {
		return nil
	}
	now := s.now()
	rights, err := q.ListBoughtRightsAt(ctx, now)
	if err != nil {
		return err
	}
	pr, err := s.buyerPrices(ctx, q)
	if err != nil {
		return err
	}
	for _, r := range rights {
		if r.Model == nil || *r.Model != ModelSubscription || r.EndsAt == nil {
			continue
		}
		e, err := s.extension(ctx, q, r.ExtensionKey, planKey)
		if errors.Is(err, errExtNotFound) {
			continue
		}
		if err != nil {
			return err
		}
		if e.offer != entitlements.OfferIncluded {
			continue
		}
		if err := q.EndRightAt(ctx, db.EndRightAtParams{At: now, ID: r.ID}); err != nil {
			return err
		}
		// The unused share of what the right's line cost (net of its
		// discounts and codes), never more than the list price's.
		credit := int64(0)
		if net, from, to, ok, err := paidLine(ctx, q, sub, r); err != nil {
			return err
		} else if ok {
			credit = Prorate(net, now, from, to)
			if price, ok := e.price(sub.BillingCycle, pr); ok {
				credit = min(credit, prorate(price, *sub.PeriodStart, *sub.PeriodEnd, now))
			}
		}
		if credit > 0 {
			note := truncate(fmt.Sprintf("Unused days of the %s extension: the plan %s includes it (proforma %s)", r.ExtensionKey, planKey, f.Number), 500)
			if err := s.addCredit(ctx, q, sub, credit, pr.Currency, "adjustment", nil, &f.ID, note, nil); err != nil {
				return err
			}
		}
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "extension.included_credit", EntityType: "extension_right", EntityID: &r.ID,
			Changes: map[string]any{"extension": r.ExtensionKey, "plan": planKey, "credit": FormatKurus(credit), "currency": pr.Currency}}); err != nil {
			return err
		}
	}
	return nil
}

// ── HTTP ───────────────────────────────────────────────────────────────────

// PurchaseExtension implements api.ServerInterface.
func (h *Handler) PurchaseExtension(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	var req api.ExtensionPurchaseRequest
	body, err := io.ReadAll(r.Body)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if len(bytes.TrimSpace(body)) > 0 {
		r.Body = io.NopCloser(bytes.NewReader(body))
		if err := httpx.Decode(r, &req); err != nil {
			httpx.WriteError(w, r, err, h.log)
			return
		}
	}
	cycle := ""
	if req.Cycle != nil {
		cycle = string(*req.Cycle)
	}
	res, err := h.svc.PurchaseExtension(r.Context(), principal.From(r.Context()), key, cycle, req.Consent)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.ExtensionPurchaseResult{Effect: api.ExtensionPurchaseResultEffect(res.Effect)}
	if res.Proforma != nil {
		v := ProformaToAPI(*res.Proforma)
		out.Proforma = &v
	}
	out.Subscription, err = h.svc.ExtensionSubscription(r.Context(), key)
	respond(h, w, r, http.StatusOK, out, err)
}

// CancelExtensionSubscription implements api.ServerInterface.
func (h *Handler) CancelExtensionSubscription(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	h.setExtensionCancel(w, r, key, true)
}

// ResumeExtensionSubscription implements api.ServerInterface.
func (h *Handler) ResumeExtensionSubscription(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	h.setExtensionCancel(w, r, key, false)
}

func (h *Handler) setExtensionCancel(w http.ResponseWriter, r *http.Request, key string, cancel bool) {
	if err := h.svc.SetExtensionCancel(r.Context(), key, cancel); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.svc.ExtensionSubscription(r.Context(), key)
	respond(h, w, r, http.StatusOK, out, err)
}
