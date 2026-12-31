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

// 00406 queues one delayed task for every workspace customers wrote to, each
// under its own tenant, and none for the others.
func TestMigrationQueuesPastOptOutRequests(t *testing.T) {
	ctx := context.Background()
	owner := testutil.Postgres(t)
	sqlDB := stdlib.OpenDBFromPool(owner)
	defer sqlDB.Close()
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 405); err != nil {
		t.Fatal(err)
	}
	conn, err := owner.Acquire(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Release()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := conn.Exec(ctx, q, args...); err != nil {
			t.Fatalf("%s: %v", q, err)
		}
	}
	const first, second, silent = "00000000-0000-0000-0000-000000000001", "0193a000-0000-7000-8000-0000000000b2", "0193a000-0000-7000-8000-0000000000b3"
	exec(`INSERT INTO tenants (id, slug, name) VALUES ($1, 'second', 'Second'), ($2, 'silent', 'Silent')`, second, silent)
	for tenant, wrote := range map[string]bool{first: true, second: true, silent: false} {
		exec(`SELECT set_config('app.tenant_id', $1, false)`, tenant)
		exec(`INSERT INTO contacts (phone_e164, name, last_inbound_at) VALUES ('+905500000001', 'Contact', CASE WHEN $1 THEN now() END)`, wrote)
	}
	if _, err := p.UpTo(ctx, 406); err != nil {
		t.Fatal(err)
	}
	for tenant, want := range map[string]int{first: 1, second: 1, silent: 0} {
		exec(`SELECT set_config('app.tenant_id', $1, false)`, tenant)
		var n int
		if err := conn.QueryRow(ctx, `SELECT count(*) FROM outbox_events WHERE tenant_id = $1 AND topic = 'task:whatsapp:past_opt_out_requests'
			AND published_at IS NULL AND available_at > now() + interval '9 minutes'`, tenant).Scan(&n); err != nil {
			t.Fatal(err)
		}
		if n != want {
			t.Errorf("%s: %d tasks, want %d", tenant, n, want)
		}
	}
	if _, err := p.DownTo(ctx, 405); err != nil {
		t.Fatal(err)
	}
}
