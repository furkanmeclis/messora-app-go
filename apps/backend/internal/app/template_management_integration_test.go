//go:build integration

package app

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
)

// templateNamed is the stored template of the first account.
func (h *harness) templateNamed(token, name string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/templates", token: token})
	h.expect(r, 200, "")
	for _, x := range r.list() {
		if t := x.(map[string]any); t["name"] == name {
			return t
		}
	}
	h.t.Fatalf("no template %s: %s", name, r.raw)
	return nil
}

func (h *harness) waAccount() uuid.UUID {
	h.t.Helper()
	var id uuid.UUID
	if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM whatsapp_accounts").Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	return id
}

func (h *harness) syncTemplates() {
	h.t.Helper()
	if _, err := h.svc.channels.SyncTemplates(h.ctx(), h.waAccount()); err != nil {
		h.t.Fatal(err)
	}
}

func bodyOnly(text string) []any { return []any{map[string]any{"type": "BODY", "text": text}} }

func (h *harness) editTemplate(token, id, text string) resp {
	h.t.Helper()
	return h.do(call{method: "PATCH", path: "/api/v1/templates/" + id, token: token, body: map[string]any{"components": bodyOnly(text)}})
}

func (h *harness) templateEventsStored() int {
	return h.count("SELECT count(*) FROM whatsapp_account_events WHERE kind = 'template_change'")
}

