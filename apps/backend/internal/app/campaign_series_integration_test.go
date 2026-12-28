//go:build integration

package app

import (
	"fmt"
	"net/url"
	"reflect"
	"testing"
	"time"
)

// seedSeries records a finished campaign with one recipient per row of
// events: sent, delivered, read, replied, failed (nil: did not happen).
func (h *harness) seedSeries(token string, events [][5]any) string {
	h.t.Helper()
	h.svc.campaigns.TickInterval = 0
	tag := h.seedTagged(len(events), "+90571", "series")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	for i, e := range events {
		status := "read"
		if e[4] != nil {
			status = "failed"
		}
		if _, err := h.pool.Exec(h.ctx(), `INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state, msg_status, attempted_at,
				sent_at, delivered_at, read_at, replied_at, failed_at)
			SELECT $1, c.id, c.phone_e164, 'queued', $3, coalesce($4::timestamptz, $8::timestamptz), $4, $5, $6, $7, $8 FROM contacts c WHERE c.phone_e164 = $2`,
			id, fmt.Sprintf("+90571%08d", i+1), status, e[0], e[1], e[2], e[3], e[4]); err != nil {
			h.t.Fatal(err)
		}
	}
	if _, err := h.pool.Exec(h.ctx(), "UPDATE campaigns SET status = 'completed' WHERE id = $1", id); err != nil {
		h.t.Fatal(err)
	}
	return id
}

func (h *harness) analytics(token, id string, q url.Values) resp {
	h.t.Helper()
	return h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/analytics?" + q.Encode(), token: token})
}

func (h *harness) series(token, id string, kv ...string) map[string]any {
	h.t.Helper()
	q := url.Values{}
	for i := 0; i < len(kv); i += 2 {
		q.Set(kv[i], kv[i+1])
	}
	r := h.analytics(token, id, q)
	h.expect(r, 200, "")
	return r.data()["series"].(map[string]any)
}

var seriesKeys = []string{"sent", "delivered", "read", "replied", "failed"}

// seriesSum adds the points up.
func seriesSum(s map[string]any) map[string]any {
	out := map[string]any{}
	for _, k := range seriesKeys {
		n := 0.0
		for _, p := range s["points"].([]any) {
			n += p.(map[string]any)[k].(float64)
		}
		out[k] = n
	}
	return out
}

