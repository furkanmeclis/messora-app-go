//go:build integration

package app

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// ── Helpers ────────────────────────────────────────────────────────────────

// Payloads follow the examples of Meta's webhook references ("history",
// "smb_message_echoes", "smb_app_state_sync", read 2026-12-15).

type obj = map[string]any

const bizPhone = "15550000000" // whatsapptest's display phone number

// fromApp delivers what the WhatsApp Business app sent and runs every
// resulting task.
func (h *harness) fromApp(field string, value obj) {
	h.t.Helper()
	h.postApp(field, value)
	h.drain()
}

// postApp delivers without running the import.
func (h *harness) postApp(field string, value obj) {
	h.t.Helper()
	if code := h.tpPost(tpAppSecret, appEvent(testPNID, field, value)); code != 200 {
		h.t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
}

func appEvent(phone, field string, value obj) []byte {
	v := obj{"messaging_product": "whatsapp", "metadata": obj{"display_phone_number": bizPhone, "phone_number_id": phone}}
	for k, x := range value {
		v[k] = x
	}
	b, _ := json.Marshal(obj{"object": "whatsapp_business_account", "entry": []any{obj{"id": testWABA,
		"changes": []any{obj{"field": field, "value": v}}}}})
	return b
}

func textMsg(from, wamid, body string, at time.Time) obj {
	return obj{"from": from, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "text", "text": obj{"body": body},
		"history_context": obj{"status": "READ"}}
}

func thread(customer string, msgs ...obj) obj {
	return obj{"id": customer, "context": obj{"wa_id": customer}, "messages": msgs}
}

func chunk(phase, order, progress int, threads ...obj) obj {
	return obj{"history": []any{obj{"metadata": obj{"phase": phase, "chunk_order": order, "progress": progress}, "threads": threads}}}
}

func echo(to, wamid, body string, at time.Time) obj {
	m := obj{"from": bizPhone, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "text", "text": obj{"body": body}}
	if strings.Contains(to, ".") {
		m["to_user_id"] = to
	} else {
		m["to"] = to
	}
	return obj{"message_echoes": []any{m}}
}

func person(phone, name, action string) obj {
	c := obj{"phone_number": phone}
	if name != "" {
		c["full_name"], c["first_name"] = name, strings.Fields(name)[0]
	}
	return obj{"type": "contact", "action": action, "contact": c, "metadata": obj{"timestamp": fmt.Sprint(time.Now().Unix())}}
}

func (h *harness) str(sql string, args ...any) string {
	h.t.Helper()
	var s *string
	if err := h.pool.QueryRow(h.ctx(), sql, args...).Scan(&s); err != nil {
		h.t.Fatalf("%s: %v", sql, err)
	}
	if s == nil {
		return "<null>"
	}
	return *s
}

func (h *harness) want(n int, sql string, args ...any) {
	h.t.Helper()
	if got := h.count(sql, args...); got != n {
		h.t.Fatalf("got %d, want %d: %s %v", got, n, sql, args)
	}
}

// onboardedAt moves the moment the number came to the Cloud API.
func (h *harness) onboardedAt(at time.Time) {
	h.t.Helper()
	h.exec(`UPDATE meta_onboardings SET created_at = '` + at.UTC().Format(time.RFC3339) + `'`)
}

// coexOwnApp is a coexistence number of the workspace's own app (the AI
// helpers connect one).
func (h *harness) coexOwnApp() {
	h.t.Helper()
	h.exec(`UPDATE phone_numbers SET coexistence = true`)
}

func (h *harness) ownAppEvent(field string, value obj) {
	h.t.Helper()
	if code := h.webhook(appEvent(testPNID, field, value)); code != 200 {
		h.t.Fatalf("webhook: %d", code)
	}
}

const rawRows = `SELECT count(*) FROM coexistence_events`

// ── Echoes ─────────────────────────────────────────────────────────────────

func TestEchoWithoutTo(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	now := time.Now()
	for i, b := range [][]byte{
		whatsapptest.InboundFrom(testPNID, whatsapptest.Sender{UserID: "US.1349", ParentUserID: "US.ENT.11815", Username: "pablo"}, "wamid.in1", "Merhaba", now.Add(-time.Minute)),
		whatsapptest.EchoToUser(testPNID, whatsapptest.Sender{UserID: "US.1349", ParentUserID: "US.ENT.11815", Username: "pablo"}, "wamid.e1", "Telefondan", now),
		// Only the parent id.
		appEvent(testPNID, "smb_message_echoes", obj{"message_echoes": []any{obj{"from": "+" + bizPhone, "to_parent_user_id": "US.ENT.11815", "id": "wamid.e2",
			"timestamp": fmt.Sprint(now.Unix()), "type": "text", "text": obj{"body": "Bir daha"}}}}),
	} {
		if code := h.tpPost(tpAppSecret, whatsapptest.ForWABA(testWABA, b)); code != 200 {
			t.Fatalf("webhook %d: %d", i, code)
		}
		h.processWebhooks()
	}
	h.want(1, `SELECT count(*) FROM contacts`)
	h.want(1, `SELECT count(*) FROM conversations`)
	h.want(2, `SELECT count(*) FROM messages WHERE source = 'phone' AND direction = 'outbound'`)
	if h.messageContact("wamid.e1") != h.messageContact("wamid.in1") || h.messageContact("wamid.e2") != h.messageContact("wamid.in1") {
		t.Fatal("the echo is in another thread")
	}
	if cs := h.conversations(token, ""); len(cs) != 1 || cs[0]["last_message"].(map[string]any)["body"] != "Bir daha" {
		t.Fatalf("inbox: %v", cs)
	}
}

func TestEchoStoredOnceAsPhoneMessage(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	auto := h.automation(token, map[string]any{"name": "Cevap durumu", "active": true, "trigger_type": "message_status",
		"trigger": map[string]any{"status": "read"}, "steps": []any{map[string]any{"type": "add_tag", "tag": "okudu"}}})
	cond := h.automation(token, map[string]any{"name": "Telefondan", "active": true, "trigger_type": "tag_added", "trigger": map[string]any{"tag": "bak"},
		"steps": []any{map[string]any{"type": "condition", "if": map[string]any{"field": "conversation.replied_from_phone", "operator": "is_true"},
			"then": []any{map[string]any{"type": "add_tag", "tag": "telefon"}}, "else": []any{map[string]any{"type": "add_tag", "tag": "panel"}}}}})
	in := time.Now().Add(-10 * time.Minute).Truncate(time.Second)
	if code := h.tpPost(tpAppSecret, whatsapptest.ForWABA(testWABA, whatsapptest.InboundText(testPNID, testCustomer, "wamid.in1", "Merhaba", "Ayşe", in))); code != 200 {
		t.Fatal(code)
	}
	h.processWebhooks()
	h.drain()
	contact := h.contactID("+" + testCustomer)
	state := func() string {
		return h.str(`SELECT c.unread_count || ' ' || c.last_inbound_at || ' ' || c.status || ' ' || (SELECT last_inbound_at FROM contacts WHERE id = c.contact_id) FROM conversations c`)
	}
	before := state()
	tag := func(name string) {
		t.Helper()
		h.expect(h.do(call{method: "PATCH", path: "/api/v1/contacts/" + contact, token: token, body: map[string]any{"tags": []string{name}}}), 200, "")
		h.drain()
	}
	tag("bak")
	if !h.hasTag(testCustomer, "panel") {
		t.Fatal("nobody answered from the phone yet")
	}

	at := time.Now().Truncate(time.Second)
	h.fromApp("smb_message_echoes", echo(testCustomer, "wamid.e1", "Telefondan yazdım", at))
	h.fromApp("smb_message_echoes", echo(testCustomer, "wamid.e1", "Telefondan yazdım", at.Add(time.Second)))
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.e1' AND source = 'phone' AND sent_by = 'phone' AND status = 'sent'
		AND direction = 'outbound' AND occurred_at = $1 AND sent_at = $1 AND campaign_id IS NULL AND created_by IS NULL`, at)
	h.want(0, rawRows)
	if got := state(); got != before {
		t.Fatalf("the echo changed the thread: %s, was %s", got, before)
	}
	if h.runs(auto) != 0 || h.runs(cond) != 1 {
		t.Fatal("an echo started an automation")
	}
	// Live in the inbox, with who wrote it.
	conv := h.conversationOf(testCustomer)
	msgs := h.do(call{method: "GET", path: "/api/v1/conversations/" + conv + "/messages", token: token})
	h.expect(msgs, 200, "")
	if m := msgs.list()[0].(map[string]any); m["source"] != "phone" || m["sent_by"] != "phone" || m["body"] != "Telefondan yazdım" {
		t.Fatalf("message: %v", m)
	}
	if n := len(h.eventsOfType("", "message.created")); n == 0 {
		h.want(1, `SELECT (count(*) > 0)::int FROM outbox_events WHERE payload::text LIKE '%message.created%' AND payload::text LIKE '%' || (SELECT id::text FROM messages WHERE wamid = 'wamid.e1') || '%'`)
	}
	h.exec(`DELETE FROM contact_tags`)
	tag("bak")
	if !h.hasTag(testCustomer, "telefon") {
		t.Fatal("replied_from_phone is not true after the echo")
	}

	// A status of an echoed message changes its ticks only.
	for _, st := range []string{"delivered", "read"} {
		if code := h.tpPost(tpAppSecret, whatsapptest.ForWABA(testWABA, whatsapptest.StatusUpdate(testPNID, "wamid.e1", st, testCustomer, "", time.Now(), 0,
			whatsapp.Pricing{Type: "regular", Category: "marketing", PricingModel: "PMP"}))); code != 200 {
			t.Fatal(code)
		}
		h.processWebhooks()
	}
	h.drain()
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.e1' AND status = 'read' AND pricing_type IS NULL AND cost_amount IS NULL`)
	if h.runs(auto) != 0 {
		t.Fatal("the status of an echo started an automation")
	}

	// What the panel sent and Meta echoes is the same message.
	r := h.send(token, map[string]any{"to": "+" + testCustomer, "type": "text", "text": map[string]any{"body": "Panelden"}})
	h.expect(r, 202, "")
	id := r.data()["id"].(string)
	if err := h.deliver(id); err != nil {
		t.Fatal(err)
	}
	h.fromApp("smb_message_echoes", echo(testCustomer, h.str(`SELECT wamid FROM messages WHERE id = $1`, id), "Panelden", time.Now()))
	h.want(1, `SELECT count(*) FROM messages WHERE body = 'Panelden' AND source <> 'phone'`)
	h.want(0, `SELECT count(*) FROM messages WHERE body = 'Panelden' AND source = 'phone'`)

	// One whose send is still in flight waits, so its wamid is not taken.
	h.expect(h.send(token, map[string]any{"to": "+" + testCustomer, "type": "text", "text": map[string]any{"body": "Yolda"}}), 202, "")
	h.exec(`UPDATE messages SET status = 'sending', status_rank = 1 WHERE body = 'Yolda'`)
	h.postApp("smb_message_echoes", echo(testCustomer, "wamid.flying", "Yolda", time.Now()))
	h.want(0, `SELECT count(*) FROM messages WHERE wamid = 'wamid.flying'`)
	h.want(1, rawRows)
	h.exec(`UPDATE messages SET status = 'sent', status_rank = 3, wamid = 'wamid.flying' WHERE body = 'Yolda'`)
	h.importAgain()
	h.want(1, `SELECT count(*) FROM messages WHERE body = 'Yolda'`)
	h.want(0, rawRows)
}

