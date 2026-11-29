//go:build integration

package app

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// threadTemplates returns the template snapshots of a conversation's
// messages, newest first, keyed by message id.
func (h *harness) threadTemplates(token, conversationID string) (map[string]map[string]any, map[string]string) {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/conversations/" + conversationID + "/messages", token: token})
	h.expect(r, 200, "")
	snaps, bodies := map[string]map[string]any{}, map[string]string{}
	for _, x := range r.list() {
		m := x.(map[string]any)
		id := m["id"].(string)
		bodies[id] = m["body"].(string)
		if s, ok := m["template"].(map[string]any); ok {
			snaps[id] = s
		}
	}
	return snaps, bodies
}

func dig(v any, keys ...any) any {
	for _, k := range keys {
		switch kk := k.(type) {
		case string:
			m, _ := v.(map[string]any)
			v = m[kk]
		case int:
			l, _ := v.([]any)
			if kk >= len(l) {
				return nil
			}
			v = l[kk]
		}
	}
	return v
}

// The inbox composer and the API both store what was sent: header media,
// body with its values, buttons with their final values. The messages API
// returns it, and the message's body is a readable summary.
func TestTemplateSnapshotInboxAndAPI(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	owner, _ := h.connect()
	h.mediaTemplate(owner)
	h.inbound(testCustomer, "wamid.snap1", "Fiyat?", time.Now())
	_, _ = h.pool.Exec(h.ctx(), "UPDATE contacts SET name = 'Ayşe Yılmaz', var1 = 'yaz-indirimi' WHERE phone_e164 = $1", "+"+testCustomer)
	conv := h.conversationOf(testCustomer)

	// Inbox composer (params resolved for the contact).
	r := h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: owner, body: map[string]any{
		"type": "template", "template": map[string]any{"name": "photo_offer", "language": "tr", "params": map[string]any{
			"body": []string{"{{first_name}}", "Yaz koleksiyonu"}, "buttons": []string{"", "{{var1}}"},
			"header_media": map[string]any{"type": "image", "link": "https://cdn.test/p.jpg"}}}}})
	h.expect(r, 202, "")
	inboxID := r.data()["id"].(string)
	if got := dig(r.data(), "template", "body", "text"); got != "Merhaba Ayşe, Yaz koleksiyonu için indirim!" {
		t.Fatalf("reply response template: %s", r.raw)
	}

	// API (Meta-style components) with an uploaded header image.
	r = h.do(call{method: "POST", path: "/api/v1/api-keys", token: owner, body: map[string]any{"name": "Sender", "scopes": []string{"messages.send", "conversations.read_all"}}})
	h.expect(r, 201, "")
	key := r.data()["secret"].(string)
	up := h.rawUpload("POST", "/api/v1/media?filename=offer.png", key, "image/png", []byte("\x89PNG\r\n\x1a\nheader image"))
	h.expect(up, 201, "")
	mediaID := up.data()["id"].(string)
	r = h.send(key, map[string]any{"to": "+" + testCustomer, "type": "template", "template": map[string]any{"name": "photo_offer", "language": "tr",
		"components": []any{
			map[string]any{"type": "header", "parameters": []any{map[string]any{"type": "image", "image": map[string]any{"id": mediaID}}}},
			map[string]any{"type": "body", "parameters": []any{map[string]any{"type": "text", "text": "Can"}, map[string]any{"type": "text", "text": "Kış"}}},
			map[string]any{"type": "button", "sub_type": "url", "index": "1", "parameters": []any{map[string]any{"type": "text", "text": "kis-2026"}}},
		}}})
	h.expect(r, 202, "")
	apiID := r.data()["id"].(string)
	if h.count("SELECT count(*) FROM media_files WHERE message_id = $1 AND meta_media_id = $2", apiID, mediaID) != 1 {
		t.Fatal("header media not recorded as a file of the message")
	}
	h.drain() // sends both and downloads the header image

	snaps, bodies := h.threadTemplates(owner, conv)
	in := snaps[inboxID]
	if in == nil || in["source"] != "sent" || in["name"] != "photo_offer" || in["language"] != "tr" || in["category"] != "MARKETING" {
		t.Fatalf("inbox snapshot: %v", in)
	}
	if dig(in, "header", "format") != "IMAGE" || dig(in, "header", "media", "link") != "https://cdn.test/p.jpg" {
		t.Fatalf("inbox header: %v", in["header"])
	}
	if dig(in, "body", "raw_text") != "Merhaba {{1}}, {{2}} için indirim!" || dig(in, "body", "params", "1") != "Ayşe" {
		t.Fatalf("inbox body: %v", in["body"])
	}
	if dig(in, "buttons", 0, "type") != "QUICK_REPLY" || dig(in, "buttons", 1, "url") != "https://shop.test/yaz-indirimi" {
		t.Fatalf("inbox buttons: %v", in["buttons"])
	}
	if bodies[inboxID] != "Merhaba Ayşe, Yaz koleksiyonu için indirim!" || strings.Contains(bodies[inboxID], "[template]") {
		t.Fatalf("inbox body summary: %q", bodies[inboxID])
	}
	api := snaps[apiID]
	if dig(api, "body", "text") != "Merhaba Can, Kış için indirim!" || dig(api, "buttons", 1, "url") != "https://shop.test/kis-2026" {
		t.Fatalf("api snapshot: %v", api)
	}
	if dig(api, "header", "media", "id") != mediaID {
		t.Fatalf("api header: %v", api["header"])
	}
	fileID, _ := dig(api, "header", "media", "file_id").(string)
	if fileID == "" {
		t.Fatalf("api header has no stored copy: %v", api["header"])
	}
	// The worker's download task (pump leaves media to the test).
	if err := h.svc.messaging.DownloadMedia(h.ctx(), uuid.MustParse(fileID)); err != nil {
		t.Fatal(err)
	}
	d, b := h.download("/api/v1/conversations/"+conv+"/media/"+fileID, owner)
	if d.StatusCode != 200 || !strings.Contains(string(b), "header image") {
		t.Fatalf("header copy: %d %q", d.StatusCode, b)
	}
	// The conversation list shows the summary, not the template's name.
	for _, c := range h.conversations(owner, "") {
		if lm, _ := c["last_message"].(map[string]any); lm != nil && strings.HasPrefix(lm["body"].(string), "[template]") {
			t.Fatalf("list preview: %v", lm)
		}
	}
	// What was sent does not change when the template does.
	if _, err := h.pool.Exec(h.ctx(), `UPDATE message_templates SET components = '[{"type":"BODY","text":"Yeni metin"}]' WHERE name = 'photo_offer'`); err != nil {
		t.Fatal(err)
	}
	snaps, _ = h.threadTemplates(owner, conv)
	if dig(snaps[inboxID], "body", "text") != "Merhaba Ayşe, Yaz koleksiyonu için indirim!" {
		t.Fatalf("snapshot followed the template: %v", snaps[inboxID])
	}
}