// Tags are the workspace's own: on the name, for every language, kept by
// syncs, and never another workspace's.
func TestTemplateTags(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.meta.AddTemplate(testWABA, whatsapp.TemplateInfo{ID: "779", Name: "order_update", Language: "tr", Category: "UTILITY", Status: "APPROVED",
		Components: []byte(`[{"type":"BODY","text":"Siparişiniz yolda."}]`)})
	h.syncTemplates()
	agent, _ := h.invite(owner, "agent@example.com", "agent")

	r := h.do(call{method: "POST", path: "/api/v1/template-tags", token: owner, body: map[string]any{"name": " Kış  sezonu ", "color": "amber"}})
	h.expect(r, 201, "")
	tag := r.data()["id"].(string)
	if r.data()["name"] != "Kış sezonu" || r.data()["template_count"] != float64(0) {
		t.Fatalf("tag: %s", r.raw)
	}
	again := h.do(call{method: "POST", path: "/api/v1/template-tags", token: owner, body: map[string]any{"name": "KIŞ SEZONU"}})
	h.expect(again, 201, "")
	if again.data()["id"] != tag {
		t.Fatalf("a second tag of the same name: %s", again.raw)
	}
	id := h.templateNamed(owner, "order_update")["id"].(string)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/templates/" + id + "/tags", token: agent, body: map[string]any{"tag_ids": []string{tag}}}), 403, "")
	set := h.do(call{method: "PUT", path: "/api/v1/templates/" + id + "/tags", token: owner, body: map[string]any{"tag_ids": []string{tag}}})
	h.expect(set, 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/templates/" + id + "/tags", token: owner, body: map[string]any{"tag_ids": []string{uuid.NewString()}}}), 422, "")

	tagged := func() int {
		r := h.do(call{method: "GET", path: "/api/v1/templates?tag_id=" + tag, token: owner})
		h.expect(r, 200, "")
		return len(r.list())
	}
	if n := tagged(); n != 2 {
		t.Fatalf("%d templates with the tag, want both languages", n)
	}
	// Syncs keep it, also when Meta leaves the template out for a while.
	h.syncTemplates()
	if _, err := h.pool.Exec(h.ctx(), "DELETE FROM message_templates"); err != nil {
		t.Fatal(err)
	}
	h.syncTemplates()
	if n := tagged(); n != 2 {
		t.Fatalf("%d templates with the tag after syncs", n)
	}

	// Rename, recolour; a name that is taken is refused.
	other := h.do(call{method: "POST", path: "/api/v1/template-tags", token: owner, body: map[string]any{"name": "Kargo"}})
	h.expect(other, 201, "")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/template-tags/" + tag, token: owner, body: map[string]any{"name": "kargo"}}), 409, "TEMPLATE_TAG_EXISTS")
	up := h.do(call{method: "PATCH", path: "/api/v1/template-tags/" + tag, token: owner, body: map[string]any{"name": "Yaz", "color": "teal"}})
	h.expect(up, 200, "")
	if up.data()["name"] != "Yaz" || up.data()["color"] != "teal" || up.data()["template_count"] != float64(1) {
		t.Fatalf("renamed: %s", up.raw)
	}

	// Another workspace neither sees nor changes them.
	b := h.tenant("beta")
	bOwner := b.ownerSession("beta-owner@example.com", "Beta Owner")
	list := b.do(call{method: "GET", path: "/api/v1/template-tags", token: bOwner})
	b.expect(list, 200, "")
	if len(list.list()) != 0 {
		t.Fatalf("another workspace's tags: %s", list.raw)
	}
	b.expect(b.do(call{method: "PATCH", path: "/api/v1/template-tags/" + tag, token: bOwner, body: map[string]any{"name": "x"}}), 404, "")
	b.expect(b.do(call{method: "DELETE", path: "/api/v1/template-tags/" + tag, token: bOwner}), 404, "")
	for _, table := range []string{"template_tags", "template_tag_links", "template_edits"} {
		if n := b.count("SELECT count(*) FROM " + table); n != 0 {
			t.Fatalf("%s: another workspace reads %d rows", table, n)
		}
	}

	h.expect(h.do(call{method: "DELETE", path: "/api/v1/template-tags/" + tag, token: owner}), 204, "")
	if n := h.count("SELECT count(*) FROM template_tag_links"); n != 0 {
		t.Fatalf("%d links of a deleted tag", n)
	}
}

// A change is told once, whether the webhook or the sync sees it first.
func TestTemplateChangeToldOnce(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.notifyPump()
	count := func(kind string) int { h.notifyPump(); return h.kindTotal(owner, kind) }
	if n := count("template.approved"); n != 0 {
		t.Fatalf("%d notifications for templates found at the first sync", n)
	}
	events := h.templateEventsStored()

	// Webhook first, then a sync that sees the same.
	h.meta.SetTemplateStatus(testWABA, "promo", "en", "REJECTED", "INVALID_FORMAT")
	h.webhook(whatsapptest.AccountChange(testWABA, "message_template_status_update", map[string]any{"event": "REJECTED",
		"message_template_id": 778, "message_template_name": "promo", "message_template_language": "en", "reason": "INVALID_FORMAT",
		"message_template_category": "MARKETING",
		"rejection_info":            map[string]any{"reason": "The variables have no example.", "recommendation": "Add an example for every variable."}}))
	h.syncTemplates()
	if n := count("template.rejected"); n != 1 {
		t.Fatalf("%d notifications for one rejection", n)
	}
	if n := h.templateEventsStored(); n != events+1 {
		t.Fatalf("%d stored changes, want one more than %d", n, events)
	}
	p := h.templateNamed(owner, "promo")
	if p["rejection_detail"] != "The variables have no example." || p["rejection_recommendation"] != "Add an example for every variable." {
		t.Fatalf("the sync lost Meta's recommendation: %v", p)
	}

	// Sync first, then the webhook.
	h.meta.SetTemplateStatus(testWABA, "order_update", "en", "PAUSED", "")
	h.syncTemplates()
	h.webhook(whatsapptest.AccountChange(testWABA, "message_template_status_update", map[string]any{"event": "PAUSED",
		"message_template_id": 777, "message_template_name": "order_update", "message_template_language": "en", "reason": "NONE",
		"other_info": map[string]any{"title": "FIRST_PAUSE", "description": "Paused for 3 hours."}}))
	if n := count("template.paused"); n != 1 {
		t.Fatalf("%d notifications for one pause", n)
	}
	o := h.templateNamed(owner, "order_update")
	if o["status"] != "PAUSED" || o["status_title"] != "FIRST_PAUSE" {
		t.Fatalf("paused: %v", o)
	}
	// A late webhook does not undo what came after it.
	h.webhook([]byte(strings.Replace(string(whatsapptest.AccountChange(testWABA, "message_template_status_update", map[string]any{"event": "APPROVED",
		"message_template_id": 777, "message_template_name": "order_update", "message_template_language": "en", "reason": "NONE"})),
		`"time":`, `"time":1600000000,"was":`, 1)))
	if o := h.templateNamed(owner, "order_update"); o["status"] != "PAUSED" {
		t.Fatalf("an old webhook changed the status to %v", o["status"])
	}

	tl := h.do(call{method: "GET", path: "/api/v1/templates/" + o["id"].(string) + "/timeline", token: owner})
	h.expect(tl, 200, "")
	if e := tl.list()[0].(map[string]any); e["type"] != "status" || e["from"] != "APPROVED" || e["to"] != "PAUSED" {
		t.Fatalf("timeline: %s", tl.raw)
	}
	items := h.notificationsOf(owner, "template.paused")
	if link, _ := items[0]["link"].(string); link != "/templates/"+o["id"].(string) {
		t.Fatalf("link: %v", items[0])
	}
}

// Many changes found by one sync become one notification.
func TestTemplateSyncDoesNotFlood(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	names := []string{"a_one", "a_two", "a_three", "a_four", "a_five"}
	for i, n := range names {
		h.meta.AddTemplate(testWABA, whatsapp.TemplateInfo{ID: "88" + string(rune('0'+i)), Name: n, Language: "en", Category: "UTILITY",
			Status: "PENDING", Components: []byte(`[{"type":"BODY","text":"Hi"}]`)})
	}
	h.syncTemplates()
	for _, n := range names {
		h.meta.SetTemplateStatus(testWABA, n, "en", "APPROVED", "NONE")
	}
	h.syncTemplates()
	h.notifyPump()
	got := h.notificationsOf(owner, "template.approved")
	if len(got) != 1 || got[0]["link"] != "/templates" {
		t.Fatalf("notifications: %v", got)
	}
}

// Meta announces a category change, then makes it.
func TestTemplateCategoryChange(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	at := time.Now().Add(24 * time.Hour).Unix()
	h.webhook(whatsapptest.AccountChange(testWABA, "template_category_update", map[string]any{"message_template_id": 777,
		"message_template_name": "order_update", "message_template_language": "en", "new_category": "UTILITY", "correct_category": "MARKETING",
		"category_update_timestamp": at}))
	o := h.templateNamed(owner, "order_update")
	if o["category"] != "UTILITY" || o["announced_category"] != "MARKETING" || o["announced_category_at"] == nil {
		t.Fatalf("announced: %v", o)
	}
	h.webhook(whatsapptest.AccountChange(testWABA, "template_category_update", map[string]any{"message_template_id": 777,
		"message_template_name": "order_update", "message_template_language": "en", "previous_category": "UTILITY", "new_category": "MARKETING"}))
	o = h.templateNamed(owner, "order_update")
	if o["category"] != "MARKETING" || o["previous_category"] != "UTILITY" || o["announced_category"] != nil {
		t.Fatalf("changed: %v", o)
	}
	// The status webhook carries the category too: no second change.
	h.meta.ChangeTemplate(testWABA, "order_update", "en", func(t *whatsapp.TemplateInfo) { t.Category, t.PreviousCategory = "MARKETING", "UTILITY" })
	h.syncTemplates()
	h.notifyPump()
	if n := h.kindTotal(owner, "template.category_changed"); n != 2 {
		t.Fatalf("%d notifications, want the announcement and the change", n)
	}
	tl := h.do(call{method: "GET", path: "/api/v1/templates/" + o["id"].(string) + "/timeline", token: owner})
	h.expect(tl, 200, "")
	var kinds []string
	for _, e := range tl.list() {
		kinds = append(kinds, e.(map[string]any)["type"].(string))
	}
	if !slices.Contains(kinds, "category") || !slices.Contains(kinds, "category_announced") {
		t.Fatalf("timeline: %s", tl.raw)
	}
}

// An approved template takes one edit a day; a rejected one any number.
func TestTemplateEditLimits(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	id := h.templateNamed(owner, "order_update")["id"].(string)

	h.expect(h.editTemplate(owner, id, "Your order shipped."), 422, "") // nothing changed
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/templates/" + id, token: owner,
		body: map[string]any{"category": "MARKETING", "components": bodyOnly("Your order is on its way.")}}), 422, "")

	// Meta refuses: nothing counted, nothing changed.
	h.meta.RefuseTemplateEdits(100, "You can only edit this template once a day")
	h.expect(h.editTemplate(owner, id, "Your order is on its way."), 502, "")
	h.meta.RefuseTemplateEdits(0, "")
	if n := h.count("SELECT count(*) FROM template_edits"); n != 0 {
		t.Fatalf("%d edits recorded after a refusal", n)
	}

	r := h.editTemplate(owner, id, "Your order is on its way.")
	h.expect(r, 200, "")
	if r.data()["status"] != "PENDING" || r.data()["submitted_by"] == nil {
		t.Fatalf("edited: %s", r.raw)
	}
	if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'template.update'"); n != 1 {
		t.Fatalf("%d audit entries", n)
	}
	// In review: not now. Approved again: tomorrow.
	h.expect(h.editTemplate(owner, id, "Third text"), 409, "TEMPLATE_NOT_EDITABLE")
	h.meta.SetTemplateStatus(testWABA, "order_update", "en", "APPROVED", "NONE")
	h.webhook(whatsapptest.TemplateStatus(testWABA, "777", "order_update", "en", "APPROVED", "NONE"))
	h.expect(h.editTemplate(owner, id, "Third text"), 409, "TEMPLATE_EDIT_LIMIT")
	u := h.do(call{method: "GET", path: "/api/v1/templates/" + id + "/usage", token: owner})
	h.expect(u, 200, "")
	if e := u.data()["edit"].(map[string]any); e["allowed"] != false || e["reason"] != "limit" || e["left_24h"] != float64(0) ||
		e["left_30d"] != float64(9) || e["next_at"] == nil {
		t.Fatalf("edit state: %s", u.raw)
	}
	// A day later there is one more.
	if _, err := h.pool.Exec(h.ctx(), "UPDATE template_edits SET created_at = created_at - interval '25 hours'"); err != nil {
		t.Fatal(err)
	}
	h.expect(h.editTemplate(owner, id, "Third text"), 200, "")

	// A rejected one is not limited and may change its category.
	h.webhook(whatsapptest.TemplateStatus(testWABA, "777", "order_update", "en", "REJECTED", "INVALID_FORMAT"))
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/templates/" + id, token: owner,
		body: map[string]any{"category": "MARKETING", "components": bodyOnly("Fourth text")}}), 200, "")
	if n := len(h.meta.TemplateEdits()); n != 3 {
		t.Fatalf("%d edits reached Meta", n)
	}
	tl := h.do(call{method: "GET", path: "/api/v1/templates/" + id + "/timeline", token: owner})
	h.expect(tl, 200, "")
	n := 0
	for _, x := range tl.list() {
		if x.(map[string]any)["type"] == "edited" {
			n++
		}
	}
	if n != 3 {
		t.Fatalf("timeline shows %d edits: %s", n, tl.raw)
	}
}

