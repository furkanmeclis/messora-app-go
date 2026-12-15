//go:build integration

package app

import (
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// Merging contacts WhatsApp shows to be one person, and number changes
// (messaging/identity.go with contacts/merge.go). Merge's own rules are
// tested in the contacts package.

// consistentPhones: every contact's phone is its own phone identity.
func (h *harness) consistentPhones() {
	h.t.Helper()
	if n := h.count(`SELECT count(*) FROM contacts c WHERE c.phone_e164 IS NOT NULL AND NOT EXISTS (
		SELECT 1 FROM contact_identities i WHERE i.kind = 'phone' AND i.value = c.phone_e164 AND i.contact_id = c.id)`); n != 0 {
		h.t.Fatalf("%d contacts whose phone identity is not theirs", n)
	}
}

const otherNumber = "905559998877"

// A known BSUID arriving with a phone nobody has, different from its
// contact's: the person changed number. No merge, the phone is updated,
// the old one stays an identity.
func TestBSUIDWithDifferentPhoneIsNumberChange(t *testing.T) {
	h := newHarness(t)
	h.connect()

	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.nc1"}, "wamid.nc1", "Merhaba")
	c := h.messageContact("wamid.nc1")
	h.inboundFrom(whatsapptest.Sender{WaID: otherNumber, UserID: "TR.nc1"}, "wamid.nc2", "Yeni numaram")
	if h.messageContact("wamid.nc2") != c || h.count("SELECT count(*) FROM contacts") != 1 {
		t.Fatal("a number change created another contact")
	}
	if h.contactID("+"+otherNumber) != c {
		t.Fatal("phone not updated")
	}
	if ids := h.identities(c); !has(ids, "phone:+"+testCustomer) || !has(ids, "phone:+"+otherNumber) {
		t.Fatalf("old phone not kept: %v", ids)
	}
	if n := h.count("SELECT count(*) FROM contact_identity_conflicts"); n != 0 {
		t.Fatalf("review items: %d", n)
	}
	h.consistentPhones()
}

// A number change onto a phone another contact has, by user_changed_number
// or by a BSUID arriving with that phone: never merged. The stale phone is
// cleared, both contacts stay, a review item is created.
func TestNumberChangeOntoExistingContactCreatesReviewItem(t *testing.T) {
	for _, via := range []string{"system", "bsuid"} {
		t.Run(via, func(t *testing.T) {
			h := newHarness(t)
			h.connect()

			h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.rv1"}, "wamid.rv1", "Merhaba")
			c := h.messageContact("wamid.rv1")
			h.inbound(otherNumber, "wamid.rv2", "Ben başkasıyım", time.Now())
			x := h.contactID("+" + otherNumber)
			if via == "system" {
				h.webhook(whatsapptest.SystemMessage(testPNID, whatsapptest.Sender{WaID: testCustomer}, "wamid.rv3",
					whatsapp.System{Type: "user_changed_number", Body: "User changed number", WaID: otherNumber}, time.Now()))
			} else {
				h.inboundFrom(whatsapptest.Sender{WaID: otherNumber, UserID: "TR.rv1"}, "wamid.rv3", "Yeni numaram")
				if h.messageContact("wamid.rv3") != c {
					t.Fatal("message not on the contact that changed number")
				}
			}
			if h.count("SELECT count(*) FROM contacts") != 2 {
				t.Fatal("the contacts must not be merged")
			}
			if h.contactID("+"+otherNumber) != c {
				t.Fatal("the contact did not move to its new number")
			}
			if h.count("SELECT count(*) FROM contacts WHERE id = $1 AND phone_e164 IS NULL", x) != 1 {
				t.Fatal("the stale phone was not cleared")
			}
			if n := h.count(`SELECT count(*) FROM contact_identity_conflicts WHERE contact_a = $1 AND contact_b = $2
				AND reason = 'number_change' AND resolved_at IS NULL`, c, x); n != 1 {
				t.Fatalf("review items: %d", n)
			}
			h.consistentPhones()
		})
	}
}

// After a number change, a message from the old number still finds the
// contact that changed number (the old phone is an identity of it).
func TestOldNumberAfterNumberChangeFindsContact(t *testing.T) {
	h := newHarness(t)
	h.connect()

	h.inbound(testCustomer, "wamid.on1", "Merhaba", time.Now())
	c := h.contactID("+" + testCustomer)
	h.webhook(whatsapptest.SystemMessage(testPNID, whatsapptest.Sender{WaID: testCustomer}, "wamid.on2",
		whatsapp.System{Type: "user_changed_number", Body: "User changed number", WaID: otherNumber}, time.Now()))
	h.inbound(testCustomer, "wamid.on3", "Eski numaradan", time.Now())
	if h.messageContact("wamid.on3") != c || h.count("SELECT count(*) FROM contacts") != 1 {
		t.Fatal("the old number created a new contact")
	}
	if h.contactID("+"+otherNumber) != c {
		t.Fatal("the contact's phone must stay the new number")
	}
	h.consistentPhones()
}

// A username-only contact named in one payload together with a BSUID, and
// later with a phone, is merged each time: the older contact survives,
// then the phone contact.
func TestUsernameContactMergedWhenNamedTogether(t *testing.T) {
	h := newHarness(t)
	h.connect()

	h.inboundFrom(whatsapptest.Sender{Username: "ayse"}, "wamid.un1", "Merhaba")
	u := h.messageContact("wamid.un1")
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.un1", Username: "ayse"}, "wamid.un2", "BSUID ile")
	if h.count("SELECT count(*) FROM contacts") != 1 || h.messageContact("wamid.un2") != u {
		t.Fatal("BSUID + username: not merged into the username contact")
	}
	if h.identityOwner("bsuid", "TR.un1") != u {
		t.Fatal("BSUID not on the username contact")
	}
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, Username: "ayse"}, "wamid.un3", "Telefon ile")
	p := h.contactID("+" + testCustomer)
	if h.count("SELECT count(*) FROM contacts") != 1 {
		t.Fatal("phone + username: not merged")
	}
	for _, w := range []string{"wamid.un1", "wamid.un2", "wamid.un3"} {
		if h.messageContact(w) != p {
			t.Fatalf("%s not on the phone contact", w)
		}
	}
	if h.identityOwner("username", "ayse") != p || h.identityOwner("bsuid", "TR.un1") != p {
		t.Fatal("identities not on the phone contact")
	}
	h.consistentPhones()
}

