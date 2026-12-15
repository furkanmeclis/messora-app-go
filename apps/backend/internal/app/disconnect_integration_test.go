//go:build integration

package app

import (
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// channel is the connected account as the API shows it.
func (h *harness) channel(token string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: token})
	h.expect(r, 200, "")
	return r.list()[0].(map[string]any)
}

func (h *harness) wantChannel(token, status, reason string) {
	h.t.Helper()
	a := h.channel(token)
	got, _ := a["disconnect_reason"].(string)
	if a["status"] != status || got != reason || (a["disconnected_at"] != nil) != (status == "disconnected") {
		h.t.Fatalf("account: want %s/%q, got status=%v reason=%v at=%v", status, reason, a["status"], a["disconnect_reason"], a["disconnected_at"])
	}
}

// partnerRemoved disconnects the account the way Meta does.
func (h *harness) partnerRemoved() {
	h.t.Helper()
	h.webhook(whatsapptest.AccountDisconnect(testWABA, "PARTNER_REMOVED", "business_removed", "business"))
}

// agoTokenError moves the account's first token error d into the past.
func (h *harness) agoTokenError(d time.Duration) {
	h.t.Helper()
	if _, err := h.pool.Exec(h.ctx(), `UPDATE whatsapp_accounts SET token_error_at = token_error_at - make_interval(secs => $1)`, d.Seconds()); err != nil {
		h.t.Fatal(err)
	}
}

// disconnectNotices is how many disconnect notifications the owner has.
func (h *harness) disconnectNotices() int {
	h.t.Helper()
	h.notifyPump()
	return h.count(`SELECT count(*) FROM notifications WHERE kind = 'channel.disconnected'`)
}

func (h *harness) queueTemplate(token, to string) string {
	h.t.Helper()
	r := h.send(token, map[string]any{"to": to, "type": "template", "template": map[string]any{"name": "order_update", "language": "en"}})
	h.expect(r, 202, "")
	return r.data()["id"].(string)
}

func (h *harness) queueText(token, conversation, body string) string {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/conversations/" + conversation + "/messages", token: token,
		body: map[string]any{"type": "text", "text": map[string]string{"body": body}}})
	h.expect(r, 202, "")
	return r.data()["id"].(string)
}

func (h *harness) acceptedTimes(id string) int {
	n := 0
	for _, s := range h.meta.Sent() {
		if s.Message.BizOpaqueCallbackData == id && s.WAMID != "" {
			n++
		}
	}
	return n
}

// Every account_update event that ends the connection disconnects the
// account with its reason and tells the owner once; ACCOUNT_RECONNECTED
// clears it. Repeated, late and unknown events change nothing.
func TestAccountUpdateDisconnects(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	notices := 0
	for _, c := range []struct{ event, reason string }{
		{"PARTNER_REMOVED", "partner_removed"}, {"PARTNER_APP_UNINSTALLED", "app_uninstalled"}, {"ACCOUNT_OFFBOARDED", "offboarded"},
	} {
		h.webhook(whatsapptest.AccountDisconnect(testWABA, c.event, "business_removed", "business"))
		h.wantChannel(token, "disconnected", c.reason)
		// Meta repeats its webhooks; another event says the same thing.
		h.webhook(whatsapptest.AccountUpdate(testWABA, c.event, map[string]any{"again": true}))
		h.webhook(whatsapptest.AccountUpdate(testWABA, "PARTNER_REMOVED", map[string]any{"late": c.event}))
		h.wantChannel(token, "disconnected", c.reason)
		notices++
		if n := h.disconnectNotices(); n != notices {
			t.Fatalf("%s: %d notifications, want %d", c.event, n, notices)
		}
		h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", map[string]any{"after": c.event}))
		h.wantChannel(token, "active", "")
	}

	// A disconnect from before the last reconnect (webhooks out of order).
	if _, err := h.pool.Exec(h.ctx(), `UPDATE whatsapp_accounts SET reconnected_at = now() + interval '1 minute'`); err != nil {
		t.Fatal(err)
	}
	h.webhook(whatsapptest.AccountUpdate(testWABA, "PARTNER_REMOVED", map[string]any{"out_of_order": true}))
	h.wantChannel(token, "active", "")
	if _, err := h.pool.Exec(h.ctx(), `UPDATE whatsapp_accounts SET reconnected_at = NULL`); err != nil {
		t.Fatal(err)
	}

	// Accounts this workspace does not have.
	if code := h.webhook(whatsapptest.AccountDisconnect("999999", "PARTNER_REMOVED", "x", "business")); code != 200 {
		t.Fatalf("unknown account: %d", code)
	}
	h.wantChannel(token, "active", "")

	// Meta may send the partner's business as the entry and name the
	// account inside the event.
	h.webhook(whatsapptest.AccountUpdate("35602282435505", "PARTNER_REMOVED", map[string]any{
		"waba_info": map[string]string{"waba_id": testWABA, "owner_business_id": "942647313864044"}}))
	h.wantChannel(token, "disconnected", "partner_removed")
	if n := h.count(`SELECT count(*) FROM audit_logs WHERE action = 'channel.disconnected'`); n != 4 {
		t.Fatalf("audit entries: %d", n)
	}
}

