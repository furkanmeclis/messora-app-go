//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// quietHours stores the workspace quiet hours (every weekday) and returns
// the response.
func (h *harness) quietHours(token string, enabled bool, start, end string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "PUT", path: "/api/v1/settings/quiet-hours", token: token, body: map[string]any{
		"enabled": enabled, "start": start, "end": end, "weekdays": []string{"mon", "tue", "wed", "thu", "fri", "sat", "sun"}}})
	h.expect(r, 200, "")
	return r.data()
}

// quietNow is a window around now (one hour either side, in loc).
func quietNow(loc *time.Location) (start, end string) {
	now := time.Now().In(loc)
	return now.Add(-time.Hour).Format("15:04"), now.Add(time.Hour).Format("15:04")
}

// quietLater is a window that starts in two hours (not quiet now).
func quietLater() (start, end string) {
	now := time.Now().UTC()
	return now.Add(2 * time.Hour).Format("15:04"), now.Add(3 * time.Hour).Format("15:04")
}

// endQuiet stands for the window's end: the window moves to later and the
// scheduled resumes and waits come due now.
func (h *harness) endQuiet(token string) {
	h.t.Helper()
	s, e := quietLater()
	h.quietHours(token, true, s, e)
	ctx := h.ctx()
	if _, err := h.pool.Exec(ctx, "UPDATE campaigns SET resume_at = now() - interval '1 second' WHERE paused_reason = 'quiet_hours'"); err != nil {
		h.t.Fatal(err)
	}
	if _, err := h.pool.Exec(ctx, "UPDATE automation_runs SET resume_at = now() - interval '1 second' WHERE status = 'waiting'"); err != nil {
		h.t.Fatal(err)
	}
	if _, err := h.pool.Exec(ctx, "UPDATE outbox_events SET available_at = now() WHERE published_at IS NULL"); err != nil {
		h.t.Fatal(err)
	}
	if _, err := h.svc.campaigns.StartDue(ctx); err != nil {
		h.t.Fatal(err)
	}
}

func parseAt(t *testing.T, v any) time.Time {
	t.Helper()
	s, _ := v.(string)
	at, err := time.Parse(time.RFC3339Nano, s)
	if err != nil {
		t.Fatalf("time %v: %v", v, err)
	}
	return at
}

// The settings endpoint: defaults, validation, the permission, and the
// next window computed in the workspace's time zone.
func TestQuietHoursSettings(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()

	r := h.do(call{method: "GET", path: "/api/v1/settings/quiet-hours", token: owner})
	h.expect(r, 200, "")
	d := r.data()
	if d["enabled"] != false || d["start"] != "21:00" || d["end"] != "09:00" || len(d["weekdays"].([]any)) != 7 ||
		d["timezone"] != "UTC" || d["active"] != false || d["next_window_start"] != nil || d["next_window_end"] != nil {
		t.Fatalf("defaults: %s", r.raw)
	}
	for _, bad := range []map[string]any{
		{"enabled": true, "start": "24:00", "end": "08:00", "weekdays": []string{"mon"}},
		{"enabled": true, "start": "22:00", "end": "08:00", "weekdays": []string{"monday"}},
		{"enabled": true, "start": "22:00", "end": "08:00"},
	} {
		h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/quiet-hours", token: owner, body: bad}), 422, "VALIDATION_ERROR")
	}
	agent, _ := h.invite(owner, "agent@quiet.test", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/quiet-hours", token: agent, body: map[string]any{
		"enabled": true, "start": "22:00", "end": "08:00", "weekdays": []string{"mon"}}}), 403, "")

	// The workspace's time zone decides: a window around New York's now is
	// active, its end an hour from now.
	ny, _ := time.LoadLocation("America/New_York")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: owner, body: map[string]any{"default_timezone": "America/New_York"}}), 200, "")
	s, e := quietNow(ny)
	r = h.do(call{method: "PUT", path: "/api/v1/settings/quiet-hours", token: owner, body: map[string]any{
		"enabled": true, "start": s, "end": e, "weekdays": []string{"sun", "sat", "mon", "tue", "wed", "thu", "fri"}}})
	h.expect(r, 200, "")
	d = r.data()
	if d["timezone"] != "America/New_York" || d["active"] != true || len(d["weekdays"].([]any)) != 7 || d["weekdays"].([]any)[0] != "mon" {
		t.Fatalf("active window: %s", r.raw)
	}
	if end := parseAt(t, d["next_window_end"]); end.Sub(time.Now()) > time.Hour || end.Sub(time.Now()) < 58*time.Minute {
		t.Fatalf("window end %s, want in about an hour", end)
	}
	if start := parseAt(t, d["next_window_start"]); start.Sub(time.Now()) < 22*time.Hour {
		t.Fatalf("next start %s, want tomorrow's window", start)
	}
	if h.count("SELECT count(*) FROM audit_logs WHERE action = 'settings.quiet_hours_update'") != 1 {
		t.Fatal("change not audited")
	}
	// The same wall-clock window in UTC is not active in New York.
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: owner, body: map[string]any{"default_timezone": "UTC"}}), 200, "")
	s, e = quietNow(time.UTC)
	if d := h.quietHours(owner, true, s, e); d["active"] != true {
		t.Fatalf("UTC window: %v", d)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: owner, body: map[string]any{"default_timezone": "America/New_York"}}), 200, "")
	r = h.do(call{method: "GET", path: "/api/v1/settings/quiet-hours", token: owner})
	if r.data()["active"] != false {
		t.Fatalf("UTC wall clock read in New York: %s", r.raw)
	}
	// start = end: an empty window.
	if d := h.quietHours(owner, true, "08:00", "08:00"); d["active"] != false || d["next_window_start"] != nil {
		t.Fatalf("empty window: %v", d)
	}
}

