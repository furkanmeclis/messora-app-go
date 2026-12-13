//go:build integration

package app

import (
	"context"
	"encoding/json"
	"errors"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The webhook harness lives in this package, so the BSUID tests of
// messaging/webhook.go do too.

const portfolio = whatsapptest.DefaultBusinessID

// inboundFrom delivers one text message from sender and processes it.
func (h *harness) inboundFrom(s whatsapptest.Sender, wamid, body string) {
	h.t.Helper()
	if code := h.webhook(whatsapptest.InboundFrom(testPNID, s, wamid, body, time.Now())); code != 200 {
		h.t.Fatalf("webhook: %d", code)
	}
}

// identityOwner is the contact that has the identity, "" when none does.
func (h *harness) identityOwner(kind, value string) string {
	h.t.Helper()
	var id []string
	rows, err := h.pool.Query(h.ctx(), `SELECT contact_id::text FROM contact_identities WHERE kind = $1 AND value = $2`, kind, value)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var s string
		_ = rows.Scan(&s)
		id = append(id, s)
	}
	if len(id) > 1 {
		h.t.Fatalf("identity %s %s has %d owners", kind, value, len(id))
	}
	if len(id) == 0 {
		return ""
	}
	return id[0]
}

// identities lists a contact's identities as "kind:value[@portfolio]".
func (h *harness) identities(contact string) []string {
	h.t.Helper()
	rows, err := h.pool.Query(h.ctx(), `SELECT kind || ':' || value || coalesce('@' || business_portfolio_id, '')
		FROM contact_identities WHERE contact_id = $1`, contact)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var s string
		_ = rows.Scan(&s)
		out = append(out, s)
	}
	sort.Strings(out)
	return out
}

// messageContact is the contact of the message with wamid.
func (h *harness) messageContact(wamid string) string {
	h.t.Helper()
	var id string
	if err := h.pool.QueryRow(h.ctx(), "SELECT contact_id::text FROM messages WHERE wamid = $1", wamid).Scan(&id); err != nil {
		h.t.Fatalf("message %s: %v", wamid, err)
	}
	return id
}

func TestAccountStoresBusinessPortfolio(t *testing.T) {
	h := newHarness(t)
	h.connect()
	if n := h.count("SELECT count(*) FROM whatsapp_accounts WHERE business_portfolio_id = $1", portfolio); n != 1 {
		t.Fatalf("portfolio not stored: %d", n)
	}
}

func TestBSUIDFormatValidated(t *testing.T) {
	h := newHarness(t)
	h.connect()

	// A malformed user id next to a phone: the message lands on the phone
	// contact, the bad id is not recorded.
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "tr.lowercase", Name: "Ayşe"}, "wamid.f1", "Merhaba")
	c := h.contactID("+" + testCustomer)
	if h.messageContact("wamid.f1") != c {
		t.Fatal("message not on the phone contact")
	}
	if n := h.count("SELECT count(*) FROM contact_identities WHERE kind IN ('bsuid', 'parent_bsuid')"); n != 0 {
		t.Fatalf("malformed BSUID stored: %d", n)
	}
	// Nothing usable at all: dropped, nothing created.
	h.inboundFrom(whatsapptest.Sender{UserID: "1234"}, "wamid.f2", "Merhaba")
	if h.count("SELECT count(*) FROM messages WHERE wamid = 'wamid.f2'") != 0 || h.count("SELECT count(*) FROM contacts") != 1 {
		t.Fatal("a message without a usable sender was stored")
	}
}