// Meta refuses an edit: the member's right to edit is not used up, the
// template is read again, the answer says what can be done, and the log has
// Meta's numbers but neither the template's text nor the token.
func TestTemplateEditRefusedByMeta(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	tpl := h.templateNamed(owner, "order_update")
	id := tpl["id"].(string)

	// Meta moved the template to another category without a webhook.
	h.meta.ChangeTemplate(testWABA, "order_update", "en", func(t *whatsapp.TemplateInfo) { t.Category = "MARKETING" })
	refusal := whatsapp.APIError{Code: 100, Subcode: 1234567, Message: "Invalid parameter", FBTraceID: "TraceEdit1",
		UserTitle: "Not possible", UserMsg: "This template cannot be changed: Secret text"}
	h.meta.RefuseTemplateEditsAs(refusal)
	r := h.do(call{method: "PATCH", path: "/api/v1/templates/" + id, token: owner, headers: map[string]string{"Accept-Language": "de"},
		body: map[string]any{"components": bodyOnly("Secret text")}})
	h.expect(r, 502, "META_API_ERROR")
	x, _ := r.body["error"].(map[string]any)["explanation"].(map[string]any)
	if x["key"] != "template_edit_refused" || x["title"] != "Meta hat diese Änderung nicht angenommen" || x["trace_id"] != "TraceEdit1" ||
		x["raw"] != refusal.UserMsg {
		t.Fatalf("explanation: %s", r.raw)
	}
	if n := h.count("SELECT count(*) FROM template_edits"); n != 0 {
		t.Fatalf("%d edits recorded after a refusal", n)
	}
	now := h.templateNamed(owner, "order_update")
	if now["category"] != "MARKETING" || now["status"] != "APPROVED" || !strings.Contains(fmt.Sprint(now["components"]), "Your order shipped.") {
		t.Fatalf("template after the refusal: %v", now)
	}
	u := h.do(call{method: "GET", path: "/api/v1/templates/" + id + "/usage", token: owner})
	h.expect(u, 200, "")
	if e := u.data()["edit"].(map[string]any); e["allowed"] != true || e["left_24h"] != float64(1) || e["left_30d"] != float64(10) {
		t.Fatalf("edit state: %s", u.raw)
	}

	// The same service with a log that is read: edit, create, delete.
	var out bytes.Buffer
	sealer, err := crypto.NewSealer(bytes.Repeat([]byte{7}, 32), nil)
	if err != nil {
		t.Fatal(err)
	}
	svc := channels.New(h.pool, sealer, h.svc.channels.Client(), slog.New(slog.NewTextHandler(&out, nil)))
	logged := func(operation string, want ...string) {
		t.Helper()
		line := out.String()
		out.Reset()
		for _, w := range append(want, "level=WARN", "operation="+operation, "code=100") {
			if !strings.Contains(line, w) {
				t.Errorf("%s: no %q in the log: %s", operation, w, line)
			}
		}
		for _, secret := range []string{"Secret text", "Your order shipped", testToken} {
			if strings.Contains(line, secret) {
				t.Errorf("%s: %q is in the log", operation, secret)
			}
		}
	}
	uid := uuid.MustParse(id)
	secret := json.RawMessage(`[{"type":"BODY","text":"Secret text"}]`)
	if _, err := svc.EditTemplate(h.ctx(), uid, channels.TemplateEdit{Components: secret}); err == nil {
		t.Fatal("edit accepted")
	}
	logged("edit", "subcode=1234567", "fbtrace_id=TraceEdit1", "template_id="+id)

	h.meta.FailOnce("POST", "message_templates", 100, "Refused: Secret text")
	if _, err := svc.CreateTemplate(h.ctx(), channels.TemplateInput{AccountID: h.waAccount(), Name: "news", Language: "en", Category: "MARKETING",
		Components: secret}); err == nil {
		t.Fatal("template created")
	}
	logged("create", "fbtrace_id=mock")

	h.meta.FailOnce("DELETE", "message_templates", 100, "Refused: Secret text")
	if err := svc.DeleteTemplate(h.ctx(), uid); err != nil { // 100: gone at Meta already
		t.Fatal(err)
	}
	logged("delete", "fbtrace_id=mock", "template_id="+id)
}

