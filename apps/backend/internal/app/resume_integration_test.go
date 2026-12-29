//go:build integration

package app

import (
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

func (h *harness) exec(sql string, args ...any) {
	h.t.Helper()
	if _, err := h.pool.Exec(h.ctx(), sql, args...); err != nil {
		h.t.Fatal(err)
	}
}

// partlySent starts a campaign to n people that keeps five messages in
// flight and delivers sent of them.
func (h *harness) partlySent(token string, n, sent int, extra map[string]any) string {
	h.t.Helper()
	h.svc.campaigns.TickInterval = time.Hour // one tick: the rest stays pending
	tag := h.seedTagged(n, fmt.Sprintf("+9057%d", h.count("SELECT count(*) FROM campaigns")), "resume-"+uuid.NewString()[:8])
	body := map[string]any{"audience": map[string]any{"tag_id": tag}, "window_size": 5}
	for k, v := range extra {
		body[k] = v
	}
	id := h.newCampaign(token, body)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	queued := func() int { return h.count(`SELECT count(*) FROM messages WHERE campaign_id = $1`, id) }
	for i := 0; queued() == 0 && i < 10; i++ {
		h.pumpTopic(campaigns.TypeMaterialize)
		h.pumpTopic(campaigns.TypeDispatch)
	}
	if queued() != min(5, n) {
		h.t.Fatalf("%d messages queued", queued())
	}
	rows, err := h.pool.Query(h.ctx(), `SELECT id::text FROM messages WHERE campaign_id = $1 ORDER BY id LIMIT $2`, id, sent)
	if err != nil {
		h.t.Fatal(err)
	}
	var ids []string
	for rows.Next() {
		var m string
		_ = rows.Scan(&m)
		ids = append(ids, m)
	}
	rows.Close()
	for _, m := range ids {
		if err := h.deliver(m); err != nil {
			h.t.Fatal(err)
		}
	}
	h.svc.campaigns.TickInterval = 0
	return id
}

func (h *harness) campaign(token, id string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id, token: token})
	h.expect(r, 200, "")
	return r.data()
}

func (h *harness) wantPaused(token, id, reason string) {
	h.t.Helper()
	if c := h.campaign(token, id); c["status"] != "paused" || c["paused_reason"] != reason {
		h.t.Fatalf("campaign: %v/%v, want paused/%s", c["status"], c["paused_reason"], reason)
	}
}

func (h *harness) reconnected(mark string) {
	h.t.Helper()
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RECONNECTED", map[string]any{"mark": mark}))
}

func (h *harness) startDue() {
	h.t.Helper()
	if _, err := h.svc.campaigns.StartDue(h.ctx()); err != nil {
		h.t.Fatal(err)
	}
}

// notices is how many notifications of kind the owner has. The pump takes
// their tasks without running them, so all run here; repeating one adds none.
func (h *harness) notices(kind string) int {
	h.t.Helper()
	h.exec(`UPDATE outbox_events SET published_at = NULL WHERE topic LIKE 'task:notify:%'`)
	h.notifyPump()
	return h.count(`SELECT count(*) FROM notifications WHERE kind = $1`, kind)
}

// eachGotOne checks that every person of the campaign got it exactly once.
func (h *harness) eachGotOne(want int) {
	h.t.Helper()
	to := map[string]int{}
	for _, s := range h.meta.Sent() {
		if s.WAMID != "" {
			to[s.Message.To]++
		}
	}
	for p, n := range to {
		if n != 1 {
			h.t.Fatalf("%s got it %d times", p, n)
		}
	}
	if len(to) != want {
		h.t.Fatalf("%d people got it, want %d", len(to), want)
	}
}

// Ten people, four sent, disconnected, connected again: exactly the six
// others get it, the owner is told once and the history says what happened.
// Repeating the hook or the sweep changes nothing.
func TestCampaignResumesRemainingRecipientsOnly(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.partlySent(token, 10, 4, nil)
	h.partnerRemoved()
	h.wantPaused(token, id, "channel_disconnected")
	h.startDue() // still disconnected: nothing to resume
	h.wantPaused(token, id, "channel_disconnected")
	// What a person changes meanwhile is kept.
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/campaigns/" + id + "/settings", token: token, body: map[string]any{"priority": "low"}}), 200, "")
	before := len(h.meta.Sent())
	h.reconnected("")
	account := uuid.MustParse(h.accountID(token))
	if st := h.runCampaign(id, 20*time.Second); st != "completed" {
		t.Fatalf("campaign: %s", st)
	}
	for range 2 {
		if err := h.svc.campaigns.ResumeAfterReconnect(h.ctx(), account); err != nil {
			t.Fatal(err)
		}
		h.startDue()
		h.pump(h.ctx(), 2)
	}
	if n := len(h.meta.Sent()) - before; n != 6 {
		t.Fatalf("%d messages after the reconnect, want 6", n)
	}
	h.eachGotOne(10)
	h.assertExactlyOnce(id, 10)
	if c := h.campaign(token, id); c["status"] != "completed" || c["priority"] != "low" || c["end_reason"] != nil {
		t.Fatalf("campaign: %v", c)
	}
	if n := h.notices("campaign.resumed"); n != 1 {
		t.Fatalf("%d notifications", n)
	}
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/pauses", token: token})
	h.expect(r, 200, "")
	p := r.list()[0].(map[string]any)
	if len(r.list()) != 1 || p["reason"] != "channel_disconnected" || p["resumed_at"] == nil || p["resumed_by"] != nil {
		t.Fatalf("history: %s", r.raw)
	}
}