// importAgain makes what waits for another try due and imports it.
func (h *harness) importAgain() {
	h.t.Helper()
	h.exec(`UPDATE coexistence_events SET retry_at = now() - interval '1 second' WHERE retry_at IS NOT NULL`)
	h.exec(`UPDATE coexistence_imports SET updated_at = now() - interval '2 minutes'`)
	if err := h.svc.messaging.SweepCoexistence(h.ctx()); err != nil {
		h.t.Fatal(err)
	}
	h.exec(`UPDATE outbox_events SET published_at = now() WHERE published_at IS NULL AND topic = 'task:` + messaging.TypeHistoryImport + `' AND available_at > now()`)
	h.drain()
}

// Edits and deletions made in the app change the message they name.
func TestEchoEditAndRevoke(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	now := time.Now()
	e := func(wamid, typ string, body obj) obj {
		return obj{"message_echoes": []any{obj{"from": bizPhone, "to": testCustomer, "id": wamid, "timestamp": fmt.Sprint(now.Unix()), "type": typ, typ: body}}}
	}
	h.fromApp("smb_message_echoes", echo(testCustomer, "wamid.e1", "Yanlış", now))
	h.fromApp("smb_message_echoes", e("wamid.x1", "edit", obj{"original_message_id": "wamid.e1", "message": obj{"type": "text", "text": obj{"body": "Doğru"}}}))
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.e1' AND body = 'Doğru' AND type = 'text' AND edited_at IS NOT NULL`)
	h.fromApp("smb_message_echoes", e("wamid.x2", "revoke", obj{"original_message_id": "wamid.e1"}))
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.e1' AND body = '' AND revoked_at IS NOT NULL AND payload::text NOT LIKE '%Doğru%'`)
	h.want(1, `SELECT count(*) FROM messages`)
	// Of a message not known yet: kept, and applied once it is.
	h.fromApp("smb_message_echoes", e("wamid.x3", "edit", obj{"original_message_id": "wamid.later", "message": obj{"type": "text", "text": obj{"body": "Son hâli"}}}))
	h.want(1, rawRows+` WHERE last_error IS NOT NULL`)
	h.fromApp("smb_message_echoes", echo(testCustomer, "wamid.later", "İlk hâli", now))
	h.importAgain()
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.later' AND body = 'Son hâli'`)
	h.want(0, rawRows)
}

