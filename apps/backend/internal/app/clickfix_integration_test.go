//go:build integration

package app

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"net/url"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

const (
	clickfixSecret    = "clickfix-test-secret" // gitleaks:allow (test fixture)
	clickfixDevSecret = "clickfix-dev-secret"  // gitleaks:allow (test fixture)
	clickfixVerifier  = "a-code-verifier-of-at-least-43-characters-long-ok"
	clickfixReturn    = "https://getclickfix.com/api/v1/channels/messora/oauth/callback"
	clickfixDevReturn = "http://localhost:3000/api/v1/channels/messora/oauth/callback"
	clickfixPath      = "/api/v1/extensions/clickfix"
	secondPNID        = "200000000000002"
)

// clickfixEnv is a workspace with two numbers and a fake ClickFix.
type clickfixEnv struct {
	*harness
	tok            string
	number, second string // Messora's ids of the numbers
}

func clickfixEnvOf(t *testing.T) *clickfixEnv {
	t.Helper()
	h := newHarnessWith(t, func(c *config.Config) {
		c.ClickFix.ClientSecret, c.ClickFix.DevClientSecret = clickfixSecret, clickfixDevSecret
	})
	h.allowLocalReceivers()
	tok, number := h.connect()
	e := &clickfixEnv{harness: h, tok: tok, number: number}
	if err := h.pool.QueryRow(h.ctx(), `INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number)
		SELECT account_id, $2, '+1 555-010-0002' FROM phone_numbers WHERE id = $1 RETURNING id::text`, number, secondPNID).Scan(&e.second); err != nil {
		t.Fatal(err)
	}
	return e
}

func (e *clickfixEnv) install() {
	e.t.Helper()
	if _, err := e.owner.Exec(context.Background(), `INSERT INTO extension_settings (key, rollout, workspace_ids) VALUES ('clickfix', 'workspaces', ARRAY[$1::uuid])
		ON CONFLICT (key) DO UPDATE SET rollout = excluded.rollout, workspace_ids = excluded.workspace_ids`, e.tenantID); err != nil {
		e.t.Fatal(err)
	}
	d := e.do(call{method: "GET", path: clickfixPath, token: e.tok})
	e.expect(d, 200, "")
	pv := d.data()["privacy"].(map[string]any)["version"]
	e.expect(e.do(call{method: "POST", path: clickfixPath + "/installation", token: e.tok, body: map[string]any{"accept_privacy": true, "privacy_version": pv}}), 201, "")
}

func clickfixRequest(org uuid.UUID) map[string]any {
	sum := sha256.Sum256([]byte(clickfixVerifier))
	return map[string]any{"response_type": "code", "client_id": "clickfix", "redirect_uri": clickfixReturn, "state": "opaque-state",
		"code_challenge": base64.RawURLEncoding.EncodeToString(sum[:]), "code_challenge_method": "S256",
		"organization_id": org.String(), "organization_name": "Örnek Destek"}
}

func (e *clickfixEnv) preview(req map[string]any) resp {
	e.t.Helper()
	return e.do(call{method: "POST", path: "/api/v1/clickfix/connect/preview", token: e.tok, body: req})
}

// approve opens the numbers to the organisation and returns the code.
func (e *clickfixEnv) approve(req map[string]any, numbers ...string) string {
	e.t.Helper()
	r := e.decide(req, numbers...)
	e.expect(r, 200, "")
	u, err := url.Parse(r.data()["redirect_url"].(string))
	if err != nil {
		e.t.Fatal(err)
	}
	q := u.Query()
	if !strings.HasPrefix(u.String(), clickfixReturn+"?") || q.Get("state") != "opaque-state" || q.Get("iss") != "https://app.saas.test" || q.Get("code") == "" {
		e.t.Fatalf("return address %s", u)
	}
	return q.Get("code")
}

func (e *clickfixEnv) decide(req map[string]any, numbers ...string) resp {
	e.t.Helper()
	list := make([]any, len(numbers))
	for i, n := range numbers {
		list[i] = map[string]any{"id": n}
	}
	return e.do(call{method: "POST", path: "/api/v1/clickfix/connect", token: e.tok, body: map[string]any{"request": req, "approve": true, "numbers": list}})
}

func tokenRequest(code string) map[string]any {
	return map[string]any{"grant_type": "authorization_code", "code": code, "redirect_uri": clickfixReturn, "client_id": "clickfix",
		"client_secret": clickfixSecret, "code_verifier": clickfixVerifier}
}

