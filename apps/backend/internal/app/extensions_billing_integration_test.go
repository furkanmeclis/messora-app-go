//go:build integration

package app

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// Buying extensions (modules as extensions, Task 2.2; spec §5.4–5.6,
// §5.10; docs/BILLING.md "Extensions"). One harness, one company per case;
// billing's clock starts at the real time (the entitlements read the real
// time) and moves forward only where nothing reads them afterwards.

// paidCompany is a company on plan with Turkish invoice details and a paid
// monthly period start–end.
func (h *harness) paidCompany(slug, plan string, start, end time.Time) (*harness, string) {
	h.t.Helper()
	hb := h.tenant(slug)
	tok := hb.setupOwnerAs("owner@" + slug + ".test")
	hb.billingProfile(tok)
	hb.setSubscription("active", nil, plan)
	if _, err := h.svc.billing.Ensure(hb.ctx()); err != nil {
		h.t.Fatal(err)
	}
	if _, err := h.owner.Exec(context.Background(), `UPDATE subscriptions SET period_start = $2, period_end = $3, billing_cycle = 'monthly'
		WHERE tenant_id = $1`, hb.tenantID, start, end); err != nil {
		h.t.Fatal(err)
	}
	return hb, tok
}

// extPrice sets an extension's price (the platform admin).
func (h *harness) extPrice(key string, pricing map[string]any) {
	h.t.Helper()
	h.expect(h.adminDo(call{method: "PATCH", path: "/extensions/" + key, body: map[string]any{"pricing": pricing}}), 200, "")
}

// matrixCell sets one cell of the plan × extension matrix.
func (h *harness) matrixCell(plan, key, state string) {
	h.t.Helper()
	if _, err := h.owner.Exec(context.Background(), `INSERT INTO extension_plan_rules (plan_key, extension_key, state) VALUES ($1, $2, $3)
		ON CONFLICT (plan_key, extension_key) DO UPDATE SET state = EXCLUDED.state`, plan, key, state); err != nil {
		h.t.Fatal(err)
	}
	h.svc.planDB.InvalidateAll()
}

func (h *harness) buyExtension(tok, key string, body map[string]any) resp {
	h.t.Helper()
	if body == nil {
		body = map[string]any{}
	}
	return h.do(call{method: "POST", path: "/api/v1/extensions/" + key + "/purchase", token: tok, body: body})
}

// payFull pays a proforma in full by transfer (the platform harness p).
func (p *harness) payFull(f map[string]any) {
	p.t.Helper()
	tr := p.transferIn(f["currency"].(string), f["total"].(string), "EFT "+f["reference_display"].(string))
	p.match(tr["id"].(string), f["id"].(string))
}

type extRight struct {
	source, model string
	ends          *time.Time
	cancel        bool
}

func (h *harness) rights(key string) []extRight {
	h.t.Helper()
	rows, err := h.owner.Query(context.Background(), `SELECT source, coalesce(model, ''), ends_at, cancel_at_period_end FROM tenant_extension_rights
		WHERE tenant_id = $1 AND extension_key = $2 ORDER BY created_at, id`, h.tenantID, key)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	var out []extRight
	for rows.Next() {
		var r extRight
		if err := rows.Scan(&r.source, &r.model, &r.ends, &r.cancel); err != nil {
			h.t.Fatal(err)
		}
		out = append(out, r)
	}
	return out
}

func (h *harness) extState(key string) entitlements.ExtState {
	h.t.Helper()
	pl, err := h.svc.planDB.Limits(context.Background(), h.tenantID)
	if err != nil {
		h.t.Fatal(err)
	}
	return pl.Extension(key)
}

// renewalOf is the open renewal proforma of the period that ends at end.
func (h *harness) renewalOf(tok string, start time.Time) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/billing/proformas", token: tok})
	h.expect(r, 200, "")
	for _, raw := range r.list() {
		f := raw.(map[string]any)
		if f["renewal"] == true && f["status"] != "void" && f["period_start"] != nil {
			ps, _ := time.Parse(time.RFC3339, f["period_start"].(string))
			if ps.Equal(start) {
				return f
			}
		}
	}
	h.t.Fatalf("no renewal from %s", start)
	return nil
}

func extLines(f map[string]any) []map[string]any {
	var out []map[string]any
	for _, raw := range f["lines"].([]any) {
		l := raw.(map[string]any)
		if l["extension"] != nil {
			out = append(out, l)
		}
	}
	return out
}

