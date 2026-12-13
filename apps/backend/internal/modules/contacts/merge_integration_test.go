//go:build integration

package contacts_test

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"sort"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

type mergeFx struct {
	t     *testing.T
	ctx   context.Context
	tdb   *testutil.DB
	pool  *pgxpool.Pool
	q     *db.Queries
	svc   *contacts.Service
	phone uuid.UUID // a phone number of the company (conversations)
}

func newMergeFx(t *testing.T) *mergeFx {
	t.Helper()
	tdb := testutil.TenantDB(t)
	f := &mergeFx{t: t, ctx: tenant.WithID(context.Background(), tenant.DefaultID), tdb: tdb, pool: tdb.App, q: db.New(tdb.App),
		svc: contacts.New(tdb.App, &storage.Stores{}, testutil.DiscardLogger())}
	f.phone = f.id(`WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, business_portfolio_id) VALUES ('a', '1', '\x00', '1001') RETURNING id)
		INSERT INTO phone_numbers (account_id, phone_number_id) SELECT id, '2' FROM a RETURNING id`)
	return f
}

func (f *mergeFx) exec(sql string, args ...any) {
	f.t.Helper()
	if _, err := f.pool.Exec(f.ctx, sql, args...); err != nil {
		f.t.Fatalf("%s: %v", sql, err)
	}
}

func (f *mergeFx) id(sql string, args ...any) uuid.UUID {
	f.t.Helper()
	var id uuid.UUID
	if err := f.pool.QueryRow(f.ctx, sql, args...).Scan(&id); err != nil {
		f.t.Fatalf("%s: %v", sql, err)
	}
	return id
}

func (f *mergeFx) count(sql string, args ...any) int {
	f.t.Helper()
	var n int
	if err := f.pool.QueryRow(f.ctx, sql, args...).Scan(&n); err != nil {
		f.t.Fatalf("%s: %v", sql, err)
	}
	return n
}

// phoneContact is a contact with a phone, created a little earlier than
// anything created after it.
func (f *mergeFx) phoneContact(phone string) uuid.UUID {
	return f.id(`INSERT INTO contacts (phone_e164, created_at) VALUES ($1, now() - interval '1 day') RETURNING id`, phone)
}

// bsuidContact is a phone-less contact known by a BSUID.
func (f *mergeFx) bsuidContact(bsuid string) uuid.UUID {
	f.t.Helper()
	id, err := f.q.CreateContactWithIdentity(f.ctx, db.CreateContactWithIdentityParams{Kind: "bsuid", Value: bsuid, BusinessPortfolioID: sp("1001")})
	if err != nil {
		f.t.Fatal(err)
	}
	return id
}

func (f *mergeFx) inTx(fn func(tx pgx.Tx) error) error {
	f.t.Helper()
	tx, err := f.pool.Begin(f.ctx)
	if err != nil {
		f.t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(f.ctx) }()
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit(f.ctx)
}

func (f *mergeFx) merge(keep, drop uuid.UUID) {
	f.t.Helper()
	if err := f.inTx(func(tx pgx.Tx) error {
		return f.svc.Merge(f.ctx, tx, tenant.DefaultID, keep, drop, contacts.MergeSamePayload)
	}); err != nil {
		f.t.Fatalf("merge: %v", err)
	}
}

func (f *mergeFx) contact(id uuid.UUID) db.Contact {
	f.t.Helper()
	c, err := f.q.GetContact(f.ctx, id)
	if err != nil {
		f.t.Fatalf("contact %s: %v", id, err)
	}
	return c
}

func (f *mergeFx) gone(id uuid.UUID) {
	f.t.Helper()
	if n := f.count(`SELECT count(*) FROM contacts WHERE id = $1`, id); n != 0 {
		f.t.Fatalf("contact %s still exists", id)
	}
}

// consistentPhones: every contact's phone is its own phone identity.
func (f *mergeFx) consistentPhones() {
	f.t.Helper()
	if n := f.count(`SELECT count(*) FROM contacts c WHERE c.phone_e164 IS NOT NULL AND NOT EXISTS (
		SELECT 1 FROM contact_identities i WHERE i.kind = 'phone' AND i.value = c.phone_e164 AND i.contact_id = c.id)`); n != 0 {
		f.t.Fatalf("%d contacts whose phone identity is not theirs", n)
	}
}