// A WhatsApp Stop recorded on a BSUID-only contact survives its merge
// into the phone contact.
func TestStopOnBSUIDContactSurvivesMerge(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()

	h.inboundFrom(whatsapptest.Sender{UserID: "TR.st1"}, "wamid.st1", "Merhaba")
	b := h.messageContact("wamid.st1")
	h.webhook(whatsapptest.UserPreferences(testWABA, testPNID, whatsapp.UserPreference{UserID: "TR.st1", Category: "marketing_messages",
		Value: "stop", Timestamp: json.Number(fmtUnix(time.Now().Add(-time.Minute)))}))
	h.drain()
	if cs := h.contactConsent(token, b); cs["meta_marketing_stopped_at"] == nil {
		t.Fatalf("stop not applied: %v", cs)
	}
	h.inbound(testCustomer, "wamid.st2", "Telefon", time.Now())
	p := h.contactID("+" + testCustomer)
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.st1"}, "wamid.st3", "İkisi")
	if h.count("SELECT count(*) FROM contacts") != 1 {
		t.Fatal("not merged")
	}
	if cs := h.contactConsent(token, p); cs["meta_marketing_stopped_at"] == nil {
		t.Fatalf("the Stop was lost in the merge: %v", cs)
	}
	if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'contact.merged' AND entity_id = $1", p); n != 1 {
		t.Fatalf("audit entries: %d", n)
	}
}

// The review items through the API: listed, merged by a member (the
// contact with a phone is kept), dismissed.
func TestIdentityConflictEndpoints(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()

	h.inbound(testCustomer, "wamid.ep1", "Merhaba", time.Now())
	c := h.contactID("+" + testCustomer)
	h.inbound(otherNumber, "wamid.ep2", "Başkası", time.Now())
	x := h.contactID("+" + otherNumber)
	h.webhook(whatsapptest.SystemMessage(testPNID, whatsapptest.Sender{WaID: testCustomer}, "wamid.ep3",
		whatsapp.System{Type: "user_changed_number", Body: "User changed number", WaID: otherNumber}, time.Now()))

	r := h.do(call{method: "GET", path: "/api/v1/contact-identity-conflicts", token: token})
	h.expect(r, 200, "")
	items := r.list()
	if len(items) != 1 {
		t.Fatalf("items: %v", items)
	}
	item := items[0].(map[string]any)
	if item["reason"] != "number_change" || item["contact_a"].(map[string]any)["id"] != c ||
		item["contact_b"].(map[string]any)["phone"] != "" {
		t.Fatalf("item: %v", item)
	}
	r = h.do(call{method: "POST", path: "/api/v1/contact-identity-conflicts/" + item["id"].(string) + "/merge", token: token})
	h.expect(r, 200, "")
	if r.data()["id"] != c || h.count("SELECT count(*) FROM contacts WHERE id = $1", x) != 0 {
		t.Fatalf("merge kept %v", r.data()["id"])
	}
	if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'contact.merged' AND entity_id = $1", c); n != 1 {
		t.Fatalf("audit: %d", n)
	}
	r = h.do(call{method: "POST", path: "/api/v1/contact-identity-conflicts/" + item["id"].(string) + "/dismiss", token: token})
	h.expect(r, 404, "")
}

