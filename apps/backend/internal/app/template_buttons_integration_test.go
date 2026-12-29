//go:build integration

package app

import (
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// buttonsTemplate gives order_update, at Meta and here, a body with a
// variable and these quick reply buttons.
func (h *harness) buttonsTemplate(texts ...string) {
	h.t.Helper()
	buttons := []any{map[string]any{"type": "URL", "text": "Shop", "url": "https://shop.example.com"}}
	for _, x := range texts {
		buttons = append(buttons, map[string]any{"type": "QUICK_REPLY", "text": x})
	}
	raw, _ := json.Marshal([]any{map[string]any{"type": "BODY", "text": "Hello"}, map[string]any{"type": "BUTTONS", "buttons": buttons}})
	h.meta.ChangeTemplate(testWABA, "order_update", "en", func(t *whatsapp.TemplateInfo) { t.Components = raw })
	h.syncTemplates()
}

func (h *harness) buttonsPath() string {
	h.t.Helper()
	var id string
	if err := h.pool.QueryRow(h.ctx(), "SELECT id::text FROM message_templates WHERE name = 'order_update' AND language = 'en'").Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	return "/api/v1/templates/" + id + "/button-automations"
}

func (h *harness) assignButton(token, text string, automation any) resp {
	h.t.Helper()
	return h.do(call{method: "PATCH", path: h.buttonsPath(), token: token, body: map[string]any{
		"assignments": []any{map[string]any{"button_text": text, "automation_id": automation}}}})
}

// button is the entry of a button in an answer about buttons.
func (h *harness) button(r resp, text string) map[string]any {
	h.t.Helper()
	h.expect(r, 200, "")
	for _, b := range r.data()["buttons"].([]any) {
		if m := b.(map[string]any); m["button_text"] == text {
			return m
		}
	}
	h.t.Fatalf("no button %q in %s", text, r.raw)
	return nil
}

func (h *harness) campaignButtons(token, id string) resp {
	h.t.Helper()
	return h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/button-automations", token: token})
}

func (h *harness) wantTaps(token, id, text string, pressed, started int) {
	h.t.Helper()
	b := h.button(h.campaignButtons(token, id), text)
	if b["pressed"] != float64(pressed) || b["started"] != float64(started) {
		h.t.Fatalf("taps on %s: %v, want %d and %d", text, b, pressed, started)
	}
}

// buttonOnly is an active automation that only a button starts.
func (h *harness) buttonOnly(token, name string, step map[string]any) string {
	return h.automation(token, map[string]any{"name": name, "active": true, "trigger_type": "template_button", "steps": []any{step}})
}

func addTag(tag string) map[string]any { return map[string]any{"type": "add_tag", "tag": tag} }

// buttonCampaign sends order_update to the test customer.
func (h *harness) buttonCampaign(token string, start map[string]any) string {
	h.t.Helper()
	h.metaHasTemplates()
	if h.count("SELECT count(*) FROM contacts WHERE phone_e164 = $1", "+"+testCustomer) == 0 {
		h.exec("INSERT INTO contacts (phone_e164, name, source) VALUES ($1, 'Customer', 'import')", "+"+testCustomer)
	}
	var contact string
	if err := h.pool.QueryRow(h.ctx(), "SELECT id::text FROM contacts WHERE phone_e164 = $1", "+"+testCustomer).Scan(&contact); err != nil {
		h.t.Fatal(err)
	}
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"contact_ids": []string{contact}}})
	h.expect(h.campaignAct(token, id, "start", start), 200, "")
	if start["scheduled_at"] == nil {
		if st := h.runCampaign(id, 30*time.Second); st != "completed" {
			h.t.Fatalf("campaign %s", st)
		}
	}
	return id
}

// tapOn is the webhook of a customer's tap under a campaign's message.
func (h *harness) tapOn(campaign, wamid, text string) []byte {
	h.t.Helper()
	var to string
	if err := h.pool.QueryRow(h.ctx(), "SELECT wamid FROM messages WHERE campaign_id = $1 AND wamid IS NOT NULL", campaign).Scan(&to); err != nil {
		h.t.Fatal(err)
	}
	raw := string(inboundButton(testCustomer, wamid, text, text, time.Now()))
	return []byte(strings.Replace(raw, `"type":"button"`, fmt.Sprintf(`"context":{"from":"15550000000","id":%q},"type":"button"`, to), 1))
}

var run = map[string]any{"run_button_automations": true}

