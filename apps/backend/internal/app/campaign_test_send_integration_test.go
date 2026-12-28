//go:build integration

package app

import (
	"strings"
	"testing"
	"time"
)

// The fee of one template message follows the forecast's rules: the rate of
// the recipient's country, and "unknown"
// instead of a guess.
func TestTemplateFee(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.addMarketingTemplate()
	fee := func(query string) map[string]any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/templates/fee?template_language=en&" + query, token: token})
		h.expect(r, 200, "")
		return r.data()
	}
	want := func(f map[string]any, status string, amount, reason any) {
		t.Helper()
		if f["status"] != status || f["amount"] != amount || f["unknown_reason"] != reason {
			t.Fatalf("want %s %v %v, got %v", status, amount, reason, f)
		}
	}
	want(fee("template_name=spring_sale&to=05551112233"), "unknown", nil, "no_rate")
	h.expect(h.uploadRates(token, testRateCard), 200, "")

	// A number as it is dialled at home.
	f := fee("template_name=spring_sale&to=05551112233")
	want(f, "charged", "0.015", nil)
	if f["category"] != "marketing" || f["currency"] != "USD" || f["country"] != "TR" || f["window_open"] != false {
		t.Fatalf("marketing fee: %v", f)
	}
	want(fee("template_name=order_update&to=%2B5511987654321"), "unknown", nil, "no_rate")

	// Inside the window: Meta's rules at the time decide (metacost.Charged).
	h.say("wamid.fee", "merhaba")
	contact := "contact_id=" + h.contactID("+"+testCustomer)
	if f := fee("template_name=order_update&" + contact); f["window_open"] != true || f["category"] != "utility" || f["status"] == "unknown" {
		t.Fatalf("utility fee: %v", f)
	}
	want(fee("template_name=spring_sale&"+contact), "charged", "0.015", nil)
	if _, err := h.pool.Exec(h.ctx(), "UPDATE whatsapp_accounts SET currency = NULL"); err != nil {
		t.Fatal(err)
	}
	want(fee("template_name=spring_sale&"+contact), "unknown", nil, "no_currency")

	get := func(q string) resp {
		return h.do(call{method: "GET", path: "/api/v1/templates/fee?template_language=en&" + q, token: token})
	}
	h.expect(get("template_name=spring_sale"), 422, "VALIDATION_ERROR")
	h.expect(get("template_name=spring_sale&to=05551112233&"+contact), 422, "VALIDATION_ERROR")
	h.expect(get("template_name=nope&"+contact), 422, "VALIDATION_ERROR")
}

// A test goes to the number the member chose with a sample recipient's
// values, is no part of the campaign's results and obeys the sending rules.
func TestCampaignTestMessage(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.addMarketingTemplate()
	h.svc.campaigns.TickInterval = 0
	tag := h.seedContacts(3, "+90552")
	// The first person refused and the second lacks a value: the third is
	// the sample.
	for _, q := range []string{
		"UPDATE contacts SET opted_out_at = now() WHERE phone_e164 = '+9055200000001'",
		"UPDATE contacts SET var1 = NULL WHERE phone_e164 = '+9055200000002'",
	} {
		if _, err := h.pool.Exec(h.ctx(), q); err != nil {
			t.Fatal(err)
		}
	}
	params := map[string]any{"body": []string{"{{first_name}}", "{{var1}}"}}
	id := h.createCampaign(token, tag, 10, params)
	test := func(who string, body map[string]any) resp {
		return h.do(call{method: "POST", path: "/api/v1/campaigns/test-messages", token: who, body: body})
	}
	list := func(who, query string) map[string]any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/campaigns/test-messages" + query, token: who})
		h.expect(r, 200, "")
		return r.data()
	}
	if l := list(token, ""); l["last_to"] != nil || len(l["tests"].([]any)) != 0 {
		t.Fatalf("no test yet: %v", l)
	}

	r := test(token, map[string]any{"to": "0555 111 22 33", "campaign_id": id})
	h.expect(r, 202, "")
	d := r.data()
	if d["to"] != "+905551112233" || d["sample_name"] != "Contact 3" || d["campaign_id"] != id {
		t.Fatalf("test: %s", r.raw)
	}
	h.drain()
	sent := h.meta.Sent()
	if len(sent) != 1 || sent[0].Message.To != "905551112233" {
		t.Fatalf("sent: %+v", sent)
	}
	msg := h.message(token, d["message_id"].(string))
	if msg["status"] != "sent" || msg["campaign_id"] != nil {
		t.Fatalf("message: %v", msg)
	}
	// The conversation says that it was a test, and of no other message.
	conv := h.threadOf(h.contactID("+905551112233"))
	h.say("wamid.answer", "merhaba")
	msgs, _ := h.history(token, conv)
	if len(msgs) != 2 {
		t.Fatalf("history: %v", msgs)
	}
	for _, m := range msgs {
		if test, marked := m["campaign_test"]; marked != (m["id"] == d["message_id"]) || marked && test != true {
			t.Fatalf("test mark: %v", m)
		}
	}
	l := list(token, "?campaign_id="+id)
	if tests := l["tests"].([]any); l["last_to"] != "+905551112233" || len(tests) != 1 || tests[0].(map[string]any)["status"] != "sent" {
		t.Fatalf("list: %v", l)
	}

	// The results do not know it: the campaign still sends to its one
	// eligible person only.
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.assertExactlyOnce(id, 1)
	if n := h.count("SELECT sent FROM campaign_counter_totals WHERE campaign_id = $1", id); n != 1 {
		t.Fatalf("sent counter %d", n)
	}

	// Without a stored campaign: the wizard's fields; a missing value names
	// the variable.
	draft := map[string]any{"to": "+905551112233", "template_name": "order_update", "template_language": "en", "template_params": params,
		"audience": map[string]any{"tag_id": tag}}
	h.expect(test(token, draft), 202, "")
	draft["sample_contact_id"] = h.contactID("+9055200000002")
	r = test(token, draft)
	h.expect(r, 422, "VALIDATION_ERROR")
	if !strings.Contains(string(r.raw), "var1") {
		t.Fatalf("the variable is not named: %s", r.raw)
	}
	h.expect(test(token, map[string]any{"to": "+905551112233"}), 422, "VALIDATION_ERROR")
	h.expect(test(token, map[string]any{"to": "abc1234", "campaign_id": id}), 422, "VALIDATION_ERROR")

	// Rules: a number that refused gets no test; a member's own number
	// without recorded consent does.
	promo := map[string]any{"to": "+9055200000001", "template_name": "spring_sale", "template_language": "en"}
	h.expect(test(token, promo), 422, "CONTACT_OPTED_OUT")
	promo["to"] = "+905551112233"
	h.expect(test(token, promo), 202, "")

	// An agent may not send campaigns, so no tests either; a manager
	// remembers their own number only.
	agent, _ := h.invite(token, "agent@example.com", "agent")
	h.expect(test(agent, promo), 403, "")
	manager, _ := h.invite(token, "manager@example.com", "manager")
	if l := list(manager, ""); l["last_to"] != nil {
		t.Fatalf("another member's number: %v", l)
	}
	h.expect(test(manager, promo), 202, "")

	// The hourly limit.
	last := 0
	for range 20 {
		if last = test(manager, promo).status; last != 202 {
			break
		}
	}
	if last != 429 {
		t.Fatalf("the hourly limit does not hold: %d", last)
	}
}
