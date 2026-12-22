//go:build integration

package app

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/builtin"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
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
func installBuiltins(t *testing.T, owner *pgxpool.Pool, id uuid.UUID) {
	t.Helper()
	if _, err := owner.Exec(context.Background(), `INSERT INTO extension_installations (tenant_id, extension_key, version, language)
		SELECT $1, key, version, 'en' FROM extension_versions WHERE runtime = 'builtin' AND state = 'live'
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
	if len(byKey) != 14 {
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
	if len(outcomes) != 14 || outcomes["webhooks"] != registry.Promoted || outcomes["mcp-library"] != registry.Unchanged ||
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
	if err := tdb.Owner.QueryRow(ctx, `SELECT count(*) FROM extension_settings WHERE key = ANY($1)`, keysOf(byKey)).Scan(&settings); err != nil || settings != 14 {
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
	exec(`INSERT INTO extension_installations (tenant_id, extension_key, version, language) VALUES ($1, 'mcp-contacts', '1.0.0', 'en')`, id)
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
