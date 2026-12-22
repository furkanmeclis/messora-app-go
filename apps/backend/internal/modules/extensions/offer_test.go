package extensions

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"slices"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The workspace's offer of an extension: without a plan provider every
// extension is included (as before the matrix); a catalogue plan answers
// from its offers (the matrix, rights, grants and overrides), a key it
// does not know yet from the manifest's default; a plan without the
// extension system offers a built-in exactly when its old feature is on.
func TestOfferState(t *testing.T) {
	paid := entitlements.OfferManifest{}
	free := entitlements.OfferManifest{Free: true, ManifestFree: true}
	pro := entitlements.OfferManifest{Visible: []string{"pro"}}

	if st := (workspace{}).state("public-api", paid); st != entitlements.OfferIncluded {
		t.Fatalf("no plan provider: %s", st)
	}
	growth := workspace{known: true, plan: entitlements.Plan{Key: "growth", Extensions: map[string]entitlements.ExtState{},
		Offers: map[string]string{"public-api": entitlements.OfferIncluded, "mcp": entitlements.OfferHidden, "webhooks": entitlements.OfferOwned}}}
	for key, want := range map[string]string{"public-api": "included", "mcp": "hidden", "webhooks": "owned"} {
		if st := growth.state(key, paid); st != want {
			t.Errorf("growth %s = %s, want %s", key, st, want)
		}
	}
	if st := growth.state("crm", pro); st != entitlements.OfferHidden {
		t.Errorf("growth crm (visible to pro) = %s", st)
	}
	if st := growth.state("pack", free); st != entitlements.OfferIncluded {
		t.Errorf("growth free pack = %s", st)
	}
	growth.plan.Offers["stuck-pack"] = entitlements.OfferPurchasable
	if st := growth.state("stuck-pack", free); st != entitlements.OfferIncluded {
		t.Errorf("growth free pack stored purchasable = %s", st)
	}
	if st := growth.state("crm2", paid); st != entitlements.OfferPurchasable {
		t.Errorf("growth paid crm = %s", st)
	}

	self := workspace{known: true, plan: entitlements.Plan{Key: entitlements.DefaultKey,
		Features: map[entitlements.Feature]bool{entitlements.PublicAPI: true}}}
	if st := self.state("public-api", paid); st != entitlements.OfferIncluded {
		t.Errorf("self-host public-api = %s", st)
	}
	if st := self.state("webhooks", paid); st != entitlements.OfferHidden {
		t.Errorf("self-host webhooks (feature off) = %s", st)
	}
	if st := self.state("pack", free); st != entitlements.OfferIncluded {
		t.Errorf("self-host free pack = %s", st)
	}
}

// included_in names the public plans that include the extension, in the
// catalogue's order: the matrix row, else the manifest's default.
func TestIncludedIn(t *testing.T) {
	w := workspace{public: []string{"starter", "growth", "pro", "enterprise"}, rules: map[string]map[string]string{
		"starter": {"public-api": "purchasable"}, "growth": {"public-api": "included"}, "pro": {"public-api": "included"},
		"enterprise": {"public-api": "hidden"}, "custom": {"public-api": "included"}}}
	if got := w.includedIn("public-api", entitlements.OfferManifest{}); !slices.Equal(got, []string{"growth", "pro"}) {
		t.Errorf("public-api: %v", got)
	}
	if got := w.includedIn("twenty", entitlements.OfferManifest{Included: []string{"pro", "enterprise"}}); !slices.Equal(got, []string{"pro", "enterprise"}) {
		t.Errorf("twenty: %v", got)
	}
	if got := w.includedIn("pack", entitlements.OfferManifest{Free: true, ManifestFree: true}); len(got) != 4 {
		t.Errorf("free pack: %v", got)
	}
	w.rules["starter"]["free-pack"] = "purchasable"
	w.rules["growth"]["free-pack"] = "hidden"
	if got := w.includedIn("free-pack", entitlements.OfferManifest{Free: true, ManifestFree: true}); !slices.Equal(got, []string{"starter", "pro", "enterprise"}) {
		t.Errorf("free pack stored purchasable reads as included: %v", got)
	}
	if got := w.includedIn("crm", entitlements.OfferManifest{}); got == nil || len(got) != 0 {
		t.Errorf("paid crm: %#v", got)
	}
}

// The offer of a built-in names its requirements and its package.
func TestOfferAPI(t *testing.T) {
	w := workspace{known: true, public: []string{"growth"}, rules: map[string]map[string]string{"growth": {"mcp-contacts": "included"}},
		plan: entitlements.Plan{Key: "starter", Extensions: map[string]entitlements.ExtState{},
			Offers: map[string]string{"mcp-contacts": entitlements.OfferHidden}}}
	o := w.offer(versionOf(t, "mcp-contacts"))
	if o.State != api.ExtensionOfferStateHidden || !slices.Equal(o.IncludedIn, []string{"growth"}) || !slices.Equal(o.Requires, []string{"mcp"}) ||
		o.Package == nil || *o.Package != "mcp" {
		t.Fatalf("mcp-contacts: %+v", o)
	}
	o = w.offer(versionOf(t, "ecommerce-starter"))
	if o.State != api.ExtensionOfferStateIncluded || o.Requires == nil || len(o.Requires) != 0 || o.Package != nil {
		t.Fatalf("ecommerce-starter: %+v", o)
	}
}

