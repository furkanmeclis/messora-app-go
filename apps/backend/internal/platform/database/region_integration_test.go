//go:build integration

package database_test

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"github.com/furkanmeclis/messora-app-go/internal/testutil"
	"github.com/furkanmeclis/messora-app-go/migrations"
)

// 00150 gives every company and user a region: a company takes its billing
// profile's country (else TR), a person the region of the company of their
// oldest active membership (else TR); lower-case codes are refused.
func TestRegionColumnsBackfill(t *testing.T) {
	ctx := context.Background()
	owner := testutil.Postgres(t)
	sqlDB := stdlib.OpenDBFromPool(owner)
	defer sqlDB.Close()
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 131); err != nil {
		t.Fatal(err)
	}
	const (
		de = "0193a000-0000-7000-8000-0000000000d1"
		tr = "0193a000-0000-7000-8000-0000000000d2"
	)
	seed := `
INSERT INTO tenants (id, slug, name) VALUES ('` + de + `', 'berlin', 'Berlin'), ('` + tr + `', 'izmir', 'Izmir');
SELECT set_config('app.tenant_id', '` + de + `', false);
INSERT INTO billing_profiles (kind, title, tax_number, address, country, email)
  VALUES ('company', 'Berlin GmbH', '1234567890', 'Unter den Linden 1', 'DE', 'billing@example.com');
WITH u AS (INSERT INTO users (email, name, password_hash) VALUES ('de@example.com', 'De', 'x') RETURNING id)
INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, roles r WHERE r.key = 'owner';
INSERT INTO users (email, name, password_hash) VALUES ('lonely@example.com', 'Lonely', 'x');
RESET app.tenant_id;`
	if _, err := owner.Exec(ctx, seed); err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 150); err != nil {
		t.Fatal(err)
	}
	tenantRegion := func(id string) string {
		t.Helper()
		var c, s string
		if err := owner.QueryRow(ctx, `SELECT country, country_source FROM tenants WHERE id = $1`, id).Scan(&c, &s); err != nil {
			t.Fatal(err)
		}
		return c + "/" + s
	}
	if got := tenantRegion(de); got != "DE/backfill" {
		t.Errorf("billing profile in DE: %s", got)
	}
	if got := tenantRegion(tr); got != "TR/backfill" {
		t.Errorf("no billing profile: %s", got)
	}
	userRegion := func(email string) string {
		t.Helper()
		var c string
		if err := owner.QueryRow(ctx, `SELECT country FROM users WHERE email = $1`, email).Scan(&c); err != nil {
			t.Fatal(err)
		}
		return c
	}
	if got := userRegion("de@example.com"); got != "DE" {
		t.Errorf("member of the DE company: %s", got)
	}
	if got := userRegion("lonely@example.com"); got != "TR" {
		t.Errorf("no membership: %s", got)
	}
	var forced bool
	if err := owner.QueryRow(ctx, `SELECT relforcerowsecurity FROM pg_class WHERE relname = 'billing_profiles'`).Scan(&forced); err != nil || !forced {
		t.Errorf("billing_profiles row-level security is forced again: %v %v", forced, err)
	}
	if _, err := owner.Exec(ctx, `UPDATE tenants SET country = 'tr' WHERE id = $1`, tr); err == nil {
		t.Error("a lower-case country is refused")
	}
	if _, err := owner.Exec(ctx, `UPDATE users SET country = 'de' WHERE email = 'de@example.com'`); err == nil {
		t.Error("a lower-case user country is refused")
	}
	if _, err := owner.Exec(ctx, `UPDATE tenants SET country_source = 'guess' WHERE id = $1`, tr); err == nil {
		t.Error("an unknown source is refused")
	}
	if _, err := p.DownTo(ctx, 131); err != nil {
		t.Fatal(err)
	}
}