func TestTemplateButtonAssignments(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.buttonsTemplate("Yes", "No")
	a, b := h.buttonOnly(token, "Details", addTag("details")), h.buttonOnly(token, "Goodbye", addTag("bye"))
	get := func() resp { return h.do(call{method: "GET", path: h.buttonsPath(), token: token}) }

	r := get()
	h.expect(r, 200, "")
	if n := len(r.data()["buttons"].([]any)); n != 2 || len(r.data()["automations"].([]any)) != 2 || h.button(r, "Yes")["state"] != "unassigned" {
		t.Fatalf("buttons: %s", r.raw)
	}
	h.expect(h.assignButton(token, "Maybe", a), 422, "VALIDATION_ERROR")
	h.expect(h.assignButton(token, "Shop", a), 422, "VALIDATION_ERROR") // not a quick reply
	h.expect(h.assignButton(token, "Yes", "019a8c2e-4f1b-7a0c-9c3d-5e7a10000099"), 422, "VALIDATION_ERROR")
	if x := h.button(h.assignButton(token, "Yes", a), "Yes"); x["state"] != "ready" || x["automation_name"] != "Details" {
		t.Fatalf("assigned: %v", x)
	}
	if x := h.button(h.assignButton(token, "Yes", b), "Yes"); x["automation_id"] != b {
		t.Fatalf("changed: %v", x)
	}
	h.button(h.assignButton(token, "No", a), "No")
	if x := h.button(h.assignButton(token, "No", nil), "No"); x["state"] != "unassigned" {
		t.Fatalf("removed: %v", x)
	}
	h.button(h.assignButton(token, "No", a), "No")

	// Those who only see templates see the buttons, change nothing and get
	// no list of automations.
	agent, _ := h.inviteAgent(token)
	h.expect(h.do(call{method: "PATCH", path: h.buttonsPath(), token: agent, body: map[string]any{
		"assignments": []any{map[string]any{"button_text": "Yes", "automation_id": nil}}}}), 403, "FORBIDDEN")
	if r := h.do(call{method: "GET", path: h.buttonsPath(), token: agent}); r.status == 200 && r.data()["automations"] != nil {
		t.Fatalf("an agent sees the automations: %s", r.raw)
	}
	// Another company sees nothing and cannot use this one's automation.
	hb := h.tenant("beta")
	ownerB := hb.setupOwnerAs("owner@beta.test")
	hb.expect(hb.do(call{method: "GET", path: h.buttonsPath(), token: ownerB}), 404, "NOT_FOUND")

	// Switched off, deleted, and a button that is gone.
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/automations/" + b, token: token, body: map[string]any{"active": false}}), 200, "")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/automations/" + a, token: token}), 204, "")
	if r := get(); h.button(r, "Yes")["state"] != "inactive" || h.button(r, "No")["state"] != "deleted" || h.button(r, "No")["automation_name"] != "Details" {
		t.Fatalf("states: %s", r.raw)
	}
	h.buttonsTemplate("Yes, please", "No")
	if r := get(); h.button(r, "Yes")["state"] != "button_missing" || h.button(r, "Yes, please")["state"] != "unassigned" {
		t.Fatalf("after the edit: %s", r.raw)
	}
	h.expect(h.assignButton(token, "Yes", nil), 200, "")
	if n := h.count("SELECT count(*) FROM template_button_automations"); n != 1 {
		t.Fatalf("%d assignments left", n)
	}
	// Nothing of this started anything.
	h.drain()
	h.want(0, "SELECT count(*) FROM automation_runs")
}