// A refusal for another reason (the token) keeps its own explanation.
func TestTemplateEditRefusedForTheToken(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	id := h.templateNamed(owner, "order_update")["id"].(string)
	h.meta.RefuseTemplateEdits(190, "Session has expired")
	r := h.editTemplate(owner, id, "New text")
	h.expect(r, 502, "META_API_ERROR")
	if x := r.body["error"].(map[string]any)["explanation"].(map[string]any); x["key"] != "token_invalid" {
		t.Fatalf("explanation: %s", r.raw)
	}
	if n := h.count("SELECT count(*) FROM template_edits"); n != 0 {
		t.Fatalf("%d edits recorded after a refusal", n)
	}
}

// Two edits at once: the limit lets one through.
func TestConcurrentTemplateEdits(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	id := h.templateNamed(owner, "order_update")["id"].(string)
	codes := make(chan int, 2)
	for _, text := range []string{"Text A", "Text B"} {
		go func() { codes <- h.editTemplate(owner, id, text).status }()
	}
	a, b := <-codes, <-codes
	if a+b != 200+409 || len(h.meta.TemplateEdits()) != 1 {
		t.Fatalf("answers %d and %d, %d edits at Meta", a, b, len(h.meta.TemplateEdits()))
	}
}

// A campaign that still sends blocks the edit and is named; automations and
// earlier campaigns are listed.
func TestTemplateEditBlockedByCampaign(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	id := h.templateNamed(owner, "order_update")["id"].(string)
	var campaign string
	if err := h.pool.QueryRow(h.ctx(), `INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, audience)
		VALUES ('Spring sale', 'paused', $1, 'order_update', 'en', '{}') RETURNING id`, phoneID).Scan(&campaign); err != nil {
		t.Fatal(err)
	}
	h.automation(owner, map[string]any{"name": "Order news", "trigger_type": "message_received",
		"trigger": map[string]any{"match": "contains", "keywords": []string{"order"}},
		"steps":   []any{map[string]any{"type": "send_template", "template": map[string]any{"name": "order_update", "language": "en"}}}})

	r := h.editTemplate(owner, id, "New text")
	h.expect(r, 409, "TEMPLATE_IN_CAMPAIGN")
	if !strings.Contains(string(r.raw), "Spring sale") {
		t.Fatalf("the campaign is not named: %s", r.raw)
	}
	if n := len(h.meta.TemplateEdits()); n != 0 {
		t.Fatalf("%d edits reached Meta", n)
	}
	u := h.do(call{method: "GET", path: "/api/v1/templates/" + id + "/usage", token: owner})
	h.expect(u, 200, "")
	d := u.data()
	if len(d["campaigns"].([]any)) != 1 || d["automation_count"] != float64(1) || d["edit"].(map[string]any)["reason"] != "campaign" {
		t.Fatalf("usage: %s", u.raw)
	}
	if _, err := h.pool.Exec(h.ctx(), "UPDATE campaigns SET status = 'completed' WHERE id = $1", campaign); err != nil {
		t.Fatal(err)
	}
	h.expect(h.editTemplate(owner, id, "New text"), 200, "")
}

