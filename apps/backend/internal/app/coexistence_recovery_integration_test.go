//go:build integration

package app

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// ── Helpers ────────────────────────────────────────────────────────────────

// coexReady is a workspace that may connect a coexistence number.
func (h *harness) coexReady() string {
	h.t.Helper()
	token, _ := h.setupOwner()
	h.enableTechProvider()
	h.enableCoexistence()
	return token
}

func (h *harness) coexOff() {
	h.t.Helper()
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"coexistence_enabled": false}}), 200, "")
}

// techProvider switches the connection method itself on or off.
func (h *harness) techProvider(on bool) {
	h.t.Helper()
	h.expect(h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"enabled": on}}), 200, "")
}

func (h *harness) ordinaryBody(code string) map[string]any {
	return map[string]any{"code": code, "waba_id": testWABA, "phone_number_id": testPNID}
}

func (h *harness) startOnboarding(token string, body map[string]any) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings", token: token, body: body})
}

// newest is the onboarding the panel lists first.
func (h *harness) newest(token string) map[string]any {
	h.t.Helper()
	return h.do(call{method: "GET", path: "/api/v1/channels/tech-provider", token: token}).data()["onboardings"].([]any)[0].(map[string]any)
}

func wantSyncState(t *testing.T, o map[string]any, contacts, history string) {
	t.Helper()
	s, _ := o["coexistence_sync"].(map[string]any)
	if s["contacts"] != contacts || s["history"] != history {
		t.Fatalf("syncs: %v, want %s %s", s, contacts, history)
	}
}

func wantExplained(t *testing.T, o map[string]any, key string) {
	t.Helper()
	if ex, _ := o["explanation"].(map[string]any); ex["key"] != key || ex["what"] == "" || ex["fix"] == "" {
		t.Fatalf("explanation: %v", o["explanation"])
	}
}

// stopsAtFinish is a coexistence onboarding whose last step fails, with the
// history refused.
func (h *harness) stopsAtFinish(token string) map[string]any {
	h.t.Helper()
	h.meta.SetSMBSyncError(whatsapp.SMBSyncHistory, 131000)
	o := h.stopsAfterSyncs(token)
	h.meta.SetSMBSyncError(whatsapp.SMBSyncHistory, 0)
	return o
}

// stopsAfterSyncs is a coexistence onboarding whose last step fails.
func (h *harness) stopsAfterSyncs(token string) map[string]any {
	h.t.Helper()
	code := h.bizSignup(testWABA, testPNID)
	h.meta.FailOnce("POST", "subscribed_apps", 100, "once")
	o := h.onboard(token, coexBody(code, testWABA))
	wantOnboarding(h.t, o, "failed", "subscribe", "subscribe_failed")
	h.meta.Outage("GET", "phone_numbers", 500, 2)
	o = h.retryOnboarding(token, o["id"].(string), map[string]any{})
	h.meta.EndOutage("GET", "phone_numbers")
	wantOnboarding(h.t, o, "failed", "finish", "finish_failed")
	h.wantSyncs(kindContacts, kindHistory)
	return o
}

// historyChunk is a piece of the number's chat history arriving from Meta;
// it returns how many events are kept.
func (h *harness) historyChunk(phone string, chunk int) int {
	h.t.Helper()
	if code := h.tpPost(tpAppSecret, whatsapptest.ForWABA(testWABA, whatsapptest.HistoryChunk(phone, 0, chunk, 10))); code != 200 {
		h.t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
	return h.count(`SELECT count(*) FROM coexistence_events`)
}

func (h *harness) cancelOnboarding(token string, o map[string]any) {
	h.t.Helper()
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/channels/tech-provider/onboardings/" + o["id"].(string), token: token}), 200, "")
}

// ── An onboarding that stops before its last step ──────────────────────────

// The process died in a sync step: the watchdog finishes the onboarding,
// but not one that is still running.
func TestCoexistenceKilledOnboardingIsFinished(t *testing.T) {
	for _, step := range []string{"sync_contacts", "sync_history"} {
		t.Run(step, func(t *testing.T) {
			h := newHarness(t)
			token := h.coexReady()
			code := h.bizSignup(testWABA, testPNID)
			h.meta.FailOnce("POST", "subscribed_apps", 100, "once")
			h.onboard(token, coexBody(code, testWABA))
			h.exec(`UPDATE meta_onboardings SET status = 'running', error_code = NULL, error_message = NULL, updated_at = now(), step = $1`, step)
			h.watchdog()
			h.wantSyncs() // its request may still be working on it
			h.exec(`UPDATE meta_onboardings SET updated_at = now() - interval '3 minutes'`)
			h.watchdog()
			h.later()
			h.watchdog()
			h.wantSyncs(kindContacts, kindHistory)
			wantOnboarding(t, h.newest(token), "completed", "done", "")
			h.wantChannel(token, "active", "")
		})
	}
}

// Meta is so slow that the time for the run is over: the onboarding is
// failed, not left running, and the sync is requested later.
func TestCoexistenceSlowMetaIsRecorded(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	code := h.bizSignup(testWABA, testPNID)
	h.svc.channels.SetOnboardingTimeout(4 * time.Second)
	h.meta.Delay("POST", "smb_app_data", time.Minute)
	h.startOnboarding(token, coexBody(code, testWABA))
	o := h.newest(token)
	if o["status"] != "failed" || o["error_code"] != "finish_failed" {
		t.Fatalf("after the time was over: %v", o)
	}
	wantSyncState(t, o, "pending", "pending")
	h.meta.Delay("POST", "smb_app_data", 0)
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory)
}