func (f *mergeFx) mergedAudit(keep uuid.UUID) map[string]any {
	f.t.Helper()
	var raw []byte
	if err := f.pool.QueryRow(f.ctx, `SELECT changes FROM audit_logs WHERE action = 'contact.merged' AND entity_id = $1`, keep).Scan(&raw); err != nil {
		f.t.Fatalf("audit entry: %v", err)
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		f.t.Fatal(err)
	}
	return m
}

// Consent: the most restrictive of the two wins, a WhatsApp Stop on the
// dropped (BSUID-only) contact included; nothing is re-subscribed.
func TestMergeKeepsMostRestrictiveConsent(t *testing.T) {
	f := newMergeFx(t)
	p := f.phoneContact("+905551112233")
	b := f.bsuidContact("TR.stop1")
	stopped := time.Now().Add(-time.Hour).UTC().Truncate(time.Microsecond)
	f.exec(`UPDATE contacts SET marketing_consent = 'opted_out', marketing_consent_at = $2, marketing_consent_source = 'keyword',
		meta_marketing_stopped_at = $2, service_consent = 'opted_in' WHERE id = $1`, b, stopped)
	f.exec(`UPDATE contacts SET marketing_consent = 'unknown', service_consent = 'opted_out', opted_out_at = $2, opt_out_reason = 'STOP' WHERE id = $1`, p, stopped)

	f.merge(p, b)

	c := f.contact(p)
	if c.MarketingConsent != "opted_out" || c.MarketingConsentSource == nil || *c.MarketingConsentSource != "keyword" {
		t.Fatalf("marketing: %s %v (want opted_out from the dropped contact)", c.MarketingConsent, c.MarketingConsentSource)
	}
	if c.ServiceConsent != "opted_out" {
		t.Fatalf("service re-subscribed: %s", c.ServiceConsent)
	}
	if c.MetaMarketingStoppedAt == nil || !c.MetaMarketingStoppedAt.Equal(stopped) {
		t.Fatalf("WhatsApp Stop lost: %v", c.MetaMarketingStoppedAt)
	}
	if c.OptedOutAt == nil {
		t.Fatal("opt-out lost")
	}
	f.gone(b)
	if f.identityOwner("bsuid", "TR.stop1") != p {
		t.Fatal("BSUID not moved to the kept contact")
	}
	f.consistentPhones()
}

func (f *mergeFx) identityOwner(kind, value string) uuid.UUID {
	f.t.Helper()
	var id uuid.UUID
	if err := f.pool.QueryRow(f.ctx, `SELECT contact_id FROM contact_identities WHERE kind = $1 AND value = $2`, kind, value).Scan(&id); err != nil {
		f.t.Fatalf("identity %s %s: %v", kind, value, err)
	}
	return id
}

// A name the team set wins over a WhatsApp profile name.
func TestMergeTeamNameWinsOverProfileName(t *testing.T) {
	f := newMergeFx(t)
	p := f.phoneContact("+905551112233")
	b := f.bsuidContact("TR.name1")
	f.exec(`UPDATE contacts SET name = '', profile_name = 'ayse_wa' WHERE id = $1`, p)
	f.exec(`UPDATE contacts SET name = 'Ayşe Yılmaz', profile_name = 'Ayşe' WHERE id = $1`, b)

	f.merge(p, b)

	if c := f.contact(p); c.Name != "Ayşe Yılmaz" || c.ProfileName != "ayse_wa" {
		t.Fatalf("name %q profile %q", c.Name, c.ProfileName)
	}
}