// A message that went to Meta without an answer is not sent again, and
// neither is a person who was merged with one that has it already.
func TestResumeSkipsUncertainAndMerged(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.partlySent(token, 10, 3, nil)
	// The fourth was on its way when the connection ended.
	var unsure, got, waiting string
	if err := h.pool.QueryRow(h.ctx(), `UPDATE messages SET status = 'sending', status_rank = 1, updated_at = now() - interval '1 hour'
		WHERE id = (SELECT id FROM messages WHERE campaign_id = $1 AND status = 'pending' ORDER BY id LIMIT 1) RETURNING id::text`, id).Scan(&unsure); err != nil {
		t.Fatal(err)
	}
	h.partnerRemoved()
	if err := h.pool.QueryRow(h.ctx(), `SELECT r.contact_id::text FROM campaign_recipients r JOIN messages m ON m.id = r.message_id
		WHERE r.campaign_id = $1 AND m.status = 'sent' LIMIT 1`, id).Scan(&got); err != nil {
		t.Fatal(err)
	}
	if err := h.pool.QueryRow(h.ctx(), `SELECT contact_id::text FROM campaign_recipients WHERE campaign_id = $1 AND state = 'pending' LIMIT 1`, id).Scan(&waiting); err != nil {
		t.Fatal(err)
	}
	// The merge points the waiting recipient at the person who has it.
	h.exec(`UPDATE campaign_recipients SET contact_id = $1 WHERE campaign_id = $2 AND contact_id = $3`, got, id, waiting)
	before := len(h.meta.Sent())
	h.reconnected("")
	if st := h.runCampaign(id, 20*time.Second); st != "completed" {
		t.Fatalf("campaign: %s", st)
	}
	h.reap()
	h.pump(h.ctx(), 2)
	if n := len(h.meta.Sent()) - before; n != 5 {
		t.Fatalf("%d messages after the reconnect, want 5", n)
	}
	if h.acceptedTimes(unsure) != 0 || h.message(token, unsure)["status"] != "unknown" {
		t.Fatalf("the uncertain message: %v", h.message(token, unsure))
	}
}

// What a person decided while WhatsApp was disconnected stays: a pause made
// before or during it, and a cancel.
func TestPersonsChoiceSurvivesReconnect(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	post := func(id, what string) {
		h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/" + what, token: token}), 200, "")
	}
	before := h.partlySent(token, 2, 1, nil)
	post(before, "pause")
	during := h.partlySent(token, 2, 1, nil)
	cancelled := h.partlySent(token, 2, 1, nil)
	later := h.partlySent(token, 2, 1, nil)
	h.partnerRemoved()
	h.wantPaused(token, during, "channel_disconnected")
	post(during, "pause")
	post(cancelled, "cancel")
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + later + "/resume", token: token,
		body: map[string]any{"resume_at": time.Now().Add(2 * time.Hour).UTC().Format(time.RFC3339)}}), 200, "")
	sent := len(h.meta.Sent())
	h.reconnected("")
	for range 4 {
		h.pump(h.ctx(), 2)
		h.startDue()
	}
	h.wantPaused(token, before, "manual")
	h.wantPaused(token, during, "manual")
	if h.status(cancelled) != "cancelled" || h.campaign(token, cancelled)["end_reason"] != nil {
		t.Fatalf("cancelled campaign: %v", h.campaign(token, cancelled))
	}
	if c := h.campaign(token, later); c["status"] != "paused" || c["resume_at"] == nil {
		t.Fatalf("campaign a person wants later: %v", c)
	}
	if n := len(h.meta.Sent()) - sent; n != 0 || h.notices("campaign.resumed") != 0 {
		t.Fatalf("%d messages sent", n)
	}
	h.exec(`UPDATE campaigns SET resume_at = now() - interval '1 second' WHERE id = $1`, later)
	h.startDue()
	if st := h.runCampaign(later, 20*time.Second); st != "completed" {
		t.Fatalf("at its time: %s", st)
	}
}