func TestCampaignSeries(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: token, body: map[string]any{"default_timezone": "Asia/Kathmandu"}}), 200, "")
	// 10:07:31 on a clock at +05:45.
	start := time.Date(2026, 5, 5, 4, 22, 31, 0, time.UTC)
	at := func(d time.Duration) time.Time { return start.Add(d) }
	var events [][5]any
	for i := range 20 {
		s := at(time.Duration(i) * 10 * time.Second)
		events = append(events, [5]any{s, s.Add(4 * time.Second), nil, nil, nil})
	}
	events[0][2], events[0][3] = at(3*time.Minute), at(26*time.Hour)
	events[1][2] = at(50 * time.Minute)
	events[2][2] = at(5 * time.Hour)
	events[3] = [5]any{at(30 * time.Second), nil, nil, nil, at(40 * time.Second)} // failed after it was sent
	events[4] = [5]any{nil, nil, nil, nil, at(41 * time.Second)}                  // never sent
	id := h.seedSeries(token, events)
	// A failed message whose recipient is sent to again has not failed.
	if _, err := h.pool.Exec(h.ctx(), `UPDATE campaign_recipients SET state = 'retry', failed_at = $2, msg_status = 'failed'
		WHERE campaign_id = $1 AND phone_e164 = '+9057100000006'`, id, at(time.Minute)); err != nil {
		t.Fatal(err)
	}

	// Clients that do not ask see the answer they know.
	plain := h.analytics(token, id, nil)
	h.expect(plain, 200, "")
	if _, ok := plain.data()["series"]; ok {
		t.Fatal("series without asking for it")
	}
	counts := plain.data()["counts"].(map[string]any)
	want := map[string]any{"sent": counts["a_sent"], "delivered": counts["a_delivered"], "read": counts["a_read"], "replied": counts["a_replied"], "failed": counts["a_failed"]}
	if want["sent"] != 19.0 || want["failed"] != 2.0 {
		t.Fatalf("counters %v", counts)
	}
	// The hourly field: full UTC hours, quiet ones left out, as before.
	hourly := fmt.Sprint(plain.data()["hourly"])
	if want := "[map[delivered:18 failed:3 hour:2026-05-05T04:00:00Z read:1 replied:0 sent:19] map[delivered:0 failed:0 hour:2026-05-05T05:00:00Z read:1 replied:0 sent:0]" +
		" map[delivered:0 failed:0 hour:2026-05-05T09:00:00Z read:1 replied:0 sent:0] map[delivered:0 failed:0 hour:2026-05-06T06:00:00Z read:0 replied:1 sent:0]]"; hourly != want {
		t.Fatalf("hourly %s\nwant   %s", hourly, want)
	}

	for asked, exp := range map[string]struct {
		used   string
		points int
	}{"auto": {"30m", 53}, "1m": {"5m", 313}, "5m": {"5m", 313}, "10m": {"10m", 157}, "30m": {"30m", 53}, "1h": {"1h", 27}, "1d": {"1d", 2}} {
		r := h.analytics(token, id, url.Values{"interval": {asked}})
		h.expect(r, 200, "")
		if got := fmt.Sprint(r.data()["hourly"]); got != hourly {
			t.Errorf("%s changed the hourly field: %s", asked, got)
		}
		s := r.data()["series"].(map[string]any)
		pts := s["points"].([]any)
		if s["interval"] != exp.used || len(pts) != exp.points || s["timezone"] != "Asia/Kathmandu" {
			t.Errorf("%s: %v with %d points in %v", asked, s["interval"], len(pts), s["timezone"])
		}
		if got := seriesSum(s); !reflect.DeepEqual(got, want) || !reflect.DeepEqual(s["total"], want) {
			t.Errorf("%s adds up to %v (total %v), the counters say %v", asked, got, s["total"], want)
		}
	}
	// Quarter-hour zone: the buckets start on the local half hour and hour.
	if s := h.series(token, id, "interval", "1h"); s["from"] != "2026-05-05T04:15:00Z" || s["to"] != "2026-05-06T07:15:00Z" {
		t.Errorf("hours from %v to %v", s["from"], s["to"])
	}
	if s := h.series(token, id, "interval", "1d"); s["from"] != "2026-05-04T18:15:00Z" {
		t.Errorf("days from %v", s["from"])
	}

	// The first hour, minute by minute, with the empty minutes.
	s := h.series(token, id, "range", "first_hour")
	pts := s["points"].([]any)
	if s["interval"] != "1m" || len(pts) != 61 || s["from"] != "2026-05-05T04:22:00Z" {
		t.Fatalf("first hour: %v, %d points from %v", s["interval"], len(pts), s["from"])
	}
	if p := pts[10].(map[string]any); p["at"] != "2026-05-05T04:32:00Z" || p["sent"] != 0.0 || p["read"] != 0.0 {
		t.Errorf("the empty minute %v", p)
	}
	if got := seriesSum(s); got["sent"] != 19.0 || got["read"] != 2.0 || got["replied"] != 0.0 {
		t.Errorf("first hour adds up to %v", got)
	}
	if s := h.series(token, id, "interval", "auto", "range", "first_day"); s["interval"] != "30m" || seriesSum(s)["read"] != 3.0 {
		t.Errorf("first day: %v %v", s["interval"], seriesSum(s))
	}
	// A bound belongs to the bucket it starts; what came earlier is before.
	s = h.series(token, id, "interval", "1m", "range", "custom", "from", at(29*time.Second+time.Minute).Format(time.RFC3339), "to", at(3*time.Minute+29*time.Second).Format(time.RFC3339))
	if s["from"] != "2026-05-05T04:24:00Z" || s["to"] != "2026-05-05T04:26:00Z" || len(s["points"].([]any)) != 2 {
		t.Errorf("custom from %v to %v", s["from"], s["to"])
	}
	sum, before := seriesSum(s), s["before"].(map[string]any)
	if before["sent"] != 8.0 || sum["sent"] != 11.0 || sum["read"] != 1.0 || before["failed"] != 2.0 {
		t.Errorf("custom: before %v, sum %v", before, sum)
	}

	for _, q := range []url.Values{
		{"interval": {"2m"}},
		{"range": {"custom"}},
		{"range": {"custom"}, "from": {"2026-05-06T00:00:00Z"}, "to": {"2026-05-05T00:00:00Z"}},
		{"range": {"custom"}, "from": {"2020-01-01T00:00:00Z"}, "to": {"2026-05-05T00:00:00Z"}},
		{"from": {"2026-05-05T00:00:00Z"}},
	} {
		if r := h.analytics(token, id, q); r.status != 422 && r.status != 400 {
			t.Errorf("%v: status %d", q, r.status)
		}
	}

	// Without activity: no points, no times.
	empty := h.newCampaign(token, map[string]any{"audience": map[string]any{"all": true}})
	if s := h.series(token, empty, "interval", "auto"); len(s["points"].([]any)) != 0 || s["from"] != nil || s["first_at"] != nil {
		t.Errorf("empty campaign: %v", s)
	}
	// A campaign that is sending runs up to now.
	if _, err := h.pool.Exec(h.ctx(), `UPDATE campaign_recipients SET sent_at = now() - interval '20 minutes', delivered_at = NULL, read_at = NULL, replied_at = NULL,
		failed_at = NULL, msg_status = 'sent', state = 'queued' WHERE campaign_id = $1`, id); err != nil {
		t.Fatal(err)
	}
	if _, err := h.pool.Exec(h.ctx(), "UPDATE campaigns SET status = 'running' WHERE id = $1", id); err != nil {
		t.Fatal(err)
	}
	if s := h.series(token, id, "interval", "auto"); s["interval"] != "1m" || len(s["points"].([]any)) < 21 {
		t.Errorf("running: %v with %d points", s["interval"], len(s["points"].([]any)))
	}

	// Another workspace cannot read it.
	other := h.tenant("other-series")
	otherToken := other.ownerSession("other-series@messora.test", "Other")
	other.expect(other.analytics(otherToken, id, url.Values{"interval": {"1m"}}), 404, "")
}

