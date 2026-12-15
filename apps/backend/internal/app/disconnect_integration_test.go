//go:build integration

package app

import (
	"errors"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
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

// partnerRemoved disconnects the account the way Meta does: the event, and
// a token that no longer works.
func (h *harness) partnerRemoved() {
	h.t.Helper()
	h.partnerRemoved2("")
}

// refuseToken makes the fake Meta answer that the token is dead, and
// acceptToken that it works, to whoever asks about it. Sends are scripted
// on their own.
func (h *harness) refuseToken() {
	for _, tok := range []string{testToken, replacementToken} {
		h.meta.SetTokenInfo(tok, whatsapptest.TokenInfo{Invalid: true, Error: "Session has expired"})
	}
}

func (h *harness) acceptToken() {
	for _, tok := range []string{testToken, replacementToken} {
		h.meta.SetTokenInfo(tok, whatsapptest.TokenInfo{})
	}
}

// replacementToken is the token an account gets after the first one died.
const replacementToken = "EAAG-replacement-0123456789" // gitleaks:allow (test fixture)

// agoTokenError moves the account's first token error, and the last time
// Meta was asked about the token, d into the past.
func (h *harness) agoTokenError(d time.Duration) {
	h.t.Helper()
	if _, err := h.pool.Exec(h.ctx(), `UPDATE whatsapp_accounts SET token_error_at = token_error_at - make_interval(secs => $1),
		token_probe_at = token_probe_at - make_interval(secs => $1)`, d.Seconds()); err != nil {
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
	// Connected through Messora's app: the partner that was removed is
	// Messora (TestOwnAppPartnerRemoved has the other case).
	token, _ := h.setupOwner()
	h.enableTechProvider()
	h.onboard(token, map[string]any{"code": h.esSignup(testWABA, testPNID), "waba_id": testWABA, "phone_number_id": testPNID})
	h.wantChannel(token, "active", "")
	post := func(body []byte) int {
		defer h.processWebhooks()
		return h.tpPost(tpAppSecret, body)
	}
	notices := 0
	for _, c := range []struct{ event, reason string }{
		{"PARTNER_REMOVED", "partner_removed"}, {"PARTNER_APP_UNINSTALLED", "app_uninstalled"}, {"ACCOUNT_OFFBOARDED", "offboarded"},
	} {
		post(whatsapptest.AccountDisconnect(testWABA, c.event, "business_removed", "business"))
		h.wantChannel(token, "disconnected", c.reason)
		// Meta repeats its webhooks; another event says the same thing.
		post(whatsapptest.AccountUpdate(testWABA, c.event, map[string]any{"again": true}))
		post(whatsapptest.AccountUpdate(testWABA, "PARTNER_REMOVED", map[string]any{"late": c.event}))
		h.wantChannel(token, "disconnected", c.reason)
		notices++
		if n := h.disconnectNotices(); n != notices {
			t.Fatalf("%s: %d notifications, want %d", c.event, n, notices)
		}
		post(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", map[string]any{"after": c.event}))
		h.wantChannel(token, "active", "")
	}

	// A disconnect from before the last reconnect (webhooks out of order).
	if _, err := h.pool.Exec(h.ctx(), `UPDATE whatsapp_accounts SET reconnected_at = now() + interval '1 minute'`); err != nil {
		t.Fatal(err)
	}
	post(whatsapptest.AccountUpdate(testWABA, "PARTNER_REMOVED", map[string]any{"out_of_order": true}))
	h.wantChannel(token, "active", "")
	if _, err := h.pool.Exec(h.ctx(), `UPDATE whatsapp_accounts SET reconnected_at = NULL`); err != nil {
		t.Fatal(err)
	}

	// Accounts this workspace does not have.
	if code := post(whatsapptest.AccountDisconnect("999999", "PARTNER_REMOVED", "x", "business")); code != 200 {
		t.Fatalf("unknown account: %d", code)
	}
	h.wantChannel(token, "active", "")

	// Meta may send the partner's business as the entry and name the
	// account inside the event.
	post(whatsapptest.AccountUpdate("35602282435505", "PARTNER_REMOVED", map[string]any{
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
	h.refuseToken()
	if err := h.deliver(first); err != nil {
		t.Fatal(err)
	}
	h.wantChannel(token, "disconnected", "token_lost")
	h.acceptToken()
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

// A missing permission counts like a dead token, and like one it
// disconnects only when Meta says so about the token itself; an error about
// one message or about the account's standing never does.
func TestPermissionErrorsDisconnect(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	for i, code := range []int{0, 10, 200, 299, 190} {
		refused := whatsapptest.Behavior{HTTPStatus: 403, ErrorCode: code}
		if code == 0 {
			refused = whatsapptest.Behavior{HTTPStatus: 401, ErrorBody: `{"error":{"message":"AuthException","code":0}}`}
		}
		// The token works: the refusal was about this message. It fails with
		// Meta's reason, and nothing is remembered against the account.
		id := h.queueTemplate(token, fmt.Sprintf("+90555000002%d", i))
		h.meta.Script(refused)
		_ = h.deliver(id)
		h.wantChannel(token, "active", "")
		h.agoTokenError(2 * time.Minute)
		h.meta.Script(refused)
		if err := h.deliver(id); err != nil {
			t.Fatalf("%d: %v", code, err)
		}
		h.wantChannel(token, "active", "")
		if m := h.message(token, id); m["status"] != "failed" || m["error_code"] != fmt.Sprint(code) {
			t.Fatalf("%d on a healthy account: %v", code, m)
		}
		if n := h.count(`SELECT count(*) FROM whatsapp_accounts WHERE token_error_at IS NOT NULL`); n != 0 {
			t.Fatalf("%d: a working token is still counted", code)
		}
		h.agoTokenError(2 * time.Minute)

		id = h.queueTemplate(token, fmt.Sprintf("+90555000003%d", i))
		h.meta.Script(refused)
		_ = h.deliver(id)
		h.agoTokenError(2 * time.Minute)
		h.refuseToken()
		h.meta.Script(refused)
		_ = h.deliver(id)
		h.acceptToken()
		h.wantChannel(token, "disconnected", "token_lost")
		h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", map[string]any{"code": code}))
		h.wantChannel(token, "active", "")
		h.exec(`UPDATE whatsapp_accounts SET reconnected_at = now() - interval '11 minutes'`) // the new token is judged again
		h.agoTokenError(2 * time.Minute)
		h.pump(h.ctx(), 2)
	}
	// Meta's error without a code says nothing about the token.
	id := h.queueTemplate(token, "+905550000040")
	h.meta.Script(whatsapptest.Behavior{HTTPStatus: 400, ErrorBody: `{"error":{"message":"Something is wrong"}}`})
	if err := h.deliver(id); err != nil {
		t.Fatal(err)
	}
	h.wantChannel(token, "active", "")
	if m := h.message(token, id); m["status"] != "failed" || m["error_code"] != nil {
		t.Fatalf("an error without a code: %v", m)
	}
	if n := h.count(`SELECT count(*) FROM whatsapp_accounts WHERE token_error_at IS NOT NULL`); n != 0 {
		t.Fatal("an error without a code was counted against the token")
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

// While Meta does not answer the question about the token, nothing is
// decided: the message waits, however often it is refused, and goes out (or
// is held) when Meta answers.
func TestUnconfirmedTokenKeepsMessage(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.queueTemplate(token, "+905550000001")
	refuse := func() error {
		h.meta.Script(whatsapptest.Behavior{ErrorCode: 190, HTTPStatus: 401})
		return h.deliver(id)
	}
	_ = refuse()
	for _, out := range []struct{ status, code int }{{500, 1}, {503, 2}, {429, 4}, {400, 80007}} {
		h.meta.Outage("GET", "debug_token", out.status, out.code)
		h.meta.Outage("GET", "phone_numbers", out.status, out.code)
		for range 3 { // twelve in all: more than the tries of a message
			h.agoTokenError(2 * time.Minute)
			var retry *messaging.ErrRetry
			if err := refuse(); !errors.As(err, &retry) || retry.After < time.Minute || retry.After > 5*time.Minute {
				t.Fatalf("%v: want a bounded delay, got %v", out, err)
			}
			h.wantChannel(token, "active", "")
			if m := h.message(token, id); m["status"] != "pending" {
				t.Fatalf("%v: %v", out, m)
			}
		}
	}
	h.meta.EndOutage("GET", "debug_token")
	h.meta.EndOutage("GET", "phone_numbers")
	h.agoTokenError(2 * time.Minute)
	h.refuseToken()
	if err := refuse(); err != nil {
		t.Fatal(err)
	}
	h.wantChannel(token, "disconnected", "token_lost")
	if h.message(token, id)["status"] != "held" {
		t.Fatalf("message: %v", h.message(token, id))
	}
}

// Many workers refused at once ask Meta about the token once.
func TestOneTokenProbeAtATime(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	const n = 8
	ids := make([]string, n)
	for i := range ids {
		ids[i] = h.queueTemplate(token, fmt.Sprintf("+90555000010%d", i))
	}
	refuseAll := func() {
		for range n {
			h.meta.Script(whatsapptest.Behavior{ErrorCode: 190, HTTPStatus: 401})
		}
		var wg sync.WaitGroup
		for _, id := range ids {
			wg.Go(func() { _ = h.deliver(id) })
		}
		wg.Wait()
	}
	refuseAll()
	before := h.meta.Calls("GET", "debug_token")
	// Meta cannot tell: nobody asks again within the minute.
	h.meta.Outage("GET", "debug_token", 500, 1)
	h.meta.Outage("GET", "phone_numbers", 500, 1)
	h.agoTokenError(2 * time.Minute)
	refuseAll()
	refuseAll()
	if got := h.meta.Calls("GET", "debug_token") - before; got != 1 {
		t.Fatalf("%d questions to Meta, want 1", got)
	}
	if got := h.count(`SELECT count(*) FROM messages WHERE status = 'pending'`); got != n {
		t.Fatalf("%d of %d messages wait", got, n)
	}
	h.meta.EndOutage("GET", "debug_token")
	h.meta.EndOutage("GET", "phone_numbers")
	h.agoTokenError(2 * time.Minute)
	h.refuseToken()
	refuseAll()
	for _, id := range ids {
		_ = h.deliver(id)
	}
	if got := h.meta.Calls("GET", "debug_token") - before; got != 2 {
		t.Fatalf("%d questions to Meta, want 2", got)
	}
	h.wantChannel(token, "disconnected", "token_lost")
	if got := h.count(`SELECT count(*) FROM messages WHERE status = 'held'`); got != n {
		t.Fatalf("%d of %d messages are held", got, n)
	}
	if got := h.disconnectNotices(); got != 1 {
		t.Fatalf("notifications: %d", got)
	}
}

// Meta's answer about a token is void when the account got another token, or
// was connected again, while Meta was asked.
func TestOutdatedTokenProbe(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	account := uuid.MustParse(h.channel(token)["id"].(string))
	settle := func(p channels.TokenProbe) channels.TokenState {
		h.t.Helper()
		tx, err := h.pool.Begin(h.ctx())
		if err != nil {
			t.Fatal(err)
		}
		v, err := h.svc.channels.SettleProbe(h.ctx(), tx, account, p)
		if err == nil {
			err = tx.Commit(h.ctx())
		}
		if err != nil {
			t.Fatal(err)
		}
		return v.State
	}
	refused := func() channels.TokenProbe {
		if _, err := h.pool.Exec(h.ctx(), `UPDATE whatsapp_accounts SET token_error_at = now() - interval '2 minutes'`); err != nil {
			t.Fatal(err)
		}
		h.refuseToken()
		defer h.acceptToken()
		return h.svc.channels.ProbeToken(h.ctx(), account)
	}
	p := refused()
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", nil))
	if _, err := h.pool.Exec(h.ctx(), `UPDATE whatsapp_accounts SET reconnected_at = now()`); err != nil { // Meta's time has whole seconds
		t.Fatal(err)
	}
	if got := settle(p); got != channels.TokenUnconfirmed {
		t.Fatalf("after a reconnect: %v", got)
	}
	p = refused()
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/channels/accounts/" + account.String(), token: token, body: map[string]any{"access_token": replacementToken}}), 200, "")
	if got := settle(p); got != channels.TokenUnconfirmed {
		t.Fatalf("after a new token: %v", got)
	}
	h.wantChannel(token, "active", "")
	if got := settle(refused()); got != channels.TokenLost {
		t.Fatalf("nothing happened meanwhile: %v", got)
	}
	h.wantChannel(token, "disconnected", "token_lost")
}

// An account connected through the company's own app can lose another
// partner: only a token that no longer works ends its connection.
func TestOwnAppPartnerRemoved(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	for _, event := range []string{"PARTNER_REMOVED", "PARTNER_APP_UNINSTALLED"} {
		h.webhook(whatsapptest.AccountUpdate(testWABA, event, map[string]any{"who": "another partner"}))
		h.wantChannel(token, "active", "")
		h.pumpTopic(channels.TypeConfirmDisconnect)
		h.wantChannel(token, "active", "")
		h.agoTokenError(2 * time.Minute)
	}
	// Meta does not answer: the event is kept.
	h.meta.Outage("GET", "debug_token", 500, 1)
	h.meta.Outage("GET", "phone_numbers", 500, 1)
	h.webhook(whatsapptest.AccountUpdate(testWABA, "PARTNER_REMOVED", map[string]any{"who": "Messora"}))
	h.pumpTopic(channels.TypeConfirmDisconnect)
	h.wantChannel(token, "active", "")
	h.meta.EndOutage("GET", "debug_token")
	h.meta.EndOutage("GET", "phone_numbers")
	h.agoTokenError(2 * time.Minute)
	h.refuseToken()
	h.pumpTopic(channels.TypeConfirmDisconnect)
	h.wantChannel(token, "disconnected", "partner_removed")
	if n := h.disconnectNotices(); n != 1 {
		t.Fatalf("notifications: %d", n)
	}
}

// The wake-up of queued API messages never touches one another worker is
// sending at that moment.
func TestDisconnectWhileSending(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	key := h.apiKey(owner, "messages.send")
	id := h.queueTemplate(key, "+905550000001")
	// Its own task is running.
	if _, err := h.pool.Exec(h.ctx(), `UPDATE outbox_events SET published_at = now() WHERE topic = 'task:whatsapp:send'`); err != nil {
		t.Fatal(err)
	}
	h.refuseToken()
	h.webhook(whatsapptest.AccountUpdate(testWABA, "PARTNER_REMOVED", nil))
	h.pumpTopic(channels.TypeConfirmDisconnect) // writes the wake-up
	h.wantChannel(owner, "disconnected", "partner_removed")
	if _, err := h.pool.Exec(h.ctx(), `UPDATE messages SET status = 'sending', status_rank = 1 WHERE id = $1`, id); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		h.pump(h.ctx(), 2)
	}
	if m := h.message(owner, id); m["status"] != "sending" {
		t.Fatalf("a message on its way: %v", m)
	}
}

// A customer's photo that arrives while the token is dead is fetched once
// the account is connected again.
func TestInboundMediaAfterReconnect(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.meta.AddMedia("media-abc", "image/jpeg", []byte("\xff\xd8\xff fake jpeg"))
	h.partnerRemoved()
	h.webhook(whatsapptest.InboundMedia(testPNID, testCustomer, "wamid.img1", "image", "media-abc", "image/jpeg", "fatura", time.Now()))
	media := func() error {
		h.t.Helper()
		var id uuid.UUID
		if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM media_files WHERE meta_media_id = 'media-abc'").Scan(&id); err != nil {
			t.Fatal(err)
		}
		return h.svc.messaging.DownloadMedia(h.ctx(), id)
	}
	var retry *messaging.ErrRetry
	if err := media(); !errors.As(err, &retry) {
		t.Fatalf("while disconnected: %v", err)
	}
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", nil))
	h.wantChannel(token, "active", "")
	// Nobody has noticed yet that the token is dead.
	h.meta.Outage("GET", "", 401, 190)
	if err := media(); !errors.As(err, &retry) || retry.After > time.Hour {
		t.Fatalf("refused token: %v", err)
	}
	h.meta.EndOutage("GET", "")
	if err := media(); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM media_files WHERE status = 'stored'`); n != 1 {
		t.Fatal("the file was not stored")
	}
	// Meta forgets the file after a week.
	if _, err := h.pool.Exec(h.ctx(), `UPDATE media_files SET status = 'pending', created_at = now() - interval '8 days'`); err != nil {
		t.Fatal(err)
	}
	h.meta.Outage("GET", "", 401, 190)
	if err := media(); err != nil || h.count(`SELECT count(*) FROM media_files WHERE status = 'failed'`) != 1 {
		t.Fatalf("after a week: %v", err)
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

	// Connected again: both go on by themselves (the second one's time had
	// come); the one that was never started does not.
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", nil))
	for _, id := range []string{running, manual} {
		if st := h.runCampaign(id, 20*time.Second); st != "completed" {
			t.Fatalf("after the reconnect: %s", st)
		}
	}
	if n := len(h.meta.Sent()); n != 10 || h.status(idle) != "draft" {
		t.Fatalf("after the reconnect: %d of 10 sent", n)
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
	h.refuseToken()
	h.agoTokenError(2 * time.Minute) // the last question to Meta is long ago, and so is the last reconnect
	h.exec(`UPDATE whatsapp_accounts SET reconnected_at = reconnected_at - interval '11 minutes'`)
	h.webhook(whatsapptest.AccountUpdate(testWABA, "PARTNER_REMOVED", map[string]any{"mark": mark}))
	h.pumpTopic(channels.TypeConfirmDisconnect)
	h.acceptToken()
	if n := h.count(`SELECT count(*) FROM whatsapp_accounts WHERE status = 'disconnected'`); n == 0 {
		h.t.Fatal("not disconnected")
	}
}

// pumpTopic runs the waiting tasks of one type, also the delayed ones.
func (h *harness) pumpTopic(taskType string) {
	h.t.Helper()
	if _, err := h.pool.Exec(h.ctx(), `UPDATE outbox_events SET available_at = now() + CASE WHEN topic = $1 THEN interval '0' ELSE interval '1 hour' END
		WHERE published_at IS NULL`, "task:"+taskType); err != nil {
		h.t.Fatal(err)
	}
	h.pump(h.ctx(), 2)
	if _, err := h.pool.Exec(h.ctx(), `UPDATE outbox_events SET available_at = available_at - interval '1 hour' WHERE published_at IS NULL`); err != nil {
		h.t.Fatal(err)
	}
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

const secondWABA = "203040506070"

// secondAccount connects a second account with a number of its own.
func (h *harness) secondAccount(token string) (accountID string) {
	h.t.Helper()
	h.meta.AddPhoneNumber(secondWABA, whatsapp.PhoneNumber{ID: "999000111", DisplayPhoneNumber: "+1 555-010-0001", VerifiedName: "Acme 2", QualityRating: "GREEN"})
	r := h.do(call{method: "POST", path: "/api/v1/channels/accounts", token: token, body: map[string]any{
		"name": "Acme new", "waba_id": secondWABA, "app_id": testAppID, "app_secret": testAppSecret, "access_token": testToken}})
	h.expect(r, 201, "")
	return r.data()["id"].(string)
}

// The hourly sync finds the number under another account: the replies that
// waited go out with it, once. A paused campaign's messages stay.
func TestHeldMessagesFollowSignalSync(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.inbound(testCustomer, "wamid.in1", "Merhaba", time.Now())
	h.partnerRemoved()
	waiting := h.queueText(token, h.conversationOf(testCustomer), "Geliyoruz")
	h.pump(h.ctx(), 2)
	paused := h.heldByCampaign(token)
	id := uuid.MustParse(h.secondAccount(token))
	if h.message(token, waiting)["status"] != "held" {
		t.Fatalf("waiting reply: %v", h.message(token, waiting))
	}
	// The company moved the number to that account at Meta. (The first sync
	// after connecting may still run and find it too.)
	h.meta.AddPhoneNumber(secondWABA, whatsapp.PhoneNumber{ID: testPNID, DisplayPhoneNumber: "+1 555-010-0000", VerifiedName: "Acme", QualityRating: "GREEN"})
	if err := h.svc.channels.SyncSignals(h.ctx(), &id); err != nil {
		t.Fatal(err)
	}
	for range 3 {
		h.pump(h.ctx(), 2)
		h.reap()
	}
	if h.message(token, waiting)["status"] != "sent" || h.acceptedTimes(waiting) != 1 {
		t.Fatalf("waiting reply after the move: %v, sent %d times", h.message(token, waiting), h.acceptedTimes(waiting))
	}
	if h.message(token, paused)["status"] != "held" || h.acceptedTimes(paused) != 0 {
		t.Fatalf("the paused campaign's message: %v", h.message(token, paused))
	}
}

func (h *harness) reap() {
	h.t.Helper()
	if _, err := h.svc.campaigns.Reap(h.ctx(), h.svc.messaging.Send); err != nil {
		h.t.Fatal(err)
	}
}

// heldByCampaign is a message a paused campaign holds.
func (h *harness) heldByCampaign(token string) string {
	h.t.Helper()
	tag := h.seedTagged(1, "+90562", "all")
	campaign := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	id := h.queueTemplate(token, "+905620009999")
	for _, sql := range []string{
		`UPDATE campaigns SET status = 'paused', paused_reason = 'manual' WHERE id = '` + campaign + `'`,
		`UPDATE messages SET campaign_id = '` + campaign + `', status = 'held' WHERE id = '` + id + `'`,
	} {
		if _, err := h.pool.Exec(h.ctx(), sql); err != nil {
			h.t.Fatal(err)
		}
	}
	return id
}

// The one-minute reaper finds messages that are still held although their
// number's account is connected, however that came about; it leaves those of
// a disconnected account and of a paused campaign.
func TestReaperReleasesStrandedMessages(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.partnerRemoved()
	waiting := h.queueTemplate(token, "+905550000001")
	h.pump(h.ctx(), 2)
	paused := h.heldByCampaign(token)
	h.reap()
	h.pump(h.ctx(), 2)
	if h.message(token, waiting)["status"] != "held" {
		t.Fatalf("released while disconnected: %v", h.message(token, waiting))
	}
	second := h.secondAccount(token)
	if _, err := h.pool.Exec(h.ctx(), `UPDATE phone_numbers SET account_id = $1 WHERE phone_number_id = $2`, second, testPNID); err != nil {
		t.Fatal(err)
	}
	for range 3 {
		h.reap()
		h.pump(h.ctx(), 2)
	}
	if h.message(token, waiting)["status"] != "sent" || h.acceptedTimes(waiting) != 1 {
		t.Fatalf("stranded message: %v, sent %d times", h.message(token, waiting), h.acceptedTimes(waiting))
	}
	if h.message(token, paused)["status"] != "held" || h.acceptedTimes(paused) != 0 {
		t.Fatalf("the paused campaign's message: %v", h.message(token, paused))
	}
}