// Two conversations on the same number fold into one: messages and notes
// follow, open if either is, the assignee of the one active last.
func TestMergeFoldsConversations(t *testing.T) {
	f := newMergeFx(t)
	p := f.phoneContact("+905551112233")
	b := f.bsuidContact("TR.conv1")
	u1 := f.id(`INSERT INTO users (email, name, password_hash) VALUES ('u1@example.com', 'U1', 'x') RETURNING id`)
	u2 := f.id(`INSERT INTO users (email, name, password_hash) VALUES ('u2@example.com', 'U2', 'x') RETURNING id`)
	kc := f.id(`INSERT INTO conversations (contact_id, phone_number_id, status, assignee_id, owner_type, last_message_at, closed_at, unread_count)
		VALUES ($1, $2, 'closed', $3, 'human', now() - interval '2 hours', now() - interval '1 hour', 1) RETURNING id`, p, f.phone, u1)
	dc := f.id(`INSERT INTO conversations (contact_id, phone_number_id, status, assignee_id, owner_type, last_message_at, unread_count)
		VALUES ($1, $2, 'open', $3, 'human', now() - interval '5 minutes', 2) RETURNING id`, b, f.phone, u2)
	for _, c := range []uuid.UUID{p, b, b} {
		f.exec(`INSERT INTO messages (phone_number_id, contact_id, direction, type, status) VALUES ($1, $2, 'inbound', 'text', 'received')`, f.phone, c)
	}
	f.exec(`INSERT INTO conversation_notes (conversation_id, author_type, body) VALUES ($1, 'system', 'from the dropped thread')`, dc)

	f.merge(p, b)

	if n := f.count(`SELECT count(*) FROM conversations`); n != 1 {
		t.Fatalf("conversations: %d (want 1)", n)
	}
	var status, owner string
	var assignee *uuid.UUID
	var unread int
	if err := f.pool.QueryRow(f.ctx, `SELECT status, assignee_id, owner_type, unread_count FROM conversations WHERE id = $1`, kc).
		Scan(&status, &assignee, &owner, &unread); err != nil {
		t.Fatalf("kept conversation: %v", err)
	}
	if status != "open" || assignee == nil || *assignee != u2 || unread != 3 {
		t.Fatalf("folded: status %s assignee %v unread %d", status, assignee, unread)
	}
	if n := f.count(`SELECT count(*) FROM messages WHERE contact_id = $1`, p); n != 3 {
		t.Fatalf("messages on the kept contact: %d", n)
	}
	if n := f.count(`SELECT count(*) FROM conversation_notes WHERE conversation_id = $1`, kc); n != 1 {
		t.Fatalf("note not re-pointed: %d", n)
	}
	a := f.mergedAudit(p)
	if folded, _ := a["folded_conversations"].([]any); len(folded) != 1 {
		t.Fatalf("audit: folded %v", a["folded_conversations"])
	}
}

// Tags, groups and notes: the union of both contacts.
func TestMergeUnitesTagsGroupsNotes(t *testing.T) {
	f := newMergeFx(t)
	p := f.phoneContact("+905551112233")
	b := f.bsuidContact("TR.tags1")
	vip := f.id(`INSERT INTO tags (name) VALUES ('vip') RETURNING id`)
	lead := f.id(`INSERT INTO tags (name) VALUES ('lead') RETURNING id`)
	g1 := f.id(`INSERT INTO contact_groups (name) VALUES ('g1') RETURNING id`)
	g2 := f.id(`INSERT INTO contact_groups (name) VALUES ('g2') RETURNING id`)
	f.exec(`INSERT INTO contact_tags (contact_id, tag_id) VALUES ($1, $3), ($2, $3), ($2, $4)`, p, b, vip, lead)
	f.exec(`INSERT INTO contact_group_members (group_id, contact_id) VALUES ($1, $3), ($2, $4)`, g1, g2, p, b)
	f.exec(`INSERT INTO contact_notes (contact_id, body) VALUES ($1, 'kept'), ($2, 'dropped')`, p, b)

	f.merge(p, b)

	if n := f.count(`SELECT count(*) FROM contact_tags WHERE contact_id = $1`, p); n != 2 {
		t.Fatalf("tags: %d (want vip + lead)", n)
	}
	if n := f.count(`SELECT count(*) FROM contact_group_members WHERE contact_id = $1`, p); n != 2 {
		t.Fatalf("groups: %d", n)
	}
	if n := f.count(`SELECT count(*) FROM contact_notes WHERE contact_id = $1`, p); n != 2 {
		t.Fatalf("notes: %d", n)
	}
}

