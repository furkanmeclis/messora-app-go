//go:build integration

package app

import (
	"sync"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

const (
	categoryChanged    = "template_category_changed"
	categoryUnverified = "template_category_unverified"
)

// metaMoves moves order_update to category at Meta, without a webhook.
func (h *harness) metaMoves(category string) {
	h.t.Helper()
	h.meta.ChangeTemplate(testWABA, "order_update", "en", func(t *whatsapp.TemplateInfo) { t.Category = category })
}

// metaSilent makes Meta refuse to say anything about order_update.
func (h *harness) metaSilent(on bool) {
	h.t.Helper()
	id := "777"
	if on {
		id = "999777"
	}
	h.meta.ChangeTemplate(testWABA, "order_update", "en", func(t *whatsapp.TemplateInfo) { t.ID = id })
}

func (h *harness) campaignAct(token, id, action string, body map[string]any) resp {
	h.t.Helper()
	c := call{method: "POST", path: "/api/v1/campaigns/" + id + "/" + action, token: token}
	if body != nil {
		c.body = body
	}
	return h.do(c)
}

// categoryWebhook is Meta's template_category_update for order_update.
func (h *harness) categoryWebhook(from, to string) {
	h.t.Helper()
	h.metaMoves(to)
	h.webhook(whatsapptest.AccountChange(testWABA, "template_category_update", map[string]any{"message_template_id": 777,
		"message_template_name": "order_update", "message_template_language": "en", "previous_category": from, "new_category": to}))
}

// categoryCampaign is a started utility campaign to n people of whom the
// first consenting gave marketing consent; sent of them got their message
// and five are queued.
func (h *harness) categoryCampaign(token string, n, consenting, sent int) string {
	h.t.Helper()
	id := h.partlySent(token, n, sent, nil)
	h.exec(`UPDATE contacts SET marketing_consent = 'opted_in' WHERE id IN (SELECT r.contact_id FROM campaign_recipients r WHERE r.campaign_id = $1
		AND r.message_id IS NULL ORDER BY r.contact_id LIMIT $2)`, id, consenting)
	return id
}

// detail is the message of an error's detail for field.
func (r resp) detail(field string) string {
	e, _ := r.body["error"].(map[string]any)
	list, _ := e["details"].([]any)
	for _, d := range list {
		if m := d.(map[string]any); m["field"] == field {
			s, _ := m["message"].(string)
			return s
		}
	}
	return ""
}

func TestStartNeedsTheApprovedCategory(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	tag := h.seedTagged(3, "+4915", "people")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.metaMoves("MARKETING")
	// Trying again does not pass either: the person has to name it.
	for range 2 {
		r := h.campaignAct(token, id, "start", nil)
		h.expect(r, 409, "TEMPLATE_CATEGORY_CHANGED")
		if r.detail("approved_category") != "UTILITY" || r.detail("current_category") != "MARKETING" {
			t.Fatalf("details: %s", r.raw)
		}
	}
	h.expect(h.campaignAct(token, id, "start", map[string]any{"confirmed_category": "UTILITY"}), 409, "TEMPLATE_CATEGORY_CHANGED")
	h.expect(h.campaignAct(token, id, "start", map[string]any{"scheduled_at": inHours(2)}), 409, "TEMPLATE_CATEGORY_CHANGED")
	if st := h.status(id); st != "draft" {
		t.Fatalf("status %s", st)
	}
	h.want(1, "SELECT count(*) FROM message_templates WHERE name = 'order_update' AND category = 'MARKETING'")
	r := h.campaignAct(token, id, "start", map[string]any{"confirmed_category": "MARKETING"})
	h.expect(r, 200, "")
	if r.data()["approved_category"] != "MARKETING" {
		t.Fatalf("campaign: %s", r.raw)
	}
	h.want(1, "SELECT count(*) FROM campaigns WHERE id = $1 AND category_approved_at IS NOT NULL", id)
}

// A template changed back to a cheaper category needs a confirmation too, and
// a draft saved again is made for the category of that moment.
func TestDraftIsMadeForTheCategoryItIsSavedWith(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	tag := h.seedTagged(2, "+4915", "people")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.categoryWebhook("UTILITY", "MARKETING")
	h.expect(h.campaignAct(token, id, "start", nil), 409, "TEMPLATE_CATEGORY_CHANGED")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/campaigns/" + id, token: token, body: map[string]any{"name": "Renamed"}}), 200, "")
	h.expect(h.campaignAct(token, id, "start", nil), 409, "TEMPLATE_CATEGORY_CHANGED")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/campaigns/" + id, token: token, body: map[string]any{"template_name": "order_update", "template_language": "en"}}), 200, "")
	h.expect(h.campaignAct(token, id, "start", map[string]any{"scheduled_at": inHours(2)}), 200, "")
	h.categoryWebhook("MARKETING", "UTILITY")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/campaigns/" + id, token: token, body: map[string]any{"template_name": "order_update", "template_language": "en"}}), 200, "")
	h.expect(h.campaignAct(token, id, "start", nil), 409, "TEMPLATE_CATEGORY_CHANGED")
	h.expect(h.campaignAct(token, id, "start", map[string]any{"confirmed_category": "UTILITY"}), 200, "")
}

func TestMetaCannotBeAskedForTheCategory(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	tag := h.seedTagged(3, "+4915", "people")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.expect(h.campaignAct(token, id, "start", map[string]any{"scheduled_at": inHours(2)}), 200, "")
	h.metaSilent(true)
	h.expect(h.campaignAct(token, id, "start", nil), 503, "TEMPLATE_CATEGORY_UNVERIFIED")
	// Its time comes: it waits a quarter of an hour for Meta, then pauses.
	h.exec("UPDATE campaigns SET scheduled_at = now() - interval '1 second', category_checked_at = NULL WHERE id = $1", id)
	h.startDue()
	if st := h.status(id); st != "scheduled" {
		t.Fatalf("status %s", st)
	}
	h.exec("UPDATE campaigns SET category_unread_since = now() - interval '16 minutes', category_checked_at = now() - interval '1 minute' WHERE id = $1", id)
	h.startDue()
	h.wantPaused(token, id, categoryUnverified)
	if n := h.notices("campaign.category_changed"); n != 1 {
		t.Fatalf("%d notices", n)
	}
	h.expect(h.campaignAct(token, id, "resume", nil), 503, "TEMPLATE_CATEGORY_UNVERIFIED")
	h.metaSilent(false)
	h.expect(h.campaignAct(token, id, "resume", nil), 200, "")
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.eachGotOne(3)
}

// Meta moves the template while the campaign sends. Going on for marketing
// applies the marketing rules to everybody left, also to queued messages.
func TestCategoryWebhookStopsASendingCampaign(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.categoryCampaign(token, 12, 3, 2)
	queued := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'pending'", id)
	if queued == 0 {
		t.Fatal("nothing is queued")
	}
	h.categoryWebhook("UTILITY", "MARKETING")
	h.wantPaused(token, id, categoryChanged)
	h.pump(h.ctx(), 1)
	ch, _ := h.campaign(token, id)["category_change"].(map[string]any)
	if ch == nil || ch["ready"] != true || ch["approved_category"] != "UTILITY" || ch["current_category"] != "MARKETING" ||
		ch["remaining"] != float64(10) || ch["eligible"] != float64(3) || ch["source"] != "template" {
		t.Fatalf("change: %v", ch)
	}
	if n := h.notices("campaign.category_changed"); n != 1 {
		t.Fatalf("%d notices", n)
	}
	p := h.campaignAct(token, id, "resume-preview", nil)
	h.expect(p, 200, "")
	if c := p.data()["cost"].(map[string]any); c["changed"] != true || c["current_category"] != "MARKETING" {
		t.Fatalf("preview: %s", p.raw)
	}
	// Nothing opens it by itself, and no integration without naming it.
	h.startDue()
	h.wake()
	h.pump(h.ctx(), 1)
	h.wantPaused(token, id, categoryChanged)
	key := h.apiKey(token, "campaigns.start")
	h.expect(h.campaignAct(key, id, "resume", nil), 409, "TEMPLATE_CATEGORY_CHANGED")
	h.wantPaused(token, id, categoryChanged)

	r := h.campaignAct(token, id, "resume", nil)
	h.expect(r, 200, "")
	if r.data()["approved_category"] != "MARKETING" || r.data()["category_change"] != nil {
		t.Fatalf("campaign: %s", r.raw)
	}
	h.want(0, "SELECT count(*) FROM messages WHERE campaign_id = $1 AND status IN ('pending', 'held') AND consent_category <> 'marketing'", id)
	h.svc.campaigns.TickInterval = 0
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.eachGotOne(2 + 3)
}

func TestCancelAfterTheCategoryChanged(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.categoryCampaign(token, 10, 0, 2)
	h.categoryWebhook("UTILITY", "MARKETING")
	h.expect(h.campaignAct(token, id, "cancel", nil), 200, "")
	h.wake()
	h.pump(h.ctx(), 4)
	if st := h.status(id); st != "cancelled" {
		t.Fatalf("status %s", st)
	}
	h.eachGotOne(2)
}

// Meta never said the template changed, only what it charges. Many status
// webhooks at once pause the campaign once.
func TestPricingAloneStopsACampaign(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = time.Hour
	id := h.newCampaign(token, map[string]any{"window_size": 20, "audience": map[string]any{"tag_id": h.seedTagged(40, "+4915", "people")}})
	h.startCampaign(token, id)
	for range 4 {
		h.pump(h.ctx(), 8)
	}
	type sent struct{ wamid, to string }
	var list []sent
	for _, s := range h.meta.Sent() {
		if s.WAMID != "" {
			list = append(list, sent{s.WAMID, s.Message.To})
		}
	}
	if len(list) < 10 {
		t.Fatalf("%d sent", len(list))
	}
	report := func(s sent, category string) []byte {
		return whatsapptest.StatusUpdate(testPNID, s.wamid, "delivered", s.to, "", time.Now(), 0,
			whatsapp.Pricing{Billable: new(true), PricingModel: "PMP", Type: "regular", Category: category})
	}
	h.webhook(report(list[0], "utility"))
	if st := h.status(id); st != "running" {
		t.Fatalf("status %s", st)
	}
	for _, s := range list[1:] {
		if _, err := whatsapptest.Deliver(h.ctx(), h.srv.URL+"/webhooks/whatsapp", testAppSecret, report(s, "marketing")); err != nil {
			t.Fatal(err)
		}
	}
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			for range len(list) {
				var ev int64
				if h.pool.QueryRow(h.ctx(), "SELECT count(*) FROM webhook_events WHERE status = 'pending'").Scan(&ev) != nil || ev == 0 {
					return
				}
				h.processWebhooks()
			}
		})
	}
	wg.Wait()
	h.wantPaused(token, id, categoryChanged)
	h.want(1, "SELECT count(*) FROM campaign_pauses WHERE campaign_id = $1", id)
	h.want(1, "SELECT count(*) FROM campaigns WHERE id = $1 AND billed_category = 'MARKETING'", id)
	h.pump(h.ctx(), 1)
	if n := h.notices("campaign.category_changed"); n != 1 {
		t.Fatalf("%d notices", n)
	}
	ch := h.campaign(token, id)["category_change"].(map[string]any)
	if ch["source"] != "pricing" || ch["ready"] != true {
		t.Fatalf("change: %v", ch)
	}
	// Approved for marketing, late reports and cheaper prices change nothing.
	h.expect(h.campaignAct(token, id, "resume", nil), 200, "")
	h.webhook(whatsapptest.StatusUpdate(testPNID, list[1].wamid, "read", list[1].to, "", time.Now(), 0,
		whatsapp.Pricing{Billable: new(true), PricingModel: "PMP", Type: "regular", Category: "marketing"}))
	h.webhook(whatsapptest.StatusUpdate(testPNID, list[0].wamid, "read", list[0].to, "", time.Now(), 0,
		whatsapp.Pricing{Billable: new(true), PricingModel: "PMP", Type: "regular", Category: "utility"}))
	if st := h.status(id); st == "paused" {
		t.Fatalf("paused again: %v", h.pauseDetail(id))
	}
}