// ── Contacts that cannot be one person are never merged on their own ─────────

// withPricing adds Meta's pricing to the status of a notification.
func withPricing(t *testing.T, body []byte) []byte {
	t.Helper()
	const at = `"recipient_user_id"`
	if !strings.Contains(string(body), at) {
		t.Fatal("no status to price")
	}
	return []byte(strings.Replace(string(body), at,
		`"pricing": {"billable": true, "pricing_model": "PMP", "type": "regular", "category": "utility"}, `+at, 1))
}

func (h *harness) numberChange(from, to, wamid string) {
	h.t.Helper()
	h.webhook(whatsapptest.SystemMessage(testPNID, whatsapptest.Sender{WaID: from}, wamid,
		whatsapp.System{Type: "user_changed_number", Body: "User changed number", WaID: to}, time.Now()))
}

// apart: both contacts exist and nothing was merged.
func (h *harness) apart(a, b string) {
	h.t.Helper()
	if n := h.count("SELECT count(*) FROM contacts WHERE id::text IN ($1, $2)", a, b); n != 2 {
		h.t.Fatal("two different people were merged")
	}
	if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'contact.merged'"); n != 0 {
		h.t.Fatalf("merges: %d", n)
	}
	if n := h.count("SELECT count(*) FROM webhook_events WHERE status <> 'processed'"); n != 0 {
		h.t.Fatalf("webhooks not processed: %d", n)
	}
	h.consistentPhones()
}

func (h *harness) reviewItems(a, b, reason string) int {
	h.t.Helper()
	return h.count(`SELECT count(*) FROM contact_identity_conflicts WHERE resolved_at IS NULL AND reason = $3
		AND least(contact_a, contact_b) = least($1::uuid, $2::uuid) AND greatest(contact_a, contact_b) = greatest($1::uuid, $2::uuid)`, a, b, reason)
}

// B lost its phone to A (a review item is open, or a member said they are
// different people). A later status of a message sent to B names A's
// BSUID: nothing is merged behind the review's back.
func TestStatusDoesNotMergeContactsUnderReview(t *testing.T) {
	for _, state := range []string{"open", "dismissed"} {
		for _, recipient := range []string{"", testCustomer} {
			t.Run(state+"/recipient="+recipient, func(t *testing.T) {
				h := newHarness(t)
				token, _ := h.connect()
				h.inbound(testCustomer, "wamid.sr1", "Merhaba", time.Now())
				b := h.contactID("+" + testCustomer)
				id, wamid := h.sentText(token)
				h.inboundFrom(whatsapptest.Sender{WaID: otherNumber, UserID: "TR.sr1"}, "wamid.sr2", "Ben A")
				a := h.messageContact("wamid.sr2")
				h.numberChange(otherNumber, testCustomer, "wamid.sr3")
				if h.reviewItems(a, b, "number_change") != 1 {
					t.Fatal("no review item")
				}
				if state == "dismissed" {
					if _, err := h.pool.Exec(h.ctx(), "UPDATE contact_identity_conflicts SET resolved_at = now(), resolution = 'dismissed'"); err != nil {
						t.Fatal(err)
					}
				}
				h.webhook(whatsapptest.StatusForUser(testPNID, wamid, "read", recipient, "TR.sr1", "", id, time.Now()))
				h.apart(a, b)
				if h.messageContact(wamid) != b || h.contactID("+"+testCustomer) != a {
					t.Fatal("the message or the phone moved")
				}
				if n := h.count("SELECT count(*) FROM contact_identity_conflicts WHERE resolved_at IS NULL"); (n == 1) != (state == "open") {
					t.Fatalf("open items: %d", n)
				}
			})
		}
	}
}