// A campaign started inside the window stays queued (nothing is sent, its
// recipients wait) and goes out when the window ends, exactly once.
func TestQuietHoursCampaignStartedInsideWindow(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	ctx := h.ctx()
	s, e := quietNow(time.UTC)
	h.quietHours(token, true, s, e)
	tag := h.seedTagged(50, "+90571", "quiet")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	for range 20 {
		h.pump(ctx, 8)
	}
	c := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id, token: token}).data()
	if c["status"] != "paused" || c["paused_reason"] != "quiet_hours" || c["paused_by"] != nil {
		t.Fatalf("campaign inside the window: %v", c)
	}
	if at := parseAt(t, c["resume_at"]); at.Sub(time.Now()) > time.Hour || at.Sub(time.Now()) < 58*time.Minute {
		t.Fatalf("resume at %s, want the window's end", at)
	}
	if n := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1", id); n != 0 || len(h.meta.Sent()) != 0 {
		t.Fatalf("%d messages queued inside the window", n)
	}
	if n := h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'pending'", id); n != 50 {
		t.Fatalf("pending recipients %d", n)
	}
	// Not before the window's end.
	if _, err := h.svc.campaigns.StartDue(ctx); err != nil {
		t.Fatal(err)
	}
	if h.status(id) != "paused" {
		t.Fatal("resumed inside the window")
	}
	// A manual resume inside the window pauses again at the next tick.
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token}), 200, "")
	h.pump(ctx, 8)
	h.pump(ctx, 8)
	if h.status(id) != "paused" || len(h.meta.Sent()) != 0 {
		t.Fatalf("manual resume inside the window: %s", h.status(id))
	}

	h.endQuiet(token)
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.assertExactlyOnce(id, 50)
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/pauses", token: token})
	for _, x := range r.list() {
		if p := x.(map[string]any); p["reason"] != "quiet_hours" || p["resumed_at"] == nil {
			t.Fatalf("pause: %v", p)
		}
	}
}

// The window starting mid-batch: the campaign pauses, what is queued and
// not sent is held, the remaining recipients wait; at the end it resumes
// and every recipient gets exactly one message.
func TestQuietHoursCampaignWindowMidBatch(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	ctx := h.ctx()
	const n = 400
	s, e := quietLater()
	h.quietHours(token, true, s, e)
	tag := h.seedTagged(n, "+90572", "midbatch")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 40})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	deadline := time.Now().Add(30 * time.Second)
	for h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id) < 40 {
		if time.Now().After(deadline) {
			t.Fatal("campaign did not start sending")
		}
		h.pump(ctx, 8)
	}
	// The window starts now.
	s, e = quietNow(time.UTC)
	h.quietHours(token, true, s, e)
	for range 20 {
		h.pump(ctx, 8)
	}
	if h.status(id) != "paused" {
		t.Fatalf("status %s, want paused by the window", h.status(id))
	}
	sent := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status IN ('sent', 'unknown')", id)
	for range 5 {
		h.pump(ctx, 8)
	}
	if again := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status IN ('sent', 'unknown')", id); again != sent || sent >= n {
		t.Fatalf("sent %d then %d inside the window (of %d)", sent, again, n)
	}
	if left := h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'pending'", id); left == 0 {
		t.Fatal("no recipients left waiting")
	}

	// The window ends: the rest go out.
	h.endQuiet(token)
	if st := h.runCampaign(id, 2*time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.assertExactlyOnce(id, n)
}

