package entitlements

import (
	"encoding/json"
	"net/http"
	"slices"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Modules as extensions (docs/superpowers/specs/2026-12-13-modules-as-
// extensions-design.md): Public API, webhooks, AI agents, the MCP server,
// the assistant and the MCP tool packs are built-in extensions. For a
// tenant on a catalogue plan the feature is on exactly when its extension
// is active: installed, entitled (the plan matrix, a right, a granted
// feature or the tenant's override) and not paused, with every extension
// it requires active too. The plan's features stay in the table, frozen,
// and no gate reads them for these features.

// ExtState is an extension's activity in one workspace.
type ExtState string

// Extension states.
const (
	// ExtActive: installed, entitled, not paused, requirements active.
	ExtActive ExtState = "active"
	// ExtNotInstalled: the company has not installed it.
	ExtNotInstalled ExtState = "not_installed"
	// ExtNotEntitled: installed, but neither the plan, a right, a grant
	// nor an override gives it (or an override takes it away).
	ExtNotEntitled ExtState = "not_entitled"
	// ExtPaused: installed and entitled, but the installation is paused
	// or disabled.
	ExtPaused ExtState = "paused"
	// ExtRequiresInactive: an extension it requires is not active.
	ExtRequiresInactive ExtState = "requires_inactive"
)

// Offer states of the plan matrix (extension_plan_rules.state).
const (
	OfferIncluded    = "included"
	OfferPurchasable = "purchasable"
	OfferHidden      = "hidden"
	// OfferOwned is the workspace's own offer state (never a matrix
	// cell): a right valid now or a granted feature gives the extension
	// although the plan does not include it.
	OfferOwned = "owned"
)

// CodeExtensionNotActive is the 403 for a moved feature whose extension is
// not active.
const CodeExtensionNotActive = "EXTENSION_NOT_ACTIVE"

// ExtensionOf maps every moved feature to its extension (preflight F-06).
// MCPInsights, MCPMarket and MCPSupport come with the mcp extension and
// have no matrix row of their own.
var ExtensionOf = map[Feature]string{ //nolint:gosec // G101: feature → extension keys, no credentials
	PublicAPI:      "public-api",
	Webhooks:       "webhooks",
	AIAgents:       "ai-agents",
	MCPServer:      "mcp",
	MCPInsights:    "mcp",
	MCPMarket:      "mcp",
	MCPSupport:     "mcp",
	AIAssistant:    "ai-assistant",
	MCPContacts:    "mcp-contacts",
	MCPInbox:       "mcp-inbox",
	MCPMessaging:   "mcp-messaging",
	MCPTemplates:   "mcp-templates",
	MCPCampaigns:   "mcp-campaigns",
	MCPAutomations: "mcp-automations",
	MCPWebhooks:    "mcp-webhooks",
	MCPLibrary:     "mcp-library",
	MCPAIProfiles:  "mcp-ai-profiles",
}

// rides lists the features that come with another feature's extension
// (they are never its main feature).
var rides = []Feature{MCPInsights, MCPMarket, MCPSupport}

// MainFeature returns the feature an extension replaces (mcp →
// mcp_server): the one whose grants and overrides entitle or block it.
func MainFeature(key string) (Feature, bool) {
	for _, f := range AllFeatures {
		if ExtensionOf[f] == key && !slices.Contains(rides, f) {
			return f, true
		}
	}
	return "", false
}

// MatrixKeys lists the extensions with a row per plan in the matrix (the
// built-ins that replace features), in AllFeatures order.
func MatrixKeys() []string {
	var out []string
	for _, f := range AllFeatures {
		if k, ok := ExtensionOf[f]; ok && !slices.Contains(rides, f) {
			out = append(out, k)
		}
	}
	return out
}

// offerRank orders the matrix states: included > purchasable > hidden.
func offerRank(state string) int {
	switch state {
	case OfferIncluded:
		return 2
	case OfferPurchasable:
		return 1
	}
	return 0
}

// ClampRequires lowers each extension's matrix cell in rules (one plan's
// row: extension → state) to the weakest cell of the extensions it
// requires, through chains: a plan never includes an extension that
// cannot be installed without buying another (an MCP pack without mcp).
// A requirement without a cell leaves the cell alone.
func ClampRequires(rules map[string]string, requires map[string][]string) {
	for changed := true; changed; {
		changed = false
		for key, state := range rules {
			for _, r := range requires[key] {
				if rs, ok := rules[r]; ok && offerRank(rs) < offerRank(state) {
					state = rs
					rules[key] = rs
					changed = true
				}
			}
		}
	}
}

// Extension returns the extension's state in the workspace: "" when the
// plan has no extension system (Default, Static, a tenant without a
// plan), ExtNotInstalled when it has one and key is not installed.
func (p Plan) Extension(key string) ExtState {
	if p.Extensions == nil {
		return ""
	}
	if st, ok := p.Extensions[key]; ok {
		return st
	}
	return ExtNotInstalled
}

// RequiredState is an extension another one requires, with its state.
type RequiredState struct {
	Key   string
	State ExtState
}

// InactiveRequires are the extensions of requires that are not active in
// the workspace, in requires' order (nil when all are). A plan without
// the extension system has no states and so none: features decide there.
func (p Plan) InactiveRequires(requires []string) []RequiredState {
	if p.Extensions == nil {
		return nil
	}
	var out []RequiredState
	for _, r := range requires {
		if st := p.Extension(r); st != ExtActive {
			out = append(out, RequiredState{r, st})
		}
	}
	return out
}

// ErrExtension is the 403 EXTENSION_NOT_ACTIVE for extension key in state
// st. With a feature the old detail {field: feature, code: <feature>}
// comes first (store app 1.0.1 reads it); the extension and the state
// follow (preflight F-09).
func ErrExtension(key string, st ExtState, feature ...Feature) *apperr.Error {
	e := &apperr.Error{Status: http.StatusForbidden, Code: CodeExtensionNotActive,
		Message: "This needs the " + key + " extension, which is not active in the workspace"}
	for _, f := range feature {
		e.Details = append(e.Details, apperr.Detail{Field: "feature", Code: string(f), Message: "Comes with the " + key + " extension"})
	}
	e.Details = append(e.Details,
		apperr.Detail{Field: "extension", Code: key, Message: "The extension that gives this"},
		apperr.Detail{Field: "state", Code: string(st), Message: stateMessage(st)})
	return e
}

func stateMessage(st ExtState) string {
	switch st {
	case ExtNotInstalled:
		return "Not installed; install it from the Market"
	case ExtNotEntitled:
		return "Installed, but the plan does not include it and there is no right for it"
	case ExtPaused:
		return "Installed but paused"
	case ExtRequiresInactive:
		return "An extension it requires is not active"
	}
	return string(st)
}

// OfferManifest is what a manifest says about who is offered an extension
// (plans.included, plans.visible, whether every price is free).
type OfferManifest struct {
	Included, Visible []string
	Free              bool
	// ManifestFree is whether the manifest itself prices the extension
	// free (it lists prices, every one free), whatever the admin's price
	// model says.
	ManifestFree bool
}

// DefaultOffer is the offer of an extension to planKey without a matrix row
// (preflight F-08): included where the manifest includes the plan, hidden
// where it lists visible plans without this one, included when free,
// purchasable otherwise.
func DefaultOffer(planKey string, m OfferManifest) string {
	switch {
	case slices.Contains(m.Included, planKey):
		return OfferIncluded
	case len(m.Visible) > 0 && !slices.Contains(m.Visible, planKey):
		return OfferHidden
	case m.Free:
		return OfferIncluded
	}
	return OfferPurchasable
}

// CellOffer is the offer a stored matrix cell gives an extension whose
// manifest offer is m: the cell, except that a purchasable cell on a free
// extension reads as included. There is nothing to buy, so a free pack
// never gets stuck as "purchasable with no price". Only the manifest's own
// free pricing counts: a sold extension whose admin price is not set yet
// (price model free by default) stays purchasable, never given away.
func CellOffer(cell string, m OfferManifest) string {
	if cell == OfferPurchasable && m.ManifestFree {
		return OfferIncluded
	}
	return cell
}

// ManifestOffer is what decides an extension's offer to a plan without a
// matrix row: the manifest's plans (included, visible) and whether it is
// free, which the platform admin's price model decides (adminModel,
// extension_settings.price_model; "" without a settings row, then the
// manifest's pricing).
func ManifestOffer(plans, pricing []byte, adminModel string) (OfferManifest, error) {
	m, err := manifestOffer(plans, pricing)
	if err == nil && adminModel != "" {
		m.Free = adminModel == "free"
	}
	return m, err
}

// manifestOffer reads the manifest columns of ListLiveExtensionRequires.
func manifestOffer(plans, pricing []byte) (OfferManifest, error) {
	var m OfferManifest
	var pl struct {
		Included []string `json:"included"`
		Visible  []string `json:"visible"`
	}
	if len(plans) > 0 {
		if err := json.Unmarshal(plans, &pl); err != nil {
			return m, err
		}
	}
	var pr []struct {
		Model string `json:"model"`
	}
	if len(pricing) > 0 {
		if err := json.Unmarshal(pricing, &pr); err != nil {
			return m, err
		}
	}
	m.Included, m.Visible, m.Free = pl.Included, pl.Visible, true
	for _, x := range pr {
		if x.Model != "free" {
			m.Free = false
		}
	}
	m.ManifestFree = m.Free && len(pr) > 0
	return m, nil
}

// StateInput is what decides a workspace's extension states.
type StateInput struct {
	// PlanKey is the tenant's catalogue plan.
	PlanKey string
	// Installed maps the installed extensions to their status (active,
	// paused, disabled).
	Installed map[string]string
	// Rules is the plan's matrix row per extension (offer state).
	Rules map[string]string
	// Defaults is the manifest offer of extensions without a rule; a key
	// in neither is purchasable.
	Defaults map[string]OfferManifest
	// Rights are the extensions with a right valid now.
	Rights map[string]bool
	// Grants are the features granted for a while (rewards, codes).
	Grants map[Feature]bool
	// Overrides are the tenant's own feature switches (plan_overrides).
	Overrides map[Feature]bool
	// Requires lists what each extension requires (newest live manifest).
	Requires map[string][]string
}

// offer is the plan's offer of key: its matrix cell (a purchasable cell
// on a free extension reads as included, CellOffer), else the manifest's
// default.
func (in StateInput) offer(key string) string {
	if st, ok := in.Rules[key]; ok {
		return CellOffer(st, in.Defaults[key])
	}
	if m, ok := in.Defaults[key]; ok {
		return DefaultOffer(in.PlanKey, m)
	}
	return OfferPurchasable
}

// entitled reports whether the workspace may use key (before installation
// status and requirements): an override false of its main feature blocks
// it; an included offer, a right, a grant or an override true gives it.
func (in StateInput) entitled(key string) bool {
	f, hasMain := MainFeature(key)
	if hasMain {
		if v, ok := in.Overrides[f]; ok && !v {
			return false
		}
	}
	if in.offer(key) == OfferIncluded || in.Rights[key] {
		return true
	}
	return hasMain && (in.Grants[f] || in.Overrides[f])
}

// offerOf is the workspace's offer of key: hidden when an override false
// of its main feature blocks it; included when the plan (matrix or
// manifest default) or an override true includes it; owned when a right
// valid now or a granted feature gives it; else the plan's offer
// (purchasable or hidden). It is included or owned exactly when key is
// entitled.
func (in StateInput) offerOf(key string) string {
	f, hasMain := MainFeature(key)
	if v, ok := in.Overrides[f]; hasMain && ok && !v {
		return OfferHidden
	}
	o := OwnOffer(key, in.offer(key), in.Overrides)
	switch {
	case o == OfferIncluded:
		return o
	case in.Rights[key] || (hasMain && in.Grants[f]):
		return OfferOwned
	}
	return o
}

// OwnOffer is a company's offer of key before its rights and grants:
// planOffer (the plan's matrix cell or manifest default) unless an
// override of key's main feature hides it (false) or includes it (true).
// Billing reads it for a plan the company is moving to.
func OwnOffer(key, planOffer string, overrides map[Feature]bool) string {
	if f, hasMain := MainFeature(key); hasMain {
		if v, ok := overrides[f]; ok {
			if v {
				return OfferIncluded
			}
			return OfferHidden
		}
	}
	return planOffer
}

// FeatureOverrides are the feature switches of a tenant's plan_overrides
// (raw JSON object; nil when it has none).
func FeatureOverrides(raw []byte) (map[Feature]bool, error) {
	var ov struct {
		Features map[Feature]bool `json:"features"`
	}
	if len(raw) == 0 {
		return nil, nil
	}
	if err := json.Unmarshal(raw, &ov); err != nil {
		return nil, err
	}
	return ov.Features, nil
}

// computeOffers is the workspace's offer of every extension with a rule, a
// live manifest or a right.
func computeOffers(in StateInput) map[string]string {
	out := make(map[string]string, len(in.Rules)+len(in.Defaults))
	for k := range in.Rights {
		out[k] = in.offerOf(k)
	}
	for k := range in.Rules {
		out[k] = in.offerOf(k)
	}
	for k := range in.Defaults {
		out[k] = in.offerOf(k)
	}
	return out
}

// Offer is the workspace's offer of key ("" without the extension system
// or for an extension neither the matrix nor a live manifest knows).
func (p Plan) Offer(key string) string { return p.Offers[key] }

// computeStates decides the state of every installed extension. In order:
// not installed; not entitled (an override false first); paused or
// disabled; a required extension not active; else active. Keys that are
// not installed have no entry (Plan.Extension answers ExtNotInstalled).
func computeStates(in StateInput) map[string]ExtState {
	out := make(map[string]ExtState, len(in.Installed))
	var resolve func(key string, seen []string) ExtState
	resolve = func(key string, seen []string) ExtState {
		if st, ok := out[key]; ok {
			return st
		}
		status, ok := in.Installed[key]
		if !ok {
			return ExtNotInstalled
		}
		var st ExtState
		switch {
		case !in.entitled(key):
			st = ExtNotEntitled
		case status != "active":
			st = ExtPaused
		default:
			st = ExtActive
			for _, r := range in.Requires[key] {
				// A cycle (the registry refuses them) counts as inactive.
				if slices.Contains(seen, r) || resolve(r, append(seen, key)) != ExtActive {
					st = ExtRequiresInactive
					break
				}
			}
		}
		out[key] = st
		return st
	}
	for key := range in.Installed {
		resolve(key, nil)
	}
	return out
}