// After a number change, a late status of a message sent to the previous
// owner of the phone names a BSUID nobody has yet: it is the new owner's,
// not the previous one's, whether or not it names the phone.
func TestLateStatusDoesNotTeachPreviousOwnerABSUID(t *testing.T) {
	for _, recipient := range []string{testCustomer, ""} {
		t.Run("recipient="+recipient, func(t *testing.T) {
			h := newHarness(t)
			token, _ := h.connect()
			h.inbound(testCustomer, "wamid.ls1", "Merhaba", time.Now())
			b := h.contactID("+" + testCustomer)
			id, wamid := h.sentText(token)
			h.inbound(otherNumber, "wamid.ls2", "Ben A", time.Now())
			a := h.contactID("+" + otherNumber)
			h.numberChange(otherNumber, testCustomer, "wamid.ls3")
			h.webhook(whatsapptest.StatusForUser(testPNID, wamid, "read", recipient, "TR.ls1", "", id, time.Now()))
			if o := h.identityOwner("bsuid", "TR.ls1"); o == b {
				t.Fatal("the BSUID went to the contact that lost the phone")
			}
			h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.ls1"}, "wamid.ls4", "Benim")
			if h.messageContact("wamid.ls4") != a || h.contactID("+"+testCustomer) != a {
				t.Fatal("the phone's owner lost it")
			}
			h.apart(a, b)
		})
	}
}

// A status names the BSUID of a contact with another phone: only a review
// item. A message sent before the person's last message can be read after
// it, so a status never moves anyone to the phone it names.
func TestStatusWithBSUIDOfAnotherPhone(t *testing.T) {
	for _, recipient := range []string{"", testCustomer} {
		t.Run("recipient="+recipient, func(t *testing.T) {
			h := newHarness(t)
			token, _ := h.connect()
			h.inbound(testCustomer, "wamid.sb1", "Merhaba", time.Now())
			b := h.contactID("+" + testCustomer)
			id, wamid := h.sentText(token)
			h.inboundFrom(whatsapptest.Sender{WaID: otherNumber, UserID: "TR.sb1"}, "wamid.sb2", "Ben A")
			a := h.messageContact("wamid.sb2")
			h.webhook(withPricing(t, whatsapptest.StatusForUser(testPNID, wamid, "read", recipient, "TR.sb1", "", id, time.Now().Add(time.Minute))))
			h.apart(a, b)
			if h.contactID("+"+otherNumber) != a || h.contactID("+"+testCustomer) != b {
				t.Fatal("a status moved a phone")
			}
			if h.messageContact(wamid) != b {
				t.Fatal("the message moved")
			}
			if n := h.reviewItems(a, b, "identity_conflict"); n != 1 {
				t.Fatalf("review items: %d", n)
			}
		})
	}
}

// A Stop from phone P1 with the BSUID of a contact on P2: that person
// changed number. They get P1 and the Stop; P1's previous contact stays.
func TestUserPreferenceWithOtherPhoneIsNumberChange(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.inbound(testCustomer, "wamid.up1", "Merhaba", time.Now())
	x := h.contactID("+" + testCustomer)
	h.inboundFrom(whatsapptest.Sender{WaID: otherNumber, UserID: "TR.up1"}, "wamid.up2", "Ben A")
	a := h.messageContact("wamid.up2")
	h.webhook(whatsapptest.UserPreferences(testWABA, testPNID, whatsapp.UserPreference{WaID: testCustomer, UserID: "TR.up1",
		Category: "marketing_messages", Value: "stop", Timestamp: json.Number(fmtUnix(time.Now().Add(-time.Minute)))}))
	h.drain()
	h.apart(a, x)
	if h.contactID("+"+testCustomer) != a || h.reviewItems(a, x, "number_change") != 1 {
		t.Fatal("not handled as a number change")
	}
	if h.contactConsent(token, a)["meta_marketing_stopped_at"] == nil {
		t.Fatal("the Stop is not on the person who chose it")
	}
	if h.contactConsent(token, x)["meta_marketing_stopped_at"] != nil {
		t.Fatal("the Stop landed on the phone's previous contact")
	}
}

// user_changed_user_id whose new id belongs to a contact with another
// phone: a number change when the payload names the phone, else a review.
func TestUserChangedUserIDOntoContactWithOtherPhone(t *testing.T) {
	for _, withPhone := range []bool{true, false} {
		t.Run(map[bool]string{true: "phone", false: "no phone"}[withPhone], func(t *testing.T) {
			h := newHarness(t)
			h.connect()
			h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.uc1"}, "wamid.uc1", "Merhaba")
			c1 := h.messageContact("wamid.uc1")
			h.inboundFrom(whatsapptest.Sender{WaID: otherNumber, UserID: "TR.uc2"}, "wamid.uc2", "Ben başkasıyım")
			c2 := h.messageContact("wamid.uc2")
			s := whatsapptest.Sender{UserID: "TR.uc2"}
			reason := "identity_conflict"
			if withPhone {
				s.WaID, reason = testCustomer, "number_change"
			}
			h.webhook(whatsapptest.SystemMessage(testPNID, s, "wamid.uc3", whatsapp.System{Type: "user_changed_user_id",
				Body: "User changed", PreviousUserID: "TR.uc1", UserID: "TR.uc2"}, time.Now()))
			h.apart(c1, c2)
			if h.reviewItems(c1, c2, reason) != 1 {
				t.Fatalf("no %s item", reason)
			}
			if withPhone != (h.contactID("+"+testCustomer) == c2) {
				t.Fatal("phone owner")
			}
			if h.messageContact("wamid.uc3") != c2 {
				t.Fatal("the message is not on the owner of the new id")
			}
		})
	}
}

