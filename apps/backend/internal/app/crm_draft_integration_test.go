//go:build integration

package app

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// as calls the API from outside with an API key.
func (h *harness) as(key, method, path string, body any) resp {
	h.t.Helper()
	return h.do(call{method: method, path: "/api/v1" + path, token: key, noBFF: true, body: body})
}

// campaignEvents are the webhook events of campaign id so far, oldest first.
func (h *harness) campaignEvents(id string) (types []string, last map[string]any) {
	h.t.Helper()
	rows, err := h.pool.Query(h.ctx(), `SELECT type, payload::text FROM outgoing_webhook_events
		WHERE type LIKE 'campaign.%' AND payload->'data'->>'campaign_id' = $1 ORDER BY id`, id)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var typ, raw string
		if err := rows.Scan(&typ, &raw); err != nil {
			h.t.Fatal(err)
		}
		types = append(types, strings.TrimPrefix(typ, "campaign."))
		var env map[string]any
		if err := json.Unmarshal([]byte(raw), &env); err != nil {
			h.t.Fatal(err)
		}
		last = env["data"].(map[string]any)
	}
	return types, last
}

func (h *harness) wantCampaignEvents(id string, want ...string) map[string]any {
	h.t.Helper()
	got, last := h.campaignEvents(id)
	if !slices.Equal(got, want) {
		h.t.Fatalf("campaign events %v, want %v", got, want)
	}
	return last
}

// allCampaignEvents subscribes to every campaign event.
func (h *harness) allCampaignEvents(token string) {
	h.t.Helper()
	h.allowLocalReceivers()
	h.createEndpoint(token, newHookReceiver(h.t), "campaign.scheduled", "campaign.unscheduled", "campaign.started",
		"campaign.completed", "campaign.failed", "campaign.cancelled")
}

