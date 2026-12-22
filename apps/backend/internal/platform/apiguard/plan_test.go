package apiguard

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// An unknown x-messora-feature is a spec error.
func TestSpecFeatureNames(t *testing.T) {
	spec := func(feature string) *openapi3.T {
		s := specWith(t, "/webhook-endpoints", "session", "")
		s.Paths.Find("/webhook-endpoints").Get.Extensions = map[string]any{FeatureExtension: feature}
		return s
	}
	if _, err := New(spec("webhooks"), Options{}); err != nil {
		t.Fatal(err)
	}
	if _, err := New(spec("teleport"), Options{}); err == nil || !strings.Contains(err.Error(), "teleport") {
		t.Fatalf("unknown feature: %v", err)
	}
}

// Feature flags of the plan: API keys need public_api for every
// operation, an operation's x-messora-feature needs that feature, and the
// error names the feature.
func TestPlanFeatures(t *testing.T) {
	ctx := tenant.WithHostKind(tenant.WithID(context.Background(), uuid.New()), tenant.HostTenant)
	key := &principal.Principal{Kind: principal.KindAPIKey, ID: uuid.New()}
	user := &principal.Principal{Kind: principal.KindUser, ID: uuid.New()}
	off := func(f ...entitlements.Feature) *entitlements.Plan {
		p := entitlements.Default()
		p.Features = map[entitlements.Feature]bool{}
		for _, k := range entitlements.AllFeatures {
			p.Features[k] = true
		}
		for _, k := range f {
			p.Features[k] = false
		}
		return &p
	}
	g := &Guard{}
	for _, c := range []struct {
		name    string
		p       *principal.Principal
		plan    *entitlements.Plan
		feature entitlements.Feature
		want    string // feature key in the error, "" for allowed
	}{
		{"key with public_api", key, off(), "", ""},
		{"key without public_api", key, off(entitlements.PublicAPI), "", "public_api"},
		{"session without public_api", user, off(entitlements.PublicAPI), "", ""},
		{"webhooks op with webhooks", user, off(), entitlements.Webhooks, ""},
		{"webhooks op without webhooks", user, off(entitlements.Webhooks), entitlements.Webhooks, "webhooks"},
		{"key on a webhooks op without webhooks", key, off(entitlements.Webhooks), entitlements.Webhooks, "webhooks"},
		{"no plan (platform)", key, nil, entitlements.Webhooks, ""},
	} {
		r := httptest.NewRequest(http.MethodGet, "/", nil).WithContext(ctx)
		err := g.entitled(httptest.NewRecorder(), r, c.p, c.plan, c.feature)
		if c.want == "" {
			if err != nil {
				t.Errorf("%s: %v", c.name, err)
			}
			continue
		}
		e, ok := apperr.As(err)
		if !ok || e.Status != http.StatusForbidden || e.Code != entitlements.CodeFeatureNotInPlan ||
			len(e.Details) != 1 || e.Details[0].Field != "feature" || e.Details[0].Code != c.want {
			t.Errorf("%s: %+v", c.name, err)
		}
	}
}

// The plan's request budgets replace the defaults for sessions and keys;
// platform sessions keep theirs.
func TestPlanProviderIsAskedForWorkspacePrincipalsOnly(t *testing.T) {
	asked := 0
	g := &Guard{o: Options{Plans: entitlements.ProviderFunc(func(context.Context, uuid.UUID) (entitlements.Plan, error) {
		asked++
		return entitlements.Default(), nil
	})}}
	tctx := tenant.WithHostKind(tenant.WithID(context.Background(), uuid.New()), tenant.HostTenant)
	if p, err := g.plan(tctx, &principal.Principal{Kind: principal.KindAPIKey}); err != nil || p == nil {
		t.Fatalf("workspace key: %v %v", p, err)
	}
	if p, _ := g.plan(tctx, nil); p != nil {
		t.Fatal("anonymous caller got a plan")
	}
	if p, _ := g.plan(tenant.Platform(context.Background()), &principal.Principal{Kind: principal.KindUser, Platform: true}); p != nil {
		t.Fatal("platform session got a plan")
	}
	if asked != 1 {
		t.Fatalf("provider asked %d times", asked)
	}
}

