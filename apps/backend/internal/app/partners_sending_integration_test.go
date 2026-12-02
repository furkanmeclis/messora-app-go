//go:build integration

package app

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/partners"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// Phase 20 P2 (docs/PARTNERS.md "Sending", "Replies"): credit-checked
// sends, their settlement, the webhook events with the sub-customer,
// reply attribution, opt-outs and the number's notification mode.

// partnerSetup connects a number with the invoice template, makes the
// workspace a provider and returns a key with the partner and webhook
// scopes.
func (h *harness) partnerSetup() (owner, key string) {
	h.t.Helper()
	owner, _ = h.connect()
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
		SELECT id, '901', 'invoice_ready', 'tr', 'UTILITY', 'APPROVED',
		'[{"type":"HEADER","format":"TEXT","text":"{{1}}"},{"type":"BODY","text":"Merhaba, {{1}} adına {{2}} tarihli faturanız hazır."}]'
		FROM whatsapp_accounts`); err != nil {
		h.t.Fatal(err)
	}
	h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: partnerPlan()})
	key = h.apiKey(owner, partners.PermissionRead, partners.PermissionManage, "webhooks.manage")
	// The display name fills {{1}} of the body.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/company-name", token: key,
		body: map[string]any{"variable": "body.1"}}), 200, "")
	return owner, key
}

// partnerHooks registers rc for every Partner API event.
func (h *harness) partnerHooks(key string, rc *hookReceiver) string {
	h.t.Helper()
	h.allowLocalReceivers()
	r := h.do(call{method: "POST", path: "/api/v1/partner/webhook-endpoints", token: key, body: map[string]any{
		"url": rc.srv.URL + "/hooks", "event_types": []string{"message.sent", "message.delivered", "message.read", "message.failed",
			"message.unknown", "credit.low", "credit.expired", "recipient.opted_out", "reply.received"}}})
	h.expect(r, 201, "")
	rc.mu.Lock()
	rc.secret = r.data()["secret"].(string)
	rc.mu.Unlock()
	ep := r.data()["endpoint"].(map[string]any)
	if len(ep["event_types"].([]any)) != 0 || len(r.data()["event_types"].([]any)) != 9 {
		h.t.Fatalf("partner endpoint: %s", r.raw)
	}
	return ep["id"].(string)
}

// partnerEvents returns the data of every event of typ, oldest first.
func (h *harness) partnerEvents(typ string) []map[string]any {
	h.t.Helper()
	rows, err := h.pool.Query(h.ctx(), `SELECT payload FROM outgoing_webhook_events WHERE type = $1 ORDER BY id`, typ)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	var out []map[string]any
	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			h.t.Fatal(err)
		}
		var env map[string]any
		if err := json.Unmarshal(raw, &env); err != nil {
			h.t.Fatal(err)
		}
		out = append(out, env["data"].(map[string]any))
	}
	return out
}

func invoice(customer map[string]any, to string) map[string]any {
	body := map[string]any{"to": to, "template": map[string]any{"name": "invoice_ready", "language": "tr"},
		"variables": map[string]any{"header": map[string]string{"1": "Fatura"}, "body": map[string]string{"2": "1 Aralık"}}}
	for k, v := range customer {
		body[k] = v
	}
	return body
}

func (h *harness) partnerSend(key, idem string, body map[string]any) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: "/api/v1/partner/messages", token: key, body: body, headers: map[string]string{"Idempotency-Key": idem}})
}

func (h *harness) balance(customer uuid.UUID) partners.Balance {
	h.t.Helper()
	b, err := h.svc.partners.Balance(h.ctx(), customer)
	if err != nil {
		h.t.Fatal(err)
	}
	return b
}

func (h *harness) metaStatus(wamid, status string, errCode int) {
	h.t.Helper()
	if code := h.webhook(whatsapptest.StatusUpdate(testPNID, wamid, status, testCustomer, "", time.Now(), errCode)); code != 200 {
		h.t.Fatalf("status webhook: %d", code)
	}
}

func (h *harness) wamidOf(id string) string {
	h.t.Helper()
	var w *string
	if err := h.pool.QueryRow(h.ctx(), `SELECT wamid FROM messages WHERE id = $1`, id).Scan(&w); err != nil || w == nil {
		h.t.Fatalf("wamid of %s: %v", id, err)
	}
	return *w
}

func (h *harness) entryCount(customer uuid.UUID, kind string) int {
	return h.count(`SELECT count(*) FROM partner_credit_entries WHERE customer_id = $1 AND kind = $2`, customer, kind)
}

// A send reserves the template's cost, Meta's "sent" consumes it once
// (also when the webhook comes again), a failure releases it; the checks
// answer 402, 409, 422 and 429; the Idempotency-Key holds for good; every
// event names the sub-customer; the display name fills the template.
func TestPartnerSending(t *testing.T) {
	h := newHarness(t)
	owner, key := h.partnerSetup()
	rc := newHookReceiver(t)
	h.partnerHooks(key, rc)
	now := time.Now()
	ps := h.svc.partners

	// The tariff and the company name variable.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 2}}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/company-name", token: key,
		body: map[string]any{"variable": "body.9"}}), 422, "VALIDATION_ERROR")
	r := h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/company-name", token: key, body: map[string]any{"variable": "body.1"}})
	h.expect(r, 200, "")
	if cn := r.data()["company_name"].(map[string]any); cn["variable"] != "body.1" || cn["source"] != "mapped" {
		t.Fatalf("company name: %s", r.raw)
	}

	a := h.partnerCustomer("acc-a", partnerGrant{10, now.Add(24 * time.Hour)})
	display := "Yıldız Muhasebe"
	if _, err := ps.UpdateCustomer(h.ctx(), a, partners.CustomerPatch{PartnerCustomerUpdate: api.PartnerCustomerUpdate{DisplayName: &display}}); err != nil {
		t.Fatal(err)
	}

	// Send: 202, credits reserved, the message queued.
	body := invoice(map[string]any{"external_id": "acc-a"}, "+"+testCustomer)
	r = h.partnerSend(key, "send-0000001", body)
	h.expect(r, 202, "")
	id := r.data()["id"].(string)
	cr := r.data()["credits"].(map[string]any)
	cust := r.data()["customer"].(map[string]any)
	if cr["amount"] != float64(2) || cr["state"] != "reserved" || r.data()["status"] != "queued" || cust["external_id"] != "acc-a" ||
		cust["display_name"] != "Yıldız Muhasebe" {
		t.Fatalf("send: %s", r.raw)
	}
	if b := h.balance(a); b.Available != 8 || b.Reserved != 2 {
		t.Fatalf("after reserve: %+v", b)
	}
	// The same key: the same send, also for another caller (past the
	// API's own 24-hour replay); a different request with it is refused.
	r = h.partnerSend(key, "send-0000001", body)
	if r.status != 202 && r.status != 200 || r.data()["id"] != id {
		t.Fatalf("replay: %s", r.raw)
	}
	r = h.do(call{method: "POST", path: "/api/v1/partner/messages", token: owner, body: body, headers: map[string]string{"Idempotency-Key": "send-0000001"}})
	h.expect(r, 200, "")
	if r.data()["id"] != id {
		t.Fatalf("idempotent send: %s", r.raw)
	}
	other := invoice(map[string]any{"external_id": "acc-a"}, "+905559998877")
	h.expect(h.do(call{method: "POST", path: "/api/v1/partner/messages", token: owner, body: other,
		headers: map[string]string{"Idempotency-Key": "send-0000001"}}), 409, "IDEMPOTENCY_KEY_REUSED")
	if n := h.count(`SELECT count(*) FROM partner_messages`); n != 1 {
		t.Fatalf("sends: %d", n)
	}
	h.expect(h.partnerSend(key, "short", body), 422, "")

	// Meta gets the display name in the mapped variable.
	if err := h.deliver(id); err != nil {
		t.Fatal(err)
	}
	sent := h.meta.Sent()
	tpl := sent[len(sent)-1].Message.Template
	if tpl == nil || len(tpl.Components) != 2 || tpl.Components[1].Parameters[0].Text != "Yıldız Muhasebe" ||
		tpl.Components[1].Parameters[1].Text != "1 Aralık" {
		t.Fatalf("sent template: %+v", tpl)
	}
	wamid := h.wamidOf(id)

	// Meta took it but reported nothing yet: accepted, not sent.
	r = h.do(call{method: "GET", path: "/api/v1/partner/messages/" + id, token: key})
	h.expect(r, 200, "")
	if r.data()["status"] != "accepted" || r.data()["sent_at"] != nil || r.data()["credits"].(map[string]any)["state"] != "reserved" {
		t.Fatalf("accepted: %s", r.raw)
	}
	for status, want := range map[string]int{"accepted": 1, "sent": 0} {
		r = h.do(call{method: "GET", path: "/api/v1/partner/messages?status=" + status, token: key})
		h.expect(r, 200, "")
		if n := len(r.list()); n != want {
			t.Fatalf("status=%s before Meta's report: %d sends", status, n)
		}
	}

	// sent → consumed; the webhook again and delivered change nothing more.
	h.metaStatus(wamid, "sent", 0)
	r = h.do(call{method: "GET", path: "/api/v1/partner/messages?status=sent", token: key})
	h.expect(r, 200, "")
	if n := len(r.list()); n != 1 {
		t.Fatalf("status=sent after Meta's report: %d sends", n)
	}
	h.metaStatus(wamid, "sent", 0)
	h.metaStatus(wamid, "delivered", 0)
	h.metaStatus(wamid, "delivered", 0)
	if b := h.balance(a); b.Available != 8 || b.Reserved != 0 {
		t.Fatalf("after consume: %+v", b)
	}
	if h.entryCount(a, "consume") != 1 || h.entryCount(a, "release") != 0 {
		t.Fatal("consumed more than once")
	}
	h.ledgerConsistent(a)
	r = h.do(call{method: "GET", path: "/api/v1/partner/messages/" + id, token: key})
	h.expect(r, 200, "")
	if r.data()["status"] != "delivered" || r.data()["credits"].(map[string]any)["state"] != "consumed" || r.data()["sent_at"] == nil {
		t.Fatalf("status: %s", r.raw)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/partner/messages/" + uuid.NewString(), token: key}), 404, "")
	// Each state once, with the customer and the credits.
	for _, typ := range []string{"message.sent", "message.delivered"} {
		evs := h.partnerEvents(typ)
		if len(evs) != 1 {
			t.Fatalf("%s: %d events", typ, len(evs))
		}
		c := evs[0]["customer"].(map[string]any)
		if c["id"] != a.String() || c["external_id"] != "acc-a" || c["display_name"] != "Yıldız Muhasebe" || evs[0]["id"] != id ||
			evs[0]["credits"].(map[string]any)["state"] != "consumed" {
			t.Fatalf("%s payload: %v", typ, evs[0])
		}
	}
	// The receiver gets them signed.
	h.pumpWebhooks()
	got := rc.requests()
	if len(got) < 2 || !got[0].valid {
		t.Fatalf("deliveries: %d", len(got))
	}

	// Meta refuses the send: the credits come back, message.failed.
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 132000})
	r = h.partnerSend(key, "send-0000002", body)
	h.expect(r, 202, "")
	failed := r.data()["id"].(string)
	_ = h.deliver(failed)
	if b := h.balance(a); b.Available != 8 || b.Reserved != 0 {
		t.Fatalf("after release: %+v", b)
	}
	// A failure reported later by the status webhook releases too, once.
	r = h.partnerSend(key, "send-0000003", body)
	h.expect(r, 202, "")
	late := r.data()["id"].(string)
	if err := h.deliver(late); err != nil {
		t.Fatal(err)
	}
	h.metaStatus(h.wamidOf(late), "failed", 131049)
	h.metaStatus(h.wamidOf(late), "failed", 131049)
	if b := h.balance(a); b.Available != 8 || b.Reserved != 0 || h.entryCount(a, "release") != 2 {
		t.Fatalf("after late failure: %+v, releases %d, message %s, settlement %s", b, h.entryCount(a, "release"),
			h.sqlOne(`SELECT status FROM messages WHERE id = $1`, late), h.sqlOne(`SELECT settlement FROM partner_messages WHERE message_id = $1`, late))
	}
	h.ledgerConsistent(a)
	evs := h.partnerEvents("message.failed")
	if len(evs) != 2 || evs[0]["credits"].(map[string]any)["state"] != "released" || evs[0]["customer"].(map[string]any)["external_id"] != "acc-a" ||
		evs[0]["error"] == nil {
		t.Fatalf("message.failed: %v", evs)
	}

	// 402: not enough credits; nothing is queued.
	h.partnerCustomer("acc-poor", partnerGrant{1, now.Add(time.Hour)})
	before := h.count(`SELECT count(*) FROM messages`)
	h.expect(h.partnerSend(key, "send-poor-01", invoice(map[string]any{"external_id": "acc-poor"}, "+"+testCustomer)), 402,
		partners.CodeInsufficientCredits)
	if h.count(`SELECT count(*) FROM messages`) != before {
		t.Fatal("a refused send was queued")
	}
	// 409: a suspended customer.
	h.expect(h.do(call{method: "POST", path: "/api/v1/partner/customers", token: key,
		body: map[string]any{"external_id": "acc-off", "name": "Off", "status": "suspended"}}), 201, "")
	h.expect(h.partnerSend(key, "send-off-001", invoice(map[string]any{"external_id": "acc-off"}, "+"+testCustomer)), 409, partners.CodeSuspended)
	// 404 and 422 for the customer reference.
	h.expect(h.partnerSend(key, "send-none-01", invoice(map[string]any{"external_id": "nobody"}, "+"+testCustomer)), 404, "")
	h.expect(h.partnerSend(key, "send-none-02", invoice(nil, "+"+testCustomer)), 422, "")

	// 422: opted out, of this customer or of every one.
	r = h.do(call{method: "POST", path: "/api/v1/partner/opt-outs", token: key, body: map[string]any{"phone": "+" + testCustomer,
		"external_id": "acc-a", "reason": "Asked by phone"}})
	h.expect(r, 201, "")
	if r.data()["customer"].(map[string]any)["external_id"] != "acc-a" || r.data()["source"] != "api" {
		t.Fatalf("opt-out: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/partner/opt-outs", token: key, body: map[string]any{"phone": "+" + testCustomer,
		"external_id": "acc-a"}}), 200, "")
	h.expect(h.partnerSend(key, "send-out-001", body), 422, partners.CodeOptedOut)
	b2 := h.partnerCustomer("acc-b", partnerGrant{10, now.Add(time.Hour)})
	h.expect(h.partnerSend(key, "send-b-00001", invoice(map[string]any{"customer_id": b2.String()}, "+"+testCustomer)), 202, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/partner/opt-outs", token: key, body: map[string]any{"phone": "+905550000001"}}), 201, "")
	h.expect(h.partnerSend(key, "send-b-00002", invoice(map[string]any{"customer_id": b2.String()}, "+905550000001")), 422, partners.CodeOptedOut)
	r = h.do(call{method: "GET", path: "/api/v1/partner/opt-outs?scope=global", token: key})
	h.expect(r, 200, "")
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["customer"] != nil {
		t.Fatalf("global opt-outs: %s", r.raw)
	}
	if evs := h.partnerEvents("recipient.opted_out"); len(evs) != 2 || evs[0]["customer"].(map[string]any)["external_id"] != "acc-a" ||
		evs[0]["scope"] != "customer" || evs[1]["customer"] != nil || evs[1]["scope"] != "global" {
		t.Fatalf("recipient.opted_out: %v", evs)
	}
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/partner/opt-outs?phone=%2B" + testCustomer + "&customer_id=" + a.String(), token: key}), 204, "")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/partner/opt-outs?phone=%2B" + testCustomer, token: key}), 404, "")
	h.expect(h.partnerSend(key, "send-back-01", body), 202, "")

	// 429: the daily limit (failed sends do not count).
	r = h.do(call{method: "PATCH", path: "/api/v1/partner/customers/" + b2.String(), token: key, body: map[string]any{"daily_limit": 2}})
	h.expect(r, 200, "")
	if r.data()["daily_limit"] != float64(2) {
		t.Fatalf("daily limit: %s", r.raw)
	}
	h.expect(h.partnerSend(key, "send-b-00003", invoice(map[string]any{"customer_id": b2.String()}, "+905550000002")), 202, "")
	r = h.partnerSend(key, "send-b-00004", invoice(map[string]any{"customer_id": b2.String()}, "+905550000003"))
	h.expect(r, 429, partners.CodeDailyLimit)
	if r.header.Get("Retry-After") == "" {
		t.Fatalf("no Retry-After: %v", r.header)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/partner/customers/" + b2.String(), token: key, body: map[string]any{"daily_limit": nil}}), 200, "")
	h.expect(h.partnerSend(key, "send-b-00004", invoice(map[string]any{"customer_id": b2.String()}, "+905550000003")), 202, "")
}

// credit.low fires once per crossing of the threshold, again only after
// the balance went back up; credit.expired names the customer.
func TestPartnerCreditEvents(t *testing.T) {
	h := newHarness(t)
	_, key := h.partnerSetup()
	h.partnerHooks(key, newHookReceiver(t))
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 2}}), 200, "")
	now := time.Now()
	c := h.partnerCustomer("acc-low", partnerGrant{10, now.Add(24 * time.Hour)})
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/partner/settings", token: key, body: map[string]any{"credit_low_threshold": 5}}), 200, "")

	send := func(n int) {
		h.expect(h.partnerSend(key, "low-send-"+string(rune('a'+n))+"-key", invoice(map[string]any{"external_id": "acc-low"},
			"+90555000010"+string(rune('0'+n)))), 202, "")
	}
	send(0) // 8
	send(1) // 6
	if n := len(h.partnerEvents("credit.low")); n != 0 {
		t.Fatalf("early credit.low: %d", n)
	}
	send(2) // 4: below 5
	send(3) // 2: still below
	evs := h.partnerEvents("credit.low")
	if len(evs) != 1 || evs[0]["threshold"] != float64(5) || evs[0]["balance"].(map[string]any)["available"] != float64(4) ||
		evs[0]["customer"].(map[string]any)["external_id"] != "acc-low" {
		t.Fatalf("credit.low: %v", evs)
	}
	// Back up, then down again: a new crossing.
	if _, _, err := h.svc.partners.Grant(h.ctx(), c, apiGrant(10, now.Add(time.Hour)), "low-topup-1"); err != nil {
		t.Fatal(err)
	}
	if n := len(h.partnerEvents("credit.low")); n != 1 {
		t.Fatalf("credit.low after top-up: %d", n)
	}
	for i := 4; i < 9; i++ {
		send(i)
	}
	if n := len(h.partnerEvents("credit.low")); n != 2 {
		t.Fatalf("second crossing: %d", n)
	}
	// A customer's own threshold wins over the default.
	r := h.do(call{method: "PATCH", path: "/api/v1/partner/customers/" + c.String(), token: key, body: map[string]any{"credit_low_threshold": 1}})
	h.expect(r, 200, "")
	if r.data()["credit_low_threshold"] != float64(1) {
		t.Fatalf("threshold: %s", r.raw)
	}

	// Expiry: credit.expired with the customer.
	e := h.partnerCustomer("acc-exp", partnerGrant{7, now.Add(time.Hour)})
	h.svc.partners.SetClock(func() time.Time { return now.Add(2 * time.Hour) })
	defer h.svc.partners.SetClock(time.Now)
	if _, err := h.svc.partners.Expire(h.ctx(), e); err != nil {
		t.Fatal(err)
	}
	ex := h.partnerEvents("credit.expired")
	if len(ex) != 1 || ex[0]["expired"] != float64(7) || ex[0]["customer"].(map[string]any)["external_id"] != "acc-exp" {
		t.Fatalf("credit.expired: %v", ex)
	}
}

// Replies are attributed (quoted, last_sent, none) with the other
// customers of the last 30 days; a number in notification mode keeps them
// out of the inbox, the automations and the AI, and a stop word records a
// global opt-out.
func TestPartnerReplies(t *testing.T) {
	h := newHarness(t)
	owner, key := h.partnerSetup()
	h.partnerHooks(key, newHookReceiver(t))
	now := time.Now()
	h.partnerCustomer("acc-a", partnerGrant{10, now.Add(time.Hour)})
	h.partnerCustomer("acc-b", partnerGrant{10, now.Add(time.Hour)})
	// An automation that would answer every message.
	h.automation(owner, map[string]any{"name": "Echo", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "reply", "text": "Merhaba"}}})

	// Notification mode, from the API.
	r := h.do(call{method: "GET", path: "/api/v1/partner/numbers", token: key})
	h.expect(r, 200, "")
	number := r.list()[0].(map[string]any)
	if number["notification_only"] != false {
		t.Fatalf("numbers: %s", r.raw)
	}
	r = h.do(call{method: "PUT", path: "/api/v1/partner/numbers/" + number["id"].(string) + "/notification-mode", token: key,
		body: map[string]any{"enabled": true}})
	h.expect(r, 200, "")
	if r.data()["notification_only"] != true {
		t.Fatalf("mode: %s", r.raw)
	}

	sendFor := func(ext, idem string) string {
		r := h.partnerSend(key, idem, invoice(map[string]any{"external_id": ext}, "+"+testCustomer))
		h.expect(r, 202, "")
		id := r.data()["id"].(string)
		if err := h.deliver(id); err != nil {
			t.Fatal(err)
		}
		return h.wamidOf(id)
	}
	wa := sendFor("acc-a", "reply-send-a1")
	_ = sendFor("acc-b", "reply-send-b1")

	// A reply quoting acc-a's notification belongs to acc-a.
	if code := h.webhook(whatsapptest.InboundReply(testPNID, testCustomer, "wamid.in1", wa, "Teşekkürler", now)); code != 200 {
		t.Fatalf("webhook %d", code)
	}
	// A plain reply belongs to the last sender, acc-b.
	h.inbound(testCustomer, "wamid.in2", "Bir sorum var", now.Add(time.Second))
	// Someone nobody messaged: no customer.
	h.inbound("905557776655", "wamid.in3", "Merhaba?", now.Add(2*time.Second))
	evs := h.partnerEvents("reply.received")
	if len(evs) != 3 {
		t.Fatalf("reply.received: %d", len(evs))
	}
	q, l, n := evs[0], evs[1], evs[2]
	if q["attribution"] != "quoted" || q["customer"].(map[string]any)["external_id"] != "acc-a" || q["in_reply_to"] == nil ||
		len(q["other_customers"].([]any)) != 1 || q["other_customers"].([]any)[0].(map[string]any)["external_id"] != "acc-b" ||
		q["text"] != "Teşekkürler" || q["from"] != "+"+testCustomer {
		t.Fatalf("quoted: %v", q)
	}
	if l["attribution"] != "last_sent" || l["customer"].(map[string]any)["external_id"] != "acc-b" ||
		l["other_customers"].([]any)[0].(map[string]any)["external_id"] != "acc-a" {
		t.Fatalf("last_sent: %v", l)
	}
	if n["attribution"] != "none" || n["customer"] != nil || len(n["other_customers"].([]any)) != 0 {
		t.Fatalf("none: %v", n)
	}

	// Out of the inbox, the operations center's queues, the automations and
	// the AI; the replies are stored.
	if cs := h.conversations(owner, ""); len(cs) != 0 {
		t.Fatalf("inbox shows %d conversations of a notification number", len(cs))
	}
	if n := h.count(`SELECT count(*) FROM messages WHERE direction = 'inbound'`); n != 3 {
		t.Fatalf("stored replies: %d", n)
	}
	if n := h.count(`SELECT count(*) FROM outbox_events WHERE topic = 'task:automation:evaluate'`); n != 0 {
		t.Fatalf("automation tasks: %d", n)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE owner_type <> 'none' OR ai_mode_set_at IS NOT NULL`); n != 0 {
		t.Fatalf("AI took %d conversations", n)
	}

	// A stop word: a global opt-out naming the customer it answered, no
	// confirmation reply, and no more sends to the recipient.
	sentBefore := len(h.meta.Sent())
	h.inbound(testCustomer, "wamid.in4", "İptal", now.Add(3*time.Second))
	if len(h.meta.Sent()) != sentBefore || h.count(`SELECT count(*) FROM messages WHERE direction = 'outbound' AND source <> 'partner'`) != 0 {
		t.Fatal("an auto-reply was queued")
	}
	oo := h.partnerEvents("recipient.opted_out")
	if len(oo) != 1 || oo[0]["scope"] != "global" || oo[0]["source"] != "keyword" || oo[0]["customer"].(map[string]any)["external_id"] != "acc-b" ||
		oo[0]["attribution"] != "last_sent" {
		t.Fatalf("keyword opt-out: %v", oo)
	}
	h.expect(h.partnerSend(key, "reply-send-a2", invoice(map[string]any{"external_id": "acc-a"}, "+"+testCustomer)), 422, partners.CodeOptedOut)

	// The recipient asks to hear from them again: removing the opt-out also
	// lifts the marketing consent the stop word took away (an agent's
	// opt-out would stay).
	if _, err := h.pool.Exec(h.ctx(), `UPDATE message_templates SET category = 'MARKETING' WHERE name = 'invoice_ready'`); err != nil {
		t.Fatal(err)
	}
	remove := call{method: "DELETE", path: "/api/v1/partner/opt-outs?phone=%2B" + testCustomer, token: key}
	h.expect(h.do(remove), 204, "")
	h.expect(h.partnerSend(key, "reply-send-a3", invoice(map[string]any{"external_id": "acc-a"}, "+"+testCustomer)), 202, "")
	if _, err := h.pool.Exec(h.ctx(), `UPDATE contacts SET marketing_consent = 'opted_out', marketing_consent_source = 'manual'`); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/partner/opt-outs", token: key, body: map[string]any{"phone": "+" + testCustomer}}), 201, "")
	h.expect(h.do(remove), 204, "")
	h.expect(h.partnerSend(key, "reply-send-a4", invoice(map[string]any{"external_id": "acc-a"}, "+"+testCustomer)), 422, "CONTACT_OPTED_OUT")

	// Off again: the inbox shows the number's conversations.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/numbers/" + number["id"].(string) + "/notification-mode", token: key,
		body: map[string]any{"enabled": false}}), 200, "")
	if cs := h.conversations(owner, ""); len(cs) == 0 {
		t.Fatal("conversations hidden after notification mode was switched off")
	}
}