// The AI and automatic replies step back when a person answers from the
// phone first.
func TestEchoStopsQueuedAutoReplies(t *testing.T) {
	h := newHarness(t)
	e := h.setupAI(nil)
	h.coexOwnApp()
	auto := h.automation(e.owner, map[string]any{"name": "Karşılama", "active": true, "trigger_type": "message_received", "trigger": map[string]any{"match": "any"},
		"steps": []any{map[string]any{"type": "reply", "text": "Otomatik cevap"}, map[string]any{"type": "add_tag", "tag": "geldi"}}})
	at := time.Now()
	h.inbound(testCustomer, "wamid.q1", "Kargom nerede?", at)
	h.ownAppEvent("smb_message_echoes", echo(testCustomer, "wamid.e1", "Ben bakıyorum", at.Add(time.Second)))
	h.drain()
	if h.aiMessages() != 0 || len(h.meta.Sent()) != 0 {
		t.Fatalf("answered over the person: %v", h.metaTexts())
	}
	if h.runs(auto) != 1 || !h.hasTag(testCustomer, "geldi") {
		t.Fatal("the rest of the automation did not run")
	}
	if c := h.conversation(e.owner, h.conversationOf(testCustomer)); c["owner_type"] == "ai" {
		t.Fatalf("the AI still owns the conversation: %v", c)
	}
	// An AI answer already queued to send is dropped too.
	h.exec(`UPDATE conversations SET owner_type = 'ai', ai_mode = 'auto_reply'`)
	h.exec(`INSERT INTO messages (phone_number_id, contact_id, direction, type, body, status, source, sent_by)
		SELECT phone_number_id, contact_id, 'outbound', 'text', 'Sırada', 'pending', 'ai', 'ai' FROM conversations`)
	h.ownAppEvent("smb_message_echoes", echo(testCustomer, "wamid.e2", "Hallettim", time.Now().Add(2*time.Second)))
	h.want(1, `SELECT count(*) FROM messages WHERE body = 'Sırada' AND status = 'skipped' AND error_code = 'replied_from_phone'`)
}

// ── Placeholders ───────────────────────────────────────────────────────────

func TestUnsupported131060Placeholder(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	if code := h.tpPost(tpAppSecret, appEvent(testPNID, "messages", obj{
		"contacts": []any{obj{"wa_id": testCustomer, "profile": obj{"name": "Ayşe"}}},
		"messages": []any{obj{"from": testCustomer, "id": "wamid.u1", "timestamp": fmt.Sprint(time.Now().Unix()), "type": "unsupported",
			"errors": []any{obj{"code": 131060, "title": "This message is currently unavailable.", "message": "This message is currently unavailable."}}}}})); code != 200 {
		t.Fatal(code)
	}
	h.processWebhooks()
	r := h.do(call{method: "GET", path: "/api/v1/conversations/" + h.conversationOf(testCustomer) + "/messages", token: token})
	h.expect(r, 200, "")
	m := r.list()[0].(map[string]any)
	if m["type"] != "unsupported" || m["placeholder"] != "view_in_app" || m["status"] != "received" || m["error_code"] != nil {
		t.Fatalf("placeholder: %v", m)
	}
	if cs := h.conversations(token, ""); len(cs) != 1 || cs[0]["last_message"].(map[string]any)["type"] != "unsupported" {
		t.Fatalf("inbox: %v", cs)
	}
}

// ── The address book ───────────────────────────────────────────────────────

