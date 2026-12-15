//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// One of a disconnected account's two numbers moves to another account. The
// old account keeps its token for the other number, so when Meta says it is
// connected again what waited there goes out, once.
func TestAccountWithNumbersLeftKeepsToken(t *testing.T) {
	h := newHarness(t)
	const other = "222000111"
	h.meta.AddPhoneNumber(testWABA, whatsapp.PhoneNumber{ID: other, DisplayPhoneNumber: "+90 555 " + other, VerifiedName: "Acme", QualityRating: "GREEN"})
	token, account := h.tpConnect()
	var number string
	if err := h.pool.QueryRow(h.ctx(), `SELECT id::text FROM phone_numbers WHERE phone_number_id = $1`, other).Scan(&number); err != nil {
		t.Fatal(err)
	}
	campaign := h.partlySent(token, 3, 1, map[string]any{"phone_number_id": number})
	if code := h.tpPost(tpAppSecret, whatsapptest.InboundText(other, testCustomer, "wamid.two", "Merhaba", "Customer", time.Now())); code != 200 {
		t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
	h.tpRemoved("")
	waiting := h.queueText(token, h.conversationOf(testCustomer), "Geliyoruz")
	h.pump(h.ctx(), 2)

	_, before := h.accountRow(account)
	r := h.reconnect(token, map[string]any{"code": h.esSignup(tpWABA2, testPNID), "waba_id": tpWABA2, "phone_number_id": testPNID})
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "completed", "done", "")
	if st, tok := h.accountRow(account); st != "disconnected" || tok != before || tok == "" {
		t.Fatalf("old account: %s, token kept: %v", st, tok == before)
	}
	if h.message(token, waiting)["status"] != "held" {
		t.Fatalf("reply: %v", h.message(token, waiting))
	}

	if code := h.tpPost(tpAppSecret, whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", nil)); code != 200 {
		t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
	if st := h.runCampaign(campaign, 20*time.Second); st != "completed" {
		t.Fatalf("campaign: %s", st)
	}
	h.assertExactlyOnce(campaign, 3)
	if h.message(token, waiting)["status"] != "sent" || h.acceptedTimes(waiting) != 1 {
		t.Fatalf("reply: %v", h.message(token, waiting))
	}
}

// An account without a token is never active: a message waits instead of
// failing, Meta's event alone does not connect it, and a new token does.
func TestMissingTokenHoldsMessages(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.webhook(whatsapptest.InboundText(testPNID, testCustomer, "wamid.in1", "Merhaba", "Customer", time.Now()))
	waiting := h.queueText(token, h.conversationOf(testCustomer), "Geliyoruz")
	h.exec(`UPDATE whatsapp_accounts SET access_token_enc = ''`)
	if err := h.deliver(waiting); err != nil {
		t.Fatal(err)
	}
	if m := h.message(token, waiting); m["status"] != "held" {
		t.Fatalf("without a token: %v", m)
	}
	h.wantChannel(token, "disconnected", "token_lost")
	h.reconnected("")
	h.pump(h.ctx(), 2)
	h.wantChannel(token, "disconnected", "token_lost")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/channels/accounts/" + h.accountID(token), token: token,
		body: map[string]any{"access_token": replacementToken}}), 200, "")
	h.wantChannel(token, "active", "")
	h.pump(h.ctx(), 2)
	if h.message(token, waiting)["status"] != "sent" || h.acceptedTimes(waiting) != 1 {
		t.Fatalf("reply: %v", h.message(token, waiting))
	}
}

// Switching a disconnected account off and on is no way around connecting
// it: it comes back only when Meta accepts its token.
func TestSwitchingOnChecksToken(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.partnerRemoved()
	set := func(status string) resp {
		return h.do(call{method: "PATCH", path: "/api/v1/channels/accounts/" + h.accountID(token), token: token, body: map[string]any{"status": status}})
	}
	h.expect(set("disabled"), 200, "")
	h.refuseToken()
	h.expect(set("active"), 409, "channel_disconnected")
	h.meta.Outage("GET", "phone_numbers", 500, 2)
	h.acceptToken()
	if r := set("active"); r.status < 500 {
		t.Fatalf("Meta does not answer: %s", r.raw)
	}
	h.meta.EndOutage("GET", "phone_numbers")
	h.wantChannel(token, "disabled", "")
	h.expect(set("active"), 200, "")
	h.wantChannel(token, "active", "")
	h.expect(set("disabled"), 200, "")
	h.exec(`UPDATE whatsapp_accounts SET access_token_enc = ''`)
	h.expect(set("active"), 409, "channel_disconnected")
	h.wantChannel(token, "disabled", "")
}

