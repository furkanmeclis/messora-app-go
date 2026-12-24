//go:build integration

package app

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/modules/privacy"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The permanent purge (privacy.Purge, `messora purge`, the admin panel).

// tenantColumns are the tables that refer to a company with their columns:
// a foreign key to tenants or a column named …tenant_id. It is read from
// the catalogue here too, not from the code under test.
func (h *harness) tenantColumns() map[string][]string {
	h.t.Helper()
	rows, err := h.owner.Query(h.ctx(), `SELECT DISTINCT c.relname::text, a.attname::text FROM pg_class c
		JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
		LEFT JOIN pg_constraint k ON k.conrelid = c.oid AND k.contype = 'f' AND k.confrelid = 'tenants'::regclass AND a.attnum = ANY(k.conkey)
		WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relispartition
		  AND (k.oid IS NOT NULL OR a.attname LIKE '%tenant\_id') ORDER BY 1, 2`)
	if err != nil {
		h.t.Fatal(err)
	}
	out := map[string][]string{}
	var t, c string
	if _, err := pgx.ForEachRow(rows, []any{&t, &c}, func() error { out[t] = append(out[t], c); return nil }); err != nil {
		h.t.Fatal(err)
	}
	if len(out) < 100 {
		h.t.Fatalf("only %d tables with a reference to a company", len(out))
	}
	return out
}

