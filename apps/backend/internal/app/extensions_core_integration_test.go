//go:build integration

package app

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/builtin"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/modules/extensions"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// versionStates is every stored version's state by key (one version per
// key here).
func versionStates(t *testing.T, tdb *testutil.DB) map[string]string {
	t.Helper()
	rows, err := tdb.Owner.Query(context.Background(), `SELECT key, state FROM extension_versions`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var k, s string
		if err := rows.Scan(&k, &s); err != nil {
			t.Fatal(err)
		}
		out[k] = s
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	return out
}

// installBuiltins installs every live built-in extension in tenant id, as
// the owner does by hand for existing workspaces before Stage 1 reaches
// them (preflight F-01): moved features then follow the plan matrix,
// which 00127 seeded from the plans' features. The harness does it for
// the tenants it creates; tests of the extension states use their own.
// ClickFix came later and no workspace has it until its owner installs it.
func installBuiltins(t *testing.T, owner *pgxpool.Pool, id uuid.UUID) {
	t.Helper()
	if _, err := owner.Exec(context.Background(), `INSERT INTO extension_installations (tenant_id, extension_key, version, language)
		SELECT $1, key, version, 'en' FROM extension_versions WHERE runtime = 'builtin' AND state = 'live' AND key <> 'clickfix'
		ON CONFLICT DO NOTHING`, id); err != nil {
		t.Fatal(err)
	}
}

// `messora migrate` publishes the built-in extensions live from the main
// app's embedded copy, without the extensions service: a draft an older
// service stored goes live, an admin's disabled stays, a second run
// changes nothing. The service leaves built-ins to the main app
// (preflight F-02, F-03).
func TestPublishBuiltinsAtStart(t *testing.T) {
	tdb := testutil.TenantDB(t)
	ctx := context.Background()
	exts, err := builtin.Load()
	if err != nil {
		t.Fatal(err)
	}
	byKey := map[string]registry.Extension{}
	for _, e := range exts {
		byKey[e.Key] = e
	}
	if len(byKey) != 23 {
		t.Fatalf("%d built-ins", len(byKey))
	}
	// An older extensions service stored webhooks as a draft; an admin
	// disabled mcp-library.
	if _, err := registry.Publish(ctx, tdb.Owner, []registry.Extension{byKey["webhooks"], byKey["mcp-library"]}, registry.StateDraft); err != nil {
		t.Fatal(err)
	}
	if _, err := tdb.Owner.Exec(ctx, `UPDATE extension_versions SET state = 'disabled' WHERE key = 'mcp-library'`); err != nil {
		t.Fatal(err)
	}

	results, err := builtin.PublishBuiltins(ctx, tdb.Owner)
	if err != nil {
		t.Fatal(err)
	}
	outcomes := map[string]registry.Outcome{}
	for _, r := range results {
		outcomes[r.Key] = r.Outcome
	}
	// The 17 built-ins (İYS, the knowledge base and ClickFix included), the 6 of the Departmanlar package
	// and the 12 bundled ready-automation packs.
	if len(outcomes) != 35 || outcomes["automation-welcome"] != registry.Published || outcomes["webhooks"] != registry.Promoted || outcomes["mcp-library"] != registry.Unchanged ||
		outcomes["public-api"] != registry.Published || outcomes["mcp-ai-profiles"] != registry.Published {
		t.Fatalf("first run: %v", outcomes)
	}
	states := versionStates(t, tdb)
	for key := range byKey {
		want := registry.StateLive
		if key == "mcp-library" {
			want = registry.StateDisabled
		}
		if states[key] != want {
			t.Errorf("%s: %q, want %q", key, states[key], want)
		}
	}
	for _, key := range []string{"woocommerce", "ecommerce-starter", "twenty"} {
		if _, ok := states[key]; ok {
			t.Errorf("%s published by the main app", key)
		}
	}
	var settings int
	if err := tdb.Owner.QueryRow(ctx, `SELECT count(*) FROM extension_settings WHERE key = ANY($1)`, keysOf(byKey)).Scan(&settings); err != nil || settings != 23 {
		t.Fatalf("extension_settings rows %d %v", settings, err)
	}

	// An admin hides a built-in (draft) and disables another: the next
	// runs leave both as the admin set them.
	if _, err := tdb.Owner.Exec(ctx, `UPDATE extension_versions SET state = 'draft', state_changed_at = now() WHERE key = 'public-api'`); err != nil {
		t.Fatal(err)
	}
	if _, err := tdb.Owner.Exec(ctx, `UPDATE extension_versions SET state = 'disabled', state_changed_at = now() WHERE key = 'ai-agents'`); err != nil {
		t.Fatal(err)
	}
	// Again: nothing to do.
	for run := 0; run < 2; run++ {
		results, err = builtin.PublishBuiltins(ctx, tdb.Owner)
		if err != nil {
			t.Fatal(err)
		}
		for _, r := range results {
			if r.Outcome != registry.Unchanged {
				t.Errorf("run %d %s: %s %s", run+2, r.Key, r.Outcome, r.Reason)
			}
		}
	}
	if states := versionStates(t, tdb); states["public-api"] != registry.StateDraft || states["ai-agents"] != registry.StateDisabled {
		t.Fatalf("the admin's states: public-api %q, ai-agents %q", states["public-api"], states["ai-agents"])
	}

	// The extensions service publishes the rest and skips the built-ins.
	repo, err := registry.LoadDir(repoRegistryDir)
	if err != nil {
		t.Fatal(err)
	}
	results, err = registry.PublishWith(ctx, tdb.App, repo, registry.Options{State: registry.StateDraft, SkipBuiltin: true})
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range results {
		_, isBuiltin := byKey[r.Key]
		isBuiltin = isBuiltin || strings.HasPrefix(r.Key, "automation-")
		switch {
		case isBuiltin && (r.Outcome != registry.Skipped || r.Reason == ""):
			t.Errorf("service and %s: %s %q", r.Key, r.Outcome, r.Reason)
		case r.Key == "ecommerce-starter" && r.Outcome != registry.Published:
			t.Errorf("service and ecommerce-starter: %s", r.Outcome)
		}
	}
	if states := versionStates(t, tdb); states["ecommerce-starter"] != registry.StateDraft || states["webhooks"] != registry.StateLive {
		t.Fatalf("after the service: %v", states)
	}
}

func keysOf(m map[string]registry.Extension) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}

