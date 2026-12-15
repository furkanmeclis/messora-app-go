//go:build integration

package app

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// ── Helpers ────────────────────────────────────────────────────────────────

func ptrTo[T any](v T) *T { return &v }

// enableCoexistence turns the platform switch on for every workspace, as
// the platform admin does.
func (h *harness) enableCoexistence() {
	h.t.Helper()
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{
		"coexistence_enabled": true, "coexistence_rollout": "all"}}), 200, "")
}

// bizSignup provisions a signup of a number that stays in the WhatsApp
// Business app: Meta has it connected already.
func (h *harness) bizSignup(waba, phone string) string {
	code, _ := h.meta.AddSignup(whatsapptest.Signup{AppID: tpAppID, WABA: waba, PhoneNumberID: phone, Display: "+90 555 " + phone,
		VerifiedName: "Kuaför", Status: "CONNECTED", OnBizApp: ptrTo(true), PlatformType: "CLOUD_API"})
	return code
}

func coexBody(code, waba string) map[string]any {
	return map[string]any{"code": code, "waba_id": waba, "coexistence": true, "kvkk_confirmed": true}
}

// coexConnect connects the test number with coexistence.
func (h *harness) coexConnect() (token string, o map[string]any) {
	h.t.Helper()
	token, _ = h.setupOwner()
	h.enableTechProvider()
	h.enableCoexistence()
	o = h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
	wantOnboarding(h.t, o, "completed", "done", "")
	h.waitTemplates(o["account_id"].(string))
	return token, o
}

func (h *harness) syncKinds() (out []string) {
	for _, c := range h.meta.SMBSyncs() {
		out = append(out, string(c.Kind))
	}
	return out
}

func (h *harness) watchdog() {
	h.t.Helper()
	if err := h.svc.channels.WatchCoexistence(h.ctx()); err != nil {
		h.t.Fatal(err)
	}
}

// later moves the last sync attempts back, so the watchdog tries again.
func (h *harness) later() {
	h.t.Helper()
	h.exec(`UPDATE meta_onboardings SET contacts_sync_attempted_at = contacts_sync_attempted_at - interval '10 minutes',
		history_sync_attempted_at = history_sync_attempted_at - interval '10 minutes'`)
}

func (h *harness) wantSyncs(want ...string) {
	h.t.Helper()
	if got := h.syncKinds(); !slices.Equal(got, want) {
		h.t.Fatalf("sync requests: %v, want %v", got, want)
	}
}

func (h *harness) syncNotices() int {
	h.t.Helper()
	h.notifyPump()
	return h.count(`SELECT count(*) FROM notifications WHERE kind = 'channel.sync_failed'`)
}

const (
	kindContacts = string(whatsapp.SMBSyncContacts)
	kindHistory  = string(whatsapp.SMBSyncHistory)
)

// ── The switch and the confirmation ────────────────────────────────────────

