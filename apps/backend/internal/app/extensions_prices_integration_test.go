//go:build integration

package app

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// The admin's price and trial length of an extension (spec §5.3–5.5): a
// subscription without a monthly price is refused, a valid price is
// stored and listed, the trial length changes alone, a free extension
// takes no trial.
func TestPlatformExtensionPrices(t *testing.T) {
	h := newHarness(t)
	patch := func(body map[string]any) resp {
		return h.adminDo(call{method: "PATCH", path: "/extensions/public-api", body: body})
	}
	r := patch(map[string]any{"pricing": map[string]any{"model": "subscription"}})
	h.expect(r, 422, "VALIDATION_ERROR")
	if f := fieldOf(r); f != "pricing.price_month_cents" {
		t.Errorf("field %q", f)
	}
	r = patch(map[string]any{"pricing": map[string]any{"model": "subscription", "price_month_cents": 1500}, "trial_days": 14})
	h.expect(r, 200, "")
	pr := r.data()["pricing"].(map[string]any)
	if pr["model"] != "subscription" || pr["price_month_cents"] != float64(1500) || pr["price_year_cents"] != nil || r.data()["trial_days"] != float64(14) {
		t.Fatalf("stored: %v trial %v", pr, r.data()["trial_days"])
	}
	// The trial alone keeps the price.
	r = patch(map[string]any{"trial_days": 30})
	h.expect(r, 200, "")
	if pr := r.data()["pricing"].(map[string]any); pr["price_month_cents"] != float64(1500) || r.data()["trial_days"] != float64(30) {
		t.Fatalf("after trial: %v %v", pr, r.data()["trial_days"])
	}
	h.expect(patch(map[string]any{"trial_days": 61}), 422, "VALIDATION_ERROR")
	h.expect(patch(map[string]any{"pricing": map[string]any{"model": "free"}}), 422, "VALIDATION_ERROR")
	h.expect(patch(map[string]any{"pricing": map[string]any{"model": "one_time", "price_once_cents": 4900}, "trial_days": 0}), 200, "")

	list := h.adminDo(call{method: "GET", path: "/extensions"})
	h.expect(list, 200, "")
	for _, raw := range list.list() {
		e := raw.(map[string]any)
		pr := e["pricing"].(map[string]any)
		switch e["key"] {
		case "public-api":
			if pr["model"] != "one_time" || pr["price_once_cents"] != float64(4900) || e["trial_days"] != float64(0) {
				t.Errorf("public-api listed: %v %v", pr, e["trial_days"])
			}
		case "webhooks":
			if pr["model"] != "free" || e["trial_days"] != float64(0) {
				t.Errorf("webhooks listed: %v", pr)
			}
		}
	}
}

// fieldOf is the field of a 422's first detail.
func fieldOf(r resp) string {
	e, _ := r.body["error"].(map[string]any)
	list, _ := e["details"].([]any)
	if len(list) == 0 {
		return ""
	}
	d, _ := list[0].(map[string]any)
	f, _ := d["field"].(string)
	return f
}