// user_changed_user_id explains why the two ids differ: a phone-less
// contact created for the new id is the same person.
func TestUserChangedUserIDMergesNewIDContact(t *testing.T) {
	h := newHarness(t)
	h.connect()
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.um1"}, "wamid.um1", "Merhaba")
	c := h.messageContact("wamid.um1")
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.um2"}, "wamid.um2", "Yeni kimlik")
	h.webhook(whatsapptest.SystemMessage(testPNID, whatsapptest.Sender{UserID: "TR.um2"}, "wamid.um3", whatsapp.System{
		Type: "user_changed_user_id", Body: "User changed", PreviousUserID: "TR.um1", UserID: "TR.um2"}, time.Now()))
	if h.count("SELECT count(*) FROM contacts") != 1 || h.messageContact("wamid.um2") != c {
		t.Fatal("not merged")
	}
}

// A username another customer once had now belongs to someone else: the
// username moves to them, nobody is merged.
func TestReusedUsernameMovesToNewOwner(t *testing.T) {
	for _, tc := range []struct {
		name       string
		old, taken whatsapptest.Sender
	}{
		{"other BSUID", whatsapptest.Sender{UserID: "TR.ru1", Username: "ayse"}, whatsapptest.Sender{UserID: "TR.ru2", Username: "ayse"}},
		{"owner has a phone", whatsapptest.Sender{WaID: testCustomer, Username: "ayse"}, whatsapptest.Sender{UserID: "TR.ru2", Username: "ayse"}},
		{"both have a phone", whatsapptest.Sender{WaID: testCustomer, Username: "ayse"}, whatsapptest.Sender{WaID: otherNumber, Username: "ayse"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			h.connect()
			h.inboundFrom(tc.old, "wamid.ru1", "Merhaba")
			first := h.messageContact("wamid.ru1")
			h.inboundFrom(tc.taken, "wamid.ru2", "Ben yeni Ayşe")
			second := h.messageContact("wamid.ru2")
			if first == second {
				t.Fatal("the new person landed on the old owner")
			}
			h.apart(first, second)
			if h.identityOwner("username", "ayse") != second {
				t.Fatal("the username did not move to its current owner")
			}
		})
	}
}

// Phone P of a contact with BSUID X arrives with BSUID Y, which a
// phone-less contact has: two people, the number changed hands.
func TestPhoneWithAnotherPersonsBSUIDIsNumberChange(t *testing.T) {
	h := newHarness(t)
	h.connect()
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.pb1"}, "wamid.pb1", "Merhaba")
	x := h.messageContact("wamid.pb1")
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.pb2"}, "wamid.pb2", "Telefonsuz")
	y := h.messageContact("wamid.pb2")
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.pb2"}, "wamid.pb3", "Artık benim numaram")
	h.apart(x, y)
	if h.contactID("+"+testCustomer) != y || h.messageContact("wamid.pb3") != y || h.reviewItems(x, y, "number_change") != 1 {
		t.Fatal("not handled as a number change")
	}
}

// A status that merges away the message's own contact is still processed:
// pricing, hooks and triggers use the contact that is left.
func TestStatusThatMergesItsContactIsProcessed(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.inboundFrom(whatsapptest.Sender{Username: "ayse"}, "wamid.sm1", "Merhaba")
	u := h.messageContact("wamid.sm1")
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.sm1"}, "wamid.sm2", "Telefon")
	p := h.messageContact("wamid.sm2")
	id, wamid := h.sentText(token)
	if _, err := h.pool.Exec(h.ctx(), "UPDATE messages SET contact_id = $1 WHERE id = $2", u, id); err != nil {
		t.Fatal(err)
	}
	h.webhook(withPricing(t, whatsapptest.StatusForUser(testPNID, wamid, "delivered", "", "TR.sm1", "", id, time.Now())))
	if n := h.count("SELECT count(*) FROM webhook_events WHERE status <> 'processed'"); n != 0 {
		t.Fatal("the status webhook failed")
	}
	if h.count("SELECT count(*) FROM contacts WHERE id = $1", u) != 0 || h.messageContact(wamid) != p {
		t.Fatal("not merged")
	}
	if s := h.message(token, id)["status"]; s != "delivered" {
		t.Fatalf("status: %v", s)
	}
}

