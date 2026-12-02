//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// A customer with unlimited credits sends without a balance: nothing is
// reserved or charged and credit.low stays silent, the sends settle, count
// in the report and keep the daily limit; turned off, the old balance is
// charged again and sends in flight settle as they were made.
func TestPartnerUnlimitedCredits(t *testing.T) {
	h := newHarness(t)
	_, key := h.partnerSetup()
	h.partnerHooks(key, newHookReceiver(t))
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 2}}), 200, "")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/partner/settings", token: key, body: map[string]any{"credit_low_threshold": 5}}), 200, "")

	// Created unlimited through the API, without a credit.
	r := h.do(call{method: "POST", path: "/api/v1/partner/customers", token: key,
		body: map[string]any{"external_id": "acc-free", "name": "Sınırsız Ltd", "unlimited_credits": true}})
	h.expect(r, 201, "")
	if r.data()["unlimited_credits"] != true {
		t.Fatalf("create: %s", r.raw)
	}
	a := h.partnerCustomer("acc-u", partnerGrant{3, time.Now().Add(24 * time.Hour)})
	patch := func(body map[string]any) map[string]any {
		t.Helper()
		r := h.do(call{method: "PATCH", path: "/api/v1/partner/customers/" + a.String(), token: key, body: body})
		h.expect(r, 200, "")
		return r.data()
	}
	if patch(map[string]any{"daily_limit": 100})["unlimited_credits"] != false {
		t.Fatal("unlimited by default")
	}
	if patch(map[string]any{"unlimited_credits": true})["unlimited_credits"] != true {
		t.Fatal("not unlimited")
	}
	low := len(h.partnerEvents("credit.low"))

	send := func(ext, idem, to string) string {
		t.Helper()
		r := h.partnerSend(key, idem, invoice(map[string]any{"external_id": ext}, to))
		h.expect(r, 202, "")
		c := r.data()["credits"].(map[string]any)
		if c["amount"] != float64(2) || c["state"] != "reserved" || c["unlimited"] != true {
			t.Fatalf("send: %s", r.raw)
		}
		return r.data()["id"].(string)
	}
	state := func(id string) any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/partner/messages/" + id, token: key})
		h.expect(r, 200, "")
		return r.data()["credits"].(map[string]any)["state"]
	}
	send("acc-free", "unl-send-free1", "+905550000301")

	// More sends than the balance could pay.
	ok := send("acc-u", "unl-send-0001", "+"+testCustomer)
	if err := h.deliver(ok); err != nil {
		t.Fatal(err)
	}
	h.metaStatus(h.wamidOf(ok), "sent", 0)
	h.metaStatus(h.wamidOf(ok), "sent", 0)
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 132000})
	failed := send("acc-u", "unl-send-0002", "+"+testCustomer)
	_ = h.deliver(failed)
	inFlight := send("acc-u", "unl-send-0003", "+"+testCustomer)
	if state(ok) != "consumed" || state(failed) != "released" {
		t.Fatalf("settled: %v %v", state(ok), state(failed))
	}
	if b := h.balance(a); b.Available != 3 || b.Reserved != 0 || h.entryCount(a, "reserve") != 0 || h.entryCount(a, "consume") != 0 {
		t.Fatalf("balance: %+v", b)
	}
	if n := len(h.partnerEvents("credit.low")); n != low {
		t.Fatalf("credit.low while unlimited: %d", n)
	}
	if n := len(h.partnerEvents("message.sent")); n != 1 {
		t.Fatalf("message.sent: %d", n)
	}

	// The report counts what was sent, apart from the ledger's figures.
	r = h.do(call{method: "GET", path: "/api/v1/partner/usage", token: key})
	h.expect(r, 200, "")
	row := usageCustomer(t, r.data(), "acc-u")
	total := r.data()["totals"].(map[string]any)["credits"].(map[string]any)
	if c := row["credits"].(map[string]any); row["unlimited_credits"] != true || c["unlimited"] != float64(2) || c["consumed"] != float64(0) ||
		total["unlimited"] != float64(2) {
		t.Fatalf("usage: %s", r.raw)
	}

	// The daily limit still applies: the failed send does not count.
	patch(map[string]any{"daily_limit": 2})
	h.expect(h.partnerSend(key, "unl-send-0004", invoice(map[string]any{"external_id": "acc-u"}, "+905550000302")), 429, "PARTNER_DAILY_LIMIT")
	patch(map[string]any{"daily_limit": nil})

	// Off: the balance is low at once (3 < 5) and charged again; the send
	// in flight settles without touching it.
	patch(map[string]any{"unlimited_credits": false})
	if n := len(h.partnerEvents("credit.low")); n != low+1 {
		t.Fatalf("credit.low after turning off: %d", n)
	}
	if err := h.deliver(inFlight); err != nil {
		t.Fatal(err)
	}
	h.metaStatus(h.wamidOf(inFlight), "delivered", 0)
	if state(inFlight) != "consumed" {
		t.Fatalf("in flight: %v", state(inFlight))
	}
	if b := h.balance(a); b.Available != 3 {
		t.Fatalf("in flight charged: %+v", b)
	}
	r = h.partnerSend(key, "unl-send-0005", invoice(map[string]any{"external_id": "acc-u"}, "+905550000303"))
	h.expect(r, 202, "")
	if r.data()["credits"].(map[string]any)["unlimited"] != false || h.balance(a).Available != 1 {
		t.Fatalf("charged again: %s", r.raw)
	}
	h.expect(h.partnerSend(key, "unl-send-0006", invoice(map[string]any{"external_id": "acc-u"}, "+905550000304")), 402, "INSUFFICIENT_CREDITS")
	h.ledgerConsistent(a)
}