// extPlan is a catalogue plan with the extension system: every moved
// feature follows its extension; active lists the active ones.
func extPlan(active ...string) *entitlements.Plan {
	p := entitlements.Default()
	p.Features = map[entitlements.Feature]bool{}
	for _, k := range entitlements.AllFeatures {
		p.Features[k] = true // frozen, never read for moved features
	}
	p.Extensions = map[string]entitlements.ExtState{}
	for _, k := range active {
		p.Extensions[k] = entitlements.ExtActive
	}
	return &p
}

// extensionRefusal checks err is the 403 EXTENSION_NOT_ACTIVE naming
// feature, extension and state (the feature detail first, preflight F-09).
func extensionRefusal(t *testing.T, name string, err error, feature, key, state string) {
	t.Helper()
	e, ok := apperr.As(err)
	if !ok || e.Status != http.StatusForbidden || e.Code != entitlements.CodeExtensionNotActive || len(e.Details) != 3 ||
		e.Details[0].Field != "feature" || e.Details[0].Code != feature ||
		e.Details[1].Field != "extension" || e.Details[1].Code != key ||
		e.Details[2].Field != "state" || e.Details[2].Code != state {
		t.Errorf("%s: %+v", name, err)
	}
}

// An API key of a workspace without the public-api extension installed is
// refused with EXTENSION_NOT_ACTIVE (state not_installed), not with the
// frozen plan features; an operation's moved feature follows its
// extension the same way.
func TestGuardAPIKeyExtensionNotInstalled(t *testing.T) {
	ctx := tenant.WithHostKind(tenant.WithID(context.Background(), uuid.New()), tenant.HostTenant)
	key := &principal.Principal{Kind: principal.KindAPIKey, ID: uuid.New()}
	user := &principal.Principal{Kind: principal.KindUser, ID: uuid.New()}
	g := &Guard{}
	r := httptest.NewRequest(http.MethodGet, "/", nil).WithContext(ctx)
	extensionRefusal(t, "key without public-api", g.entitled(httptest.NewRecorder(), r, key, extPlan(), ""),
		"public_api", "public-api", "not_installed")
	if err := g.entitled(httptest.NewRecorder(), r, key, extPlan("public-api"), ""); err != nil {
		t.Errorf("key with public-api: %v", err)
	}
	extensionRefusal(t, "webhooks op without webhooks", g.entitled(httptest.NewRecorder(), r, user, extPlan(), entitlements.Webhooks),
		"webhooks", "webhooks", "not_installed")
	paused := extPlan("public-api")
	paused.Extensions["webhooks"] = entitlements.ExtPaused
	extensionRefusal(t, "key on a paused webhooks", g.entitled(httptest.NewRecorder(), r, key, paused, entitlements.Webhooks),
		"webhooks", "webhooks", "paused")
	// Features that did not move keep their code.
	custom := extPlan("public-api")
	custom.Features[entitlements.CustomSMTP] = false
	if e, ok := apperr.As(g.entitled(httptest.NewRecorder(), r, user, custom, entitlements.CustomSMTP)); !ok || e.Code != entitlements.CodeFeatureNotInPlan {
		t.Errorf("custom_smtp: %+v", e)
	}
}

// A connected app (MCP) needs the mcp extension before any pack: a pack
// operation without mcp is refused for mcp, and with mcp but without the
// pack's extension for the pack.
func TestGuardMCPPackRequiresMCP(t *testing.T) {
	ctx := tenant.WithHostKind(tenant.WithID(context.Background(), uuid.New()), tenant.HostTenant)
	app := &principal.Principal{Kind: principal.KindUser, ID: uuid.New(), MCP: &principal.MCP{ClientName: "Claude"}}
	g := &Guard{}
	r := httptest.NewRequest(http.MethodGet, "/", nil).WithContext(ctx)
	extensionRefusal(t, "pack without mcp", g.entitled(httptest.NewRecorder(), r, app, extPlan("mcp-contacts"), entitlements.MCPContacts),
		"mcp_server", "mcp", "not_installed")
	extensionRefusal(t, "mcp without the pack", g.entitled(httptest.NewRecorder(), r, app, extPlan("mcp"), entitlements.MCPContacts),
		"mcp_contacts", "mcp-contacts", "not_installed")
	if err := g.entitled(httptest.NewRecorder(), r, app, extPlan("mcp", "mcp-contacts"), entitlements.MCPContacts); err != nil {
		t.Errorf("mcp with the pack: %v", err)
	}
	// Insights ride on mcp.
	if err := g.entitled(httptest.NewRecorder(), r, app, extPlan("mcp"), entitlements.MCPInsights); err != nil {
		t.Errorf("insights with mcp: %v", err)
	}
}
