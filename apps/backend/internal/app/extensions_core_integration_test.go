//go:build integration

package app

import (
	"context"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/builtin"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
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