// The history was refused and then the last step failed: the syncs do not
// wait for a person to press Retry.
func TestCoexistenceFailedOnboardingKeepsItsSyncs(t *testing.T) {
	t.Run("requested", func(t *testing.T) {
		h := newHarness(t)
		token := h.coexReady()
		o := h.stopsAtFinish(token)
		h.later()
		h.watchdog()
		h.wantSyncs(kindContacts, kindHistory, kindHistory)
		wantSyncState(t, h.newest(token), "requested", "requested")
		wantOnboarding(t, h.retryOnboarding(token, o["id"].(string), map[string]any{}), "completed", "done", "")
		h.wantSyncs(kindContacts, kindHistory, kindHistory)
	})
	t.Run("too late", func(t *testing.T) {
		h := newHarness(t)
		token := h.coexReady()
		h.stopsAtFinish(token)
		h.exec(`UPDATE meta_onboardings SET sync_until = now() - interval '1 minute'`)
		h.later()
		h.watchdog()
		h.watchdog()
		if n := h.syncNotices(); n != 1 {
			t.Fatalf("%d notices", n)
		}
		wantSyncState(t, h.newest(token), "requested", "failed")
	})
	t.Run("cancelled", func(t *testing.T) {
		h := newHarness(t)
		token := h.coexReady()
		o := h.stopsAtFinish(token)
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/channels/tech-provider/onboardings/" + o["id"].(string), token: token}), 200, "")
		h.later()
		h.watchdog()
		h.wantSyncs(kindContacts, kindHistory) // the person ended it
	})
}

// A newer signup that got nowhere does not hide the connected number.
func TestCoexistenceUnfinishedSignupHidesNothing(t *testing.T) {
	h := newHarness(t)
	h.meta.Outage("POST", "smb_app_data", 500, 131000)
	token, _ := h.coexConnect()
	body := coexBody("used-up-code", testWABA)
	body["phone_number_id"] = testPNID
	wantOnboarding(t, h.onboard(token, body), "failed", "exchange", "code_invalid")
	h.meta.EndOutage("POST", "smb_app_data")
	h.later()
	h.watchdog()
	if got := h.syncKinds(); len(got) != 2 {
		t.Fatalf("sync requests: %v", got)
	}
}

// ── Numbers of the phone app in an ordinary signup ─────────────────────────

func TestOrdinarySignupOfAPhoneAppNumberIsRefused(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.enableTechProvider()
	for _, said := range []bool{false, true} {
		body := h.ordinaryBody(h.bizSignup(testWABA, testPNID))
		if said {
			body["coexistence"] = false // not only left out
		}
		o := h.onboard(owner, body)
		wantOnboarding(t, o, "failed", "exchange", "coexistence_required")
		wantExplained(t, o, "step_coexistence_required")
	}
	if _, ok := h.route(testWABA); ok || h.count(`SELECT count(*) FROM whatsapp_accounts`) != 0 || h.meta.Calls("POST", "register") != 0 || len(h.meta.Subscribed(testWABA)) != 0 {
		t.Fatal("connected or registered")
	}
	// The right way works from here, and leaves nothing behind.
	h.enableCoexistence()
	wantOnboarding(t, h.onboard(owner, coexBody(h.bizSignup(testWABA, testPNID), testWABA)), "completed", "done", "")
}