// The plan provider reads extension activity from PostgreSQL: the
// installation, the plan matrix, rights valid now and the installation's
// status decide the moved features (Task 1.3).
func TestDBProviderExtensions(t *testing.T) {
	tdb := testutil.TenantDB(t)
	ctx := context.Background()
	if _, err := builtin.PublishBuiltins(ctx, tdb.Owner); err != nil {
		t.Fatal(err)
	}
	id := tenant.DefaultID
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := tdb.Owner.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("%s: %v", sql, err)
		}
	}
	exec(`UPDATE tenants SET plan_key = 'growth' WHERE id = $1`, id)
	p := entitlements.NewDBProvider(tdb.App, nil)
	state := func(step string) entitlements.Plan {
		t.Helper()
		p.InvalidateAll()
		pl, err := p.Limits(ctx, id)
		if err != nil {
			t.Fatalf("%s: %v", step, err)
		}
		return pl
	}

	// Not installed yet.
	pl := state("not installed")
	if pl.Extension("public-api") != entitlements.ExtNotInstalled || pl.Has(entitlements.PublicAPI) {
		t.Fatalf("not installed: %v", pl.Extensions)
	}
	if e, ok := apperr.As(pl.Require(entitlements.PublicAPI)); !ok || e.Code != entitlements.CodeExtensionNotActive {
		t.Fatalf("require: %v", pl.Require(entitlements.PublicAPI))
	}
	// Installed, included in growth by the matrix: active.
	exec(`INSERT INTO extension_installations (tenant_id, extension_key, version, language) VALUES ($1, 'public-api', '1.0.0', 'en')`, id)
	if pl := state("included"); pl.Extension("public-api") != entitlements.ExtActive || !pl.Has(entitlements.PublicAPI) {
		t.Fatalf("included: %v", pl.Extensions)
	}
	// The matrix makes it purchasable and there is no right.
	exec(`UPDATE extension_plan_rules SET state = 'purchasable' WHERE plan_key = 'growth' AND extension_key = 'public-api'`)
	if pl := state("purchasable"); pl.Extension("public-api") != entitlements.ExtNotEntitled || pl.Has(entitlements.PublicAPI) {
		t.Fatalf("purchasable: %v", pl.Extensions)
	}
	// A purchase that has ended does not entitle it…
	exec(`INSERT INTO tenant_extension_rights (tenant_id, extension_key, source, starts_at, ends_at)
		VALUES ($1, 'public-api', 'purchase', now() - interval '2 days', now() - interval '1 day')`, id)
	if pl := state("ended right"); pl.Extension("public-api") != entitlements.ExtNotEntitled {
		t.Fatalf("ended right: %v", pl.Extensions)
	}
	// …one valid now does.
	exec(`INSERT INTO tenant_extension_rights (tenant_id, extension_key, source, starts_at, ends_at)
		VALUES ($1, 'public-api', 'purchase', now() - interval '1 hour', now() + interval '30 days')`, id)
	if pl := state("valid right"); pl.Extension("public-api") != entitlements.ExtActive {
		t.Fatalf("valid right: %v", pl.Extensions)
	}
	// A paused installation.
	exec(`UPDATE extension_installations SET status = 'paused' WHERE tenant_id = $1 AND extension_key = 'public-api'`, id)
	if pl := state("paused"); pl.Extension("public-api") != entitlements.ExtPaused || pl.Has(entitlements.PublicAPI) {
		t.Fatalf("paused: %v", pl.Extensions)
	}
	// A pack whose main (mcp) is not installed.
	exec(`INSERT INTO extension_installations (tenant_id, extension_key, version, language) SELECT $1, key, version, 'en' FROM extension_versions WHERE key = 'mcp-contacts'`, id)
	exec(`UPDATE extension_plan_rules SET state = 'included' WHERE plan_key = 'growth' AND extension_key = 'mcp-contacts'`)
	if pl := state("requires"); pl.Extension("mcp-contacts") != entitlements.ExtRequiresInactive || pl.Has(entitlements.MCPContacts) {
		t.Fatalf("requires: %v", pl.Extensions)
	}
	// A tenant without a plan keeps its features.
	exec(`UPDATE tenants SET plan_key = NULL WHERE id = $1`, id)
	if pl := state("no plan"); pl.Extensions != nil || !pl.Has(entitlements.PublicAPI) {
		t.Fatalf("no plan: %+v", pl)
	}
}

