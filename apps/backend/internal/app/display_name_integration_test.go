//go:build integration

package app

import (
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// A number whose display name is in review is shown as such and warned about
// before a campaign; once Meta approves the name, the number is registered
// again with the PIN it was connected with.
func TestDisplayNameReview(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.enableTechProvider()
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings", token: owner, body: map[string]any{
		"code": h.esSignup(tpWABA1, tpPhone1), "waba_id": tpWABA1, "phone_number_id": tpPhone1, "pin": "123456"}}), 200, "")
	var acc uuid.UUID
	if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM whatsapp_accounts").Scan(&acc); err != nil {
		t.Fatal(err)
	}
	sync := func() {
		t.Helper()
		if err := h.svc.channels.SyncSignals(h.ctx(), &acc); err != nil {
			t.Fatal(err)
		}
	}
	number := func() map[string]any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/channels/phone-numbers", token: owner})
		h.expect(r, 200, "")
		return r.list()[0].(map[string]any)
	}
	due := func() int {
		return h.count("SELECT count(*) FROM phone_numbers WHERE name_registration_at IS NOT NULL")
	}
	registrations := func() int { return h.meta.Calls("POST", "register") }

	h.meta.SetNameStatus(tpWABA1, tpPhone1, "PENDING_REVIEW", "")
	sync()
	if n := number(); n["name_status"] != "PENDING_REVIEW" {
		t.Fatalf("in review: %v", n)
	}
	before := registrations()

	// Meta's approval, by webhook: the sync it asks for registers the number.
	display, _ := number()["display_phone_number"].(string)
	approve := func() {
		t.Helper()
		if code := h.tpPost(tpAppSecret, whatsapptest.NameUpdate(tpWABA1, display, "APPROVED", "Kuaför", "")); code != 200 {
			t.Fatalf("webhook: %d", code)
		}
		h.processWebhooks()
	}
	approve()
	events := h.count("SELECT count(*) FROM whatsapp_account_events WHERE kind = 'phone_number_name_update.approved' AND phone_number_id IS NOT NULL")
	syncs := h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:channels:signal_sync'")
	if events != 1 || due() != 1 || syncs != 1 {
		t.Fatalf("the approval: %d events, %d due, %d syncs", events, due(), syncs)
	}
	h.meta.SetNameStatus(tpWABA1, tpPhone1, "APPROVED", "")
	h.meta.FailOnce("POST", "register", 2, "Service temporarily unavailable")
	sync() // Meta fails: later again, not in every sync
	sync()
	if registrations() != before+1 || due() != 1 {
		t.Fatalf("after a failure: %d registrations, %d due", registrations()-before, due())
	}
	h.exec(`UPDATE phone_numbers SET name_registration_at = now()`)
	sync()
	sync()
	if registrations() != before+2 || due() != 0 || h.meta.Registered(tpPhone1) != "123456" || number()["name_status"] != "APPROVED" {
		t.Fatalf("registered again: %d, due %d, %v", registrations()-before, due(), number())
	}

	// A new name: a rejection changes nothing, an approval registers again,
	// also when only the sync sees it.
	h.meta.SetNameStatus(tpWABA1, tpPhone1, "APPROVED", "PENDING_REVIEW")
	sync()
	h.meta.SetNameStatus(tpWABA1, tpPhone1, "APPROVED", "DECLINED")
	sync()
	if registrations() != before+2 || number()["new_name_status"] != "DECLINED" {
		t.Fatalf("rejected new name: %d, %v", registrations()-before, number())
	}
	h.meta.SetNameStatus(tpWABA1, tpPhone1, "APPROVED", "PENDING_REVIEW")
	sync()
	h.meta.SetNameStatus(tpWABA1, tpPhone1, "APPROVED", "")
	sync()
	if registrations() != before+3 || due() != 0 {
		t.Fatalf("approved new name: %d, due %d", registrations()-before, due())
	}

	// A number in the WhatsApp Business app is never registered.
	h.exec(`UPDATE phone_numbers SET coexistence = true, name_status = 'PENDING_REVIEW'`)
	sync()
	approve()
	sync()
	if registrations() != before+3 || due() != 0 {
		t.Fatal("a number of the WhatsApp Business app was registered")
	}
}