func TestCampaignSeriesOverAClockChange(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: token, body: map[string]any{"default_timezone": "Europe/Berlin"}}), 200, "")
	// 25 October 2026: 02:30 comes twice in Berlin, at 00:30Z and 01:30Z.
	first, second := time.Date(2026, 10, 25, 0, 30, 0, 0, time.UTC), time.Date(2026, 10, 25, 1, 30, 0, 0, time.UTC)
	id := h.seedSeries(token, [][5]any{{first, first, nil, nil, nil}, {second, second, second, nil, nil}, {first.Add(23 * time.Hour), nil, nil, nil, nil}})
	s := h.series(token, id, "interval", "1h")
	pts := s["points"].([]any)
	for i, sent := range []float64{1, 1, 0} {
		if p := pts[i].(map[string]any); p["at"] != fmt.Sprintf("2026-10-25T%02d:00:00Z", i) || p["sent"] != sent {
			t.Errorf("point %d: %v", i, p)
		}
	}
	// The last event is on the 26th: 00:30 local after a day of 25 hours.
	s = h.series(token, id, "interval", "1d")
	pts = s["points"].([]any)
	if len(pts) != 2 || pts[0].(map[string]any)["at"] != "2026-10-24T22:00:00Z" || pts[1].(map[string]any)["at"] != "2026-10-25T23:00:00Z" ||
		pts[0].(map[string]any)["sent"] != 2.0 {
		t.Errorf("days %v", pts)
	}
}
