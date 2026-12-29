//go:build integration

package app

import (
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// resendsDue lets the day (and the chosen time) of everybody Meta put off
// pass, and wakes the dispatcher.
func (h *harness) resendsDue(id string) {
	h.t.Helper()
	h.exec("UPDATE campaign_recipients SET next_attempt_at = now() - interval '1 second' WHERE campaign_id = $1 AND state = 'retry'", id)
	h.exec("UPDATE campaigns SET resend_at = now() - interval '1 second' WHERE id = $1 AND resend_at IS NOT NULL", id)
	h.wake()
}

func (h *harness) wake() {
	h.t.Helper()
	h.exec("UPDATE outbox_events SET available_at = now() WHERE published_at IS NULL")
}

func (h *harness) startCampaign(token, id string) {
	h.t.Helper()
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
}

func (h *harness) resendPlan(token, id string, plan map[string]any) resp {
	h.t.Helper()
	return h.do(call{method: "PUT", path: "/api/v1/campaigns/" + id + "/resend-plan", token: token, body: plan})
}

// withheldCampaign runs a campaign for people of whom Meta puts the first
// off, until only the later tries are left.
func (h *harness) withheldCampaign(token string, people int, off []int, body map[string]any) string {
	h.t.Helper()
	tag := h.seedTagged(people, fmt.Sprintf("+905%02d", 10+h.count("SELECT count(*) FROM tags")), "put off "+uuid.NewString())
	b := map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 1}
	for k, v := range body {
		b[k] = v
	}
	id := h.newCampaign(token, b)
	script := make([]whatsapptest.Behavior, people)
	for _, i := range off {
		script[i] = whatsapptest.Behavior{ErrorCode: 131049}
	}
	h.meta.Script(script...)
	h.startCampaign(token, id)
	for range 6 * people {
		h.pump(h.ctx(), 1)
	}
	return id
}

func inHours(n float64) string {
	return time.Now().Add(time.Duration(n * float64(time.Hour))).UTC().Format(time.RFC3339)
}

func TestResendPlanValidation(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	agent, _ := h.invite(token, "agent@plan.test", "agent")
	tag := h.seedTagged(1, "+90564", "plan")
	body := func(plan any) map[string]any {
		b := map[string]any{"name": "Plan", "template_name": "order_update", "template_language": "en", "audience": map[string]any{"tag_id": tag}}
		if plan != nil {
			b["resend_plan"] = plan
		}
		return b
	}
	create := func(plan any) resp {
		return h.do(call{method: "POST", path: "/api/v1/campaigns", token: token, body: body(plan)})
	}
	// Apps that do not know the plan keep what campaigns did before.
	r := create(nil)
	h.expect(r, 201, "")
	id := r.data()["id"].(string)
	if p := r.data()["resend_plan"].(map[string]any); p["mode"] != "auto" || p["attempts"] != 2.0 || p["at"] != nil || p["until"] != nil {
		t.Fatalf("default plan %v", p)
	}
	for name, plan := range map[string]map[string]any{
		"within the first day":     {"mode": "at", "at": inHours(23)},
		"no time":                  {"mode": "at"},
		"a time without at":        {"mode": "auto", "at": inHours(30)},
		"too far":                  {"mode": "at", "at": inHours(24 * 32)},
		"three more tries":         {"mode": "auto", "attempts": 3},
		"unknown mode":             {"mode": "never"},
		"last date before the try": {"mode": "at", "at": inHours(48), "until": inHours(47)},
		"last date within a day":   {"mode": "auto", "until": inHours(20)},
		"last date too far":        {"mode": "auto", "until": inHours(24 * 33)},
		"off with a last date":     {"mode": "off", "until": inHours(48)},
	} {
		h.expect(create(plan), 422, "VALIDATION_ERROR")
		if r := h.resendPlan(token, id, plan); r.status != 422 {
			t.Errorf("%s: %d %s", name, r.status, r.raw)
		}
	}
	h.want(1, "SELECT count(*) FROM campaigns") // a refused plan leaves no campaign
	at, until := inHours(30), inHours(60)
	r = create(map[string]any{"mode": "at", "at": at, "attempts": 1, "until": until})
	h.expect(r, 201, "")
	if p := r.data()["resend_plan"].(map[string]any); p["mode"] != "at" || p["attempts"] != 1.0 || p["at"] != at || p["until"] != until {
		t.Fatalf("stored plan %v", p)
	}
	planned := r.data()["id"].(string)
	// The start a day later leaves no 24 hours: the plan has to change first.
	start := func(at string) resp {
		return h.do(call{method: "POST", path: "/api/v1/campaigns/" + planned + "/start", token: token, body: map[string]any{"scheduled_at": at}})
	}
	h.expect(start(inHours(10)), 422, "VALIDATION_ERROR")
	h.expect(start(inHours(5)), 200, "")
	// Scheduled: the day counts from its start.
	h.expect(h.resendPlan(token, planned, map[string]any{"mode": "at", "at": inHours(26)}), 422, "VALIDATION_ERROR")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/campaigns/" + planned, token: token, body: map[string]any{"resend_plan": map[string]any{"mode": "off"}}}), 200, "")
	h.expect(h.resendPlan(agent, planned, map[string]any{"mode": "auto"}), 403, "")
	h.expect(h.resendPlan(token, uuid.NewString(), map[string]any{"mode": "auto"}), 404, "NOT_FOUND")
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + planned + "/cancel", token: token}), 200, "")
	h.expect(h.resendPlan(token, planned, map[string]any{"mode": "auto"}), 409, "CAMPAIGN_FINISHED")
}