// Custom fields: the phone contact's value wins on a conflict (whichever
// side is kept); the other value is in the audit entry, with the whole
// dropped row.
func TestMergeCustomFieldConflictKeepsPhoneContact(t *testing.T) {
	f := newMergeFx(t)
	p := f.phoneContact("+905551112233")
	b := f.bsuidContact("TR.var1")
	f.exec(`UPDATE contacts SET var1 = 'Ankara', attributes = '{"city": "Ankara", "plan": "gold"}' WHERE id = $1`, p)
	f.exec(`UPDATE contacts SET var1 = 'İzmir', email = 'ayse@example.com', attributes = '{"city": "İzmir", "size": "M"}' WHERE id = $1`, b)

	// Keep the phone-less one: the phone and the phone contact's values
	// still win.
	f.merge(b, p)

	c := f.contact(b)
	if c.Phone() != "+905551112233" || c.Var1 == nil || *c.Var1 != "Ankara" || c.Email == nil || *c.Email != "ayse@example.com" {
		t.Fatalf("merged: phone %q var1 %v email %v", c.Phone(), c.Var1, c.Email)
	}
	var attrs map[string]string
	_ = json.Unmarshal(c.Attributes, &attrs)
	if attrs["city"] != "Ankara" || attrs["plan"] != "gold" || attrs["size"] != "M" {
		t.Fatalf("attributes: %v", attrs)
	}
	f.gone(p)
	f.consistentPhones()
	a := f.mergedAudit(b)
	conflicts, _ := a["conflicting_values"].(map[string]any)
	if conflicts["var1"] != "İzmir" || conflicts["attributes"].(map[string]any)["city"] != "İzmir" {
		t.Fatalf("audit conflicts: %v", conflicts)
	}
	if dropped, _ := a["dropped_contact"].(map[string]any); dropped["phone_e164"] != "+905551112233" || dropped["id"] != p.String() {
		t.Fatalf("audit dropped row: %v", a["dropped_contact"])
	}
	if a["reason"] != contacts.MergeSamePayload {
		t.Fatalf("audit reason: %v", a["reason"])
	}
}

// Every table that refers to a contact (a foreign key or a contact_id
// column) or to a conversation is handled by the merge; a new one fails
// here until merge.go moves it.
func TestMergeHandlesEveryContactReference(t *testing.T) {
	f := newMergeFx(t)
	refs := func(sql string) []string {
		rows, err := f.tdb.Owner.Query(context.Background(), sql)
		if err != nil {
			t.Fatal(err)
		}
		out, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			t.Fatal(err)
		}
		return out
	}
	toContacts := refs(`SELECT DISTINCT tc.table_name::text FROM information_schema.table_constraints tc
		JOIN information_schema.constraint_column_usage cu ON cu.constraint_name = tc.constraint_name AND cu.constraint_schema = tc.constraint_schema
		WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public' AND cu.table_name = 'contacts' AND tc.table_name <> 'contacts'
		UNION
		SELECT DISTINCT c.table_name::text FROM information_schema.columns c JOIN information_schema.tables t
			ON t.table_name = c.table_name AND t.table_schema = c.table_schema AND t.table_type = 'BASE TABLE'
		WHERE c.table_schema = 'public' AND c.column_name = 'contact_id'
		ORDER BY 1`)
	toConversations := refs(`SELECT DISTINCT tc.table_name::text FROM information_schema.table_constraints tc
		JOIN information_schema.constraint_column_usage cu ON cu.constraint_name = tc.constraint_name AND cu.constraint_schema = tc.constraint_schema
		WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public' AND cu.table_name = 'conversations' AND tc.table_name <> 'conversations'
		ORDER BY 1`)
	if len(toContacts) < 10 || len(toConversations) < 5 {
		t.Fatalf("the reference query found too little: %v / %v", toContacts, toConversations)
	}
	missing := func(found, handled []string) []string {
		var out []string
		for _, tbl := range found {
			if !slices.Contains(handled, tbl) {
				out = append(out, tbl)
			}
		}
		return out
	}
	if m := missing(toContacts, contacts.MergeHandledTables()); len(m) > 0 {
		t.Fatalf("tables referring to contacts that Merge does not handle: %v", m)
	}
	if m := missing(toConversations, contacts.ConversationFoldTables()); len(m) > 0 {
		t.Fatalf("tables referring to conversations that a fold does not handle: %v", m)
	}
	sort.Strings(toContacts)
	t.Logf("contact references handled: %v", toContacts)
	t.Logf("conversation references handled: %v", toConversations)
}

