//go:build integration

package app

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
)

// People imported from a phone do not count towards the plan's contacts
// until they are written to: no path may write to them for free.

// seedQuota tags counted and imported (uncounted) contacts, counted first.
func (h *harness) seedQuota(counted, imported int) string {
	h.t.Helper()
	tag := h.seedTagged(counted+imported, "+90577", "karma")
	h.exec(`UPDATE contacts SET counted = false WHERE id IN (SELECT id FROM contacts ORDER BY id DESC LIMIT $1)`, imported)
	h.exec(`DELETE FROM contact_quota_periods`)
	return tag
}

// occupyPool takes all connections but left; the returned func gives them
// back.
func (h *harness) occupyPool(left int) func() {
	h.t.Helper()
	var held []*pgxpool.Conn
	for range int(h.pool.Config().MaxConns) - left {
		c, err := h.pool.Acquire(h.ctx())
		if err != nil {
			h.t.Fatal(err)
		}
		held = append(held, c)
	}
	return func() {
		for _, c := range held {
			c.Release()
		}
	}
}

func (h *harness) preflight(token, tag string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/campaigns/preflight", token: token, body: map[string]any{
		"audience": map[string]any{"tag_id": tag}, "template_name": "order_update", "template_language": "en"}})
	h.expect(r, 200, "")
	return r.data()
}

func TestCampaignOverTheContactLimitIsRefused(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	tag := h.seedQuota(2, 3)
	h.setPlan(h.tenantID, "starter", `{"contacts": 4}`)
	p := h.preflight(token, tag)
	if p["new_contacts"] != float64(3) || p["contacts_used"] != float64(2) || p["contact_limit"] != float64(4) {
		t.Fatalf("preflight: %v", p)
	}
	id := h.createCampaign(token, tag, 50, nil)
	start := call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}
	r := h.do(start)
	limitErr(t, r, "contacts", "4", "2")
	var added any
	for _, d := range r.body["error"].(map[string]any)["details"].([]any) {
		if m := d.(map[string]any); m["field"] == "new_contacts" {
			added = m["message"]
		}
	}
	if added != "3" {
		t.Fatalf("the error does not say how many are new: %s", r.raw)
	}
	// One of them may not be written to: the rest fits.
	h.exec(`UPDATE contacts SET service_consent = 'opted_out', marketing_consent = 'opted_out' WHERE id = (SELECT id FROM contacts WHERE NOT counted LIMIT 1)`)
	h.expect(h.do(start), 200, "")
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(4, `SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'`, id)
	if n, err := h.countedContacts(); err != nil || n != 4 {
		t.Fatalf("counted: %d %v", n, err)
	}
	// Those who count already are free.
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + h.createCampaign(token, tag, 50, nil) + "/start", token: token}), 200, "")
}

// Somebody else took the room after the start: nobody beyond the limit is
// written to, and the campaign says why it waits.
func TestCampaignStopsAtTheContactLimit(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	tag := h.seedQuota(2, 3)
	h.setPlan(h.tenantID, "starter", `{"contacts": 5}`)
	id := h.createCampaign(token, tag, 50, nil)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	h.inbound(testCustomer, "wamid.other", "Merhaba", time.Now())
	paused := func() bool {
		return h.count(`SELECT count(*) FROM campaigns WHERE id = $1 AND status = 'paused' AND paused_reason = 'contact_limit'`, id) == 1
	}
	for i := 0; i < 200 && !paused(); i++ {
		h.pump(h.ctx(), 8)
		time.Sleep(10 * time.Millisecond)
	}
	if !paused() {
		t.Fatalf("not paused: %s", h.str(`SELECT status || ' ' || coalesce(paused_reason, '') FROM campaigns WHERE id = $1`, id))
	}
	h.want(4, `SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'`, id)
	h.want(1, `SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'pending'`, id)
	if n, err := h.countedContacts(); err != nil || n != 5 {
		t.Fatalf("counted: %d %v", n, err)
	}
	h.want(1, `SELECT count(*) FROM plan_limit_notices WHERE resource = 'contacts' AND level = 'reached'`)
	resume := call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token}
	limitErr(t, h.do(resume), "contacts", "5", "5")
	h.setPlan(h.tenantID, "starter", `{"contacts": 6}`)
	h.expect(h.do(resume), 200, "")
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.want(5, `SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'`, id)
}