// One tenant's quiet window does not hold another tenant's campaign in the
// shared dispatcher.
func TestQuietHoursPerTenantFairness(t *testing.T) {
	h := newHarness(t)
	tokenA, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	hb, tokenB := h.betaTenant()
	h.meta.AddTemplate(betaWABA, whatsapp.TemplateInfo{ID: "877", Name: "order_update", Language: "en", Category: "UTILITY", Status: "APPROVED",
		Components: []byte(`[{"type":"BODY","text":"Your order shipped."}]`)})
	accounts := hb.do(call{method: "GET", path: "/api/v1/channels/accounts", token: tokenB})
	hb.expect(accounts, 200, "")
	acc := accounts.list()[0].(map[string]any)["id"].(string)
	hb.expect(hb.do(call{method: "POST", path: "/api/v1/channels/accounts/" + acc + "/sync", token: tokenB}), 200, "")

	s, e := quietNow(time.UTC)
	h.quietHours(tokenA, true, s, e)
	// Tenant B never set quiet hours.
	if d := hb.do(call{method: "GET", path: "/api/v1/settings/quiet-hours", token: tokenB}).data(); d["enabled"] != false {
		t.Fatalf("tenant B sees A's quiet hours: %v", d)
	}
	a := h.newCampaign(tokenA, map[string]any{"audience": map[string]any{"tag_id": h.seedTagged(30, "+90573", "fair")}})
	b := hb.newCampaign(tokenB, map[string]any{"audience": map[string]any{"tag_id": hb.seedTagged(30, "+90574", "fair")}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + a + "/start", token: tokenA}), 200, "")
	hb.expect(hb.do(call{method: "POST", path: "/api/v1/campaigns/" + b + "/start", token: tokenB}), 200, "")
	// Both tenants' tasks run interleaved, as the shared worker does.
	deadline := time.Now().Add(time.Minute)
	for hb.status(b) != "completed" {
		if time.Now().After(deadline) {
			t.Fatalf("tenant B's campaign: %s", hb.status(b))
		}
		h.pump(h.ctx(), 8)
		hb.pump(hb.ctx(), 8)
	}
	hb.assertExactlyOnce(b, 30)
	if h.status(a) != "paused" || h.count("SELECT count(*) FROM messages WHERE campaign_id = $1", a) != 0 {
		t.Fatalf("tenant A's campaign inside its window: %s", h.status(a))
	}
}

// An automation's send step waits for the window's end and then sends
// once; agent replies in the inbox and API sends go out inside the window.
func TestQuietHoursAutomationAndExemptSends(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	ctx := h.ctx()
	s, e := quietNow(time.UTC)
	h.quietHours(token, true, s, e)
	id := h.automation(token, map[string]any{"name": "Night reply", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "add_tag", "tag": "wrote-at-night"}, map[string]any{"type": "reply", "text": "Günaydın!"}}})
	h.webhook(whatsapptest.InboundText(testPNID, testCustomer, "wamid.quiet-1", "Merhaba", "Ayşe", time.Now()))
	h.drain()
	var status string
	var resume *time.Time
	if err := h.pool.QueryRow(ctx, "SELECT status, resume_at FROM automation_runs WHERE automation_id = $1", id).Scan(&status, &resume); err != nil {
		t.Fatal(err)
	}
	if status != "waiting" || resume == nil || resume.Sub(time.Now()) > time.Hour || resume.Sub(time.Now()) < 58*time.Minute {
		t.Fatalf("run %s until %v, want waiting for the window's end", status, resume)
	}
	if h.count("SELECT count(*) FROM messages WHERE source = 'automation'") != 0 {
		t.Fatal("automation sent inside the window")
	}
	if h.count("SELECT count(*) FROM contact_tags ct JOIN tags t ON t.id = ct.tag_id WHERE t.name = 'wrote-at-night'") != 1 {
		t.Fatal("steps before the send did not run")
	}
	if h.count(`SELECT count(*) FROM automation_run_steps s JOIN automation_runs r ON r.id = s.run_id
		WHERE r.automation_id = $1 AND s.outcome = 'waiting' AND s.detail->>'reason' = 'quiet_hours'`, id) != 1 {
		t.Fatal("the wait is not in the run log")
	}

	// Exempt: an agent's inbox reply and a transactional API send.
	conv := h.conversationOf(testCustomer)
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: token,
		body: map[string]any{"type": "text", "text": map[string]any{"body": "Bir temsilci yazıyor."}}}), 202, "")
	h.expect(h.send(token, map[string]any{"to": "+" + testCustomer, "type": "template",
		"template": map[string]any{"name": "order_update", "language": "en"}}), 202, "")
	h.drain()
	if n := len(h.meta.Sent()); n != 2 {
		t.Fatalf("sent %d messages inside the window, want the inbox reply and the API message", n)
	}

	// The window ends: the reply goes out once and the run completes.
	h.endQuiet(token)
	h.drain()
	if err := h.pool.QueryRow(ctx, "SELECT status FROM automation_runs WHERE automation_id = $1", id).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if status != "completed" || h.count("SELECT count(*) FROM messages WHERE source = 'automation' AND body = 'Günaydın!'") != 1 {
		t.Fatalf("run %s after the window", status)
	}
}