func TestStateSyncCreatesContactsWithConsentOff(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	h.exec(`INSERT INTO contacts (phone_e164, name, marketing_consent, marketing_consent_source) VALUES ('+905550000001', 'Ekip Adı', 'opted_in', 'manual')`)
	h.exec(`INSERT INTO contacts (phone_e164, marketing_consent, service_consent, opted_out_at) VALUES ('+905550000002', 'opted_out', 'opted_out', '2026-01-01')`)
	h.want(0, `SELECT count(*) FROM outgoing_webhook_events`)
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{
		person("905550000003", "Pablo Morales", "add"),
		person("905550000001", "Rehber Adı", "add"),
		person("905550000002", "Çıkan Kişi", "add"),
		obj{"type": "contact", "action": "add", "contact": obj{"full_name": "Kullanıcı", "user_id": "US.777", "username": "@kullanici"}, "metadata": obj{"timestamp": "1739321024"}},
	}})
	h.want(0, rawRows)
	h.want(4, `SELECT count(*) FROM contacts`)
	h.want(2, `SELECT count(*) FROM contacts c JOIN contact_tags ct ON ct.contact_id = c.id JOIN tags t ON t.id = ct.tag_id
		WHERE t.name = 'imported_from_phone' AND c.marketing_consent = 'opted_out' AND c.service_consent = 'opted_out' AND c.opted_out_at IS NOT NULL
		AND c.marketing_consent_source = 'imported_from_phone' AND c.service_consent_source = 'imported_from_phone' AND c.name = '' AND c.address_book_name IN ('Pablo Morales', 'Kullanıcı')`)
	h.want(2, `SELECT count(*) FROM consent_events WHERE source = 'imported_from_phone' AND kind = 'opt_out' AND status = 'opted_out'`)
	h.want(1, `SELECT count(*) FROM contacts WHERE phone_e164 = '+905550000001' AND name = 'Ekip Adı' AND address_book_name = 'Rehber Adı'
		AND marketing_consent = 'opted_in' AND service_consent = 'unknown' AND opted_out_at IS NULL`)
	h.want(1, `SELECT count(*) FROM contacts WHERE phone_e164 = '+905550000002' AND address_book_name = 'Çıkan Kişi' AND opted_out_at = '2026-01-01'`)
	c := h.contactOf(token, "905550000003")
	if c["address_book_name"] != "Pablo Morales" || c["opted_out"] != true {
		t.Fatalf("contact: %v", c)
	}

	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person("905550000003", "", "remove"), person("905550000001", "", "remove"), person("905550000009", "", "remove")}})
	h.want(0, `SELECT count(*) FROM contacts WHERE phone_e164 IN ('+905550000001', '+905550000003') AND address_book_name <> ''`)
	h.want(1, `SELECT count(*) FROM contacts WHERE name = 'Ekip Adı'`)
	h.want(4, `SELECT count(*) FROM contacts`)

	// The person consents: the resume word works as for anybody.
	h.webhookTP(whatsapptest.InboundText(testPNID, "905550000003", "wamid.start", "BAŞLAT", "Pablo", time.Now()))
	h.want(1, `SELECT count(*) FROM contacts WHERE phone_e164 = '+905550000003' AND marketing_consent = 'resubscribed' AND service_consent = 'resubscribed' AND opted_out_at IS NULL`)
}

func (h *harness) webhookTP(body []byte) {
	h.t.Helper()
	if code := h.tpPost(tpAppSecret, whatsapptest.ForWABA(testWABA, body)); code != 200 {
		h.t.Fatalf("webhook: %d", code)
	}
	h.processWebhooks()
}

// Imported contacts do not use up the plan's contacts until a message is
// exchanged through Messora.
func TestImportedContactsDoNotCount(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	h.exec(`INSERT INTO contact_quota_periods (period_start, period_end) VALUES (now(), now() + interval '30 days')`)
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person("905550000003", "Pablo", "add"), person("905550000004", "Maria", "add")}})
	now := time.Now()
	h.fromApp("history", chunk(0, 1, 100, thread("905550000005", textMsg("905550000005", "wamid.h1", "Selam", now.Add(-48*time.Hour)))))
	h.fromApp("smb_message_echoes", echo("905550000003", "wamid.e1", "Merhaba", now))
	h.want(3, `SELECT count(*) FROM contacts`)
	h.want(0, `SELECT count(*) FROM contact_quota_members`)
	if n, err := h.countedContacts(); err != nil || n != 0 {
		t.Fatalf("counted: %d %v", n, err)
	}
	h.webhookTP(whatsapptest.InboundText(testPNID, "905550000003", "wamid.in1", "Merhaba", "Pablo", now))
	h.want(1, `SELECT count(*) FROM contact_quota_members`)
	// Answering a person counts them too, once.
	h.expect(h.send(token, map[string]any{"to": "+905550000003", "type": "text", "text": map[string]any{"body": "Buyurun"}}), 202, "")
	h.want(1, `SELECT count(*) FROM contact_quota_members`)
	if n, err := h.countedContacts(); err != nil || n != 1 {
		t.Fatalf("counted: %d %v", n, err)
	}
}

// At the plan's contact limit the import goes on, writing first to an
// imported person is refused like a new contact, and answering one is not.
func TestImportedContactsAtTheLimit(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	h.onboardedAt(time.Now().Add(-time.Hour))
	h.setPlan(h.tenantID, "starter", `{"contacts": 1}`)
	h.webhookTP(whatsapptest.InboundText(testPNID, testCustomer, "wamid.in1", "Merhaba", "Ayşe", time.Now()))
	a, b := "905550000006", "905550000007"
	h.fromApp("history", chunk(0, 1, 100, thread(a, textMsg(a, "wamid.l1", "Eski", time.Now().Add(-48*time.Hour))),
		thread(b, textMsg(b, "wamid.l2", "Az önce", time.Now().Add(-10*time.Minute)))))
	h.want(3, `SELECT count(*) FROM contacts`)
	h.expect(h.send(token, map[string]any{"to": "+" + a, "type": "text", "text": map[string]any{"body": "Merhaba"}}), 409, "PLAN_LIMIT_REACHED")
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + h.conversationOf(b) + "/messages", token: token,
		body: map[string]any{"type": "text", "text": map[string]any{"body": "Buyurun"}}}), 202, "")
}

