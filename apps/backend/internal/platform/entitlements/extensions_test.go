package entitlements

import (
	"slices"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// detail returns the message code of the error detail for field.
func detail(e *apperr.Error, field string) (string, bool) {
	for _, d := range e.Details {
		if d.Field == field {
			return d.Code, true
		}
	}
	return "", false
}

// A plan with the extension system and no installation: the moved feature
// is refused with EXTENSION_NOT_ACTIVE, and the old "feature" detail stays
// first for store app 1.0.1 (preflight F-09).
func TestRequireExtensionNotInstalled(t *testing.T) {
	p := Plan{Key: PlanGrowth, Features: map[Feature]bool{PublicAPI: true}, Extensions: map[string]ExtState{}}
	if p.Has(PublicAPI) {
		t.Fatal("public_api on without an installation")
	}
	if st := p.Extension("public-api"); st != ExtNotInstalled {
		t.Fatalf("state = %q", st)
	}
	e, ok := apperr.As(p.Require(PublicAPI))
	if !ok || e.Status != 403 || e.Code != CodeExtensionNotActive {
		t.Fatalf("require: %+v", e)
	}
	if e.Details[0].Field != "feature" || e.Details[0].Code != string(PublicAPI) {
		t.Fatalf("first detail: %+v", e.Details)
	}
	if k, _ := detail(e, "extension"); k != "public-api" {
		t.Fatalf("extension detail: %+v", e.Details)
	}
	if s, _ := detail(e, "state"); s != string(ExtNotInstalled) {
		t.Fatalf("state detail: %+v", e.Details)
	}
	// Installed and active: allowed.
	p.Extensions = map[string]ExtState{"public-api": ExtActive}
	if !p.Has(PublicAPI) || p.Require(PublicAPI) != nil {
		t.Fatal("active public-api refused")
	}
	// ErrExtension without a feature (an install check) has no feature detail.
	if _, ok := detail(ErrExtension("mcp", ExtPaused), "feature"); ok {
		t.Fatal("feature detail without a feature")
	}
}

// A sub-extension whose main is not entitled is requires_inactive, and
// the features that ride on the main (insights) follow it.
func TestRequiresChain(t *testing.T) {
	in := StateInput{
		PlanKey:   PlanStarter,
		Installed: map[string]string{"mcp": "active", "mcp-campaigns": "active"},
		Rules:     map[string]string{"mcp": OfferPurchasable, "mcp-campaigns": OfferIncluded},
		Requires:  map[string][]string{"mcp-campaigns": {"mcp"}},
	}
	st := computeStates(in)
	if st["mcp"] != ExtNotEntitled || st["mcp-campaigns"] != ExtRequiresInactive {
		t.Fatalf("states: %v", st)
	}
	p := Plan{Key: PlanStarter, Features: map[Feature]bool{MCPCampaigns: true, MCPInsights: true}, Extensions: st}
	if p.Has(MCPCampaigns) || p.Has(MCPInsights) || p.Has(MCPServer) {
		t.Fatalf("features on: %v", p.FeatureList())
	}
	if s, _ := detail(mustErr(t, p.Require(MCPCampaigns)), "state"); s != string(ExtRequiresInactive) {
		t.Fatalf("campaigns state: %s", s)
	}
	// MCP entitled: the chain becomes active; insights follows mcp.
	in.Rules["mcp"] = OfferIncluded
	p.Extensions = computeStates(in)
	if !p.Has(MCPCampaigns) || !p.Has(MCPInsights) || !p.Has(MCPServer) {
		t.Fatalf("states: %v", p.Extensions)
	}
	// A required key that is itself not installed.
	in.Installed = map[string]string{"mcp-campaigns": "active"}
	if st := computeStates(in); st["mcp-campaigns"] != ExtRequiresInactive {
		t.Fatalf("missing main: %v", st)
	}
	// Two levels: a requires_inactive key makes its dependants inactive too.
	in = StateInput{
		Installed: map[string]string{"a": "active", "b": "active", "c": "active"},
		Rules:     map[string]string{"a": OfferPurchasable, "b": OfferIncluded, "c": OfferIncluded},
		Requires:  map[string][]string{"c": {"b"}, "b": {"a"}},
	}
	if st := computeStates(in); st["b"] != ExtRequiresInactive || st["c"] != ExtRequiresInactive {
		t.Fatalf("two levels: %v", st)
	}
}

func mustErr(t *testing.T, err error) *apperr.Error {
	t.Helper()
	e, ok := apperr.As(err)
	if !ok {
		t.Fatalf("not an apperr: %v", err)
	}
	return e
}

// The built-in plan and Static plans have no extension system: features
// decide, as before.
func TestNilExtensionsKeepsFeatures(t *testing.T) {
	p := Default()
	if p.Extensions != nil {
		t.Fatal("default plan has extensions")
	}
	for f := range ExtensionOf {
		if !p.Has(f) || p.Require(f) != nil {
			t.Errorf("default plan lost %s", f)
		}
	}
	if st := p.Extension("public-api"); st != "" {
		t.Fatalf("state without the system: %q", st)
	}
	if e, _ := apperr.As(Plan{}.Require(PublicAPI)); e.Code != CodeFeatureNotInPlan {
		t.Fatalf("empty plan: %+v", e)
	}
}

// Features that are not extensions still read the plan's features.
func TestStayingFeatures(t *testing.T) {
	p := Plan{Key: PlanGrowth, Features: map[Feature]bool{CustomSMTP: true}, Extensions: map[string]ExtState{}}
	if !p.Has(CustomSMTP) || p.Has(BYOAIKeys) || p.Has(CustomDomain) || p.Has(Partner) {
		t.Fatalf("staying features: %v", p.FeatureList())
	}
	if e, _ := apperr.As(p.Require(BYOAIKeys)); e.Code != CodeFeatureNotInPlan {
		t.Fatalf("byo keys: %+v", e)
	}
	for _, f := range []Feature{CustomSMTP, BYOAIKeys, CustomDomain, Partner} {
		if _, moved := ExtensionOf[f]; moved {
			t.Errorf("%s became an extension", f)
		}
	}
}

// An admin's override "false" for a moved feature blocks the extension
// even where the plan includes it.
func TestOverrideFalseBlocks(t *testing.T) {
	in := StateInput{
		PlanKey:   PlanGrowth,
		Installed: map[string]string{"public-api": "active", "webhooks": "active"},
		Rules:     map[string]string{"public-api": OfferIncluded, "webhooks": OfferPurchasable},
		Overrides: map[Feature]bool{PublicAPI: false, Webhooks: true},
	}
	st := computeStates(in)
	if st["public-api"] != ExtNotEntitled {
		t.Fatalf("override false: %v", st)
	}
	// …and an override "true" entitles a purchasable one.
	if st["webhooks"] != ExtActive {
		t.Fatalf("override true: %v", st)
	}
	// Overrides of the features riding on mcp do not decide mcp.
	in = StateInput{Installed: map[string]string{"mcp": "active"}, Rules: map[string]string{"mcp": OfferIncluded},
		Overrides: map[Feature]bool{MCPInsights: false}}
	if st := computeStates(in); st["mcp"] != ExtActive {
		t.Fatalf("insights override decided mcp: %v", st)
	}
}

// A granted feature (reward, code) entitles its extension; installing it
// is still the company's step.
func TestGrantEntitlesMovedFeature(t *testing.T) {
	in := StateInput{
		PlanKey:   PlanStarter,
		Installed: map[string]string{"webhooks": "active"},
		Rules:     map[string]string{"webhooks": OfferPurchasable, "public-api": OfferPurchasable},
		Grants:    map[Feature]bool{Webhooks: true, PublicAPI: true},
	}
	st := computeStates(in)
	if st["webhooks"] != ExtActive {
		t.Fatalf("granted webhooks: %v", st)
	}
	if _, ok := st["public-api"]; ok {
		t.Fatalf("a state for an extension that is not installed: %v", st)
	}
	// A right does the same.
	in.Grants = nil
	in.Rights = map[string]bool{"webhooks": true}
	if st := computeStates(in); st["webhooks"] != ExtActive {
		t.Fatalf("right: %v", st)
	}
}

// Paused and disabled installations, and the order of the checks.
func TestStateOrder(t *testing.T) {
	in := StateInput{
		Installed: map[string]string{"public-api": "paused", "webhooks": "disabled", "ai-agents": "paused", "mcp": "active",
			"ai-assistant": "paused"},
		Rules: map[string]string{"public-api": OfferIncluded, "webhooks": OfferIncluded, "ai-agents": OfferPurchasable,
			"mcp": OfferPurchasable, "ai-assistant": OfferIncluded},
		Requires: map[string][]string{"ai-assistant": {"mcp"}},
	}
	st := computeStates(in)
	want := map[string]ExtState{"public-api": ExtPaused, "webhooks": ExtPaused, "ai-agents": ExtNotEntitled,
		"mcp": ExtNotEntitled, "ai-assistant": ExtPaused}
	for k, w := range want {
		if st[k] != w {
			t.Errorf("%s = %s, want %s", k, st[k], w)
		}
	}
}

// A missing matrix row falls back to the manifest (preflight F-08).
func TestDefaultOffer(t *testing.T) {
	cases := []struct {
		name string
		m    OfferManifest
		want string
	}{
		{"included in the plan", OfferManifest{Included: []string{"growth"}, Visible: []string{"pro"}}, OfferIncluded},
		{"not visible to the plan", OfferManifest{Visible: []string{"pro"}, Free: true}, OfferHidden},
		{"free", OfferManifest{Free: true, ManifestFree: true}, OfferIncluded},
		{"paid", OfferManifest{}, OfferPurchasable},
		{"visible and paid", OfferManifest{Visible: []string{"growth"}}, OfferPurchasable},
	}
	for _, c := range cases {
		if got := DefaultOffer("growth", c.m); got != c.want {
			t.Errorf("%s: %s, want %s", c.name, got, c.want)
		}
	}
	// computeStates uses Defaults for keys without a rule.
	in := StateInput{Installed: map[string]string{"ecommerce-starter": "active", "paid-pack": "active"},
		Defaults: map[string]OfferManifest{"ecommerce-starter": {Free: true}}}
	st := computeStates(in)
	if st["ecommerce-starter"] != ExtActive || st["paid-pack"] != ExtNotEntitled {
		t.Fatalf("defaults: %v", st)
	}
}

// The MCP features without a sub-extension follow mcp (preflight F-06).
func TestMCPMarketFollowsMCP(t *testing.T) {
	for _, f := range []Feature{MCPServer, MCPInsights, MCPMarket, MCPSupport} {
		if ExtensionOf[f] != "mcp" {
			t.Errorf("%s → %q", f, ExtensionOf[f])
		}
	}
	p := Plan{Features: map[Feature]bool{}, Extensions: map[string]ExtState{"mcp": ExtActive}}
	if !p.Has(MCPMarket) || !p.Has(MCPSupport) || !p.Has(MCPInsights) || p.Has(MCPContacts) {
		t.Fatalf("with mcp: %v", p.FeatureList())
	}
	p.Extensions["mcp"] = ExtPaused
	if p.Has(MCPMarket) || p.Has(MCPSupport) {
		t.Fatal("market without mcp")
	}
	if e, _ := apperr.As(p.Require(MCPMarket)); e.Code != CodeExtensionNotActive {
		t.Fatalf("market with mcp paused: %+v", e)
	}
}

// The features riding on mcp come with an active mcp, whatever the frozen
// plan features say (spec: insights "always free with MCP"); only the
// company's override false of one of them blocks it (preflight F-13).
func TestRiderOverrideFalseBlocks(t *testing.T) {
	// Starter has none of the riders in its features; mcp is active.
	starter := Plan{Key: PlanStarter, Features: map[Feature]bool{}, Extensions: map[string]ExtState{"mcp": ExtActive}}
	for _, f := range []Feature{MCPInsights, MCPMarket, MCPSupport} {
		if !starter.Has(f) || starter.Require(f) != nil {
			t.Errorf("starter with mcp lacks %s", f)
		}
	}
	// An override false of mcp_market blocks only mcp_market.
	blocked := starter
	blocked.RidersBlocked = map[Feature]bool{MCPMarket: true}
	if blocked.Has(MCPMarket) || !blocked.Has(MCPServer) || !blocked.Has(MCPInsights) || !blocked.Has(MCPSupport) {
		t.Fatalf("features: %v", blocked.FeatureList())
	}
	if e, _ := apperr.As(blocked.Require(MCPMarket)); e == nil || e.Code != CodeFeatureNotInPlan || e.Details[0].Code != string(MCPMarket) {
		t.Fatalf("require: %+v", e)
	}
	// Without mcp none of them is on, even with the frozen features true.
	off := Plan{Key: PlanGrowth, Features: map[Feature]bool{MCPInsights: true, MCPMarket: true, MCPSupport: true},
		Extensions: map[string]ExtState{}}
	for _, f := range []Feature{MCPInsights, MCPMarket, MCPSupport} {
		if off.Has(f) {
			t.Errorf("%s on without mcp", f)
		}
		if e, _ := apperr.As(off.Require(f)); e == nil || e.Code != CodeExtensionNotActive {
			t.Errorf("%s without mcp: %+v", f, e)
		}
	}
}

// ExtensionOf covers every MCP pack and the matrix's 14 keys.
func TestExtensionOfMapping(t *testing.T) {
	for _, f := range MCPPacks {
		if _, ok := ExtensionOf[f]; !ok {
			t.Errorf("pack %s has no extension", f)
		}
	}
	keys := MatrixKeys()
	if len(keys) != 14 {
		t.Fatalf("matrix keys: %v", keys)
	}
	for _, k := range []string{"public-api", "webhooks", "ai-agents", "mcp", "ai-assistant", "mcp-contacts", "mcp-inbox",
		"mcp-messaging", "mcp-templates", "mcp-campaigns", "mcp-automations", "mcp-webhooks", "mcp-library", "mcp-ai-profiles"} {
		if !slices.Contains(keys, k) {
			t.Errorf("matrix key %s missing", k)
		}
	}
	for f, k := range ExtensionOf {
		if !Known(f) {
			t.Errorf("%s is not a feature", f)
		}
		if mf, ok := MainFeature(k); !ok || ExtensionOf[mf] != k {
			t.Errorf("%s: main feature of %s = %s", f, k, mf)
		}
	}
	if f, _ := MainFeature("mcp"); f != MCPServer {
		t.Fatalf("main feature of mcp: %s", f)
	}
}

// The workspace's offer of an extension (Task 1.4): an override false of
// its main feature hides it; the matrix (or the manifest default) includes
// it; an override true includes it for the company; a right or a grant
// makes it owned; otherwise the matrix decides (purchasable, hidden).
// The offer is included or owned exactly when the extension is entitled.
func TestOfferOf(t *testing.T) {
	in := StateInput{PlanKey: PlanStarter,
		Rules: map[string]string{"public-api": OfferPurchasable, "webhooks": OfferIncluded, "ai-agents": OfferHidden,
			"mcp": OfferPurchasable, "mcp-inbox": OfferHidden, "ai-assistant": OfferIncluded,
			"free-pack": OfferPurchasable, "hidden-pack": OfferHidden},
		Defaults: map[string]OfferManifest{"crm": {Visible: []string{PlanPro}}, "pack": {Free: true}, "paid": {},
			"free-pack": {Free: true, ManifestFree: true}, "hidden-pack": {Free: true, ManifestFree: true}},
		Rights:    map[string]bool{"public-api": true, "paid": true},
		Grants:    map[Feature]bool{AIAgents: true},
		Overrides: map[Feature]bool{MCPServer: true, AIAssistant: false},
	}
	want := map[string]string{
		"public-api":   OfferOwned,       // purchasable + right
		"webhooks":     OfferIncluded,    // matrix
		"ai-agents":    OfferOwned,       // hidden + grant
		"mcp":          OfferIncluded,    // override true
		"mcp-inbox":    OfferHidden,      // matrix
		"ai-assistant": OfferHidden,      // override false wins over the matrix
		"crm":          OfferHidden,      // manifest visible to others
		"pack":         OfferIncluded,    // free
		"paid":         OfferOwned,       // no rule, a right
		"unknown":      OfferPurchasable, // neither rule nor manifest
		"free-pack":    OfferIncluded,    // purchasable cell, nothing to buy
		"hidden-pack":  OfferHidden,      // a free pack can still be hidden
	}
	for k, w := range want {
		got := in.offerOf(k)
		if got != w {
			t.Errorf("%s = %s, want %s", k, got, w)
		}
		if ent := got == OfferIncluded || got == OfferOwned; ent != in.entitled(k) {
			t.Errorf("%s: offer %s but entitled %v", k, got, in.entitled(k))
		}
	}
	offers := computeOffers(in)
	for _, k := range []string{"public-api", "webhooks", "crm", "pack", "paid"} {
		if offers[k] != want[k] {
			t.Errorf("computeOffers %s = %q", k, offers[k])
		}
	}
	p := Plan{Offers: offers}
	if p.Offer("webhooks") != OfferIncluded || p.Offer("nothing") != "" || (Plan{}).Offer("webhooks") != "" {
		t.Fatalf("Plan.Offer: %v", p.Offers)
	}
}

// Owner's answer O-1 (2026-12-22): a content pack is ready for the
// assistant only when everything it requires is installed and active. A
// plan without the extension system has no states: nothing is inactive.
func TestInactiveRequires(t *testing.T) {
	p := Default()
	if got := p.InactiveRequires([]string{"webhooks"}); got != nil {
		t.Fatalf("no extension system: %v", got)
	}
	p.Extensions = map[string]ExtState{"webhooks": ExtActive, "ai-agents": ExtPaused, "mcp": ExtNotEntitled}
	if got := p.InactiveRequires(nil); got != nil {
		t.Fatalf("nothing required: %v", got)
	}
	if got := p.InactiveRequires([]string{"webhooks"}); got != nil {
		t.Fatalf("active: %v", got)
	}
	got := p.InactiveRequires([]string{"mcp", "webhooks", "ai-agents", "public-api"})
	want := []RequiredState{{"mcp", ExtNotEntitled}, {"ai-agents", ExtPaused}, {"public-api", ExtNotInstalled}}
	if !slices.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

// A stored purchasable cell on a free extension (no price) reads as
// included: there is nothing to buy, so it never gets stuck.
func TestCellOffer(t *testing.T) {
	free, paid := OfferManifest{Free: true, ManifestFree: true}, OfferManifest{}
	// A sold built-in whose admin price is not set yet reads free by
	// price model, but its manifest sells it: it stays purchasable.
	unpriced := OfferManifest{Free: true}
	for _, c := range []struct {
		cell string
		m    OfferManifest
		want string
	}{
		{OfferPurchasable, free, OfferIncluded},
		{OfferPurchasable, paid, OfferPurchasable},
		{OfferPurchasable, unpriced, OfferPurchasable},
		{OfferHidden, free, OfferHidden},
		{OfferIncluded, free, OfferIncluded},
		{OfferIncluded, paid, OfferIncluded},
	} {
		if got := CellOffer(c.cell, c.m); got != c.want {
			t.Errorf("CellOffer(%s, free=%v) = %s, want %s", c.cell, c.m.Free, got, c.want)
		}
	}
}

// The platform admin's price model decides whether an extension is free
// (the default offer of a plan without a matrix row); without a settings
// row the manifest's pricing does (Task 2.2, review M-1).
func TestManifestOfferAdminModel(t *testing.T) {
	plans, paid := []byte(`{}`), []byte(`[{"id":"s","model":"subscription"}]`)
	m, err := ManifestOffer(plans, paid, "")
	if err != nil || m.Free || DefaultOffer("starter", m) != OfferPurchasable {
		t.Fatalf("manifest: %+v %v", m, err)
	}
	if m, _ := ManifestOffer(plans, paid, "free"); !m.Free || m.ManifestFree || DefaultOffer("starter", m) != OfferIncluded || CellOffer(OfferPurchasable, m) != OfferPurchasable {
		t.Fatalf("admin free: %+v", m)
	}
	if m, _ := ManifestOffer(plans, []byte(`[{"id":"f","model":"free"}]`), "one_time"); m.Free {
		t.Fatalf("admin one-time: %+v", m)
	}
}
