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

// 00440 gives every question of the earlier list its line: the same question
// of several conversations stays one, two that only looked the same (cut
// words, no single digits) are two, and companies are kept apart. A server of
// the earlier version can still add questions.
func TestMigrationSplitsQuestionsThatOnlyLookAlike(t *testing.T) {
	ctx := context.Background()
	owner := testutil.Postgres(t)
	sqlDB := stdlib.OpenDBFromPool(owner)
	defer sqlDB.Close()
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 439); err != nil {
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
	const first, second = "00000000-0000-0000-0000-000000000001", "0193a000-0000-7000-8000-0000000000b2"
	exec(`INSERT INTO tenants (id, slug, name) VALUES ($1, 'second', 'Second')`, second)
	n := 0
	add := `WITH c AS (INSERT INTO contacts (phone_e164) VALUES ('+9055500000' || lpad(($3::int)::text, 2, '0')) RETURNING id),
		v AS (INSERT INTO conversations (contact_id, phone_number_id) SELECT c.id, p.id FROM c, phone_numbers p WHERE p.tenant_id = app_tenant_id() RETURNING id)
		INSERT INTO knowledge_questions (conversation_id, question, norm) SELECT id, $1, $2 FROM v`
	ask := func(question, norm string) {
		t.Helper()
		n++
		exec(add, question, norm, n)
	}
	for i, tenant := range []string{first, second} {
		exec(`SELECT set_config('app.tenant_id', $1, false)`, tenant)
		exec(`WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc) VALUES ('Shop', '10' || ($1::int)::text, ''::bytea) RETURNING id)
			INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name) SELECT id, '20' || ($1::int)::text, '+1 555 010000' || ($1::int)::text, 'Shop' FROM a`, i)
		ask("3 taksit var mı?", "taksi")
		ask("6 taksit var mı?", "taksi")
		ask("6 TAKSİT VAR MI", "taksi")
		ask("Şubeniz nerede?", "nered suben")
	}
	if _, err := p.UpTo(ctx, 440); err != nil {
		t.Fatal(err)
	}
	for _, tenant := range []string{first, second} {
		exec(`SELECT set_config('app.tenant_id', $1, false)`, tenant)
		var topics, six int
		if err := conn.QueryRow(ctx, `SELECT count(DISTINCT topic_id), count(DISTINCT topic_id) FILTER (WHERE question ILIKE '6 %')
			FROM knowledge_questions WHERE tenant_id = $1`, tenant).Scan(&topics, &six); err != nil {
			t.Fatal(err)
		}
		if topics != 3 || six != 1 {
			t.Errorf("%s: %d lines, %d for one question", tenant, topics, six)
		}
	}
	var shared int
	if err := conn.QueryRow(ctx, `SELECT count(*) FROM knowledge_questions a JOIN knowledge_questions b ON a.topic_id = b.topic_id AND a.tenant_id <> b.tenant_id`).
		Scan(&shared); err != nil || shared != 0 {
		t.Errorf("%d questions share a line with another company: %v", shared, err)
	}
	if _, err := p.DownTo(ctx, 439); err != nil {
		t.Fatal(err)
	}
}
