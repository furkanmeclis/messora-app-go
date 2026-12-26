//go:build integration

package app

import (
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

const (
	ownBusiness          = "500000001"
	ownWABA1, ownPhone1  = "501000001", "501000011"
	ownWABA2, ownPhone2  = "502000002", "502000022"
	tpSystemToken2       = "EAAG-messora-system-user-token-000002" // gitleaks:allow (test fixture)
	ownAccountsPath      = "/meta/tech-provider/accounts"
	ownTakeover          = "TAKEOVER_CONFIRMATION_REQUIRED"
	ownBadPIN, ownKnownP = "111111", "222222" // gitleaks:allow (test fixture)
)

// ownPortfolio gives Messora's business two WhatsApp accounts: one it owns
// and one assigned to its system user.
func (h *harness) ownPortfolio() {
	h.t.Helper()
	h.enableTechProvider()
	h.meta.SetPortfolio(tpSystemToken, tpAppID, ownBusiness)
	h.meta.OwnAccount(ownWABA1, "Own One")
	h.meta.AddPhoneNumber(ownWABA1, whatsapp.PhoneNumber{ID: ownPhone1, DisplayPhoneNumber: "+90 555 501 00 11", VerifiedName: "One", Status: "PENDING"})
	h.meta.AssignAccount(ownWABA2, "Assigned Two")
	h.meta.AddPhoneNumber(ownWABA2, whatsapp.PhoneNumber{ID: ownPhone2, DisplayPhoneNumber: "+90 555 502 00 22", VerifiedName: "Two", Status: "PENDING"})
}

func (h *harness) connectOwn(waba, phone string, extra map[string]any) resp {
	h.t.Helper()
	body := map[string]any{"waba_id": waba, "phone_number_id": phone}
	for k, v := range extra {
		body[k] = v
	}
	r := h.adminDo(call{method: "POST", path: "/tenants/" + h.tenantID.String() + "/own-business-number", body: body})
	h.noToken(r)
	return r
}

// noToken: the system user token is in no answer.
func (h *harness) noToken(r resp) {
	h.t.Helper()
	for _, s := range []string{tpSystemToken, tpSystemToken2, tpAppSecret} {
		if strings.Contains(string(r.raw), s) {
			h.t.Fatalf("a secret in the answer: %s", r.raw)
		}
	}
}

func (h *harness) ownList(query string) map[string]any {
	h.t.Helper()
	r := h.adminDo(call{method: "GET", path: ownAccountsPath + query})
	h.expect(r, 200, "")
	h.noToken(r)
	return r.data()
}

func (h *harness) ownerInt(sql string, args ...any) int {
	h.t.Helper()
	var n int
	if err := h.owner.QueryRow(h.ctx(), sql, args...).Scan(&n); err != nil {
		h.t.Fatal(err)
	}
	return n
}

// waitFor waits up to 30 s for work that goes on after its request.
func (h *harness) waitFor(what string, ok func() bool) {
	h.t.Helper()
	for range 3000 {
		if ok() {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	h.t.Fatal("waited too long: " + what)
}

func TestOwnNumberConnect(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.ownPortfolio()

	// Both lists, merged, each number with nobody.
	list := h.ownList("")["accounts"].([]any)
	if len(list) != 2 {
		t.Fatalf("accounts: %v", list)
	}
	for _, x := range list {
		a := x.(map[string]any)
		n := a["phone_numbers"].([]any)[0].(map[string]any)
		if a["name"] == "" || a["workspace"] != nil || n["workspace"] != nil || n["takeover"] != "none" || n["connected"] != false || n["on_business_app"] != nil {
			t.Fatalf("account: %v", a)
		}
	}

	r := h.connectOwn(ownWABA1, ownPhone1, nil)
	h.expect(r, 200, "")
	o := r.data()
	wantOnboarding(t, o, "completed", "done", "")
	pin, _ := o["pin"].(string)
	if len(pin) != 6 || h.meta.Registered(ownPhone1) != pin || h.meta.Calls("GET", "oauth") != 0 || o["platform_managed"] != true {
		t.Fatalf("onboarding: %v", o)
	}
	account := o["account_id"].(string)
	if tid, ok := h.route(ownWABA1); !ok || tid != h.tenantID {
		t.Fatalf("route: %v %v", tid, ok)
	}
	if subs := h.meta.Subscribed(ownWABA1); len(subs) != 1 || subs[0] != tpAppID {
		t.Fatalf("subscribed: %v", subs)
	}

	// An ordinary account for the company, that it reconnects without the popup.
	accounts := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: owner})
	h.noToken(accounts)
	acc := accounts.list()[0].(map[string]any)
	if acc["connection_method"] != "tech_provider" || acc["status"] != "active" {
		t.Fatalf("account: %v", acc)
	}
	tp := h.do(call{method: "GET", path: "/api/v1/channels/tech-provider", token: owner})
	if ids := tp.data()["managed_account_ids"].([]any); len(ids) != 1 || ids[0] != account {
		t.Fatalf("managed: %s", tp.raw)
	}
	if n := h.count(`SELECT count(*) FROM phone_numbers WHERE phone_number_id = $1`, ownPhone1); n != 1 {
		t.Fatalf("numbers: %d", n)
	}

	// A message to the number reaches this company and only it.
	hb, ownerB := h.betaTenant()
	in := whatsapptest.ForWABA(ownWABA1, whatsapptest.InboundText(ownPhone1, testCustomer, "wamid.own-1", "merhaba", "Müşteri", time.Now()))
	if code := h.tpPost(tpAppSecret, in); code != 200 {
		t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
	hb.processWebhooks()
	const inbound = `SELECT count(*) FROM messages WHERE wamid = 'wamid.own-1'`
	if h.count(inbound) != 1 || hb.count(inbound) != 0 {
		t.Fatalf("inbound: %d here, %d elsewhere", h.count(inbound), hb.count(inbound))
	}
	// And the answer goes out with the system user token.
	id := h.queueText(owner, h.conversationOf(testCustomer), "Buyurun")
	if err := h.deliver(id); err != nil {
		t.Fatal(err)
	}
	if sent := h.meta.Sent(); len(sent) != 1 || sent[0].Token != tpSystemToken || sent[0].PhoneNumberID != ownPhone1 {
		t.Fatalf("sent: %+v", sent)
	}

	// The other company sees nothing of it and cannot get it.
	if n := hb.count(`SELECT count(*) FROM whatsapp_accounts WHERE waba_id = $1`, ownWABA1) + hb.count(`SELECT count(*) FROM meta_onboardings WHERE waba_id = $1`, ownWABA1); n != 0 {
		t.Fatalf("the other company sees %d rows", n)
	}
	h.expect(hb.do(call{method: "POST", path: "/api/v1/channels/accounts/" + account + "/tech-provider/reconnect", token: ownerB}), 404, "")
	h.expect(hb.connectOwn(ownWABA1, ownPhone1, map[string]any{"confirm_takeover": true}), 409, "WABA_IN_USE")
	h.expect(h.connectOwn(ownWABA1, ownPhone1, nil), 409, "NUMBER_ALREADY_CONNECTED")
	if n := hb.count(`SELECT count(*) FROM meta_onboardings`); n != 0 {
		t.Fatalf("a refused request left %d onboardings", n)
	}
	one := h.ownList("?waba_id=" + ownWABA1)["accounts"].([]any)[0].(map[string]any)
	n := one["phone_numbers"].([]any)[0].(map[string]any)
	if one["workspace"].(map[string]any)["id"] != h.tenantID.String() || n["connected"] != true || n["takeover"] != "none" {
		t.Fatalf("connected account: %v", one)
	}

	// Recorded on both sides, with neither the token nor the PIN.
	if h.ownerInt(`SELECT count(*) FROM platform_audit_logs WHERE action = 'tech_provider.number_connect'`) != 1 ||
		h.count(`SELECT count(*) FROM audit_logs WHERE action = 'channel.tech_provider.start' AND changes->>'platform_managed' = 'true'`) != 1 ||
		h.count(`SELECT count(*) FROM audit_logs WHERE action = 'channel.connect'`) != 1 {
		t.Fatal("audit entries are missing")
	}
	for _, table := range []string{"platform_audit_logs", "audit_logs"} {
		if h.ownerInt(`SELECT count(*) FROM `+table+` WHERE changes::text LIKE '%' || $1 || '%' OR changes::text LIKE '%"' || $2 || '"%'`, tpSystemToken, pin) != 0 {
			t.Fatalf("a secret in %s", table)
		}
	}
}

func TestOwnNumberPermission(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.ownPortfolio()
	connect := "/api/v1/platform/tenants/" + h.tenantID.String() + "/own-business-number"
	body := map[string]any{"waba_id": ownWABA1, "phone_number_id": ownPhone1}
	for _, c := range []call{
		{method: "GET", path: "/api/v1/platform" + ownAccountsPath},
		{method: "POST", path: connect, body: body},
	} {
		for _, who := range []struct{ host, token string }{{h.host, owner}, {adminHost, owner}, {adminHost, ""}, {h.host, h.platformSession()}} {
			c.host, c.token = who.host, who.token
			if r := h.do(c); r.status < 401 || r.status > 404 {
				t.Errorf("%s %s at %s: %d %s", c.method, c.path, who.host, r.status, r.raw)
			}
		}
	}
	// A company cannot ask for it through its own endpoint either.
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings", token: owner,
		body: map[string]any{"code": "x", "waba_id": ownWABA1, "phone_number_id": ownPhone1, "platform_managed": true}}), 422, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings", token: owner,
		body: map[string]any{"code": "", "waba_id": ownWABA1, "phone_number_id": ownPhone1}}), 422, "")
	if h.meta.Registrations() != 0 || h.count(`SELECT count(*) FROM whatsapp_accounts`) != 0 {
		t.Fatal("something was connected")
	}
}

