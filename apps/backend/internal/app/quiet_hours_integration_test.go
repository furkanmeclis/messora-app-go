//go:build integration

package app

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// quietNow turns the workspace's quiet hours on around the real clock: the
// window started an hour ago and ends in three hours, in Istanbul time
// (crossing midnight when the clock is near it). It returns the window's
// end as the API reports it.
func (h *harness) quietNow(token string) time.Time {
	h.t.Helper()
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: token, body: map[string]any{"default_timezone": "Europe/Istanbul"}}), 200, "")
	ist, _ := time.LoadLocation("Europe/Istanbul")
	now := time.Now().In(ist)
	r := h.do(call{method: "PUT", path: "/api/v1/settings/quiet-hours", token: token, body: map[string]any{"enabled": true,
		"start": now.Add(-time.Hour).Format("15:04"), "end": now.Add(3 * time.Hour).Format("15:04"),
		"days": []string{"mon", "tue", "wed", "thu", "fri", "sat", "sun"}}})
	h.expect(r, 200, "")
	d := r.data()
	if d["active"] != true || d["time_zone"] != "Europe/Istanbul" || d["next_window"] == nil {
		h.t.Fatalf("quiet hours: %s", r.raw)
	}
	end, err := time.Parse(time.RFC3339, d["next_window"].(map[string]any)["end"].(string))
	if err != nil || time.Until(end) < 2*time.Hour || time.Until(end) > 3*time.Hour+time.Minute {
		h.t.Fatalf("window end %v %v", end, err)
	}
	return end
}

// quietEnds moves the quiet hours' clock past the window and lets what
// waited for it run now: campaign resumes, retried sends, automation
// resumes.
func (h *harness) quietEnds() {
	h.t.Helper()
	h.svc.quiet.SetClock(func() time.Time { return time.Now().Add(4*time.Hour + time.Minute) })
	ctx := h.ctx()
	for _, q := range []string{
		"UPDATE campaigns SET resume_at = now() - interval '1 second' WHERE paused_reason = 'quiet_hours'",
		"UPDATE automation_runs SET resume_at = now() - interval '1 second' WHERE status = 'waiting'",
		"UPDATE outbox_events SET available_at = now() WHERE published_at IS NULL",
	} {
		if _, err := h.pool.Exec(ctx, q); err != nil {
			h.t.Fatal(err)
		}
	}
	if _, err := h.svc.campaigns.StartDue(ctx); err != nil {
		h.t.Fatal(err)
	}
}

func (h *harness) waitStatus(id, want string, d time.Duration) {
	h.t.Helper()
	deadline := time.Now().Add(d)
	for h.status(id) != want {
		if time.Now().After(deadline) {
			h.t.Fatalf("campaign %s, want %s", h.status(id), want)
		}
		if h.pump(h.ctx(), 16) == 0 {
			time.Sleep(10 * time.Millisecond)
		}
	}
}

func TestQuietHoursSettings(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "agent@quiet.test", "agent")
	r := h.do(call{method: "GET", path: "/api/v1/settings/quiet-hours", token: owner})
	h.expect(r, 200, "")
	if d := r.data(); d["enabled"] != false || d["start"] != "21:00" || d["end"] != "09:00" || len(d["days"].([]any)) != 7 ||
		d["active"] != false || d["next_window"] != nil {
		t.Fatalf("defaults: %s", r.raw)
	}
	put := func(token string, body map[string]any) resp {
		return h.do(call{method: "PUT", path: "/api/v1/settings/quiet-hours", token: token, body: body})
	}
	week := []string{"sun", "fri", "mon"}
	h.expect(put(owner, map[string]any{"enabled": true, "start": "22:00", "end": "22:00", "days": week}), 422, "VALIDATION_ERROR")
	h.expect(put(owner, map[string]any{"enabled": true, "start": "22:00", "end": "08:00", "days": []string{}}), 422, "VALIDATION_ERROR")
	h.expect(put(owner, map[string]any{"enabled": true, "start": "25:00", "end": "08:00", "days": week}), 422, "VALIDATION_ERROR")
	h.expect(put(owner, map[string]any{"enabled": true, "start": "22:00", "end": "08:00", "days": []string{"noday"}}), 422, "VALIDATION_ERROR")
	h.expect(put(agent, map[string]any{"enabled": true, "start": "22:00", "end": "08:00", "days": week}), 403, "")
	r = put(owner, map[string]any{"enabled": true, "start": "22:00", "end": "08:00", "days": week})
	h.expect(r, 200, "")
	d := r.data()
	if days := d["days"].([]any); len(days) != 3 || days[0] != "mon" || days[2] != "sun" || d["next_window"] == nil || d["time_zone"] != "UTC" {
		t.Fatalf("saved: %s", r.raw)
	}
	// The window is in the workspace's time zone, and named in UTC.
	w := d["next_window"].(map[string]any)
	start, _ := time.Parse(time.RFC3339, w["start"].(string))
	end, _ := time.Parse(time.RFC3339, w["end"].(string))
	if start.UTC().Hour() != 22 || end.Sub(start) != 10*time.Hour {
		t.Fatalf("window %s – %s", start, end)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: owner, body: map[string]any{"default_timezone": "Europe/Istanbul"}}), 200, "")
	h.expect(h.do(call{method: "GET", path: "/api/v1/settings/quiet-hours", token: agent}), 403, "")
	r = h.do(call{method: "GET", path: "/api/v1/settings/quiet-hours", token: owner})
	h.expect(r, 200, "")
	start, _ = time.Parse(time.RFC3339, r.data()["next_window"].(map[string]any)["start"].(string))
	if r.data()["time_zone"] != "Europe/Istanbul" || start.UTC().Hour() != 19 {
		t.Fatalf("Istanbul window: %s", r.raw)
	}
	if h.count("SELECT count(*) FROM audit_logs WHERE action = 'settings.quiet_hours_update'") != 1 {
		t.Fatal("change not audited")
	}
}