func (e *clickfixEnv) exchange(body map[string]any) resp {
	e.t.Helper()
	return e.do(call{method: "POST", path: "/api/v1/connect/token", body: body, noBFF: true})
}

// clickfixConn is ClickFix's side of one connection.
type clickfixConn struct {
	id, key string
	hooks   *hookReceiver
}

func (e *clickfixEnv) as(c clickfixConn, method, path string, body any) resp {
	e.t.Helper()
	return e.do(call{method: method, path: "/api/v1" + path, token: c.key, body: body, noBFF: true})
}

// link goes through the whole connect flow, as ClickFix does it.
func (e *clickfixEnv) link(org uuid.UUID, numbers ...string) clickfixConn {
	e.t.Helper()
	c := e.token(e.approve(clickfixRequest(org), numbers...))
	c.hooks = e.listen(c)
	// ClickFix activates once a signed test event has arrived.
	ep := e.as(c, "GET", "/webhook-endpoints", nil).list()[0].(map[string]any)["id"].(string)
	if r := e.as(c, "POST", "/webhook-endpoints/"+ep+"/test", nil); r.status >= 300 {
		e.t.Fatalf("test event: %s", r.raw)
	}
	if got := e.events(c, "webhook.test"); len(got) != 1 {
		e.t.Fatalf("test event: %v", got)
	}
	e.expect(e.as(c, "POST", "/connection/activate", nil), 200, "")
	return c
}

func (e *clickfixEnv) token(code string) clickfixConn {
	e.t.Helper()
	r := e.exchange(tokenRequest(code))
	e.expect(r, 200, "")
	return clickfixConn{id: r.body["connection_id"].(string), key: r.body["api_key"].(string)}
}

// listen registers ClickFix's endpoint for every event a connection gets.
func (e *clickfixEnv) listen(c clickfixConn) *hookReceiver {
	e.t.Helper()
	rc := newHookReceiver(e.t)
	types := e.as(c, "GET", "/webhook-event-types", nil)
	e.expect(types, 200, "")
	var all []string
	for _, v := range types.list() {
		all = append(all, v.(map[string]any)["type"].(string))
	}
	ep := e.createEndpoint(c.key, rc, all...)
	if len(ep["event_types"].([]any)) != len(all) {
		e.t.Fatalf("endpoint has %v of %v", ep["event_types"], all)
	}
	return rc
}

// events are the data of what c got of a type, oldest first.
func (e *clickfixEnv) events(c clickfixConn, typ string) []map[string]any {
	e.t.Helper()
	e.pumpWebhooks()
	var out []map[string]any
	for _, r := range c.hooks.requests() {
		if !r.valid {
			e.t.Fatal("bad signature")
		}
		if r.env["type"] == typ {
			out = append(out, r.env["data"].(map[string]any))
		}
	}
	return out
}

func (e *clickfixEnv) inboundOn(pnid, from, wamid, body string) {
	e.t.Helper()
	if code := e.webhook(whatsapptest.InboundText(pnid, from, wamid, body, "Müşteri", time.Now())); code != 200 {
		e.t.Fatalf("webhook: %d", code)
	}
}

func (e *clickfixEnv) conversationOn(number, customer string) string {
	e.t.Helper()
	var id string
	if err := e.pool.QueryRow(e.ctx(), `SELECT v.id::text FROM conversations v JOIN contacts c ON c.id = v.contact_id
		WHERE c.phone_e164 = $1 AND v.phone_number_id = $2`, "+"+customer, number).Scan(&id); err != nil {
		e.t.Fatal(err)
	}
	return id
}

func (e *clickfixEnv) contactID(customer string) string {
	e.t.Helper()
	var id string
	if err := e.pool.QueryRow(e.ctx(), `SELECT id::text FROM contacts WHERE phone_e164 = $1`, "+"+customer).Scan(&id); err != nil {
		e.t.Fatal(err)
	}
	return id
}