func TestCampaignButtonStartsItsAutomationOnce(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.buttonsTemplate("Yes", "No")
	// Yes starts an automation that also listens to every message and to
	// campaign replies' reactions; the tap starts it once.
	mine := h.automation(token, map[string]any{"name": "Mine", "active": true, "trigger_type": "message_received",
		"trigger": map[string]any{"match": "any"}, "steps": []any{addTag("mine")}})
	reply := h.automation(token, map[string]any{"name": "Reply", "active": true, "trigger_type": "campaign_reply", "steps": []any{addTag("reply")}})
	other := h.automation(token, map[string]any{"name": "Other", "active": true, "trigger_type": "message_received",
		"trigger": map[string]any{"match": "any"}, "steps": []any{addTag("other")}})
	late := h.buttonOnly(token, "Late", addTag("late"))
	h.expect(h.assignButton(token, "Yes", mine), 200, "")
	h.expect(h.assignButton(token, "No", reply), 200, "")
	id := h.buttonCampaign(token, run)
	// What changes on the template now is for later campaigns.
	h.expect(h.assignButton(token, "Yes", late), 200, "")
	if r := h.campaignButtons(token, id); r.data()["run"] != true || r.data()["frozen"] != true || h.button(r, "Yes")["automation_id"] != mine {
		t.Fatalf("copy: %s", r.raw)
	}

	// The same webhook many times at once.
	tap := h.tapOn(id, "wamid.tap1", "Yes")
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() { h.webhook(tap) })
	}
	wg.Wait()
	h.drain()
	if h.runs(mine) != 1 || h.runs(other) != 1 || h.runs(reply) != 1 || h.runs(late) != 0 {
		t.Fatalf("runs: mine %d other %d reply %d late %d", h.runs(mine), h.runs(other), h.runs(reply), h.runs(late))
	}
	ev := h.lastRun(token, mine)["event"].(map[string]any)
	if ev["type"] != "template_button" || ev["campaign_id"] != id || ev["body"] != "Yes" {
		t.Fatalf("event: %v", ev)
	}
	h.wantTaps(token, id, "Yes", 1, 1)

	// Tapping again is an ordinary message; the other button counts apart.
	h.webhook(h.tapOn(id, "wamid.tap2", "Yes"))
	h.webhook(h.tapOn(id, "wamid.tap3", "No"))
	h.drain()
	h.want(1, "SELECT count(*) FROM automation_runs WHERE automation_id = $1 AND event->>'type' = 'template_button'", mine)
	h.want(1, "SELECT count(*) FROM automation_runs WHERE automation_id = $1 AND event->>'type' = 'template_button'", reply)
	h.wantTaps(token, id, "Yes", 1, 1)
	h.wantTaps(token, id, "No", 1, 1)

	// The words alone, or a tap that names no message, are not a tap on it.
	h.inbound(testCustomer, "wamid.words", "Yes", time.Now())
	h.webhook(inboundButton(testCustomer, "wamid.loose", "Yes", "Yes", time.Now()))
	h.drain()
	h.want(2, "SELECT count(*) FROM campaign_button_presses")
}

// The automation of the first tap also listens to campaign replies: the tap
// is one, and starts it once.
func TestButtonAndCampaignReplyStartOneRun(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.buttonsTemplate("Yes")
	a := h.automation(token, map[string]any{"name": "Reply", "active": true, "trigger_type": "campaign_reply", "steps": []any{addTag("reply")}})
	p := h.automation(token, map[string]any{"name": "Happy", "active": true, "trigger_type": "reaction",
		"trigger": map[string]any{"reaction": "positive"}, "steps": []any{addTag("happy")}})
	h.expect(h.assignButton(token, "Yes", a), 200, "")
	id := h.buttonCampaign(token, run)
	h.exec(`UPDATE campaigns SET reaction_map = '{"Yes": "positive"}' WHERE id = $1`, id)
	h.webhook(h.tapOn(id, "wamid.t1", "Yes"))
	h.drain()
	if h.runs(a) != 1 || h.runs(p) != 1 || h.lastRun(token, a)["event"].(map[string]any)["type"] != "template_button" {
		t.Fatalf("runs: %d and %d", h.runs(a), h.runs(p))
	}
	h.want(1, "SELECT count(*) FROM campaign_recipients WHERE replied_at IS NOT NULL AND reaction = 'positive' AND reaction_source = 'quick_reply'")
}

