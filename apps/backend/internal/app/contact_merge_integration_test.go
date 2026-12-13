//go:build integration

package app

import (
	"encoding/json"
	"testing"
	"time"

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
