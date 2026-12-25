//go:build integration

package contacts_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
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

// snapshot is what a merge (kind merge) or number change (phone_change)
// keeps about the people involved, next to the surviving contact.
func (f *mergeFx) snapshot(contact uuid.UUID, kind string) map[string]any {
	f.t.Helper()
	var raw []byte
	if err := f.pool.QueryRow(f.ctx, `SELECT data FROM contact_merge_snapshots WHERE contact_id = $1 AND kind = $2 ORDER BY id DESC LIMIT 1`, contact, kind).Scan(&raw); err != nil {
		f.t.Fatalf("snapshot: %v", err)
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		f.t.Fatal(err)
	}
	return m
}

// notAudited: none of the values is anywhere in the audit log.
func (f *mergeFx) notAudited(values ...string) {
	f.t.Helper()
	for _, v := range values {
		if n := f.count(`SELECT count(*) FROM audit_logs WHERE strpos(changes::text, $1) > 0`, v); n != 0 {
			f.t.Errorf("%q is in the audit log", v)
		}
	}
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

	for _, x := range []struct {
		conv uuid.UUID
		norm string
	}{{kc, "both"}, {dc, "both"}, {dc, "dropped"}} {
		f.exec(`INSERT INTO knowledge_questions (conversation_id, question, norm) VALUES ($1, 'q', $2)`, x.conv, x.norm)
	}
	src := f.id(`INSERT INTO knowledge_sources (kind, name) VALUES ('faq', 'SSS') RETURNING id`)
	doc := f.id(`INSERT INTO knowledge_documents (source_id, title, content, content_hash, status) VALUES ($1, 'x', 'y', 'z', 'ready') RETURNING id`, src)
	usage := f.id(`INSERT INTO ai_usage (provider_kind, model, purpose, status, conversation_id) VALUES ('fake', 'm', 'reply', 'ok', $1) RETURNING id`, dc)
	f.exec(`INSERT INTO knowledge_citations (ai_usage_id, document_id, conversation_id) VALUES ($1, $2, $3)`, usage, doc, dc)

	f.merge(p, b)

	if n := f.count(`SELECT count(*) FROM knowledge_questions WHERE conversation_id = $1`, kc); n != 2 {
		t.Fatalf("unanswered questions after the fold: %d (want 2)", n)
	}
	if n := f.count(`SELECT count(*) FROM knowledge_citations WHERE conversation_id = $1`, kc); n != 1 {
		t.Fatalf("citations after the fold: %d (want 1)", n)
	}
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
	if got := fmt.Sprint(a["conflicting_fields"]); got != "[attributes.city var1]" {
		t.Fatalf("audit fields: %v", got)
	}
	f.notAudited("İzmir", "Ankara", "ayse@example.com", "+905551112233", "TR.var1")
	snap := f.snapshot(b, "merge")
	conflicts, _ := snap["conflicting_values"].(map[string]any)
	if conflicts["var1"] != "İzmir" || conflicts["attributes"].(map[string]any)["city"] != "İzmir" {
		t.Fatalf("conflicts: %v", conflicts)
	}
	if dropped, _ := snap["dropped_contact"].(map[string]any); dropped["phone_e164"] != "+905551112233" || dropped["id"] != p.String() {
		t.Fatalf("dropped row: %v", snap["dropped_contact"])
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

func (f *mergeFx) changePhone(id uuid.UUID, phone string) {
	f.t.Helper()
	if err := f.inTx(func(tx pgx.Tx) error { return f.svc.ChangePhone(f.ctx, tx, tenant.DefaultID, id, phone) }); err != nil {
		f.t.Fatalf("change phone: %v", err)
	}
}

func (f *mergeFx) subscribeContactUpdates() {
	f.exec(`INSERT INTO webhook_endpoints (url, event_types, secret_enc, secret_last4) VALUES ('https://example.com/hook', '{contact.updated}', '\x00', '0000')`)
}

func (f *mergeFx) contactUpdates(id uuid.UUID) int {
	return f.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'contact.updated' AND payload::text LIKE '%' || $1::text || '%'`, id.String())
}

// Merging x into a keeps x's other review items: (x, y) becomes (a, y),
// open or already answered.
func TestMergeKeepsOtherReviewItems(t *testing.T) {
	for _, state := range []string{"open", "dismissed"} {
		t.Run(state, func(t *testing.T) {
			f := newMergeFx(t)
			a, x, y := f.phoneContact("+905551112233"), f.phoneContact("+905559998877"), f.phoneContact("+905557776655")
			ax := f.id(`INSERT INTO contact_identity_conflicts (contact_a, contact_b, reason) VALUES ($1, $2, 'number_change') RETURNING id`, a, x)
			xy := f.id(`INSERT INTO contact_identity_conflicts (contact_a, contact_b, reason) VALUES ($1, $2, 'number_change') RETURNING id`, x, y)
			if state == "dismissed" {
				if err := f.svc.DismissIdentityConflict(f.ctx, xy); err != nil {
					t.Fatal(err)
				}
			}
			if keep, err := f.svc.MergeIdentityConflict(f.ctx, ax); err != nil || keep != a {
				t.Fatalf("merge: %v %v", keep, err)
			}
			if n := f.count(`SELECT count(*) FROM contact_identity_conflicts WHERE id = $1 AND contact_a = $2 AND contact_b = $3
				AND (resolved_at IS NULL) = $4`, xy, a, y, state == "open"); n != 1 {
				t.Fatal("the dropped contact's other review item is lost")
			}
		})
	}
}

// Two items that become the same pair stay one open item.
func TestMergeJoinsRepeatedReviewItems(t *testing.T) {
	f := newMergeFx(t)
	a, x, y := f.phoneContact("+905551112233"), f.phoneContact("+905559998877"), f.phoneContact("+905557776655")
	for _, p := range [][2]uuid.UUID{{a, x}, {x, y}, {y, a}} {
		f.exec(`INSERT INTO contact_identity_conflicts (contact_a, contact_b, reason) VALUES ($1, $2, 'number_change')`, p[0], p[1])
	}
	f.merge(a, x)
	if n := f.count(`SELECT count(*) FROM contact_identity_conflicts`); n != 1 {
		t.Fatalf("items: %d (want the one with y)", n)
	}
}

// The audit entry and contact_merge_moves hold what undoing a fold needs:
// both conversations as they were and the ids of every row that moved.
func TestMergeRecordsWhatAFoldMoved(t *testing.T) {
	f := newMergeFx(t)
	p := f.phoneContact("+905551112233")
	b := f.bsuidContact("TR.undo1")
	kc := f.id(`INSERT INTO conversations (contact_id, phone_number_id, status, unread_count, last_message_at) VALUES ($1, $2, 'closed', 1, now() - interval '1 hour') RETURNING id`, p, f.phone)
	dc := f.id(`INSERT INTO conversations (contact_id, phone_number_id, status, unread_count) VALUES ($1, $2, 'open', 4) RETURNING id`, b, f.phone)
	msg := f.id(`INSERT INTO messages (phone_number_id, contact_id, direction, type, status) VALUES ($1, $2, 'inbound', 'text', 'received') RETURNING id`, f.phone, b)
	f.exec(`INSERT INTO messages (phone_number_id, contact_id, direction, type, status) VALUES ($1, $2, 'inbound', 'text', 'received')`, f.phone, p)
	note := f.id(`INSERT INTO conversation_notes (conversation_id, author_type, body) VALUES ($1, 'system', 'n') RETURNING id`, dc)
	cnote := f.id(`INSERT INTO contact_notes (contact_id, body) VALUES ($1, 'c') RETURNING id`, b)
	ev := f.id(`INSERT INTO consent_events (contact_id, kind, source) VALUES ($1, 'opt_in', 'manual') RETURNING id`, b)

	f.merge(p, b)

	a := f.mergedAudit(p)
	if ids := a["folded_conversations"].([]any)[0].(map[string]any); len(ids) != 2 || ids["kept"] != kc.String() || ids["dropped"] != dc.String() {
		t.Fatalf("audit: %v", ids)
	}
	folded := f.snapshot(p, "merge")["folded_conversations"].([]any)[0].(map[string]any)
	kept, _ := folded["kept_before"].(map[string]any)
	dropped, _ := folded["dropped_conversation"].(map[string]any)
	if kept["id"] != kc.String() || kept["status"] != "closed" || kept["unread_count"] != 1.0 {
		t.Fatalf("kept conversation before: %v", kept)
	}
	if dropped["id"] != dc.String() || dropped["status"] != "open" || dropped["unread_count"] != 4.0 {
		t.Fatalf("dropped conversation: %v", dropped)
	}
	for table, id := range map[string]uuid.UUID{"messages": msg, "conversation_notes": note, "contact_notes": cnote, "consent_events": ev} {
		if n := f.count(`SELECT count(*) FROM contact_merge_moves WHERE merge_id = $1 AND table_name = $2 AND row_ids = ARRAY[$3::uuid]`,
			a["merge_id"], table, id); n != 1 {
			t.Fatalf("moved %s not recorded", table)
		}
	}
}

// One category opted out on each side: after the merge both are, so the
// contact is opted out of everything.
func TestMergeDerivesFullOptOut(t *testing.T) {
	f := newMergeFx(t)
	p := f.phoneContact("+905551112233")
	b := f.bsuidContact("TR.full1")
	f.exec(`UPDATE contacts SET marketing_consent = 'opted_out', marketing_consent_at = now() - interval '2 days' WHERE id = $1`, p)
	f.exec(`UPDATE contacts SET service_consent = 'opted_out', service_consent_at = now() - interval '1 day' WHERE id = $1`, b)
	f.merge(p, b)
	c := f.contact(p)
	if c.OptedOutAt == nil || c.ServiceConsentAt == nil || !c.OptedOutAt.Equal(*c.ServiceConsentAt) {
		t.Fatalf("opted_out_at %v, want the later opt-out %v", c.OptedOutAt, c.ServiceConsentAt)
	}
}

// The opt-out time follows the merged consent: a person who was only
// imported does not keep one who agreed out of campaigns.
func TestMergeOptedOutAtFollowsConsent(t *testing.T) {
	imported := `UPDATE contacts SET marketing_consent = 'opted_out', marketing_consent_source = 'imported_from_phone', marketing_consent_at = now(),
		service_consent = 'opted_out', service_consent_source = 'imported_from_phone', service_consent_at = now(), opted_out_at = now() WHERE id = $1`
	agreed := `UPDATE contacts SET marketing_consent = 'opted_in', marketing_consent_source = 'manual', service_consent = 'opted_in', service_consent_source = 'manual' WHERE id = $1`
	// Written before consent per category: only the flag says it.
	legacy := `UPDATE contacts SET marketing_consent = 'unknown', service_consent = 'unknown', opted_out_at = now() - interval '300 days', opt_out_reason = 'STOP' WHERE id = $1`
	for _, tc := range []struct {
		name, kept, dropped string
		out                 bool
	}{
		{"imported into agreed", agreed, imported, false},
		{"agreed into imported", imported, agreed, false},
		{"old opt-out into agreed", agreed, legacy, true},
		{"agreed into old opt-out", legacy, agreed, true},
		{"imported into old opt-out", legacy, imported, true},
		{"old opt-out into imported", imported, legacy, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newMergeFx(t)
			p, b := f.phoneContact("+905551112233"), f.bsuidContact("TR.oo1")
			f.exec(tc.kept, p)
			f.exec(tc.dropped, b)
			f.merge(p, b)
			c := f.contact(p)
			want := "opted_in"
			if tc.out {
				want = "opted_out"
			}
			if c.MarketingConsent != want || c.ServiceConsent != want || (c.OptedOutAt != nil) != tc.out {
				t.Fatalf("marketing %s service %s opted_out_at %v", c.MarketingConsent, c.ServiceConsent, c.OptedOutAt)
			}
			if !tc.out {
				return
			}
			if time.Since(*c.OptedOutAt) < 200*24*time.Hour || c.OptOutReason == nil || *c.OptOutReason != "STOP" ||
				(c.MarketingConsentSource != nil && *c.MarketingConsentSource == "imported_from_phone") {
				t.Fatalf("the person's own opt-out was replaced: at %v reason %v source %v", c.OptedOutAt, c.OptOutReason, c.MarketingConsentSource)
			}
		})
	}
}

// The pending handoff belongs to the conversation whose owner is kept, and
// the panel hears about the folded conversation.
func TestFoldFollowsActiveSideAndAnnounces(t *testing.T) {
	f := newMergeFx(t)
	p := f.phoneContact("+905551112233")
	b := f.bsuidContact("TR.hand1")
	u := f.id(`INSERT INTO users (email, name, password_hash) VALUES ('u1@example.com', 'U1', 'x') RETURNING id`)
	kc := f.id(`INSERT INTO conversations (contact_id, phone_number_id, last_message_at) VALUES ($1, $2, now() - interval '2 hours') RETURNING id`, p, f.phone)
	f.exec(`INSERT INTO conversations (contact_id, phone_number_id, assignee_id, owner_type) VALUES ($1, $2, $3, 'human')`, b, f.phone, u)
	h := f.id(`INSERT INTO conversation_handoffs (conversation_id, from_type, to_type, reason, actor_type) VALUES ($1, 'ai', 'pool', 'manual', 'system') RETURNING id`, kc)
	f.exec(`UPDATE conversations SET pending_handoff_id = $2 WHERE id = $1`, kc, h)
	item := f.id(`INSERT INTO contact_identity_conflicts (contact_a, contact_b, reason) VALUES ($1, $2, 'number_change') RETURNING id`, p, b)

	if _, err := f.svc.MergeIdentityConflict(f.ctx, item); err != nil {
		t.Fatal(err)
	}
	if n := f.count(`SELECT count(*) FROM conversations WHERE id = $1 AND assignee_id = $2 AND pending_handoff_id IS NULL`, kc, u); n != 1 {
		t.Fatal("a handoff of the older side is pending on the active one's owner")
	}
	if n := f.count(`SELECT count(*) FROM outbox_events WHERE topic LIKE '%conversation:' || $1::text AND payload->>'conversation_id' = $1::text`, kc.String()); n == 0 {
		t.Fatal("no realtime event for the folded conversation")
	}
}

// A manual merge waits for the people's locks before it takes the review
// item, the order the webhooks use: otherwise the two deadlock.
func TestManualMergeLocksPeopleFirst(t *testing.T) {
	f := newMergeFx(t)
	a, x := f.phoneContact("+905551112233"), f.phoneContact("+905559998877")
	item := f.id(`INSERT INTO contact_identity_conflicts (contact_a, contact_b, reason) VALUES ($1, $2, 'number_change') RETURNING id`, a, x)
	tx, err := f.pool.Begin(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(f.ctx) }()
	if err := db.New(tx).LockContactIdentity(f.ctx, contacts.IdentityLockKey("phone", "+905559998877", "")); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() {
		_, err := f.svc.MergeIdentityConflict(f.ctx, item)
		done <- err
	}()
	deadline := time.Now().Add(10 * time.Second)
	for {
		var n int
		if err := f.tdb.Owner.QueryRow(context.Background(), `SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted
			AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		if n > 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the merge never waited for the person's lock")
		}
		time.Sleep(20 * time.Millisecond)
	}
	if _, err := tx.Exec(f.ctx, `SELECT 1 FROM contact_identity_conflicts WHERE id = $1 FOR UPDATE NOWAIT`, item); err != nil {
		t.Fatalf("the merge holds the review item while it waits for the person: %v", err)
	}
	if err := tx.Commit(f.ctx); err != nil {
		t.Fatal(err)
	}
	if err := <-done; err != nil {
		t.Fatal(err)
	}
}

