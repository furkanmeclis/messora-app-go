//go:build integration

package app

import (
	"context"
	"encoding/csv"
	"encoding/json"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// Sending to people WhatsApp only names by a business-scoped user id
// (BSUID), and showing them. The webhook and campaign harness lives in this
// package, so these tests of messaging, campaigns and contacts do too.

// userIDContact receives a message from a person without a phone number and
// returns their contact.
func (h *harness) userIDContact(userID, username, wamid string) string {
	h.t.Helper()
	h.inboundFrom(whatsapptest.Sender{UserID: userID, Username: username}, wamid, "Merhaba")
	return h.messageContact(wamid)
}

func (h *harness) threadOf(contact string) string {
	h.t.Helper()
	var id string
	if err := h.pool.QueryRow(h.ctx(), "SELECT id::text FROM conversations WHERE contact_id = $1", contact).Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	return id
}

func (h *harness) replyTo(token, contact string, body map[string]any) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: "/api/v1/conversations/" + h.threadOf(contact) + "/messages", token: token, body: body})
}

func textBody(s string) map[string]any {
	return map[string]any{"type": "text", "text": map[string]any{"body": s}}
}

// lastSent is the last request the fake Meta saw.
func (h *harness) lastSent() whatsapptest.Sent {
	h.t.Helper()
	s := h.meta.Sent()
	if len(s) == 0 {
		h.t.Fatal("nothing was sent to Meta")
	}
	return s[len(s)-1]
}

// wantRecipient checks a request addresses a user id the way Meta needs it.
func wantRecipient(t *testing.T, s whatsapptest.Sent, userID string) {
	t.Helper()
	var raw map[string]any
	if err := json.Unmarshal(s.Raw, &raw); err != nil {
		t.Fatal(err)
	}
	if _, has := raw["to"]; has || raw["recipient"] != userID || raw["recipient_type"] != "individual" {
		t.Fatalf("request: %s", s.Raw)
	}
}

