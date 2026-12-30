//go:build integration

package app

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// The admin's price and trial length of an extension (spec §5.3–5.5): a
// subscription without a monthly price is refused, a valid price is
// stored and listed, the trial length changes alone, setting the price
// to free clears the trial, a free extension takes no trial.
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
	// Free clears the stored trial; free with a trial is refused.
	r = patch(map[string]any{"pricing": map[string]any{"model": "free"}})
	h.expect(r, 200, "")
	if r.data()["trial_days"] != float64(0) {
		t.Errorf("free kept trial %v", r.data()["trial_days"])
	}
	h.expect(patch(map[string]any{"pricing": map[string]any{"model": "free"}, "trial_days": 7}), 422, "VALIDATION_ERROR")
	h.expect(patch(map[string]any{"pricing": map[string]any{"model": "one_time", "price_once_cents": 4900}, "trial_days": 0}), 200, "")

	// An extension seeded as a subscription without amounts saves its
	// rollout and featured flag (the admin page sends only those).
	h.expect(h.adminDo(call{method: "PATCH", path: "/extensions/webhooks", body: map[string]any{"featured": true}}), 200, "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/extensions/webhooks", body: map[string]any{"rollout": "all", "workspace_ids": []string{}}}), 200, "")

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
			// Seeded from its manifest (a subscription), without amounts
			// until the admin sets them.
			if pr["model"] != "subscription" || pr["price_month_cents"] != nil || e["trial_days"] != float64(0) {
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
// company a grace right until its period ends (a past-due company's
// grace_ends_at), so it stays active; without a period it applies at
// once. The plan cache is dropped at once (InvalidateAll).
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
	r = edit("growth", map[string]any{"webhooks": "hidden", "clickfix": "hidden"})
	h.expect(r, 200, "")
	if n := h.ownerCount(`SELECT count(*) FROM tenant_extension_rights WHERE tenant_id = $1 AND extension_key = 'webhooks' AND source = 'grace'`,
		h.tenantID); n != 1 {
		t.Errorf("grace rights after a second downgrade: %d", n)
	}
	if n := h.ownerCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.plan_extensions'`); n != 3 {
		t.Errorf("audit rows: %d", n)
	}
	// The company's own audit log explains its grace right.
	if n := h.ownerCount(`SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action = 'extension.grace'`, h.tenantID); n != 1 {
		t.Errorf("tenant audit rows: %d", n)
	}

	// Past due: the grace runs to grace_ends_at, after the ended period.
	// A company on the plan without any period (no subscriptions row): the
	// downgrade applies at once, no right.
	graceEnds := time.Now().Add(5 * 24 * time.Hour).UTC().Truncate(time.Microsecond)
	h.ownerExec(`UPDATE subscriptions SET period_start = $2, period_end = $3, grace_ends_at = $4 WHERE tenant_id = $1`,
		h.tenantID, time.Now().Add(-32*24*time.Hour), time.Now().Add(-2*24*time.Hour), graceEnds)
	h.ownerExec(`UPDATE tenants SET subscription_status = 'past_due' WHERE id = $1`, h.tenantID)
	other := uuid.MustParse("0193a000-0000-7000-8000-0000000000c9")
	h.ownerExec(`INSERT INTO tenants (id, slug, name, plan_key, subscription_status) VALUES ($1, 'matrix-noperiod', 'No period', 'growth', 'active')`, other)
	installBuiltins(t, h.owner, other)
	m.rule("growth", "ai-agents", "included")
	noPeriod := h.ownerCount(`SELECT count(*) FROM tenants t JOIN extension_installations i ON i.tenant_id = t.id AND i.extension_key = 'ai-agents'
		LEFT JOIN subscriptions s ON s.tenant_id = t.id
		WHERE t.plan_key = 'growth' AND t.deleted_at IS NULL AND t.subscription_status <> 'trial'
		  AND coalesce(greatest(s.period_end, s.grace_ends_at), '-infinity') <= now()`)
	r = edit("growth", map[string]any{"ai-agents": "purchasable"})
	h.expect(r, 200, "")
	g = r.data()["grace"].([]any)[0].(map[string]any)
	if g["applied_now"] != float64(noPeriod) || noPeriod < 1 {
		t.Errorf("applied_now %v, want %d", g["applied_now"], noPeriod)
	}
	if n := h.ownerCount(`SELECT count(*) FROM tenant_extension_rights WHERE tenant_id = $1 AND extension_key = 'ai-agents'
		AND source = 'grace' AND ends_at = $2`, h.tenantID, graceEnds); n != 1 {
		t.Errorf("past-due grace right: %d", n)
	}
	if n := h.ownerCount(`SELECT count(*) FROM tenant_extension_rights WHERE tenant_id = $1`, other); n != 0 {
		t.Errorf("no-period company got %d rights", n)
	}
}