// A number its owner left is given to a stranger: an unknown BSUID on the
// old number of a contact that has another BSUID is a new contact.
func TestStrangerOnOldNumberIsNewContact(t *testing.T) {
	h := newHarness(t)
	h.connect()
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.so1"}, "wamid.so1", "Merhaba")
	c := h.messageContact("wamid.so1")
	h.numberChange(testCustomer, otherNumber, "wamid.so2")
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.so2"}, "wamid.so3", "Yeni hat sahibi")
	n := h.messageContact("wamid.so3")
	if n == c {
		t.Fatal("the stranger landed on the previous owner")
	}
	h.apart(c, n)
	if h.contactID("+"+testCustomer) != n || h.contactID("+"+otherNumber) != c {
		t.Fatal("phones")
	}
	// Without a BSUID the number now finds the stranger too.
	h.inbound(testCustomer, "wamid.so4", "Yine ben", time.Now())
	if h.messageContact("wamid.so4") != n {
		t.Fatal("the number still finds the previous owner")
	}
}

// A number change onto a phone whose contact opted out and chose Stop:
// the moving contact inherits both, with consent events.
func TestNumberChangeInheritsOptOut(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.inbound(testCustomer, "wamid.io1", "Merhaba", time.Now())
	x := h.contactID("+" + testCustomer)
	h.webhook(whatsapptest.UserPreferences(testWABA, testPNID, whatsapp.UserPreference{WaID: testCustomer, Category: "marketing_messages",
		Value: "stop", Timestamp: json.Number(fmtUnix(time.Now().Add(-time.Minute)))}))
	h.drain()
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + x + "/consent", token: token, body: map[string]any{"status": "opted_out"}}), 200, "")
	h.inbound(otherNumber, "wamid.io2", "Ben A", time.Now())
	a := h.contactID("+" + otherNumber)
	h.numberChange(otherNumber, testCustomer, "wamid.io3")
	cs := h.contactConsent(token, a)
	if cs["meta_marketing_stopped_at"] == nil || cs["marketing"].(map[string]any)["status"] != "opted_out" ||
		cs["service"].(map[string]any)["status"] != "opted_out" {
		t.Fatalf("consent not inherited: %v", cs)
	}
	if n := h.count("SELECT count(*) FROM consent_events WHERE contact_id = $1 AND kind IN ('opt_out', 'meta_marketing_stopped')", a); n != 2 {
		t.Fatalf("consent events: %d", n)
	}
	h.apart(a, x)
}

// onlyImported makes a contact one nobody asked: its consent is off because
// it was only in the phone, since days ago.
func (h *harness) onlyImported(id string, days int) {
	h.t.Helper()
	if _, err := h.pool.Exec(h.ctx(), `UPDATE contacts SET marketing_consent = 'opted_out', marketing_consent_source = 'imported_from_phone',
		marketing_consent_at = x.at, service_consent = 'opted_out', service_consent_source = 'imported_from_phone', service_consent_at = x.at,
		opted_out_at = x.at FROM (SELECT now() - make_interval(days => $2) AS at) x WHERE id = $1`, id, days); err != nil {
		h.t.Fatal(err)
	}
}

// A number change onto a phone whose contact was only imported: that is
// nobody's refusal, so a customer who agreed stays opted in. One nobody
// asked either takes it over, as old as it was: the message that came with
// the change is newer and can be answered.
func TestNumberChangeOntoImportedContact(t *testing.T) {
	for _, via := range []string{"system", "bsuid"} {
		for _, status := range []string{"opted_in", "unknown"} {
			t.Run(via+"/"+status, func(t *testing.T) {
				h := newHarness(t)
				token, _ := h.connect()
				h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.im1"}, "wamid.im1", "Merhaba")
				a := h.messageContact("wamid.im1")
				if _, err := h.pool.Exec(h.ctx(), `UPDATE contacts SET marketing_consent = $2, service_consent = $2 WHERE id = $1`, a, status); err != nil {
					t.Fatal(err)
				}
				h.inbound(otherNumber, "wamid.im2", "Rehberden", time.Now())
				x := h.contactID("+" + otherNumber)
				h.onlyImported(x, 3)
				if via == "system" {
					h.numberChange(testCustomer, otherNumber, "wamid.im3")
				} else {
					h.inboundFrom(whatsapptest.Sender{WaID: otherNumber, UserID: "TR.im1"}, "wamid.im3", "Yeni numaram")
				}
				if h.contactID("+"+otherNumber) != a {
					t.Fatal("not a number change")
				}
				if status == "opted_in" {
					h.want(1, `SELECT count(*) FROM contacts WHERE marketing_consent = 'opted_in' AND service_consent = 'opted_in' AND opted_out_at IS NULL`)
				} else {
					h.want(2, `SELECT count(*) FROM contacts WHERE marketing_consent = 'opted_out' AND service_consent = 'opted_out'
						AND marketing_consent_source = 'imported_from_phone' AND marketing_consent_at < now() - interval '2 days'
						AND service_consent_at < now() - interval '2 days' AND opted_out_at < now() - interval '2 days'`)
				}
				if via == "bsuid" {
					h.expect(h.send(token, map[string]any{"to": "+" + otherNumber, "type": "text", "text": map[string]any{"body": "Buyurun"}}), 202, "")
				}
				h.apart(a, x)
			})
		}
	}
}