func (h *harness) countedContacts() (int64, error) {
	n, _, err := entitlements.ContactUsage(h.ctx(), db.New(h.pool), time.Now())
	return n, err
}

// ── History ────────────────────────────────────────────────────────────────

func TestHistoryImportOrderedAndClosed(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	auto := h.automation(token, map[string]any{"name": "Her mesaj", "active": true, "trigger_type": "message_received", "trigger": map[string]any{"match": "any"},
		"steps": []any{map[string]any{"type": "add_tag", "tag": "x"}}})
	fresh := h.automation(token, map[string]any{"name": "Yeni kişi", "active": true, "trigger_type": "new_contact", "steps": []any{map[string]any{"type": "add_tag", "tag": "y"}}})
	now := time.Now().Truncate(time.Second)
	day := func(d int) time.Time { return now.AddDate(0, 0, -d) }
	a, b := "905550000011", "905550000012"
	same := day(30)
	// Phase 1 before phase 0, and out of chunk order; 0/1 has progress 100.
	h.postApp("history", chunk(1, 2, 80, thread(a, textMsg(a, "wamid.a2", "DUR", day(40)), textMsg(bizPhone, "wamid.a3", "Tamam", day(39)))))
	h.postApp("history", chunk(1, 1, 60, thread(b, textMsg(b, "wamid.b1", "bir", same), textMsg(bizPhone, "wamid.b2", "iki", same), textMsg(b, "wamid.b3", "üç", same))))
	h.postApp("history", chunk(0, 1, 100, thread(a, textMsg(a, "wamid.a4", "Bugün", day(1)), textMsg(a, "wamid.a2", "DUR", day(40)))))
	h.want(3, rawRows)
	if st := h.importState(token); st["status"] != "waiting" {
		t.Fatalf("before the import: %v", st)
	}
	h.drain()
	h.want(0, rawRows)
	h.want(6, `SELECT count(*) FROM messages WHERE source = 'history'`)
	h.want(2, `SELECT count(*) FROM messages WHERE source = 'history' AND direction = 'outbound' AND status = 'read' AND sent_by = 'phone'`)
	h.want(4, `SELECT count(*) FROM messages WHERE source = 'history' AND direction = 'inbound' AND status = 'received' AND sent_by IS NULL`)
	h.want(2, `SELECT count(*) FROM conversations WHERE status = 'closed' AND unread_count = 0 AND last_inbound_at IS NULL AND assignee_id IS NULL AND closed_at IS NOT NULL`)
	h.want(1, `SELECT count(*) FROM conversations cv JOIN contacts c ON c.id = cv.contact_id WHERE c.phone_e164 = $1 AND cv.last_message_at = $2`, "+"+a, day(1))
	// The thread reads in the order it was written in.
	bodies := func(customer string) (out []string) {
		r := h.do(call{method: "GET", path: "/api/v1/conversations/" + h.conversationOf(customer) + "/messages", token: token})
		h.expect(r, 200, "")
		for _, m := range r.list() {
			out = append(out, m.(map[string]any)["body"].(string))
		}
		slices.Reverse(out)
		return out
	}
	if got := bodies(a); !slices.Equal(got, []string{"DUR", "Tamam", "Bugün"}) {
		t.Fatalf("thread a: %v", got)
	}
	if got := bodies(b); !slices.Equal(got, []string{"bir", "iki", "üç"}) {
		t.Fatalf("thread b: %v", got)
	}
	// Quiet: no automations, notifications, webhooks, keyword handling.
	if h.runs(auto)+h.runs(fresh) != 0 {
		t.Fatal("the history started automations")
	}
	h.notifyPump()
	h.want(0, `SELECT count(*) FROM notifications`)
	h.want(0, `SELECT count(*) FROM consent_events WHERE source <> 'imported_from_phone'`)
	h.want(2, `SELECT count(*) FROM contacts WHERE marketing_consent = 'opted_out' AND service_consent = 'opted_out' AND marketing_consent_source = 'imported_from_phone'`)
	h.want(0, `SELECT count(*) FROM outbox_events WHERE payload::text LIKE '%message.created%' OR payload::text LIKE '%message.received%'`)
	st := h.importState(token)
	if st["status"] != "done" || st["progress"] != float64(100) || st["messages"] != float64(6) || st["finished_at"] == nil {
		t.Fatalf("import: %v", st)
	}
	// Delivered again in another envelope: nothing new; a late chunk does
	// not take "done" back.
	h.fromApp("history", chunk(1, 1, 60, thread(b, textMsg(b, "wamid.b1", "bir", same), textMsg(b, "wamid.b0", "sıfır", day(60)))))
	h.want(7, `SELECT count(*) FROM messages`)
	if st := h.importState(token); st["status"] != "done" || st["progress"] != float64(100) {
		t.Fatalf("after a late chunk: %v", st)
	}
	// Mark-read and typing know nothing of imported messages.
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + h.conversationOf(a) + "/read", token: token}), 200, "")
	h.drain()
	if n := len(h.meta.MarkReads()); n != 0 {
		t.Fatalf("%d read receipts for imported messages", n)
	}
	// The first real message reopens the thread below the old ones.
	h.webhookTP(whatsapptest.InboundText(testPNID, a, "wamid.live", "Yeni", "A", time.Now()))
	h.want(1, `SELECT count(*) FROM conversations WHERE status = 'open' AND unread_count = 1 AND last_inbound_at IS NOT NULL`)
	if got := bodies(a); got[len(got)-1] != "Yeni" {
		t.Fatalf("thread a: %v", got)
	}
	h.want(2, `SELECT count(*) FROM conversations`)
}

// importState is the number's import state in the API.
func (h *harness) importState(token string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/channels/phone-numbers", token: token})
	h.expect(r, 200, "")
	st, _ := r.list()[0].(map[string]any)["history_import"].(map[string]any)
	return st
}