func TestUsernameOnlySenderNotDropped(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()

	if code := h.webhook(whatsapptest.InboundFromUserID(testPNID, "TR.u1x9", "@ayse", "wamid.u1", "Merhaba", time.Now())); code != 200 {
		t.Fatalf("webhook: %d", code)
	}
	c := h.messageContact("wamid.u1")
	if h.count("SELECT count(*) FROM contacts WHERE id = $1 AND phone_e164 IS NULL", c) != 1 {
		t.Fatal("the contact should have no phone")
	}
	if ids := h.identities(c); !has(ids, "bsuid:TR.u1x9@"+portfolio) || !has(ids, "username:ayse") {
		t.Fatalf("identities: %v", ids)
	}
	// Old clients keep working: an empty phone in the inbox.
	cs := h.conversations(owner, "")
	if len(cs) != 1 || cs[0]["contact"].(map[string]any)["phone"] != "" {
		t.Fatalf("conversations: %v", cs)
	}
	// The same default consent as any new inbound contact.
	h.inbound(testCustomer, "wamid.u2", "Merhaba", time.Now())
	if a, b := h.contactConsent(owner, c), h.contactConsent(owner, h.contactID("+"+testCustomer)); !sameConsent(a, b) {
		t.Fatalf("consent differs: %v vs %v", a, b)
	}
	// The next message of the same user lands on the same contact.
	if code := h.webhook(whatsapptest.InboundFromUserID(testPNID, "TR.u1x9", "ayse", "wamid.u3", "Orada mısınız?", time.Now())); code != 200 {
		t.Fatalf("webhook: %d", code)
	}
	if h.messageContact("wamid.u3") != c || h.count("SELECT count(*) FROM contacts") != 2 {
		t.Fatal("second message created another contact")
	}
}

// sameConsent compares two consent objects without their timestamps.
func sameConsent(a, b map[string]any) bool {
	strip := func(m map[string]any) string {
		out := map[string]any{}
		for k, v := range m {
			if strings.HasSuffix(k, "_at") {
				continue
			}
			out[k] = v
		}
		j, _ := json.Marshal(out)
		return string(j)
	}
	return strip(a) == strip(b)
}

func TestBSUIDThenPhoneSameContact(t *testing.T) {
	h := newHarness(t)
	h.connect()

	h.inboundFrom(whatsapptest.Sender{UserID: "TR.b1", Username: "ayse"}, "wamid.b1", "Merhaba")
	c := h.messageContact("wamid.b1")
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.b1", Name: "Ayşe"}, "wamid.b2", "Numaram bu")
	if h.messageContact("wamid.b2") != c {
		t.Fatal("phone + known BSUID created another contact")
	}
	if h.count("SELECT count(*) FROM contacts") != 1 || h.contactID("+"+testCustomer) != c {
		t.Fatal("phone not filled in on the BSUID contact")
	}
	if h.identityOwner("phone", "+"+testCustomer) != c {
		t.Fatal("phone identity missing")
	}
	// The phone alone now finds the contact too.
	h.inbound(testCustomer, "wamid.b3", "Tekrar", time.Now())
	if h.messageContact("wamid.b3") != c {
		t.Fatal("phone-only message went elsewhere")
	}
}

func TestPhoneThenBSUIDSameContact(t *testing.T) {
	h := newHarness(t)
	h.connect()

	h.inbound(testCustomer, "wamid.p1", "Merhaba", time.Now())
	c := h.contactID("+" + testCustomer)
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.p1", ParentUserID: "TR.ENT.p1", Username: "ayse"}, "wamid.p2", "Yine ben")
	if h.messageContact("wamid.p2") != c {
		t.Fatal("phone + BSUID went elsewhere")
	}
	ids := h.identities(c)
	for _, want := range []string{"phone:+" + testCustomer, "bsuid:TR.p1@" + portfolio, "parent_bsuid:TR.ENT.p1@" + portfolio, "username:ayse"} {
		if !has(ids, want) {
			t.Fatalf("identity %s missing: %v", want, ids)
		}
	}
	// Later Meta omits the phone: the BSUID finds the contact.
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.p1", Username: "ayse"}, "wamid.p3", "Telefonsuz")
	if h.messageContact("wamid.p3") != c || h.count("SELECT count(*) FROM contacts") != 1 {
		t.Fatal("BSUID-only message created another contact")
	}
}