// A number change is in the audit log and announced for both contacts; the
// moving contact inherits an opt-out and a Stop, and only those.
func TestChangePhoneAuditWebhooksConsent(t *testing.T) {
	f := newMergeFx(t)
	f.subscribeContactUpdates()
	a, x := f.phoneContact("+905551112233"), f.phoneContact("+905559998877")
	stopped := time.Now().Add(-time.Hour).UTC().Truncate(time.Microsecond)
	f.exec(`UPDATE contacts SET marketing_consent = 'opted_in', service_consent = 'opted_in' WHERE id = $1`, a)
	f.exec(`UPDATE contacts SET marketing_consent = 'opted_out', marketing_consent_source = 'keyword', meta_marketing_stopped_at = $2 WHERE id = $1`, x, stopped)

	f.changePhone(a, "+905559998877")

	c := f.contact(a)
	if c.MarketingConsent != "opted_out" || c.ServiceConsent != "opted_in" || c.OptedOutAt != nil {
		t.Fatalf("consent: marketing %s service %s", c.MarketingConsent, c.ServiceConsent)
	}
	if c.MetaMarketingStoppedAt == nil || !c.MetaMarketingStoppedAt.Equal(stopped) {
		t.Fatalf("Stop: %v", c.MetaMarketingStoppedAt)
	}
	if n := f.count(`SELECT count(*) FROM consent_events WHERE contact_id = $1 AND note LIKE '%' || $2::text || '%'`, a, x.String()); n != 2 {
		t.Fatalf("consent events: %d", n)
	}
	for _, id := range []uuid.UUID{a, x} {
		if f.contactUpdates(id) == 0 {
			t.Fatalf("no contact.updated for %s", id)
		}
	}
	var raw []byte
	if err := f.pool.QueryRow(f.ctx, `SELECT changes FROM audit_logs WHERE action = 'contact.phone_changed' AND entity_id = $1`, a).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var ch map[string]any
	_ = json.Unmarshal(raw, &ch)
	if fmt.Sprint(ch["changed_fields"]) != "[phone]" || ch["previous_contact_id"] != x.String() {
		t.Fatalf("audit: %v", ch)
	}
	f.notAudited("+905551112233", "+905559998877", "905551112233")
	if snap := f.snapshot(a, "phone_change"); snap["phone_before"] != "+905551112233" || snap["phone_after"] != "+905559998877" {
		t.Fatalf("snapshot: %v", snap)
	}
	// Onto a contact without a phone: nothing to inherit, still recorded.
	b := f.bsuidContact("TR.cp1")
	f.changePhone(b, "+905550001122")
	if n := f.count(`SELECT count(*) FROM audit_logs WHERE action = 'contact.phone_changed' AND entity_id = $1`, b); n != 1 {
		t.Fatal("first phone not in the audit log")
	}
}