// Meta opens a service window only for messages to a number that was on the
// Cloud API already: one from before the onboarding opens none.
func TestHistoryAndTheServiceWindow(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	now := time.Now().Truncate(time.Second)
	h.onboardedAt(now.Add(-time.Hour))
	before, after := "905550000021", "905550000022"
	h.fromApp("history", chunk(0, 1, 100,
		thread(before, textMsg(before, "wamid.w1", "İki saat önce", now.Add(-2*time.Hour))),
		thread(after, textMsg(after, "wamid.w2", "Az önce", now.Add(-10*time.Minute)), textMsg(bizPhone, "wamid.w3", "Cevap", now.Add(-5*time.Minute)))))
	h.want(1, `SELECT count(*) FROM conversations WHERE last_inbound_at IS NOT NULL AND last_inbound_at = $1 AND status = 'closed'`, now.Add(-10*time.Minute))
	reply := func(phone string) resp {
		return h.do(call{method: "POST", path: "/api/v1/conversations/" + h.conversationOf(phone) + "/messages", token: token,
			body: map[string]any{"type": "text", "text": map[string]any{"body": "Merhaba"}}})
	}
	h.expect(reply(before), 422, "OUTSIDE_SERVICE_WINDOW")
	// Consent is off, and answering inside the window works all the same.
	h.expect(reply(after), 202, "")
	h.drain()
	h.want(1, `SELECT count(*) FROM messages WHERE body = 'Merhaba' AND status = 'sent'`)

	// An echo opens nothing, and an older history message moves nothing.
	h.fromApp("smb_message_echoes", echo(before, "wamid.e9", "Buyurun", now))
	h.expect(reply(before), 422, "OUTSIDE_SERVICE_WINDOW")
	h.webhookTP(whatsapptest.InboundText(testPNID, before, "wamid.live", "Evet", "B", now))
	h.fromApp("history", chunk(0, 2, 100, thread(before, textMsg(before, "wamid.w4", "Yarım saat önce", now.Add(-30*time.Minute)))))
	h.want(1, `SELECT count(*) FROM conversations WHERE last_inbound_at = $1 AND status = 'open' AND unread_count = 1`, now)
}

func TestHistoryMediaAttachesLater(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	c := "905550000031"
	at := time.Now().AddDate(0, 0, -3)
	ph := func(from, wamid string) obj {
		return obj{"from": from, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "media_placeholder", "history_context": obj{"status": "READ"}}
	}
	image := func(wamid, media string) obj {
		return obj{"id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "image",
			"image": obj{"caption": "Fatura", "mime_type": "image/jpeg", "sha256": "SfInY0gGKTsJlUWbwxC1k+FAD0FZHvzwfpvO0zX0GUI=", "id": media}}
	}
	h.fromApp("history", chunk(0, 1, 100, thread(c, ph(c, "wamid.m1"), ph(bizPhone, "wamid.m2"))))
	h.want(2, `SELECT count(*) FROM messages WHERE type = 'media_placeholder'`)
	h.want(0, `SELECT count(*) FROM media_files`)

	in, out := image("wamid.m1", "1001"), image("wamid.m2", "1002")
	in["from"], out["from"], out["to"] = c, bizPhone, c
	h.postApp("history", obj{"messages": []any{in}})
	h.postApp("history", obj{"message_echoes": []any{out}})
	// Before its chunk: the message is stored from the media webhook.
	early := image("wamid.m3", "1003")
	early["from"] = c
	h.postApp("history", obj{"messages": []any{early}})
	h.drain()
	h.want(3, `SELECT count(*) FROM messages WHERE type = 'image' AND body = 'Fatura' AND source = 'history'`)
	h.want(3, `SELECT count(*) FROM media_files f JOIN messages m ON m.id = f.message_id WHERE f.meta_media_id IN ('1001', '1002', '1003')`)
	h.want(3, `SELECT count(*) FROM outbox_events WHERE topic = 'task:`+messaging.TypeHistoryMedia+`'`)
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.m2' AND direction = 'outbound'`)
	// Again, and the placeholder after the media: nothing is undone.
	h.fromApp("history", obj{"messages": []any{in}, "x": 1})
	h.fromApp("history", chunk(0, 2, 100, thread(c, ph(c, "wamid.m3"))))
	h.want(3, `SELECT count(*) FROM media_files`)
	h.want(3, `SELECT count(*) FROM messages WHERE type = 'image'`)
	h.want(0, rawRows)
}

func TestHistoryDeclined(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	h.fromApp("history", obj{"history": []any{obj{"errors": []any{obj{"code": 2593109, "title": "History sync is turned off by the business from the WhatsApp Business App",
		"message": "History sync is turned off by the business from the WhatsApp Business App", "error_data": obj{"details": "History sharing is turned off by the business"}}}}}})
	if st := h.importState(token); st["status"] != "declined" {
		t.Fatalf("import: %v", st)
	}
	h.want(0, rawRows)
	h.webhookTP(whatsapptest.InboundText(testPNID, testCustomer, "wamid.in1", "Merhaba", "A", time.Now()))
	h.fromApp("smb_message_echoes", echo(testCustomer, "wamid.e1", "Selam", time.Now()))
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person("905550000003", "Pablo", "add")}})
	h.want(2, `SELECT count(*) FROM messages`)
	h.want(2, `SELECT count(*) FROM contacts`)
}

// ── Old information never changes who a contact is ─────────────────────────