// Without a fresh answer about the number nothing is registered: it could
// be in somebody's phone.
func TestRegisterNeedsAFreshAnswer(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.enableTechProvider()
	h.meta.Outage("GET", "", 500, 2)
	o := h.onboard(owner, h.ordinaryBody(h.esSignup(testWABA, testPNID)))
	if h.meta.Calls("POST", "register") != 0 {
		t.Fatal("registered without knowing where the number is used")
	}
	wantOnboarding(t, o, "failed", "register", "number_check_failed")
	wantExplained(t, o, "step_number_check_failed")
	h.meta.EndOutage("GET", "")
	wantOnboarding(t, h.retryOnboarding(owner, o["id"].(string), map[string]any{}), "completed", "done", "")
	if h.meta.Calls("POST", "register") != 1 {
		t.Fatal("not registered by the retry")
	}
}

// A number Messora connected with the phone app, connected the ordinary way.
func TestNumberThatLeftThePhoneApp(t *testing.T) {
	leaves := func(t *testing.T, on *bool, platform string) (*harness, string, map[string]any) {
		h := newHarness(t)
		token, _ := h.coexConnect()
		h.tpRemoved("")
		code := h.esSignup(testWABA, testPNID)
		h.meta.SetOnBizApp(testWABA, testPNID, on, platform)
		return h, token, h.onboard(token, h.ordinaryBody(code))
	}
	ordinary := func(h *harness) {
		h.t.Helper()
		if h.meta.Calls("POST", "register") != 1 {
			h.t.Fatal("not registered")
		}
		if h.count(`SELECT count(*) FROM phone_numbers WHERE NOT coexistence AND throughput_cap_mps IS NULL`) != 1 {
			h.t.Fatal("still a coexistence number")
		}
	}
	t.Run("Meta says so", func(t *testing.T) {
		h, _, o := leaves(t, ptrTo(false), "CLOUD_API")
		wantOnboarding(t, o, "completed", "done", "")
		ordinary(h)
	})
	t.Run("still there", func(t *testing.T) {
		h, _, o := leaves(t, ptrTo(true), "CLOUD_API")
		wantOnboarding(t, o, "failed", "exchange", "coexistence_required")
		if h.meta.Calls("POST", "register") != 0 {
			t.Fatal("registered")
		}
	})
	for name, on := range map[string]*bool{"Meta does not know": nil, "a false that means nothing": ptrTo(false)} {
		t.Run(name, func(t *testing.T) {
			h, token, o := leaves(t, on, "NOT_APPLICABLE")
			wantOnboarding(t, o, "failed", "exchange", "left_app_unconfirmed")
			wantExplained(t, o, "step_left_app_unconfirmed")
			id := o["id"].(string)
			wantOnboarding(t, h.retryOnboarding(token, id, map[string]any{}), "failed", "exchange", "left_app_unconfirmed")
			if h.meta.Calls("POST", "register") != 0 {
				t.Fatal("registered without the confirmation")
			}
			wantOnboarding(t, h.retryOnboarding(token, id, map[string]any{"left_app_confirmed": true}), "completed", "done", "")
			ordinary(h)
			if h.count(`SELECT count(*) FROM meta_onboardings o JOIN users u ON u.id = o.left_app_confirmed_by
				WHERE o.left_app_confirmed_at > now() - interval '1 minute'`) != 1 {
				t.Fatal("who confirmed, and when, is not stored")
			}
		})
	}
	t.Run("confirmed, but Meta has it in the app", func(t *testing.T) {
		h, token, o := leaves(t, nil, "NOT_APPLICABLE")
		h.meta.SetOnBizApp(testWABA, testPNID, ptrTo(true), "CLOUD_API")
		wantOnboarding(t, h.retryOnboarding(token, o["id"].(string), map[string]any{"left_app_confirmed": true}), "failed", "exchange", "coexistence_required")
	})
}

// ── Connecting a coexistence number again ──────────────────────────────────

