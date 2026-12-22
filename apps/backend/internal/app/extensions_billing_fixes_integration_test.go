//go:build integration

package app

import (
	"context"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
)

// Extension billing: renewals follow codes and period moves, dropped
// pending lines are not billed, late payments become credit and the
// upgrade credit is what was paid (modules as extensions, Stage 2 final
// review I-1–I-5; docs/BILLING.md "Extensions").

func (h *harness) periodEnd() time.Time {
	h.t.Helper()
	var end time.Time
	if err := h.owner.QueryRow(context.Background(), `SELECT period_end FROM subscriptions WHERE tenant_id = $1`, h.tenantID).Scan(&end); err != nil {
		h.t.Fatal(err)
	}
	return end
}

func (h *harness) accountCredit() int64 {
	h.t.Helper()
	var credit int64
	if err := h.owner.QueryRow(context.Background(), `SELECT account_credit_kurus FROM subscriptions WHERE tenant_id = $1`, h.tenantID).Scan(&credit); err != nil {
		h.t.Fatal(err)
	}
	return credit
}

// openPlanProforma is the company's open first plan proforma.
func (h *harness) openPlanProforma(tok string) map[string]any {
	h.t.Helper()
	for _, raw := range h.do(call{method: "GET", path: "/api/v1/billing/proformas", token: tok}).list() {
		if f := raw.(map[string]any); f["kind"] == "subscription" && f["renewal"] == false && f["status"] == "open" {
			return f
		}
	}
	h.t.Fatal("no open plan proforma")
	return nil
}