func TestReplayNeverChangesIdentity(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	p1, p2 := "905550000041", "905550000042"
	now := time.Now()
	in := func(s whatsapptest.Sender, wamid string) {
		t.Helper()
		h.webhookTP(whatsapptest.InboundFrom(testPNID, s, wamid, "Merhaba", now))
	}
	in(whatsapptest.Sender{WaID: p1, UserID: "US.one", Username: "bir"}, "wamid.1")
	in(whatsapptest.Sender{WaID: p2, UserID: "US.two"}, "wamid.2")
	a, b := h.messageContact("wamid.1"), h.messageContact("wamid.2")
	th := func(phone, user, username, wamid string) obj {
		m := textMsg(phone, wamid, "Eski", now.AddDate(0, 0, -5))
		m["from_user_id"] = user
		return obj{"id": phone, "context": obj{"wa_id": phone, "user_id": user, "username": username}, "messages": []any{m}}
	}
	phones := func() string {
		return h.str(`SELECT string_agg(id || coalesce(phone_e164, '-') || contact_wa_user_id(id) || contact_wa_username(id), ',' ORDER BY id) FROM contacts`)
	}
	was := phones()
	// One's user id with a number nobody has, one's id with two's number,
	// a number with a user id it had before, a username of somebody else.
	h.fromApp("history", chunk(0, 1, 100, th("905550000049", "US.one", "", "wamid.h1"), th(p2, "US.one", "", "wamid.h2"), th(p1, "US.old", "", "wamid.h3"), th(p2, "US.two", "bir", "wamid.h4")))
	h.fromApp("smb_message_echoes", obj{"contacts": []any{obj{"wa_id": p2, "user_id": "US.one", "profile": obj{"username": "bir"}}},
		"message_echoes": []any{obj{"from": bizPhone, "to": p2, "to_user_id": "US.one", "id": "wamid.e1", "timestamp": fmt.Sprint(now.Unix()), "type": "text", "text": obj{"body": "x"}}}})
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{obj{"type": "contact", "action": "add", "contact": obj{"full_name": "İki", "phone_number": p2, "user_id": "US.one"}}}})
	if got := phones(); got != was {
		t.Fatalf("identities changed:\n%s\nwas\n%s", got, was)
	}
	h.want(0, `SELECT count(*) FROM contact_identity_conflicts WHERE reason = 'number_change'`)
	if n := h.reviewItems(a, b, "identity_conflict"); n != 1 {
		t.Fatalf("%d review items", n)
	}
	for wamid, c := range map[string]string{"wamid.h1": a, "wamid.h2": a, "wamid.h3": a, "wamid.h4": b, "wamid.e1": a} {
		if h.messageContact(wamid) != c {
			t.Fatalf("%s is with the wrong contact", wamid)
		}
	}
	h.want(0, rawRows)
}

// ── Figures ────────────────────────────────────────────────────────────────

func TestStatsExcludePhoneAndHistory(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	now := time.Now()
	h.webhookTP(whatsapptest.InboundText(testPNID, testCustomer, "wamid.in1", "Merhaba", "A", now))
	r := h.send(token, map[string]any{"to": "+" + testCustomer, "type": "text", "text": map[string]any{"body": "Panelden"}})
	h.expect(r, 202, "")
	h.drain()
	tagID := h.str(`INSERT INTO tags (name, color) VALUES ('rapor', 'gray') RETURNING id::text`)
	h.exec(`INSERT INTO contact_tags (contact_id, tag_id) SELECT id, '` + tagID + `' FROM contacts`)
	figures := func() string {
		t.Helper()
		if _, err := h.owner.Exec(h.ctx(), `DELETE FROM tenant_activity_daily`); err != nil {
			t.Fatal(err)
		}
		if _, err := db.New(h.owner).RecountActivity(h.ctx(), db.RecountActivityParams{FromTime: time.Now().AddDate(0, 0, -5)}); err != nil {
			t.Fatal(err)
		}
		ins := h.do(call{method: "GET", path: "/api/v1/tags/" + tagID + "/insights", token: token})
		h.expect(ins, 200, "")
		d := ins.data()
		ops := h.do(call{method: "GET", path: "/api/v1/ops/overview", token: token})
		h.expect(ops, 200, "")
		var sums [2]float64
		for _, x := range ops.data()["activity"].(map[string]any)["hours"].([]any) {
			sums[0] += x.(map[string]any)["inbound"].(float64)
			sums[1] += x.(map[string]any)["outbound"].(float64)
		}
		msg, _ := json.Marshal(d["messaging"])
		daily, _ := json.Marshal(d["daily"])
		return fmt.Sprintf("%s\n%s\nhours %v\n%s\nbillable %d\npartner %d", msg, daily, sums,
			h.str(`SELECT coalesce(string_agg(inbound || '/' || outbound || '/' || failed, ','), '-') FROM tenant_activity_daily`),
			h.count(`SELECT count(*) FROM messages WHERE pricing_type IS NOT NULL`), h.count(`SELECT count(*) FROM partner_messages`))
	}
	before := figures()
	h.fromApp("smb_message_echoes", echo(testCustomer, "wamid.e1", "Telefondan", now))
	h.fromApp("history", chunk(0, 1, 100, thread(testCustomer, textMsg(testCustomer, "wamid.h1", "Eski", now.Add(-3*time.Hour)), textMsg(bizPhone, "wamid.h2", "Cevap", now.Add(-2*time.Hour)),
		obj{"from": bizPhone, "id": "wamid.h3", "timestamp": fmt.Sprint(now.Add(-2 * time.Hour).Unix()), "type": "text", "text": obj{"body": "Gitmedi"}, "history_context": obj{"status": "ERROR"}})))
	h.want(4, `SELECT count(*) FROM messages WHERE source IN ('phone', 'history')`)
	if after := figures(); after != before {
		t.Fatalf("figures changed:\n%s\nwere\n%s", after, before)
	}
	ops := h.do(call{method: "GET", path: "/api/v1/ops/overview", token: token}).data()
	var n float64
	for _, x := range ops["activity"].(map[string]any)["hours"].([]any) {
		n += x.(map[string]any)["from_phone"].(float64)
	}
	if n != 1 {
		t.Fatalf("messages sent from the phone: %v, want 1", n)
	}
}

// ── Robustness ─────────────────────────────────────────────────────────────