// A workspace that installed the assistant before it was called Ora keeps
// it: the newer version brings the name and the icon and asks for nothing,
// neither an installation nor a new consent.
func TestAssistantRenameKeepsInstallations(t *testing.T) {
	m := newMarketCase(t)
	m.rule("growth", "mcp", "included")
	m.rule("growth", "ai-assistant", "included")
	m.h.ownerExec(`INSERT INTO extension_versions (key, version, kind, runtime, categories, content_hash, manifest, privacy, privacy_version, content, locales, guides, icon, state, published_at)
		SELECT key, '1.0.0', kind, runtime, categories, repeat('0', 64), jsonb_set(manifest, '{version}', '"1.0.0"'), privacy, privacy_version, content,
			jsonb_set(locales, '{en,name}', '"AI assistant"'), guides, icon, 'live', now() - interval '30 days' FROM extension_versions WHERE key = 'ai-assistant'`)
	m.h.ownerExec(`UPDATE extension_installations SET version = '1.0.0' WHERE tenant_id = $1 AND extension_key = 'ai-assistant'`, m.h.tenantID)
	m.h.svc.planDB.Invalidate(m.h.tenantID)

	e := m.listed("ai-assistant")
	if e == nil || e["name"] != "Ora – Messora’s AI assistant" {
		t.Fatalf("the Market lists %v", e)
	}
	r := m.h.do(call{method: "GET", path: "/api/v1/assistant/info", token: m.tok})
	m.h.expect(r, 200, "")
	if r.data()["in_plan"] != true {
		t.Fatalf("the assistant stopped with the update: %v", r.data())
	}
	if got := m.detail("ai-assistant")["privacy"].(map[string]any)["version"]; got != float64(1) {
		t.Fatalf("the declaration asks again: version %v", got)
	}
	if !m.installed("ai-assistant") {
		t.Fatal("the installation is gone")
	}
}

// marketCase is a workspace on growth whose owner uses the Market, with
// every built-in installed by the harness (Task 1.4).
type marketCase struct {
	h   *harness
	tok string
}