// The connect flow: refused requests, the kept request of a workspace
// without the extension, the code and its single use, the activation.
func TestClickfixConnect(t *testing.T) {
	e := clickfixEnvOf(t)
	org := uuid.New()
	req := clickfixRequest(org)

	// Every wrong parameter ends here, without a redirect.
	for field, want := range map[string]string{"redirect_uri": "CONNECT_INVALID_REDIRECT_URI", "client_id": "CONNECT_INVALID_CLIENT",
		"code_challenge_method": "CONNECT_INVALID_REQUEST", "organization_id": "CONNECT_INVALID_REQUEST", "state": "CONNECT_INVALID_REQUEST"} {
		bad := clickfixRequest(org)
		bad[field] = "x"
		if field == "state" {
			bad[field] = ""
		}
		e.expect(e.preview(bad), 422, want)
	}
	// The development client works in its test workspaces only.
	dev := clickfixRequest(org)
	dev["client_id"], dev["redirect_uri"] = "clickfix-dev", clickfixDevReturn
	e.expect(e.preview(dev), 422, "CONNECT_CLIENT_NOT_ALLOWED")

	// Not installed: the request is kept, and goes on after the
	// installation by its id.
	p := e.preview(req)
	e.expect(p, 200, "")
	if p.data()["installed"] != false || p.data()["request_id"] == nil {
		t.Fatalf("preview: %s", p.raw)
	}
	kept := map[string]any{"request_id": p.data()["request_id"]}
	e.expect(e.decide(kept, e.number), 409, "NOT_INSTALLED")
	e.install()
	p = e.preview(kept)
	e.expect(p, 200, "")
	if p.data()["installed"] != true || p.data()["organization_name"] != "Örnek Destek" || len(p.data()["numbers"].([]any)) != 2 {
		t.Fatalf("preview: %s", p.raw)
	}
	e.expect(e.decide(kept), 422, "")
	code := e.approve(kept, e.number)

	// Refusing goes back with access_denied.
	r := e.do(call{method: "POST", path: "/api/v1/clickfix/connect", token: e.tok, body: map[string]any{"request": req, "approve": false}})
	e.expect(r, 200, "")
	if !strings.Contains(r.data()["redirect_url"].(string), "error=access_denied") {
		t.Fatalf("refused: %s", r.raw)
	}

	// A wrong secret, verifier or address gives nothing and does not use
	// the code up.
	for field, want := range map[string]string{"client_secret": "invalid_client", "code_verifier": "invalid_grant", "redirect_uri": "invalid_grant", "code": "invalid_grant"} {
		bad := tokenRequest(code)
		bad[field] = strings.Repeat("x", 50)
		if r := e.exchange(bad); r.status < 400 || r.errCode() != want {
			t.Fatalf("%s: %d %s", field, r.status, r.raw)
		}
	}
	c := e.token(code)
	// Before the activation the key opens the setup only.
	e.expect(e.as(c, "GET", "/conversations", nil), 403, "CONNECTION_NOT_ACTIVE")
	e.expect(e.as(c, "GET", "/connection", nil), 200, "")
	c.hooks = e.listen(c)
	r = e.as(c, "POST", "/connection/activate", nil)
	e.expect(r, 200, "")
	n := r.data()["numbers"].([]any)
	if r.data()["status"] != "active" || len(n) != 1 || n[0].(map[string]any)["id"] != e.number || n[0].(map[string]any)["ai_replies"] != "messora" {
		t.Fatalf("activated: %s", r.raw)
	}
	e.expect(e.as(c, "POST", "/connection/activate", nil), 200, "")
	// Nothing outside the contract, whatever the key's scopes.
	for _, path := range []string{"/contacts", "/campaigns", "/channels/phone-numbers", "/tags"} {
		if r := e.as(c, "GET", path, nil); r.status != 403 {
			t.Fatalf("%s: %d %s", path, r.status, r.raw)
		}
	}
	// The connection's key and endpoint are not among the workspace's own.
	for _, path := range []string{"/api/v1/api-keys", "/api/v1/webhook-endpoints"} {
		r := e.do(call{method: "GET", path: path, token: e.tok})
		e.expect(r, 200, "")
		if len(r.list()) != 0 {
			t.Fatalf("%s: %s", path, r.raw)
		}
	}

	// A code used twice ends what the first use gave.
	e.expect(e.exchange(tokenRequest(code)), 400, "invalid_grant")
	e.expect(e.as(c, "GET", "/connection", nil), 401, "")
	if got := e.events(c, "connection.revoked"); len(got) != 1 || got[0]["reason"] != "disconnected" {
		t.Fatalf("revoked: %v", got)
	}
}

