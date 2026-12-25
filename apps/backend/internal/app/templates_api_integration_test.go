//go:build integration

package app

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/partners"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// templateEvents returns the template.status envelopes rc received, oldest
// first, failing on an invalid signature.
func templateEvents(t *testing.T, rc *hookReceiver) []map[string]any {
	t.Helper()
	var out []map[string]any
	for _, r := range rc.requests() {
		if r.env["type"] != "template.status" {
			continue
		}
		if !r.valid {
			t.Fatalf("template.status with an invalid signature: %v", r.env)
		}
		out = append(out, r.env["data"].(map[string]any))
	}
	return out
}

func TestTemplatesWithAPIKey(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.allowLocalReceivers()
	rc := newHookReceiver(t)
	h.createEndpoint(owner, rc, "template.status")

	read := h.apiKey(owner, "templates.read")
	key := h.apiKey(owner, "templates.manage")

	// A key finds the account a template belongs to through the numbers.
	r := h.do(call{method: "GET", path: "/api/v1/channels/phone-numbers", token: key, noBFF: true})
	h.expect(r, 200, "")
	acc := r.list()[0].(map[string]any)["account_id"].(string)
	h.expect(h.do(call{method: "GET", path: "/api/v1/channels/phone-numbers", token: read, noBFF: true}), 200, "")

	// The media header's example is uploaded with the key too.
	png := []byte("\x89PNG\r\n\x1a\nfake image bytes")
	samples := "/api/v1/templates/samples?filename=header.png" // the only account
	h.expect(h.rawUpload("POST", samples, read, "image/png", png), 403, "")
	up := h.rawUpload("POST", samples, key, "image/png", png)
	h.expect(up, 201, "")
	handle := up.data()["handle"].(string)

	body := map[string]any{"account_id": acc, "name": "order_shipped", "language": "en", "category": "UTILITY",
		"components": []any{
			map[string]any{"type": "HEADER", "format": "IMAGE", "example": map[string]any{"header_handle": []string{handle}}},
			map[string]any{"type": "BODY", "text": "Your order {{1}} is on its way.", "example": map[string]any{"body_text": [][]string{{"10421"}}}},
		}}
	// templates.read is not enough to submit.
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: read, noBFF: true, body: body}), 403, "")
	before := len(h.meta.CreatedTemplates())
	r = h.do(call{method: "POST", path: "/api/v1/templates", token: key, noBFF: true, body: body,
		headers: map[string]string{"Idempotency-Key": "tpl-order-shipped-en"}})
	h.expect(r, 201, "")
	tpl := r.data()
	if tpl["status"] != "PENDING" || tpl["account_id"] != acc || tpl["name"] != "order_shipped" {
		t.Fatalf("created template: %s", r.raw)
	}
	// A retry with the same key does not submit twice.
	r2 := h.do(call{method: "POST", path: "/api/v1/templates", token: key, noBFF: true, body: body,
		headers: map[string]string{"Idempotency-Key": "tpl-order-shipped-en"}})
	h.expect(r2, 201, "")
	if r2.data()["id"] != tpl["id"] || len(h.meta.CreatedTemplates()) != before+1 {
		t.Fatalf("idempotent retry submitted again: %s", r2.raw)
	}
	created := string(h.meta.CreatedTemplates()[before])
	if !strings.Contains(created, handle) {
		t.Fatalf("Meta did not get the header example: %s", created)
	}
	if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'template.create' AND actor_type = 'api_key'"); n != 1 {
		t.Fatalf("template.create audited %d times as the key", n)
	}
	path := "/api/v1/templates/" + tpl["id"].(string)
	h.expect(h.do(call{method: "GET", path: path, token: read, noBFF: true}), 200, "")

	// Meta's review result reaches the endpoint, signed.
	metaID := tpl["meta_template_id"].(string)
	h.webhook(whatsapptest.TemplateStatus(testWABA, metaID, "order_shipped", "en", "REJECTED", "INVALID_FORMAT"))
	h.pumpWebhooks()
	ev := templateEvents(t, rc)
	if len(ev) != 1 {
		t.Fatalf("template.status events: %v", ev)
	}
	d := ev[0]
	if d["template_id"] != tpl["id"] || d["meta_template_id"] != metaID || d["account_id"] != acc || d["waba_id"] != testWABA ||
		d["name"] != "order_shipped" || d["language"] != "en" || d["category"] != "UTILITY" || d["status"] != "REJECTED" ||
		d["previous_status"] != "PENDING" || d["reason"] != "INVALID_FORMAT" || d["source"] != "meta" || d["occurred_at"] == nil {
		t.Fatalf("template.status payload: %v", d)
	}
	// The same update again changes nothing and sends nothing.
	h.webhook(whatsapptest.TemplateStatus(testWABA, metaID, "order_shipped", "en", "REJECTED", "INVALID_FORMAT"))
	h.pumpWebhooks()
	if n := h.count("SELECT count(*) FROM outgoing_webhook_events WHERE type = 'template.status'"); n != 1 {
		t.Fatalf("a repeated status made %d events", n)
	}

	// A sync that finds a new status (a missed webhook) reports it too.
	h.meta.SetTemplateStatus(testWABA, "order_shipped", "en", "APPROVED", "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/accounts/" + acc + "/sync", token: owner}), 200, "")
	h.pumpWebhooks()
	ev = templateEvents(t, rc)
	if len(ev) != 2 || ev[1]["status"] != "APPROVED" || ev[1]["previous_status"] != "REJECTED" || ev[1]["source"] != "sync" ||
		ev[1]["reason"] != nil {
		t.Fatalf("sync event: %v", ev)
	}

	// Delete needs templates.manage as well.
	h.expect(h.do(call{method: "DELETE", path: path, token: read, noBFF: true}), 403, "")
	h.expect(h.do(call{method: "DELETE", path: path, token: key, noBFF: true}), 204, "")
	h.expect(h.do(call{method: "GET", path: path, token: read, noBFF: true}), 404, "NOT_FOUND")
}