// Everything that cannot work is refused before a row or Meta changes.
func TestOwnNumberRefusals(t *testing.T) {
	h := newHarness(t)
	h.setupOwner()
	h.meta.AddPhoneNumber("509000009", whatsapp.PhoneNumber{ID: "509000099", Status: "PENDING"}) // nobody's
	h.expect(h.connectOwn(ownWABA1, ownPhone1, nil), 409, "TECH_PROVIDER_OFF")
	h.ownPortfolio()

	h.expect(h.connectOwn("509000009", "509000099", nil), 409, "WABA_NOT_REACHABLE")
	h.expect(h.adminDo(call{method: "GET", path: ownAccountsPath + "?waba_id=509000009"}), 409, "WABA_NOT_REACHABLE")
	h.expect(h.connectOwn(ownWABA1, ownPhone2, nil), 409, "PHONE_NOT_IN_WABA")
	// An Employee system user: no list names it, its ID still works.
	h.meta.ReachAccount("509000009")
	if a := h.ownList("?waba_id=509000009")["accounts"].([]any); len(a) != 1 {
		t.Fatalf("typed account: %v", a)
	}
	// The token is granted to some accounts only.
	info := whatsapptest.TokenInfo{AppID: tpAppID, Targets: map[string][]string{"whatsapp_business_management": {ownWABA2}}}
	h.meta.SetTokenInfo(tpSystemToken, info)
	h.expect(h.connectOwn(ownWABA1, ownPhone1, nil), 409, "WABA_NOT_REACHABLE")
	h.meta.SetTokenInfo(tpSystemToken, whatsapptest.TokenInfo{AppID: tpAppID, Scopes: []string{"whatsapp_business_management"}})
	r := h.connectOwn(ownWABA1, ownPhone1, nil)
	h.expect(r, 409, "SYSTEM_TOKEN_INVALID")
	if !strings.Contains(string(r.raw), "whatsapp_business_messaging") {
		t.Fatalf("missing permission not named: %s", r.raw)
	}
	h.meta.SetTokenInfo(tpSystemToken, whatsapptest.TokenInfo{AppID: "123456"})
	h.expect(h.connectOwn(ownWABA1, ownPhone1, nil), 409, "SYSTEM_TOKEN_INVALID")
	h.meta.SetTokenInfo(tpSystemToken, whatsapptest.TokenInfo{AppID: tpAppID, Invalid: true, Error: "expired"})
	h.expect(h.connectOwn(ownWABA1, ownPhone1, nil), 409, "SYSTEM_TOKEN_INVALID")
	h.expect(h.adminDo(call{method: "GET", path: ownAccountsPath}), 409, "SYSTEM_TOKEN_INVALID")
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"system_user_token": ""}}), 200, "")
	h.expect(h.connectOwn(ownWABA1, ownPhone1, nil), 409, "SYSTEM_TOKEN_MISSING")

	if h.meta.Registrations() != 0 || len(h.meta.Subscribed(ownWABA1)) != 0 || h.count(`SELECT count(*) FROM meta_onboardings`) != 0 {
		t.Fatal("a refused request changed something")
	}
}