func TestButtonsRunOnlyWhenAnswered(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.buttonsTemplate("Yes")
	a := h.buttonOnly(token, "Details", addTag("details"))
	h.expect(h.assignButton(token, "Yes", a), 200, "")
	// No answer is no; so is false. Taps still count.
	for i, start := range []map[string]any{nil, {"run_button_automations": false}} {
		id := h.buttonCampaign(token, start)
		h.webhook(h.tapOn(id, fmt.Sprintf("wamid.n%d", i), "Yes"))
		h.drain()
		h.wantTaps(token, id, "Yes", 1, 0)
	}
	if h.runs(a) != 0 {
		t.Fatal("it ran unasked")
	}

	// A scheduled campaign keeps its answer and its copy, also when it is
	// started early; taken back to a draft it asks again.
	id := h.buttonCampaign(token, map[string]any{"scheduled_at": inHours(2), "run_button_automations": true})
	h.expect(h.assignButton(token, "Yes", nil), 200, "")
	h.expect(h.campaignAct(token, id, "start", nil), 200, "")
	h.runCampaign(id, 30*time.Second)
	h.webhook(h.tapOn(id, "wamid.s1", "Yes"))
	h.drain()
	h.wantTaps(token, id, "Yes", 1, 1)

	h.expect(h.assignButton(token, "Yes", a), 200, "")
	id = h.buttonCampaign(token, map[string]any{"scheduled_at": inHours(2), "run_button_automations": true})
	h.expect(h.campaignAct(token, id, "unschedule", nil), 200, "")
	if r := h.campaignButtons(token, id); r.data()["run"] != false || r.data()["frozen"] != false {
		t.Fatalf("draft again: %s", r.raw)
	}
	h.expect(h.campaignAct(token, id, "start", map[string]any{"scheduled_at": inHours(2)}), 200, "")
	h.exec("UPDATE campaigns SET scheduled_at = now() - interval '1 second' WHERE id = $1", id)
	h.startDue()
	h.runCampaign(id, 30*time.Second)
	h.webhook(h.tapOn(id, "wamid.s2", "Yes"))
	h.drain()
	h.wantTaps(token, id, "Yes", 1, 0)
}

// The AI leaves a tap to an automation that writes, and answers it when the
// automation is off or does not write.
func TestButtonAndAI(t *testing.T) {
	h := newHarness(t)
	e := h.setupAI(nil)
	h.buttonsTemplate("Yes", "No", "Later")
	writes := h.buttonOnly(e.owner, "Writes", map[string]any{"type": "reply", "text": "Here you are."})
	tags := h.buttonOnly(e.owner, "Tags", addTag("later"))
	off := h.buttonOnly(e.owner, "Off", map[string]any{"type": "reply", "text": "Never sent."})
	h.expect(h.assignButton(e.owner, "Yes", writes), 200, "")
	h.expect(h.assignButton(e.owner, "Later", tags), 200, "")
	h.expect(h.assignButton(e.owner, "No", off), 200, "")
	id := h.buttonCampaign(e.owner, run)
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/automations/" + off, token: e.owner, body: map[string]any{"active": false}}), 200, "")
	h.webhook(h.tapOn(id, "wamid.a1", "Yes"))
	h.drain()
	if n := len(e.script.turns()); n != 0 || h.count("SELECT count(*) FROM messages WHERE body = 'Here you are.'") != 1 {
		t.Fatalf("%d AI turns beside the automation", n)
	}
	h.webhook(h.tapOn(id, "wamid.a2", "Later"))
	h.drain()
	if n := len(e.script.turns()); n != 1 || h.runs(tags) != 1 {
		t.Fatalf("%d AI turns, %d runs", n, h.runs(tags))
	}
	h.webhook(h.tapOn(id, "wamid.a3", "No"))
	h.drain()
	if n := len(e.script.turns()); n != 2 || h.runs(off) != 0 {
		t.Fatalf("%d AI turns, %d runs", n, h.runs(off))
	}
	h.wantTaps(e.owner, id, "No", 1, 0)
	if b := h.button(h.campaignButtons(e.owner, id), "No"); b["state"] != "inactive" {
		t.Fatalf("off: %v", b)
	}
}

// A conversation that waits for its department holds the automation back
// too; it starts once when the message goes on.
func TestButtonWaitsForTheDepartment(t *testing.T) {
	env := newRoutingEnv(t)
	h := env.h
	h.buttonsTemplate("Yes")
	a := h.buttonOnly(env.owner, "Details", addTag("details"))
	h.expect(h.assignButton(env.owner, "Yes", a), 200, "")
	id := h.buttonCampaign(env.owner, run)
	env.deferred = true
	h.webhook(h.tapOn(id, "wamid.d1", "Yes"))
	h.drain()
	h.wantTaps(env.owner, id, "Yes", 1, 0)
	if h.runs(a) != 0 {
		t.Fatal("it did not wait")
	}
	env.resume(h.conversationOf(testCustomer))
	env.resume(h.conversationOf(testCustomer))
	h.drain()
	if h.runs(a) != 1 || !h.hasTag(testCustomer, "details") {
		t.Fatalf("%d runs", h.runs(a))
	}
	h.wantTaps(env.owner, id, "Yes", 1, 1)
}
