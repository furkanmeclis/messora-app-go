//go:build integration

package app

import (
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// tpConnect connects the test number through Messora's app, with the
// template campaigns use.
func (h *harness) tpConnect() (token, account string) {
	h.t.Helper()
	h.meta.AddTemplate(testWABA, whatsapp.TemplateInfo{ID: "777", Name: "order_update", Language: "en", Category: "UTILITY", Status: "APPROVED",
		Components: []byte(`[{"type":"BODY","text":"Your order shipped."}]`)})
	token, _ = h.setupOwner()
	h.enableTechProvider()
	o := h.onboard(token, map[string]any{"code": h.esSignup(testWABA, testPNID), "waba_id": testWABA, "phone_number_id": testPNID, "pin": "123456"})
	wantOnboarding(h.t, o, "completed", "done", "")
	account = o["account_id"].(string)
	h.waitTemplates(account)
	return token, account
}

// waitTemplates waits for the sync that follows connecting an account.
func (h *harness) waitTemplates(account string) {
	h.t.Helper()
	for range 3000 { // 30 s: a busy CI runner is slow
		if h.count(`SELECT count(*) FROM whatsapp_accounts WHERE id = $1 AND last_synced_at > coalesce(reconnected_at, created_at)`, account) == 1 {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	h.t.Fatal("the templates were not synced")
}

func (h *harness) tpRemoved(mark string) {
	h.t.Helper()
	if code := h.tpPost(tpAppSecret, whatsapptest.AccountUpdate(testWABA, "PARTNER_REMOVED", map[string]any{"mark": mark})); code != 200 {
		h.t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
	if h.count(`SELECT count(*) FROM whatsapp_accounts WHERE waba_id = $1 AND status = 'disconnected'`, testWABA) != 1 {
		h.t.Fatal("not disconnected")
	}
}

func (h *harness) accountRow(id string) (status, token string) {
	h.t.Helper()
	if err := h.pool.QueryRow(h.ctx(), `SELECT status, encode(access_token_enc, 'hex') FROM whatsapp_accounts WHERE id = $1`, id).Scan(&status, &token); err != nil {
		h.t.Fatal(err)
	}
	return status, token
}

func (h *harness) reconnect(token string, body map[string]any) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings", token: token, body: body})
}

// Meta's popup for the same WhatsApp account: the new token is stored, the
// account is active again, what people wrote goes out and the campaign goes
// on. Nothing was deleted and no second account appears.
func TestReconnectSameWABA(t *testing.T) {
	h := newHarness(t)
	token, account := h.tpConnect()
	campaign := h.partlySent(token, 3, 1, nil)
	h.inbound2(tpAppSecret, testCustomer, "wamid.in1")
	h.tpRemoved("")
	waiting := h.queueText(token, h.conversationOf(testCustomer), "Geliyoruz")
	h.pump(h.ctx(), 2)
	if h.message(token, waiting)["status"] != "held" {
		t.Fatalf("reply: %v", h.message(token, waiting))
	}
	_, old := h.accountRow(account)

	agent, _ := h.invite(token, "agent@reconnect.test", "agent")
	body := map[string]any{"code": h.esSignup(testWABA, testPNID), "waba_id": testWABA, "phone_number_id": testPNID, "reconnect_account_id": account}
	h.expect(h.reconnect(agent, body), 403, "")
	// The exchange of the first try works and a later step fails: the second
	// popup's token is the one that counts.
	h.meta.FailOnce("POST", "subscribed_apps", 100, "temporarily unavailable")
	r := h.reconnect(token, body)
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "failed", "subscribe", "subscribe_failed")
	h.wantChannel(token, "disconnected", "partner_removed")
	code, business := h.meta.AddSignup(whatsapptest.Signup{AppID: tpAppID, WABA: testWABA, PhoneNumberID: testPNID, Display: "+90 555 " + testPNID, VerifiedName: "Acme"})
	body["code"] = code
	r = h.reconnect(token, body)
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "completed", "done", "")
	if r.data()["account_id"] != account {
		t.Fatalf("another account: %s", r.raw)
	}
	h.wantChannel(token, "active", "")
	if _, now := h.accountRow(account); now == old {
		t.Fatal("the old token was kept")
	}
	if n := h.count(`SELECT count(*) FROM whatsapp_accounts`); n != 1 {
		t.Fatalf("%d accounts", n)
	}
	if h.runCampaign(campaign, 20*time.Second) != "completed" {
		t.Fatal("the campaign did not go on")
	}
	h.assertExactlyOnce(campaign, 3)
	if h.message(token, waiting)["status"] != "sent" || h.acceptedTimes(waiting) != 1 {
		t.Fatalf("waiting reply: %v", h.message(token, waiting))
	}
	for _, s := range h.meta.Sent() {
		if s.Message.BizOpaqueCallbackData == waiting && s.Token != business {
			t.Fatal("sent with another token")
		}
	}
}

// inbound2 is inbound at Messora's own webhook address.
func (h *harness) inbound2(secret, from, wamid string) {
	h.t.Helper()
	if code := h.tpPost(secret, whatsapptest.InboundText(testPNID, from, wamid, "Merhaba", "Customer", time.Now())); code != 200 {
		h.t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
}

// The popup came back with another number or another WhatsApp account: the
// person is told so in plain words and nothing changes.
func TestReconnectRefusesAnotherNumber(t *testing.T) {
	h := newHarness(t)
	token, account := h.tpConnect()
	h.tpRemoved("")
	before, tok := h.accountRow(account)
	for _, c := range []struct{ waba, phone, code string }{
		{testWABA, "888777666", "RECONNECT_OTHER_NUMBER"}, {tpWABA2, tpPhone2, "RECONNECT_OTHER_WABA"},
	} {
		body := map[string]any{"code": h.esSignup(c.waba, c.phone), "waba_id": c.waba, "phone_number_id": c.phone, "reconnect_account_id": account}
		r := h.reconnect(token, body)
		h.expect(r, 409, c.code)
		ex, _ := r.body["error"].(map[string]any)["explanation"].(map[string]any)
		if ex["title"] == "" || ex["title"] == nil || ex["what"] == "" || ex["fix"] == "" {
			t.Fatalf("%s is not explained: %s", c.code, r.raw)
		}
	}
	if st, now := h.accountRow(account); st != before || now != tok || h.count(`SELECT count(*) FROM meta_onboardings WHERE status <> 'completed'`) != 0 ||
		h.count(`SELECT count(*) FROM whatsapp_accounts`) != 1 {
		t.Fatal("a refused reconnect changed something")
	}
	if _, ok := h.route(tpWABA2); ok {
		t.Fatal("the other account was routed here")
	}
	h.expect(h.reconnect(token, map[string]any{"code": "x", "waba_id": testWABA, "phone_number_id": testPNID, "reconnect_account_id": uuid.NewString()}), 404, "")

	// A WhatsApp account of another company never moves.
	hb, ownerB := h.betaTenant()
	wantOnboarding(t, hb.onboard(ownerB, map[string]any{"code": hb.esSignup(tpWABA3, tpPhone3), "waba_id": tpWABA3, "phone_number_id": tpPhone3}), "completed", "done", "")
	h.expect(h.reconnect(token, map[string]any{"code": h.esSignup(tpWABA3, tpPhone3), "waba_id": tpWABA3, "phone_number_id": tpPhone3, "reconnect_account_id": account}), 409, "RECONNECT_OTHER_WABA")
	if tid, _ := h.route(tpWABA3); tid != hb.tenantID {
		t.Fatal("the other company's account moved")
	}
}

// The company moved its number to another WhatsApp Business Account and
// connects it there: the number's campaigns and messages go with it, and the
// old account keeps neither its token nor its cached templates.
func TestReconnectOnAnotherWABA(t *testing.T) {
	h := newHarness(t)
	token, account := h.tpConnect()
	campaign := h.partlySent(token, 4, 1, nil)
	h.tpRemoved("")
	h.meta.AddTemplate(tpWABA2, whatsapp.TemplateInfo{ID: "7772", Name: "order_update", Language: "en", Category: "UTILITY", Status: "APPROVED",
		Components: []byte(`[{"type":"BODY","text":"Your order shipped."}]`)})
	r := h.reconnect(token, map[string]any{"code": h.esSignup(tpWABA2, testPNID), "waba_id": tpWABA2, "phone_number_id": testPNID, "reconnect_account_id": account})
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "completed", "done", "")
	fresh := r.data()["account_id"].(string)
	if fresh == account {
		t.Fatal("the old account took the new WABA")
	}
	if st, tok := h.accountRow(account); st != "disabled" || tok != "" {
		t.Fatalf("old account: %s, token %q", st, tok)
	}
	if n := h.count(`SELECT count(*) FROM message_templates WHERE account_id = $1`, account); n != 0 {
		t.Fatalf("%d cached templates of the old account", n)
	}
	if _, ok := h.route(testWABA); ok {
		t.Fatal("the old account is still routed")
	}
	if st, _ := h.accountRow(fresh); st != "active" {
		t.Fatalf("new account: %s", st)
	}
	h.waitTemplates(fresh)
	h.startDue()
	if st := h.runCampaign(campaign, 20*time.Second); st != "completed" {
		t.Fatalf("campaign: %s", st)
	}
	h.assertExactlyOnce(campaign, 4)
}

// A number that moves to a newly connected account brings its campaigns:
// the account is active before they are looked at.
func TestMovedNumberResumesByItself(t *testing.T) {
	h := newHarness(t)
	token, _ := h.tpConnect()
	h.partlySent(token, 2, 1, nil)
	h.tpRemoved("")
	r := h.reconnect(token, map[string]any{"code": h.esSignup(tpWABA2, testPNID), "waba_id": tpWABA2, "phone_number_id": testPNID})
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "completed", "done", "")
	if n := h.count(`SELECT count(*) FROM outbox_events WHERE topic = $1 AND payload ->> 'account_id' = $2`,
		"task:"+campaigns.TypeResumeReconnected, r.data()["account_id"]); n != 1 {
		t.Fatalf("%d resume tasks", n)
	}
}