// At the limit a campaign still writes to everybody who counts already,
// wherever they stand in the list, and can be resumed while there are any.
func TestNewContactsDoNotBlockTheOthers(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.svc.campaigns.TickInterval = 0
	tag := h.seedTagged(1200, "+90578", "sira")
	h.exec(`UPDATE contacts SET counted = false WHERE id IN (SELECT id FROM contacts ORDER BY id LIMIT 1100)`)
	h.exec(`DELETE FROM contact_quota_periods`)
	h.setPlan(h.tenantID, "starter", `{"contacts": 5000}`)
	id := h.createCampaign(token, tag, 50, nil)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	h.setPlan(h.tenantID, "starter", `{"contacts": 100}`)
	resume := call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token}
	// Paused for the limit, with people left who count: it may go on.
	for i := 0; i < 200 && h.count(`SELECT count(*) FROM campaigns WHERE id = $1 AND status = 'running'`, id) == 0; i++ {
		h.pump(h.ctx(), 8)
	}
	h.exec(`UPDATE campaigns SET status = 'paused', paused_reason = 'contact_limit' WHERE id = $1`, id)
	h.expect(h.do(resume), 200, "")
	paused := func() bool {
		return h.count(`SELECT count(*) FROM campaigns WHERE id = $1 AND status = 'paused' AND paused_reason = 'contact_limit'`, id) == 1
	}
	// Without room nobody new is looked at while others are left: those go
	// out even while somebody else holds the contacts' lock.
	lock, err := h.pool.Begin(h.ctx())
	if err != nil {
		t.Fatal(err)
	}
	if err := dbQueries(h).WithTx(lock).LockTenantPlanCounter(h.ctx(), "contacts"); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(h.ctx(), 10*time.Second)
	for i := 0; i < 100 && ctx.Err() == nil && h.count(`SELECT count(*) FROM messages WHERE campaign_id = $1`, id) == 0; i++ {
		h.pump(ctx, 8)
	}
	cancel()
	h.want(50, `SELECT count(*) FROM messages WHERE campaign_id = $1`, id)
	_ = lock.Rollback(h.ctx())
	for i := 0; i < 3000 && !paused(); i++ {
		h.pump(h.ctx(), 64)
		time.Sleep(5 * time.Millisecond)
	}
	if !paused() {
		t.Fatal("not paused")
	}
	h.want(100, `SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'`, id)
	h.want(1100, `SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'pending'`, id)
	limitErr(t, h.do(resume), "contacts", "100", "100")
	// A message that waits for another try is somebody to go on for: it
	// resumes, and does not pause again while that is so.
	h.exec(`UPDATE messages SET status = 'deferred', next_attempt_at = now() + interval '1 day' WHERE id = (SELECT id FROM messages WHERE campaign_id = $1 LIMIT 1)`, id)
	h.expect(h.do(resume), 200, "")
	for range 5 {
		h.pump(h.ctx(), 64)
	}
	h.want(1, `SELECT count(*) FROM campaigns WHERE id = $1 AND status = 'running'`, id)
}

// The start reads the audience with the connection it has, and not at all
// when nobody was imported.
func TestCampaignStartNeedsOneConnection(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	tag := h.seedQuota(2, 1)
	h.setPlan(h.tenantID, "starter", `{"contacts": 10}`)
	id := h.createCampaign(token, tag, 50, nil)
	conns := h.occupyPool(1)
	defer conns()
	ctx, cancel := context.WithTimeout(h.ctx(), 10*time.Second)
	defer cancel()
	if _, err := h.svc.campaigns.Start(ctx, uuid.MustParse(id), campaigns.StartOptions{}, nil); err != nil {
		t.Fatal(err)
	}
}

// Looked up with every automatic answer and every campaign start.
func TestLookupIndexes(t *testing.T) {
	h := newHarness(t)
	h.want(2, `SELECT count(*) FROM pg_indexes WHERE indexname IN ('automation_sends_message_idx', 'contacts_uncounted_idx')`)
}

// A list that names a person imported from a phone adds them like anybody
// else: it needs room, and they count from then on.
func TestCSVImportCountsImportedPeople(t *testing.T) {
	h := newHarness(t)
	token, _ := h.setupOwner()
	h.exec(`INSERT INTO contacts (phone_e164, counted) VALUES ('+905552000001', false), ('+905552000002', false), ('+905552000003', true)`)
	h.setPlan(h.tenantID, "starter", `{"contacts": 2}`)
	run := func(policy string) map[string]any {
		t.Helper()
		code, raw, _ := h.uploadAt("", token, "POST", "/api/v1/contact-imports?filename=x.csv", "text/csv", []byte("phone,name\n+905552000001,Ali\n+905552000002,Veli\n+905552000003,Can\n"))
		if code != 201 {
			t.Fatalf("upload: %d %s", code, raw)
		}
		var up resp
		_ = jsonUnmarshal(raw, &up.body)
		id := up.data()["id"].(string)
		h.expect(h.do(call{method: "POST", path: "/api/v1/contact-imports/" + id + "/start", token: token,
			body: map[string]any{"mapping": map[string]string{"phone": "phone", "name": "name"}, "duplicate_policy": policy}}), 202, "")
		if err := h.svc.contacts.Run(h.ctx(), uuid.MustParse(id)); err != nil {
			t.Fatal(err)
		}
		return h.do(call{method: "GET", path: "/api/v1/contact-imports/" + id, token: token}).data()
	}
	if d := run("skip"); d["skipped_count"] != float64(3) || d["failed_count"] != float64(0) {
		t.Fatalf("skip: %v", d)
	}
	h.want(1, `SELECT count(*) FROM contacts WHERE counted`)
	if d := run("update"); d["updated_count"] != float64(2) || d["failed_count"] != float64(1) {
		t.Fatalf("update: %v", d)
	}
	h.want(2, `SELECT count(*) FROM contacts WHERE counted`)
	if n, err := h.countedContacts(); err != nil || n != 2 {
		t.Fatalf("counted: %d %v", n, err)
	}
}

// The check does not depend on a phone number.
func TestPhonelessImportedContactAtTheLimit(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.setPlan(h.tenantID, "starter", `{"contacts": 2}`)
	c := h.userIDContact("TR.q1", "", "wamid.q1")
	h.inbound(testCustomer, "wamid.q2", "Merhaba", time.Now())
	h.exec(`UPDATE contacts SET counted = false, last_inbound_at = now() - interval '2 days' WHERE id = $1`, c)
	h.exec(`DELETE FROM contact_quota_periods`)
	h.expect(h.replyTo(token, c, textBody("Merhaba")), 202, "") // the second of two
	h.want(2, `SELECT count(*) FROM contacts WHERE counted`)
	h.exec(`UPDATE contacts SET counted = false WHERE id = $1`, c)
	h.exec(`DELETE FROM contact_quota_periods`)
	h.setPlan(h.tenantID, "starter", `{"contacts": 1}`)
	limitErr(t, h.replyTo(token, c, textBody("Merhaba")), "contacts", "1", "1")
}