// Meta restricted the account while its campaigns waited for the reconnect:
// campaign protection stops them as it would have stopped them running,
// unless the workspace turned that rule off.
func TestRestrictionWhileDisconnectedStopsResume(t *testing.T) {
	for _, on := range []bool{true, false} {
		h := newHarness(t)
		token, _ := h.connect()
		path := "/api/v1/settings/campaign-protection"
		r := h.do(call{method: "GET", path: path, token: token})
		h.expect(r, 200, "")
		st := r.data()
		st["stop_on_account_restriction"] = on
		h.expect(h.do(call{method: "PUT", path: path, token: token, body: st}), 200, "")
		id := h.partlySent(token, 3, 1, nil)
		h.partnerRemoved()
		h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RESTRICTION", nil))
		h.wantPaused(token, id, "channel_disconnected")
		h.reconnected("")
		if !on {
			if st := h.runCampaign(id, 20*time.Second); st != "completed" {
				t.Fatalf("rule off: %s", st)
			}
			continue
		}
		for range 3 {
			h.pump(h.ctx(), 2)
			h.startDue()
		}
		h.wantPaused(token, id, "spam_protection")
		if n := h.count(`SELECT count(*) FROM campaign_pauses WHERE campaign_id = $1 AND reason = 'spam_protection' AND detail ->> 'rule' = 'account_restriction' AND detail ->> 'event' = 'ACCOUNT_RESTRICTION'`, id); n != 1 {
			t.Fatalf("%d pauses say why", n)
		}
		if n := h.notices("campaign.not_resumed"); n != 1 || h.notices("campaign.resumed") != 0 {
			t.Fatalf("%d notifications", n)
		}
	}
}

// A message on its way to Meta when the campaign's time is up: the campaign
// ends once its fate is known.
func TestEndWaitsForMessagesOnTheirWay(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	offer := h.createOffer(token, map[string]any{"title": "Flash", "starts_at": time.Now().Add(-time.Hour), "ends_at": time.Now().Add(time.Hour), "status": "scheduled"})
	id := h.partlySent(token, 2, 1, map[string]any{"offer_id": offer["id"]})
	h.exec(`UPDATE messages SET status = 'sending' WHERE campaign_id = $1 AND status = 'pending'`, id)
	h.exec(`UPDATE outbox_events SET published_at = now() WHERE topic = 'task:whatsapp:send' AND published_at IS NULL`) // a worker has it
	h.partnerRemoved()
	h.exec(`UPDATE offers SET ends_at = now() - interval '1 minute'`)
	h.reconnected("")
	h.pump(h.ctx(), 2)
	h.startDue()
	h.wantPaused(token, id, "channel_disconnected")
	h.exec(`UPDATE messages SET status = 'sent', sent_at = now() WHERE campaign_id = $1 AND status = 'sending'`, id)
	h.startDue()
	if st := h.status(id); st != "completed" {
		t.Fatalf("campaign: %s", st)
	}
}

// The offer ended after the reconnect, while the campaign waited for quiet
// hours to end: that is not "while disconnected".
func TestOfferEndedAfterReconnect(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	offer := h.createOffer(token, map[string]any{"title": "Flash", "starts_at": time.Now().Add(-time.Hour), "ends_at": time.Now().Add(time.Hour), "status": "scheduled"})
	id := h.partlySent(token, 3, 1, map[string]any{"offer_id": offer["id"]})
	h.partnerRemoved()
	h.quietNow(token)
	h.reconnected("")
	h.pump(h.ctx(), 2)
	h.startDue()
	h.wantPaused(token, id, "channel_disconnected")
	h.exec(`UPDATE whatsapp_accounts SET reconnected_at = now() - interval '1 hour'`)
	h.exec(`UPDATE offers SET ends_at = now() - interval '1 minute'`)
	h.exec(`UPDATE campaigns SET resume_at = now() - interval '1 second' WHERE id = $1`, id)
	h.quietEnds()
	h.startDue()
	if c := h.campaign(token, id); c["status"] != "cancelled" || c["end_reason"] != "offer_ended" {
		t.Fatalf("campaign: %v/%v", c["status"], c["end_reason"])
	}
	told := h.notices("campaign.not_resumed")
	if n := h.count(`SELECT count(*) FROM notifications WHERE kind = 'campaign.not_resumed' AND (body LIKE '%disconnected%' OR body LIKE '%kesik%')`); n != 0 || told != 1 {
		t.Fatalf("%d notifications blame the disconnect", n)
	}
}

// A PIN that Messora generated is shown once; reconnecting uses it again
// and does not present it as new.
func TestReusedPINIsNotShownAgain(t *testing.T) {
	h := newHarness(t)
	token, _ := h.setupOwner()
	h.enableTechProvider()
	body := func() map[string]any {
		return map[string]any{"code": h.esSignup(testWABA, testPNID), "waba_id": testWABA, "phone_number_id": testPNID}
	}
	first := h.onboard(token, body())
	pin, _ := first["pin"].(string)
	if pin == "" {
		t.Fatalf("no PIN: %v", first)
	}
	h.tpRemoved("")
	again := h.onboard(token, body())
	wantOnboarding(t, again, "completed", "done", "")
	if again["pin"] != nil || h.meta.Registered(testPNID) != pin {
		t.Fatalf("reconnect: pin %v shown, registered with the known one: %v", again["pin"], h.meta.Registered(testPNID) == pin)
	}
}