// With the switch off a number that already is a coexistence number may be
// connected again, and nothing else.
func TestCoexistenceReconnectWithTheSwitchOff(t *testing.T) {
	h := newHarness(t)
	token, first := h.coexConnect()
	h.tpRemoved("")
	h.coexOff()
	body := func(code, waba string) map[string]any {
		b := coexBody(code, waba)
		b["reconnect_account_id"] = first["account_id"]
		return b
	}
	b := body(h.bizSignup(testWABA, testPNID), testWABA)
	b["kvkk_confirmed"] = false
	h.expect(h.startOnboarding(token, b), 422, "VALIDATION_ERROR")
	// The id of the account proves nothing: another number is refused.
	b = body(h.bizSignup(tpWABA2, tpPhone2), tpWABA2)
	b["phone_number_id"] = testPNID // a lie
	wantOnboarding(t, h.onboard(token, b), "failed", "exchange", "phone_not_in_waba")
	// The same WABA has another number in the app by now.
	code := h.bizSignup(testWABA, tpPhone1)
	b = body(code, testWABA)
	b["phone_number_id"] = tpPhone1
	if r := h.startOnboarding(token, b); r.status == 200 && r.data()["status"] == "completed" {
		t.Fatal("another number went through")
	}
	h.meta.RemovePhoneNumber(testWABA, tpPhone1)
	// Failing after the exchange, it can be retried with the switch off.
	h.meta.FailOnce("POST", "subscribed_apps", 100, "once")
	o := h.onboard(token, body(h.bizSignup(testWABA, testPNID), testWABA))
	wantOnboarding(t, o, "failed", "subscribe", "subscribe_failed")
	o = h.retryOnboarding(token, o["id"].(string), map[string]any{})
	wantOnboarding(t, o, "completed", "done", "")
	if o["account_id"] != first["account_id"] {
		t.Fatalf("another account: %v", o)
	}
	// Contacts and history came the first time; that is what it says.
	wantSyncState(t, o, "transferred_earlier", "transferred_earlier")
	h.wantSyncs(kindContacts, kindHistory)
	// Without the account it is a new connection.
	h.expect(h.startOnboarding(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA)), 403, "COEXISTENCE_DISABLED")
}

// A number of an account that has none in the phone app gets nothing from
// naming the account.
func TestCoexistenceSwitchOffNeedsACoexistenceAccount(t *testing.T) {
	h := newHarness(t)
	token, account := h.tpConnect()
	b := coexBody(h.bizSignup(testWABA, testPNID), testWABA)
	b["reconnect_account_id"] = account
	h.expect(h.startOnboarding(token, b), 403, "COEXISTENCE_DISABLED")
}

// The account has a coexistence number, but the popup returned its ordinary
// one without naming it: only the exchange finds that out.
func TestCoexistenceSwitchOffChecksTheFoundNumber(t *testing.T) {
	h := newHarness(t)
	token, first := h.coexConnect()
	h.exec(`INSERT INTO phone_numbers (tenant_id, account_id, phone_number_id, display_phone_number)
		SELECT tenant_id, account_id, $1, '+90 555 1' FROM phone_numbers WHERE phone_number_id = $2`, tpPhone1, testPNID)
	h.coexOff()
	h.meta.RemovePhoneNumber(testWABA, testPNID)
	b := coexBody(h.bizSignup(testWABA, tpPhone1), testWABA)
	b["reconnect_account_id"] = first["account_id"]
	o := h.onboard(token, b)
	wantOnboarding(t, o, "failed", "exchange", "coexistence_disabled")
	wantExplained(t, o, "step_coexistence_disabled")
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/tech-provider/onboardings/" + o["id"].(string) + "/retry", token: token, body: map[string]any{}}), 403, "COEXISTENCE_DISABLED")
}

// A second signup is a new one: its confirmation, number and account count,
// and what the first one could not request is not forgotten.
func TestCoexistenceNewSignupReplacesTheUnfinishedOne(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	h.stopsAtFinish(token)
	h.exec(`UPDATE meta_onboardings SET kvkk_confirmed_at = now() - interval '5 hours', sync_until = now() + interval '1 hour'`)
	body := coexBody("used-up-code", testWABA)
	wantOnboarding(t, h.onboard(token, body), "failed", "exchange", "code_invalid")
	if n := h.count(`SELECT count(*) FROM meta_onboardings WHERE status = 'failed' AND kvkk_confirmed_at > now() - interval '1 minute'
		AND sync_until > now() + interval '23 hours'`); n != 1 {
		t.Fatal("the new confirmation is not stored")
	}
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory, kindHistory) // of the first signup
	// A third one names another number of the account.
	body = coexBody(h.bizSignup(testWABA, tpPhone1), testWABA)
	body["phone_number_id"] = tpPhone1
	o := h.onboard(token, body)
	wantOnboarding(t, o, "completed", "done", "")
	if o["phone_number_id"] != tpPhone1 {
		t.Fatalf("number: %v", o["phone_number_id"])
	}
	wantSyncState(t, o, "requested", "requested")
	h.wantSyncs(kindContacts, kindHistory, kindHistory, kindContacts, kindHistory)
}

// An ordinary signup chosen by mistake ends in coexistence_required. The
// unfinished coexistence one it replaced still gets its syncs, and what they
// bring is kept, until a person cancels.
func TestOrdinarySignupDoesNotLoseOpenSyncs(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	h.stopsAtFinish(token)
	o := h.onboard(token, h.ordinaryBody(h.bizSignup(testWABA, testPNID)))
	wantOnboarding(t, o, "failed", "exchange", "coexistence_required")
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory, kindHistory)
	if n := h.historyChunk(testPNID, 1); n != 1 {
		t.Fatalf("%d events kept", n)
	}
	h.cancelOnboarding(token, o)
	if n := h.historyChunk(testPNID, 2); n != 1 {
		t.Fatalf("%d events kept after the person ended it", n)
	}
	if h.count(`SELECT count(*) FROM meta_onboardings WHERE business_token_enc IS NOT NULL`) != 0 {
		t.Fatal("a token is left")
	}
	if got := h.meta.Subscribed(testWABA); len(got) != 0 {
		t.Fatalf("Meta still sends the chats to %v", got)
	}
}