// A connection sees its open numbers only, in every operation and event.
func TestClickfixSeesOpenNumbersOnly(t *testing.T) {
	e := clickfixEnvOf(t)
	e.install()
	c := e.link(uuid.New(), e.number)
	const mine, other = "905551110001", "905551110002"
	e.inboundOn(testPNID, mine, "wamid.a1", "Merhaba")
	e.inboundOn(secondPNID, other, "wamid.b1", "Gizli")
	open, closed := e.conversationOn(e.number, mine), e.conversationOn(e.second, other)

	r := e.as(c, "GET", "/conversations", nil)
	e.expect(r, 200, "")
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["id"] != open {
		t.Fatalf("list: %s", r.raw)
	}
	for _, q := range []string{"?phone_number_id=" + e.second, "?contact_id=" + e.contactID(other), "?ids=" + closed, "?q=" + other, "?waiting=true&phone_number_id=" + e.second} {
		if r := e.as(c, "GET", "/conversations"+q, nil); r.status != 200 || len(r.list()) != 0 {
			t.Fatalf("%s: %d %s", q, r.status, r.raw)
		}
	}
	e.expect(e.as(c, "GET", "/conversations?cursor="+closed, nil), 422, "")
	text := map[string]any{"type": "text", "text": map[string]any{"body": "Selam"}, "sender": map[string]any{"kind": "agent"}}
	for _, x := range []struct {
		method, path string
		body         any
	}{{"GET", "", nil}, {"GET", "/messages", nil}, {"POST", "/messages", text}, {"POST", "/close", nil}, {"POST", "/reopen", nil}, {"GET", "/media/" + uuid.NewString(), nil}} {
		e.expect(e.as(c, x.method, "/conversations/"+closed+x.path, x.body), 404, "")
	}
	e.expect(e.as(c, "GET", "/conversations/"+open, nil), 200, "")
	e.expect(e.as(c, "GET", "/conversations/"+open+"/messages", nil), 200, "")
	e.expect(e.as(c, "GET", "/contacts/"+e.contactID(mine), nil), 200, "")
	e.expect(e.as(c, "GET", "/contacts/"+e.contactID(other), nil), 404, "")
	template := func(over map[string]any) map[string]any {
		b := map[string]any{"type": "template", "template": map[string]any{"name": "order_update", "language": "en"}, "sender": map[string]any{"kind": "agent"}}
		for k, v := range over {
			b[k] = v
		}
		return b
	}
	e.expect(e.as(c, "POST", "/messages", template(map[string]any{"to": "+905551110009"})), 422, "")
	e.expect(e.as(c, "POST", "/messages", template(map[string]any{"to": "+905551110009", "phone_number_id": e.second})), 404, "")
	e.expect(e.as(c, "POST", "/messages", template(map[string]any{"contact_id": e.contactID(other), "phone_number_id": e.number})), 404, "")
	e.expect(e.as(c, "POST", "/messages", template(map[string]any{"to": "+905551110009", "phone_number_id": e.number})), 202, "")
	if r := e.as(c, "GET", "/templates?phone_number_id="+e.number, nil); r.status != 200 || len(r.list()) != 2 {
		t.Fatalf("templates: %s", r.raw)
	}

	// The events: of the open number and its contacts only.
	got := e.events(c, "message.received")
	if len(got) != 1 || got[0]["conversation_id"] != open || got[0]["window_expires_at"] == nil || got[0]["media"] != nil || got[0]["campaign"] != nil {
		t.Fatalf("message.received: %v", got)
	}
	for _, id := range []string{open, closed} {
		e.expect(e.do(call{method: "POST", path: "/api/v1/conversations/" + id + "/close", token: e.tok}), 200, "")
	}
	if got := e.events(c, "conversation.closed"); len(got) != 1 || got[0]["actor"].(map[string]any)["connection_id"] != nil {
		t.Fatalf("conversation.closed: %v", got)
	}
	// What the connection does itself carries its id, so it closes nothing
	// again.
	e.expect(e.as(c, "POST", "/conversations/"+open+"/reopen", nil), 200, "")
	if got := e.events(c, "conversation.reopened"); len(got) != 1 || got[0]["actor"].(map[string]any)["connection_id"] != c.id {
		t.Fatalf("conversation.reopened: %v", got)
	}

	// The settings: a new version for every change; a closed number is gone.
	set := func(numbers ...any) resp {
		return e.do(call{method: "PATCH", path: "/api/v1/clickfix/connections/" + c.id, token: e.tok, body: map[string]any{"numbers": numbers}})
	}
	e.expect(set(map[string]any{"id": e.second, "ai_replies": "clickfix", "automations": "off"}), 200, "")
	up := e.events(c, "connection.updated")
	if len(up) == 0 {
		t.Fatal("no connection.updated")
	}
	last := up[len(up)-1]
	state := e.as(c, "GET", "/connection", nil)
	if last["settings_version"] != state.data()["settings_version"] || state.data()["numbers"].([]any)[0].(map[string]any)["ai_replies"] != "clickfix" {
		t.Fatalf("settings %v, state %s", last, state.raw)
	}
	e.expect(e.as(c, "GET", "/conversations/"+open, nil), 404, "")
	e.expect(e.as(c, "GET", "/conversations/"+closed, nil), 200, "")
	before := len(e.events(c, "message.received"))
	e.inboundOn(testPNID, mine, "wamid.a2", "Artık kapalı")
	if n := len(e.events(c, "message.received")); n != before {
		t.Fatalf("an event of a closed number arrived")
	}

	// Erasing a contact tells the connection; the trash does not.
	id := e.contactID(other)
	e.expect(e.do(call{method: "DELETE", path: "/api/v1/contacts/" + id, token: e.tok}), 204, "")
	if got := e.events(c, "contact.deleted"); len(got) != 0 {
		t.Fatalf("trash: %v", got)
	}
	e.expect(e.do(call{method: "DELETE", path: "/api/v1/contacts/" + id + "?erase=true", token: e.tok}), 204, "")
	if got := e.events(c, "contact.deleted"); len(got) != 1 || got[0]["contact_id"] != id {
		t.Fatalf("contact.deleted: %v", got)
	}
}