func newMarketCase(t *testing.T) marketCase {
	t.Helper()
	h := newHarness(t)
	h.setPlan(h.tenantID, "growth", "")
	m := marketCase{h: h, tok: h.ownerSession("market-owner@messora.test", "Market Owner")}
	return m
}

// rule sets plan's matrix cell for key and drops every cached plan.
func (m marketCase) rule(plan, key, state string) {
	m.h.t.Helper()
	m.h.ownerExec(`INSERT INTO extension_plan_rules (plan_key, extension_key, state) VALUES ($1, $2, $3)
		ON CONFLICT (plan_key, extension_key) DO UPDATE SET state = EXCLUDED.state`, plan, key, state)
	m.h.svc.planDB.InvalidateAll()
}

// remove deletes the installations of keys behind the API's back (a
// workspace that never installed them).
func (m marketCase) remove(keys ...string) {
	m.h.t.Helper()
	m.h.ownerExec(`DELETE FROM extension_installations WHERE tenant_id = $1 AND extension_key = ANY($2)`, m.h.tenantID, keys)
	m.h.svc.planDB.Invalidate(m.h.tenantID)
}

func (m marketCase) detail(key string) map[string]any {
	m.h.t.Helper()
	r := m.h.do(call{method: "GET", path: "/api/v1/extensions/" + key, token: m.tok})
	m.h.expect(r, 200, "")
	return r.data()
}

func (m marketCase) install(key string) resp {
	m.h.t.Helper()
	pv := m.detail(key)["privacy"].(map[string]any)["version"]
	return m.h.do(call{method: "POST", path: "/api/v1/extensions/" + key + "/installation", token: m.tok,
		body: map[string]any{"accept_privacy": true, "privacy_version": pv}})
}

func (m marketCase) uninstall(key string) resp {
	m.h.t.Helper()
	return m.h.do(call{method: "DELETE", path: "/api/v1/extensions/" + key + "/installation", token: m.tok})
}

func (m marketCase) installed(key string) bool {
	m.h.t.Helper()
	return m.h.ownerCount(`SELECT count(*) FROM extension_installations WHERE tenant_id = $1 AND extension_key = $2`, m.h.tenantID, key) == 1
}

// listed is key's entry in the Market list (nil when not listed).
func (m marketCase) listed(key string) map[string]any {
	m.h.t.Helper()
	r := m.h.do(call{method: "GET", path: "/api/v1/extensions", token: m.tok})
	m.h.expect(r, 200, "")
	for _, raw := range r.list() {
		if e := raw.(map[string]any); e["key"] == key {
			return e
		}
	}
	return nil
}

// details are the codes of an error's details for field.
func details(r resp, field string) []string {
	var out []string
	errBody, _ := r.body["error"].(map[string]any)
	list, _ := errBody["details"].([]any)
	for _, raw := range list {
		if d, ok := raw.(map[string]any); ok && d["field"] == field {
			out = append(out, d["code"].(string))
		}
	}
	return out
}

// An included built-in installs with one click; removing it deletes only
// the installation and keeps the workspace's rights.
func TestInstallIncludedOK(t *testing.T) {
	m := newMarketCase(t)
	m.rule("growth", "public-api", "included")
	m.h.ownerExec(`INSERT INTO tenant_extension_rights (tenant_id, extension_key, source, starts_at)
		VALUES ($1, 'public-api', 'admin', now() - interval '1 hour')`, m.h.tenantID)
	r := m.uninstall("public-api")
	m.h.expect(r, 200, "")
	if len(r.data()["removed"].([]any)) != 0 || len(r.data()["kept"].([]any)) != 0 || m.installed("public-api") {
		t.Fatalf("uninstall: %s", r.raw)
	}
	if n := m.h.ownerCount(`SELECT count(*) FROM tenant_extension_rights WHERE tenant_id = $1 AND extension_key = 'public-api'`, m.h.tenantID); n != 1 {
		t.Fatalf("rights after removing: %d", n)
	}
	if o := m.detail("public-api")["offer"].(map[string]any); o["state"] != "included" || o["package"] != nil {
		t.Fatalf("offer: %v", o)
	}
	m.h.expect(m.install("public-api"), 201, "")
	if !m.installed("public-api") {
		t.Fatal("not installed")
	}
}