func TestOwnNumberEmptyListExplains(t *testing.T) {
	h := newHarness(t)
	h.enableTechProvider()
	h.meta.SetPortfolio(tpSystemToken, tpAppID, ownBusiness)
	d := h.ownList("")
	if hint, _ := d["hint"].(string); len(d["accounts"].([]any)) != 0 || d["incomplete"] != false || !strings.Contains(hint, "Business Settings") {
		t.Fatalf("empty list: %v", d)
	}
	h.meta.FailOnce("GET", "assigned_whatsapp_business_accounts", 200, "Permissions error")
	h.meta.OwnAccount(ownWABA1, "Own One")
	if d = h.ownList(""); d["incomplete"] != true || len(d["accounts"].([]any)) != 1 || d["hint"] != nil {
		t.Fatalf("one list refused: %v", d)
	}
}

// Meta lists no business for some system users: the portfolio's accounts are
// found by the business ID of the settings.
func TestOwnNumberBusinessFromSettings(t *testing.T) {
	h := newHarness(t)
	h.enableTechProvider()
	h.meta.SetPortfolio(tpSystemToken, tpAppID, ownBusiness)
	h.meta.HideBusiness()
	h.meta.OwnAccount(ownWABA1, "Own One")
	h.meta.ShareAccount(ownWABA2, "Shared Two")
	d := h.ownList("")
	if hint, _ := d["hint"].(string); len(d["accounts"].([]any)) != 0 || d["business_missing"] != true || !strings.Contains(hint, "business portfolio ID") {
		t.Fatalf("without the business: %v", d)
	}
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"business_id": "abc"}}), 422, "VALIDATION_ERROR")
	r := h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"business_id": ownBusiness}})
	h.expect(r, 200, "")
	if r.data()["business_id"] != ownBusiness {
		t.Fatalf("settings: %s", r.raw)
	}
	if d = h.ownList(""); len(d["accounts"].([]any)) != 2 || d["business_missing"] != false || d["hint"] != nil {
		t.Fatalf("with the business: %v", d)
	}
}

