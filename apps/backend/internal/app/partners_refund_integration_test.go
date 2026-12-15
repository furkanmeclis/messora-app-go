//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// While the company's WhatsApp is disconnected a partner send is refused
// before any credit is taken, and what was queued fails at once with its
// credits given back exactly once.
func TestPartnerRefundOnDisconnect(t *testing.T) {
	h := newHarness(t)
	_, key := h.partnerSetup()
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 2}}), 200, "")
	c := h.partnerCustomer("acc-a", partnerGrant{10, time.Now().Add(24 * time.Hour)})
	body := invoice(map[string]any{"external_id": "acc-a"}, "+"+testCustomer)

	r := h.partnerSend(key, "queued-000001", body)
	h.expect(r, 202, "")
	queued := r.data()["id"].(string)
	// A second one Meta refuses twice: the send that finds the dead token.
	r = h.partnerSend(key, "refused-00001", body)
	h.expect(r, 202, "")
	refused := r.data()["id"].(string)
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 190, HTTPStatus: 401})
	_ = h.deliver(refused)
	if b := h.balance(c); b.Available != 6 || b.Reserved != 4 {
		t.Fatalf("after the first 190: %+v", b)
	}
	h.agoTokenError(2 * time.Minute)
	h.refuseToken()
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 190, HTTPStatus: 401})
	_ = h.deliver(refused)
	for range 3 { // the queued one's own task and the one of the disconnect
		h.pump(h.ctx(), 2)
	}
	for _, id := range []string{queued, refused} {
		_ = h.deliver(id)
		if n := h.count(`SELECT count(*) FROM messages WHERE id = $1 AND status = 'failed' AND error_code = 'channel_disconnected'`, id); n != 1 {
			t.Fatalf("message %s is not failed", id)
		}
	}
	if b := h.balance(c); b.Available != 10 || b.Reserved != 0 || h.entryCount(c, "release") != 2 || h.entryCount(c, "consume") != 0 {
		t.Fatalf("after the disconnect: %+v, %d releases", b, h.entryCount(c, "release"))
	}
	h.ledgerConsistent(c)

	r = h.partnerSend(key, "while-disc-01", body)
	h.expect(r, 409, "channel_disconnected")
	if b := h.balance(c); b.Available != 10 || b.Reserved != 0 || h.entryCount(c, "reserve") != 2 {
		t.Fatalf("a refused send touched the credits: %+v", b)
	}
	if n := h.count(`SELECT count(*) FROM partner_messages`); n != 2 {
		t.Fatalf("partner messages: %d", n)
	}
	// A retry of an accepted send still answers with that send.
	if r = h.partnerSend(key, "queued-000001", body); (r.status != 200 && r.status != 202) || r.data()["id"] != queued {
		t.Fatalf("replay: %s", r.raw)
	}
	// The same key works once the account is connected again.
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", nil))
	h.expect(h.partnerSend(key, "while-disc-01", body), 202, "")
}