// Phone and BSUID name two different contacts in one payload: they are
// one person and are merged into the phone contact (contact_merge tests).
func TestPhoneAndBSUIDOnDifferentContactsMerge(t *testing.T) {
	h := newHarness(t)
	h.connect()

	h.inboundFrom(whatsapptest.Sender{UserID: "TR.c1"}, "wamid.c1", "BSUID")
	b := h.messageContact("wamid.c1")
	h.inbound(testCustomer, "wamid.c2", "Telefon", time.Now())
	p := h.contactID("+" + testCustomer)
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.c1"}, "wamid.c3", "İkisi")
	if h.messageContact("wamid.c3") != p || h.messageContact("wamid.c1") != p {
		t.Fatal("messages not on the phone contact")
	}
	if h.identityOwner("bsuid", "TR.c1") != p || h.count("SELECT count(*) FROM contacts WHERE id = $1", b) != 0 {
		t.Fatal("the BSUID contact was not merged into the phone contact")
	}
	if n := h.count("SELECT count(*) FROM conversations"); n != 1 {
		t.Fatalf("conversations: %d (want one thread)", n)
	}
	h.consistentPhones()
}

func TestStatusAddsAliases(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()

	h.inbound(testCustomer, "wamid.s0", "Merhaba", time.Now())
	c := h.contactID("+" + testCustomer)
	id, wamid := h.sentText(token)
	h.webhook(whatsapptest.StatusForUser(testPNID, wamid, "delivered", testCustomer, "TR.s1", "TR.ENT.s1", id, time.Now()))
	ids := h.identities(c)
	if !has(ids, "bsuid:TR.s1@"+portfolio) || !has(ids, "parent_bsuid:TR.ENT.s1@"+portfolio) {
		t.Fatalf("aliases not recorded: %v", ids)
	}
}

func TestStatusMatchedByRecipientUserID(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()

	h.inbound(testCustomer, "wamid.r0", "Merhaba", time.Now())
	c := h.contactID("+" + testCustomer)
	id, wamid := h.sentText(token)
	// No recipient_id at all: the user adopted a username.
	h.webhook(whatsapptest.StatusForUser(testPNID, wamid, "read", "", "TR.r1", "", "", time.Now()))
	if s := h.message(token, id)["status"]; s != "read" {
		t.Fatalf("status not applied: %v", s)
	}
	if h.identityOwner("bsuid", "TR.r1") != c {
		t.Fatal("recipient BSUID not recorded on the contact")
	}
	// The customer's next message, without a phone, finds the contact.
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.r1"}, "wamid.r2", "Teşekkürler")
	if h.messageContact("wamid.r2") != c {
		t.Fatal("BSUID from the status does not resolve")
	}
}

// sentText sends and delivers a text to the test customer.
func (h *harness) sentText(token string) (id, wamid string) {
	h.t.Helper()
	r := h.send(token, map[string]any{"to": "+" + testCustomer, "type": "text", "text": map[string]any{"body": "Merhaba!"}})
	h.expect(r, 202, "")
	id = r.data()["id"].(string)
	if err := h.deliver(id); err != nil {
		h.t.Fatal(err)
	}
	return id, h.message(token, id)["wamid"].(string)
}

func TestUserChangedUserID(t *testing.T) {
	h := newHarness(t)
	h.connect()

	h.inboundFrom(whatsapptest.Sender{UserID: "TR.old1", ParentUserID: "TR.ENT.old1", Username: "ayse"}, "wamid.i1", "Merhaba")
	c := h.messageContact("wamid.i1")
	h.webhook(whatsapptest.SystemMessage(testPNID, whatsapptest.Sender{UserID: "TR.new1", Username: "ayse"}, "wamid.i2",
		whatsapp.System{Type: "user_changed_user_id", Body: "User changed", PreviousUserID: "TR.old1", UserID: "TR.new1",
			PreviousParentUserID: "TR.ENT.old1", ParentUserID: "TR.ENT.new1"}, time.Now()))
	ids := h.identities(c)
	for _, want := range []string{"bsuid:TR.old1@" + portfolio, "bsuid:TR.new1@" + portfolio,
		"parent_bsuid:TR.ENT.old1@" + portfolio, "parent_bsuid:TR.ENT.new1@" + portfolio} {
		if !has(ids, want) {
			t.Fatalf("identity %s missing: %v", want, ids)
		}
	}
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.new1"}, "wamid.i3", "Yeni")
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.old1"}, "wamid.i4", "Eski")
	if h.messageContact("wamid.i3") != c || h.messageContact("wamid.i4") != c || h.count("SELECT count(*) FROM contacts") != 1 {
		t.Fatal("old and new ids must both resolve to the contact")
	}
}