func TestOwnNumberTakeoverIsConfirmed(t *testing.T) {
	h := newHarness(t)
	h.setupOwner()
	h.ownPortfolio()
	in := true
	h.meta.SetOnBizApp(ownWABA1, ownPhone1, &in, "NOT_APPLICABLE")
	h.meta.SetNumberStatus(ownWABA2, ownPhone2, "CONNECTED") // with somebody else
	want := map[string]string{ownWABA1: "in_app", ownWABA2: "connected_elsewhere"}
	for _, x := range h.ownList("")["accounts"].([]any) {
		a := x.(map[string]any)
		if n := a["phone_numbers"].([]any)[0].(map[string]any); n["takeover"] != want[a["waba_id"].(string)] {
			t.Fatalf("takeover: %v", a)
		}
	}
	h.expect(h.connectOwn(ownWABA1, ownPhone1, nil), 409, ownTakeover)
	h.expect(h.connectOwn(ownWABA2, ownPhone2, map[string]any{"confirm_takeover": false}), 409, ownTakeover)
	if h.meta.Registrations() != 0 || h.count(`SELECT count(*) FROM meta_onboardings`) != 0 {
		t.Fatal("registered without a confirmation")
	}

	// Confirmed; the number has a two-step PIN nobody told us.
	h.meta.FailOnce("POST", "register", 133005, "Two step verification PIN Mismatch")
	yes := map[string]any{"confirm_takeover": true}
	r := h.connectOwn(ownWABA1, ownPhone1, yes)
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "failed", "register", "register_failed")
	id := r.data()["id"]
	if ex, _ := r.data()["explanation"].(map[string]any); ex["key"] != "step_register_failed" {
		t.Fatalf("explanation: %v", ex)
	}
	yes["pin"] = ownKnownP
	r = h.connectOwn(ownWABA1, ownPhone1, yes)
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "completed", "done", "")
	if r.data()["id"] != id || h.meta.Registered(ownPhone1) != ownKnownP {
		t.Fatalf("retry: %s", r.raw)
	}
	// One that is connected already is taken over as it is.
	r = h.connectOwn(ownWABA2, ownPhone2, map[string]any{"confirm_takeover": true, "pin": ownBadPIN})
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "completed", "done", "")
	if h.meta.Registered(ownPhone2) != "" {
		t.Fatal("a connected number was registered again")
	}
	if n := h.count(`SELECT count(*) FROM audit_logs WHERE action = 'channel.tech_provider.start' AND changes->>'takeover_confirmed' = 'true'`); n != 2 {
		t.Fatalf("confirmations recorded: %d", n)
	}
}

// The app takes a number back between the check and the steps: it is left
// alone, and the platform's onboarding page can go on.
func TestOwnNumberRetryFromTheOnboardingPage(t *testing.T) {
	h := newHarness(t)
	h.setupOwner()
	h.ownPortfolio()
	h.meta.FailOnce("POST", "subscribed_apps", 2, "Service temporarily unavailable")
	r := h.connectOwn(ownWABA1, ownPhone1, nil)
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "failed", "subscribe", "subscribe_failed")
	in, out := true, false
	h.meta.SetOnBizApp(ownWABA1, ownPhone1, &in, "NOT_APPLICABLE")
	retry := call{method: "POST", path: "/tech-provider/onboardings/" + r.data()["id"].(string) + "/retry"}
	r = h.adminDo(retry)
	h.expect(r, 200, "")
	if r.data()["error_code"] != "takeover_unconfirmed" || h.meta.Registrations() != 0 {
		t.Fatalf("retry of a number in the app: %s", r.raw)
	}
	h.meta.SetOnBizApp(ownWABA1, ownPhone1, &out, "CLOUD_API")
	r = h.adminDo(retry)
	h.expect(r, 200, "")
	if r.data()["status"] != "completed" {
		t.Fatalf("retry: %s", r.raw)
	}
}