// An API key with campaigns.create but without campaigns.start leaves drafts
// and follows them; a person starts them.
func TestDraftOnlyKey(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "agent@draft.test", "agent")
	key := h.apiKey(owner, "campaigns.create", "campaigns.read", "contacts.create", "contacts.update")
	tag := h.seedTagged(2, "+90564", "crm")
	at := time.Now().Add(48 * time.Hour).UTC().Truncate(time.Second)

	r := h.as(key, "POST", "/campaigns", map[string]any{"name": "Autumn", "template_name": "order_update", "template_language": "en",
		"audience": map[string]any{"tag_id": tag}, "suggested_start_at": at.Format(time.RFC3339)})
	h.expect(r, 201, "")
	c := r.data()
	id := c["id"].(string)
	creator, _ := c["created_by_api_key"].(map[string]any)
	if c["status"] != "draft" || c["scheduled_at"] != nil || creator == nil || !strings.HasPrefix(creator["name"].(string), "key ") {
		t.Fatalf("draft: %s", r.raw)
	}
	if got, _ := time.Parse(time.RFC3339, c["suggested_start_at"].(string)); !got.Equal(at) {
		t.Fatalf("suggested %v, want %v", c["suggested_start_at"], at)
	}
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'campaign.create' AND entity_id = $1 AND actor_type = 'api_key'`, id)

	// Those who may start campaigns hear of it, once; others do not.
	h.notifyPump()
	ns := h.noticesOf(owner, "campaign.awaiting_approval")
	if len(ns) != 1 || !strings.Contains(ns[0]["title"].(string), "Autumn") || ns[0]["link"] != "/campaigns/"+id {
		t.Fatalf("notifications: %v", ns)
	}
	if ns := h.noticesOf(agent, "campaign.awaiting_approval"); len(ns) != 0 {
		t.Fatalf("an agent was told: %v", ns)
	}

	// It edits the draft and reads its state and figures.
	h.expect(h.as(key, "PATCH", "/campaigns/"+id, map[string]any{"name": "Autumn 2"}), 200, "")
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'campaign.update' AND entity_id = $1 AND actor_type = 'api_key'`, id)
	for _, p := range []string{"", "/analytics", "/recipients", "/events"} {
		h.expect(h.as(key, "GET", "/campaigns/"+id+p, nil), 200, "")
	}

	// Nothing that sends, in any state.
	soon := map[string]any{"scheduled_at": time.Now().Add(time.Hour).Format(time.RFC3339)}
	refused := func(when string) {
		t.Helper()
		for _, x := range []struct {
			method, path string
			body         any
		}{{"POST", "/start", nil}, {"POST", "/start", soon}, {"POST", "/resume", nil}, {"POST", "/pause", nil}, {"POST", "/unschedule", nil},
			{"POST", "/cancel", nil}, {"PUT", "/resend-plan", map[string]any{"mode": "off"}}} {
			if r := h.as(key, x.method, "/campaigns/"+id+x.path, x.body); r.status != 403 {
				t.Fatalf("%s: %s %s answered %d %s", when, x.method, x.path, r.status, r.raw)
			}
		}
	}
	refused("draft")

	// A suggested time that came starts nothing.
	h.exec(`UPDATE campaigns SET suggested_start_at = now() - interval '1 minute' WHERE id = $1`, id)
	if _, err := h.svc.campaigns.StartDue(h.ctx()); err != nil {
		t.Fatal(err)
	}
	if st := h.status(id); st != "draft" {
		t.Fatalf("a suggestion started the campaign: %s", st)
	}

	// Somebody scheduled it: what they saw is what goes out.
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner, body: soon}), 200, "")
	refused("scheduled")
	h.expect(h.as(key, "PATCH", "/campaigns/"+id, map[string]any{"name": "Other"}), 409, "CAMPAIGN_APPROVED")
	h.want(1, `SELECT count(*) FROM campaigns WHERE id = $1 AND name = 'Autumn 2' AND status = 'scheduled'`, id)
	starter := h.apiKey(owner, "campaigns.create", "campaigns.start", "campaigns.pause")
	h.expect(h.as(starter, "PATCH", "/campaigns/"+id, map[string]any{"name": "Autumn 3"}), 200, "")

	// A key that may pause and start does so (the history names members only).
	h.expect(h.as(starter, "POST", "/campaigns/"+id+"/start", nil), 200, "")
	h.expect(h.as(starter, "POST", "/campaigns/"+id+"/pause", nil), 200, "")
	refused("paused")
	h.expect(h.as(starter, "POST", "/campaigns/"+id+"/resume", nil), 200, "")
	h.want(1, `SELECT count(*) FROM campaign_pauses WHERE campaign_id = $1 AND resumed_at IS NOT NULL AND paused_by IS NULL`, id)

	// Labels, too.
	h.expect(h.as(key, "POST", "/campaign-labels", map[string]any{"name": "From the CRM"}), 201, "")
}

// The suggested start: in the future, changed and removed with PATCH, and
// nobody is told of a member's own draft.
func TestSuggestedStart(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	tag := h.seedTagged(1, "+90565", "own")
	past, next := time.Now().Add(-time.Hour).Format(time.RFC3339), time.Now().Add(time.Hour).UTC().Truncate(time.Second)
	body := map[string]any{"name": "x", "template_name": "order_update", "template_language": "en", "audience": map[string]any{"tag_id": tag},
		"suggested_start_at": past}
	r := h.do(call{method: "POST", path: "/api/v1/campaigns", token: owner, body: body})
	h.expect(r, 422, "VALIDATION_ERROR")
	delete(body, "suggested_start_at")
	id := h.newCampaign(owner, body)
	path := "/api/v1/campaigns/" + id
	h.expect(h.do(call{method: "PATCH", path: path, token: owner, body: map[string]any{"suggested_start_at": past}}), 422, "VALIDATION_ERROR")
	r = h.do(call{method: "PATCH", path: path, token: owner, body: map[string]any{"suggested_start_at": next.Format(time.RFC3339)}})
	h.expect(r, 200, "")
	if r.data()["suggested_start_at"] == nil || r.data()["status"] != "draft" || r.data()["created_by_api_key"] != nil {
		t.Fatalf("draft: %s", r.raw)
	}
	r = h.do(call{method: "PATCH", path: path, token: owner, body: map[string]any{"name": "y"}})
	if r.data()["suggested_start_at"] == nil {
		t.Fatal("another change took the suggestion away")
	}
	r = h.do(call{method: "PATCH", path: path, token: owner, body: map[string]any{"clear_suggested_start_at": true}})
	h.expect(r, 200, "")
	if r.data()["suggested_start_at"] != nil {
		t.Fatalf("still suggested: %s", r.raw)
	}
	h.notifyPump()
	if ns := h.noticesOf(owner, "campaign.awaiting_approval"); len(ns) != 0 {
		t.Fatalf("a member's draft was announced: %v", ns)
	}
}

