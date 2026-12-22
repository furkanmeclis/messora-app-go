package extensions

import (
	"context"
	"slices"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Error codes of installing and removing under the plan × extension matrix
// (modules as extensions, Task 1.4). All are 409: store app 1.0.1 reads an
// unknown 403 as "your role does not allow this" (preflight F-09).
const (
	// CodeNotOffered: the workspace's plan does not offer the extension.
	CodeNotOffered = "EXTENSION_NOT_OFFERED"
	// CodeRequires: an extension it requires is not installed (for a
	// content pack: not installed and active).
	CodeRequires = "EXTENSION_REQUIRES"
	// CodePurchaseRequired: sold on the plan; the workspace has no right.
	CodePurchaseRequired = "EXTENSION_PURCHASE_REQUIRED"
	// CodeHasDependents: installed extensions require it.
	CodeHasDependents = "EXTENSION_HAS_DEPENDENTS"
)

// workspace is what decides the workspace's offers, read once per request:
// its plan (with the offers the entitlements computed), and for the upgrade
// hint the whole matrix and the public plans.
type workspace struct {
	// known: a plan provider answered; without one every extension is
	// included (as before the matrix).
	known bool
	plan  entitlements.Plan
	// rules is the matrix: plan key → extension key → offer state.
	rules map[string]map[string]string
	// public are the public, active plans in the catalogue's order.
	public []string
	// fallback: the plan could not be read; every offer is the
	// manifest's default (the Market still answers; installing does not,
	// it reads the plan again and fails closed).
	fallback bool
}

// marketWorkspace is workspaceOf for reading the Market (List, Detail): a
// failed read is logged and degrades instead of failing the page. Without
// the plan every offer is the manifest's default; without the matrix or
// the plan list included_in is empty.
func (s *Service) marketWorkspace(ctx context.Context) workspace {
	w, err := s.workspaceOf(ctx, s.q, true)
	if err == nil {
		return w
	}
	s.log.ErrorContext(ctx, "extensions: the plan's offers could not be read; the Market shows the manifests' defaults", "err", err)
	if !w.known {
		return workspace{known: true, fallback: true}
	}
	w.rules, w.public = nil, nil
	return w
}

// workspaceOf reads the workspace's plan; with hint also the matrix and the
// public plans (included_in).
func (s *Service) workspaceOf(ctx context.Context, q *db.Queries, hint bool) (workspace, error) {
	var w workspace
	if s.plans == nil {
		return w, nil
	}
	p, err := s.plans().Limits(ctx, tenant.ID(ctx))
	if err != nil {
		return w, err
	}
	w.known, w.plan = true, p
	if !hint {
		return w, nil
	}
	rules, err := q.ListAllPlanRules(ctx)
	if err != nil {
		return w, err
	}
	w.rules = map[string]map[string]string{}
	for _, r := range rules {
		if w.rules[r.PlanKey] == nil {
			w.rules[r.PlanKey] = map[string]string{}
		}
		w.rules[r.PlanKey][r.ExtensionKey] = r.State
	}
	plans, err := q.ListPublicPlans(ctx)
	if err != nil {
		return w, err
	}
	for _, pl := range plans {
		w.public = append(w.public, pl.Key)
	}
	return w, nil
}

// state is the workspace's offer of key. A catalogue plan answers from its
// offers (matrix, rights, grants, overrides; the manifest's default for a
// key it does not know yet). A plan without the extension system (the
// default plan, self-host) offers a built-in that replaces a feature
// exactly when the feature is on, and the rest by the manifest's default.
func (w workspace) state(key string, m entitlements.OfferManifest) string {
	if !w.known {
		return entitlements.OfferIncluded
	}
	if w.fallback {
		return entitlements.DefaultOffer("", m)
	}
	if w.plan.Offers != nil {
		if st := w.plan.Offer(key); st != "" {
			return entitlements.CellOffer(st, m)
		}
		return entitlements.DefaultOffer(w.plan.Key, m)
	}
	if f, ok := entitlements.MainFeature(key); ok {
		if w.plan.Has(f) {
			return entitlements.OfferIncluded
		}
		return entitlements.OfferHidden
	}
	return entitlements.DefaultOffer(w.plan.Key, m)
}

// includedIn are the public plans that include key: the matrix row (a
// purchasable row on a free extension reads as included), else the
// manifest's default.
func (w workspace) includedIn(key string, m entitlements.OfferManifest) []string {
	out := []string{}
	for _, p := range w.public {
		st, ok := w.rules[p][key]
		if ok {
			st = entitlements.CellOffer(st, m)
		} else {
			st = entitlements.DefaultOffer(p, m)
		}
		if st == entitlements.OfferIncluded {
			out = append(out, p)
		}
	}
	return out
}

// offerManifest is what the manifest says about who is offered v.
func (v version) offerManifest() entitlements.OfferManifest {
	return entitlements.OfferManifest{Included: v.manifest.Plans.Included, Visible: v.manifest.Plans.Visible, Free: v.free(),
		ManifestFree: v.manifestFree()}
}

// offer is v's offer to the workspace (the API's ExtensionOffer).
func (w workspace) offer(v version) api.ExtensionOffer {
	m := v.offerManifest()
	o := api.ExtensionOffer{State: api.ExtensionOfferState(w.state(v.row.Key, m)), IncludedIn: w.includedIn(v.row.Key, m),
		Requires: slices.Clone(v.manifest.Requires)}
	if o.Requires == nil {
		o.Requires = []string{}
	}
	if v.manifest.Package != "" {
		pkg := v.manifest.Package
		o.Package = &pkg
	}
	return o
}

// installRefusal is why the workspace may not install key with offer o
// (nil: it may). In order: not offered (with the plans that include it), a
// required extension not installed (install it first), sold without a
// right.
func installRefusal(key string, o api.ExtensionOffer, installed map[string]bool) error {
	if string(o.State) == entitlements.OfferHidden {
		e := apperr.Conflict(CodeNotOffered, "Your plan does not offer this extension; a plan that includes it does.")
		e.Details = append(e.Details, apperr.Detail{Field: "extension", Code: key, Message: "Not offered on the plan"})
		for _, p := range o.IncludedIn {
			e.Details = append(e.Details, apperr.Detail{Field: "included_in", Code: p, Message: "A plan that includes it"})
		}
		return e
	}
	var missing []string
	for _, r := range o.Requires {
		if !installed[r] {
			missing = append(missing, r)
		}
	}
	if len(missing) > 0 {
		e := apperr.Conflict(CodeRequires, "Install and activate "+strings.Join(missing, ", ")+" first: this extension needs it.")
		for _, m := range missing {
			e.Details = append(e.Details, apperr.Detail{Field: "missing", Code: m, Message: "Install this extension first"})
		}
		return e
	}
	if string(o.State) == entitlements.OfferPurchasable {
		e := apperr.Conflict(CodePurchaseRequired, "This extension is sold on your plan; buy it in the Market before installing.")
		e.Details = append(e.Details, apperr.Detail{Field: "extension", Code: key, Message: "Sold on the plan"})
		return e
	}
	return nil
}

// dependents are the installed extensions whose installed version requires
// key, in key order.
func dependents(key string, requires map[string][]string) []string {
	var out []string
	for k, req := range requires {
		if k != key && slices.Contains(req, key) {
			out = append(out, k)
		}
	}
	slices.Sort(out)
	return out
}

// dependentsRefusal refuses removing key while deps are installed (nil
// without any).
func dependentsRefusal(key string, deps []string) error {
	if len(deps) == 0 {
		return nil
	}
	e := apperr.Conflict(CodeHasDependents, "Remove "+strings.Join(deps, ", ")+" first: it needs "+key+".")
	for _, d := range deps {
		e.Details = append(e.Details, apperr.Detail{Field: "dependents", Code: d, Message: "Requires this extension"})
	}
	return e
}

// flagsOn reports whether the platform switches a built-in needs are on
// (preflight F-18); without a switch reader every one is.
func (s *Service) flagsOn(ctx context.Context, key string) bool {
	if s.flag == nil {
		return true
	}
	for _, f := range builtinFlags(key) {
		if !s.flag(ctx, f) {
			return false
		}
	}
	return true
}

// invalidate drops the workspace's cached plan after its installations
// changed (the extension states read them).
func (s *Service) invalidate(ctx context.Context) {
	if s.invalidatePlan != nil {
		s.invalidatePlan(tenant.ID(ctx))
	}
}