// Both syncs were accepted, so Meta sends the data once. Whatever signups
// follow, and wherever they stop, the number's events keep arriving until
// one is completed.
func TestOrdinarySignupBetweenTwoCoexistenceOnes(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	account := h.stopsAfterSyncs(token)["account_id"]
	keeps := func(chunk int) {
		t.Helper()
		if n := h.historyChunk(testPNID, chunk); n != chunk {
			t.Fatalf("%d events kept, want %d", n, chunk)
		}
		if got := h.meta.Subscribed(testWABA); len(got) != 1 || h.meta.Calls("DELETE", "subscribed_apps") != 0 {
			t.Fatalf("subscribed apps: %v", got)
		}
		if h.count(`SELECT count(*) FROM whatsapp_accounts WHERE id = $1`, account) != 1 {
			t.Fatal("the account is gone")
		}
	}
	losesOnCancel := func() {
		t.Helper()
		if o := h.newest(token); o["cancel_loses_data"] != true {
			t.Fatalf("no warning that cancelling loses the data: %v", o)
		}
	}
	keeps(1)
	losesOnCancel()
	wantOnboarding(t, h.onboard(token, h.ordinaryBody(h.bizSignup(testWABA, testPNID))), "failed", "exchange", "coexistence_required")
	keeps(2)
	losesOnCancel()
	// The third signup stops at its first step.
	o := h.onboard(token, coexBody("used-up-code", testWABA))
	wantOnboarding(t, o, "failed", "exchange", "code_invalid")
	if o["cancel_loses_data"] != true {
		t.Fatalf("the answer has no warning: %v", o)
	}
	keeps(3)
	losesOnCancel()
	if h.count(`SELECT count(*) FROM meta_onboardings WHERE NOT coexistence AND business_token_enc IS NOT NULL`) != 0 {
		t.Fatal("the mistaken signup's token is left")
	}
	// An ordinary signup of another number does not end them either.
	wantOnboarding(t, h.onboard(token, h.ordinaryBody(h.bizSignup(testWABA, testPNID))), "failed", "exchange", "coexistence_required")
	other := h.ordinaryBody("used-up-code")
	other["phone_number_id"] = tpPhone1
	wantOnboarding(t, h.onboard(token, other), "failed", "exchange", "code_invalid")
	keeps(4)

	o = h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
	wantOnboarding(t, o, "completed", "done", "")
	if o["account_id"] != account || o["cancel_loses_data"] != false {
		t.Fatalf("completed: %v", o)
	}
	wantSyncState(t, o, "transferred_earlier", "transferred_earlier")
	h.wantSyncs(kindContacts, kindHistory)
	keeps(5)
	if h.count(`SELECT count(*) FROM meta_onboardings WHERE status = 'cancelled' AND (business_token_enc IS NOT NULL OR sync_until IS NOT NULL)`) != 0 {
		t.Fatal("a replaced signup is left open")
	}
}

// A signup of another number takes the place of one whose syncs were both
// accepted. The replaced one gives up its token as soon as no cancelling
// needs it, keeps the events of its number arriving while Meta may send
// them, and then ends by itself.
func TestReplacedOnboardingEnds(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	h.stopsAfterSyncs(token)
	tokens := func() int {
		return h.count(`SELECT count(*) FROM meta_onboardings WHERE status = 'cancelled' AND business_token_enc IS NOT NULL`)
	}
	// Unfinished, and without a token of its own: a person who cancels it
	// needs the replaced one's.
	body := coexBody("used-up-code", testWABA)
	body["phone_number_id"] = tpPhone1
	o := h.onboard(token, body)
	wantOnboarding(t, o, "failed", "exchange", "code_invalid")
	h.watchdog()
	if tokens() != 1 {
		t.Fatal("the token that cancelling needs is gone")
	}
	body = coexBody(h.bizSignup(testWABA, tpPhone1), testWABA)
	body["phone_number_id"] = tpPhone1
	wantOnboarding(t, h.onboard(token, body), "completed", "done", "")
	h.watchdog()
	if n := tokens(); n != 0 {
		t.Fatalf("%d tokens of replaced signups are left", n)
	}
	if n := h.historyChunk(testPNID, 1); n != 1 {
		t.Fatalf("%d events kept, want the replaced number's", n)
	}
	h.exec(`UPDATE meta_onboardings SET created_at = now() - interval '7 days' WHERE status = 'cancelled'`)
	h.watchdog()
	if n := h.historyChunk(testPNID, 2); n != 2 {
		t.Fatalf("%d events kept after a week", n)
	}
	h.exec(`UPDATE meta_onboardings SET created_at = now() - interval '8 days 1 minute' WHERE status = 'cancelled'`)
	h.techProvider(false) // the clean-up does not depend on it
	h.watchdog()
	h.techProvider(true)
	if n := h.historyChunk(testPNID, 3); n != 2 {
		t.Fatalf("%d events kept after its end", n)
	}
	o = h.onboard(token, coexBody("used-up-code-2", testWABA))
	if o["status"] != "failed" || o["cancel_loses_data"] != false {
		t.Fatalf("a warning about data that arrived long ago: %v", o)
	}
}