// Ad referrals follow the contact, and the move is recorded.
func TestMergeMovesReferrals(t *testing.T) {
	f := newMergeFx(t)
	p, b := f.phoneContact("+905551112233"), f.bsuidContact("TR.ref1")
	ref := f.id(`INSERT INTO contact_referrals (contact_id, source_id) VALUES ($1, 'ad-1') RETURNING id`, b)
	f.merge(p, b)
	if n := f.count(`SELECT count(*) FROM contact_referrals WHERE id = $1 AND contact_id = $2`, ref, p); n != 1 {
		t.Fatal("the referral was lost")
	}
	if n := f.count(`SELECT count(*) FROM contact_merge_moves WHERE table_name = 'contact_referrals' AND row_ids = ARRAY[$1::uuid] AND from_id = $2`, ref, b); n != 1 {
		t.Fatal("the move is not recorded")
	}
}

// One person gets a campaign once: of a merged contact's rows that are
// still to be sent, one is left, and none when the campaign already went
// out to them. A failed send does not count.
func TestMergeSkipsRepeatedCampaignRecipients(t *testing.T) {
	for _, tc := range []struct {
		name, keptState, keptMsg, dropState string
		wantPending                         int
		wantSkipped                         int
	}{
		{"both pending", "pending", "", "pending", 1, 1},
		{"already sent", "queued", "delivered", "pending", 0, 1},
		{"waiting for a resend", "retry", "failed", "pending", 0, 1},
		{"send failed", "queued", "failed", "pending", 1, 0},
		{"skipped", "skipped", "", "pending", 1, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newMergeFx(t)
			p, b := f.phoneContact("+905551112233"), f.phoneContact("+905559998877")
			c := f.id(`INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, audience)
				VALUES ('c', 'running', $1, 't', 'tr', '{"all": true}') RETURNING id`, f.phone)
			other := f.id(`INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, audience)
				VALUES ('other', 'running', $1, 't', 'tr', '{"all": true}') RETURNING id`, f.phone)
			add := func(campaign, contact uuid.UUID, phone, state, msg string) {
				f.exec(`INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state, msg_status) VALUES ($1, $2, $3, $4, nullif($5, ''))`,
					campaign, contact, phone, state, msg)
			}
			add(c, p, "+905551112233", tc.keptState, tc.keptMsg)
			add(c, b, "+905559998877", tc.dropState, "")
			add(other, b, "+905559998877", "pending", "")
			f.merge(p, b)
			if n := f.count(`SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'pending'`, c); n != tc.wantPending {
				t.Fatalf("pending: %d, want %d", n, tc.wantPending)
			}
			if n := f.count(`SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'skipped' AND skip_reason = 'contact_merged'
				AND campaign_recipient_class(state, skip_reason, msg_status, failure_class) IS NULL`, c); n != tc.wantSkipped {
				t.Fatalf("skipped: %d, want %d", n, tc.wantSkipped)
			}
			if n := f.count(`SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND contact_id = $2 AND state = 'pending'`, other, p); n != 1 {
				t.Fatal("the contact lost its place in another campaign")
			}
			if ids, _ := f.mergedAudit(p)["skipped_recipient_ids"].([]any); len(ids) != tc.wantSkipped {
				t.Fatalf("audit: %v", ids)
			}
		})
	}
}