// The matrix editor: a sub-extension is never included where its main is
// hidden; an unknown plan is 404, an unknown extension 422. Taking an
// installed extension out of the plan (included → purchasable) gives the
// company a grace right until its period ends, so it stays active; the
// plan cache is dropped at once (InvalidateAll).
func TestPlatformMatrixEdit(t *testing.T) {
	m := newMarketCase(t)
	h := m.h
	ctx := context.Background()
	edit := func(plan string, rules map[string]any) resp {
		return h.adminDo(call{method: "PATCH", path: "/plans/" + plan + "/extensions", body: map[string]any{"rules": rules}})
	}
	m.rule("growth", "mcp", "included")
	m.rule("growth", "mcp-inbox", "included")

	r := edit("growth", map[string]any{"mcp": "hidden"})
	h.expect(r, 422, "VALIDATION_ERROR")
	if f := fieldOf(r); !strings.HasPrefix(f, "rules.") || f == "rules.mcp" {
		t.Errorf("field %q", f)
	}
	h.expect(edit("growth", map[string]any{"mcp": "purchasable", "mcp-inbox": "hidden", "no-such-ext": "included"}), 422, "VALIDATION_ERROR")
	h.expect(edit("no-such-plan", map[string]any{"mcp": "included"}), 404, "NOT_FOUND")
	h.expect(edit("growth", map[string]any{"mcp": "sold"}), 422, "")
	if n := h.ownerCount(`SELECT count(*) FROM extension_plan_rules WHERE plan_key = 'growth' AND extension_key = 'mcp' AND state = 'included'`); n != 1 {
		t.Fatal("a refused edit changed the matrix")
	}

	// The company pays a period that ends in ten days and has webhooks
	// installed and active.
	installBuiltins(t, h.owner, h.tenantID)
	m.rule("growth", "webhooks", "included")
	periodEnd := time.Now().Add(10 * 24 * time.Hour).UTC().Truncate(time.Microsecond)
	h.ownerExec(`INSERT INTO subscriptions (tenant_id, code, period_start, period_end) VALUES ($1, 'G7RC', $2, $3)
		ON CONFLICT (tenant_id) DO UPDATE SET period_start = EXCLUDED.period_start, period_end = EXCLUDED.period_end`,
		h.tenantID, periodEnd.Add(-20*24*time.Hour), periodEnd)
	h.ownerExec(`UPDATE tenants SET subscription_status = 'active' WHERE id = $1`, h.tenantID)
	state := func() entitlements.ExtState {
		t.Helper()
		p, err := h.svc.planDB.Limits(ctx, h.tenantID)
		if err != nil {
			t.Fatal(err)
		}
		return p.Extension("webhooks")
	}
	if st := state(); st != entitlements.ExtActive {
		t.Fatalf("webhooks before: %s", st)
	}
	before := h.ownerCount(`SELECT count(*) FROM tenant_extension_rights WHERE source = 'grace' AND extension_key = 'webhooks'`)

	r = edit("growth", map[string]any{"webhooks": "purchasable"})
	h.expect(r, 200, "")
	d := r.data()
	if d["plan_key"] != "growth" || d["rules"].(map[string]any)["webhooks"] != "purchasable" {
		t.Fatalf("row: %v", d)
	}
	grace := d["grace"].([]any)
	if len(grace) != 1 {
		t.Fatalf("grace: %v", grace)
	}
	g := grace[0].(map[string]any)
	created := h.ownerCount(`SELECT count(*) FROM tenant_extension_rights WHERE source = 'grace' AND extension_key = 'webhooks'`) - before
	if g["extension"] != "webhooks" || g["granted"] != float64(created) || created < 1 {
		t.Fatalf("grace %v, %d rights created", g, created)
	}
	if n := h.ownerCount(`SELECT count(*) FROM tenant_extension_rights WHERE tenant_id = $1 AND extension_key = 'webhooks'
		AND source = 'grace' AND ends_at = $2 AND starts_at <= now()`, h.tenantID, periodEnd); n != 1 {
		t.Fatalf("the company's grace right: %d", n)
	}
	// Not mid-period: still active, without waiting for the cache.
	if st := state(); st != entitlements.ExtActive {
		t.Errorf("webhooks after the edit: %s", st)
	}

	// Back to included: no grace; a second downgrade grants nothing new
	// (the right reaches the period's end already).
	r = edit("growth", map[string]any{"webhooks": "included"})
	h.expect(r, 200, "")
	if grace := r.data()["grace"].([]any); len(grace) != 0 {
		t.Errorf("upgrade grace: %v", grace)
	}
	r = edit("growth", map[string]any{"webhooks": "hidden"})
	h.expect(r, 200, "")
	if n := h.ownerCount(`SELECT count(*) FROM tenant_extension_rights WHERE tenant_id = $1 AND extension_key = 'webhooks' AND source = 'grace'`,
		h.tenantID); n != 1 {
		t.Errorf("grace rights after a second downgrade: %d", n)
	}
	if n := h.ownerCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.plan_extensions'`); n != 3 {
		t.Errorf("audit rows: %d", n)
	}
}