func TestScheduledCampaignWithAnotherCategory(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": h.seedTagged(4, "+4915", "people")}})
	other := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": h.seedTagged(2, "+4916", "others")}})
	h.expect(h.campaignAct(token, id, "start", map[string]any{"scheduled_at": inHours(2)}), 200, "")
	h.metaMoves("MARKETING")
	h.exec("UPDATE campaigns SET scheduled_at = now() - interval '1 second' WHERE id = $1", id)
	h.startDue()
	h.wantPaused(token, id, categoryChanged)
	h.want(0, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1", id)
	h.pump(h.ctx(), 1)
	if ch := h.campaign(token, id)["category_change"].(map[string]any); ch["remaining"] != float64(4) || ch["eligible"] != float64(0) {
		t.Fatalf("change: %v", ch)
	}
	if n := h.notices("campaign.category_changed"); n != 1 {
		t.Fatalf("%d notices", n)
	}
	h.startDue()
	h.wantPaused(token, id, categoryChanged)
	h.exec("UPDATE contacts SET marketing_consent = 'opted_in' WHERE phone_e164 LIKE '+4915%'")
	h.expect(h.campaignAct(token, id, "resume", map[string]any{"confirmed_category": "MARKETING"}), 200, "")
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.eachGotOne(4)
	// A campaign from before categories were kept takes what it is shown with.
	h.exec("UPDATE campaigns SET status = 'scheduled', scheduled_at = now(), approved_category = NULL WHERE id = $1", other)
	h.startDue()
	if st := h.status(other); st != "preparing" {
		t.Fatalf("status %s", st)
	}
	h.want(1, "SELECT count(*) FROM campaigns WHERE id = $1 AND approved_category = 'MARKETING'", other)
}

// The later tries of people Meta put off ask for the category first, and
// nothing but a person ends the pause.
func TestResendsNeedTheApprovedCategory(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	id := h.withheldCampaign(token, 3, []int{1}, nil)
	if n := h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry'", id); n != 1 {
		t.Fatalf("%d wait for another try (%s)", n, h.status(id))
	}
	h.metaSilent(true)
	h.exec("UPDATE campaigns SET category_checked_at = now() - interval '1 hour' WHERE id = $1", id)
	sent := len(h.meta.Sent())
	for range 3 {
		h.resendsDue(id)
		h.pump(h.ctx(), 1)
	}
	if n := len(h.meta.Sent()); n != sent || h.status(id) != "running" {
		t.Fatalf("%d more sent, %s", n-sent, h.status(id))
	}
	h.metaSilent(false)
	h.metaMoves("MARKETING")
	h.exec("UPDATE campaigns SET category_checked_at = now() - interval '1 hour' WHERE id = $1", id)
	for range 3 {
		h.resendsDue(id)
		h.pump(h.ctx(), 1)
	}
	h.wantPaused(token, id, categoryChanged)
	h.resendsDue(id)
	h.startDue()
	h.pump(h.ctx(), 1)
	h.wantPaused(token, id, categoryChanged)
	if n := len(h.meta.Sent()); n != sent {
		t.Fatalf("%d more sent", n-sent)
	}
	h.exec("UPDATE contacts SET marketing_consent = 'opted_in'")
	h.expect(h.campaignAct(token, id, "resume", nil), 200, "")
	h.resendsDue(id)
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.eachGotOne(3)
}

// A campaign paused by hand meets the new category when it is resumed: the
// first try says so, the second one goes on for it.
func TestResumeMeetsAnotherCategory(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.categoryCampaign(token, 10, 4, 2)
	h.expect(h.campaignAct(token, id, "pause", nil), 200, "")
	h.metaMoves("MARKETING")
	h.expect(h.campaignAct(token, id, "resume", nil), 409, "TEMPLATE_CATEGORY_CHANGED")
	h.wantPaused(token, id, categoryChanged)
	// It moved back meanwhile: what the pause named is no longer true.
	h.expect(h.campaignAct(token, id, "resume", map[string]any{"confirmed_category": "UTILITY"}), 409, "TEMPLATE_CATEGORY_CHANGED")
	h.expect(h.campaignAct(token, id, "resume", map[string]any{"resume_at": inHours(1)}), 200, "")
	h.want(1, "SELECT count(*) FROM campaigns WHERE id = $1 AND approved_category = 'MARKETING' AND status = 'paused' AND resume_at IS NOT NULL", id)
	h.exec("UPDATE campaigns SET resume_at = now() - interval '1 second' WHERE id = $1", id)
	h.startDue()
	h.svc.campaigns.TickInterval = 0
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.eachGotOne(2 + 4)
}