// An imported person who then says STOP decided it: it is recorded, and it
// moves with the number.
func TestStopOfImportedContactIsARefusal(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.inbound(testCustomer, "wamid.is1", "Merhaba", time.Now())
	x := h.contactID("+" + testCustomer)
	h.onlyImported(x, 3)
	h.inbound(testCustomer, "wamid.is2", "STOP", time.Now())
	if n := h.count(`SELECT count(*) FROM consent_events WHERE contact_id = $1 AND source = 'keyword' AND kind = 'opt_out' AND category = 'marketing'`, x); n != 1 {
		t.Fatalf("the STOP was not recorded: %d", n)
	}
	h.inbound(otherNumber, "wamid.is3", "Ben A", time.Now())
	a := h.contactID("+" + otherNumber)
	if _, err := h.pool.Exec(h.ctx(), `UPDATE contacts SET marketing_consent = 'opted_in', service_consent = 'opted_in' WHERE id = $1`, a); err != nil {
		t.Fatal(err)
	}
	h.numberChange(otherNumber, testCustomer, "wamid.is4")
	cs := h.contactConsent(token, a)
	if cs["marketing"].(map[string]any)["status"] != "opted_out" || cs["service"].(map[string]any)["status"] != "opted_in" {
		t.Fatalf("consent: %v", cs)
	}
}

// twiceInCampaign starts a campaign for two contacts that are one person
// and returns it with their ids, the one a merge keeps first.
func (h *harness) twiceInCampaign(token, tag string) (campaign, keep, drop string) {
	h.t.Helper()
	tagID := h.seedTagged(2, "+90564"+tag, "twice-"+tag)
	campaign = h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tagID}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + campaign + "/start", token: token}), 200, "")
	rows, err := h.pool.Query(h.ctx(), `SELECT contact_id::text FROM contact_tags WHERE tag_id = $1 ORDER BY contact_id`, tagID)
	if err != nil {
		h.t.Fatal(err)
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil || len(ids) != 2 {
		h.t.Fatalf("contacts: %v %v", ids, err)
	}
	return campaign, ids[0], ids[1]
}

// mergeContacts merges drop into keep; before, if any, runs while the
// merge is not committed yet.
func (h *harness) mergeContacts(keep, drop string, before ...func()) {
	h.t.Helper()
	tx, err := h.pool.Begin(h.ctx())
	if err != nil {
		h.t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(h.ctx()) }()
	if err := h.svc.contacts.Merge(h.ctx(), tx, h.tenantID, uuid.MustParse(keep), uuid.MustParse(drop), contacts.MergeReview); err != nil {
		h.t.Fatal(err)
	}
	for _, f := range before {
		f()
	}
	if err := tx.Commit(h.ctx()); err != nil {
		h.t.Fatal(err)
	}
}

// sentOnce: the campaign ended with exactly one message at Meta and the
// contact's other row skipped as merged.
func (h *harness) sentOnce(campaign string) {
	h.t.Helper()
	if st := h.runCampaign(campaign, 30*time.Second); st != "completed" {
		h.t.Fatalf("campaign: %s", st)
	}
	sent := 0
	for _, s := range h.meta.Sent() {
		if s.WAMID != "" {
			sent += h.count(`SELECT count(*) FROM messages WHERE id::text = $1 AND campaign_id = $2`, s.Message.BizOpaqueCallbackData, campaign)
		}
	}
	if sent != 1 {
		h.t.Fatalf("%d messages went to the person, want 1", sent)
	}
	if n := h.count(`SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'skipped' AND skip_reason = 'contact_merged'`, campaign); n != 1 {
		h.t.Fatalf("%d recipients skipped as merged, want 1", n)
	}
	if n := h.count(`SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'queued' AND msg_status = 'sent'`, campaign); n != 1 {
		h.t.Fatalf("%d recipients sent, want 1", n)
	}
	if n := h.count(`SELECT count(*) FROM messages WHERE campaign_id = $1 AND status IN ('pending', 'sending', 'held')`, campaign); n != 0 {
		h.t.Fatalf("%d messages left unsent", n)
	}
	h.countersMatchRecompute(campaign)
}