// addAuthTemplate adds an approved authentication template with otpType.
func (h *harness) addAuthTemplate(name, otpType string) {
	h.t.Helper()
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
		SELECT id, $1, $1, 'en', 'AUTHENTICATION', 'APPROVED', jsonb_build_array(
			jsonb_build_object('type', 'BODY', 'text', '*{{1}}* is your verification code.'),
			jsonb_build_object('type', 'BUTTONS', 'buttons', jsonb_build_array(
				jsonb_build_object('type', 'OTP', 'otp_type', $2::text, 'text', 'Copy code'))))
		FROM whatsapp_accounts`, name, otpType); err != nil {
		h.t.Fatal(err)
	}
	h.metaHasTemplates()
}

func (h *harness) tagAudience(contacts ...string) string {
	h.t.Helper()
	var tag string
	if err := h.pool.QueryRow(h.ctx(), "INSERT INTO tags (name) VALUES ('bsuid') RETURNING id::text").Scan(&tag); err != nil {
		h.t.Fatal(err)
	}
	for _, c := range contacts {
		if _, err := h.pool.Exec(h.ctx(), "INSERT INTO contact_tags (contact_id, tag_id) VALUES ($1, $2)", c, tag); err != nil {
			h.t.Fatal(err)
		}
	}
	return tag
}

func TestPhonelessContactGetsMessageAsRecipient(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	c := h.userIDContact("TR.u1x9", "ayse", "wamid.s1")

	// A reply from the inbox.
	r := h.replyTo(owner, c, textBody("Merhaba Ayşe"))
	h.expect(r, 202, "")
	id := r.data()["id"].(string)
	if err := h.deliver(id); err != nil {
		t.Fatal(err)
	}
	wantRecipient(t, h.lastSent(), "TR.u1x9")
	if m := h.message(owner, id); m["status"] != "sent" && m["status"] != "accepted" || m["to"] != "" || m["wa_user_id"] != "TR.u1x9" {
		t.Fatalf("message: %v", m)
	}

	// The public API names the contact instead of a phone number.
	r = h.send(owner, map[string]any{"contact_id": c, "type": "template", "template": map[string]any{"name": "order_update", "language": "en"}})
	h.expect(r, 202, "")
	if err := h.deliver(r.data()["id"].(string)); err != nil {
		t.Fatal(err)
	}
	wantRecipient(t, h.lastSent(), "TR.u1x9")

	// Exactly one of the two.
	h.expect(h.send(owner, textBody("x")), 422, "VALIDATION_ERROR")
	both := textBody("x")
	both["to"], both["contact_id"] = "+"+testCustomer, c
	h.expect(h.send(owner, both), 422, "VALIDATION_ERROR")
	unknown := textBody("x")
	unknown["contact_id"] = uuid.NewString()
	h.expect(h.send(owner, unknown), 422, "VALIDATION_ERROR")
	// Nobody became a contact on the way.
	if n := h.count("SELECT count(*) FROM contacts"); n != 1 {
		t.Fatalf("%d contacts", n)
	}

	// Opt-outs hold without a phone.
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contacts SET opted_out_at = now() + interval '2 seconds' WHERE id = $1", c); err != nil {
		t.Fatal(err)
	}
	h.expect(h.replyTo(owner, c, textBody("Orada mısınız?")), 422, "CONTACT_OPTED_OUT")
}

// Automations answer a contact without a phone too.
func TestPhonelessContactGetsAutomationReply(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.automation(owner, map[string]any{"name": "Echo", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "reply", "text": "Hoş geldiniz"}}})
	h.userIDContact("TR.auto1", "", "wamid.a1")
	h.drain()
	wantRecipient(t, h.lastSent(), "TR.auto1")
}

func TestPhoneIsPreferredOverUserID(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.both1", Username: "ayse"}, "wamid.p1", "Merhaba")
	c := h.messageContact("wamid.p1")
	r := h.replyTo(owner, c, textBody("Merhaba"))
	h.expect(r, 202, "")
	if err := h.deliver(r.data()["id"].(string)); err != nil {
		t.Fatal(err)
	}
	if s := h.lastSent(); s.Message.To != testCustomer || s.Message.Recipient != "" {
		t.Fatalf("request: %s", s.Raw)
	}

	// A contact whose phone became known while the message waited gets it at
	// the number.
	u := h.userIDContact("TR.later1", "", "wamid.p2")
	r = h.replyTo(owner, u, textBody("Merhaba"))
	h.expect(r, 202, "")
	h.inboundFrom(whatsapptest.Sender{WaID: "905551119988", UserID: "TR.later1"}, "wamid.p3", "Numaram bu")
	if err := h.deliver(r.data()["id"].(string)); err != nil {
		t.Fatal(err)
	}
	if s := h.lastSent(); s.Message.To != "905551119988" || s.Message.Recipient != "" {
		t.Fatalf("request: %s", s.Raw)
	}
}

// 131062: Meta does not take this message for a user id. The message fails
// for good, with the code the clients explain, and the account is fine.
func TestUserIDNotAllowedFailsTheMessageOnly(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	c := h.userIDContact("TR.u1x9", "ayse", "wamid.n1")
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 131062})
	r := h.replyTo(owner, c, textBody("Merhaba"))
	h.expect(r, 202, "")
	id := r.data()["id"].(string)
	if err := h.deliver(id); err != nil {
		t.Fatal(err)
	}
	m := h.message(owner, id)
	if m["status"] != "failed" || m["error_code"] != "131062" || m["failure_class"] != "rejected_by_meta" {
		t.Fatalf("message: %v", m)
	}
	if x := whatsapp.ExplainParts(131062, 0, "", "", ""); x.Key != "recipient_id_not_allowed" {
		t.Fatalf("explanation: %+v", x)
	}
	if n := h.count("SELECT count(*) FROM whatsapp_accounts WHERE status = 'active' AND last_error IS NULL"); n != 1 {
		t.Fatal("the account was flagged")
	}
	// The next message goes out.
	r = h.replyTo(owner, c, textBody("Tekrar"))
	h.expect(r, 202, "")
	if err := h.deliver(r.data()["id"].(string)); err != nil {
		t.Fatal(err)
	}
	wantRecipient(t, h.lastSent(), "TR.u1x9")
}

// One-tap, zero-tap and copy-code templates need a phone number: refused in
// the composer and the API, skipped by campaigns with their own reason.
func TestAuthenticationTemplateNeedsPhone(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	c := h.userIDContact("TR.u1x9", "ayse", "wamid.o1")
	h.inbound(testCustomer, "wamid.o2", "Merhaba", time.Now())
	phone := h.contactID("+" + testCustomer)
	tag := h.tagAudience(c, phone)
	for name, otp := range map[string]string{"otp_copy": "COPY_CODE", "otp_one": "ONE_TAP", "otp_zero": "ZERO_TAP"} {
		h.addAuthTemplate(name, otp)
		body := map[string]any{"type": "template", "template": map[string]any{"name": name, "language": "en",
			"params": map[string]any{"otp_code": "123456"}}}
		h.expect(h.replyTo(owner, c, body), 422, "TEMPLATE_NEEDS_PHONE")
		h.expect(h.send(owner, map[string]any{"contact_id": c, "type": "template",
			"template": map[string]any{"name": name, "language": "en"}}), 422, "TEMPLATE_NEEDS_PHONE")
		r := h.do(call{method: "POST", path: "/api/v1/campaigns/preflight", token: owner, body: map[string]any{
			"audience": map[string]any{"tag_id": tag}, "template_name": name, "template_language": "en"}})
		h.expect(r, 200, "")
		wantBlocked(t, r.data(), 1, map[string]float64{"authentication_needs_phone": 1})
		r = h.do(call{method: "POST", path: "/api/v1/campaigns/forecast", token: owner, body: map[string]any{
			"audience": map[string]any{"tag_id": tag}, "template_name": name, "template_language": "en"}})
		h.expect(r, 200, "")
		if r.data()["eligible"] != float64(1) || r.data()["limit"].(map[string]any)["counting"] != float64(0) {
			t.Fatalf("forecast: %s", r.raw)
		}
	}
	if n := len(h.meta.Sent()); n != 0 {
		t.Fatalf("%d requests reached Meta", n)
	}
	// The customer with a number still gets the code.
	h.expect(h.replyTo(owner, phone, map[string]any{"type": "template", "template": map[string]any{"name": "otp_copy", "language": "en",
		"params": map[string]any{"otp_code": "123456"}}}), 202, "")

	// A campaign skips the other one and completes.
	id := h.newCampaign(owner, map[string]any{"name": "Codes", "template_name": "otp_copy", "template_language": "en",
		"audience": map[string]any{"tag_id": tag}, "template_params": map[string]any{"otp_code": "123456"}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner}), 200, "")
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("campaign %s", st)
	}
	if n := h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND contact_id = $2 AND state = 'skipped' AND skip_reason = 'authentication_needs_phone'", id, c); n != 1 {
		t.Fatal("the contact without a phone was not skipped with its reason")
	}
}

func wantBlocked(t *testing.T, p map[string]any, eligible float64, want map[string]float64) {
	t.Helper()
	got, sum := map[string]float64{}, float64(0)
	for _, x := range p["blocked_reasons"].([]any) {
		m := x.(map[string]any)
		got[m["reason"].(string)] = m["count"].(float64)
		sum += m["count"].(float64)
	}
	if p["eligible"] != eligible || p["blocked"] != sum || len(got) != len(want) {
		t.Fatalf("preflight: %v", p)
	}
	for k, n := range want {
		if got[k] != n {
			t.Fatalf("%s: %v, want %v (%v)", k, got[k], n, p)
		}
	}
}

// Only a username, or a user id of another business portfolio: nothing can
// be sent, said before Meta is called.
func TestContactWithoutUsableUserIDCannotBeSentTo(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	onlyName := h.userIDContact("", "mehmet", "wamid.x1")
	foreign := h.userIDContact("TR.foreign1", "", "wamid.x2")
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contact_identities SET business_portfolio_id = '999999' WHERE contact_id = $1", foreign); err != nil {
		t.Fatal(err)
	}
	for _, c := range []string{onlyName, foreign} {
		r := h.replyTo(owner, c, textBody("Merhaba"))
		h.expect(r, 422, "CONTACT_NOT_REACHABLE")
		h.expect(h.send(owner, map[string]any{"contact_id": c, "type": "template",
			"template": map[string]any{"name": "order_update", "language": "en"}}), 422, "CONTACT_NOT_REACHABLE")
	}
	// A user id that stops being usable while the message waits.
	c := h.userIDContact("TR.gone1", "", "wamid.x3")
	r := h.replyTo(owner, c, textBody("Merhaba"))
	h.expect(r, 202, "")
	if _, err := h.pool.Exec(h.ctx(), "DELETE FROM contact_identities WHERE contact_id = $1", c); err != nil {
		t.Fatal(err)
	}
	if err := h.deliver(r.data()["id"].(string)); err != nil {
		t.Fatal(err)
	}
	if m := h.message(owner, r.data()["id"].(string)); m["status"] != "failed" || m["error_code"] != "CONTACT_NOT_REACHABLE" || m["error_title"] == "" {
		t.Fatalf("message: %v", m)
	}
	if n := len(h.meta.Sent()); n != 0 {
		t.Fatalf("%d requests reached Meta", n)
	}
	// Only the portfolio's parent id: Meta takes that one too.
	p := h.userIDContact("TR.child1", "", "wamid.x4")
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contact_identities SET kind = 'parent_bsuid', value = 'TR.ENT.parent1' WHERE contact_id = $1", p); err != nil {
		t.Fatal(err)
	}
	r = h.replyTo(owner, p, textBody("Merhaba"))
	h.expect(r, 202, "")
	if err := h.deliver(r.data()["id"].(string)); err != nil {
		t.Fatal(err)
	}
	wantRecipient(t, h.lastSent(), "TR.ENT.parent1")
}

func TestCampaignReachesPhonelessContacts(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	a := h.userIDContact("TR.c1", "ayse", "wamid.c1")
	b := h.userIDContact("TR.c2", "", "wamid.c2")
	out := h.userIDContact("TR.c3", "", "wamid.c3")
	onlyName := h.userIDContact("", "mehmet", "wamid.c4")
	h.inbound(testCustomer, "wamid.c5", "Merhaba", time.Now())
	phone := h.contactID("+" + testCustomer)
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contacts SET opted_out_at = now() WHERE id = $1", out); err != nil {
		t.Fatal(err)
	}
	tag := h.tagAudience(a, b, out, onlyName, phone)

	r := h.do(call{method: "POST", path: "/api/v1/campaigns/preflight", token: owner, body: map[string]any{
		"audience": map[string]any{"tag_id": tag}, "template_name": "order_update", "template_language": "en"}})
	h.expect(r, 200, "")
	wantBlocked(t, r.data(), 3, map[string]float64{"opted_out": 1, "no_whatsapp_id": 1})

	id := h.createCampaign(owner, tag, 10, nil)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner}), 200, "")
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("campaign %s", st)
	}
	h.assertExactlyOnce(id, 3)
	var to, ids []string
	for _, s := range h.meta.Sent() {
		if s.Message.To != "" {
			to = append(to, s.Message.To)
		} else {
			wantRecipient(t, s, s.Message.Recipient)
			ids = append(ids, s.Message.Recipient)
		}
	}
	slices.Sort(ids)
	if !slices.Equal(to, []string{testCustomer}) || !slices.Equal(ids, []string{"TR.c1", "TR.c2"}) {
		t.Fatalf("to %v, recipients %v", to, ids)
	}

	// Every contact is a recipient of its own, shown with its WhatsApp name.
	r = h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/recipients", token: owner})
	h.expect(r, 200, "")
	seen := map[string]map[string]any{}
	for _, x := range r.list() {
		seen[x.(map[string]any)["contact_id"].(string)] = x.(map[string]any)
	}
	if len(seen) != 5 || seen[a]["phone"] != "" || seen[a]["wa_username"] != "ayse" || seen[b]["wa_user_id"] != "TR.c2" ||
		seen[onlyName]["skip_reason"] != "no_whatsapp_id" || seen[out]["skip_reason"] != "opted_out" || seen[phone]["phone"] != "+"+testCustomer {
		t.Fatalf("recipients: %s", r.raw)
	}
	// Materialising again (a retried task) adds nobody twice.
	if n := h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1", id); n != 5 {
		t.Fatalf("%d recipients", n)
	}
	if _, err := h.pool.Exec(h.ctx(), "UPDATE campaigns SET status = 'preparing', materialize_cursor = NULL, finished_at = NULL WHERE id = $1", id); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.campaigns.Materialize(h.ctx(), uuid.MustParse(id)); err != nil {
		t.Fatal(err)
	}
	if n := h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1", id); n != 5 {
		t.Fatalf("%d recipients after materialising again", n)
	}
}

func TestPhonelessContactIsShownAndFound(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.allowLocalReceivers()
	h.createEndpoint(owner, newHookReceiver(t), "message.received")
	c := h.userIDContact("TR.u1x9", "ayse.demir", "wamid.w1")
	h.inbound(testCustomer, "wamid.w2", "Merhaba", time.Now())

	want := func(where string, m map[string]any) {
		t.Helper()
		if m["phone"] != "" || m["wa_user_id"] != "TR.u1x9" || m["wa_username"] != "ayse.demir" {
			t.Fatalf("%s: %v", where, m)
		}
	}
	r := h.do(call{method: "GET", path: "/api/v1/contacts/" + c, token: owner})
	h.expect(r, 200, "")
	want("contact", r.data())
	// A contact with a phone has the fields too, empty.
	r = h.do(call{method: "GET", path: "/api/v1/contacts/" + h.contactID("+"+testCustomer), token: owner})
	if r.data()["wa_user_id"] != "" || r.data()["wa_username"] != "" {
		t.Fatalf("phone contact: %s", r.raw)
	}
	for _, q := range []string{"@ayse", "ayse.demir", "@AYSE.Demir"} {
		r = h.do(call{method: "GET", path: "/api/v1/contacts?q=" + url.QueryEscape(q), token: owner})
		h.expect(r, 200, "")
		if len(r.list()) != 1 {
			t.Fatalf("contacts %q: %s", q, r.raw)
		}
		want("contact list", r.list()[0].(map[string]any))
		cs := h.conversations(owner, "?q="+url.QueryEscape(q))
		if len(cs) != 1 {
			t.Fatalf("conversations %q: %v", q, cs)
		}
		want("conversation", cs[0]["contact"].(map[string]any))
		if d := h.search(owner, q); !hasHit(d, "contacts:@ayse.demir") {
			t.Fatalf("search %q: %v", q, hitTitles(d))
		}
	}
	// "@" alone is no username search that matches everyone.
	if r = h.do(call{method: "GET", path: "/api/v1/contacts?q=" + url.QueryEscape("@"), token: owner}); len(r.list()) != 0 {
		t.Fatalf("@: %s", r.raw)
	}

	// The outgoing webhook event of their message names the person.
	var contact struct {
		Phone      *string `json:"phone"`
		WaUserID   string  `json:"wa_user_id"`
		WaUsername string  `json:"wa_username"`
	}
	var raw []byte
	if err := h.pool.QueryRow(h.ctx(), `SELECT payload->'data'->'contact' FROM outgoing_webhook_events
		WHERE type = 'message.received' AND payload->'data'->>'wamid' = 'wamid.w1'`).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(raw, &contact); err != nil || contact.Phone == nil || *contact.Phone != "" ||
		contact.WaUserID != "TR.u1x9" || contact.WaUsername != "ayse.demir" {
		t.Fatalf("webhook contact: %v %s", err, raw)
	}

	// The export has the columns; the old ones keep their places.
	status, body, _ := h.raw("GET", "/api/v1/contact-exports", owner, "", nil)
	rows, err := csv.NewReader(strings.NewReader(string(body))).ReadAll()
	if status != 200 || err != nil || len(rows) != 3 {
		t.Fatalf("export: %d %v %s", status, err, body)
	}
	id, name := slices.Index(rows[0], "wa_user_id"), slices.Index(rows[0], "wa_username")
	if rows[0][0] != "phone" || rows[0][11] != "created_at" || id < 12 || name < 12 {
		t.Fatalf("header: %v", rows[0])
	}
	if !slices.ContainsFunc(rows[1:], func(row []string) bool {
		return row[0] == "" && row[id] == "TR.u1x9" && row[name] == "ayse.demir"
	}) {
		t.Fatalf("export: %s", body)
	}
}

// A negated phone filter keeps the people without a phone.
func TestNegatedPhoneFilterKeepsPhonelessContacts(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.userIDContact("TR.u1x9", "ayse", "wamid.g1")
	h.inbound(testCustomer, "wamid.g2", "Merhaba", time.Now())
	h.inbound("14155550199", "wamid.g3", "Hi", time.Now())
	count := func(def map[string]any) any {
		r := h.do(call{method: "POST", path: "/api/v1/segments/preview", token: owner, body: map[string]any{"definition": def}})
		h.expect(r, 200, "")
		return r.data()["count"]
	}
	rule := func(op string, v any) map[string]any {
		m := map[string]any{"field": "phone", "operator": op}
		if v != nil {
			m["value"] = v
		}
		return m
	}
	not := func(m map[string]any) map[string]any { m["not"] = true; return m }
	for _, tc := range []struct {
		name string
		def  map[string]any
		want float64
	}{
		{"not starts_with", not(rule("starts_with", "+90")), 2},
		{"not contains", not(rule("contains", "90")), 2},
		{"not eq", not(rule("eq", "+"+testCustomer)), 2},
		{"not in", not(rule("in", []string{"+" + testCustomer})), 2},
		{"not group", map[string]any{"op": "or", "not": true, "rules": []any{rule("starts_with", "+90"), rule("starts_with", "+1")}}, 1},
		{"neq", rule("neq", "+"+testCustomer), 2},
		{"is_set", rule("is_set", nil), 2},
		{"is_not_set", rule("is_not_set", nil), 1},
		{"starts_with", rule("starts_with", "+90"), 1},
	} {
		if got := count(tc.def); got != tc.want {
			t.Errorf("%s: %v, want %v", tc.name, got, tc.want)
		}
	}
}

// A stop word from someone without a phone is a partner opt-out of that
// person, and holds once their phone is known.
func TestPhonelessStopWordIsPartnerOptOut(t *testing.T) {
	h := newHarness(t)
	_, key := h.partnerSetup()
	h.partnerHooks(key, newHookReceiver(t))
	h.partnerCustomer("acc-a", partnerGrant{10, time.Now().Add(time.Hour)})
	r := h.do(call{method: "GET", path: "/api/v1/partner/numbers", token: key})
	number := r.list()[0].(map[string]any)["id"].(string)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/numbers/" + number + "/notification-mode", token: key,
		body: map[string]any{"enabled": true}}), 200, "")

	h.inboundFrom(whatsapptest.Sender{UserID: "TR.stop1", Username: "ayse"}, "wamid.st1", "DUR")
	c := h.messageContact("wamid.st1")
	ev := h.partnerEvents("recipient.opted_out")
	if len(ev) != 1 || ev[0]["phone"] != "" || ev[0]["wa_user_id"] != "TR.stop1" || ev[0]["wa_username"] != "ayse" {
		t.Fatalf("opted_out: %v", ev)
	}
	if re := h.partnerEvents("reply.received"); len(re) != 1 || re[0]["from"] != "" || re[0]["from_user_id"] != "TR.stop1" {
		t.Fatalf("reply.received: %v", re)
	}
	list := h.do(call{method: "GET", path: "/api/v1/partner/opt-outs", token: key})
	h.expect(list, 200, "")
	if len(list.list()) != 1 || list.list()[0].(map[string]any)["wa_user_id"] != "TR.stop1" {
		t.Fatalf("opt-outs: %s", list.raw)
	}
	// The word again is one opt-out.
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.stop1", Username: "ayse"}, "wamid.st2", "DUR")
	if list = h.do(call{method: "GET", path: "/api/v1/partner/opt-outs", token: key}); len(list.list()) != 1 {
		t.Fatalf("opt-outs: %s", list.raw)
	}

	// WhatsApp tells the phone later: sends to it are refused.
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.stop1"}, "wamid.st3", "Merhaba")
	if h.messageContact("wamid.st3") != c {
		t.Fatal("another contact")
	}
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contacts SET opted_out_at = NULL, service_consent = 'unknown', marketing_consent = 'unknown' WHERE id = $1", c); err != nil {
		t.Fatal(err)
	}
	send := invoice(map[string]any{"external_id": "acc-a"}, "+"+testCustomer)
	h.expect(h.partnerSend(key, "stop-word-1", send), 422, "RECIPIENT_OPTED_OUT")
	// The provider lifts it by phone.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/partner/opt-outs?phone=" + url.QueryEscape("+"+testCustomer), token: key}), 204, "")
	h.expect(h.partnerSend(key, "stop-word-2", send), 202, "")
}

// The contact quota counts a person without a phone once, and a new period
// opens with them.
func TestContactQuotaCountsPhonelessContacts(t *testing.T) {
	h := newHarness(t)
	h.connect()
	ctx := h.ctx()
	if _, err := h.pool.Exec(ctx, `INSERT INTO contact_quota_periods (period_start, period_end) VALUES (now(), now() + interval '30 days')`); err != nil {
		t.Fatal(err)
	}
	h.userIDContact("TR.q1", "", "wamid.q1")
	h.userIDContact("TR.q2", "", "wamid.q2")
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.q2"}, "wamid.q3", "Yine ben")
	if n := h.count("SELECT count(*) FROM contact_quota_members"); n != 2 {
		t.Fatalf("%d counted", n)
	}
	start := time.Now().Add(time.Hour).UTC().Truncate(time.Second)
	if _, err := h.pool.Exec(ctx, `INSERT INTO contact_quota_periods (period_start, period_end) VALUES ($1::timestamptz, $1::timestamptz + interval '30 days')`, start); err != nil {
		t.Fatal(err)
	}
	if err := db.New(h.pool).SeedContactQuota(ctx, start); err != nil {
		t.Fatal(err)
	}
	if n := h.count("SELECT count(*) FROM contact_quota_members WHERE period_start = $1", start); n != 2 {
		t.Fatalf("%d counted in the new period", n)
	}
}

// Anonymising a company that has phone-less contacts, recipients and stop
// words completes and leaves no WhatsApp id behind.
func TestAnonymizeWithPhonelessContacts(t *testing.T) {
	h := newHarness(t)
	h.runPrivacy()
	ctx := context.Background()
	admin := h.platformAdmin("privacy-admin@messora.test")
	owner, secret := h.privacyOwner()
	one := func(dest *string, sql string, args ...any) {
		t.Helper()
		if err := h.pool.QueryRow(h.ctx(), sql, args...).Scan(dest); err != nil {
			t.Fatal(err)
		}
	}
	var campaign, a, b string
	one(&campaign, `INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, audience)
		SELECT 'c', 'completed', id, 't', 'tr', '{"all": true}' FROM phone_numbers LIMIT 1 RETURNING id::text`)
	for i, dest := range []*string{&a, &b} {
		one(dest, `INSERT INTO contacts (name) VALUES ('') RETURNING id::text`)
		if _, err := h.pool.Exec(h.ctx(), `INSERT INTO contact_identities (contact_id, kind, value, business_portfolio_id)
			VALUES ($1, 'bsuid', $2, '42')`, *dest, "TR.anon"+string(rune('1'+i))); err != nil {
			t.Fatal(err)
		}
		if _, err := h.pool.Exec(h.ctx(), `INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state) VALUES ($1, $2, NULL, 'cancelled')`,
			campaign, *dest); err != nil {
			t.Fatal(err)
		}
	}
	r := h.requestData(owner, "anonymize", ownerPassword, h.totpCode(secret))
	h.expect(r, 201, "")
	id := r.data()["id"].(string)
	h.expect(h.admin(admin, "POST", "/data-requests/"+id+"/approve", nil), 200, "")
	h.svc.privacy.SetClock(func() time.Time { return time.Now().Add(31 * 24 * time.Hour) })
	defer h.svc.privacy.SetClock(time.Now)
	if _, err := h.svc.privacy.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.privacy.Run(ctx, uuid.MustParse(id)); err != nil {
		t.Fatal(err)
	}
	if n := h.countRows(`SELECT count(*) FROM data_requests WHERE id = $1 AND status = 'completed'`, id); n != 1 {
		t.Fatal("the anonymization did not complete")
	}
	if n := h.countRows(`SELECT count(*) FROM contact_identities WHERE value LIKE 'TR.anon%'`); n != 0 {
		t.Fatalf("%d user ids survived", n)
	}
	if n := h.countRows(`SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1`, campaign); n != 2 {
		t.Fatalf("%d recipients", n)
	}
}

// stoppedRecipient is a provider whose recipient wrote a stop word without
// a phone number; every number is in notification mode. send tries to
// message testCustomer.
func (h *harness) stoppedRecipient() (owner, key, contact string, send func(idem string) resp) {
	h.t.Helper()
	owner, key = h.partnerSetup()
	h.partnerCustomer("acc-a", partnerGrant{10, time.Now().Add(time.Hour)})
	number := h.do(call{method: "GET", path: "/api/v1/partner/numbers", token: key}).list()[0].(map[string]any)["id"].(string)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/numbers/" + number + "/notification-mode", token: key,
		body: map[string]any{"enabled": true}}), 200, "")
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.stop1", Username: "ayse"}, "wamid.sr1", "DUR")
	return owner, key, h.messageContact("wamid.sr1"), func(idem string) resp {
		return h.partnerSend(key, idem, invoice(map[string]any{"external_id": "acc-a"}, "+"+testCustomer))
	}
}

// clearConsent leaves the partner opt-out as the only thing that can stop a
// send.
func (h *harness) clearConsent() {
	h.t.Helper()
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contacts SET opted_out_at = NULL, service_consent = 'unknown', marketing_consent = 'unknown'"); err != nil {
		h.t.Fatal(err)
	}
}

func (h *harness) partnerOptOuts(key string) []any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/partner/opt-outs", token: key})
	h.expect(r, 200, "")
	return r.list()
}

// The stop word outlives the contact it came from once its phone is known.
func TestPartnerStopOutlivesDeletedContact(t *testing.T) {
	h := newHarness(t)
	owner, key, c, send := h.stoppedRecipient()
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.stop1"}, "wamid.sr2", "Merhaba")
	h.clearConsent()
	h.expect(send("outlive-01"), 422, "RECIPIENT_OPTED_OUT")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + c, token: owner}), 204, "")
	h.expect(send("outlive-02"), 422, "RECIPIENT_OPTED_OUT")
	if l := h.partnerOptOuts(key); len(l) != 1 || l[0].(map[string]any)["phone"] != "+"+testCustomer {
		t.Fatalf("opt-outs: %v", l)
	}
}

// The stop word stays on the number when another contact takes it.
func TestPartnerStopStaysWhenNumberMoves(t *testing.T) {
	h := newHarness(t)
	_, _, c, send := h.stoppedRecipient()
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.stop1"}, "wamid.sr2", "Merhaba")
	other := h.userIDContact("TR.other1", "", "wamid.sr3")
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.other1"}, "wamid.sr4", "Merhaba")
	if h.contactID("+"+testCustomer) != other || other == c {
		t.Fatal("the number did not move to the other contact")
	}
	h.clearConsent()
	h.expect(send("moved-001"), 422, "RECIPIENT_OPTED_OUT")
}

// The contact's and the phone's opt-out are one to the provider: one row in
// the list, and lifted together for good.
func TestPartnerStopIsLiftedOnce(t *testing.T) {
	h := newHarness(t)
	_, key, c, send := h.stoppedRecipient()
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.stop1"}, "wamid.sr2", "Merhaba")
	h.clearConsent()
	l := h.partnerOptOuts(key)
	if len(l) != 1 {
		t.Fatalf("opt-outs: %v", l)
	}
	if o := l[0].(map[string]any); o["phone"] != "+"+testCustomer || o["wa_user_id"] != "TR.stop1" || o["wa_username"] != "ayse" || o["source"] != "keyword" {
		t.Fatalf("opt-out: %v", o)
	}
	lift := call{method: "DELETE", path: "/api/v1/partner/opt-outs?phone=" + url.QueryEscape("+"+testCustomer), token: key}
	h.expect(h.do(lift), 204, "")
	h.expect(send("lifted-01"), 202, "")
	if l := h.partnerOptOuts(key); len(l) != 0 {
		t.Fatalf("left: %v", l)
	}
	// The phone leaves the contact and comes back: the stop does not.
	for _, p := range []any{nil, "+" + testCustomer} {
		if _, err := h.pool.Exec(h.ctx(), "UPDATE contacts SET phone_e164 = $2 WHERE id = $1", c, p); err != nil {
			t.Fatal(err)
		}
	}
	h.expect(send("lifted-02"), 202, "")
	h.expect(h.do(lift), 404, "")
}

// A contact opt-out saved when the phone is known already (a merge, or a
// stop word handled while the phone was being filled in) is the phone's too.
func TestPartnerStopOfKnownPhone(t *testing.T) {
	h := newHarness(t)
	h.connect()
	h.inbound(testCustomer, "wamid.kp1", "Merhaba", time.Now())
	c := h.contactID("+" + testCustomer)
	if _, err := h.pool.Exec(h.ctx(), "INSERT INTO partner_contact_opt_outs (contact_id, reason) VALUES ($1, 'Keyword: DUR')", c); err != nil {
		t.Fatal(err)
	}
	if n := h.count("SELECT count(*) FROM partner_opt_outs WHERE phone_e164 = $1 AND customer_id IS NULL AND source = 'keyword' AND reason = 'Keyword: DUR'", "+"+testCustomer); n != 1 {
		t.Fatalf("%d phone opt-outs", n)
	}
}

// The ids shown and sent to are the ones WhatsApp named last, and a message
// that names the shown ones writes nothing.
func TestShownIDsAreLastSeen(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	c := h.userIDContact("TR.seenA", "ayse", "wamid.ls1")
	want := func(user, name string) {
		t.Helper()
		var u, n string
		if err := h.pool.QueryRow(h.ctx(), `SELECT contact_send_user_id($1, (SELECT business_portfolio_id FROM whatsapp_accounts LIMIT 1)), contact_wa_username($1)`, c).Scan(&u, &n); err != nil {
			t.Fatal(err)
		}
		if u != user || n != name {
			t.Fatalf("shown %s @%s, want %s @%s", u, n, user, name)
		}
	}
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.seenA", Username: "ayse2"}, "wamid.ls2", "Merhaba")
	want("TR.seenA", "ayse2")
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.seenA", Username: "ayse"}, "wamid.ls3", "Merhaba")
	want("TR.seenA", "ayse")

	// Another user id of the same person, then the first one again.
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO contact_identities (contact_id, kind, value, business_portfolio_id)
		SELECT $1, 'bsuid', 'TR.seenB', business_portfolio_id FROM whatsapp_accounts LIMIT 1`, c); err != nil {
		t.Fatal(err)
	}
	want("TR.seenB", "ayse")
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.seenA", Username: "ayse"}, "wamid.ls4", "Merhaba")
	want("TR.seenA", "ayse")

	versions := func() (v string) {
		t.Helper()
		if err := h.pool.QueryRow(h.ctx(), "SELECT string_agg(value || ':' || xmin::text, ',' ORDER BY value) FROM contact_identities WHERE contact_id = $1", c).Scan(&v); err != nil {
			t.Fatal(err)
		}
		return v
	}
	before := versions()
	h.inboundFrom(whatsapptest.Sender{UserID: "TR.seenA", Username: "ayse"}, "wamid.ls5", "Merhaba")
	if after := versions(); after != before {
		t.Fatalf("an ordinary message wrote identities: %s, then %s", before, after)
	}

	// A status can come long after its message: the id it names is not the
	// newest one.
	_, wamid := h.sentText(owner)
	h.webhook(whatsapptest.StatusForUser(testPNID, wamid, "read", testCustomer, "TR.seenB", "", "", time.Now()))
	want("TR.seenA", "ayse")
}

