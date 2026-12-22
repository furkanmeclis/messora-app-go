//go:build integration

package database_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
	"github.com/furkanmeclis/messora-app-go/migrations"
)

// 00127 builds the plan × extension matrix from the plans' features: the
// extension of a feature the plan has is included, the others purchasable;
// MCP's always-included packs get no row; the plans' features stay as they
// were, and going down drops the new tables and leaves them unchanged.
func TestMatrixSeedFromFeatures(t *testing.T) {
	ctx := context.Background()
	owner := testutil.Postgres(t)
	sqlDB := stdlib.OpenDBFromPool(owner)
	defer sqlDB.Close()
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 125); err != nil {
		t.Fatal(err)
	}
	// A plan without any of the moved features.
	if _, err := owner.Exec(ctx, `INSERT INTO plans (key, name_tr, name_en, features) VALUES ('bare', 'b', 'b', '{"custom_smtp": true}')`); err != nil {
		t.Fatal(err)
	}
	features := func() map[string]string {
		t.Helper()
		rows, err := owner.Query(ctx, `SELECT key, features::text FROM plans ORDER BY key`)
		if err != nil {
			t.Fatal(err)
		}
		out, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (kv [2]string, err error) {
			err = r.Scan(&kv[0], &kv[1])
			return kv, err
		})
		if err != nil {
			t.Fatal(err)
		}
		m := map[string]string{}
		for _, kv := range out {
			m[kv[0]] = kv[1]
		}
		return m
	}
	before := features()

	if _, err := p.UpTo(ctx, 127); err != nil {
		t.Fatal(err)
	}
	state := func(plan, key string) string {
		t.Helper()
		var s string
		err := owner.QueryRow(ctx, `SELECT state FROM extension_plan_rules WHERE plan_key = $1 AND extension_key = $2`, plan, key).Scan(&s)
		if errors.Is(err, pgx.ErrNoRows) {
			return ""
		}
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	for _, c := range []struct{ plan, key, want string }{
		{"growth", "public-api", "included"},
		{"starter", "public-api", "purchasable"},
		{"starter", "webhooks", "included"},
		{"starter", "ai-agents", "included"},
		{"bare", "public-api", "purchasable"},
		{"bare", "mcp", "purchasable"},
		{"bare", "mcp-ai-profiles", "purchasable"},
		// Starter had the pack's feature but not mcp_server (review I-2):
		// the pack is never better than mcp.
		{"starter", "mcp", "purchasable"},
		{"starter", "mcp-ai-profiles", "purchasable"},
		{"growth", "mcp", "included"},
		{"growth", "mcp-ai-profiles", "included"},
		{"growth", "mcp-insights", ""},
		{"growth", "mcp-market", ""},
		{"growth", "mcp-support", ""},
	} {
		if got := state(c.plan, c.key); got != c.want {
			t.Errorf("%s × %s = %q, want %q", c.plan, c.key, got, c.want)
		}
	}
	// Every plan has one row per moved extension, and it agrees with the
	// plan's own feature.
	var plans, rows, wrong int
	if err := owner.QueryRow(ctx, `SELECT count(*) FROM plans`).Scan(&plans); err != nil {
		t.Fatal(err)
	}
	if err := owner.QueryRow(ctx, `SELECT count(*) FROM extension_plan_rules`).Scan(&rows); err != nil {
		t.Fatal(err)
	}
	if rows != plans*14 {
		t.Errorf("%d rows for %d plans, want 14 each", rows, plans)
	}
	if err := owner.QueryRow(ctx, `
		SELECT count(*) FROM extension_plan_rules r JOIN plans p ON p.key = r.plan_key
		WHERE (coalesce(p.features->>replace(CASE r.extension_key WHEN 'mcp' THEN 'mcp_server' ELSE r.extension_key END, '-', '_'), '') = 'true'
		       AND (r.extension_key NOT LIKE 'mcp-%' AND r.extension_key <> 'ai-assistant'
		            OR coalesce(p.features->>'mcp_server', '') = 'true'))
		      <> (r.state = 'included')`).Scan(&wrong); err != nil {
		t.Fatal(err)
	}
	if wrong != 0 {
		t.Errorf("%d matrix rows disagree with the plan's feature", wrong)
	}
	// No plan includes an extension that requires mcp while mcp is not
	// included.
	var orphans int
	if err := owner.QueryRow(ctx, `
		SELECT count(*) FROM extension_plan_rules r JOIN extension_plan_rules m ON m.plan_key = r.plan_key AND m.extension_key = 'mcp'
		WHERE (r.extension_key LIKE 'mcp-%' OR r.extension_key = 'ai-assistant') AND r.state = 'included' AND m.state <> 'included'`).Scan(&orphans); err != nil {
		t.Fatal(err)
	}
	if orphans != 0 {
		t.Errorf("%d included rows whose mcp is not included", orphans)
	}
	if got := features(); !equalMaps(got, before) {
		t.Errorf("plans.features changed:\n got %v\nwant %v", got, before)
	}
	// The registry accepts built-in versions now.
	if _, err := owner.Exec(ctx, `INSERT INTO extension_versions (key, version, kind, runtime, content_hash, manifest, privacy, privacy_version, locales)
		VALUES ('public-api', '1.0.0', 'addon', 'builtin', repeat('a', 64), '{}', '{}', 1, '{}')`); err != nil {
		t.Fatalf("builtin version refused: %v", err)
	}

	if _, err := p.DownTo(ctx, 125); err != nil {
		t.Fatal(err)
	}
	var tables int
	if err := owner.QueryRow(ctx, `SELECT count(*) FROM pg_class WHERE relname IN ('extension_plan_rules', 'tenant_extension_rights')`).Scan(&tables); err != nil || tables != 0 {
		t.Fatalf("%d tables left after down (%v)", tables, err)
	}
	if got := features(); !equalMaps(got, before) {
		t.Errorf("plans.features changed by down: %v", got)
	}
	// The old check is back for new rows; the built-in version stays.
	if _, err := owner.Exec(ctx, `INSERT INTO extension_versions (key, version, kind, runtime, content_hash, manifest, privacy, privacy_version, locales)
		VALUES ('webhooks', '1.0.0', 'addon', 'builtin', repeat('a', 64), '{}', '{}', 1, '{}')`); err == nil || !strings.Contains(err.Error(), "runtime_check") {
		t.Fatalf("builtin after down: %v", err)
	}
	if _, err := p.UpTo(ctx, 127); err != nil {
		t.Fatalf("up again: %v", err)
	}
}