// One number belongs to one connection, also when two are activated at the
// same moment; reconnecting an organisation replaces its connection.
func TestClickfixNumberBelongsToOneConnection(t *testing.T) {
	e := clickfixEnvOf(t)
	e.install()
	a, b := uuid.New(), uuid.New()
	ca, cb := e.token(e.approve(clickfixRequest(a), e.number)), e.token(e.approve(clickfixRequest(b), e.number))
	ca.hooks, cb.hooks = e.listen(ca), e.listen(cb)
	res := make([]resp, 2)
	var wg sync.WaitGroup
	for i, c := range []clickfixConn{ca, cb} {
		wg.Go(func() { res[i] = e.as(c, "POST", "/connection/activate", nil) })
	}
	wg.Wait()
	codes := []int{res[0].status, res[1].status}
	slices.Sort(codes)
	if !slices.Equal(codes, []int{200, 409}) {
		t.Fatalf("activations: %s / %s", res[0].raw, res[1].raw)
	}
	won, org := ca, a
	if res[1].status == 200 {
		won, org = cb, b
	}
	e.want(1, `SELECT count(*) FROM clickfix_numbers WHERE active`)
	e.expect(e.decide(clickfixRequest(uuid.New()), e.number), 409, "number_in_use")

	// The same organisation again: the old connection lives until the new
	// one is active.
	again := e.token(e.approve(clickfixRequest(org), e.number, e.second))
	again.hooks = e.listen(again)
	e.expect(e.as(won, "GET", "/connection", nil), 200, "")
	e.expect(e.as(again, "POST", "/connection/activate", nil), 200, "")
	e.expect(e.as(won, "GET", "/connection", nil), 401, "")
	if got := e.events(won, "connection.revoked"); len(got) != 1 || got[0]["reason"] != "replaced" {
		t.Fatalf("replaced: %v", got)
	}

	// ClickFix ends it itself.
	r := e.as(again, "POST", "/connect/revoke", map[string]any{"connection_id": again.id})
	if r.status >= 300 {
		t.Fatalf("revoke: %d %s", r.status, r.raw)
	}
	e.expect(e.as(again, "GET", "/connection", nil), 401, "")
	e.want(0, `SELECT count(*) FROM clickfix_numbers WHERE active`)

	// Uninstalling ends every connection.
	last := e.link(uuid.New(), e.number)
	e.expect(e.do(call{method: "DELETE", path: clickfixPath + "/installation", token: e.tok, body: map[string]any{}}), 200, "")
	e.expect(e.as(last, "GET", "/connection", nil), 401, "")
	if got := e.events(last, "connection.revoked"); len(got) != 1 || got[0]["reason"] != "uninstalled" {
		t.Fatalf("uninstalled: %v", got)
	}
}

// one is the event of a message.
func one(t *testing.T, list []map[string]any, messageID any) map[string]any {
	t.Helper()
	var out map[string]any
	for _, d := range list {
		if d["message_id"] == messageID {
			if out != nil {
				t.Fatalf("message %v came twice", messageID)
			}
			out = d
		}
	}
	if out == nil {
		t.Fatalf("no event of message %v in %v", messageID, list)
	}
	return out
}

