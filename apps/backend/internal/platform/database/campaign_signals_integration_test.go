//go:build integration

package database_test

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"github.com/furkanmeclis/messora-app-go/internal/testutil"
	"github.com/furkanmeclis/messora-app-go/migrations"
)

// 00330–00332 on a database with sent campaigns: every workspace's signals
// come from its messages (also of a person who got a later message), and
// the migrations go down and up again.
func TestMigrationFillsCampaignSignals(t *testing.T) {
	ctx := context.Background()
	owner := testutil.Postgres(t)
	sqlDB := stdlib.OpenDBFromPool(owner)
	defer sqlDB.Close()
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 329); err != nil {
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
	const second = "0193a000-0000-7000-8000-0000000000b2"
	exec(`INSERT INTO tenants (id, slug, name) VALUES ($1, 'second', 'Second')`, second)
	for i, tenant := range []string{"00000000-0000-0000-0000-000000000001", second} {
		exec(`SELECT set_config('app.tenant_id', $1, false)`, tenant)
		exec(`INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc) VALUES ('Acme', $1, '')`, fmt.Sprintf("10000000%d", i))
		exec(`INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number) SELECT id, $1, '+15550100000' FROM whatsapp_accounts WHERE tenant_id = app_tenant_id()`, fmt.Sprintf("20000000%d", i))
		exec(`INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, audience)
			SELECT 'Promo', 'completed', id, 'promo', 'en', '{}' FROM phone_numbers WHERE tenant_id = app_tenant_id()`)
		exec(`INSERT INTO contacts (phone_e164, name) SELECT '+9055000000' || lpad(i::text, 2, '0'), 'Contact ' || i FROM generate_series(1, 4) i`)
		exec(`INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state) SELECT c.id, k.id, k.phone_e164, 'queued' FROM campaigns c, contacts k WHERE c.tenant_id = app_tenant_id() AND k.tenant_id = app_tenant_id()`)
		// 1 was put off and got it later, 2 had turned marketing off, 3 hit
		// the number's limit, 4 simply got it.
		exec(`INSERT INTO messages (campaign_id, contact_id, phone_number_id, direction, type, status, error_code, failed_at)
			SELECT c.id, k.id, c.phone_number_id, 'outbound', 'template', v.status, v.code, CASE WHEN v.code IS NOT NULL THEN timestamptz '2026-12-01 10:00+00' END
			FROM (VALUES (1, 'failed', '131049'), (1, 'delivered', NULL), (2, 'failed', '131050'), (3, 'failed', '131048'), (4, 'delivered', NULL)) v (n, status, code)
			JOIN contacts k ON k.phone_e164 = '+90550000000' || v.n AND k.tenant_id = app_tenant_id() JOIN campaigns c ON c.tenant_id = app_tenant_id()`)
	}
	check := func(when string) {
		t.Helper()
		for _, tenant := range []string{"00000000-0000-0000-0000-000000000001", second} {
			exec(`SELECT set_config('app.tenant_id', $1, false)`, tenant)
			var got string
			if err := conn.QueryRow(ctx, `SELECT string_agg(right(phone_e164, 1) || (deferred_at IS NOT NULL)::int || (marketing_off_at IS NOT NULL)::int || (spam_limited_at IS NOT NULL)::int, ' ' ORDER BY phone_e164)
				FROM campaign_recipients WHERE tenant_id = $1`, tenant).Scan(&got); err != nil {
				t.Fatal(err)
			}
			if got != "1100 2010 3001 4000" {
				t.Errorf("%s, %s: %s", when, tenant, got)
			}
		}
	}
	if _, err := p.UpTo(ctx, 332); err != nil {
		t.Fatal(err)
	}
	check("up")
	if _, err := p.DownTo(ctx, 329); err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 332); err != nil {
		t.Fatal(err)
	}
	check("down and up")
}

// The backfill commits as it goes: while one recipient is locked by somebody
// else, the others are filled and free to be written. Interrupted there, it
// starts again and fills the rest.
func TestCampaignSignalsBackfillHoldsNoLocks(t *testing.T) {
	ctx := context.Background()
	owner := testutil.Postgres(t)
	sqlDB := stdlib.OpenDBFromPool(owner)
	defer sqlDB.Close()
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 330); err != nil {
		t.Fatal(err)
	}
	const n = 2500 // more than two batches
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
	exec(`SELECT set_config('app.tenant_id', '00000000-0000-0000-0000-000000000001', false)`)
	exec(`INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc) VALUES ('Acme', '100000001', '')`)
	exec(`INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number) SELECT id, '200000001', '+15550100000' FROM whatsapp_accounts`)
	exec(`INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, audience)
		SELECT 'Promo', 'running', id, 'promo', 'en', '{}' FROM phone_numbers`)
	exec(`INSERT INTO contacts (phone_e164, name) SELECT '+90550' || lpad(i::text, 7, '0'), 'Contact ' || i FROM generate_series(1, $1::int) i`, n)
	exec(`INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state) SELECT c.id, k.id, k.phone_e164, 'queued' FROM campaigns c, contacts k`)
	exec(`INSERT INTO messages (campaign_id, contact_id, phone_number_id, direction, type, status, error_code, failed_at)
		SELECT c.id, k.id, c.phone_number_id, 'outbound', 'template', 'failed', '131049', timestamptz '2026-12-01 10:00+00' FROM campaigns c, contacts k`)
	filled := func() (got int) {
		t.Helper()
		if err := conn.QueryRow(ctx, "SELECT count(deferred_at) FROM campaign_recipients").Scan(&got); err != nil {
			t.Fatal(err)
		}
		return got
	}

	exec("BEGIN")
	exec("SELECT 1 FROM campaign_recipients WHERE phone_e164 = '+905500000001' FOR UPDATE")
	runCtx, interrupt := context.WithCancel(ctx)
	defer interrupt()
	ran := make(chan error, 1)
	go func() {
		_, err := p.UpTo(runCtx, 331)
		ran <- err
	}()
	for end := time.Now().Add(20 * time.Second); filled() < n-1; time.Sleep(20 * time.Millisecond) {
		if time.Now().After(end) {
			t.Fatalf("%d of %d filled beside a locked recipient", filled(), n-1)
		}
	}
	// A status webhook for any other recipient does not wait.
	exec("SET LOCAL lock_timeout = '200ms'")
	exec("UPDATE campaign_recipients SET next_attempt_at = now() WHERE phone_e164 <> '+905500000001'")
	select {
	case err := <-ran:
		t.Fatalf("ended with a recipient still locked: %v", err)
	default:
	}
	interrupt()
	if err := <-ran; err == nil {
		t.Fatal("the interrupted migration reports success")
	}
	exec("COMMIT")
	if got := filled(); got != n-1 {
		t.Fatalf("%d filled after the interruption", got)
	}
	if _, err := p.UpTo(ctx, 332); err != nil {
		t.Fatal(err)
	}
	if got := filled(); got != n {
		t.Fatalf("%d of %d filled by the second run", got, n)
	}
}