// What cannot be imported stays, with the reason, and the rest goes on; it
// is tried again later (after a fix) and removed after a month.
func TestUnreadableEventsAreKept(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	c := "905550000051"
	old := time.Now().AddDate(0, 0, -2)
	h.fromApp("history", obj{"history": "yarın"})
	h.fromApp("history", chunk(0, 1, 100, thread(c, textMsg(c, "wamid.g1", "İyi", old), obj{"from": c, "id": obj{"bad": true}}, textMsg(c, "wamid.g2", "Bu da", old))))
	h.fromApp("smb_message_echoes", obj{"message_echoes": []any{obj{"from": bizPhone, "to": c, "id": 5}, echo(c, "wamid.g3", "Echo", old)["message_echoes"].([]any)[0]}})
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person("abc", "Numarasız", "add"), obj{"type": "label", "action": "add"}, person(c, "Veli", "add")}})
	h.want(3, `SELECT count(*) FROM messages`)
	h.want(1, `SELECT count(*) FROM contacts WHERE address_book_name = 'Veli'`)
	h.want(4, rawRows+` WHERE last_error <> '' AND attempts > 0 AND retry_at > now()`)
	// Repaired data is imported by the next try.
	h.exec(`UPDATE coexistence_events SET value = replace(value::text, '{"bad": true}', '"wamid.g4"')::jsonb WHERE field = 'history'`)
	h.importAgain()
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.g4'`)
	h.want(3, rawRows)
	h.exec(`UPDATE coexistence_events SET received_at = now() - interval '31 days'`)
	h.importAgain()
	h.want(0, rawRows)
}

// A large chunk is imported in batches; a worker that dies goes on where it
// stopped, and one that still holds the import is not overtaken.
func TestHistoryImportResumes(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	old := time.Now().AddDate(0, 0, -20)
	var threads []obj
	for i := range 5 {
		c := fmt.Sprintf("9055501%05d", i)
		var ms []obj
		for j := range 150 {
			ms = append(ms, textMsg(c, fmt.Sprintf("wamid.r%d-%d", i, j), fmt.Sprint(j), old.Add(time.Duration(j)*time.Second)))
		}
		threads = append(threads, thread(c, ms...))
	}
	h.postApp("history", chunk(1, 1, 100, threads...))
	h.svc.messaging.SetImportBudget(1) // one batch per run
	h.pump(h.ctx(), 1)
	n := h.count(`SELECT count(*) FROM messages`)
	if n == 0 || n >= 750 {
		t.Fatalf("%d messages after one batch", n)
	}
	h.want(1, rawRows+` WHERE next_item > 0`)
	if st := h.importState(token); st["status"] != "running" {
		t.Fatalf("import: %v", st)
	}
	// Somebody else is at it.
	tx, err := h.pool.Begin(h.ctx())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(h.ctx(), `SELECT 1 FROM coexistence_imports FOR UPDATE`); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.messaging.ImportCoexistence(h.ctx(), testPNID); err != nil {
		t.Fatal(err)
	}
	h.want(n, `SELECT count(*) FROM messages`)
	// They died, and the task is lost: the sweep starts it again.
	if err := tx.Rollback(h.ctx()); err != nil {
		t.Fatal(err)
	}
	h.exec(`DELETE FROM outbox_events`)
	h.exec(`UPDATE coexistence_imports SET updated_at = now() - interval '2 minutes'`)
	h.importAgain()
	h.want(750, `SELECT count(*) FROM messages`)
	h.want(5, `SELECT count(*) FROM conversations`)
	if st := h.importState(token); st["status"] != "done" || st["messages"] != float64(750) {
		t.Fatalf("import: %v", st)
	}
}

// Events that came before their number was connected (or were stored by a
// version without the import) are imported once it is.
func TestEventsBeforeTheNumber(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	c := "905550000061"
	v, _ := json.Marshal(chunk(0, 1, 100, thread(c, textMsg(c, "wamid.n1", "Erken", time.Now().AddDate(0, 0, -2)))))
	h.exec(`INSERT INTO coexistence_events (waba_id, phone_number_id, field, value, value_sha256) VALUES ('` + testWABA + `', '777', 'history', '` + string(v) + `', 'a')`)
	h.importAgain()
	h.want(1, rawRows+` WHERE attempts = 0 AND last_error IS NULL`)
	h.exec(`UPDATE phone_numbers SET phone_number_id = '777'`)
	h.importAgain()
	h.want(0, rawRows)
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.n1'`)
}

// Deleting a contact removes them from what waits to be imported.
func TestDeleteContactCleansRawEvents(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	gone, stays := "905550000071", "905550000072"
	now := time.Now()
	h.webhookTP(whatsapptest.InboundFrom(testPNID, whatsapptest.Sender{WaID: gone, UserID: "US.gone", Username: "giden"}, "wamid.1", "Merhaba", now))
	old := now.AddDate(0, 0, -2)
	byID := obj{"context": obj{"user_id": "US.gone"}, "messages": []any{obj{"from_user_id": "US.gone", "id": "wamid.k3", "timestamp": fmt.Sprint(old.Unix()), "type": "text", "text": obj{"body": "gizli"}}}}
	h.postApp("history", chunk(0, 1, 100, thread(gone, textMsg(gone, "wamid.k1", "gizli", old)), byID, thread(stays, textMsg(stays, "wamid.k2", "açık", old))))
	h.postApp("smb_app_state_sync", obj{"state_sync": []any{person(gone, "Giden", "add"), person("+"+stays, "Kalan", "add")}})
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + h.messageContact("wamid.1") + "?erase=true", token: token}), 204, "")
	h.want(0, rawRows+` WHERE value::text LIKE '%`+gone+`%' OR value::text LIKE '%US.gone%' OR value::text LIKE '%gizli%'`)
	h.want(2, rawRows)
	h.drain()
	h.want(1, `SELECT count(*) FROM contacts`)
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.k2'`)
}