// A manager's edit waits for approval like a new template; a key with
// templates.manage edits directly.
func TestTemplateEditApproval(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	manager, managerID := h.invite(owner, "manager@example.com", "manager")
	id := h.templateNamed(owner, "order_update")["id"].(string)
	r := h.editTemplate(manager, id, "Your order is on its way.")
	h.expect(r, 202, "")
	if r.data()["action_type"] != "template.update" || len(h.meta.TemplateEdits()) != 0 {
		t.Fatalf("request: %s", r.raw)
	}
	d := h.do(call{method: "POST", path: "/api/v1/approvals/" + r.data()["id"].(string) + "/decision", token: owner, body: map[string]any{"approve": true}})
	h.expect(d, 200, "")
	if d.data()["status"] != "approved" || len(h.meta.TemplateEdits()) != 1 {
		t.Fatalf("decision: %s", d.raw)
	}
	if by := h.templateNamed(owner, "order_update")["submitted_by"].(map[string]any); by["id"] != managerID {
		t.Fatalf("submitted by %v", by)
	}
	// The manager hears of the outcome too.
	h.webhook(whatsapptest.TemplateStatus(testWABA, "777", "order_update", "en", "REJECTED", "INVALID_FORMAT"))
	h.notifyPump()
	if n := h.kindTotal(manager, "template.rejected"); n != 1 {
		t.Fatalf("submitter told %d times", n)
	}
	if n := h.kindTotal(owner, "template.rejected"); n != 1 {
		t.Fatalf("owner told %d times", n)
	}
	key := h.apiKey(owner, "templates.manage")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/templates/" + id, token: key, noBFF: true, body: map[string]any{"components": bodyOnly("By key")}}), 200, "")
	read := h.apiKey(owner, "templates.read")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/templates/" + id, token: read, noBFF: true, body: map[string]any{"components": bodyOnly("No")}}), 403, "")
}