// Cancelling while the replaced signup is still open ends the subscription
// with its token, also after the watchdog cleaned up.
func TestCancelAfterTheCleanUp(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	h.stopsAfterSyncs(token)
	o := h.onboard(token, coexBody("used-up-code", testWABA))
	wantOnboarding(t, o, "failed", "exchange", "code_invalid")
	h.watchdog()
	h.cancelOnboarding(token, o)
	if got := h.meta.Subscribed(testWABA); len(got) != 0 {
		t.Fatalf("Meta still sends the chats to %v", got)
	}
}

// The warning is only for data that cancelling really loses.
func TestCancelLosesNothing(t *testing.T) {
	t.Run("syncs not requested", func(t *testing.T) {
		h := newHarness(t)
		token := h.coexReady()
		h.meta.FailOnce("POST", "subscribed_apps", 100, "once")
		if o := h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA)); o["status"] != "failed" || o["cancel_loses_data"] != false {
			t.Fatalf("onboarding: %v", o)
		}
	})
	t.Run("number already connected", func(t *testing.T) {
		h := newHarness(t)
		token, _ := h.coexConnect()
		h.meta.Outage("GET", "phone_numbers", 500, 2)
		o := h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
		h.meta.EndOutage("GET", "phone_numbers")
		if o["status"] != "failed" || o["cancel_loses_data"] != false {
			t.Fatalf("onboarding: %v", o)
		}
		h.cancelOnboarding(token, o)
		if n := h.historyChunk(testPNID, 1); n != 1 {
			t.Fatalf("%d events kept", n)
		}
	})
}

// A person cancels a signup that has no token of its own: Meta is told with
// the one of the signup it replaced.
func TestCancelEndsWhatTheReplacedSignupSubscribed(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	h.stopsAfterSyncs(token)
	o := h.onboard(token, coexBody("used-up-code", testWABA))
	wantOnboarding(t, o, "failed", "exchange", "code_invalid")
	h.cancelOnboarding(token, o)
	if got := h.meta.Subscribed(testWABA); len(got) != 0 {
		t.Fatalf("Meta still sends the chats to %v", got)
	}
	if n := h.historyChunk(testPNID, 1); n != 0 {
		t.Fatalf("%d events kept", n)
	}
}

// A new code for an onboarding is about the number it already knows, also
// when the WABA has several in the phone app.
func TestCoexistenceRetryKeepsTheNumber(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	h.bizSignup(testWABA, testPNID)
	body := coexBody(h.bizSignup(testWABA, tpPhone1), testWABA)
	body["phone_number_id"] = tpPhone1
	h.meta.FailOnce("POST", "subscribed_apps", 100, "once")
	o := h.onboard(token, body)
	wantOnboarding(t, o, "failed", "subscribe", "subscribe_failed")
	o = h.retryOnboarding(token, o["id"].(string), map[string]any{"code": h.esSignup(testWABA, testPNID), "kvkk_confirmed": true})
	wantOnboarding(t, o, "completed", "done", "")
	if o["phone_number_id"] != tpPhone1 {
		t.Fatalf("number: %v", o["phone_number_id"])
	}
}

// A replaced signup that never learned its number leaves no token behind.
func TestCoexistenceForgetsSignupsWithoutANumber(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	h.meta.Outage("GET", "phone_numbers", 500, 2)
	o := h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
	h.meta.EndOutage("GET", "phone_numbers")
	if o["status"] != "failed" || o["phone_number_id"] != "" || h.count(`SELECT count(*) FROM meta_onboardings WHERE business_token_enc IS NOT NULL`) != 1 {
		t.Fatalf("onboarding: %v", o)
	}
	wantOnboarding(t, h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA)), "completed", "done", "")
	if h.count(`SELECT count(*) FROM meta_onboardings WHERE status = 'cancelled' AND business_token_enc IS NOT NULL`) != 0 {
		t.Fatal("a token is left")
	}
}