// A plan that does not offer an extension refuses installing it with 409
// EXTENSION_NOT_OFFERED (not 403: store app 1.0.1 reads an unknown 403 as
// a role refusal) and names the plans that include it.
func TestInstallHiddenRefused(t *testing.T) {
	m := newMarketCase(t)
	m.rule("growth", "ai-agents", "hidden")
	m.rule("pro", "ai-agents", "included")
	m.remove("ai-agents")
	r := m.install("ai-agents")
	m.h.expect(r, 409, extensions.CodeNotOffered)
	if !slices.Contains(details(r, "included_in"), "pro") || !slices.Equal(details(r, "extension"), []string{"ai-agents"}) {
		t.Fatalf("details: %s", r.raw)
	}
	if m.installed("ai-agents") {
		t.Fatal("installed")
	}
}

// A hidden extension is still listed, locked: its offer says hidden and
// names the plans that include it (the upgrade hint).
func TestHiddenListedLocked(t *testing.T) {
	m := newMarketCase(t)
	m.rule("growth", "webhooks", "hidden")
	m.rule("pro", "webhooks", "included")
	m.remove("webhooks")
	e := m.listed("webhooks")
	if e == nil {
		t.Fatal("a hidden extension is not listed")
	}
	o := e["offer"].(map[string]any)
	in, _ := o["included_in"].([]any)
	if o["state"] != "hidden" || !slices.Contains(in, any("pro")) || slices.Contains(in, any("growth")) {
		t.Fatalf("offer: %v", o)
	}
	if d := m.detail("webhooks")["offer"].(map[string]any); d["state"] != "hidden" {
		t.Fatalf("detail offer: %v", d)
	}
	// A pack names its requirement and its package.
	if o := m.listed("mcp-contacts")["offer"].(map[string]any); o["package"] != "mcp" || !slices.Equal(o["requires"].([]any), []any{"mcp"}) {
		t.Fatalf("pack offer: %v", o)
	}
}

// A purchasable extension needs a right: without one 409
// EXTENSION_PURCHASE_REQUIRED; with one (here the platform's) it is owned
// and installs.
func TestInstallPurchasableWithoutRight(t *testing.T) {
	m := newMarketCase(t)
	m.rule("growth", "public-api", "purchasable")
	m.remove("public-api")
	if o := m.detail("public-api")["offer"].(map[string]any); o["state"] != "purchasable" {
		t.Fatalf("offer: %v", o)
	}
	r := m.install("public-api")
	m.h.expect(r, 409, extensions.CodePurchaseRequired)
	if m.installed("public-api") {
		t.Fatal("installed without a right")
	}
	m.h.ownerExec(`INSERT INTO tenant_extension_rights (tenant_id, extension_key, source, starts_at, ends_at)
		VALUES ($1, 'public-api', 'admin', now() - interval '1 hour', now() + interval '30 days')`, m.h.tenantID)
	m.h.svc.planDB.Invalidate(m.h.tenantID)
	if o := m.detail("public-api")["offer"].(map[string]any); o["state"] != "owned" {
		t.Fatalf("offer with a right: %v", o)
	}
	m.h.expect(m.install("public-api"), 201, "")
}

// A sub-extension needs its main one installed first.
func TestInstallRequiresMain(t *testing.T) {
	m := newMarketCase(t)
	m.rule("growth", "mcp", "included")
	m.rule("growth", "mcp-contacts", "included")
	m.remove("mcp", "mcp-contacts")
	r := m.install("mcp-contacts")
	m.h.expect(r, 409, extensions.CodeRequires)
	if !slices.Equal(details(r, "missing"), []string{"mcp"}) || m.installed("mcp-contacts") {
		t.Fatalf("requires: %s", r.raw)
	}
	m.h.expect(m.install("mcp"), 201, "")
	m.h.expect(m.install("mcp-contacts"), 201, "")
}

