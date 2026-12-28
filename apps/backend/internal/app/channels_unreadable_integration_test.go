//go:build integration

package app

import (
	"strings"
	"testing"
)

// A stored token that does not open (sealed with another key) is no server
// error: the account says that it has to be connected again, a send fails
// with the reason instead of being tried for ever, and a new token helps.
func TestUnreadableTokenNeedsReconnect(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	acc := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: owner}).list()[0].(map[string]any)
	path := "/api/v1/channels/accounts/" + acc["id"].(string)

	h.ownerExec(`UPDATE whatsapp_accounts SET access_token_enc = '\x01'::bytea || decode(repeat('ab', 60), 'hex') WHERE id = $1`, acc["id"])
	for _, action := range []string{"/sync", "/check", "/test"} {
		h.expect(h.do(call{method: "POST", path: path + action, token: owner}), 409, "channel_disconnected")
	}
	account := func() map[string]any {
		return h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: owner}).list()[0].(map[string]any)
	}
	if got := account(); got["status"] != "error" || !strings.Contains(got["last_error"].(string), "Connect the account again") {
		t.Fatalf("account: %v", got)
	}

	id := h.queueTemplate(owner, "+"+testCustomer)
	if err := h.deliver(id); err != nil {
		t.Fatal(err)
	}
	if m := h.message(owner, id); m["status"] != "failed" {
		t.Fatalf("message: %v", m)
	}

	h.expect(h.do(call{method: "PATCH", path: path, token: owner, body: map[string]any{"access_token": testToken}}), 200, "")
	h.expect(h.do(call{method: "POST", path: path + "/sync", token: owner}), 200, "")
	if got := account(); got["status"] != "active" {
		t.Fatalf("after a new token: %v", got)
	}
}