// Campaign and automation messages carry the snapshot with each contact's
// own values.
func TestTemplateSnapshotCampaignAndAutomation(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	owner, _ := h.connect()
	h.mediaTemplate(owner)
	h.svc.campaigns.TickInterval = 0
	tag := h.seedContacts(2, "+90553")
	r := h.do(call{method: "POST", path: "/api/v1/campaigns", token: owner, body: map[string]any{"name": "Snap", "template_name": "photo_offer",
		"template_language": "tr", "audience": map[string]any{"tag_id": tag}, "template_params": map[string]any{
			"body": []string{"{{first_name}}", "Bahar"}, "buttons": []string{"", "{{var1}}"},
			"header_media": map[string]any{"type": "image", "link": "https://cdn.test/c.jpg"}}}})
	h.expect(r, 201, "")
	camp := r.data()["id"].(string)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + camp + "/start", token: owner}), 200, "")
	if st := h.runCampaign(camp, 30*time.Second); st != "completed" {
		t.Fatalf("campaign %s", st)
	}
	rows, err := h.pool.Query(h.ctx(), `SELECT m.body, m.template_snapshot, c.name, c.var1 FROM messages m JOIN contacts c ON c.id = m.contact_id WHERE m.campaign_id = $1`, camp)
	if err != nil {
		t.Fatal(err)
	}
	n := 0
	for rows.Next() {
		var body, name, var1 string
		var raw []byte
		if err := rows.Scan(&body, &raw, &name, &var1); err != nil {
			t.Fatal(err)
		}
		var s map[string]any
		if err := json.Unmarshal(raw, &s); err != nil {
			t.Fatalf("snapshot %q: %v", raw, err)
		}
		first := strings.Fields(name)[0]
		if want := "Merhaba " + first + ", Bahar için indirim!"; dig(s, "body", "text") != want || body != want {
			t.Fatalf("campaign snapshot body %v / %q, want %q", dig(s, "body", "text"), body, want)
		}
		if dig(s, "buttons", 1, "url") != "https://shop.test/"+var1 || dig(s, "header", "media", "link") != "https://cdn.test/c.jpg" {
			t.Fatalf("campaign snapshot: %v", s)
		}
		n++
	}
	rows.Close()
	if n != 2 {
		t.Fatalf("campaign messages: %d", n)
	}
	if h.count("SELECT count(*) FROM media_files f JOIN messages m ON m.id = f.message_id WHERE m.campaign_id = $1", camp) != 0 {
		t.Fatal("campaign messages must not copy header media")
	}

	// Automation: a template step with a contact placeholder.
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
		SELECT id, '881', 'order_note', 'tr', 'UTILITY', 'APPROVED',
		'[{"type":"BODY","text":"Merhaba {{1}}, siparişiniz *hazır*."},{"type":"FOOTER","text":"Acme"},{"type":"BUTTONS","buttons":[{"type":"QUICK_REPLY","text":"Teşekkürler"}]}]'
		FROM whatsapp_accounts`); err != nil {
		t.Fatal(err)
	}
	auto := h.automation(owner, map[string]any{"name": "Not", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "send_template", "template": map[string]any{"name": "order_note", "language": "tr", "body": []string{"{{first_name}}"}}}}})
	h.webhook(whatsapptest.InboundText(testPNID, "905530000099", "wamid.snap-auto", "sipariş?", "Deniz Kaya", time.Now()))
	_, _ = h.pool.Exec(h.ctx(), "UPDATE contacts SET name = 'Deniz Kaya' WHERE phone_e164 = '+905530000099'")
	h.drain()
	if h.runs(auto) != 1 {
		t.Fatal("automation did not run")
	}
	snaps, bodies := h.threadTemplates(owner, h.conversationOf("905530000099"))
	if len(snaps) != 1 {
		t.Fatalf("automation snapshots: %v", snaps)
	}
	for id, s := range snaps {
		if s["source"] != "sent" || s["footer"] != "Acme" || dig(s, "buttons", 0, "text") != "Teşekkürler" {
			t.Fatalf("automation snapshot: %v", s)
		}
		text, _ := dig(s, "body", "text").(string)
		if !strings.HasPrefix(text, "Merhaba ") || strings.Contains(text, "{{") || bodies[id] != strings.ReplaceAll(text, "*", "") {
			t.Fatalf("automation body %q / summary %q", text, bodies[id])
		}
	}
}

// Template messages stored before snapshots are rebuilt from the current
// definition and the payload's values; a deleted template shows its name
// only. Another tenant reads neither.
func TestTemplateSnapshotFallbackAndIsolation(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	owner, _ := h.connect()
	h.mediaTemplate(owner)
	h.inbound(testCustomer, "wamid.snap-old", "Merhaba", time.Now().Add(-time.Hour))
	conv := h.conversationOf(testCustomer)
	insert := func(name, payload string) string {
		t.Helper()
		var id string
		if err := h.pool.QueryRow(h.ctx(), `INSERT INTO messages (phone_number_id, contact_id, direction, type, body, payload, status, status_rank, source)
			SELECT v.phone_number_id, v.contact_id, 'outbound', 'template', '[template] ' || $2::text, $3::jsonb, 'delivered', 4, 'api'
			FROM conversations v WHERE v.id = $1 RETURNING id`, conv, name, payload).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	withParams := insert("photo_offer", `{"type":"template","template":{"name":"photo_offer","language":{"code":"tr"},
		"components":[{"type":"body","parameters":[{"type":"text","text":"Eski"}]}]}}`)
	gone := insert("otopoly_contract_otp", `{"type":"template","template":{"name":"otopoly_contract_otp","language":{"code":"tr"}}}`)

	snaps, _ := h.threadTemplates(owner, conv)
	old := snaps[withParams]
	if old["source"] != "reconstructed" || old["missing_params"] != true {
		t.Fatalf("rebuilt: %v", old)
	}
	if dig(old, "body", "text") != "Merhaba Eski, {{2}} için indirim!" || dig(old, "body", "params", "1") != "Eski" {
		t.Fatalf("rebuilt body: %v", old["body"])
	}
	if dig(old, "buttons", 1, "url") != "https://shop.test/{{1}}" {
		t.Fatalf("rebuilt buttons: %v", old["buttons"])
	}
	if g := snaps[gone]; g["source"] != "missing" || g["name"] != "otopoly_contract_otp" || g["language"] != "tr" || g["body"] != nil {
		t.Fatalf("missing template: %v", g)
	}

	// A fresh snapshot for the isolation check.
	r := h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: owner, body: map[string]any{
		"type": "template", "template": map[string]any{"name": "order_update", "language": "en"}}})
	h.expect(r, 202, "")
	if h.count("SELECT count(*) FROM messages WHERE template_snapshot IS NOT NULL") != 1 {
		t.Fatal("snapshot not stored")
	}
	hb := h.tenant("snapbeta")
	ownerB := hb.setupOwnerAs("owner@snapbeta.test")
	if rb := hb.do(call{method: "GET", path: "/api/v1/conversations/" + conv + "/messages", token: ownerB}); rb.status != 404 {
		t.Fatalf("other tenant read the thread: %d %s", rb.status, rb.raw)
	}
	if hb.count("SELECT count(*) FROM messages WHERE template_snapshot IS NOT NULL") != 0 {
		t.Fatal("row-level security let another tenant read a snapshot")
	}
}