// The main extension stays while sub-extensions are installed: 409
// EXTENSION_HAS_DEPENDENTS names them; once they are gone it is removed.
func TestUninstallMainWithDependents(t *testing.T) {
	m := newMarketCase(t)
	r := m.uninstall("mcp")
	m.h.expect(r, 409, extensions.CodeHasDependents)
	deps := details(r, "dependents")
	want := []string{"ai-assistant", "mcp-ai-profiles", "mcp-automations", "mcp-campaigns", "mcp-contacts", "mcp-departments",
		"mcp-inbox", "mcp-library", "mcp-messaging", "mcp-templates", "mcp-tickets", "mcp-webhooks"}
	if !slices.Equal(deps, want) || !m.installed("mcp") {
		t.Fatalf("dependents %v (%s)", deps, r.raw)
	}
	for _, k := range want {
		m.h.expect(m.uninstall(k), 200, "")
	}
	m.h.expect(m.uninstall("mcp"), 200, "")
	if m.installed("mcp") {
		t.Fatal("mcp still installed")
	}
}

// Installing and removing drop the workspace's cached plan: the extension
// is active at once, not after the cache's TTL.
func TestInstallInvalidatesPlan(t *testing.T) {
	m := newMarketCase(t)
	m.rule("growth", "public-api", "included")
	pv := m.detail("public-api")["privacy"].(map[string]any)["version"].(float64)

	// The service tells its invalidator which tenant changed.
	var got []uuid.UUID
	svc := extensions.New(m.h.pool, extensions.Options{Plans: func() entitlements.Provider { return m.h.svc.plans },
		Invalidate: func(ids ...uuid.UUID) { got = append(got, ids...) }})
	m.remove("public-api")
	if _, created, err := svc.Install(m.h.ctx(), extensions.Install{Key: "public-api", PrivacyVersion: int64(pv)}); err != nil || !created {
		t.Fatalf("install: %v %v", created, err)
	}
	if _, err := svc.Restore(m.h.ctx(), "public-api", nil); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Uninstall(m.h.ctx(), "public-api", false); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(got, []uuid.UUID{m.h.tenantID, m.h.tenantID, m.h.tenantID}) {
		t.Fatalf("invalidated %v (install, restore, uninstall)", got)
	}
	// A refusal changes nothing and drops nothing.
	if _, err := svc.Uninstall(m.h.ctx(), "mcp", false); err == nil || len(got) != 3 {
		t.Fatalf("refused uninstall: %v, invalidated %v", err, got)
	}

	// The server's plan cache: read (not installed) and cached; the API
	// installs; the next read sees it active.
	plan := func() entitlements.Plan {
		t.Helper()
		pl, err := m.h.svc.planDB.Limits(context.Background(), m.h.tenantID)
		if err != nil {
			t.Fatal(err)
		}
		return pl
	}
	if st := plan().Extension("public-api"); st != entitlements.ExtNotInstalled {
		t.Fatalf("before: %s", st)
	}
	m.h.expect(m.install("public-api"), 201, "")
	if st := plan().Extension("public-api"); st != entitlements.ExtActive {
		t.Fatalf("after installing: %s", st)
	}
	m.h.expect(m.uninstall("public-api"), 200, "")
	if st := plan().Extension("public-api"); st != entitlements.ExtNotInstalled {
		t.Fatalf("after removing: %s", st)
	}
}

// No platform switch hides a built-in: MCP, its packs and the assistant are
// in every workspace's Market.
func TestMarketListsEveryBuiltin(t *testing.T) {
	m := newMarketCase(t)
	for _, k := range []string{"mcp", "mcp-inbox", "ai-assistant", "public-api", "webhooks"} {
		if m.listed(k) == nil {
			t.Fatalf("%s is not listed", k)
		}
	}
}