// An opt-out being saved on the phone's previous contact while the number
// change runs is inherited too.
func TestChangePhoneInheritsConcurrentOptOut(t *testing.T) {
	f := newMergeFx(t)
	a, x := f.phoneContact("+905551112233"), f.phoneContact("+905559998877")
	tx, err := f.pool.Begin(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(f.ctx) }()
	if _, err := tx.Exec(f.ctx, `UPDATE contacts SET marketing_consent = 'opted_out' WHERE id = $1`, x); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() {
		done <- f.inTx(func(tx pgx.Tx) error { return f.svc.ChangePhone(f.ctx, tx, tenant.DefaultID, a, "+905559998877") })
	}()
	deadline := time.Now().Add(10 * time.Second)
	for {
		var n int
		if err := f.tdb.Owner.QueryRow(context.Background(), `SELECT count(*) FROM pg_stat_activity
			WHERE datname = current_database() AND wait_event_type = 'Lock'`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		if n > 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the number change never waited for the contact")
		}
		time.Sleep(20 * time.Millisecond)
	}
	if err := tx.Commit(f.ctx); err != nil {
		t.Fatal(err)
	}
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if c := f.contact(a); c.MarketingConsent != "opted_out" {
		t.Fatalf("marketing: %s", c.MarketingConsent)
	}
}