// The process died in the last step, with both syncs accepted.
func TestCoexistenceKilledInTheLastStep(t *testing.T) {
	h := newHarness(t)
	token := h.coexReady()
	h.stopsAfterSyncs(token)
	h.exec(`UPDATE meta_onboardings SET status = 'running', error_code = NULL, error_message = NULL, updated_at = now()`)
	h.watchdog()
	wantOnboarding(t, h.newest(token), "running", "finish", "")
	h.exec(`UPDATE meta_onboardings SET updated_at = now() - interval '3 minutes'`)
	h.watchdog()
	wantOnboarding(t, h.newest(token), "completed", "done", "")
	h.wantSyncs(kindContacts, kindHistory)
	h.wantChannel(token, "active", "")
}

// The notice about a missed sync says that messages work only when the
// number is connected.
func TestCoexistenceNoticeOfANumberThatIsNotConnected(t *testing.T) {
	h := newHarness(t)
	h.stopsAtFinish(h.coexReady())
	h.exec(`UPDATE meta_onboardings SET sync_until = now() - interval '1 minute'`)
	h.watchdog()
	if h.syncNotices() != 1 {
		t.Fatal("not told")
	}
	if h.count(`SELECT count(*) FROM notifications WHERE kind = 'channel.sync_failed' AND (body ILIKE '%Messaging works%' OR body ILIKE '%Mesajlaşma çalışıyor%')`) != 0 {
		t.Fatal("the notice says that messaging works")
	}
}

// ── What Meta answers ──────────────────────────────────────────────────────

// "Already requested" without an attempt of Messora's: somebody else took
// the data, and the panel must not say it is coming.
func TestCoexistenceSyncUsedElsewhere(t *testing.T) {
	h := newHarness(t)
	h.meta.SetSMBSyncError(whatsapp.SMBSyncContacts, 2593107)
	h.meta.SetSMBSyncError(whatsapp.SMBSyncHistory, 2593107)
	token, o := h.coexConnect()
	wantSyncState(t, o, "requested_elsewhere", "requested_elsewhere")
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory)
	if h.syncNotices() != 0 {
		t.Fatal("a notice about a sync Messora never had")
	}
	// After the number was removed from the app and added again, Meta takes
	// the requests.
	h.meta.SetSMBSyncError(whatsapp.SMBSyncContacts, 0)
	h.meta.SetSMBSyncError(whatsapp.SMBSyncHistory, 0)
	again := h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
	wantOnboarding(t, again, "completed", "done", "")
	wantSyncState(t, again, "requested", "requested")
}

// The contacts keep failing: in the last hours the history is asked for
// anyway, before Meta's day is over.
func TestCoexistenceHistoryDoesNotWaitForever(t *testing.T) {
	h := newHarness(t)
	h.meta.SetSMBSyncError(whatsapp.SMBSyncContacts, 131000)
	token, _ := h.coexConnect()
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindContacts)
	h.exec(`UPDATE meta_onboardings SET sync_until = now() + interval '2 hours'`)
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindContacts, kindContacts, kindHistory)
	h.exec(`UPDATE meta_onboardings SET sync_until = now() - interval '1 minute'`)
	h.later()
	h.watchdog()
	wantSyncState(t, h.newest(token), "failed", "requested")
	if h.syncNotices() != 1 {
		t.Fatal("not told about the contacts")
	}
	if h.count(`SELECT count(*) FROM notifications WHERE kind = 'channel.sync_failed' AND (title || body) ILIKE '%geçmişi%'`) != 0 {
		t.Fatal("the notice names the history, which was requested")
	}
}

// ── What is kept ───────────────────────────────────────────────────────────

func TestCoexistenceEventsOfOtherNumbersAreNotKept(t *testing.T) {
	t.Run("ordinary number", func(t *testing.T) {
		h := newHarness(t)
		h.tpConnect()
		if n := h.historyChunk(testPNID, 1); n != 0 {
			t.Fatalf("%d events of a number that is not in the phone app", n)
		}
	})
	t.Run("onboarding not finished", func(t *testing.T) {
		h := newHarness(t)
		h.stopsAtFinish(h.coexReady())
		if n := h.historyChunk(testPNID, 1); n != 1 {
			t.Fatalf("%d events", n)
		}
	})
	t.Run("another number of the WABA", func(t *testing.T) {
		h := newHarness(t)
		h.stopsAtFinish(h.coexReady())
		if n := h.historyChunk(tpPhone2, 1); n != 0 {
			t.Fatalf("%d events of a number that is not being connected", n)
		}
		if n := h.historyChunk(testPNID, 2); n != 1 {
			t.Fatalf("%d events", n)
		}
	})
}

