//go:build integration

package app

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// Companies connect through Messora's Meta app. Connecting with a Meta app
// of their own is a switch of the platform admin, off by default: while it
// is off the API refuses every step of it, and an account connected that
// way before keeps working.
func TestOwnMetaAppSwitch(t *testing.T) {
	const code = "OWN_META_APP_DISABLED"
	h, owner := newHarness(t).betaTenant()
	accounts := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: owner}).list()
	if len(accounts) != 1 {
		t.Fatalf("accounts: %v", accounts)
	}
	path := "/api/v1/channels/accounts/" + accounts[0].(map[string]any)["id"].(string)
	set := func(on bool) {
		t.Helper()
		r := h.adminDo(call{method: "PATCH", path: "/meta/tech-provider", body: map[string]any{"own_app_enabled": on}})
		h.expect(r, 200, "")
		if r.data()["own_app_enabled"] != on {
			t.Fatalf("own_app_enabled: %v", r.data())
		}
	}
	connection := func() map[string]any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/channels/meta-connection", token: owner})
		h.expect(r, 200, "")
		return r.data()
	}
	const waba, token = "880011223344", "EAAG-second-company-token-00001" // gitleaks:allow (test fixture)
	h.meta.AddPhoneNumber(waba, whatsapp.PhoneNumber{ID: "880011223345", DisplayPhoneNumber: "+1 555-030-0000", VerifiedName: "Second", QualityRating: "GREEN"})
	h.meta.SetTokenInfo(token, whatsapptest.TokenInfo{AppID: betaAppID})
	connect := call{method: "POST", path: "/api/v1/channels/accounts", token: owner, body: map[string]any{
		"name": "Second", "waba_id": waba, "app_id": betaAppID, "app_secret": betaAppSecret, "access_token": token}}

	set(false)
	before := connection()
	if before["own_app_enabled"] != false {
		t.Fatalf("connection: %v", before)
	}
	for _, c := range []call{
		connect,
		{method: "PATCH", path: path, body: map[string]any{"access_token": token}},
		{method: "PATCH", path: path, body: map[string]any{"app_secret": betaAppSecret}},
		{method: "PATCH", path: path, body: map[string]any{"app_id": betaAppID, "name": "Renamed"}},
		{method: "POST", path: "/api/v1/channels/meta-connection/webhook-key", body: map[string]any{"grace_hours": 1}},
		{method: "POST", path: "/api/v1/channels/meta-connection/verify-token"},
	} {
		c.token = owner
		h.expect(h.do(c), 403, code)
	}
	if after := connection(); after["callback_url"] != before["callback_url"] || after["verify_token"] != before["verify_token"] {
		t.Fatal("a refused request changed the webhook set-up")
	}
	// The connected account keeps working and can be managed.
	h.expect(h.do(call{method: "PATCH", path: path, token: owner, body: map[string]any{"name": "Renamed"}}), 200, "")
	h.expect(h.do(call{method: "POST", path: path + "/sync", token: owner}), 200, "")
	h.expect(h.do(call{method: "POST", path: path + "/test", token: owner}), 200, "")
	h.expect(h.do(call{method: "PATCH", path: path, token: owner, body: map[string]any{"status": "disabled"}}), 200, "")
	h.expect(h.do(call{method: "PATCH", path: path, token: owner, body: map[string]any{"status": "active"}}), 200, "")

	// Switched on, the company connects by hand again.
	set(true)
	if connection()["own_app_enabled"] != true {
		t.Fatal("the connection does not show the switch")
	}
	h.expect(h.do(connect), 201, "")

	// The switch is off when nobody set it.
	if _, err := h.owner.Exec(h.ctx(), `UPDATE platform_settings SET value = value - 'own_app_enabled' WHERE key = 'tech_provider'`); err != nil {
		t.Fatal(err)
	}
	if h.svc.channels.OwnAppEnabled(h.ctx()) {
		t.Fatal("own apps are allowed by default")
	}
}