// Another company neither sees nor changes a plan.
func TestResendPlanIsPerCompany(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": h.seedTagged(1, "+90564", "mine")}})
	other := h.tenant("other")
	stranger := other.setupOwnerAs("owner@other.test")
	other.expect(other.resendPlan(stranger, id, map[string]any{"mode": "off"}), 404, "NOT_FOUND")
	h.want(1, "SELECT count(*) FROM campaigns WHERE id = $1 AND resend_mode = 'auto'", id)
}

// Once the sending is over the company picks a time: nobody is written to
// before it, everybody once at it, and the second try waits another day.
func TestResendAtAChosenTime(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	h.protection(token, map[string]any{"enabled": false})
	id := h.withheldCampaign(token, 4, []int{0, 1}, nil)
	c := h.campaign(token, id)
	p := c["progress"].(map[string]any)
	if p["resends_only"] != true || p["retry_waiting"] != 2.0 || p["next_retry_at"] == nil || p["retry_ready_at"] == nil {
		t.Fatalf("progress %v", p)
	}
	h.expect(h.resendPlan(token, id, map[string]any{"mode": "at", "at": inHours(23)}), 422, "VALIDATION_ERROR")
	at := inHours(50)
	r := h.resendPlan(token, id, map[string]any{"mode": "at", "at": at})
	h.expect(r, 200, "")
	if p := r.data()["progress"].(map[string]any); p["next_retry_at"] != at {
		t.Fatalf("next try %v, want %s", p["next_retry_at"], at)
	}
	rows := h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/recipients/search", token: token, body: map[string]any{"filter": map[string]any{"status": []string{"ecosystem_limit"}}}})
	h.expect(rows, 200, "")
	for _, x := range rows.list() {
		if x.(map[string]any)["next_attempt_at"] != at {
			t.Errorf("recipient %v", x)
		}
	}
	h.want(1, "SELECT count(*) FROM campaign_events WHERE campaign_id = $1 AND kind = 'resend_plan' AND detail->>'mode' = 'at'", id)
	h.want(1, "SELECT count(*) FROM audit_logs WHERE entity_id = $1 AND action = 'campaign.resend_plan'", id)

	// Meta's day is over, the chosen time is not here yet.
	h.exec("UPDATE campaign_recipients SET next_attempt_at = now() - interval '1 second' WHERE campaign_id = $1 AND state = 'retry'", id)
	for range 5 {
		h.wake()
		h.pump(h.ctx(), 4)
	}
	h.want(4, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)

	// The time came; Meta puts one of them off again.
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 131049})
	h.resendsDue(id)
	for range 8 {
		h.pump(h.ctx(), 1)
	}
	h.want(6, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	h.want(1, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry' AND resends = 1 AND next_attempt_at > now() + interval '23 hours'", id)
	// The last try: put off once more, the person is not written to again.
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 131049})
	h.resendsDue(id)
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(7, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	h.want(1, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'queued' AND resends = 2 AND msg_status = 'failed' AND failure_class = 'ecosystem_limit'", id)
	h.want(3, "SELECT count(DISTINCT contact_id) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id)
	h.want(3, "SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id)
	h.countersMatchRecompute(id)
}

func TestResendOnlyOnce(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	id := h.withheldCampaign(token, 2, []int{0}, map[string]any{"resend_plan": map[string]any{"mode": "auto", "attempts": 1}})
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 131049})
	h.resendsDue(id)
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(3, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	h.want(1, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'queued' AND resends = 1 AND msg_status = 'failed'", id)
}

// "Do not try again": chosen at the start nobody waits, chosen afterwards the
// campaign ends at once, also while paused.
func TestResendOff(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	off := map[string]any{"mode": "off"}
	id := h.withheldCampaign(token, 2, []int{0}, map[string]any{"resend_plan": off})
	if st := h.status(id); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(0, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry'", id)
	for _, pause := range []bool{false, true} {
		id := h.withheldCampaign(token, 2, []int{0}, nil)
		if pause {
			h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/pause", token: token}), 200, "")
		}
		r := h.resendPlan(token, id, off)
		h.expect(r, 200, "")
		if r.data()["status"] != "completed" || r.data()["finished_at"] == nil || r.data()["paused_reason"] != nil {
			t.Fatalf("paused %v: %s", pause, r.raw)
		}
		h.resendsDue(id)
		h.pump(h.ctx(), 4)
		h.want(2, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
		// A later campaign can still reach them.
		h.want(1, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND campaign_recipient_class(state, skip_reason, msg_status, failure_class) = 'ecosystem_limit'", id)
		h.countersMatchRecompute(id)
	}
}

// While others still wait for their first message, "do not try again" gives
// up only the people Meta put off.
func TestResendOffWhileSending(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	tag := h.seedTagged(5, "+90564", "rest")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 1})
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 131049})
	h.startCampaign(token, id)
	for h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry'", id) == 0 {
		h.pump(h.ctx(), 1)
	}
	r := h.resendPlan(token, id, map[string]any{"mode": "off"})
	h.expect(r, 200, "")
	if r.data()["status"] != "running" {
		t.Fatalf("status %v", r.data()["status"])
	}
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(4, "SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id)
	h.want(5, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
}

// After the last date nobody gets a message: who waited for another try
// keeps the withheld one, who waited for the first is listed as not sent.
func TestResendLastDate(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	plan := map[string]any{"mode": "auto", "until": inHours(40)}
	passed := func(id string) {
		h.exec("UPDATE campaigns SET resend_until = now() - interval '1 second' WHERE id = $1", id)
	}
	id := h.withheldCampaign(token, 2, []int{0}, map[string]any{"resend_plan": plan})
	passed(id)
	h.resendsDue(id)
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	if c := h.campaign(token, id); c["end_reason"] != nil { // everybody got their first message
		t.Fatalf("end reason %v", c["end_reason"])
	}
	h.want(2, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)

	tag := h.seedTagged(5, "+90566", "late")
	id = h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 1, "resend_plan": plan})
	h.meta.Script(whatsapptest.Behavior{}, whatsapptest.Behavior{ErrorCode: 131049})
	h.startCampaign(token, id)
	for h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry'", id) == 0 {
		h.pump(h.ctx(), 1)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/pause", token: token}), 200, "")
	sent := len(h.meta.Sent())
	passed(id)
	// Going on would only end it: the plan has to change first.
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token}), 409, "LAST_DATE_PASSED")
	h.exec("UPDATE campaigns SET resend_until = now() + interval '40 hours' WHERE id = $1", id)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token}), 200, "")
	h.exec("UPDATE outbox_events SET available_at = now() + CASE WHEN topic = 'task:whatsapp:send' THEN interval '0' ELSE interval '1 hour' END WHERE published_at IS NULL")
	passed(id)
	h.pump(h.ctx(), 1) // a queued message whose turn comes after the date
	if n := len(h.meta.Sent()); n != sent {
		t.Fatalf("%d messages went out after the last date", n-sent)
	}
	h.wake()
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	if n := len(h.meta.Sent()); n != sent {
		t.Fatalf("%d messages went out after the last date", n-sent)
	}
	if c := h.campaign(token, id); c["end_reason"] != "last_date_passed" {
		t.Fatalf("end reason %v", c["end_reason"])
	}
	h.want(0, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state IN ('pending', 'retry')", id)
	h.countersMatchRecompute(id)
}