// The figures count a template's messages in and outside campaigns.
func TestTemplateStats(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	id := h.templateNamed(owner, "order_update")["id"].(string)
	h.inbound("905550001122", "wamid.stats1", "Hi", time.Now())
	var contact string
	if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM contacts LIMIT 1").Scan(&contact); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/messages", token: owner, body: map[string]any{"to": "+905550001122", "type": "template",
		"phone_number_id": phoneID, "template": map[string]any{"name": "order_update", "language": "en"}}}), 202, "")
	h.drain()
	r := h.do(call{method: "GET", path: "/api/v1/templates/" + id + "/stats", token: owner})
	h.expect(r, 200, "")
	if r.data()["sent"] != float64(1) || r.data()["replied"] != float64(0) {
		t.Fatalf("figures: %s", r.raw)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/templates/" + id + "/stats?from=2024-01-01T00:00:00Z&to=2026-01-01T00:00:00Z", token: owner}), 422, "")
}

// The hourly job reads every active account at its own minute.
func TestTemplateSyncSpread(t *testing.T) {
	h := newHarness(t)
	h.connect()
	if _, err := h.pool.Exec(h.ctx(), "UPDATE outbox_events SET published_at = now() WHERE published_at IS NULL"); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.channels.SyncAccountTemplates(h.ctx(), nil); err != nil {
		t.Fatal(err)
	}
	if n := h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:channels:template_sync' AND published_at IS NULL"); n != 1 {
		t.Fatalf("%d syncs queued", n)
	}
}