func TestUserChangedNumber(t *testing.T) {
	h := newHarness(t)
	h.connect()
	const newNumber = "905559998877"

	h.inbound(testCustomer, "wamid.n1", "Merhaba", time.Now())
	c := h.contactID("+" + testCustomer)
	h.webhook(whatsapptest.SystemMessage(testPNID, whatsapptest.Sender{WaID: testCustomer}, "wamid.n2",
		whatsapp.System{Type: "user_changed_number", Body: "User changed number", WaID: newNumber}, time.Now()))
	if h.contactID("+"+newNumber) != c {
		t.Fatal("phone not moved to the new number")
	}
	if ids := h.identities(c); !has(ids, "phone:+"+testCustomer) || !has(ids, "phone:+"+newNumber) {
		t.Fatalf("old number not kept as an identity: %v", ids)
	}
	h.inbound(newNumber, "wamid.n3", "Yeni numara", time.Now())
	if h.messageContact("wamid.n3") != c || h.count("SELECT count(*) FROM contacts") != 1 {
		t.Fatal("the new number must find the contact")
	}
}

// Two webhooks of one BSUID-only user processed at the same time end up
// on one contact (the per-contact lock serialises them).
func TestPerContactLockSerialises(t *testing.T) {
	h := newHarness(t)
	h.connect()

	for i, wamid := range []string{"wamid.l1", "wamid.l2", "wamid.l3", "wamid.l4"} {
		body := whatsapptest.InboundFrom(testPNID, whatsapptest.Sender{UserID: "TR.lock1", ParentUserID: "TR.ENT.lock1", Username: "ayse"},
			wamid, "Merhaba", time.Now().Add(time.Duration(i)*time.Second))
		if code, err := whatsapptest.Deliver(h.ctx(), h.srv.URL+"/webhooks/whatsapp", testAppSecret, body); err != nil || code != 200 {
			t.Fatalf("deliver: %d %v", code, err)
		}
	}
	var ids []uuid.UUID
	rows, err := h.pool.Query(h.ctx(), "SELECT id FROM webhook_events WHERE status = 'pending'")
	if err != nil {
		t.Fatal(err)
	}
	for rows.Next() {
		var id uuid.UUID
		_ = rows.Scan(&id)
		ids = append(ids, id)
	}
	rows.Close()
	if len(ids) != 4 {
		t.Fatalf("events: %d", len(ids))
	}
	var wg sync.WaitGroup
	errs := make([]error, len(ids))
	start := make(chan struct{})
	for i, id := range ids {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			errs[i] = h.svc.messaging.ProcessWebhook(h.ctx(), id, 0, 10)
		}()
	}
	close(start)
	wg.Wait()
	if err := errors.Join(errs...); err != nil {
		t.Fatal(err)
	}
	if n := h.count("SELECT count(*) FROM contacts"); n != 1 {
		t.Fatalf("contacts: %d", n)
	}
	if n := h.count("SELECT count(*) FROM messages WHERE direction = 'inbound'"); n != 4 {
		t.Fatalf("messages: %d", n)
	}
}