func TestCoexistenceIsOffByDefault(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.enableTechProvider()
	offered := func() any {
		return h.do(call{method: "GET", path: "/api/v1/channels/tech-provider", token: owner}).data()["coexistence_enabled"]
	}
	start := func() resp {
		return h.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings", token: owner, body: coexBody(h.bizSignup(tpWABA1, tpPhone1), tpWABA1)})
	}
	if offered() != false {
		t.Fatal("coexistence is offered while off")
	}
	h.expect(start(), 403, "COEXISTENCE_DISABLED")
	// Without coexistence the number is still required.
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings", token: owner,
		body: map[string]any{"code": "x", "waba_id": tpWABA1}}), 422, "VALIDATION_ERROR")

	// Switched on, it starts with no workspace: they are chosen.
	patch := func(body map[string]any) map[string]any {
		t.Helper()
		r := h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: body})
		h.expect(r, 200, "")
		return r.data()
	}
	if d := patch(map[string]any{"coexistence_enabled": true}); d["coexistence_enabled"] != true || d["coexistence_rollout"] != "workspaces" {
		t.Fatalf("switched on: %v", d)
	}
	if offered() != false {
		t.Fatal("offered to a workspace that was not chosen")
	}
	h.expect(start(), 403, "COEXISTENCE_DISABLED")
	d := patch(map[string]any{"coexistence_workspace_ids": []string{h.tenantID.String()}})
	if ws, _ := d["coexistence_workspaces"].([]any); len(ws) != 1 || ws[0].(map[string]any)["id"] != h.tenantID.String() || ws[0].(map[string]any)["name"] == "" {
		t.Fatalf("chosen workspaces: %v", d)
	}
	if offered() != true {
		t.Fatal("not offered to the chosen workspace")
	}
	hb, ownerB := h.betaTenant()
	hb.expect(hb.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings", token: ownerB, body: coexBody("x", tpWABA2)}), 403, "COEXISTENCE_DISABLED")
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{
		"coexistence_workspace_ids": []string{"019a8c2e-4f1b-7a04-9c3d-5e7a10000004"}}}), 422, "VALIDATION_ERROR")

	// Every change is in the platform's audit log, with the new values.
	if n := h.count(`SELECT count(*) FROM meta_onboardings`); n != 0 || len(h.meta.SMBSyncs()) != 0 || h.meta.Calls("GET", "oauth") != 0 {
		t.Fatal("a refused onboarding did something")
	}
	var audited int
	if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM platform_audit_logs
		WHERE action = 'platform.tech_provider_update' AND changes -> 'coexistence' ->> 'enabled' = 'true'`).Scan(&audited); err != nil || audited != 2 {
		t.Fatalf("platform audit entries: %d %v", audited, err)
	}
	// Only the platform admin can change it.
	if _, _, err := h.svc.channels.UpdateTechProvider(h.ctx(), h.pool, channels.TechProviderPatch{CoexistenceEnabled: ptrTo(true)}); !errors.Is(err, channels.ErrPlatformWrite) {
		t.Fatalf("a workspace changed the switch: %v", err)
	}
}

func TestCoexistenceRequiresKVKKConfirmation(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.enableTechProvider()
	h.enableCoexistence()
	for _, v := range []any{nil, false} {
		body := coexBody(h.bizSignup(tpWABA1, tpPhone1), tpWABA1)
		delete(body, "kvkk_confirmed")
		if v != nil {
			body["kvkk_confirmed"] = v
		}
		r := h.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings", token: owner, body: body})
		h.expect(r, 422, "VALIDATION_ERROR")
		if !strings.Contains(string(r.raw), "kvkk_confirmed") {
			t.Fatalf("not about the confirmation: %s", r.raw)
		}
	}
	if h.count(`SELECT count(*) FROM meta_onboardings`) != 0 || h.meta.Calls("GET", "oauth") != 0 {
		t.Fatal("started without the confirmation")
	}
	wantOnboarding(t, h.onboard(owner, coexBody(h.bizSignup(tpWABA1, tpPhone1), tpWABA1)), "completed", "done", "")
	if n := h.count(`SELECT count(*) FROM meta_onboardings o JOIN users u ON u.id = o.kvkk_confirmed_by
		WHERE o.coexistence AND o.kvkk_confirmed_at > now() - interval '1 minute'`); n != 1 {
		t.Fatal("who confirmed, and when, is not stored")
	}
}

// ── The onboarding ─────────────────────────────────────────────────────────

// The number stays registered in the phone app: it is never registered
// here, and both syncs are requested once, contacts first, after the
// webhooks are subscribed.
func TestCoexistenceOnboarding(t *testing.T) {
	h := newHarness(t)
	h.meta.AddTemplate(testWABA, whatsapp.TemplateInfo{ID: "777", Name: "order_update", Language: "en", Category: "UTILITY", Status: "APPROVED",
		Components: []byte(`[{"type":"BODY","text":"Your order shipped."}]`)})
	token, o := h.coexConnect()
	if h.meta.Calls("POST", "register") != 0 {
		t.Fatal("a coexistence number was registered")
	}
	if o["coexistence"] != true || o["phone_number_id"] != testPNID || o["pin"] != nil || o["pin_generated"] != false {
		t.Fatalf("onboarding: %v", o)
	}
	h.wantSyncs(kindContacts, kindHistory)
	calls := h.meta.SMBSyncs()
	if n := h.count(`SELECT count(*) FROM meta_onboardings WHERE contacts_sync_request_id = $1 AND history_sync_request_id = $2
		AND contacts_sync_requested_at IS NOT NULL AND history_sync_requested_at IS NOT NULL
		AND contacts_sync_attempted_at <= contacts_sync_requested_at AND history_sync_attempted_at <= history_sync_requested_at`,
		calls[0].RequestID, calls[1].RequestID); n != 1 {
		t.Fatal("the request ids are not stored")
	}
	sync := o["coexistence_sync"].(map[string]any)
	if sync["contacts"] != "requested" || sync["history"] != "requested" || sync["until"] == nil {
		t.Fatalf("sync: %v", sync)
	}
	// The number is marked, with its fixed limit.
	n := h.do(call{method: "GET", path: "/api/v1/channels/phone-numbers", token: token}).list()[0].(map[string]any)
	if n["coexistence"] != true || n["is_on_biz_app"] != true || n["throughput_cap_mps"] != float64(20) {
		t.Fatalf("number: %v", n)
	}
	tp := h.do(call{method: "GET", path: "/api/v1/channels/tech-provider", token: token}).data()
	if ids := tp["coexistence_account_ids"].([]any); len(ids) != 1 || ids[0] != o["account_id"] {
		t.Fatalf("coexistence accounts: %v", ids)
	}
	// The jobs have nothing left to do.
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory)

	// Campaigns show the limit.
	aud := map[string]any{"tag_id": h.seedTagged(3, "+90571", "coexistence")}
	r := h.do(call{method: "POST", path: "/api/v1/campaigns/preflight", token: token, body: map[string]any{"audience": aud, "template_name": "order_update", "template_language": "en"}})
	h.expect(r, 200, "")
	if r.data()["throughput_cap_mps"] != float64(20) {
		t.Fatalf("preflight: %s", r.raw)
	}
	r = h.do(call{method: "POST", path: "/api/v1/campaigns/forecast", token: token, body: map[string]any{"audience": aud, "template_name": "order_update", "template_language": "en"}})
	h.expect(r, 200, "")
	if c := r.data()["capacity"].(map[string]any); c["throughput_cap_mps"] != float64(20) || c["ceiling_mps"] != float64(20) {
		t.Fatalf("forecast: %s", r.raw)
	}
}

// Subscribing comes first: without it nothing Meta sends would arrive.
func TestCoexistenceSyncsWaitForTheSubscription(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.enableTechProvider()
	h.enableCoexistence()
	h.meta.FailOnce("POST", "subscribed_apps", 100, "temporarily unavailable")
	o := h.onboard(owner, coexBody(h.bizSignup(tpWABA1, tpPhone1), tpWABA1))
	wantOnboarding(t, o, "failed", "subscribe", "subscribe_failed")
	h.wantSyncs()
	// The switch goes off in between: what has not connected yet stops.
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"coexistence_enabled": false}}), 200, "")
	path := "/api/v1/channels/tech-provider/onboardings/" + o["id"].(string) + "/retry"
	h.expect(h.do(call{method: "POST", path: path, token: owner, body: map[string]any{}}), 403, "COEXISTENCE_DISABLED")
	h.enableCoexistence()
	wantOnboarding(t, h.retryOnboarding(owner, o["id"].(string), map[string]any{}), "completed", "done", "")
	h.wantSyncs(kindContacts, kindHistory)
}

// Messora's app joins the WABA as a whole: the other number of the account
// keeps every event it had.
func TestCoexistenceKeepsTheOtherNumbersSubscription(t *testing.T) {
	h := newHarness(t)
	token, account := h.tpConnect()
	h.enableCoexistence()
	h.meta.AddPhoneNumber(testWABA, whatsapp.PhoneNumber{ID: tpPhone2, DisplayPhoneNumber: "+90 555 2", VerifiedName: "Acme", Status: "CONNECTED",
		IsOnBizApp: ptrTo(true), PlatformType: "CLOUD_API"})
	body := coexBody(h.esSignup(testWABA, testPNID), testWABA)
	body["phone_number_id"] = tpPhone2
	o := h.onboard(token, body)
	wantOnboarding(t, o, "completed", "done", "")
	if o["account_id"] != account {
		t.Fatalf("another account: %v", o)
	}
	if got := h.meta.Subscribed(testWABA); !slices.Equal(got, []string{tpAppID}) || h.meta.Calls("DELETE", "subscribed_apps") != 0 {
		t.Fatalf("subscribed apps: %v", got)
	}
	if n := h.count(`SELECT count(*) FROM phone_numbers WHERE NOT coexistence AND throughput_cap_mps IS NULL AND phone_number_id = $1`, testPNID); n != 1 {
		t.Fatal("the other number became a coexistence number")
	}
	h.inbound2(tpAppSecret, testCustomer, "wamid.in1")
	if h.count(`SELECT count(*) FROM messages WHERE direction = 'inbound'`) != 1 {
		t.Fatal("the other number's message did not arrive")
	}
}

func TestFinishWithoutPhoneNumberID(t *testing.T) {
	t.Run("one number", func(t *testing.T) {
		h := newHarness(t)
		_, o := h.coexConnect()
		if o["phone_number_id"] != testPNID {
			t.Fatalf("number: %v", o["phone_number_id"])
		}
	})
	t.Run("several numbers", func(t *testing.T) {
		h := newHarness(t)
		owner, _ := h.setupOwner()
		h.enableTechProvider()
		h.enableCoexistence()
		h.bizSignup(tpWABA1, tpPhone1)
		o := h.onboard(owner, coexBody(h.bizSignup(tpWABA1, tpPhone2), tpWABA1))
		wantOnboarding(t, o, "failed", "exchange", "phone_ambiguous")
		if ex, _ := o["explanation"].(map[string]any); ex["key"] != "step_phone_ambiguous" || ex["what"] == "" || ex["fix"] == "" {
			t.Fatalf("explanation: %v", o["explanation"])
		}
		if _, ok := h.route(tpWABA1); ok || len(h.meta.SMBSyncs()) != 0 {
			t.Fatal("went on without knowing the number")
		}
	})
	t.Run("no number", func(t *testing.T) {
		h := newHarness(t)
		owner, _ := h.setupOwner()
		h.enableTechProvider()
		h.enableCoexistence()
		code, _ := h.meta.AddSignup(whatsapptest.Signup{AppID: tpAppID, WABA: tpWABA1, PhoneNumberID: tpPhone1})
		h.meta.RemovePhoneNumber(tpWABA1, tpPhone1)
		wantOnboarding(t, h.onboard(owner, coexBody(code, tpWABA1)), "failed", "exchange", "phone_not_in_waba")
	})
	t.Run("reconnect takes the stored number", func(t *testing.T) {
		h := newHarness(t)
		token, o := h.coexConnect()
		h.tpRemoved("")
		// The WABA has a second number by now.
		h.meta.AddPhoneNumber(testWABA, whatsapp.PhoneNumber{ID: tpPhone2, DisplayPhoneNumber: "+90 555 2", Status: "CONNECTED"})
		body := coexBody(h.bizSignup(testWABA, testPNID), testWABA)
		body["reconnect_account_id"] = o["account_id"]
		again := h.onboard(token, body)
		wantOnboarding(t, again, "completed", "done", "")
		if again["phone_number_id"] != testPNID || again["account_id"] != o["account_id"] {
			t.Fatalf("reconnect: %v", again)
		}
		// The number gave its data the first time.
		h.wantSyncs(kindContacts, kindHistory)
		if s := again["coexistence_sync"].(map[string]any); s["contacts"] != "requested" || s["history"] != "requested" {
			t.Fatalf("sync of the reconnect: %v", s)
		}
	})
	t.Run("reconnect of another number", func(t *testing.T) {
		h := newHarness(t)
		token, o := h.coexConnect()
		h.tpRemoved("")
		body := coexBody(h.bizSignup(tpWABA2, tpPhone2), tpWABA2)
		body["reconnect_account_id"] = o["account_id"]
		wantOnboarding(t, h.onboard(token, body), "failed", "exchange", "reconnect_other_number")
		if _, ok := h.route(tpWABA2); ok {
			t.Fatal("the other account was routed here")
		}
	})
}

// The ordinary signup of a number that is in the phone app does not
// register it either: that would take it out of the app.
func TestRegisterIsSkippedForBusinessAppNumbers(t *testing.T) {
	t.Run("unknown number Meta says is in the app", func(t *testing.T) {
		h := newHarness(t)
		owner, _ := h.setupOwner()
		h.enableTechProvider()
		code, _ := h.meta.AddSignup(whatsapptest.Signup{AppID: tpAppID, WABA: tpWABA1, PhoneNumberID: tpPhone1, OnBizApp: ptrTo(true), PlatformType: "CLOUD_API"})
		wantOnboarding(t, h.onboard(owner, map[string]any{"code": code, "waba_id": tpWABA1, "phone_number_id": tpPhone1}), "completed", "done", "")
		if h.meta.Calls("POST", "register") != 0 {
			t.Fatal("registered")
		}
		if h.count(`SELECT count(*) FROM phone_numbers WHERE coexistence AND throughput_cap_mps = 20`) != 1 {
			t.Fatal("not marked as a coexistence number")
		}
		h.wantSyncs() // nobody confirmed handing the history over
	})
	t.Run("stored flag, and Meta does not know", func(t *testing.T) {
		h := newHarness(t)
		token, o := h.coexConnect()
		h.tpRemoved("")
		h.meta.SetOnBizApp(testWABA, testPNID, nil, "NOT_APPLICABLE")
		h.meta.SetNumberStatus(testWABA, testPNID, "PENDING")
		wantOnboarding(t, h.onboard(token, map[string]any{"code": h.esSignup(testWABA, testPNID), "waba_id": testWABA, "phone_number_id": testPNID,
			"reconnect_account_id": o["account_id"]}), "completed", "done", "")
		if h.meta.Calls("POST", "register") != 0 {
			t.Fatal("registered")
		}
	})
	t.Run("an ordinary number is registered", func(t *testing.T) {
		h := newHarness(t)
		h.tpConnect()
		if h.meta.Calls("POST", "register") != 1 {
			t.Fatal("not registered")
		}
	})
}

// ── The syncs after the onboarding ─────────────────────────────────────────

// A refused request is repeated until Meta's 24 hours are over; the number
// works meanwhile, also with the switch turned off.
func TestCoexistenceSyncRetries(t *testing.T) {
	h := newHarness(t)
	h.meta.Outage("POST", "smb_app_data", 500, 131000)
	token, o := h.coexConnect()
	if n := h.meta.Calls("POST", "smb_app_data"); n != 1 {
		t.Fatalf("%d requests: history waits for the contacts", n)
	}
	if s := o["coexistence_sync"].(map[string]any); s["contacts"] != "pending" || s["history"] != "pending" {
		t.Fatalf("sync: %v", s)
	}
	h.wantChannel(token, "active", "")
	h.watchdog() // not again right away
	if n := h.meta.Calls("POST", "smb_app_data"); n != 1 {
		t.Fatalf("%d requests", n)
	}
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"coexistence_enabled": false}}), 200, "")
	h.later()
	h.watchdog()
	if n := h.meta.Calls("POST", "smb_app_data"); n != 2 {
		t.Fatalf("%d requests", n)
	}
	h.meta.EndOutage("POST", "smb_app_data")
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory)
	if h.syncNotices() != 0 {
		t.Fatal("told about a sync that worked")
	}
	if h.count(`SELECT count(*) FROM phone_numbers WHERE coexistence AND throughput_cap_mps = 20`) != 1 {
		t.Fatal("the number lost its mark with the switch")
	}
}

func TestCoexistenceSyncGivesUpAfterADay(t *testing.T) {
	h := newHarness(t)
	h.meta.Outage("POST", "smb_app_data", 500, 131000)
	token, _ := h.coexConnect()
	h.exec(`UPDATE meta_onboardings SET sync_until = now() - interval '1 minute'`)
	h.later()
	n := h.meta.Calls("POST", "smb_app_data")
	h.watchdog()
	h.watchdog()
	if h.meta.Calls("POST", "smb_app_data") != n {
		t.Fatal("asked after the window")
	}
	if h.syncNotices() != 1 {
		t.Fatalf("%d notices", h.syncNotices())
	}
	o := h.do(call{method: "GET", path: "/api/v1/channels/tech-provider", token: token}).data()["onboardings"].([]any)[0].(map[string]any)
	if s := o["coexistence_sync"].(map[string]any); s["contacts"] != "failed" || s["history"] != "failed" {
		t.Fatalf("sync: %v", s)
	}
	h.wantChannel(token, "active", "") // the number itself works
}

// Meta closes the window itself (2593108): no reason to keep asking.
func TestCoexistenceSyncWindowMissed(t *testing.T) {
	h := newHarness(t)
	h.meta.SetSMBSyncError(whatsapp.SMBSyncHistory, 2593108)
	_, o := h.coexConnect()
	if s := o["coexistence_sync"].(map[string]any); s["contacts"] != "requested" {
		t.Fatalf("sync: %v", s)
	}
	h.later()
	h.watchdog()
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory)
	if h.syncNotices() != 1 {
		t.Fatalf("%d notices", h.syncNotices())
	}
}

// The answer was lost but Meta took the request: the repeat is refused
// with 2593107, which says just that.
func TestCoexistenceSyncAnswerLost(t *testing.T) {
	h := newHarness(t)
	h.meta.DropSMBSyncAnswer(whatsapp.SMBSyncContacts)
	_, o := h.coexConnect()
	if s := o["coexistence_sync"].(map[string]any); s["contacts"] != "pending" {
		t.Fatalf("sync: %v", s)
	}
	if h.count(`SELECT count(*) FROM meta_onboardings WHERE contacts_sync_attempted_at IS NOT NULL AND contacts_sync_requested_at IS NULL`) != 1 {
		t.Fatal("the attempt is not stored")
	}
	h.later()
	h.watchdog()
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindContacts, kindHistory)
	if h.count(`SELECT count(*) FROM meta_onboardings WHERE contacts_sync_requested_at IS NOT NULL AND contacts_sync_request_id IS NULL
		AND history_sync_request_id IS NOT NULL`) != 1 || h.syncNotices() != 0 {
		t.Fatal("the lost answer was not settled")
	}
}

// A second signup of the same number: what was requested is never
// requested again.
func TestCoexistenceSecondRunNeverRepeatsASync(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.enableTechProvider()
	h.enableCoexistence()
	h.meta.SetSMBSyncError(whatsapp.SMBSyncHistory, 131000)
	o := h.onboard(owner, coexBody(h.bizSignup(tpWABA1, tpPhone1), tpWABA1))
	wantOnboarding(t, o, "completed", "done", "")
	h.wantSyncs(kindContacts, kindHistory)
	h.meta.SetSMBSyncError(whatsapp.SMBSyncHistory, 0)
	// A new onboarding of the same number asks only for what is missing.
	again := h.onboard(owner, coexBody(h.bizSignup(tpWABA1, tpPhone1), tpWABA1))
	wantOnboarding(t, again, "completed", "done", "")
	if again["id"] == o["id"] {
		t.Fatal("the same onboarding")
	}
	h.wantSyncs(kindContacts, kindHistory, kindHistory)
	// The first one does not ask for it again, and nobody is alarmed.
	h.exec(`UPDATE meta_onboardings SET sync_until = now() - interval '1 minute'`)
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory, kindHistory)
	if h.syncNotices() != 0 {
		t.Fatal("told about a sync that worked")
	}
}

// Meta does not know is_on_biz_app for some minutes: the watchdog asks
// until it does, and nothing is disconnected because of it.
func TestCoexistencePollsOnBizApp(t *testing.T) {
	h := newHarness(t)
	token, _ := h.setupOwner()
	h.enableTechProvider()
	h.enableCoexistence()
	code := h.bizSignup(testWABA, testPNID)
	h.meta.SetOnBizApp(testWABA, testPNID, ptrTo(false), "NOT_APPLICABLE")
	wantOnboarding(t, h.onboard(token, coexBody(code, testWABA)), "completed", "done", "")
	unknown := func() int {
		return h.count(`SELECT count(*) FROM phone_numbers WHERE is_on_biz_app IS NULL AND coexistence`)
	}
	h.watchdog()
	if unknown() != 1 {
		t.Fatal("an answer was made up")
	}
	h.wantChannel(token, "active", "")
	h.meta.SetOnBizApp(testWABA, testPNID, ptrTo(true), "CLOUD_API")
	h.watchdog()
	if unknown() != 0 || h.count(`SELECT count(*) FROM phone_numbers WHERE is_on_biz_app`) != 1 {
		t.Fatal("not read again")
	}
	h.wantChannel(token, "active", "")
}

// ── What Meta sends ────────────────────────────────────────────────────────

// Contacts, history and echoes arrive once. Until they are imported they
// are kept as they came, also when the processed webhooks are cleaned up.
func TestCoexistenceEventsAreKept(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	now := time.Now()
	bodies := [][]byte{
		whatsapptest.StateSync(testPNID),
		whatsapptest.HistoryChunk(testPNID, 0, 1, 10),
		whatsapptest.EchoMessage(testPNID, testCustomer, "wamid.echo1", "Telefondan yazdım", now),
	}
	for _, b := range bodies {
		if code := h.tpPost(tpAppSecret, whatsapptest.ForWABA(testWABA, b)); code != 200 {
			t.Fatalf("webhook: %d", code)
		}
	}
	// The same history again in another envelope.
	if code := h.tpPost(tpAppSecret, entries(t, whatsapptest.ForWABA(testWABA, bodies[1]), whatsapptest.ForWABA(testWABA, bodies[2]))); code != 200 {
		t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
	if n := h.count(`SELECT count(*) FROM webhook_events WHERE status <> 'processed'`); n != 0 {
		t.Fatalf("%d webhooks not processed", n)
	}
	h.exec(`DELETE FROM webhook_events`) // the retention
	rows, err := h.pool.Query(h.ctx(), `SELECT field, value FROM coexistence_events
		WHERE phone_number_id = $1 AND waba_id = $2 AND processed_at IS NULL ORDER BY id`, testPNID, testWABA)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var fields []string
	for rows.Next() {
		var f string
		var v json.RawMessage
		if err := rows.Scan(&f, &v); err != nil {
			t.Fatal(err)
		}
		fields = append(fields, f)
		if f == "smb_message_echoes" && !strings.Contains(string(v), "Telefondan yazdım") {
			t.Fatalf("echo: %s", v)
		}
	}
	if !slices.Equal(fields, []string{"smb_app_state_sync", "history", "smb_message_echoes"}) {
		t.Fatalf("kept: %v", fields)
	}
}

// The setup test says which webhook fields coexistence still needs.
func TestTechProviderTestChecksCoexistenceFields(t *testing.T) {
	h := newHarness(t)
	h.enableTechProvider()
	check := func(fields ...string) map[string]any {
		t.Helper()
		h.meta.SetAppSubscription(tpAppID, whatsapp.AppSubscription{Object: "whatsapp_business_account", CallbackURL: tpCallback, Active: true, Fields: fields})
		r := h.adminDo(call{method: "POST", path: "/meta/tech-provider/test"})
		h.expect(r, 200, "")
		if r.data()["ok"] != true {
			t.Fatalf("coexistence fields break the test: %s", r.raw)
		}
		for _, c := range r.data()["checks"].([]any) {
			if m := c.(map[string]any); m["key"] == "coexistence" {
				return m
			}
		}
		t.Fatalf("no coexistence check: %s", r.raw)
		return nil
	}
	c := check("messages", "history")
	if c["status"] != "warning" || c["code"] != "tp_coexistence_fields" ||
		c["params"].(map[string]any)["missing"] != "account_update, smb_app_state_sync, smb_message_echoes" {
		t.Fatalf("missing fields: %v", c)
	}
	if c = check("messages", "account_update", "history", "smb_app_state_sync", "smb_message_echoes"); c["status"] != "ok" {
		t.Fatalf("complete: %v", c)
	}
}