// The first ten minutes after a reconnect: the periodic jobs leave the new
// token alone, and a refusal does not count against it. Later they do.
func TestNoHealthCheckAfterReconnect(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.partnerRemoved()
	path := "/api/v1/channels/accounts/" + h.accountID(token)
	h.expect(h.do(call{method: "PATCH", path: path, token: token, body: map[string]any{"access_token": replacementToken}}), 200, "")
	h.wantChannel(token, "active", "")
	calls := func() int { return h.meta.Calls("GET", "debug_token") + h.meta.Calls("GET", "phone_numbers") }
	before := calls()
	jobs := func() {
		_ = h.svc.channels.CheckTokens(h.ctx())
		_ = h.svc.channels.SyncSignals(h.ctx(), nil)
	}
	h.refuseToken()
	jobs()
	if n := calls() - before; n != 0 {
		t.Fatalf("%d health requests right after the reconnect", n)
	}
	// A person may ask; the answer does not flag the account.
	if r := h.do(call{method: "POST", path: path + "/check", token: token}); r.status < 400 {
		t.Fatalf("check of a refused token: %s", r.raw)
	}
	h.wantChannel(token, "active", "")
	// Sends that Meta refuses wait: no attempt is used, nobody is asked.
	before = calls()
	id := h.queueTemplate(token, "+905550000001")
	for range 12 {
		h.meta.Script(whatsapptest.Behavior{ErrorCode: 190, HTTPStatus: 401})
		h.agoTokenError(2 * time.Minute)
		var retry *messaging.ErrRetry
		if err := h.deliver(id); !errors.As(err, &retry) {
			t.Fatalf("refused send: %v", err)
		}
	}
	if m := h.message(token, id); m["status"] != "pending" || calls() != before {
		t.Fatalf("refused send: %v, %d requests", m, calls()-before)
	}
	h.wantChannel(token, "active", "")
	if n := h.count(`SELECT count(*) FROM audit_logs WHERE action = 'channel.attention'`); n != 0 {
		t.Fatal("the owners were alarmed")
	}

	h.exec(`UPDATE whatsapp_accounts SET reconnected_at = now() - interval '11 minutes'`)
	jobs()
	h.wantChannel(token, "error", "")
	if calls() == before {
		t.Fatal("no health check after ten minutes")
	}
}

// An unfinished reconnect that is cancelled leaves the account as it was,
// with Messora's app still receiving what customers write.
func TestCancelledReconnect(t *testing.T) {
	h := newHarness(t)
	token, account := h.tpConnect()
	h.tpRemoved("")
	body := map[string]any{"code": h.esSignup(testWABA, testPNID), "waba_id": testWABA, "phone_number_id": testPNID, "reconnect_account_id": account}
	h.meta.FailOnce("POST", "subscribed_apps", 100, "temporarily unavailable")
	r := h.reconnect(token, body)
	h.expect(r, 200, "")
	// It goes on to the last step and stops there.
	h.meta.FailOnce("GET", "phone_numbers", 2, "Service temporarily unavailable")
	wantOnboarding(t, h.retryOnboarding(token, r.data()["id"].(string), map[string]any{}), "failed", "finish", "finish_failed")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/channels/tech-provider/onboardings/" + r.data()["id"].(string), token: token}), 200, "")
	h.wantChannel(token, "disconnected", "partner_removed")
	if _, ok := h.route(testWABA); !ok || len(h.meta.Subscribed(testWABA)) != 1 {
		t.Fatal("the cancelled reconnect cut off incoming messages")
	}
}