func TestOwnNumberPlanLimit(t *testing.T) {
	h := newHarness(t)
	h.setupOwner()
	h.ownPortfolio()
	h.expect(h.connectOwn(ownWABA1, ownPhone1, nil), 200, "")
	h.setPlan(h.tenantID, "starter", `{"phone_numbers": 1}`)
	h.expect(h.connectOwn(ownWABA2, ownPhone2, nil), 409, "PLAN_LIMIT_REACHED")
	if h.meta.Registered(ownPhone2) != "" {
		t.Fatal("registered over the limit")
	}
}

// A replaced system user token: accounts go on with it at once, also one
// the old token had stopped, and the company never needs Meta's popup.
func TestOwnNumberTokenReplaced(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.ownPortfolio()
	r := h.connectOwn(ownWABA1, ownPhone1, nil)
	h.expect(r, 200, "")
	account := r.data()["account_id"].(string)
	h.waitTemplates(account)
	h.exec(`UPDATE whatsapp_accounts SET reconnected_at = NULL`)

	// In use: it can be replaced, not removed.
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"system_user_token": ""}}), 409, "SYSTEM_TOKEN_IN_USE")

	h.meta.ReplacePortfolioToken(tpSystemToken2)
	r = h.do(call{method: "POST", path: "/api/v1/channels/accounts/" + account + "/check", token: owner})
	h.noToken(r)
	if status, _ := h.accountRow(account); status != "error" {
		t.Fatalf("with the dead token: %s", status)
	}
	h.exec(`UPDATE whatsapp_accounts SET status = 'disconnected', disconnect_reason = 'token_lost', disconnected_at = now() - interval '1 minute'`)
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"system_user_token": tpSystemToken2}}), 200, "")
	h.waitFor("the account works with the new token", func() bool {
		status, _ := h.accountRow(account)
		return status == "active"
	})
	h.meta.AddTemplate(ownWABA1, whatsapp.TemplateInfo{ID: "778", Name: "hello", Language: "en", Category: "UTILITY", Status: "APPROVED", Components: []byte(`[{"type":"BODY","text":"Hi."}]`)})
	in := whatsapptest.ForWABA(ownWABA1, whatsapptest.InboundText(ownPhone1, testCustomer, "wamid.own-2", "merhaba", "Müşteri", time.Now()))
	if code := h.tpPost(tpAppSecret, in); code != 200 {
		t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
	if err := h.deliver(h.queueText(owner, h.conversationOf(testCustomer), "Buyurun")); err != nil {
		t.Fatal(err)
	}
	if sent := h.meta.Sent(); len(sent) != 1 || sent[0].Token != tpSystemToken2 {
		t.Fatalf("sent: %+v", sent)
	}

	// The company disconnects it and connects it again by itself.
	reconnect := call{method: "POST", path: "/api/v1/channels/accounts/" + account + "/tech-provider/reconnect", token: owner}
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/accounts/" + account + "/tech-provider/disconnect", token: owner}), 200, "")
	if len(h.meta.Subscribed(ownWABA1)) != 0 {
		t.Fatal("Messora's app is still subscribed")
	}
	r = h.do(reconnect)
	h.expect(r, 200, "")
	h.noToken(r)
	wantOnboarding(t, r.data(), "completed", "done", "")
	if r.data()["account_id"] != account || h.meta.Calls("GET", "oauth") != 0 {
		t.Fatalf("reconnect: %s", r.raw)
	}
	if status, _ := h.accountRow(account); status != "active" {
		t.Fatalf("after the reconnect: %s", status)
	}
	agent, _ := h.invite(owner, "agent@own.test", "agent")
	reconnect.token = agent
	h.expect(h.do(reconnect), 403, "")
	// A company's own signup is not one of these.
	code := h.esSignup(tpWABA1, tpPhone1)
	o := h.onboard(owner, map[string]any{"code": code, "waba_id": tpWABA1, "phone_number_id": tpPhone1})
	wantOnboarding(t, o, "completed", "done", "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/accounts/" + o["account_id"].(string) + "/tech-provider/reconnect", token: owner}), 409, "NOT_MANAGED_BY_MESSORA")
}