// A campaign started inside the window waits for its end without sending,
// a resume asked meanwhile is scheduled for the end, and at the end it
// runs to completion with every recipient sent exactly once.
func TestQuietHoursCampaignStartedInside(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	ctx := h.ctx()
	end := h.quietNow(token)
	tag := h.seedTagged(40, "+90571", "quiet")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	h.waitStatus(id, "paused", 30*time.Second)
	h.drain()
	c := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id, token: token}).data()
	at, _ := time.Parse(time.RFC3339Nano, c["resume_at"].(string))
	if c["paused_reason"] != "quiet_hours" || at.Sub(end).Abs() > time.Second {
		t.Fatalf("campaign: %v (window ends %s)", c, end)
	}
	if n := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status IN ('sent', 'sending', 'unknown')", id); n != 0 || len(h.meta.Sent()) != 0 {
		t.Fatalf("sent %d inside the window", n)
	}
	// Nothing resumes before the end; a manual resume waits for it.
	if _, err := h.svc.campaigns.StartDue(ctx); err != nil {
		t.Fatal(err)
	}
	r := h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token, body: map[string]any{}})
	h.expect(r, 200, "")
	at, _ = time.Parse(time.RFC3339Nano, r.data()["resume_at"].(string))
	if r.data()["status"] != "paused" || at.Sub(end).Abs() > time.Second {
		t.Fatalf("resume inside the window: %s", r.raw)
	}
	h.drain()
	if len(h.meta.Sent()) != 0 {
		t.Fatal("sent after a manual resume inside the window")
	}
	h.quietEnds()
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.assertExactlyOnce(id, 40)
	stats, err := h.svc.campaigns.Stats(ctx, uuid.MustParse(id))
	if err != nil || stats["sent"] != 40 {
		t.Fatalf("stats %v %v", stats, err)
	}
	p := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/pauses", token: token}).list()
	if len(p) != 1 || p[0].(map[string]any)["reason"] != "quiet_hours" || p[0].(map[string]any)["resumed_at"] == nil ||
		p[0].(map[string]any)["paused_by"] != nil {
		t.Fatalf("pauses: %v", p)
	}
}

