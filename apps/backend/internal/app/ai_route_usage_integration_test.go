//go:build integration

package app

import (
	"context"
	"net/url"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

func TestUsageGroupByDepartment(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	sales := h.createDepartment(owner, "Satış", "sales")
	for _, row := range []struct {
		purpose, outcome string
		dept             any
	}{{"route", "matched", sales}, {"route", "unsure", nil}, {"route", "unsure", nil}, {"reply", "", nil}} {
		var outcome any
		if row.outcome != "" {
			outcome = row.outcome
		}
		if _, err := h.pool.Exec(h.ctx(), `INSERT INTO ai_usage (provider_kind, model, purpose, latency_ms, status, department_id, route_outcome)
			VALUES ('', '', $1, 10, 'ok', $2, $3)`, row.purpose, row.dept, outcome); err != nil {
			t.Fatal(err)
		}
	}
	q := url.Values{"from": {time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)}, "to": {time.Now().Add(time.Hour).UTC().Format(time.RFC3339)},
		"group_by": {"department"}, "purpose": {"route"}}
	r := h.do(call{method: "GET", path: "/api/v1/ai/usage/summary?" + q.Encode(), token: owner})
	h.expect(r, 200, "")
	tot := r.data()["totals"].(map[string]any)
	if tot["requests"] != float64(3) || tot["unsure_count"] != float64(2) {
		t.Fatalf("totals: %s", r.raw)
	}
	labels := map[string]string{}
	for _, g := range r.data()["groups"].([]any) {
		m := g.(map[string]any)
		labels[m["key"].(string)] = m["label"].(string)
	}
	if labels[sales] != "Satış" || labels[""] != "no_department" || len(labels) != 2 {
		t.Fatalf("groups: %s", r.raw)
	}
	q.Set("purpose", "nope")
	h.expect(h.do(call{method: "GET", path: "/api/v1/ai/usage/summary?" + q.Encode(), token: owner}), 422, "VALIDATION_ERROR")
}

func TestAccessLostNotifiesOnce(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	h.svc.ai.SetAccessNotifier(func(ctx context.Context, tx pgx.Tx, _ string) error {
		return notify.Send(ctx, tx, notify.Event{Kind: notify.AIAccessLost, Permission: "ai.manage", Link: "/settings/ai", GroupKey: "ai_access"})
	})
	st, err := h.svc.ai.Access(h.ctx())
	if err != nil || !st.OK {
		t.Fatalf("access: %+v, %v", st, err)
	}
	r := h.do(call{method: "PUT", path: "/api/v1/ai/settings", token: env.owner, body: map[string]any{"enabled": false, "default_provider_id": env.providerID, "default_model": "fake-small",
		"disclosure": map[string]any{"tr": "x", "en": "x"}, "data_sharing_notice": map[string]any{"tr": "", "en": ""}}})
	h.expect(r, 200, "")
	for range 2 {
		if st, err = h.svc.ai.Access(h.ctx()); err != nil || st.OK || st.Reason != ai.AccessAIOff {
			t.Fatalf("lost: %+v, %v", st, err)
		}
	}
	if n := h.count(`SELECT count(*) FROM audit_logs WHERE action = 'ai.access_lost'`); n != 1 {
		t.Fatalf("audit: %d", n)
	}
	if n := h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload->>'kind' = 'ai.access_lost'`); n != 1 {
		t.Fatalf("notifications: %d", n)
	}
}