func TestPartnerTemplatesWithAPIKey(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.partnerSetup()
	// A provider's key: the Partner API plus template management.
	key := h.apiKey(owner, partners.PermissionManage, "templates.manage", "webhooks.manage")
	h.allowLocalReceivers()
	rc := newHookReceiver(t)
	r := h.do(call{method: "POST", path: "/api/v1/partner/webhook-endpoints", token: key, body: map[string]any{
		"url": rc.srv.URL + "/hooks", "event_types": []string{"message.failed"}, "standard_event_types": []string{"template.status"}}})
	h.expect(r, 201, "")
	rc.mu.Lock()
	rc.secret = r.data()["secret"].(string)
	rc.mu.Unlock()

	acc := h.do(call{method: "GET", path: "/api/v1/channels/phone-numbers", token: key, noBFF: true}).list()[0].(map[string]any)["account_id"]
	if n := h.do(call{method: "GET", path: "/api/v1/partner/numbers", token: key}); n.list()[0].(map[string]any)["account_id"] != acc {
		t.Fatalf("the partner's number has no account: %s", n.raw)
	}
	// The only account is the default.
	r = h.do(call{method: "POST", path: "/api/v1/templates", token: key, noBFF: true, body: map[string]any{
		"name": "appointment_reminder", "language": "tr", "category": "UTILITY", "parameter_format": "NAMED",
		"components": []any{map[string]any{"type": "BODY", "text": "Merhaba, {{company_name}}: randevunuz {{date}} tarihinde.",
			"example": map[string]any{"body_text_named_params": []any{
				map[string]any{"param_name": "company_name", "example": "Yıldız Muhasebe"},
				map[string]any{"param_name": "date", "example": "3 Aralık"}}}}}}})
	h.expect(r, 201, "")
	if r.data()["account_id"] != acc {
		t.Fatalf("created on another account: %s", r.raw)
	}
	metaID := r.data()["meta_template_id"].(string)
	// A second one with its name and language would replace it: refused.
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: key, noBFF: true, body: map[string]any{
		"name": "appointment_reminder", "language": "tr", "category": "UTILITY",
		"components": []any{map[string]any{"type": "BODY", "text": "Randevunuz yarın."}}}}), 422, "VALIDATION_ERROR")
	if n := h.count("SELECT count(*) FROM message_templates WHERE meta_template_id = $1", metaID); n != 1 {
		t.Fatalf("the first template was replaced: %d", n)
	}
	// Not sendable while pending.
	list := func() map[string]any {
		r := h.do(call{method: "GET", path: "/api/v1/partner/templates", token: key, noBFF: true})
		h.expect(r, 200, "")
		for _, x := range r.list() {
			if m := x.(map[string]any); m["name"] == "appointment_reminder" {
				return m
			}
		}
		return nil
	}
	if list() != nil {
		t.Fatal("a pending template is listed as sendable")
	}

	h.webhook(whatsapptest.TemplateStatus(testWABA, metaID, "appointment_reminder", "tr", "APPROVED", "NONE"))
	h.pumpWebhooks()
	ev := templateEvents(t, rc)
	if len(ev) != 1 || ev[0]["status"] != "APPROVED" || ev[0]["previous_status"] != "PENDING" || ev[0]["reason"] != nil {
		t.Fatalf("provider's template.status: %v", ev)
	}
	got := list()
	if got == nil {
		t.Fatal("the approved template is not in /partner/templates")
	}
	if cn := got["company_name"].(map[string]any); cn["source"] != "convention" {
		t.Fatalf("company name of the new template: %v", got)
	}

	// With a second account the choice has to be made; a disabled one does
	// not count.
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
		VALUES ('Second', '990000000000001', '\\x00', 'active')`); err != nil {
		t.Fatal(err)
	}
	body := map[string]any{"name": "second_try", "language": "tr", "category": "UTILITY",
		"components": []any{map[string]any{"type": "BODY", "text": "Merhaba, faturanız hazır."}}}
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: key, noBFF: true, body: body}), 422, "VALIDATION_ERROR")
	if _, err := h.pool.Exec(h.ctx(), `UPDATE whatsapp_accounts SET status = 'disabled' WHERE name = 'Second'`); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: key, noBFF: true, body: body}), 201, "")
}