// Removing a content pack that another installed extension requires is
// refused before Meta is asked anything; once nothing requires it, the
// same removal deletes its Meta template (Task 1.4 fix round, M-1).
func TestRefusedUninstallLeavesMeta(t *testing.T) {
	h := newHarness(t)
	tok, _ := h.connect()
	exts, err := registry.LoadDir(repoRegistryDir)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := registry.Publish(context.Background(), h.pool, exts, registry.StateLive); err != nil {
		t.Fatal(err)
	}
	const base = "/api/v1/extensions/ecommerce-starter"
	d := h.do(call{method: "GET", path: base, token: tok})
	h.expect(d, 200, "")
	h.expect(h.do(call{method: "POST", path: base + "/installation", token: tok, body: map[string]any{"accept_privacy": true,
		"privacy_version": d.data()["privacy"].(map[string]any)["version"], "content_language": "en"}}), 201, "")
	// The pack's draft is submitted to Meta.
	acc := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: tok}).list()[0].(map[string]any)["id"]
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: tok, body: map[string]any{
		"account_id": acc, "name": "order_confirmation", "language": "en", "category": "UTILITY",
		"components": []any{map[string]any{"type": "BODY", "text": "Thanks"}}}}), 201, "")
	// An installed extension requires the pack.
	h.ownerExec(`INSERT INTO extension_versions (key, version, kind, runtime, categories, content_hash, manifest, privacy, privacy_version, content, locales, guides, icon, state)
		SELECT 'starter-addon', version, kind, runtime, categories, repeat('b', 64), jsonb_set(manifest, '{requires}', '["ecommerce-starter"]'),
		       privacy, privacy_version, content, locales, guides, icon, 'live'
		FROM extension_versions WHERE key = 'webhooks' LIMIT 1`)
	h.ownerExec(`INSERT INTO extension_installations (tenant_id, extension_key, version, language)
		SELECT $1, key, version, 'en' FROM extension_versions WHERE key = 'starter-addon'`, h.tenantID)

	var deleted []uuid.UUID
	svc := extensions.New(h.pool, extensions.Options{Plans: func() entitlements.Provider { return h.svc.plans },
		DeleteTemplate: func(_ context.Context, id uuid.UUID) error { deleted = append(deleted, id); return nil }})
	ctx := principal.With(h.ctx(), &principal.Principal{Kind: principal.KindUser})
	_, err = svc.Uninstall(ctx, "ecommerce-starter", true)
	if e, ok := apperr.As(err); !ok || e.Code != extensions.CodeHasDependents {
		t.Fatalf("want EXTENSION_HAS_DEPENDENTS, got %v", err)
	}
	if len(deleted) != 0 || h.count(`SELECT count(*) FROM message_templates WHERE name = 'order_confirmation'`) != 1 {
		t.Fatalf("Meta touched by a refused removal: %v", deleted)
	}
	// Nothing requires it any more: the removal reaches Meta.
	h.ownerExec(`DELETE FROM extension_installations WHERE tenant_id = $1 AND extension_key = 'starter-addon'`, h.tenantID)
	out, err := svc.Uninstall(ctx, "ecommerce-starter", true)
	if err != nil || len(deleted) != 1 || len(out.MetaDeleted) != 1 {
		t.Fatalf("removal: %v, deleted %v, %+v", err, deleted, out.MetaDeleted)
	}
}

// A workspace on the default plan (no catalogue plan, no extension
// system) installs a built-in whose old feature its plan has.
func TestDefaultPlanInstallsBuiltin(t *testing.T) {
	m := newMarketCase(t)
	m.h.ownerExec(`UPDATE tenants SET plan_key = NULL WHERE id = $1`, m.h.tenantID)
	m.h.svc.planDB.InvalidateAll()
	m.remove("public-api")
	if o := m.detail("public-api")["offer"].(map[string]any); o["state"] != "included" {
		t.Fatalf("offer: %v", o)
	}
	m.h.expect(m.install("public-api"), 201, "")
	if !m.installed("public-api") {
		t.Fatal("not installed")
	}
}

// Installing and removing in one workspace run one at a time: an install
// waits while another transaction holds the workspace's installations
// lock (Task 1.4 fix round, I-1).
func TestInstallWaitsForTheInstallationsLock(t *testing.T) {
	m := newMarketCase(t)
	m.rule("growth", "public-api", "included")
	pv := m.detail("public-api")["privacy"].(map[string]any)["version"].(float64)
	m.remove("public-api")

	ctx := m.h.ctx()
	tx, err := m.h.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := extensions.LockInstallations(ctx, tx); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() {
		_, _, err := m.h.svc.market.Install(ctx, extensions.Install{Key: "public-api", PrivacyVersion: int64(pv)})
		done <- err
	}()
	select {
	case err := <-done:
		t.Fatalf("installed while the lock was held: %v", err)
	case <-time.After(500 * time.Millisecond):
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("install after the lock: %v", err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal(errors.New("install still waiting after the lock was released"))
	}
	if !m.installed("public-api") {
		t.Fatal("not installed")
	}
}