// A number change onto a phone another contact has: no merge, the stale
// phone is cleared, the old phone stays an identity, a review item is
// created.
func TestChangePhoneOntoAnotherContactsPhone(t *testing.T) {
	f := newMergeFx(t)
	a := f.phoneContact("+905551112233")
	x := f.phoneContact("+905559998877")
	if err := f.inTx(func(tx pgx.Tx) error {
		return f.svc.ChangePhone(f.ctx, tx, tenant.DefaultID, a, "+905559998877")
	}); err != nil {
		t.Fatal(err)
	}
	if c := f.contact(a); c.Phone() != "+905559998877" {
		t.Fatalf("phone not changed: %s", c.Phone())
	}
	if c := f.contact(x); c.PhoneE164 != nil {
		t.Fatalf("stale phone kept: %s", c.Phone())
	}
	if f.identityOwner("phone", "+905551112233") != a || f.identityOwner("phone", "+905559998877") != a {
		t.Fatal("phone identities")
	}
	if n := f.count(`SELECT count(*) FROM contact_identity_conflicts WHERE contact_a = $1 AND contact_b = $2 AND reason = 'number_change' AND resolved_at IS NULL`, a, x); n != 1 {
		t.Fatalf("review items: %d", n)
	}
	f.consistentPhones()
}

// The phone identity left on another contact (the trigger keeps an
// identity a number change left behind) follows contacts.phone_e164.
func TestChangePhoneClaimsStaleIdentity(t *testing.T) {
	f := newMergeFx(t)
	a := f.phoneContact("+905551112233")
	b := f.bsuidContact("TR.claim1")
	// a moves away from +90555...33; the number stays a's identity.
	if err := f.inTx(func(tx pgx.Tx) error { return f.svc.ChangePhone(f.ctx, tx, tenant.DefaultID, a, "+905551110000") }); err != nil {
		t.Fatal(err)
	}
	if err := f.inTx(func(tx pgx.Tx) error { return f.svc.ChangePhone(f.ctx, tx, tenant.DefaultID, b, "+905551112233") }); err != nil {
		t.Fatal(err)
	}
	if f.identityOwner("phone", "+905551112233") != b {
		t.Fatal("phone identity not claimed by the contact that has the phone")
	}
	f.consistentPhones()
}

// A team member merges a review item: the contacts become one, the item
// is gone; dismissing keeps both.
func TestManualMergeFromReviewItem(t *testing.T) {
	f := newMergeFx(t)
	a := f.phoneContact("+905551112233")
	x := f.phoneContact("+905559998877")
	y := f.phoneContact("+905557776655")
	f.exec(`INSERT INTO contact_notes (contact_id, body) VALUES ($1, 'x note')`, x)
	for _, other := range []uuid.UUID{x, y} {
		f.exec(`INSERT INTO contact_identity_conflicts (contact_a, contact_b, reason) VALUES ($1, $2, 'number_change')`, a, other)
	}
	// The same pair again is not a second open item.
	if err := f.q.CreateContactIdentityConflict(f.ctx, db.CreateContactIdentityConflictParams{ContactA: x, ContactB: a, Reason: "number_change"}); err != nil {
		t.Fatal(err)
	}
	items, err := f.svc.IdentityConflicts(f.ctx, 50)
	if err != nil || len(items) != 2 {
		t.Fatalf("items: %d, %v", len(items), err)
	}
	var withX, withY uuid.UUID
	for _, it := range items {
		if it.BID == x {
			withX = it.ID
		} else {
			withY = it.ID
		}
	}

	keep, err := f.svc.MergeIdentityConflict(f.ctx, withX)
	if err != nil {
		t.Fatal(err)
	}
	if keep != a {
		t.Fatalf("kept %s, want the older contact %s", keep, a)
	}
	f.gone(x)
	if n := f.count(`SELECT count(*) FROM contact_notes WHERE contact_id = $1`, a); n != 1 {
		t.Fatalf("notes: %d", n)
	}
	if f.identityOwner("phone", "+905559998877") != a {
		t.Fatal("the dropped phone is not an identity of the kept contact")
	}
	if f.mergedAudit(a)["reason"] != contacts.MergeReview {
		t.Fatal("audit reason")
	}
	f.consistentPhones()

	if err := f.svc.DismissIdentityConflict(f.ctx, withY); err != nil {
		t.Fatal(err)
	}
	if n := f.count(`SELECT count(*) FROM contact_identity_conflicts WHERE id = $1 AND resolution = 'dismissed'`, withY); n != 1 {
		t.Fatal("not dismissed")
	}
	if items, _ := f.svc.IdentityConflicts(f.ctx, 50); len(items) != 0 {
		t.Fatalf("open items left: %d", len(items))
	}
	_ = f.contact(y)
	var nf *apperr.Error
	if err := f.svc.DismissIdentityConflict(f.ctx, withY); !errors.As(err, &nf) {
		t.Fatalf("dismissing twice: %v", err)
	}
}