// Another number of the WABA that is in the phone app too has Meta's fixed
// limit, though it is not connected with coexistence.
func TestOtherPhoneAppNumberHasTheLimitToo(t *testing.T) {
	h := newHarness(t)
	h.meta.AddTemplate(testWABA, whatsapp.TemplateInfo{ID: "777", Name: "order_update", Language: "en", Category: "UTILITY", Status: "APPROVED",
		Components: []byte(`[{"type":"BODY","text":"Your order shipped."}]`)})
	token, _ := h.tpConnect()
	h.enableCoexistence()
	h.meta.AddPhoneNumber(testWABA, whatsapp.PhoneNumber{ID: tpPhone2, DisplayPhoneNumber: "+90 555 2", VerifiedName: "Acme", Status: "CONNECTED",
		IsOnBizApp: ptrTo(true), PlatformType: "CLOUD_API"})
	h.meta.AddPhoneNumber(testWABA, whatsapp.PhoneNumber{ID: tpPhone1, DisplayPhoneNumber: "+90 555 1", VerifiedName: "Acme", Status: "CONNECTED",
		IsOnBizApp: ptrTo(true), PlatformType: "CLOUD_API"})
	body := coexBody(h.esSignup(testWABA, testPNID), testWABA)
	body["phone_number_id"] = tpPhone2
	o := h.onboard(token, body)
	wantOnboarding(t, o, "completed", "done", "")
	h.waitTemplates(o["account_id"].(string))
	var id string
	for _, v := range h.do(call{method: "GET", path: "/api/v1/channels/phone-numbers", token: token}).list() {
		n := v.(map[string]any)
		switch n["phone_number_id"] {
		case tpPhone1:
			id = n["id"].(string)
			if n["coexistence"] != false || n["is_on_biz_app"] != true || n["throughput_cap_mps"] != float64(20) {
				t.Fatalf("number: %v", n)
			}
		case testPNID:
			if n["throughput_cap_mps"] != nil {
				t.Fatalf("an ordinary number is limited: %v", n)
			}
		}
	}
	in := map[string]any{"audience": map[string]any{"tag_id": h.seedTagged(3, "+90571", "limit")}, "phone_number_id": id,
		"template_name": "order_update", "template_language": "en"}
	r := h.do(call{method: "POST", path: "/api/v1/campaigns/preflight", token: token, body: in})
	h.expect(r, 200, "")
	if r.data()["throughput_cap_mps"] != float64(20) {
		t.Fatalf("preflight: %s", r.raw)
	}
	r = h.do(call{method: "POST", path: "/api/v1/campaigns/forecast", token: token, body: in})
	h.expect(r, 200, "")
	if c := r.data()["capacity"].(map[string]any); c["throughput_cap_mps"] != float64(20) || c["ceiling_mps"] != float64(20) {
		t.Fatalf("forecast: %s", r.raw)
	}
}

// PostgreSQL's jsonb has no NUL and no half surrogate pair, and people's
// chats have both. Meta sends a chunk once.
func TestCoexistenceEventsWithUnstorableText(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	body := whatsapptest.ForWABA(testWABA, whatsapptest.EchoMessage(testPNID, testCustomer, "wamid.echo1", "PLACEHOLDER", time.Now()))
	raw := bytes.ReplaceAll(body, []byte("PLACEHOLDER"), []byte(`a\u0000b \ud83d \ude00 \ud83d\ude00 c:\\u0000 \ud83dx \u00fc`+"\xff"))
	if code := h.tpPost(tpAppSecret, raw); code != 200 {
		t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
	var v json.RawMessage
	var text string
	if err := h.pool.QueryRow(h.ctx(), `SELECT payload, body FROM messages WHERE wamid = 'wamid.echo1'`).Scan(&v, &text); err != nil {
		t.Fatal(err)
	}
	if text != "ab   😀 c:\\u0000 x ü\uFFFD" {
		t.Fatalf("body: %q", text)
	}
	if want, _ := json.Marshal("ab   😀 c:\\u0000 x ü\uFFFD"); !strings.Contains(string(v), string(want)) {
		t.Fatalf("stored: %s", v)
	}
	if n := h.count(`SELECT count(*) FROM webhook_events WHERE status = 'processed'`); n != 1 {
		t.Fatalf("%d processed", n)
	}
}