// One refused token may be a blip: it is only counted and the message
// waits. The second one, later but within 24 hours, disconnects. Errors at
// the same moment are one observation, a success starts over.
func TestTwo190sDisconnect(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	refuse := func(code int) {
		h.meta.Script(whatsapptest.Behavior{ErrorCode: code, HTTPStatus: 401})
	}
	first, second := h.queueTemplate(token, "+905550000001"), h.queueTemplate(token, "+905550000002")
	refuse(190)
	var retry *messaging.ErrRetry
	if err := h.deliver(first); !errors.As(err, &retry) || retry.After < time.Minute {
		t.Fatalf("first 190: want a later retry, got %v", err)
	}
	if m := h.message(token, first); m["status"] != "pending" {
		t.Fatalf("first 190: %v", m)
	}
	h.wantChannel(token, "active", "")
	// Another send was on its way at the same time.
	refuse(190)
	if err := h.deliver(second); !errors.As(err, &retry) {
		t.Fatalf("simultaneous 190: %v", err)
	}
	h.wantChannel(token, "active", "")

	// A send that works proves the token.
	if err := h.deliver(second); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM whatsapp_accounts WHERE token_error_at IS NOT NULL`); n != 0 {
		t.Fatal("a successful send kept the counted error")
	}

	// More than 24 hours apart: the later one counts as the first.
	refuse(190)
	_ = h.deliver(first)
	h.agoTokenError(25 * time.Hour)
	refuse(190)
	_ = h.deliver(first)
	h.wantChannel(token, "active", "")

	// The second within 24 hours.
	h.agoTokenError(2 * time.Minute)
	refuse(190)
	if err := h.deliver(first); err != nil {
		t.Fatal(err)
	}
	h.wantChannel(token, "disconnected", "token_lost")
	if m := h.message(token, first); m["status"] != "held" {
		t.Fatalf("the refused message: %v", m)
	}
	if n := h.disconnectNotices(); n != 1 {
		t.Fatalf("notifications: %d", n)
	}
	// Nothing goes to Meta any more.
	before := len(h.meta.Sent())
	third := h.queueTemplate(token, "+905550000003")
	if err := h.deliver(third); err != nil {
		t.Fatal(err)
	}
	if h.message(token, third)["status"] != "held" || len(h.meta.Sent()) != before {
		t.Fatal("sent through a disconnected account")
	}

	// Reconnected: both go out, once.
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", nil))
	h.pump(h.ctx(), 2)
	h.pump(h.ctx(), 2)
	for _, id := range []string{first, third} {
		if h.message(token, id)["status"] != "sent" || h.acceptedTimes(id) != 1 {
			t.Fatalf("after the reconnect: %v", h.message(token, id))
		}
	}
}

// Missing permissions count like a dead token; an error about one message
// or about the account's standing does not disconnect.
func TestPermissionErrorsDisconnect(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	for _, code := range []int{10, 200, 299} { // 0 is in TestTokenGone: the fake Meta cannot send it
		id := h.queueTemplate(token, "+905550000001")
		h.meta.Script(whatsapptest.Behavior{ErrorCode: code, HTTPStatus: 403})
		_ = h.deliver(id)
		h.wantChannel(token, "active", "")
		h.agoTokenError(2 * time.Minute)
		h.meta.Script(whatsapptest.Behavior{ErrorCode: code, HTTPStatus: 403})
		_ = h.deliver(id)
		h.wantChannel(token, "disconnected", "token_lost")
		h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", map[string]any{"code": code}))
		h.wantChannel(token, "active", "")
	}
	for i, code := range []int{131026, 131047, 131062} {
		for j := range 2 {
			id := h.queueTemplate(token, fmt.Sprintf("+90555000001%d", 2*i+j))
			h.meta.Script(whatsapptest.Behavior{ErrorCode: code, HTTPStatus: 400})
			_ = h.deliver(id)
			h.agoTokenError(2 * time.Minute)
		}
		h.wantChannel(token, "active", "")
	}
}

// Meta keeps delivering what customers write for a while: it is stored and
// shown.
func TestInboundAcceptedWhileDisconnected(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.partnerRemoved()
	h.inbound(testCustomer, "wamid.in1", "Merhaba", time.Now())
	r := h.do(call{method: "GET", path: "/api/v1/conversations/" + h.conversationOf(testCustomer) + "/messages", token: token})
	h.expect(r, 200, "")
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["body"] != "Merhaba" {
		t.Fatalf("inbound message: %s", r.raw)
	}
	h.wantChannel(token, "disconnected", "partner_removed")
	conv := h.do(call{method: "GET", path: "/api/v1/conversations/" + h.conversationOf(testCustomer), token: token})
	if conv.data()["phone_number"].(map[string]any)["disconnected"] != true {
		t.Fatalf("conversation: %s", conv.raw)
	}
}

// Replies written while disconnected wait and go out after the reconnect;
// one whose 24-hour window closed meanwhile fails here with a plain reason
// instead of being refused by Meta.
func TestRepliesWaitWhileDisconnected(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	late := "905559998877"
	h.inbound(testCustomer, "wamid.in1", "Merhaba", time.Now())
	h.inbound(late, "wamid.in2", "Merhaba", time.Now())
	h.partnerRemoved()
	a := h.queueText(token, h.conversationOf(testCustomer), "Geliyoruz")
	b := h.queueText(token, h.conversationOf(late), "Geliyoruz")
	for range 3 {
		h.pump(h.ctx(), 2)
	}
	for _, id := range []string{a, b} {
		if m := h.message(token, id); m["status"] != "held" || h.count(`SELECT attempts FROM messages WHERE id = $1`, id) != 0 {
			t.Fatalf("reply while disconnected: %v", m)
		}
	}
	// No task is left spinning, and the reaper leaves them alone.
	if _, err := h.pool.Exec(h.ctx(), `UPDATE messages SET updated_at = now() - interval '1 hour'`); err != nil {
		t.Fatal(err)
	}
	if _, err := h.svc.campaigns.Reap(h.ctx(), h.svc.messaging.Send); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM outbox_events WHERE topic = 'task:whatsapp:send' AND published_at IS NULL`); n != 0 {
		t.Fatalf("%d send tasks left", n)
	}
	before := len(h.meta.Sent())

	// Two days later the second customer's window is closed.
	if _, err := h.pool.Exec(h.ctx(), `UPDATE conversations SET last_inbound_at = now() - interval '2 days'
		WHERE contact_id = (SELECT id FROM contacts WHERE phone_e164 = $1)`, "+"+late); err != nil {
		t.Fatal(err)
	}
	if _, err := h.pool.Exec(h.ctx(), `UPDATE messages SET created_at = now() - interval '2 days', occurred_at = now() - interval '2 days'
		WHERE contact_id = (SELECT id FROM contacts WHERE phone_e164 = $1)`, "+"+late); err != nil {
		t.Fatal(err)
	}
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", nil))
	for range 2 {
		h.pump(h.ctx(), 2)
	}
	if h.message(token, a)["status"] != "sent" || h.acceptedTimes(a) != 1 {
		t.Fatalf("waiting reply: %v", h.message(token, a))
	}
	m := h.message(token, b)
	if title, _ := m["error_title"].(string); m["status"] != "failed" || m["error_code"] != "OUTSIDE_SERVICE_WINDOW" || !strings.Contains(title, "24-hour") {
		t.Fatalf("reply after its window closed: %v", m)
	}
	if n := len(h.meta.Sent()) - before; n != 1 {
		t.Fatalf("%d requests to Meta, want 1", n)
	}
}