func near(a, b time.Time) bool { d := a.Sub(b); return d < 2*time.Second && d > -2*time.Second }

func TestExtensionBilling(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	now := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(now)
	// starter: public-api purchasable (the plan has no public_api), $30 a
	// month; growth includes it.
	h.extPrice("public-api", map[string]any{"model": "subscription", "price_month_cents": 3000})
	start, end := now.AddDate(0, 0, -20), now.AddDate(0, 0, 10)

	// The paid company shared by the purchase, payment and renewal cases.
	ha, tokA := h.paidCompany("extbuy", "starter", start, end)
	var bought map[string]any

	t.Run("TestPurchaseProrated", func(t *testing.T) {
		r := ha.buyExtension(tokA, "public-api", nil)
		ha.expect(r, 200, "")
		d := r.data()
		f := d["proforma"].(map[string]any)
		if d["effect"] != "proforma" || f["kind"] != "extension" || f["net"] != "10.00" || f["currency"] != "TRY" || f["renewal"] != false {
			t.Fatalf("purchase: %s", r.raw)
		}
		pe, _ := time.Parse(time.RFC3339, f["period_end"].(string))
		if !pe.Equal(end) {
			t.Fatalf("period_end %v, want %v", pe, end)
		}
		lines := extLines(f)
		if len(lines) != 1 || lines[0]["extension"] != "public-api" || len(lines[0]["descriptions"].(map[string]any)) != 6 ||
			!strings.HasPrefix(lines[0]["description_tr"].(string), "Eklenti: Public API · aylık") {
			t.Fatalf("lines: %v", f["lines"])
		}
		if s := d["subscription"].(map[string]any); s["state"] != "none" {
			t.Fatalf("before payment: %v", s)
		}
		// Buying again replaces the unpaid proforma.
		r = ha.buyExtension(tokA, "public-api", map[string]any{"cycle": "monthly"})
		ha.expect(r, 200, "")
		if ha.proforma(tokA, f["id"].(string))["status"] != "void" {
			t.Fatal("the first proforma was not replaced")
		}
		bought = r.data()["proforma"].(map[string]any)
		// Another cycle than the plan's, an included extension: refused.
		ha.expect(ha.buyExtension(tokA, "public-api", map[string]any{"cycle": "yearly"}), 422, "VALIDATION_ERROR")
		ha.expect(ha.buyExtension(tokA, "webhooks", nil), 409, "EXTENSION_NOT_PURCHASABLE")
	})

	t.Run("TestPaymentActivatesExtension", func(t *testing.T) {
		if st := ha.extState("public-api"); st != entitlements.ExtNotEntitled {
			t.Fatalf("before payment: %s", st)
		}
		h.payFull(bought)
		if st := ha.extState("public-api"); st != entitlements.ExtActive {
			t.Fatalf("after payment: %s (the plan was not invalidated?)", st)
		}
		rs := ha.rights("public-api")
		if len(rs) != 1 || rs[0].source != "purchase" || rs[0].model != "subscription" || rs[0].ends == nil || !rs[0].ends.Equal(end) {
			t.Fatalf("rights: %+v", rs)
		}
		ha.expect(ha.buyExtension(tokA, "public-api", nil), 409, "EXTENSION_OWNED")
	})

	t.Run("TestRenewalCarriesLines", func(t *testing.T) {
		clk.set(end.AddDate(0, 0, -10).Add(time.Minute))
		if res := ha.billingTick(); len(res.Issued) != 1 {
			t.Fatalf("tick: %+v", res)
		}
		f := ha.renewalOf(tokA, end)
		lines := extLines(f)
		if f["net"] != "59.00" || len(lines) != 1 || lines[0]["net"] != "30.00" {
			t.Fatalf("renewal: net %v lines %v", f["net"], f["lines"])
		}
		h.payFull(f)
		next := billing.AddCycle(end, billing.CycleMonthly)
		if rs := ha.rights("public-api"); len(rs) != 1 || rs[0].ends == nil || !rs[0].ends.Equal(next) {
			t.Fatalf("after the renewal: %+v, want the end %v", rs, next)
		}
		clk.set(now)
	})

	t.Run("TestCancelSkipsRenewal", func(t *testing.T) {
		hc, tok := h.paidCompany("extcancel", "starter", start, end)
		f := hc.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any)
		h.payFull(f)
		r := hc.do(call{method: "POST", path: "/api/v1/extensions/public-api/cancel", token: tok})
		hc.expect(r, 200, "")
		if s := r.data(); s["state"] != "active" || s["cancel_at_period_end"] != true {
			t.Fatalf("cancel: %v", s)
		}
		clk.set(end.AddDate(0, 0, -10).Add(time.Minute))
		defer clk.set(now)
		hc.billingTick()
		if rn := hc.renewalOf(tok, end); rn["net"] != "29.00" || len(extLines(rn)) != 0 {
			t.Fatalf("cancelled, renewed anyway: %v", rn["lines"])
		}
		// Undoing re-issues the open renewal with the line, cancelling again
		// without it.
		hc.expect(hc.do(call{method: "DELETE", path: "/api/v1/extensions/public-api/cancel", token: tok}), 200, "")
		if rn := hc.renewalOf(tok, end); rn["net"] != "59.00" {
			t.Fatalf("resumed: %v", rn["net"])
		}
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/extensions/public-api/cancel", token: tok}), 200, "")
		if rn := hc.renewalOf(tok, end); rn["net"] != "29.00" {
			t.Fatalf("cancelled again: %v", rn["net"])
		}
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/extensions/webhooks/cancel", token: tok}), 409, "EXTENSION_NOT_SUBSCRIBED")
	})

	t.Run("TestPastDueExtendsToGrace", func(t *testing.T) {
		hp, tok := h.paidCompany("extpastdue", "starter", start, end)
		h.payFull(hp.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any))
		defer clk.set(now)
		clk.set(end.AddDate(0, 0, -10).Add(time.Minute))
		hp.billingTick()
		clk.set(end.Add(time.Minute))
		if res := hp.billingTick(); len(res.Transitions) != 1 || res.Transitions[0] != "active→past_due" {
			t.Fatalf("tick: %+v", res)
		}
		grace := end.AddDate(0, 0, 7)
		if rs := hp.rights("public-api"); len(rs) != 1 || rs[0].ends == nil || !rs[0].ends.Equal(grace) {
			t.Fatalf("past due: %+v, want the grace's end %v", rs, grace)
		}
		hp.expect(hp.buyExtension(tok, "public-api", nil), 409, "EXTENSION_OWNED")
		// Paying the renewal in the grace continues the period.
		h.payFull(hp.renewalOf(tok, end))
		if rs := hp.rights("public-api"); len(rs) != 1 || !rs[0].ends.Equal(billing.AddCycle(end, billing.CycleMonthly)) {
			t.Fatalf("paid in the grace: %+v", rs)
		}
	})

	t.Run("TestCustomPriceExtensionsOnTop", func(t *testing.T) {
		hx, tok := h.paidCompany("extcustom", "starter", start, end)
		h.payFull(hx.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any))
		if _, err := h.owner.Exec(context.Background(), `UPDATE subscriptions SET custom_price_kurus = 10000 WHERE tenant_id = $1`, hx.tenantID); err != nil {
			t.Fatal(err)
		}
		defer clk.set(now)
		clk.set(end.AddDate(0, 0, -10).Add(time.Minute))
		hx.billingTick()
		if rn := hx.renewalOf(tok, end); rn["net"] != "130.00" || len(extLines(rn)) != 1 {
			t.Fatalf("custom price + extension: %v %v", rn["net"], rn["lines"])
		}
	})

	t.Run("TestUpgradeCreditsIncludedExtension", func(t *testing.T) {
		hu, tok := h.paidCompany("extupgrade", "starter", start, end)
		h.payFull(hu.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any))
		r := hu.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: tok, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
		hu.expect(r, 200, "")
		up := r.data()["proforma"].(map[string]any)
		if up["kind"] != "upgrade" {
			t.Fatalf("upgrade: %s", r.raw)
		}
		h.payFull(up)
		rs := hu.rights("public-api")
		if len(rs) != 1 || rs[0].ends == nil || !near(*rs[0].ends, now) {
			t.Fatalf("the right did not end: %+v", rs)
		}
		var credit int64
		if err := h.owner.QueryRow(context.Background(), `SELECT account_credit_kurus FROM subscriptions WHERE tenant_id = $1`, hu.tenantID).Scan(&credit); err != nil {
			t.Fatal(err)
		}
		if credit != 1000 {
			t.Fatalf("credit %d, want the 10 unused days of $30 (1000)", credit)
		}
		if st := hu.extState("public-api"); st != entitlements.ExtActive {
			t.Fatalf("growth includes it: %s", st)
		}
	})

	t.Run("TestPurchaseDuringCompanyTrial", func(t *testing.T) {
		ht := h.tenant("exttrial")
		tok := ht.setupOwnerAs("owner@exttrial.test")
		ht.billingProfile(tok)
		trialEnd := now.AddDate(0, 0, 5)
		ht.setSubscription("trial", &trialEnd, "starter")
		r := ht.buyExtension(tok, "public-api", nil)
		ht.expect(r, 200, "")
		if d := r.data(); d["effect"] != "pending" || d["proforma"] != nil || d["subscription"].(map[string]any)["state"] != "pending" {
			t.Fatalf("trial purchase: %s", r.raw)
		}
		ht.expect(ht.buyExtension(tok, "public-api", nil), 409, "EXTENSION_OWNED")
		r = ht.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: tok, body: map[string]any{"plan_key": "starter", "billing_cycle": "monthly"}})
		ht.expect(r, 200, "")
		f := r.data()["proforma"].(map[string]any)
		if f["net"] != "59.00" || len(extLines(f)) != 1 {
			t.Fatalf("first proforma: %v %v", f["net"], f["lines"])
		}
		h.payFull(f)
		rs := ht.rights("public-api")
		if want := billing.AddCycle(trialEnd, billing.CycleMonthly); len(rs) != 1 || rs[0].ends == nil || !rs[0].ends.Equal(want) {
			t.Fatalf("rights: %+v, want the end %v", rs, want)
		}
		var pending []string
		if err := h.owner.QueryRow(context.Background(), `SELECT pending_extensions FROM subscriptions WHERE tenant_id = $1`, ht.tenantID).Scan(&pending); err != nil {
			t.Fatal(err)
		}
		if len(pending) != 0 || ht.extState("public-api") != entitlements.ExtActive {
			t.Fatalf("pending %v, state %s", pending, ht.extState("public-api"))
		}
	})

	t.Run("TestPlanCodeSkipsExtensionLines", func(t *testing.T) {
		h.createCode("YARI50", map[string]any{"kind": "percent", "percent": "50", "duration": "once"})
		hd := h.tenant("extcode")
		tok := hd.setupOwnerAs("owner@extcode.test")
		hd.billingProfile(tok)
		trialEnd := now.AddDate(0, 0, 5)
		hd.setSubscription("trial", &trialEnd, "starter")
		hd.expect(hd.buyExtension(tok, "public-api", nil), 200, "")
		r := hd.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: tok, body: map[string]any{"plan_key": "starter",
			"billing_cycle": "monthly", "discount_code": "YARI50"}})
		hd.expect(r, 200, "")
		// 50 % of the plan's $29 only: 29 + 30 − 14.50.
		if f := r.data()["proforma"].(map[string]any); f["discount"] != "14.50" || f["net"] != "44.50" {
			t.Fatalf("code: discount %v net %v", f["discount"], f["net"])
		}
	})

	t.Run("TestOneTimePermanent", func(t *testing.T) {
		h.extPrice("ai-agents", map[string]any{"model": "one_time", "price_once_cents": 4900})
		h.matrixCell("starter", "ai-agents", "purchasable")
		h.matrixCell("growth", "ai-agents", "hidden")
		defer func() {
			h.matrixCell("starter", "ai-agents", "included")
			h.matrixCell("growth", "ai-agents", "included")
		}()
		ho, tok := h.paidCompany("extonce", "starter", start, end)
		r := ho.buyExtension(tok, "ai-agents", nil)
		ho.expect(r, 200, "")
		f := r.data()["proforma"].(map[string]any)
		if f["kind"] != "extension" || f["net"] != "49.00" || f["period_end"] != nil {
			t.Fatalf("one-time: %s", r.raw)
		}
		h.payFull(f)
		if rs := ho.rights("ai-agents"); len(rs) != 1 || rs[0].model != "one_time" || rs[0].ends != nil {
			t.Fatalf("rights: %+v", rs)
		}
		ho.setSubscription("active", nil, "growth")
		if st := ho.extState("ai-agents"); st != entitlements.ExtActive {
			t.Fatalf("on a plan that hides it: %s", st)
		}
		ho.expect(ho.buyExtension(tok, "ai-agents", nil), 409, "EXTENSION_NOT_PURCHASABLE")
	})

	t.Run("TestTRYPrice", func(t *testing.T) {
		h.tryPriceRate("40")
		defer h.tryPriceRate("1")
		hr, tok := h.paidCompany("exttry", "starter", start, end)
		f := hr.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any)
		// $30 × 40 = 1200 TL a month; 10 of 30 days.
		if f["currency"] != "TRY" || f["net"] != "400.00" {
			t.Fatalf("TL: %v %v", f["currency"], f["net"])
		}
		hf := h.tenant("extusd")
		tokF := hf.setupOwnerAs("owner@extusd.test")
		hf.foreignProfile(tokF)
		hf.setSubscription("active", nil, "starter")
		if _, err := h.svc.billing.Ensure(hf.ctx()); err != nil {
			t.Fatal(err)
		}
		if _, err := h.owner.Exec(context.Background(), `UPDATE subscriptions SET period_start = $2, period_end = $3 WHERE tenant_id = $1`,
			hf.tenantID, start, end); err != nil {
			t.Fatal(err)
		}
		if g := hf.buyExtension(tokF, "public-api", nil).data()["proforma"].(map[string]any); g["currency"] != "USD" || g["net"] != "10.00" {
			t.Fatalf("USD: %v %v", g["currency"], g["net"])
		}
	})

	t.Run("bought after the plan proforma was issued", func(t *testing.T) {
		hl := h.tenant("extlate")
		tok := hl.setupOwnerAs("owner@extlate.test")
		hl.billingProfile(tok)
		trialEnd := now.AddDate(0, 0, 5)
		hl.setSubscription("trial", &trialEnd, "starter")
		r := hl.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: tok, body: map[string]any{"plan_key": "starter", "billing_cycle": "monthly"}})
		hl.expect(r, 200, "")
		f := r.data()["proforma"].(map[string]any)
		hl.expect(hl.buyExtension(tok, "public-api", nil), 200, "")
		h.payFull(f)
		// Not on the paid proforma: its own proforma for the new period
		// (all of it: the period starts when the trial ends).
		var ext map[string]any
		for _, raw := range hl.do(call{method: "GET", path: "/api/v1/billing/proformas", token: tok}).list() {
			if x := raw.(map[string]any); x["kind"] == "extension" && x["status"] == "open" {
				ext = x
			}
		}
		if ext == nil || ext["net"] != "30.00" || len(extLines(ext)) != 1 {
			t.Fatalf("extension proforma: %v", ext)
		}
		var pending []string
		if err := h.owner.QueryRow(context.Background(), `SELECT pending_extensions FROM subscriptions WHERE tenant_id = $1`, hl.tenantID).Scan(&pending); err != nil {
			t.Fatal(err)
		}
		if len(pending) != 0 || len(hl.rights("public-api")) != 0 {
			t.Fatalf("pending %v rights %+v", pending, hl.rights("public-api"))
		}
		h.payFull(ext)
		if rs := hl.rights("public-api"); len(rs) != 1 || rs[0].ends == nil || !rs[0].ends.Equal(billing.AddCycle(trialEnd, billing.CycleMonthly)) {
			t.Fatalf("rights: %+v", rs)
		}
	})

	t.Run("no pending purchase outside the trial", func(t *testing.T) {
		hr := h.tenant("extreadonly")
		tok := hr.setupOwnerAs("owner@extreadonly.test")
		hr.billingProfile(tok)
		hr.setSubscription("read_only", nil, "starter")
		hr.expect(hr.buyExtension(tok, "public-api", nil), 409, "EXTENSION_NEEDS_PERIOD")
		if n := h.countRows(`SELECT count(*) FROM subscriptions WHERE tenant_id = $1 AND pending_extensions <> '{}'`, hr.tenantID); n != 0 {
			t.Fatalf("pending rows %d", n)
		}
	})

	t.Run("an override that includes it", func(t *testing.T) {
		hv, tok := h.paidCompany("extoverride", "starter", start, end)
		h.payFull(hv.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any))
		setOverrides := func(h2 *harness, raw string) {
			if _, err := h.owner.Exec(context.Background(), `UPDATE tenants SET plan_overrides = $2 WHERE id = $1`, h2.tenantID, raw); err != nil {
				t.Fatal(err)
			}
			h.svc.planDB.InvalidateAll()
		}
		setOverrides(hv, `{"features":{"public_api":true}}`)
		// Included by the company's own switch: not sold, not renewed.
		ho, tokO := h.paidCompany("extoverride2", "starter", start, end)
		setOverrides(ho, `{"features":{"public_api":true}}`)
		ho.expect(ho.buyExtension(tokO, "public-api", nil), 409, "EXTENSION_NOT_PURCHASABLE")
		defer clk.set(now)
		clk.set(end.AddDate(0, 0, -10).Add(time.Minute))
		hv.billingTick()
		if rn := hv.renewalOf(tok, end); rn["net"] != "29.00" || len(extLines(rn)) != 0 {
			t.Fatalf("renewed what the override includes: %v %v", rn["net"], rn["lines"])
		}
	})

	t.Run("a requirement it is not entitled to", func(t *testing.T) {
		var mcpWas, aiWas string
		_ = h.owner.QueryRow(context.Background(), `SELECT state FROM extension_plan_rules WHERE plan_key = 'starter' AND extension_key = 'mcp'`).Scan(&mcpWas)
		_ = h.owner.QueryRow(context.Background(), `SELECT state FROM extension_plan_rules WHERE plan_key = 'starter' AND extension_key = 'ai-assistant'`).Scan(&aiWas)
		defer func() {
			for k, st := range map[string]string{"mcp": mcpWas, "ai-assistant": aiWas} {
				if st == "" {
					if _, err := h.owner.Exec(context.Background(), `DELETE FROM extension_plan_rules WHERE plan_key = 'starter' AND extension_key = $1`, k); err != nil {
						t.Error(err)
					}
				} else {
					h.matrixCell("starter", k, st)
				}
			}
			h.svc.planDB.InvalidateAll()
		}()
		h.extPrice("ai-assistant", map[string]any{"model": "subscription", "price_month_cents": 2000})
		h.matrixCell("starter", "mcp", "purchasable")
		h.matrixCell("starter", "ai-assistant", "purchasable")
		hq, tok := h.paidCompany("extrequires", "starter", start, end)
		r := hq.buyExtension(tok, "ai-assistant", nil)
		hq.expect(r, 409, "EXTENSION_REQUIRES")
		if !strings.Contains(string(r.raw), `"missing"`) || !strings.Contains(string(r.raw), `"mcp"`) {
			t.Fatalf("details: %s", r.raw)
		}
		// With mcp included by the company's own switch it can be bought.
		if _, err := h.owner.Exec(context.Background(), `UPDATE tenants SET plan_overrides = '{"features":{"mcp_server":true}}' WHERE id = $1`, hq.tenantID); err != nil {
			t.Fatal(err)
		}
		h.svc.planDB.InvalidateAll()
		hq.expect(hq.buyExtension(tok, "ai-assistant", nil), 200, "")
	})

	t.Run("free to paid pins the plans that included it by default", func(t *testing.T) {
		if _, err := h.owner.Exec(context.Background(), `INSERT INTO plans (key, name_tr, name_en, description_tr, description_en, sort_order, limits, features)
			SELECT 'lite', name_tr, name_en, description_tr, description_en, 99, limits, features FROM plans WHERE key = 'starter'`); err != nil {
			t.Fatal(err)
		}
		h.extPrice("webhooks", map[string]any{"model": "free"})
		if _, err := h.owner.Exec(context.Background(), `DELETE FROM extension_plan_rules WHERE plan_key = 'lite'`); err != nil {
			t.Fatal(err)
		}
		hw := h.tenant("extlite")
		hw.setupOwnerAs("owner@extlite.test")
		hw.setSubscription("active", nil, "lite")
		if st := hw.extState("webhooks"); st != entitlements.ExtActive {
			t.Fatalf("free on lite: %s", st)
		}
		h.extPrice("webhooks", map[string]any{"model": "subscription", "price_month_cents": 1000})
		// No cached plan survives the price change, and lite keeps it.
		if st := hw.extState("webhooks"); st != entitlements.ExtActive {
			t.Fatalf("after the price change: %s", st)
		}
		if n := h.countRows(`SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.extension_settings'
			AND changes -> 'pinned_included' @> '["lite"]'`); n != 1 {
			t.Fatalf("pin audits %d", n)
		}
		var state string
		if err := h.owner.QueryRow(context.Background(), `SELECT state FROM extension_plan_rules WHERE plan_key = 'lite' AND extension_key = 'webhooks'`).Scan(&state); err != nil {
			t.Fatalf("no pinned row: %v", err)
		}
		if state != "included" {
			t.Fatalf("pinned %q", state)
		}
	})
}