func equalMaps(a, b map[string]string) bool {
	if len(a) != len(b) {
		return false
	}
	for k, v := range a {
		if b[k] != v {
			return false
		}
	}
	return true
}

// Rights are written by the platform role only and read per company; the
// matrix is read by every company and written by the platform role; a
// company has one trial per extension, ever.
func TestExtensionRightsAccess(t *testing.T) {
	tdb := testutil.TenantDB(t)
	ctx := context.Background()
	q := db.New(tdb.App)
	app := tenant.WithID(ctx, tenant.DefaultID)
	pctx := tenant.Platform(ctx)

	rules, err := q.ListPlanRules(app, "growth")
	if err != nil || len(rules) != 14 {
		t.Fatalf("the app role reads %d rules (%v)", len(rules), err)
	}
	for _, stmt := range []string{
		"UPDATE extension_plan_rules SET state = 'hidden'",
		"INSERT INTO tenant_extension_rights (extension_key, source, starts_at) VALUES ('mcp', 'admin', now())",
	} {
		if _, err := tdb.App.Exec(app, stmt); err == nil || !strings.Contains(err.Error(), "permission denied") {
			t.Errorf("%s: %v, want permission denied", stmt, err)
		}
	}
	if _, err := q.UpsertPlanRule(pctx, db.UpsertPlanRuleParams{PlanKey: "growth", ExtensionKey: "mcp", State: "hidden"}); err != nil {
		t.Fatalf("platform matrix write: %v", err)
	}

	// The platform role writes one company's rights inside a transaction
	// scoped to it.
	now := time.Now().UTC().Truncate(time.Microsecond)
	insert := func(key, source string, ends *time.Time) error {
		tx, err := tdb.App.Begin(pctx)
		if err != nil {
			return err
		}
		defer func() { _ = tx.Rollback(pctx) }()
		if _, err := tx.Exec(pctx, "SELECT set_config('app.tenant_id', $1, true)", tenant.DefaultID.String()); err != nil {
			return err
		}
		if _, err := db.New(tx).InsertRight(pctx, db.InsertRightParams{ExtensionKey: key, Source: source, StartsAt: now.Add(-time.Hour),
			EndsAt: ends, Discount: []byte(`{}`)}); err != nil {
			return err
		}
		return tx.Commit(pctx)
	}
	soon, past, early := now.Add(time.Hour), now.Add(-time.Minute), now.Add(-2*time.Hour)
	if err := insert("mcp", "trial", &soon); err != nil {
		t.Fatal(err)
	}
	if err := insert("public-api", "admin", nil); err != nil {
		t.Fatal(err)
	}
	if err := insert("webhooks", "promo", &past); err != nil {
		t.Fatal(err)
	}
	if err := insert("mcp", "trial", nil); err == nil || !strings.Contains(err.Error(), "tenant_extension_rights_one_trial") {
		t.Fatalf("second trial: %v", err)
	}
	if err := insert("mcp", "grace", &early); err == nil || !strings.Contains(err.Error(), "tenant_extension_rights_window") {
		t.Fatalf("ends before it starts: %v", err)
	}

	rights, err := q.ListRightsAt(app, now)
	if err != nil {
		t.Fatal(err)
	}
	var keys []string
	for _, r := range rights {
		keys = append(keys, r.ExtensionKey+"/"+r.Source)
	}
	if strings.Join(keys, ",") != "mcp/trial,public-api/admin" {
		t.Errorf("rights at now: %v", keys)
	}
	if used, err := q.TrialUsed(app, "mcp"); err != nil || !used {
		t.Errorf("trial used mcp: %v %v", used, err)
	}
	if used, err := q.TrialUsed(app, "webhooks"); err != nil || used {
		t.Errorf("trial used webhooks: %v %v", used, err)
	}
	// Another company sees none of them.
	var other int
	if err := tdb.Owner.QueryRow(ctx, `INSERT INTO tenants (id, slug, name) VALUES ('0193a000-0000-7000-8000-0000000000b7', 'rights-other', 'Other') RETURNING 1`).Scan(&other); err != nil {
		t.Fatal(err)
	}
	octx := tenant.WithID(ctx, uuid.MustParse("0193a000-0000-7000-8000-0000000000b7"))
	if rights, err := q.ListRightsAt(octx, now); err != nil || len(rights) != 0 {
		t.Errorf("another company reads %d rights (%v)", len(rights), err)
	}
}