// A WhatsApp Stop from a user known only by BSUID reaches their contact.
func TestUserPreferenceByBSUID(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()

	h.inboundFrom(whatsapptest.Sender{UserID: "TR.pref1"}, "wamid.q1", "Merhaba")
	c := h.messageContact("wamid.q1")
	h.webhook(whatsapptest.UserPreferences(testWABA, testPNID, whatsapp.UserPreference{UserID: "TR.pref1", Category: "marketing_messages",
		Value: "stop", Timestamp: json.Number(fmtUnix(time.Now().Add(-time.Minute)))}))
	h.drain()
	if cs := h.contactConsent(token, c); cs["meta_marketing_stopped_at"] == nil {
		t.Fatalf("stop not applied: %v", cs)
	}
}

// An account whose portfolio is unknown cannot store BSUIDs: messages are
// still stored, matched by phone or username.
func TestMissingPortfolioFallsBackToPhone(t *testing.T) {
	h := newHarness(t)
	h.connect()
	if _, err := h.pool.Exec(h.ctx(), "UPDATE whatsapp_accounts SET business_portfolio_id = NULL"); err != nil {
		t.Fatal(err)
	}

	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.m1", Username: "ayse"}, "wamid.m1", "Merhaba")
	if h.messageContact("wamid.m1") != h.contactID("+"+testCustomer) {
		t.Fatal("message not on the phone contact")
	}
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.m2", Username: "mehmet"}, "wamid.m2", "Merhaba")
	c := h.messageContact("wamid.m2")
	if h.identityOwner("username", "mehmet") != c {
		t.Fatal("username-only contact not recorded")
	}
	if n := h.count("SELECT count(*) FROM contact_identities WHERE kind IN ('bsuid', 'parent_bsuid')"); n != 0 {
		t.Fatalf("BSUIDs stored without a portfolio: %d", n)
	}
}

// Missing portfolio and nothing but a BSUID: the message cannot be stored
// (the hourly portfolio sync closes this window). Pinned so the gap stays
// visible.
func TestMissingPortfolioDropsBSUIDOnlySender(t *testing.T) {
	h := newHarness(t)
	h.connect()
	if _, err := h.pool.Exec(h.ctx(), "UPDATE whatsapp_accounts SET business_portfolio_id = NULL"); err != nil {
		t.Fatal(err)
	}
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.d1"}, "wamid.d1", "Merhaba")
	if h.count("SELECT count(*) FROM messages WHERE wamid = 'wamid.d1'") != 0 || h.count("SELECT count(*) FROM contacts") != 0 {
		t.Fatal("a BSUID-only message was stored without a portfolio")
	}
	if h.count("SELECT count(*) FROM webhook_events WHERE status = 'pending'") != 0 {
		t.Fatal("the event must not be left for retries")
	}
}

// A Stop that names the phone and the BSUID records the BSUID on the phone
// contact, as an inbound message does.
func TestUserPreferenceWithPhoneRecordsBSUID(t *testing.T) {
	h := newHarness(t)
	h.connect()

	h.inbound(testCustomer, "wamid.v1", "Merhaba", time.Now())
	c := h.contactID("+" + testCustomer)
	h.webhook(whatsapptest.UserPreferences(testWABA, testPNID, whatsapp.UserPreference{WaID: testCustomer, UserID: "TR.v1",
		ParentUserID: "TR.ENT.v1", Category: "marketing_messages", Value: "stop", Timestamp: json.Number(fmtUnix(time.Now().Add(-time.Minute)))}))
	h.drain()
	if ids := h.identities(c); !has(ids, "bsuid:TR.v1@"+portfolio) || !has(ids, "parent_bsuid:TR.ENT.v1@"+portfolio) {
		t.Fatalf("BSUID not recorded on the phone contact: %v", ids)
	}
}

// The identity lock refuses to run without a tenant instead of locking
// nothing.
func TestContactIdentityLockNeedsTenant(t *testing.T) {
	h := newHarness(t)
	ctx := tenant.System(context.Background()) // the app role, no tenant set
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	err = db.New(tx).LockContactIdentity(ctx, "phone:+905551112233")
	var pe *pgconn.PgError
	if !errors.As(err, &pe) || pe.Code != "42501" {
		t.Fatalf("lock without a tenant: %v", err)
	}
}