// The send path cancels the last queued message when its turn comes after the
// date; the campaign still says that somebody did not get it.
func TestResendLastDateOfTheLastMessage(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	tag := h.seedTagged(1, "+90564", "last one")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}, "resend_plan": map[string]any{"mode": "auto", "until": inHours(40)}})
	h.startCampaign(token, id)
	for h.count("SELECT count(*) FROM messages WHERE campaign_id = $1", id) == 0 {
		h.pump(h.ctx(), 1)
	}
	h.exec("UPDATE campaigns SET resend_until = now() - interval '1 second' WHERE id = $1", id)
	h.wake()
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(1, "SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'cancelled'", id)
	if c := h.campaign(token, id); c["end_reason"] != "last_date_passed" {
		t.Fatalf("end reason %v", c["end_reason"])
	}
	if n := len(h.meta.Sent()); n != 0 {
		t.Fatalf("%d messages went out", n)
	}
}

// Quiet hours, a pause and an opt-out count for the later tries too.
func TestResendKeepsTheRules(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	h.protection(token, map[string]any{"enabled": false})
	id := h.withheldCampaign(token, 3, []int{0, 1}, nil)
	h.exec(`UPDATE contacts SET opted_out_at = now() WHERE id = (SELECT contact_id FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry' ORDER BY id LIMIT 1)`, id)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/pause", token: token}), 200, "")
	h.resendsDue(id)
	h.pump(h.ctx(), 4)
	h.want(3, "SELECT count(*) FROM messages WHERE campaign_id = $1", id) // paused
	h.quietNow(token)
	h.exec("UPDATE campaigns SET resume_at = now() - interval '1 second' WHERE id = $1", id)
	h.exec("UPDATE campaigns SET status = 'running', dispatch_gen = dispatch_gen + 1, paused_reason = NULL, paused_at = NULL, resume_at = NULL WHERE id = $1", id)
	var gen int32
	if err := h.pool.QueryRow(h.ctx(), "SELECT dispatch_gen FROM campaigns WHERE id = $1", id).Scan(&gen); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.campaigns.Dispatch(h.ctx(), uuid.MustParse(id), gen); err != nil {
		t.Fatal(err)
	}
	h.wantPaused(token, id, "quiet_hours")
	h.want(3, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	h.quietEnds()
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(4, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	h.want(1, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'skipped' AND skip_reason = 'opted_out'", id)
}

// The portfolio's limit counts the later tries.
func TestResendWaitsForTheMessagingLimit(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	h.protection(token, map[string]any{"enabled": false})
	id := h.withheldCampaign(token, 3, []int{0}, nil)
	h.exec("UPDATE phone_numbers SET messaging_limit = 'TIER_250'")
	h.exec(`WITH c AS (INSERT INTO contacts (phone_e164, source) SELECT '+90567' || lpad(i::text, 7, '0'), 'import' FROM generate_series(1, 260) i RETURNING id)
		INSERT INTO portfolio_reach (account_id, contact_id, last_at) SELECT a.id, c.id, now() FROM c, whatsapp_accounts a`)
	h.resendsDue(id)
	for range 4 {
		h.pump(h.ctx(), 2)
	}
	if st := h.status(id); st != "paused_limit" {
		t.Fatalf("status %s", st)
	}
	h.want(3, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
}

// İYS is asked again before a later try: a refusal recorded there since the
// first message blocks it, and an outage pauses.
func TestResendAsksIYSAgain(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.addMarketingTemplate()
	h.svc.campaigns.TickInterval = 0
	f := h.iysFake()
	h.iysConfigure(owner)
	tag := h.seedContacts(2, "+9057")
	for _, p := range []string{"+905700000001", "+905700000002"} {
		f.SetStatus(p, "ONAY")
	}
	id := h.marketingCampaign(owner, tag, false)
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 131049}, whatsapptest.Behavior{ErrorCode: 131049})
	h.startCampaign(owner, id)
	for range 10 {
		h.pump(h.ctx(), 1)
	}
	h.want(2, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry'", id)
	// A day later.
	h.exec("UPDATE iys_statuses SET checked_at = checked_at - interval '25 hours'")
	f.SetStatus("+905700000001", "RET")
	f.SetDown(true)
	h.resendsDue(id)
	h.pump(h.ctx(), 1)
	h.wantPaused(owner, id, "iys_unavailable")
	h.want(2, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	f.SetDown(false)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: owner}), 200, "")
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(1, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'skipped' AND skip_reason = 'iys_ret'", id)
	h.want(3, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
}

// Meta often withholds a message seconds after it accepted it: the campaign
// does not end before that word can come, or nobody would be tried again.
func TestCampaignWaitsForMetasWord(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.addMarketingTemplate()
	h.svc.campaigns.TickInterval = 0
	h.svc.campaigns.SettleWait = time.Minute
	tag := h.seedTagged(1, "+90564", "settle")
	body := map[string]any{"template_name": "spring_sale", "audience": map[string]any{"tag_id": tag, "include_unknown_consent": true}}
	id := h.newCampaign(token, body)
	h.startCampaign(token, id)
	for range 6 {
		h.wake()
		h.pump(h.ctx(), 1)
	}
	if st := h.status(id); st != "running" {
		t.Fatalf("status %s", st)
	}
	var m, wamid string
	if err := h.pool.QueryRow(h.ctx(), "SELECT id::text, wamid FROM messages WHERE campaign_id = $1", id).Scan(&m, &wamid); err != nil {
		t.Fatal(err)
	}
	h.webhook(whatsapptest.StatusUpdate(testPNID, wamid, "failed", "9056400000001", m, time.Now(), 131049))
	h.want(1, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry'", id)
	h.resendsDue(id)
	for range 6 {
		h.wake()
		h.pump(h.ctx(), 1)
	}
	// Nothing came for a while: it is over.
	h.exec("UPDATE messages SET sent_at = sent_at - interval '2 minutes' WHERE campaign_id = $1", id)
	h.wake()
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(2, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	// A word that comes too late changes nothing.
	if err := h.pool.QueryRow(h.ctx(), "SELECT id::text, wamid FROM messages WHERE campaign_id = $1 AND retry_of IS NOT NULL", id).Scan(&m, &wamid); err != nil {
		t.Fatal(err)
	}
	h.webhook(whatsapptest.StatusUpdate(testPNID, wamid, "failed", "9056400000001", m, time.Now(), 131049))
	h.want(0, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry'", id)
	// With "do not try again" there is nothing to wait for.
	body["resend_plan"] = map[string]any{"mode": "off"}
	id = h.newCampaign(token, body)
	h.startCampaign(token, id)
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
}

// Messages an earlier version deferred themselves join the plan, with the
// time they had.
func TestResendPlanTakesOverDeferredMessages(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	id := h.withheldCampaign(token, 3, []int{0, 1}, nil)
	h.exec(`UPDATE campaign_recipients SET state = 'queued', next_attempt_at = NULL WHERE campaign_id = $1 AND state = 'retry'`, id)
	h.exec(`UPDATE messages SET status = 'deferred', status_rank = 0, failure_class = NULL, next_attempt_at = now() + interval '20 hours' WHERE campaign_id = $1 AND status = 'failed'`, id)
	at := inHours(30)
	r := h.resendPlan(token, id, map[string]any{"mode": "at", "at": at, "attempts": 1})
	h.expect(r, 200, "")
	if p := r.data()["progress"].(map[string]any); p["next_retry_at"] != at || p["retry_waiting"] != 2.0 {
		t.Fatalf("progress %v", p)
	}
	h.want(0, "SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'deferred'", id)
	h.want(2, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry' AND next_attempt_at < now() + interval '21 hours'", id)
	h.resendsDue(id)
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(3, "SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id)
	h.countersMatchRecompute(id)
}

// Campaign protection and the plan together: messages Meta puts off stop the
// campaign when the company wants that, the plan can be changed meanwhile,
// and each person counts once, however often Meta puts them off.
func TestResendPlanWithProtection(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	h.protection(token, map[string]any{"window": 20, "min_attempts": 10, "ecosystem_rate_pct": 10, "stop_on_deferred": true})
	tag := h.seedTagged(20, "+90564", "protected")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 1})
	off := whatsapptest.Behavior{ErrorCode: 131049}
	h.meta.Script(append(make([]whatsapptest.Behavior, 10), off, off)...)
	h.startCampaign(token, id)
	for i := 0; i < 100 && h.status(id) != "paused"; i++ {
		h.pump(h.ctx(), 1)
	}
	h.wantPaused(token, id, campaigns.PauseReasonSpam)
	if _, rule := h.lastPause(id); rule != campaigns.RuleDeferredRate {
		t.Fatalf("rule %s", rule)
	}
	h.want(2, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry' AND deferred_at IS NOT NULL", id)

	// Stopped: a new plan starts nothing, not even when the day is over.
	h.expect(h.resendPlan(token, id, map[string]any{"mode": "auto", "attempts": 1}), 200, "")
	h.resendsDue(id)
	h.pump(h.ctx(), 4)
	h.want(12, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)

	// After the resume both are put off a second time. They were tried before
	// it, so they do not stop the campaign again.
	h.meta.Script(off, off)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token}), 200, "")
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(22, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	h.want(18, "SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id)
	h.want(2, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'queued' AND resends = 1 AND failure_class = 'ecosystem_limit'", id)
	if _, by := h.health(token, id); by["deferred"]["rate"].(map[string]any)["count"] != 2.0 {
		t.Errorf("people put off: %v", by["deferred"])
	}
	h.countersMatchRecompute(id)
}

// Only warned about, a later try that succeeds leaves the person among those
// Meta once put off: the rate does not shrink as the plan does its work.
func TestResendKeepsThePutOffCount(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	h.protection(token, map[string]any{"window": 20, "min_attempts": 10, "ecosystem_rate_pct": 10})
	id := h.withheldCampaign(token, 10, []int{0, 1, 2}, nil)
	if st := h.status(id); st != "running" {
		t.Fatalf("a warning stopped it: %s", st)
	}
	h.resendsDue(id)
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(10, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND msg_status = 'sent' AND error_code IS NULL", id)
	h.want(3, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND deferred_at IS NOT NULL", id)
}

// The plan looks at who got the message, not at who wrote: a person whose
// WhatsApp only answered by itself is tried again like anybody else, and
// still does not count as a reply afterwards.
func TestResendAndAutomaticReplies(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	h.autoReplies(token, "", with(autoSettings("apply", "unread", "notifications", "campaign", "automation"), "detection.min_signals", 1))
	tag := h.seedTagged(1, "+90564", "away")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.startCampaign(token, id)
	for h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id) == 0 {
		h.pump(h.ctx(), 1)
	}
	const phone = "9056400000001"
	last := func() (m, wamid string) {
		if err := h.pool.QueryRow(h.ctx(), "SELECT id::text, wamid FROM messages WHERE campaign_id = $1 ORDER BY id DESC LIMIT 1", id).Scan(&m, &wamid); err != nil {
			t.Fatal(err)
		}
		return m, wamid
	}
	m, wamid := last()
	h.inbound(phone, "wamid.away.1", "Mesajınız için teşekkürler, size dönüş yapacağız", time.Now())
	h.webhook(whatsapptest.StatusUpdate(testPNID, wamid, "failed", phone, m, time.Now(), 131049))
	h.want(1, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'retry' AND replied_at IS NULL", id)
	h.resendsDue(id)
	for h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id) == 0 {
		h.pump(h.ctx(), 1)
	}
	m, wamid = last()
	h.webhook(whatsapptest.StatusUpdate(testPNID, wamid, "delivered", phone, m, time.Now(), 0))
	h.inbound(phone, "wamid.away.2", "Mesajınız için teşekkürler, size dönüş yapacağız", time.Now().Add(time.Second))
	h.wake()
	if st := h.runCampaign(id, 30*time.Second); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(2, "SELECT count(*) FROM messages WHERE campaign_id = $1", id)
	h.want(1, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND msg_status = 'delivered' AND replied_at IS NULL", id)
	h.countersMatchRecompute(id)
}