// API sends are refused while disconnected, and those already queued fail
// at once instead of going out days later.
func TestAPISendWhileDisconnected(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	key := h.apiKey(owner, "messages.send")
	queued := h.queueTemplate(key, "+905550000001")
	// This one waits for Meta's rate limit.
	waiting := h.queueTemplate(key, "+905550000002")
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 130429, HTTPStatus: 429})
	_ = h.deliver(waiting)
	h.partnerRemoved()
	h.pump(h.ctx(), 2)
	for _, id := range []string{queued, waiting} {
		if m := h.message(owner, id); m["status"] != "failed" || m["error_code"] != "channel_disconnected" {
			t.Fatalf("queued API message: %v", m)
		}
	}
	n := h.count(`SELECT count(*) FROM messages`)
	body := map[string]any{"to": "+905550000009", "type": "template", "template": map[string]any{"name": "order_update", "language": "en"}}
	h.expect(h.send(key, body), 409, "channel_disconnected")
	if h.count(`SELECT count(*) FROM messages`) != n || h.count(`SELECT count(*) FROM contacts WHERE phone_e164 = '+905550000009'`) != 0 {
		t.Fatal("a refused API send left something behind")
	}
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", nil))
	h.expect(h.send(key, body), 202, "")
}

// A running campaign pauses with the reason and keeps its place; a person
// cannot resume or start one until WhatsApp is connected again. A campaign
// a person paused stays theirs.
func TestDisconnectPausesCampaigns(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	tag := h.seedTagged(5, "+90561", "all")
	aud := map[string]any{"audience": map[string]any{"tag_id": tag}}
	running, manual, idle := h.newCampaign(token, aud), h.newCampaign(token, aud), h.newCampaign(token, aud)
	post := func(id, what string) resp {
		return h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/" + what, token: token})
	}
	for _, id := range []string{running, manual} {
		h.expect(post(id, "start"), 200, "")
	}
	h.expect(post(manual, "pause"), 200, "")
	for range 10 {
		if h.status(running) == "running" {
			break
		}
		// Materialise and dispatch, but send nothing yet.
		if _, err := h.pool.Exec(h.ctx(), `UPDATE outbox_events SET available_at = now() + interval '1 hour' WHERE topic = 'task:whatsapp:send' AND published_at IS NULL`); err != nil {
			t.Fatal(err)
		}
		h.pump(h.ctx(), 2)
	}
	h.partnerRemoved()
	if _, err := h.pool.Exec(h.ctx(), `UPDATE outbox_events SET available_at = now() WHERE published_at IS NULL`); err != nil {
		t.Fatal(err)
	}
	for range 3 {
		h.pump(h.ctx(), 2)
	}
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + running, token: token})
	if r.data()["status"] != "paused" || r.data()["paused_reason"] != "channel_disconnected" {
		t.Fatalf("running campaign: %s", r.raw)
	}
	if h.do(call{method: "GET", path: "/api/v1/campaigns/" + manual, token: token}).data()["paused_reason"] != "manual" {
		t.Fatal("the person's pause was replaced")
	}
	if len(h.meta.Sent()) != 0 || h.count(`SELECT count(*) FROM messages WHERE status = 'failed'`) != 0 {
		t.Fatal("a campaign message was sent or lost")
	}
	// What the reconnect needs to find them: the open history entry.
	if n := h.count(`SELECT count(*) FROM campaign_pauses WHERE campaign_id = $1 AND reason = 'channel_disconnected' AND resumed_at IS NULL
		AND paused_by IS NULL AND detail ->> 'disconnect_reason' = 'partner_removed' AND detail ->> 'account_id' IS NOT NULL`, running); n != 1 {
		t.Fatalf("pause history: %d", n)
	}
	h.expect(post(running, "resume"), 409, "channel_disconnected")
	h.expect(post(manual, "resume"), 409, "channel_disconnected")
	h.expect(post(idle, "start"), 409, "channel_disconnected")

	// A pause that ends by itself while disconnected waits for the
	// reconnect too.
	if _, err := h.pool.Exec(h.ctx(), `UPDATE campaigns SET resume_at = now() - interval '1 second' WHERE id = $1`, manual); err != nil {
		t.Fatal(err)
	}
	if _, err := h.svc.campaigns.StartDue(h.ctx()); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM campaigns WHERE id = $1 AND status = 'paused' AND paused_reason = 'channel_disconnected' AND resume_at IS NULL`, manual); n != 1 {
		t.Fatal("a scheduled resume ran while disconnected")
	}

	// Connected again: the campaign's own messages still wait for its resume.
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", nil))
	h.pump(h.ctx(), 2)
	if len(h.meta.Sent()) != 0 {
		t.Fatal("a paused campaign sent")
	}
	h.expect(post(running, "resume"), 200, "")
	for range 5 {
		h.pump(h.ctx(), 2)
	}
	if n := len(h.meta.Sent()); n != 5 {
		t.Fatalf("after the resume: %d of 5 sent", n)
	}
}

// A campaign scheduled for a time when WhatsApp is disconnected waits for
// the reconnect instead of failing.
func TestScheduledCampaignWhileDisconnected(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	tag := h.seedTagged(3, "+90561", "all")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.partnerRemoved()
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token,
		body: map[string]any{"scheduled_at": time.Now().Add(time.Hour).UTC().Format(time.RFC3339)}}), 200, "")
	if _, err := h.pool.Exec(h.ctx(), `UPDATE campaigns SET scheduled_at = now() - interval '1 second'`); err != nil {
		t.Fatal(err)
	}
	if _, err := h.svc.campaigns.StartDue(h.ctx()); err != nil {
		t.Fatal(err)
	}
	for range 4 {
		h.pump(h.ctx(), 2)
	}
	if n := h.count(`SELECT count(*) FROM campaigns WHERE id = $1 AND status = 'paused' AND paused_reason = 'channel_disconnected' AND total_recipients = 3`, id); n != 1 || len(h.meta.Sent()) != 0 {
		t.Fatalf("scheduled campaign: %s", h.status(id))
	}
}

// The periodic checks and syncs leave a disconnected account alone; a new,
// working token (the company's own app) connects it again and releases what
// waited. Switching it on without one is refused; switching it off ends the
// wait.
func TestHealthChecksKeepDisconnected(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.partnerRemoved()
	path := "/api/v1/channels/accounts/" + h.channel(token)["id"].(string)
	if err := h.svc.channels.CheckTokens(h.ctx()); err != nil {
		t.Fatal(err)
	}
	h.do(call{method: "POST", path: path + "/sync", token: token})
	h.do(call{method: "POST", path: path + "/check", token: token})
	h.wantChannel(token, "disconnected", "partner_removed")
	h.meta.RequireToken("EAAG-replacement-0123456789") // gitleaks:allow (test fixture)
	if err := h.svc.channels.CheckTokens(h.ctx()); err != nil {
		t.Fatal(err)
	}
	h.do(call{method: "POST", path: path + "/sync", token: token})
	h.wantChannel(token, "disconnected", "partner_removed")

	waiting := h.queueTemplate(token, "+905550000001")
	h.pump(h.ctx(), 2)
	h.expect(h.do(call{method: "PATCH", path: path, token: token, body: map[string]any{"status": "active"}}), 409, "channel_disconnected")
	h.expect(h.do(call{method: "PATCH", path: path, token: token, body: map[string]any{"access_token": "EAAG-replacement-0123456789"}}), 200, "") // gitleaks:allow (test fixture)
	h.wantChannel(token, "active", "")
	h.pump(h.ctx(), 2)
	if h.message(token, waiting)["status"] != "sent" {
		t.Fatalf("waiting message: %v", h.message(token, waiting))
	}

	h.partnerRemoved2("again")
	waiting = h.queueTemplate(token, "+905550000002")
	h.pump(h.ctx(), 2)
	h.expect(h.do(call{method: "PATCH", path: path, token: token, body: map[string]any{"status": "disabled"}}), 200, "")
	h.wantChannel(token, "disabled", "")
	h.pump(h.ctx(), 2)
	if m := h.message(token, waiting); m["status"] != "failed" || m["error_code"] != "ACCOUNT_DISABLED" {
		t.Fatalf("message of a disabled account: %v", m)
	}
}

// A dead token the health check notices first does not lose replies: Meta
// decides, as for any other send.
func TestDeadTokenFoundByHealthCheck(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.meta.RequireToken("EAAG-replacement-0123456789") // gitleaks:allow (test fixture)
	h.meta.SetTokenInfo(testToken, whatsapptest.TokenInfo{Invalid: true, Error: "Session has expired"})
	if err := h.svc.channels.CheckTokens(h.ctx()); err != nil {
		t.Fatal(err)
	}
	h.wantChannel(token, "error", "")
	id := h.queueTemplate(token, "+905550000001")
	_ = h.deliver(id)
	if m := h.message(token, id); m["status"] != "pending" {
		t.Fatalf("message with a dead token: %v", m)
	}
	h.agoTokenError(2 * time.Minute)
	_ = h.deliver(id)
	h.wantChannel(token, "disconnected", "token_lost")
	if h.message(token, id)["status"] != "held" {
		t.Fatalf("message: %v", h.message(token, id))
	}
}

// partnerRemoved2 is partnerRemoved with a body of its own (webhooks are
// recognised by their hash).
func (h *harness) partnerRemoved2(mark string) {
	h.t.Helper()
	h.webhook(whatsapptest.AccountUpdate(testWABA, "PARTNER_REMOVED", map[string]any{"mark": mark}))
}

// A number connected again through another WhatsApp Business Account takes
// the messages that waited with it.
func TestHeldMessagesFollowTheNumber(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.partnerRemoved()
	waiting := h.queueTemplate(token, "+905550000001")
	h.pump(h.ctx(), 2)
	const newWABA = "203040506070"
	h.meta.AddPhoneNumber(newWABA, whatsapp.PhoneNumber{ID: testPNID, DisplayPhoneNumber: "+1 555-010-0000", VerifiedName: "Acme", QualityRating: "GREEN"})
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/accounts", token: token, body: map[string]any{
		"name": "Acme new", "waba_id": newWABA, "app_id": testAppID, "app_secret": testAppSecret, "access_token": testToken}}), 201, "")
	h.pump(h.ctx(), 2)
	if h.message(token, waiting)["status"] != "sent" {
		t.Fatalf("waiting message: %v", h.message(token, waiting))
	}
}