// Every message to the customer reaches the connection once with its author,
// campaigns excepted; the files of both directions are announced.
func TestClickfixMessageEvents(t *testing.T) {
	e := clickfixEnvOf(t)
	e.install()
	c := e.link(uuid.New(), e.number)
	e.inbound(testCustomer, "wamid.m1", "Merhaba", time.Now())
	conv := e.conversationOf(testCustomer)
	path := "/conversations/" + conv + "/messages"
	text := func(v string) map[string]any {
		return map[string]any{"type": "text", "text": map[string]any{"body": v}}
	}

	r := e.do(call{method: "POST", path: "/api/v1" + path, token: e.tok, body: text("Panelden")})
	e.expect(r, 202, "")
	sent := one(t, e.events(c, "message.sent"), r.data()["id"])
	author := sent["author"].(map[string]any)
	if author["system"] != "messora" || author["kind"] != "agent" || author["id"] == nil || author["name"] == "" || sent["text"] != "Panelden" ||
		sent["conversation_id"] != conv || sent["phone_number_id"] != e.number || sent["media"] != nil || sent["template"] != nil ||
		sent["contact"].(map[string]any)["phone"] != "+"+testCustomer {
		t.Fatalf("message.sent: %v", sent)
	}

	// A template names itself and its language.
	r = e.do(call{method: "POST", path: "/api/v1" + path, token: e.tok, body: map[string]any{"type": "template",
		"template": map[string]any{"name": "order_update", "language": "en"}}})
	e.expect(r, 202, "")
	if tp, _ := one(t, e.events(c, "message.sent"), r.data()["id"])["template"].(map[string]any); tp["name"] != "order_update" || tp["language"] != "en" {
		t.Fatalf("template: %v", tp)
	}

	// A file: pending in message.received, then stored; a file that cannot
	// be had is told too.
	e.meta.AddMedia("media-1", "image/jpeg", []byte("\xff\xd8\xff fake jpeg"))
	for _, id := range []string{"media-1", "media-gone"} {
		if code := e.webhook(whatsapptest.InboundMedia(testPNID, testCustomer, "wamid."+id, "image", id, "image/jpeg", "", time.Now())); code != 200 {
			t.Fatal(code)
		}
	}
	// The events come in any order.
	received := func(wamid string) map[string]any {
		for _, d := range e.events(c, "message.received") {
			if d["wamid"] == wamid {
				return d
			}
		}
		t.Fatalf("no message.received of %s", wamid)
		return nil
	}
	withFile := received("wamid.media-1")
	file, gone := withFile["media"].(map[string]any), received("wamid.media-gone")["media"].(map[string]any)
	if file["status"] != "pending" || file["mime_type"] != "image/jpeg" {
		t.Fatalf("media: %v", file)
	}
	if err := e.svc.messaging.DownloadMedia(e.ctx(), uuid.MustParse(file["id"].(string))); err != nil {
		t.Fatal(err)
	}
	_ = e.svc.messaging.DownloadMedia(e.ctx(), uuid.MustParse(gone["id"].(string)))
	stored := one(t, e.events(c, "message.media_stored"), withFile["message_id"])
	if m := stored["media"].(map[string]any); stored["conversation_id"] != conv || m["id"] != file["id"] || m["status"] != "stored" || m["size_bytes"] != float64(13) {
		t.Fatalf("media_stored: %v", stored)
	}

	// A campaign's message is no message.sent; the customer's answer to it
	// carries the campaign and its content.
	before := len(e.events(c, "message.sent"))
	campaign := e.campaignReached(e.number, "Yaz", time.Now().Add(-time.Minute))
	e.exec(`UPDATE messages SET wamid = 'wamid.camp' WHERE campaign_id = $1`, campaign)
	if n := len(e.events(c, "message.sent")); n != before {
		t.Fatal("a campaign's message was announced")
	}
	if code := e.webhook(whatsapptest.InboundReply(testPNID, testCustomer, "wamid.answer", "wamid.camp", "İlgileniyorum", time.Now())); code != 200 {
		t.Fatal(code)
	}
	answer := received("wamid.answer")
	if ca, _ := answer["campaign"].(map[string]any); ca["id"] != campaign || ca["name"] != "Yaz" || ca["text"] == "" {
		t.Fatalf("campaign: %v", answer)
	}
}