// Deleting the surviving contact removes what its merge and number change
// kept about both people; the audit log never had it.
func TestDeleteContactRemovesMergeSnapshots(t *testing.T) {
	f := newMergeFx(t)
	p, b := f.phoneContact("+905551112233"), f.bsuidContact("TR.del1")
	f.exec(`UPDATE contacts SET name = 'Ayşe Yılmaz', var1 = 'secret-a' WHERE id = $1`, p)
	f.exec(`UPDATE contacts SET name = 'Ayşe Y.', profile_name = 'ayse-profile', var1 = 'secret-b', opt_out_reason = 'secret-note' WHERE id = $1`, b)
	f.exec(`INSERT INTO contact_identities (contact_id, kind, value) VALUES ($1, 'username', 'ayse.user')`, b)
	f.merge(p, b)
	f.changePhone(p, "+905550001122")
	if n := f.count(`SELECT count(*) FROM contact_merge_snapshots WHERE contact_id = $1`, p); n != 2 {
		t.Fatalf("snapshots: %d, want 2", n)
	}

	if _, err := f.svc.Erase(f.ctx, []uuid.UUID{p}); err != nil {
		t.Fatal(err)
	}
	if n := f.count(`SELECT count(*) FROM contact_merge_snapshots`); n != 0 {
		t.Fatalf("%d snapshots left", n)
	}
	f.notAudited("Ayşe", "ayse-profile", "ayse.user", "secret", "5551112233", "5550001122", "TR.del1")
}

// When the surviving contact is merged into another, what its own merge
// kept goes along.
func TestMergeOfMergeKeepsSnapshot(t *testing.T) {
	f := newMergeFx(t)
	p, b, c := f.phoneContact("+905551112233"), f.bsuidContact("TR.mm1"), f.phoneContact("+905559998877")
	f.merge(b, c) // b survives with c's phone
	f.merge(p, b)
	var dropped []string
	rows, err := f.pool.Query(f.ctx, `SELECT data->'dropped_contact'->>'id' FROM contact_merge_snapshots WHERE contact_id = $1 ORDER BY id`, p)
	if err != nil {
		t.Fatal(err)
	}
	if dropped, err = pgx.CollectRows(rows, pgx.RowTo[string]); err != nil {
		t.Fatal(err)
	}
	if len(dropped) != 2 || dropped[0] != c.String() || dropped[1] != b.String() {
		t.Fatalf("snapshots of the survivor: %v", dropped)
	}
}