// The platform admin gives one company an extension its plan only sells
// (spec §5.1 per-company override): a right of source admin, active at
// once (the company's cached plan is dropped), listed, recorded in both
// audit logs with the reason; ending it takes the extension away at once.
// A grant needs a reason, a published extension and a future end.
func TestPlatformGrantRight(t *testing.T) {
	m := newMarketCase(t)
	h := m.h
	ctx := context.Background()
	installBuiltins(t, h.owner, h.tenantID)
	m.rule("growth", "webhooks", "purchasable")
	state := func() entitlements.ExtState {
		t.Helper()
		p, err := h.svc.planDB.Limits(ctx, h.tenantID)
		if err != nil {
			t.Fatal(err)
		}
		return p.Extension("webhooks")
	}
	if st := state(); st == entitlements.ExtActive {
		t.Fatalf("webhooks before the grant: %s", st)
	}
	base := "/tenants/" + h.tenantID.String() + "/extension-rights"
	grant := func(body map[string]any) resp {
		return h.adminDo(call{method: "POST", path: base, body: body})
	}
	h.expect(grant(map[string]any{"extension": "webhooks"}), 422, "")
	h.expect(grant(map[string]any{"extension": "webhooks", "reason": "  "}), 422, "VALIDATION_ERROR")
	h.expect(grant(map[string]any{"extension": "no-such-ext", "reason": "Enterprise pilot"}), 422, "VALIDATION_ERROR")
	h.expect(grant(map[string]any{"extension": "webhooks", "reason": "Enterprise pilot",
		"ends_at": time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)}), 422, "VALIDATION_ERROR")
	h.expect(h.adminDo(call{method: "POST", path: "/tenants/" + uuid.NewString() + "/extension-rights",
		body: map[string]any{"extension": "webhooks", "reason": "Enterprise pilot"}}), 404, "NOT_FOUND")

	ends := time.Now().Add(30 * 24 * time.Hour).UTC().Truncate(time.Second)
	r := grant(map[string]any{"extension": "webhooks", "reason": "Enterprise pilot", "ends_at": ends.Format(time.RFC3339)})
	h.expect(r, 201, "")
	d := r.data()
	id, _ := d["id"].(string)
	if d["source"] != "admin" || d["active"] != true || d["note"] != "Enterprise pilot" || id == "" {
		t.Fatalf("granted: %v", d)
	}
	if st := state(); st != entitlements.ExtActive {
		t.Fatalf("webhooks after the grant: %s", st)
	}
	list := h.adminDo(call{method: "GET", path: base})
	h.expect(list, 200, "")
	if rows := list.list(); len(rows) != 1 || rows[0].(map[string]any)["id"] != id {
		t.Fatalf("listed: %v", rows)
	}
	if n := h.ownerCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'tenant.extension_grant' AND tenant_id = $1`, h.tenantID); n != 1 {
		t.Errorf("platform audit rows: %d", n)
	}
	if n := h.ownerCount(`SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action = 'extension.admin_grant'`, h.tenantID); n != 1 {
		t.Errorf("tenant audit rows: %d", n)
	}

	// Ending it: a reason is needed; another source cannot be ended here.
	revoke := func(rightID string, body map[string]any) resp {
		return h.adminDo(call{method: "DELETE", path: base + "/" + rightID, body: body})
	}
	h.expect(revoke(id, map[string]any{}), 422, "")
	var grace uuid.UUID
	if err := h.owner.QueryRow(ctx, `INSERT INTO tenant_extension_rights (tenant_id, extension_key, source, starts_at, ends_at)
		VALUES ($1, 'ai-agents', 'grace', now(), now() + interval '1 day') RETURNING id`, h.tenantID).Scan(&grace); err != nil {
		t.Fatal(err)
	}
	h.expect(revoke(grace.String(), map[string]any{"reason": "Not ours"}), 404, "NOT_FOUND")
	r = revoke(id, map[string]any{"reason": "Pilot over"})
	h.expect(r, 200, "")
	if r.data()["active"] != false {
		t.Errorf("ended right: %v", r.data())
	}
	if st := state(); st == entitlements.ExtActive {
		t.Errorf("webhooks after the revoke: %s", st)
	}
	h.expect(revoke(id, map[string]any{"reason": "Twice"}), 404, "NOT_FOUND")
	if n := h.ownerCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'tenant.extension_revoke' AND tenant_id = $1`, h.tenantID); n != 1 {
		t.Errorf("platform revoke audit rows: %d", n)
	}
}

// The plan's matrix row as the editor reads it: stored cells and the
// manifests' defaults for the others.
func TestPlatformPlanExtensionsRow(t *testing.T) {
	m := newMarketCase(t)
	h := m.h
	m.rule("growth", "webhooks", "hidden")
	r := h.adminDo(call{method: "GET", path: "/plans/growth/extensions"})
	h.expect(r, 200, "")
	rules := r.data()["rules"].(map[string]any)
	if rules["webhooks"] != "hidden" || rules["mcp"] == nil || len(r.data()["grace"].([]any)) != 0 {
		t.Fatalf("row: %v", r.data())
	}
	h.expect(h.adminDo(call{method: "GET", path: "/plans/no-such-plan/extensions"}), 404, "NOT_FOUND")
}