// if_last_message_id: of two agents who answer at the same moment one is
// told what the other wrote; a new customer message stops nobody.
func TestClickfixConversationAdvanced(t *testing.T) {
	e := clickfixEnvOf(t)
	e.install()
	c := e.link(uuid.New(), e.number)
	e.inbound(testCustomer, "wamid.m1", "Merhaba", time.Now())
	conv := e.conversationOf(testCustomer)
	path := "/conversations/" + conv + "/messages"
	last := func() string {
		r := e.as(c, "GET", path, nil)
		e.expect(r, 200, "")
		return r.list()[0].(map[string]any)["id"].(string)
	}
	seen := last()
	body := func(v string) map[string]any {
		return map[string]any{"type": "text", "text": map[string]any{"body": v}, "if_last_message_id": seen}
	}
	e.inbound(testCustomer, "wamid.m2", "Orada mısınız?", time.Now())

	res := make([]resp, 2)
	var wg sync.WaitGroup
	wg.Go(func() {
		b := body("ClickFix'ten")
		b["sender"] = map[string]any{"kind": "agent", "id": "cf-1", "name": "Ali"}
		res[0] = e.as(c, "POST", path, b)
	})
	wg.Go(func() {
		res[1] = e.do(call{method: "POST", path: "/api/v1" + path, token: e.tok, body: body("Panelden")})
	})
	wg.Wait()
	won, lost := res[0], res[1]
	if won.status != 202 {
		won, lost = lost, won
	}
	e.expect(won, 202, "")
	e.expect(lost, 409, "CONVERSATION_ADVANCED")
	adv := lost.body["error"].(map[string]any)["advanced"].(map[string]any)
	if adv["message_id"] != won.data()["id"] || adv["occurred_at"] == nil || adv["author"].(map[string]any)["kind"] == nil {
		t.Fatalf("advanced: %s", lost.raw)
	}
	e.want(1, `SELECT count(*) FROM messages WHERE direction = 'outbound'`)
	// "Yine de gönder": without the field.
	b := body("Yine de")
	b["sender"] = map[string]any{"kind": "agent"}
	delete(b, "if_last_message_id")
	e.expect(e.as(c, "POST", path, b), 202, "")
	b["if_last_message_id"] = uuid.NewString()
	e.expect(e.as(c, "POST", path, b), 422, "")
}

// in is ClickFix's view of another workspace of the same server, with one
// number of its own.
func (e *clickfixEnv) in(slug, waba, pnid string) *clickfixEnv {
	e.t.Helper()
	h := e.tenant(slug)
	h.allowLocalReceivers()
	h.meta.AddPhoneNumber(waba, whatsapp.PhoneNumber{ID: pnid, DisplayPhoneNumber: "+1 555-010-0009", VerifiedName: "Acme B", QualityRating: "GREEN"})
	o := &clickfixEnv{harness: h, tok: h.setupOwnerAs("owner@" + slug + ".test")}
	r := h.do(call{method: "POST", path: "/api/v1/channels/accounts", token: o.tok, body: map[string]any{
		"name": slug, "waba_id": waba, "app_id": testAppID, "app_secret": testAppSecret, "access_token": testToken}})
	h.expect(r, 201, "")
	if err := h.pool.QueryRow(h.ctx(), `SELECT id::text FROM phone_numbers`).Scan(&o.number); err != nil {
		h.t.Fatal(err)
	}
	return o
}

// One organisation connected to two workspaces, the same customer in both:
// each connection sees and writes in its own workspace alone.
func TestClickfixTwoWorkspaces(t *testing.T) {
	a := clickfixEnvOf(t)
	b := a.in("clickfixb", "900000000000009", "200000000000009")
	a.install()
	b.install()
	if _, err := a.owner.Exec(context.Background(), `UPDATE extension_settings SET workspace_ids = ARRAY[$1, $2]::uuid[] WHERE key = 'clickfix'`, a.tenantID, b.tenantID); err != nil {
		t.Fatal(err)
	}
	org := uuid.New()
	ca, cb := a.link(org, a.number), b.link(org, b.number)
	if ca.id == cb.id {
		t.Fatal("one connection for two workspaces")
	}
	a.inboundOn(testPNID, "905551112299", "wamid.two-a", "A için")
	// B's own app would call B's own webhook address; it is stored there.
	if _, err := b.pool.Exec(b.ctx(), `INSERT INTO webhook_events (payload_sha256, body) VALUES (sha256('two-b'), $1)`,
		whatsapptest.ForWABA("900000000000009", whatsapptest.InboundText("200000000000009", "905551112299", "wamid.two-b", "B için", "Müşteri", time.Now()))); err != nil {
		t.Fatal(err)
	}
	b.processWebhooks()
	for _, c := range []struct {
		e    *clickfixEnv
		conn clickfixConn
		text string
	}{{a, ca, "A için"}, {b, cb, "B için"}} {
		got := c.e.events(c.conn, "message.received")
		if len(got) != 1 || got[0]["text"] != c.text || got[0]["phone_number_id"] != c.e.number {
			t.Fatalf("%s: %v", c.text, got)
		}
		list := c.e.as(c.conn, "GET", "/conversations", nil)
		c.e.expect(list, 200, "")
		if len(list.list()) != 1 {
			t.Fatalf("%s: %s", c.text, list.raw)
		}
	}
	// A's key does not open B's conversation, nor write on its number.
	foreign := b.conversationOn(b.number, "905551112299")
	a.expect(a.as(ca, "GET", "/conversations/"+foreign, nil), 404, "")
	a.expect(a.as(ca, "POST", "/messages", map[string]any{"to": "+905551112299", "phone_number_id": b.number, "type": "text", "text": map[string]any{"body": "x"}, "sender": map[string]any{"kind": "agent"}}), 404, "")
	// Ending one leaves the other.
	a.expect(a.do(call{method: "DELETE", path: "/api/v1/clickfix/connections/" + ca.id, token: a.tok}), 204, "")
	a.expect(a.as(ca, "GET", "/connection", nil), 401, "")
	b.expect(b.as(cb, "GET", "/connection", nil), 200, "")
}