// campaign.scheduled and .unscheduled follow the schedule; campaign.started
// comes when its time does, once.
func TestCampaignScheduleEvents(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	h.svc.campaigns.SettleWait = 0
	h.allCampaignEvents(owner)
	id := h.newCampaign(owner, map[string]any{"audience": map[string]any{"tag_id": h.seedTagged(3, "+90566", "ev")}})
	start := func(at time.Time) {
		t.Helper()
		h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner,
			body: map[string]any{"scheduled_at": at.Format(time.RFC3339)}}), 200, "")
	}
	at := time.Now().Add(2 * time.Hour).UTC().Truncate(time.Second)
	start(at)
	d := h.wantCampaignEvents(id, "scheduled")
	if got, _ := time.Parse(time.RFC3339, d["scheduled_at"].(string)); d["status"] != "scheduled" || !got.Equal(at) || d["started_at"] != nil {
		t.Fatalf("scheduled: %v", d)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/unschedule", token: owner}), 200, "")
	if d = h.wantCampaignEvents(id, "scheduled", "unscheduled"); d["status"] != "draft" || d["scheduled_at"] != nil {
		t.Fatalf("unscheduled: %v", d)
	}
	start(at)
	h.exec("UPDATE campaigns SET scheduled_at = now() - interval '1 second' WHERE id = $1", id)
	if _, err := h.svc.campaigns.StartDue(h.ctx()); err != nil {
		t.Fatal(err)
	}
	h.wantCampaignEvents(id, "scheduled", "unscheduled", "scheduled") // still collecting
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.wantCampaignEvents(id, "scheduled", "unscheduled", "scheduled", "started", "completed")
	h.want(1, `SELECT count(*) FROM outgoing_webhook_events WHERE type = 'campaign.started' AND payload->'data'->>'status' = 'running'
		AND payload->'data'->>'total_recipients' = '3' AND payload->'data'->>'started_at' IS NOT NULL`)
}

// Quiet hours come first: the campaign starts when they are over. A pause, a
// resume and a later try announce nothing again.
func TestCampaignStartedOnce(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	h.svc.campaigns.SettleWait = 0
	h.protection(owner, map[string]any{"enabled": false})
	h.allCampaignEvents(owner)
	id := h.newCampaign(owner, map[string]any{"audience": map[string]any{"tag_id": h.seedTagged(3, "+90568", "once")}})
	h.quietNow(owner)
	h.startCampaign(owner, id)
	for range 4 {
		h.pump(h.ctx(), 2)
	}
	h.wantPaused(owner, id, "quiet_hours")
	h.wantCampaignEvents(id)

	h.quietEnds()
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 131049})
	for i := 0; i < 20 && h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry'", id) == 0; i++ {
		h.pump(h.ctx(), 2)
	}
	h.wantCampaignEvents(id, "started")
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/pause", token: owner}), 200, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: owner}), 200, "")
	h.resendsDue(id)
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(4, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	h.wantCampaignEvents(id, "started", "completed")
}