// A window that starts while a batch is in flight: messages not sent yet
// wait (none is sent inside the window), the campaign pauses, and when the
// window ends the held and retried messages go out once each with the
// rest. Another workspace's campaign is not slowed meanwhile (fairness:
// quiet hours are per workspace), and the quiet workspace's API sends and
// inbox replies still go out.
func TestQuietHoursWindowMidBatchAndFairness(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_UNLIMITED") // more than 250 people
	h.svc.campaigns.TickInterval = 0
	ctx := h.ctx()
	h.useScheduler(40)
	const n = 300
	tag := h.seedTagged(n, "+90572", "midbatch")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 60})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")

	// Tenant B with its own number and campaign.
	hb, ownerB := h.betaTenant()
	h.meta.AddTemplate(betaWABA, whatsapp.TemplateInfo{ID: "877", Name: "order_update", Language: "en", Category: "UTILITY", Status: "APPROVED",
		Components: []byte(`[{"type":"BODY","text":"Your order shipped."}]`)})
	acc := hb.do(call{method: "GET", path: "/api/v1/channels/accounts", token: ownerB}).list()[0].(map[string]any)["id"].(string)
	hb.expect(hb.do(call{method: "POST", path: "/api/v1/channels/accounts/" + acc + "/sync", token: ownerB}), 200, "")
	tagB := hb.seedTagged(80, "+90573", "beta")
	idB := hb.newCampaign(ownerB, map[string]any{"audience": map[string]any{"tag_id": tagB}})

	var stop atomic.Bool
	var wg sync.WaitGroup
	wg.Go(func() {
		for !stop.Load() {
			if h.pump(ctx, 16) == 0 {
				time.Sleep(5 * time.Millisecond)
			}
		}
	})
	deadline := time.Now().Add(30 * time.Second)
	for h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id) < 60 && time.Now().Before(deadline) {
		time.Sleep(5 * time.Millisecond)
	}
	h.quietNow(token)
	stop.Store(true)
	wg.Wait()
	h.waitStatus(id, "paused", 30*time.Second)
	h.drain()
	sent := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status IN ('sent', 'unknown')", id)
	if sent == 0 || sent >= n {
		t.Fatalf("sent %d before the window", sent)
	}
	h.drain()
	if again := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status IN ('sent', 'unknown')", id); again != sent {
		t.Fatalf("sent inside the window: %d → %d", sent, again)
	}
	if c := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id, token: token}).data(); c["paused_reason"] != "quiet_hours" {
		t.Fatalf("campaign: %v", c)
	}

	// Inside A's window: B's campaign runs to the end.
	hb.expect(hb.do(call{method: "POST", path: "/api/v1/campaigns/" + idB + "/start", token: ownerB}), 200, "")
	if st := hb.runCampaign(idB, time.Minute); st != "completed" {
		t.Fatalf("other workspace's campaign: %s", st)
	}
	hb.assertExactlyOnce(idB, 80)

	// A's transactional sends are not deferred: an API send and an inbox
	// reply go out inside the window.
	api := h.do(call{method: "POST", path: "/api/v1/messages", token: token, body: map[string]any{"to": "+905729999001", "type": "template",
		"template": map[string]any{"name": "order_update", "language": "en"}}})
	h.expect(api, 202, "")
	h.inbound("905729999002", "wamid.quiet-in", "Merhaba", time.Now())
	reply := h.do(call{method: "POST", path: "/api/v1/conversations/" + h.conversationOf("905729999002") + "/messages", token: token,
		body: map[string]any{"type": "text", "text": map[string]any{"body": "Buyrun"}}})
	h.expect(reply, 202, "")
	h.drain()
	for _, m := range []string{api.data()["id"].(string), reply.data()["id"].(string)} {
		if h.count("SELECT count(*) FROM messages WHERE id = $1 AND status = 'sent'", m) != 1 {
			t.Fatalf("message %s not sent inside the window", m)
		}
	}

	// The window ends: the rest goes out, each recipient once.
	h.quietEnds()
	if st := h.runCampaign(id, 2*time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.assertExactlyOnce(id, n)
	stats, err := h.svc.campaigns.Stats(ctx, uuid.MustParse(id))
	if err != nil || stats["sent"] != n {
		t.Fatalf("stats %v %v", stats, err)
	}
}

// An automation's send step inside the window waits for its end (the run
// is rescheduled), other steps run at once, and the message goes out once
// after the window.
func TestQuietHoursAutomationRescheduled(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	ctx := h.ctx()
	id := h.automation(token, map[string]any{"name": "Welcome", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "add_tag", "tag": "greeted"}, map[string]any{"type": "reply", "text": "Hoş geldiniz"}}})
	end := h.quietNow(token)
	h.webhook(whatsapptest.InboundText(testPNID, testCustomer, "wamid.quiet-auto", "Merhaba", "Ayşe", time.Now()))
	h.drain()
	var status string
	var resume time.Time
	if err := h.pool.QueryRow(ctx, "SELECT status, resume_at FROM automation_runs WHERE automation_id = $1", id).Scan(&status, &resume); err != nil {
		t.Fatal(err)
	}
	if status != "waiting" || resume.Sub(end).Abs() > 2*time.Second {
		t.Fatalf("run %s resumes %s (window ends %s)", status, resume, end)
	}
	if h.count("SELECT count(*) FROM messages WHERE source = 'automation'") != 0 {
		t.Fatal("automation sent inside the window")
	}
	if h.count("SELECT count(*) FROM contact_tags ct JOIN tags t ON t.id = ct.tag_id WHERE t.name = 'greeted'") != 1 {
		t.Fatal("the step before the send did not run")
	}
	// Woken early (a duplicate resume task), it waits again.
	if _, err := h.pool.Exec(ctx, "UPDATE automation_runs SET resume_at = now() WHERE automation_id = $1", id); err != nil {
		t.Fatal(err)
	}
	var run string
	_ = h.pool.QueryRow(ctx, "SELECT id::text FROM automation_runs WHERE automation_id = $1", id).Scan(&run)
	if err := h.svc.automation.Run(ctx, uuid.MustParse(run)); err != nil {
		t.Fatal(err)
	}
	if h.count("SELECT count(*) FROM messages WHERE source = 'automation'") != 0 {
		t.Fatal("sent on an early wake-up")
	}
	h.quietEnds()
	h.drain()
	_ = h.pool.QueryRow(ctx, "SELECT status FROM automation_runs WHERE automation_id = $1", id).Scan(&status)
	if status != "completed" {
		t.Fatalf("after the window: %s", status)
	}
	if h.count("SELECT count(*) FROM messages WHERE source = 'automation' AND body = 'Hoş geldiniz' AND status = 'sent'") != 1 {
		t.Fatal("the reply was not sent exactly once after the window")
	}
	steps := h.count("SELECT count(*) FROM automation_run_steps WHERE run_id = $1 AND outcome = 'waiting' AND detail->>'reason' = 'quiet_hours'", run)
	if steps < 1 {
		t.Fatal("the wait is not in the run log")
	}
}