// What ends without anybody ending it: a connection nobody activates, and
// one whose workspace's plan no longer has what it needs.
func TestClickfixEndsByItself(t *testing.T) {
	e := clickfixEnvOf(t)
	e.install()
	idle := e.token(e.approve(clickfixRequest(uuid.New()), e.second))
	live := e.link(uuid.New(), e.number)
	tick := func() {
		t.Helper()
		if err := e.svc.clickfix.Tick(e.ctx()); err != nil {
			t.Fatal(err)
		}
	}
	tick()
	e.expect(e.as(idle, "GET", "/connection", nil), 200, "")
	e.expect(e.as(live, "GET", "/connection", nil), 200, "")

	e.exec(`UPDATE clickfix_connections SET activate_before = now() - interval '1 second' WHERE status = 'pending'`)
	tick()
	e.expect(e.as(idle, "GET", "/connection", nil), 401, "")
	e.expect(e.as(live, "GET", "/connection", nil), 200, "")

	e.setPlan(e.tenantID, "growth", `{"features":{"webhooks":false}}`)
	tick()
	e.expect(e.as(live, "GET", "/connection", nil), 401, "")
	if got := e.events(live, "connection.revoked"); len(got) != 1 || got[0]["reason"] != "plan" {
		t.Fatalf("plan: %v", got)
	}
	e.want(0, `SELECT count(*) FROM clickfix_numbers WHERE active`)
}

// Closing and reopening from ClickFix tell once who did it; saying again
// what is so already tells nothing, so two sides never answer each other.
func TestClickfixCloseDoesNotLoop(t *testing.T) {
	e := clickfixEnvOf(t)
	e.install()
	c := e.link(uuid.New(), e.number)
	e.inboundOn(testPNID, "905551112299", "wamid.loop", "Merhaba")
	path := "/conversations/" + e.conversationOn(e.number, "905551112299")
	for range 2 {
		r := e.as(c, "POST", path+"/close", nil)
		if r.status >= 500 {
			t.Fatal(r.raw)
		}
	}
	closed := e.events(c, "conversation.closed")
	if len(closed) != 1 || closed[0]["actor"].(map[string]any)["connection_id"] != c.id {
		t.Fatalf("closed: %v", closed)
	}
	for range 2 {
		r := e.as(c, "POST", path+"/reopen", nil)
		if r.status >= 500 {
			t.Fatal(r.raw)
		}
	}
	if got := e.events(c, "conversation.reopened"); len(got) != 1 || got[0]["actor"].(map[string]any)["connection_id"] != c.id {
		t.Fatalf("reopened: %v", got)
	}
	// Closed in Messora, opened by the customer: nobody's connection.
	e.expect(e.do(call{method: "POST", path: "/api/v1" + path + "/close", token: e.tok}), 200, "")
	e.inboundOn(testPNID, "905551112299", "wamid.loop2", "Bir şey daha")
	if got := e.events(c, "conversation.closed"); len(got) != 2 {
		t.Fatalf("closed in Messora: %v", got)
	}
	if got := e.events(c, "conversation.reopened"); len(got) != 2 || got[1]["actor"].(map[string]any)["type"] != "system" {
		t.Fatalf("reopened by the customer: %v", got)
	}
}
