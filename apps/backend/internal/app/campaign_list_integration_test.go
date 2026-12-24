//go:build integration

package app

import (
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// The panel's list puts what is going on first and then the newest activity,
// page by page; the default order stays the creation order.
func TestCampaignListByActivity(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_UNLIMITED")
	tag := h.seedTagged(1, "+90561", "one")
	audience := map[string]any{"audience": map[string]any{"tag_id": tag}}
	oldFinishedLate, draft, running, finishedEarly := h.newCampaign(token, audience), h.newCampaign(token, audience),
		h.newCampaign(token, audience), h.newCampaign(token, audience)
	set := func(id, sql string) {
		t.Helper()
		if _, err := h.pool.Exec(h.ctx(), "UPDATE campaigns SET "+sql+" WHERE id = $1", id); err != nil {
			t.Fatal(err)
		}
	}
	set(oldFinishedLate, "status = 'completed', created_at = now() - interval '9 days', started_at = now() - interval '2 days', finished_at = now() - interval '1 day'")
	set(draft, "created_at = now() - interval '3 days'")
	set(running, "status = 'paused', created_at = now() - interval '8 days', started_at = now() - interval '8 days'")
	set(finishedEarly, "status = 'completed', created_at = now() - interval '6 days', started_at = now() - interval '6 days', finished_at = now() - interval '5 days'")

	page := func(query string) (ids []string) {
		t.Helper()
		cursor := ""
		for range 10 {
			r := h.do(call{method: "GET", path: "/api/v1/campaigns?limit=1" + query + cursor, token: token})
			h.expect(r, 200, "")
			for _, c := range r.list() {
				m := c.(map[string]any)
				ids = append(ids, m["id"].(string))
				if _, ok := m["counts"].(map[string]any)["a_delivered"]; !ok {
					t.Fatalf("no analytics counters in the list: %v", m["counts"])
				}
			}
			next, _ := r.body["meta"].(map[string]any)["next_cursor"].(string)
			if next == "" {
				return ids
			}
			cursor = "&cursor=" + next
		}
		return ids
	}
	if got, want := page("&sort=activity"), []string{running, oldFinishedLate, draft, finishedEarly}; !slices.Equal(got, want) {
		t.Fatalf("by activity: %v, want %v", got, want)
	}
	if got, want := page(""), []string{finishedEarly, running, draft, oldFinishedLate}; !slices.Equal(got, want) {
		t.Fatalf("by creation: %v, want %v", got, want)
	}
}

// A scheduled campaign goes back to draft, keeps its content and can be
// scheduled again; any other status is refused.
func TestCampaignUnschedule(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_UNLIMITED")
	tag := h.seedTagged(2, "+90561", "two")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	path := "/api/v1/campaigns/" + id
	h.expect(h.do(call{method: "POST", path: path + "/unschedule", token: token}), 409, "INVALID_TRANSITION")
	at := map[string]any{"scheduled_at": time.Now().Add(48 * time.Hour).UTC().Format(time.RFC3339)}
	h.expect(h.do(call{method: "POST", path: path + "/start", token: token, body: at}), 200, "")
	r := h.do(call{method: "POST", path: path + "/unschedule", token: token})
	h.expect(r, 200, "")
	if c := r.data(); c["status"] != "draft" || c["scheduled_at"] != nil {
		t.Fatalf("back to draft: %v", c)
	}
	h.expect(h.do(call{method: "POST", path: path + "/start", token: token, body: at}), 200, "")
	r = h.do(call{method: "GET", path: path + "/events", token: token})
	h.expect(r, 200, "")
	seen := false
	for _, e := range r.list() {
		m := e.(map[string]any)
		if m["kind"] == "unscheduled" {
			seen = true
			if name, _ := m["actor_name"].(string); name == "" {
				t.Fatalf("event without the person's name: %v", m)
			}
		}
	}
	if !seen {
		t.Fatalf("no unscheduled event: %v", r.list())
	}
}

// The failure reasons add up to the failed counter, most frequent first.
func TestCampaignFailures(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_UNLIMITED")
	tag := h.seedTagged(6, "+90561", "six")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	if _, err := h.pool.Exec(h.ctx(), `
		INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state, msg_status, error_code, failure_class)
		SELECT $1, c.id, c.phone_e164, 'queued', CASE WHEN n = 6 THEN 'read' ELSE 'failed' END,
			CASE WHEN n <= 3 THEN '131049' WHEN n <= 5 THEN '131026' END,
			CASE WHEN n <= 3 THEN 'ecosystem_limit' WHEN n <= 5 THEN 'undeliverable' END
		FROM (SELECT c.*, row_number() OVER (ORDER BY c.id) AS n FROM contacts c) c WHERE n <= 6`, id); err != nil {
		t.Fatal(err)
	}
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/failures", token: token})
	h.expect(r, 200, "")
	got := r.list()
	if len(got) != 2 {
		t.Fatalf("reasons: %v", got)
	}
	a, b := got[0].(map[string]any), got[1].(map[string]any)
	if a["code"] != "131049" || a["count"] != float64(3) || a["class"] != "ecosystem_limit" || b["code"] != "131026" || b["count"] != float64(2) {
		t.Fatalf("reasons: %v", got)
	}
	c := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id, token: token}).data()
	if n := c["counts"].(map[string]any)["a_failed"]; n != float64(5) {
		t.Fatalf("a_failed = %v, want the sum of the reasons", n)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/campaigns/" + uuid.NewString() + "/failures", token: token}), 404, "")
}

// Slow campaigns are measured over a minute: three messages a minute are a
// rate of 0.05, not 0 whenever two quiet seconds pass.
func TestCampaignSlowRateIsMeasured(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_UNLIMITED")
	tag := h.seedTagged(1, "+90561", "one")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	q := db.New(h.pool)
	window := func(age string, queued int) db.RecordDispatchRow {
		t.Helper()
		if _, err := h.pool.Exec(h.ctx(), "UPDATE campaigns SET send_rate = NULL, rate_window_start = now() - $2::interval, rate_window_queued = $3 WHERE id = $1",
			id, age, queued); err != nil {
			t.Fatal(err)
		}
		row, err := q.RecordDispatch(h.ctx(), db.RecordDispatchParams{ID: uuid.MustParse(id)})
		if err != nil {
			t.Fatal(err)
		}
		return row
	}
	if r := window("5 seconds", 1); r.SendRate != nil {
		t.Fatalf("one message in 5 s already gives a rate: %v", *r.SendRate)
	}
	if r := window("60 seconds", 3); r.SendRate == nil || *r.SendRate < 0.045 || *r.SendRate > 0.0501 {
		t.Fatalf("three messages a minute: %v", r.SendRate)
	}
	if r := window("2 seconds", 40); r.SendRate == nil || *r.SendRate < 15 {
		t.Fatalf("a fast campaign is measured every two seconds: %v", r.SendRate)
	}
}