// Both contacts' messages were queued when they were merged: one goes out,
// whichever is tried first, at once, or after a pause.
func TestMergeAfterQueueSendsCampaignOnce(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	ctx := h.ctx()
	queue := func(tag string, during ...func(msgs []uuid.UUID)) (campaign string, msgs []uuid.UUID) {
		t.Helper()
		campaign, keep, drop := h.twiceInCampaign(token, tag)
		id := uuid.MustParse(campaign)
		if err := h.svc.campaigns.Materialize(ctx, id); err != nil {
			t.Fatal(err)
		}
		var gen int32
		if err := h.pool.QueryRow(ctx, `SELECT dispatch_gen FROM campaigns WHERE id = $1`, id).Scan(&gen); err != nil {
			t.Fatal(err)
		}
		if err := h.svc.campaigns.Dispatch(ctx, id, gen); err != nil {
			t.Fatal(err)
		}
		rows, err := h.pool.Query(ctx, `SELECT message_id FROM campaign_recipients WHERE campaign_id = $1 AND state = 'queued' ORDER BY id`, id)
		if err != nil {
			t.Fatal(err)
		}
		if msgs, err = pgx.CollectRows(rows, pgx.RowTo[uuid.UUID]); err != nil || len(msgs) != 2 {
			t.Fatalf("queued: %v %v", msgs, err)
		}
		if tag == "04" {
			h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + campaign + "/pause", token: token}), 200, "")
			for _, m := range msgs {
				if err := h.svc.messaging.Send(ctx, m); err != nil {
					t.Fatal(err)
				}
			}
			if n := h.count(`SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'held'`, id); n != 2 {
				t.Fatalf("held: %d", n)
			}
		}
		h.mergeContacts(keep, drop, func() {
			for _, f := range during {
				f(msgs)
			}
		})
		return campaign, msgs
	}
	send := func(ids ...uuid.UUID) {
		t.Helper()
		for _, m := range ids {
			if err := h.svc.messaging.Send(ctx, m); err != nil {
				t.Fatal(err)
			}
		}
	}

	c, m := queue("01")
	send(m[0], m[1])
	h.sentOnce(c)

	c, m = queue("02")
	send(m[1], m[0])
	h.sentOnce(c)

	for i := range 8 {
		c, m = queue(fmt.Sprintf("1%d", i))
		start := make(chan struct{})
		var wg sync.WaitGroup
		for _, id := range []uuid.UUID{m[0], m[1], m[0], m[1]} {
			wg.Go(func() {
				<-start
				if err := h.svc.messaging.Send(ctx, id); err != nil {
					t.Error(err)
				}
			})
		}
		close(start)
		wg.Wait()
		if t.Failed() {
			t.FailNow()
		}
		// Two tasks of one message at once may leave it "unknown" (a claim
		// that looks interrupted); it was still sent only once.
		if _, err := h.pool.Exec(ctx, `UPDATE messages SET status = 'sent' WHERE campaign_id = $1 AND status = 'unknown'`, c); err != nil {
			t.Fatal(err)
		}
		h.sentOnce(c)
	}

	// Both sends start while the merge is running: they wait for it.
	var wg sync.WaitGroup
	c, _ = queue("05", func(msgs []uuid.UUID) {
		for _, id := range msgs {
			wg.Go(func() {
				if err := h.svc.messaging.Send(ctx, id); err != nil {
					t.Error(err)
				}
			})
		}
		time.Sleep(200 * time.Millisecond)
	})
	wg.Wait()
	h.sentOnce(c)

	c, _ = queue("04")
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + c + "/resume", token: token}), 200, "")
	h.sentOnce(c)
}

// A merge while the audience is being prepared: the dropped contact's row
// is there already and the kept contact's is added after the merge.
func TestMergeDuringPreparationSendsCampaignOnce(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	campaign, keep, drop := h.twiceInCampaign(token, "03")
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state)
		SELECT $1, id, phone_e164, 'pending' FROM contacts WHERE id = $2`, campaign, drop); err != nil {
		t.Fatal(err)
	}
	h.mergeContacts(keep, drop)
	if err := h.svc.campaigns.Materialize(h.ctx(), uuid.MustParse(campaign)); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND contact_id = $2 AND state = 'pending'`, campaign, keep); n != 2 {
		t.Fatalf("pending rows of the person: %d, want 2", n)
	}
	h.sentOnce(campaign)
}