// A username taken by someone else reindexes the person who had it too.
func TestMovedUsernameReindexesBothContacts(t *testing.T) {
	h := newHarness(t)
	h.connect()
	h.inboundFrom(whatsapptest.Sender{WaID: testCustomer, UserID: "TR.had1", Username: "ayse"}, "wamid.mu1", "Merhaba")
	old := h.messageContact("wamid.mu1")
	now := h.userIDContact("TR.has1", "", "wamid.mu2")
	if _, err := h.pool.Exec(h.ctx(), "DELETE FROM search_outbox"); err != nil {
		t.Fatal(err)
	}
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contact_identities SET contact_id = $1 WHERE kind = 'username' AND value = 'ayse'", now); err != nil {
		t.Fatal(err)
	}
	for _, c := range []string{old, now} {
		if n := h.count("SELECT count(*) FROM search_outbox WHERE entity = 'contact' AND entity_id = $1", c); n != 1 {
			t.Errorf("contact %s queued %d times", c, n)
		}
	}
}

// The conversations of one contact, whatever they are called.
func TestConversationsOfOneContact(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	c := h.userIDContact("TR.one1", "", "wamid.oc1")
	h.userIDContact("TR.one2", "", "wamid.oc2")
	r := h.do(call{method: "GET", path: "/api/v1/conversations?contact_id=" + c, token: owner})
	h.expect(r, 200, "")
	if l := r.list(); len(l) != 1 || l[0].(map[string]any)["id"] != h.threadOf(c) {
		t.Fatalf("conversations: %s", r.raw)
	}
}