func TestExtensionBillingFinalFixes(t *testing.T) {
	root := newHarness(t)
	h := root
	h.setupSeller()
	now := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(now)
	// starter: public-api purchasable at $30 a month (plan $29); growth
	// includes it.
	h.extPrice("public-api", map[string]any{"model": "subscription", "price_month_cents": 3000})
	start, end := now.AddDate(0, 0, -20), now.AddDate(0, 0, 10)
	window := end.AddDate(0, 0, -10).Add(time.Minute)

	// I-1: a benefit granted while the renewal is open re-issues it.
	t.Run("benefit re-issues the open renewal", func(t *testing.T) {
		h := root.in(t)
		defer clk.set(now)
		hc, tok := h.paidCompany("fixcodefree", "starter", start, end)
		h.payFull(hc.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any))
		clk.set(window)
		hc.billingTick()
		if rn := hc.renewalOf(tok, end); rn["net"] != "59.00" {
			t.Fatalf("renewal before the code: %v", rn["net"])
		}
		h.createCode("FIXAPIFREE6", map[string]any{"kind": "extension", "extension_benefit": map[string]any{"extension": "public-api", "benefit": "free", "months": 6}})
		if err := hc.redeemAs("FIXAPIFREE6"); err != nil {
			t.Fatal(err)
		}
		if rn := hc.renewalOf(tok, end); rn["net"] != "29.00" || len(extLines(rn)) != 0 {
			t.Fatalf("renewal after a free code: %v %v", rn["net"], rn["lines"])
		}
		// A referral discount applies to the open renewal at once.
		hr, tokR := h.paidCompany("fixrefdisc", "starter", start, end)
		clk.set(now)
		h.payFull(hr.buyExtension(tokR, "public-api", nil).data()["proforma"].(map[string]any))
		clk.set(window)
		hr.billingTick()
		r := rewards.Reward{Kind: rewards.Extension, Extension: "public-api", Benefit: rewards.BenefitPercent, Value: 5000}
		if _, err := h.svc.billing.GrantReward(context.Background(), hr.tenantID, r, rewards.Source{Kind: rewards.SourceReferral, Label: "tier 1"}); err != nil {
			t.Fatal(err)
		}
		rn := hr.renewalOf(tokR, end)
		if lines := extLines(rn); rn["net"] != "44.00" || len(lines) != 1 || lines[0]["net"] != "15.00" {
			t.Fatalf("renewal after a referral discount: %v %v", rn["net"], rn["lines"])
		}
	})

	// I-2: moving the period's end moves the bought subscriptions with it.
	t.Run("period moves carry bought subscriptions", func(t *testing.T) {
		h := root.in(t)
		hp, tok := h.paidCompany("fixperiodref", "starter", start, end)
		h.payFull(hp.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any))
		r := rewards.Reward{Kind: rewards.PeriodExtension, Months: 1}
		if _, err := h.svc.billing.GrantReward(context.Background(), hp.tenantID, r, rewards.Source{Kind: rewards.SourceReferral, Label: "tier 2"}); err != nil {
			t.Fatal(err)
		}
		pe := hp.periodEnd()
		if !pe.After(end) {
			t.Fatalf("the period did not move: %v", pe)
		}
		if rs := hp.rights("public-api"); len(rs) != 1 || rs[0].ends == nil || !rs[0].ends.Equal(pe) {
			t.Fatalf("reward: rights %+v, want the end %v", rs, pe)
		}
		ha, tokA := h.paidCompany("fixperiodadmin", "starter", start, end)
		h.payFull(ha.buyExtension(tokA, "public-api", nil).data()["proforma"].(map[string]any))
		h.expect(h.adminDo(call{method: "POST", path: "/tenants/" + ha.tenantID.String() + "/billing/actions",
			body: map[string]any{"action": "comp_months", "months": 1, "reason": "launch gift"}}), 200, "")
		pe = ha.periodEnd()
		if rs := ha.rights("public-api"); len(rs) != 1 || rs[0].ends == nil || !rs[0].ends.Equal(pe) || !pe.After(end) {
			t.Fatalf("comp_months: rights %+v, want the end %v", rs, pe)
		}
	})

	// I-3: a pending purchase dropped after the plan proforma was issued is
	// not billed by it.
	t.Run("dropped pending line leaves the plan proforma", func(t *testing.T) {
		h := root.in(t)
		h.createCode("FIXHALF50", map[string]any{"kind": "percent", "percent": "50", "duration": "once"})
		ht := h.tenant("fixpendingdrop")
		tok := ht.setupOwnerAs("owner@fixpendingdrop.test")
		ht.billingProfile(tok)
		trialEnd := now.AddDate(0, 0, 5)
		ht.setSubscription("trial", &trialEnd, "starter")
		ht.expect(ht.buyExtension(tok, "public-api", nil), 200, "")
		r := ht.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: tok, body: map[string]any{"plan_key": "starter",
			"billing_cycle": "monthly", "discount_code": "FIXHALF50"}})
		ht.expect(r, 200, "")
		old := r.data()["proforma"].(map[string]any)
		if old["net"] != "44.50" || len(extLines(old)) != 1 {
			t.Fatalf("first proforma: %v %v", old["net"], old["lines"])
		}
		ht.expect(ht.do(call{method: "POST", path: "/api/v1/extensions/public-api/cancel", token: tok}), 200, "")
		if ht.proforma(tok, old["id"].(string))["status"] != "void" {
			t.Fatal("the plan proforma was not replaced")
		}
		f := ht.openPlanProforma(tok)
		// The same plan and code, without the extension: 29 − 14.50.
		if f["net"] != "14.50" || f["discount"] != "14.50" || len(extLines(f)) != 0 {
			t.Fatalf("re-issued: net %v discount %v lines %v", f["net"], f["discount"], f["lines"])
		}
		h.payFull(f)
		if rs := ht.rights("public-api"); len(rs) != 0 {
			t.Fatalf("a dropped extension got a right: %+v", rs)
		}
	})

	// I-4: an extension proforma paid after its period is account credit.
	t.Run("late payment becomes credit", func(t *testing.T) {
		h := root.in(t)
		defer clk.set(now)
		hl, tok := h.paidCompany("fixlatepay", "starter", start, end)
		f := hl.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any)
		clk.set(end.Add(time.Minute))
		h.payFull(f)
		if rs := hl.rights("public-api"); len(rs) != 0 {
			t.Fatalf("rights after the period: %+v", rs)
		}
		total, err := billing.ParseKurus(f["total"].(string))
		if err != nil {
			t.Fatal(err)
		}
		if c := hl.accountCredit(); c != total {
			t.Fatalf("credit %d, want everything paid (%d)", c, total)
		}
		if n := h.ownerCount(`SELECT count(*) FROM invoices WHERE proforma_id = $1`, f["id"]); n != 0 {
			t.Fatalf("invoices %d for a proforma that delivered nothing", n)
		}
	})

	// I-5: the upgrade credit is the unused share of what was paid.
	t.Run("upgrade credit is what was paid", func(t *testing.T) {
		h := root.in(t)
		h.createCode("FIXAPI100", map[string]any{"kind": "extension", "extension_benefit": map[string]any{"extension": "public-api", "benefit": "percent", "percent": "100"}})
		hu, tok := h.paidCompany("fixupcredit", "starter", start, end)
		if err := hu.redeemAs("FIXAPI100"); err != nil {
			t.Fatal(err)
		}
		f := hu.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any)
		if f["net"] != "1.00" {
			t.Fatalf("purchase at 100 %% off: %v", f["net"])
		}
		h.payFull(f)
		r := hu.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: tok, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
		hu.expect(r, 200, "")
		h.payFull(r.data()["proforma"].(map[string]any))
		// 1.00 paid for the rest of the period, all of it unused (list
		// price: 10.00).
		if c := hu.accountCredit(); c != 100 {
			t.Fatalf("credit %d, want 100", c)
		}
	})
}