func conflict(t *testing.T, err error, code, field string, keys ...string) {
	t.Helper()
	var ae *apperr.Error
	if !errors.As(err, &ae) || ae.Status != http.StatusConflict || ae.Code != code {
		t.Fatalf("want 409 %s, got %v", code, err)
	}
	var got []string
	for _, d := range ae.Details {
		if d.Field == field {
			got = append(got, d.Code)
		}
	}
	if !slices.Equal(got, keys) {
		t.Fatalf("%s details %v, want %v", code, got, keys)
	}
}

// Installing: a hidden extension is not offered (409, store app 1.0.1
// reads an unknown 403 as a role refusal, preflight F-09); a missing
// requirement is named; a purchasable one needs a right; an included or
// owned one installs.
func TestInstallRefusal(t *testing.T) {
	none := map[string]bool{}
	offer := func(st string, requires ...string) api.ExtensionOffer {
		return api.ExtensionOffer{State: api.ExtensionOfferState(st), IncludedIn: []string{"growth", "pro"}, Requires: requires}
	}
	conflict(t, installRefusal("ai-agents", offer(entitlements.OfferHidden), none), CodeNotOffered, "extension", "ai-agents")
	conflict(t, installRefusal("ai-agents", offer(entitlements.OfferHidden), none), CodeNotOffered, "included_in", "growth", "pro")
	conflict(t, installRefusal("mcp-inbox", offer(entitlements.OfferHidden, "mcp"), none), CodeNotOffered, "extension", "mcp-inbox")
	conflict(t, installRefusal("mcp-inbox", offer(entitlements.OfferIncluded, "mcp"), none), CodeRequires, "missing", "mcp")
	conflict(t, installRefusal("mcp-inbox", offer(entitlements.OfferPurchasable, "mcp"), none), CodeRequires, "missing", "mcp")
	conflict(t, installRefusal("public-api", offer(entitlements.OfferPurchasable), none), CodePurchaseRequired, "extension", "public-api")
	for _, st := range []string{entitlements.OfferIncluded, entitlements.OfferOwned} {
		if err := installRefusal("mcp-inbox", offer(st, "mcp"), map[string]bool{"mcp": true}); err != nil {
			t.Errorf("%s: %v", st, err)
		}
	}
}

// The extensions that keep a main one installed are those whose installed
// version requires it, in key order.
func TestDependents(t *testing.T) {
	req := map[string][]string{"mcp-inbox": {"mcp"}, "ai-assistant": {"mcp"}, "public-api": nil, "mcp": nil}
	if got := dependents("mcp", req); !slices.Equal(got, []string{"ai-assistant", "mcp-inbox"}) {
		t.Fatalf("mcp: %v", got)
	}
	if got := dependents("public-api", req); len(got) != 0 {
		t.Fatalf("public-api: %v", got)
	}
	conflict(t, dependentsRefusal("mcp", []string{"ai-assistant", "mcp-inbox"}), CodeHasDependents, "dependents", "ai-assistant", "mcp-inbox")
	if dependentsRefusal("mcp", nil) != nil {
		t.Fatal("no dependents refused")
	}
}

// A built-in is in the Market only while the platform switches it needs
// are on (preflight F-18); without a switch reader every one is.
func TestFlagsOn(t *testing.T) {
	on := map[string]bool{"mcp_server": true}
	s := &Service{flag: func(_ context.Context, k string) bool { return on[k] }}
	ctx := context.Background()
	for key, want := range map[string]bool{"public-api": true, "mcp": true, "mcp-inbox": true, "ai-assistant": false, "ecommerce-starter": true} {
		if got := s.flagsOn(ctx, key); got != want {
			t.Errorf("%s = %v", key, got)
		}
	}
	on["mcp_server"] = false
	if s.flagsOn(ctx, "mcp") || !(&Service{}).flagsOn(ctx, "mcp") {
		t.Fatal("mcp with the switch off, or without a reader")
	}
}

// The Market degrades when the plan cannot be read (as before the
// matrix): every offer is the manifest's default and no plan is named;
// installing reads the plan again and fails closed.
func TestMarketDegradesWithoutThePlan(t *testing.T) {
	down := errors.New("plans down")
	s := &Service{log: slog.New(slog.DiscardHandler), plans: func() entitlements.Provider {
		return entitlements.ProviderFunc(func(context.Context, uuid.UUID) (entitlements.Plan, error) { return entitlements.Plan{}, down })
	}}
	ctx := context.Background()
	w := s.marketWorkspace(ctx)
	if !w.fallback {
		t.Fatalf("no fallback: %+v", w)
	}
	if st := w.state("public-api", entitlements.OfferManifest{}); st != entitlements.OfferPurchasable {
		t.Errorf("paid built-in = %s", st)
	}
	if st := w.state("pack", entitlements.OfferManifest{Free: true, ManifestFree: true}); st != entitlements.OfferIncluded {
		t.Errorf("free pack = %s", st)
	}
	if o := w.offer(versionOf(t, "mcp-contacts")); o.IncludedIn == nil || len(o.IncludedIn) != 0 {
		t.Errorf("included_in = %#v", o.IncludedIn)
	}
	if _, err := s.workspaceOf(ctx, nil, true); !errors.Is(err, down) {
		t.Fatalf("installing must fail closed: %v", err)
	}
}