// The campaign's offer ran out while WhatsApp was disconnected: it ends,
// says why, and lists the people who did not get it.
func TestCampaignEndedWhileDisconnected(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.allowLocalReceivers()
	h.createEndpoint(token, newHookReceiver(t), "campaign.cancelled")
	offer := h.createOffer(token, map[string]any{"title": "Flash", "starts_at": time.Now().Add(-time.Hour), "ends_at": time.Now().Add(time.Hour), "status": "scheduled"})
	id := h.partlySent(token, 10, 4, map[string]any{"offer_id": offer["id"]})
	// All of it is sent; only the end is missing.
	done := h.partlySent(token, 2, 2, map[string]any{"offer_id": offer["id"]})
	h.partnerRemoved()
	h.exec(`UPDATE offers SET ends_at = now() - interval '1 minute'`)
	sent := len(h.meta.Sent())
	h.reconnected("")
	for range 3 {
		h.pump(h.ctx(), 2)
		h.startDue()
	}
	c := h.campaign(token, id)
	if c["status"] != "cancelled" || c["end_reason"] != "ended_while_disconnected" || c["finished_at"] == nil || c["paused_reason"] != nil {
		t.Fatalf("campaign: %v", c)
	}
	if h.status(done) != "completed" || h.campaign(token, done)["end_reason"] != nil {
		t.Fatalf("a campaign that had sent everything: %v", h.campaign(token, done))
	}
	if len(h.meta.Sent()) != sent {
		t.Fatal("an ended campaign sent")
	}
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/recipients?class=never_sent&limit=100", token: token})
	h.expect(r, 200, "")
	if len(r.list()) != 6 {
		t.Fatalf("%d people on the not-sent list: %s", len(r.list()), r.raw)
	}
	if n := h.notices("campaign.not_resumed"); n != 1 || h.notices("campaign.resumed") != 0 {
		t.Fatalf("%d notifications", n)
	}
	// Integrations get the reason with the event they know.
	if n := h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'campaign.cancelled' AND payload::text LIKE '%"end_reason": "ended_while_disconnected"%'`); n != 1 {
		t.Fatalf("%d webhook events", n)
	}
}

// A template with its own deadline counts like an offer that ended.
func TestTemplateDeadlineWhileDisconnected(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.partlySent(token, 3, 1, nil)
	h.partnerRemoved()
	h.exec(`UPDATE campaigns SET template_params = jsonb_build_object('expiration_time_ms', $1::bigint) WHERE id = $2`, time.Now().Add(-time.Minute).UnixMilli(), id)
	h.reconnected("")
	h.pump(h.ctx(), 2)
	if c := h.campaign(token, id); c["status"] != "cancelled" || c["end_reason"] != "ended_while_disconnected" {
		t.Fatalf("campaign: %v", c)
	}
}

// Connected again during quiet hours: the campaign goes on when they end.
func TestResumeWaitsForQuietHours(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.partlySent(token, 6, 2, nil)
	h.partnerRemoved()
	h.quietNow(token)
	sent := len(h.meta.Sent())
	h.reconnected("")
	for range 3 {
		h.pump(h.ctx(), 2)
		h.startDue()
	}
	c := h.campaign(token, id)
	if c["status"] != "paused" || c["resume_at"] == nil || len(h.meta.Sent()) != sent || h.notices("campaign.resumed") != 0 {
		t.Fatalf("during quiet hours: %v", c)
	}
	h.exec(`UPDATE campaigns SET resume_at = now() - interval '1 second' WHERE id = $1`, id)
	h.quietEnds()
	if st := h.runCampaign(id, 20*time.Second); st != "completed" {
		t.Fatalf("campaign: %s", st)
	}
	h.eachGotOne(6)
	if n := h.notices("campaign.resumed"); n != 1 {
		t.Fatalf("%d notifications", n)
	}
}

// A dispatcher tick that read "disconnected" may store its pause just after
// the reconnect: the hook did not see it, the minute job does.
func TestSweepResumesLatePause(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.partlySent(token, 4, 1, nil)
	h.exec(`UPDATE campaigns SET status = 'paused', paused_reason = 'channel_disconnected', paused_at = now() WHERE id = $1`, id)
	h.exec(`UPDATE messages SET status = 'held' WHERE campaign_id = $1 AND status = 'pending'`, id)
	h.startDue()
	if st := h.runCampaign(id, 20*time.Second); st != "completed" {
		t.Fatalf("campaign: %s", st)
	}
	h.eachGotOne(4)
}

// The template is gone on the account the campaign would go on with: it
// stays paused for that reason and its owner is told.
func TestResumeWithoutTemplate(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	id := h.partlySent(token, 3, 1, nil)
	h.partnerRemoved()
	h.exec(`UPDATE message_templates SET status = 'PAUSED' WHERE name = 'order_update'`)
	h.meta.ChangeTemplate(testWABA, "order_update", "en", func(x *whatsapp.TemplateInfo) { x.Status = "PAUSED" })
	h.reconnected("")
	// The templates were read since, so the campaign does not wait for them.
	h.exec(`UPDATE whatsapp_accounts SET last_synced_at = now()`)
	for range 2 {
		h.pump(h.ctx(), 2)
		h.startDue()
	}
	h.wantPaused(token, id, "template_unavailable")
	if n := h.notices("campaign.not_resumed"); n != 1 {
		t.Fatalf("%d notifications", n)
	}
	// Once it can be sent, a person resumes it.
	h.exec(`UPDATE message_templates SET status = 'APPROVED' WHERE name = 'order_update'`)
	h.meta.ChangeTemplate(testWABA, "order_update", "en", func(x *whatsapp.TemplateInfo) { x.Status = "APPROVED" })
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token}), 200, "")
	if st := h.runCampaign(id, 20*time.Second); st != "completed" {
		t.Fatalf("campaign: %s", st)
	}
	h.eachGotOne(3)
}

// Meta never says whether the token works: an API message does not wait for
// ever. After a day it fails; a person's message goes on waiting.
func TestDoubtfulTokenFailsOldAPIMessages(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	key := h.apiKey(owner, "messages.send")
	api, person := h.queueTemplate(key, "+905550000001"), h.queueTemplate(owner, "+905550000002")
	h.meta.Outage("GET", "debug_token", 500, 1)
	h.meta.Outage("GET", "phone_numbers", 500, 1)
	refuse := func(id string) {
		h.meta.Script(whatsapptest.Behavior{ErrorCode: 190, HTTPStatus: 401})
		_ = h.deliver(id)
	}
	refuse(api)
	h.agoTokenError(2 * time.Minute)
	for _, id := range []string{api, person} {
		refuse(id) // the first one asks Meta, the second finds the question open
		if m := h.message(owner, id); m["status"] != "pending" {
			t.Fatalf("within a day: %v", m)
		}
	}
	h.exec(`UPDATE messages SET created_at = now() - interval '25 hours'`)
	for _, ask := range []bool{false, true} {
		if ask {
			h.agoTokenError(2 * time.Minute)
		}
		refuse(person)
		refuse(api)
		if m := h.message(owner, api); m["status"] != "failed" || m["error_code"] != "190" {
			t.Fatalf("after a day: %v", m)
		}
		if m := h.message(owner, person); m["status"] != "pending" {
			t.Fatalf("a person's message: %v", m)
		}
		api = h.queueTemplate(key, "+905550000003")
		h.exec(`UPDATE messages SET created_at = now() - interval '25 hours'`)
	}
	h.wantChannel(owner, "active", "")
}

// A campaign paused while its recipients are still being collected collects
// the rest when it is resumed, before it goes on sending.
func TestResumeFinishesCollecting(t *testing.T) {
	for _, stored := range []int{0, 4, 10} {
		t.Run(fmt.Sprint(stored), func(t *testing.T) {
			h := newHarness(t)
			token, _ := h.connect()
			h.svc.campaigns.TickInterval = 0
			const n = 10
			id := h.createCampaign(token, h.seedContacts(n, "+90566"), 100, nil)
			h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
			// The worker stored a page and was told to stop at the next.
			h.exec(`WITH page AS (SELECT id, phone_e164 FROM contacts WHERE phone_e164 LIKE '+90566%' ORDER BY id LIMIT $2),
				stored AS (INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state) SELECT $1, id, phone_e164, 'pending' FROM page)
				UPDATE campaigns SET materialize_cursor = (SELECT id FROM page ORDER BY id DESC LIMIT 1), total_recipients = $2 WHERE id = $1`, id, stored)
			h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/pause", token: token}), 200, "")
			h.drain()
			r := h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token})
			h.expect(r, 200, "")
			if r.data()["status"] != "preparing" {
				t.Fatalf("resumed as %v with %d of %d recipients", r.data()["status"], stored, n)
			}
			if st := h.runCampaign(id, time.Minute); st != "completed" {
				t.Fatalf("status %s", st)
			}
			h.want(n, `SELECT total_recipients FROM campaigns WHERE id = $1`, id)
			h.assertExactlyOnce(id, n)
		})
	}
}
