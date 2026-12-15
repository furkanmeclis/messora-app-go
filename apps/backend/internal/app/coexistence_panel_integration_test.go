//go:build integration

package app

import (
	"fmt"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// What the panels need to say about numbers that stay in the WhatsApp
// Business app.

// platformOnboarding is one onboarding in the platform admin's detail.
func (h *harness) platformOnboarding(id string) map[string]any {
	h.t.Helper()
	r := h.adminDo(call{method: "GET", path: "/tech-provider/onboardings/" + id})
	h.expect(r, 200, "")
	return r.data()
}

// The platform admin is told, before marking an onboarding abandoned, that
// contacts and chats on their way are lost with it.
func TestPlatformAbandonSaysWhatItLoses(t *testing.T) {
	t.Run("syncs accepted", func(t *testing.T) {
		h := newHarness(t)
		token := h.coexReady()
		id := h.stopsAfterSyncs(token)["id"].(string)
		if o := h.platformOnboarding(id); o["cancel_loses_data"] != true {
			t.Fatalf("detail: %v", o)
		}
		r := h.adminDo(call{method: "POST", path: "/tech-provider/onboardings/" + id + "/abandon"})
		h.expect(r, 200, "")
		if r.data()["status"] != "cancelled" || r.data()["cancel_loses_data"] != false {
			t.Fatalf("abandoned: %s", r.raw)
		}
		// The warning is true: what Meta sends now is not kept.
		if n := h.historyChunk(testPNID, 1); n != 0 {
			t.Fatalf("%d events kept", n)
		}
	})
	t.Run("a signup in the place of one whose data is on its way", func(t *testing.T) {
		h := newHarness(t)
		token := h.coexReady()
		h.stopsAfterSyncs(token)
		o := h.onboard(token, coexBody("used-up-code", testWABA))
		wantOnboarding(t, o, "failed", "exchange", "code_invalid")
		if o := h.platformOnboarding(o["id"].(string)); o["cancel_loses_data"] != true {
			t.Fatalf("detail: %v", o)
		}
	})
	t.Run("nothing requested", func(t *testing.T) {
		h := newHarness(t)
		token := h.coexReady()
		h.meta.FailOnce("POST", "subscribed_apps", 100, "once")
		o := h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
		if o := h.platformOnboarding(o["id"].(string)); o["cancel_loses_data"] != false {
			t.Fatalf("detail: %v", o)
		}
	})
}

// numberSync is the state of the number's two transfers in the API.
func (h *harness) numberSync(token string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/channels/phone-numbers", token: token})
	h.expect(r, 200, "")
	st, _ := r.list()[0].(map[string]any)["coexistence_sync"].(map[string]any)
	return st
}

// The channel page shows where both transfers stand, also when there is no
// import to report on.
func TestPhoneNumberCoexistenceSync(t *testing.T) {
	want := func(t *testing.T, st map[string]any, contacts, history string) {
		t.Helper()
		if st["contacts"] != contacts || st["history"] != history {
			t.Fatalf("sync: %v, want %s %s", st, contacts, history)
		}
	}
	t.Run("requested", func(t *testing.T) {
		h := newHarness(t)
		token, _ := h.coexConnect()
		st := h.numberSync(token)
		want(t, st, "requested", "requested")
		// The panel stops waiting for the phone once this has passed.
		if until, err := time.Parse(time.RFC3339, fmt.Sprint(st["until"])); err != nil || until.Before(time.Now()) {
			t.Fatalf("until: %v", st["until"])
		}
		// A later signup that stops changes nothing about the connected number.
		h.meta.Outage("GET", "phone_numbers", 500, 2)
		h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
		h.meta.EndOutage("GET", "phone_numbers")
		want(t, h.numberSync(token), "requested", "requested")
	})
	t.Run("history failed", func(t *testing.T) {
		h := newHarness(t)
		h.meta.SetSMBSyncError(whatsapp.SMBSyncHistory, 2593108)
		token, _ := h.coexConnect()
		want(t, h.numberSync(token), "requested", "pending")
		h.later()
		h.watchdog()
		want(t, h.numberSync(token), "requested", "failed")
		if st := h.importState(token); st != nil {
			t.Fatalf("import: %v", st)
		}
	})
	t.Run("ordinary number", func(t *testing.T) {
		h := newHarness(t)
		token, _ := h.setupOwner()
		h.enableTechProvider()
		o := h.onboard(token, h.ordinaryBody(h.esSignup(testWABA, testPNID)))
		wantOnboarding(t, o, "completed", "done", "")
		if st := h.numberSync(token); st != nil {
			t.Fatalf("sync: %v", st)
		}
	})
}