// fillTables puts one made-up row of company id into every table that
// refers to a company and has none, so a table no feature of this test
// touches is covered too (and so is one added later). The database is this
// test's own: its CHECK constraints go, and foreign keys and triggers are
// off while the rows are written.
func (h *harness) fillTables(id uuid.UUID, tables map[string][]string) {
	h.t.Helper()
	ctx := h.ctx()
	tx, err := h.owner.Begin(ctx)
	if err != nil {
		h.t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `SET LOCAL session_replication_role = replica`); err != nil {
		h.t.Fatal(err)
	}
	for _, t := range slices.Sorted(maps.Keys(tables)) {
		if t == "billing_payments" {
			continue // a payment stops the purge
		}
		if _, err := tx.Exec(ctx, fmt.Sprintf(`DO $do$ DECLARE c record; BEGIN
			FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = '%[1]s'::regclass AND contype = 'c' AND conislocal LOOP
				EXECUTE format('ALTER TABLE %[1]s DROP CONSTRAINT %%I', c.conname);
			END LOOP; END $do$`, t)); err != nil {
			h.t.Fatalf("%s: %v", t, err)
		}
		rows, err := tx.Query(ctx, `SELECT a.attname::text, CASE WHEN a.attname = ANY($2) THEN quote_literal($3::text) || '::uuid'
			WHEN $1 = 'bank_transfers' AND a.attname = 'status' THEN '''ignored'''
			WHEN y.typcategory = 'A' THEN '''{}''' WHEN y.typname = 'uuid' THEN 'gen_random_uuid()'
			WHEN y.typname IN ('json', 'jsonb') THEN '''{}''' WHEN y.typname = 'bytea' THEN 'gen_random_uuid()::text::bytea'
			WHEN y.typname = 'inet' THEN '''203.0.113.9''' WHEN y.typcategory = 'N' THEN '(random() * 9000)::int'
			WHEN y.typcategory = 'B' THEN 'false' WHEN y.typcategory = 'D' THEN 'now()' WHEN y.typcategory = 'E'
				THEN quote_literal((SELECT enumlabel FROM pg_enum WHERE enumtypid = y.oid ORDER BY enumsortorder LIMIT 1)) || '::' || y.typname
			ELSE '''x'' || substr(gen_random_uuid()::text, 1, ' || CASE WHEN a.atttypmod > 5 THEN least(a.atttypmod - 5, 30) ELSE 30 END || ')' END
			FROM pg_attribute a JOIN pg_type y ON y.oid = a.atttypid
			WHERE a.attrelid = $1::text::regclass AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = '' AND a.attidentity = ''
			  AND (a.attname = ANY($2) OR (a.attnotnull AND NOT a.atthasdef) OR ($1 = 'bank_transfers' AND a.attname = 'status'))`, t, tables[t], id.String())
		if err != nil {
			h.t.Fatal(err)
		}
		var cols, vals []string
		var c, v string
		if _, err := pgx.ForEachRow(rows, []any{&c, &v}, func() error { cols, vals = append(cols, c), append(vals, v); return nil }); err != nil {
			h.t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, fmt.Sprintf(`INSERT INTO %s (%s) SELECT %s WHERE NOT EXISTS (SELECT 1 FROM %[1]s WHERE %[4]s = '%[5]s')`,
			t, strings.Join(cols, ", "), strings.Join(vals, ", "), tables[t][0], id)); err != nil {
			h.t.Fatalf("fill %s: %v", t, err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		h.t.Fatal(err)
	}
}

// rowsOf counts the rows that refer to id, per table.
func (h *harness) rowsOf(id uuid.UUID, tables map[string][]string) map[string]int {
	h.t.Helper()
	out := map[string]int{}
	for t, cols := range tables {
		if n := h.countRows("SELECT count(*) FROM "+t+" WHERE "+strings.Join(cols, " = $1 OR ")+" = $1", id); n > 0 {
			out[t] = n
		}
	}
	return out
}

// fingerprint is a hash of every row that refers to one of ids, per table.
func (h *harness) fingerprint(tables map[string][]string, ids ...uuid.UUID) map[string]string {
	h.t.Helper()
	out := map[string]string{}
	for t, cols := range tables {
		var sum string
		if err := h.owner.QueryRow(h.ctx(), "SELECT coalesce(md5(string_agg(x::text, '|' ORDER BY x::text)), '') FROM "+t+" x WHERE "+
			strings.Join(cols, " = ANY($1) OR ")+" = ANY($1)", ids).Scan(&sum); err != nil {
			h.t.Fatal(err)
		}
		out[t] = sum
	}
	return out
}

func (h *harness) putFile(st storage.Store, id uuid.UUID, name string) {
	h.t.Helper()
	if err := st.Put(tenant.WithID(h.ctx(), id), storage.TenantPrefix(id.String())+"media/"+name, bytes.NewReader([]byte("file")), 4, "text/plain",
		storage.PutOptions{}); err != nil {
		h.t.Fatal(err)
	}
}

func (h *harness) files(id uuid.UUID) int {
	h.t.Helper()
	n := 0
	for _, st := range []storage.Store{h.svc.stores.Private, h.svc.stores.Public} {
		if err := storage.List(tenant.WithID(h.ctx(), id), st, storage.TenantPrefix(id.String()), func(storage.Info) error { n++; return nil }); err != nil {
			h.t.Fatal(err)
		}
	}
	return n
}

func TestPurgeCompanyLeavesNothing(t *testing.T) {
	h := newHarness(t)
	h.runPrivacy()
	ctx := context.Background()
	h.setupOwner()
	other := h.tenant("other")
	otherOwner := other.ownerSession("other@example.com", "Other Owner")
	gone := h.tenant("gone")
	goneOwner := gone.ownerSession("gone@example.com", "Gone Owner")
	gone.invite(goneOwner, "only@example.com", "agent")
	gone.invite(goneOwner, "both@example.com", "agent")
	// The person works for the other company too.
	h.ownerExec(`INSERT INTO tenant_memberships (tenant_id, user_id, role_id) SELECT $1, $2, id FROM roles WHERE key = 'agent'`,
		other.tenantID, h.userID("both@example.com"))
	for _, c := range []*harness{gone, other} {
		token := goneOwner
		if c == other {
			token = otherOwner
		}
		c.expect(c.do(call{method: "POST", path: "/api/v1/contacts", token: token, body: map[string]any{"phone": "+905321234567", "name": "Person"}}), 201, "")
		h.putFile(h.svc.stores.Private, c.tenantID, "a.txt")
		h.putFile(h.svc.stores.Public, c.tenantID, "b.txt")
	}
	// An e-mail ticket without a company of its own, linked to this one.
	var ticket uuid.UUID
	if err := h.owner.QueryRow(ctx, `INSERT INTO support_tickets (tenant_id, category, subject, description, source, requester_email, linked_tenant_id)
		VALUES (NULL, 'other', 'Hello', 'Text', 'email', 'someone@example.com', $1) RETURNING id`, gone.tenantID).Scan(&ticket); err != nil {
		t.Fatal(err)
	}
	h.ownerExec(`INSERT INTO support_messages (tenant_id, ticket_id, author_kind, body) VALUES (NULL, $1, 'customer', 'Text')`, ticket)
	h.ownerExec(`INSERT INTO support_inbound_emails (email_id, from_email, to_address, subject, ticket_id) VALUES ('m1', 'someone@example.com', 'help@messora.test', 'Hello', $1)`, ticket)

	tables := h.tenantColumns()
	h.fillTables(gone.tenantID, tables)
	h.fillTables(other.tenantID, tables)
	filled := h.rowsOf(gone.tenantID, tables)
	for name := range tables {
		if filled[name] == 0 && name != "billing_payments" {
			t.Errorf("%s has no row to purge", name)
		}
	}
	keep := []uuid.UUID{h.tenantID, other.tenantID}
	before := h.fingerprint(tables, keep...)
	h.mail.mu.Lock()
	mails := len(h.mail.sent)
	h.mail.mu.Unlock()

	req := privacy.PurgeRequest{Kind: privacy.PurgeCompany, Target: gone.tenantID, IncludeAccounts: true}
	// Active: refused, and nothing changes.
	req.Execute = true
	if _, err := h.svc.privacy.Purge(ctx, req); !errors.Is(err, privacy.ErrPurgeRefused) {
		t.Fatalf("active company: %v", err)
	}
	h.ownerExec(`UPDATE tenants SET status = 'suspended', suspended_at = now() WHERE id = $1`, gone.tenantID)

	// The dry run counts and changes nothing.
	req.Execute = false
	untouched := h.fingerprint(tables, gone.tenantID)
	dry, err := h.svc.privacy.Purge(ctx, req)
	if err != nil {
		t.Fatal(err)
	}
	if after := h.fingerprint(tables, gone.tenantID); !maps.Equal(untouched, after) || h.files(gone.tenantID) != 2 {
		t.Fatal("the dry run changed something")
	}
	if dry.Tables["tenants"] != 1 || dry.Tables["contacts"] != 1 || dry.Tables["users"] != 2 || dry.Files.Count != 2 || dry.Files.Bytes != 8 ||
		dry.Accounts != 2 || len(dry.Blockers) != 0 || dry.Confirm != "gone.messora.test" {
		t.Fatalf("dry run: %+v", dry)
	}
	for name, n := range filled {
		if name != "bank_transfers" && dry.Tables[name] < int64(n) {
			t.Errorf("dry run: %s %d, has %d", name, dry.Tables[name], n)
		}
	}

	req.Execute = true
	rep, err := h.svc.privacy.Purge(ctx, req)
	if err != nil {
		t.Fatal(err)
	}
	if rep.Accounts != 2 || rep.Confirm != "" {
		t.Fatalf("report: %+v", rep)
	}
	if left := h.rowsOf(gone.tenantID, tables); len(left) != 0 {
		t.Errorf("rows left: %v", left)
	}
	for q, want := range map[string]int{
		`SELECT count(*) FROM tenants WHERE id = $1`:                    0,
		`SELECT count(*) FROM platform_audit_logs WHERE entity_id = $1`: 1,
		`SELECT count(*) FROM platform_audit_logs WHERE entity_id = $1 AND action = 'tenant.purged' AND actor_email IS NULL
			AND ip IS NULL AND changes::text NOT ILIKE '%gone%' AND changes::text NOT LIKE '%@%'`: 1,
	} {
		if n := h.countRows(q, gone.tenantID); n != want {
			t.Errorf("%s: %d, want %d", q, n, want)
		}
	}
	if n := h.countRows(`SELECT (SELECT count(*) FROM support_tickets WHERE id = $1) + (SELECT count(*) FROM support_messages WHERE ticket_id = $1)
		+ (SELECT count(*) FROM support_inbound_emails WHERE email_id = 'm1')`, ticket); n != 0 {
		t.Errorf("%d rows of the linked ticket left", n)
	}
	if n := h.countRows(`SELECT count(*) FROM users WHERE email IN ('gone@example.com', 'only@example.com')`); n != 0 {
		t.Errorf("%d accounts left", n)
	}
	if n := h.countRows(`SELECT count(*) FROM users WHERE email IN ('both@example.com', 'other@example.com')`); n != 2 {
		t.Errorf("%d accounts of the other company", n)
	}
	if n := h.files(gone.tenantID); n != 0 {
		t.Errorf("%d files left", n)
	}
	// The other companies are as they were.
	for name, sum := range h.fingerprint(tables, keep...) {
		if sum != before[name] {
			t.Errorf("%s of another company changed", name)
		}
	}
	if n := h.files(other.tenantID); n != 2 {
		t.Errorf("%d files of the other company", n)
	}
	other.expect(other.do(call{method: "GET", path: "/api/v1/contacts", token: otherOwner}), 200, "")
	h.mail.mu.Lock()
	defer h.mail.mu.Unlock()
	if len(h.mail.sent) != mails {
		t.Errorf("%d e-mails sent", len(h.mail.sent)-mails)
	}
}

func TestPurgeRefusals(t *testing.T) {
	h := newHarness(t)
	h.runPrivacy()
	ctx := context.Background()
	h.platformAdmin("purge-admin@messora.test")
	h.setupOwner()
	paid := h.tenant("paid")
	paid.ownerSession("paid@example.com", "Paid Owner")
	h.ownerExec(`UPDATE tenants SET status = 'suspended' WHERE id IN ($1, $2)`, paid.tenantID, h.tenantID)

	codes := func(r privacy.PurgeRequest) []string {
		t.Helper()
		rep, err := h.svc.privacy.Purge(ctx, r)
		if err != nil {
			t.Fatal(err)
		}
		out := []string{}
		for _, b := range rep.Blockers {
			out = append(out, b.Code)
		}
		r.Execute = true
		_, err = h.svc.privacy.Purge(ctx, r)
		if len(out) > 0 && !errors.Is(err, privacy.ErrPurgeRefused) {
			t.Fatalf("%v, but executing: %v", out, err)
		}
		return out
	}
	company := func(id uuid.UUID) privacy.PurgeRequest {
		return privacy.PurgeRequest{Kind: privacy.PurgeCompany, Target: id}
	}
	account := func(email string) privacy.PurgeRequest {
		return privacy.PurgeRequest{Kind: privacy.PurgeAccount, Target: h.userID(email)}
	}
	if got := codes(company(h.tenantID)); !slices.Equal(got, []string{privacy.BlockFirstCompany}) {
		t.Errorf("first company: %v", got)
	}
	if got := codes(account("purge-admin@messora.test")); !slices.Equal(got, []string{privacy.BlockPlatformAdmin}) {
		t.Errorf("platform admin: %v", got)
	}
	if got := codes(account("paid@example.com")); !slices.Equal(got, []string{privacy.BlockSoleOwner}) {
		t.Errorf("sole owner: %v", got)
	}
	if _, err := h.svc.privacy.Purge(ctx, company(uuid.New())); !errors.Is(err, privacy.ErrPurgeNotFound) {
		t.Errorf("unknown company: %v", err)
	}

	// Money. Foreign keys are off: the proforma is not what is tested.
	replica := func(q string, args ...any) {
		t.Helper()
		if err := pgx.BeginFunc(ctx, h.owner, func(tx pgx.Tx) error {
			if _, err := tx.Exec(ctx, `SET LOCAL session_replication_role = replica`); err != nil {
				return err
			}
			_, err := tx.Exec(ctx, q, args...)
			return err
		}); err != nil {
			t.Fatal(err)
		}
	}
	replica(`INSERT INTO bank_transfers (amount_kurus, received_on, fingerprint, source, status, tenant_id) VALUES (100, now(), 'f1', 'manual', 'matched', $1)`, paid.tenantID)
	if got := codes(company(paid.tenantID)); !slices.Equal(got, []string{privacy.BlockPayments}) {
		t.Errorf("matched transfer: %v", got)
	}
	replica(`UPDATE bank_transfers SET status = 'ignored' WHERE tenant_id = $1`, paid.tenantID)
	replica(`INSERT INTO card_payments (tenant_id, proforma_id, merchant_oid, kind, status, amount_kurus, collected_kurus, refunded_kurus, paid_at)
		VALUES ($1, gen_random_uuid(), 'oid1', 'checkout', 'paid', 100, 100, 100, now())`, paid.tenantID)
	if got := codes(company(paid.tenantID)); !slices.Equal(got, []string{privacy.BlockPayments}) {
		t.Errorf("refunded card payment: %v", got)
	}
	replica(`DELETE FROM card_payments WHERE tenant_id = $1`, paid.tenantID)
	replica(`INSERT INTO invoices (tenant_id, proforma_id, issuer, status, official_number, buyer, seller, net_kurus, vat_kurus, total_kurus)
		VALUES ($1, gen_random_uuid(), 'manual', 'issued', 'F1', '{}', '{}', 100, 20, 120)`, paid.tenantID)
	if got := codes(company(paid.tenantID)); !slices.Equal(got, []string{privacy.BlockInvoices}) {
		t.Errorf("issued invoice: %v", got)
	}
	// An ignored transfer does not count and stays, without the company.
	replica(`DELETE FROM invoices WHERE tenant_id = $1`, paid.tenantID)
	if got := codes(company(paid.tenantID)); len(got) != 0 {
		t.Errorf("nothing left to refuse: %v", got)
	}
	if h.countRows(`SELECT count(*) FROM tenants WHERE id = $1`, paid.tenantID) != 0 ||
		h.countRows(`SELECT count(*) FROM bank_transfers WHERE fingerprint = 'f1' AND tenant_id IS NULL`) != 1 {
		t.Error("the company is there, or its ignored transfer is not")
	}
	// Without the option its account stays; it has no company now.
	if codes(account("paid@example.com")); h.countRows(`SELECT count(*) FROM users WHERE email = 'paid@example.com'`) != 0 {
		t.Error("the account was not purged")
	}
}

func TestPurgeFromPanel(t *testing.T) {
	h := newHarness(t)
	h.runPrivacy()
	ctx := context.Background()
	var queued []uuid.UUID
	h.svc.privacy.SetEnqueuePurge(func(_ context.Context, id uuid.UUID) error { queued = append(queued, id); return nil })
	run := func() {
		t.Helper()
		for _, id := range queued {
			if err := h.svc.privacy.RunPurge(ctx, id); err != nil {
				t.Fatal(err)
			}
		}
		queued = nil
	}
	admin := h.platformAdmin("panel-admin@messora.test")
	h.setupOwner()
	gone := h.tenant("gone")
	owner := gone.ownerSession("gone@example.com", "Gone Owner")
	gone.invite(owner, "member@example.com", "agent")
	member := h.userID("member@example.com")

	start := func(body map[string]any) resp { return h.admin(admin, "POST", "/purges", body) }
	h.expect(start(map[string]any{"kind": "company", "target_id": gone.tenantID, "execute": true, "confirm": "gone.messora.test"}), 409, "COMPANY_ACTIVE")
	h.expect(start(map[string]any{"kind": "company", "target_id": h.tenantID}), 409, "PURGE_REFUSED")
	h.expect(start(map[string]any{"kind": "account", "target_id": h.userID("panel-admin@messora.test")}), 409, "PURGE_REFUSED")
	h.expect(start(map[string]any{"kind": "company", "target_id": uuid.New()}), 404, "NOT_FOUND")
	h.expect(h.do(call{method: "POST", path: "/api/v1/platform/purges", token: owner, body: map[string]any{"kind": "company", "target_id": gone.tenantID}}), 404, "")

	// An account: checked, confirmed with its address, purged.
	r := start(map[string]any{"kind": "account", "target_id": member})
	h.expect(r, 202, "")
	if r.data()["status"] != "queued" {
		t.Fatalf("queued: %s", r.raw)
	}
	run()
	r = h.admin(admin, "GET", "/purges/"+r.data()["id"].(string), nil)
	h.expect(r, 200, "")
	rep := r.data()["report"].(map[string]any)
	if r.data()["status"] != "completed" || rep["confirm"] != "member@example.com" || rep["tables"].(map[string]any)["users"] != float64(1) {
		t.Fatalf("account check: %s", r.raw)
	}
	h.expect(start(map[string]any{"kind": "account", "target_id": member, "execute": true, "confirm": "wrong"}), 422, "VALIDATION_ERROR")
	h.expect(start(map[string]any{"kind": "account", "target_id": member, "execute": true, "confirm": "Member@example.com"}), 202, "")
	run()
	if n := h.countRows(`SELECT (SELECT count(*) FROM users WHERE id = $1) + (SELECT count(*) FROM tenant_memberships WHERE user_id = $1)
		+ (SELECT count(*) FROM user_sessions WHERE user_id = $1) + (SELECT count(*) FROM user_invitations WHERE email = 'member@example.com')
		+ (SELECT count(*) FROM audit_logs WHERE changes::text LIKE '%member@example.com%')`, member); n != 0 {
		t.Errorf("%d rows of the account left", n)
	}
	if h.countRows(`SELECT count(*) FROM tenants WHERE id = $1 AND status = 'active'`, gone.tenantID) != 1 {
		t.Error("the company was touched")
	}

	// The company: suspended, checked, confirmed, purged.
	h.expect(h.admin(admin, "POST", "/tenants/"+gone.tenantID.String()+"/suspend", map[string]any{"reason": "a test company"}), 200, "")
	r = start(map[string]any{"kind": "company", "target_id": gone.tenantID, "include_accounts": true})
	h.expect(r, 202, "")
	run()
	h.expect(start(map[string]any{"kind": "company", "target_id": gone.tenantID, "execute": true, "confirm": "gone"}), 422, "VALIDATION_ERROR")
	r = start(map[string]any{"kind": "company", "target_id": gone.tenantID, "execute": true, "include_accounts": true, "confirm": "gone.messora.test"})
	h.expect(r, 202, "")
	h.expect(start(map[string]any{"kind": "company", "target_id": gone.tenantID, "execute": true, "confirm": "gone.messora.test"}), 409, "PURGE_RUNNING")
	// The tick finds a run whose task was lost.
	queued = nil
	if res, err := h.svc.privacy.Tick(ctx); err != nil || res.Purges != 1 {
		t.Fatalf("tick: %+v %v", res, err)
	}
	run()
	done := h.admin(admin, "GET", "/purges/"+r.data()["id"].(string), nil)
	h.expect(done, 200, "")
	if done.data()["status"] != "completed" || strings.Contains(string(done.raw), "gone") {
		t.Fatalf("company purge: %s", done.raw)
	}
	h.expect(h.admin(admin, "GET", "/tenants/"+gone.tenantID.String(), nil), 404, "")
	if h.countRows(`SELECT count(*) FROM purge_runs WHERE target_id = $1`, gone.tenantID) != 1 ||
		h.countRows(`SELECT count(*) FROM platform_audit_logs WHERE entity_id = $1 AND action = 'tenant.purged' AND actor_id IS NOT NULL`, gone.tenantID) != 1 ||
		h.countRows(`SELECT count(*) FROM users WHERE email = 'gone@example.com'`) != 0 {
		t.Error("the record or the account is not as expected")
	}
}

func TestPurgeCommand(t *testing.T) {
	h := newHarness(t)
	h.runPrivacy()
	gone := h.tenant("gone")
	gone.ownerSession("gone@example.com", "Gone Owner")
	h.ownerExec(`UPDATE tenants SET status = 'suspended' WHERE id = $1`, gone.tenantID)
	cli := func(args ...string) (string, error) {
		t.Helper()
		req, which, err := parsePurge(args)
		if err != nil {
			t.Fatal(err)
		}
		var out bytes.Buffer
		err = purge(context.Background(), h.svc.privacy, h.sys, req, which, &out)
		return out.String(), err
	}
	if out, err := cli("company", "--company", "gone"); err != nil || !strings.Contains(out, "Dry run") || !strings.Contains(out, "0 of 1") {
		t.Fatalf("%v: %s", err, out)
	}
	if h.countRows(`SELECT count(*) FROM tenants WHERE id = $1 AND status = 'suspended'`, gone.tenantID) != 1 {
		t.Fatal("the dry run changed the company")
	}
	if _, err := cli("company", "--company", h.tenantID.String(), "--execute"); !errors.Is(err, privacy.ErrPurgeRefused) {
		t.Fatalf("first company: %v", err)
	}
	if out, err := cli("company", "--company", "gone", "--execute"); err != nil || !strings.Contains(out, "Purged company") {
		t.Fatalf("%v: %s", err, out)
	}
	if out, err := cli("account", "--account", "Gone@example.com", "--execute"); err != nil || !strings.Contains(out, "Purged account") {
		t.Fatalf("%v: %s", err, out)
	}
	if h.countRows(`SELECT (SELECT count(*) FROM tenants WHERE slug = 'gone') + (SELECT count(*) FROM users WHERE email = 'gone@example.com')`) != 0 {
		t.Fatal("rows left")
	}
	if _, err := cli("company", "--company", "gone"); err == nil {
		t.Fatal("found a purged company")
	}
}
