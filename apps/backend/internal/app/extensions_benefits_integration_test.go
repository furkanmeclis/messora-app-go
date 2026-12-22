//go:build integration

package app

import (
	"context"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// Extension trials, downgrade notices, code and referral benefits
// (modules as extensions, Task 2.3; spec §5.5, §5.6, §5.8, §5.10;
// docs/BILLING.md "Extensions").

func (h *harness) startTrial(tok, key string) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: "/api/v1/extensions/" + key + "/trial", token: tok})
}

func (h *harness) proformaCount() int {
	h.t.Helper()
	return h.ownerCount(`SELECT count(*) FROM proformas WHERE tenant_id = $1`, h.tenantID)
}

// in is a copy of h that fails subtest t.
func (h *harness) in(t *testing.T) *harness {
	c := *h
	c.t = t
	return &c
}

func TestExtensionTrialsAndBenefits(t *testing.T) {
	root := newHarness(t)
	h := root
	h.setupSeller()
	now := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(now)
	// starter: public-api purchasable at $30 a month with a 7-day trial;
	// growth includes it; starter includes webhooks.
	h.extPrice("public-api", map[string]any{"model": "subscription", "price_month_cents": 3000})
	h.expect(h.adminDo(call{method: "PATCH", path: "/extensions/public-api", body: map[string]any{"trial_days": 7}}), 200, "")
	start, end := now.AddDate(0, 0, -20), now.AddDate(0, 0, 10)
	// A period that ends after the renewal window (renewal_lead_days 10).
	laterStart, laterEnd := now.AddDate(0, 0, -10), now.AddDate(0, 0, 20)

	t.Run("TestTrialOncePerCompany", func(t *testing.T) {
		h := root.in(t)
		hc, tok := h.paidCompany("exttrial1", "starter", start, end)
		r := hc.startTrial(tok, "public-api")
		hc.expect(r, 200, "")
		ends, _ := time.Parse(time.RFC3339, r.data()["ends_at"].(string))
		if !near(ends, now.AddDate(0, 0, 7)) {
			t.Fatalf("trial ends %v, want 7 days from %v", ends, now)
		}
		if rs := hc.rights("public-api"); len(rs) != 1 || rs[0].source != "trial" || rs[0].ends == nil {
			t.Fatalf("rights: %+v", rs)
		}
		if st := hc.extState("public-api"); st != entitlements.ExtActive {
			t.Fatalf("in the trial: %s", st)
		}
		hc.expect(hc.startTrial(tok, "public-api"), 409, "EXTENSION_TRIAL_USED")
		// Uninstalling and reinstalling never restarts it.
		m := marketCase{h: hc, tok: tok}
		hc.expect(m.uninstall("public-api"), 200, "")
		hc.expect(m.install("public-api"), 201, "")
		hc.expect(hc.startTrial(tok, "public-api"), 409, "EXTENSION_TRIAL_USED")
		// The plan includes webhooks: nothing to try.
		hc.expect(hc.startTrial(tok, "webhooks"), 409, "EXTENSION_NOT_PURCHASABLE")
	})

	t.Run("TestTrialEndsPauses", func(t *testing.T) {
		h := root.in(t)
		hc, tok := h.paidCompany("exttrial2", "starter", start, end)
		hc.expect(hc.startTrial(tok, "public-api"), 200, "")
		h.svc.planDB.SetClock(func() time.Time { return now.AddDate(0, 0, 7).Add(time.Minute) })
		defer h.svc.planDB.SetClock(time.Now)
		if st := hc.extState("public-api"); st != entitlements.ExtNotEntitled {
			t.Fatalf("after the trial: %s", st)
		}
		// Paused, not removed: the installation (and its data) stays.
		if n := h.ownerCount(`SELECT count(*) FROM extension_installations WHERE tenant_id = $1 AND extension_key = 'public-api'`, hc.tenantID); n != 1 {
			t.Fatalf("installations %d", n)
		}
		h.svc.planDB.SetClock(time.Now)
		hc.expect(hc.buyExtension(tok, "public-api", nil), 200, "")
	})

	t.Run("TestReinstallWithinPaidPeriod", func(t *testing.T) {
		h := root.in(t)
		hc, tok := h.paidCompany("extreinstall", "starter", start, end)
		h.payFull(hc.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any))
		m := marketCase{h: hc, tok: tok}
		hc.expect(m.uninstall("public-api"), 200, "")
		// Uninstalling cancels the subscription at the period's end.
		if rs := hc.rights("public-api"); len(rs) != 1 || !rs[0].cancel {
			t.Fatalf("after uninstalling: %+v", rs)
		}
		before := hc.proformaCount()
		hc.expect(m.install("public-api"), 201, "")
		if n := hc.proformaCount(); n != before {
			t.Fatalf("reinstalling issued %d proformas", n-before)
		}
		if st := hc.extState("public-api"); st != entitlements.ExtActive {
			t.Fatalf("reinstalled: %s", st)
		}
		// Reinstalled within the period: renewed again.
		if rs := hc.rights("public-api"); len(rs) != 1 || rs[0].cancel {
			t.Fatalf("after reinstalling: %+v", rs)
		}
	})

	t.Run("TestDowngradeNotice", func(t *testing.T) {
		h := root.in(t)
		hc, tok := h.paidCompany("extdowngrade", "growth", laterStart, laterEnd)
		r := hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: tok, body: map[string]any{"plan_key": "starter", "billing_cycle": "monthly"}})
		hc.expect(r, 200, "")
		defer clk.set(now)
		// Before the renewal window: nothing yet.
		hc.billingTick()
		if n := h.ownerCount(`SELECT count(*) FROM billing_events WHERE tenant_id = $1 AND kind = 'extension_pause_notice'`, hc.tenantID); n != 0 {
			t.Fatalf("early notices %d", n)
		}
		mails := h.mailsWith("duraklatılacak") + h.mailsWith("will be paused")
		clk.set(laterEnd.AddDate(0, 0, -10).Add(time.Minute))
		hc.billingTick()
		hc.billingTick()
		if n := h.ownerCount(`SELECT count(*) FROM billing_events WHERE tenant_id = $1 AND kind = 'extension_pause_notice'`, hc.tenantID); n != 1 {
			t.Fatalf("notices %d, want 1", n)
		}
		waitFor(t, func() bool { return h.mailsWith("duraklatılacak")+h.mailsWith("will be paused") > mails })
		hc.notifyPump()
		got := hc.notificationsOf(tok, "billing.extension_pause")
		if len(got) != 1 || !strings.Contains(got[0]["body"].(string), "Public API") {
			t.Fatalf("notification: %v", got)
		}
		// Starter includes webhooks: not listed (its MCP pack is another
		// extension).
		if strings.Contains(got[0]["body"].(string), "Webhooks") {
			t.Fatalf("listed an included extension: %v", got[0]["body"])
		}
	})

	t.Run("TestDowngradeNotice matrix grace", func(t *testing.T) {
		h := root.in(t)
		hc, tok := h.paidCompany("extgrace", "starter", laterStart, laterEnd)
		h.expect(h.adminDo(call{method: "PATCH", path: "/plans/starter/extensions", body: map[string]any{"rules": map[string]any{"webhooks": "purchasable"}}}), 200, "")
		defer h.matrixCell("starter", "webhooks", "included")
		if rs := hc.rights("webhooks"); len(rs) != 1 || rs[0].source != "grace" {
			t.Fatalf("grace: %+v", rs)
		}
		defer clk.set(now)
		clk.set(laterEnd.AddDate(0, 0, -10).Add(time.Minute))
		hc.billingTick()
		hc.billingTick()
		if n := h.ownerCount(`SELECT count(*) FROM billing_events WHERE tenant_id = $1 AND kind = 'extension_pause_notice'`, hc.tenantID); n != 1 {
			t.Fatalf("notices %d, want 1", n)
		}
		hc.notifyPump()
		if got := hc.notificationsOf(tok, "billing.extension_pause"); len(got) != 1 || !strings.Contains(got[0]["body"].(string), "Webhooks") {
			t.Fatalf("notification: %v", got)
		}
	})

	t.Run("TestCodeGivesExtensionFree", func(t *testing.T) {
		h := root.in(t)
		h.createCode("APIFREE3", map[string]any{"kind": "extension", "extension_benefit": map[string]any{"extension": "public-api", "benefit": "free", "months": 3}})
		hc, _ := h.paidCompany("extcodefree", "starter", start, end)
		if err := hc.redeemAs("APIFREE3"); err != nil {
			t.Fatal(err)
		}
		want := billing.AddCycle(billing.AddCycle(billing.AddCycle(now, billing.CycleMonthly), billing.CycleMonthly), billing.CycleMonthly)
		if rs := hc.rights("public-api"); len(rs) != 1 || rs[0].source != "promo" || rs[0].ends == nil || !near(*rs[0].ends, want) {
			t.Fatalf("rights: %+v, want promo to %v", rs, want)
		}
		if st := hc.extState("public-api"); st != entitlements.ExtActive {
			t.Fatalf("free by the code: %s", st)
		}
		if got := errCodeOf(hc.redeemAs("APIFREE3")); got != billing.CodeAlreadyUsed {
			t.Fatalf("again: %s", got)
		}
		// An unknown extension is refused when the code is made.
		h.expect(h.adminDo(call{method: "POST", path: "/billing/codes", body: map[string]any{"code": "NOPE1", "rules": map[string]any{"kind": "extension",
			"extension_benefit": map[string]any{"extension": "no-such-ext", "benefit": "free"}}}}), 422, "VALIDATION_ERROR")
	})

	t.Run("TestCodeDiscountsExtension", func(t *testing.T) {
		h := root.in(t)
		h.createCode("API20", map[string]any{"kind": "extension", "extension_benefit": map[string]any{"extension": "public-api", "benefit": "percent", "percent": "20"}})
		hc, tok := h.paidCompany("extcodedisc", "starter", start, end)
		if err := hc.redeemAs("API20"); err != nil {
			t.Fatal(err)
		}
		if len(hc.rights("public-api")) != 0 {
			t.Fatal("a discount is no right")
		}
		f := hc.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any)
		// 10 of 30 days of $30 = 10.00, 20 % off.
		if f["net"] != "8.00" {
			t.Fatalf("discounted purchase: %v %v", f["net"], f["lines"])
		}
		h.payFull(f)
		defer clk.set(now)
		clk.set(end.AddDate(0, 0, -10).Add(time.Minute))
		hc.billingTick()
		rn := hc.renewalOf(tok, end)
		lines := extLines(rn)
		// The plan's $29 is not discounted; the extension's $30 is.
		if rn["net"] != "53.00" || len(lines) != 1 || lines[0]["net"] != "24.00" {
			t.Fatalf("renewal: %v %v", rn["net"], rn["lines"])
		}
	})

	t.Run("TestReferralExtensionBenefit", func(t *testing.T) {
		h := root.in(t)
		// A tier may carry the benefit.
		h.referralSettings(func(m map[string]any) {
			m["tiers"] = []any{map[string]any{"referrals": 1, "reward": map[string]any{"kind": "extension",
				"extension_benefit": map[string]any{"extension": "public-api", "benefit": "free", "months": 1}}}}
		})
		hc, _ := h.paidCompany("extreferral", "starter", start, end)
		r := rewards.Reward{Kind: rewards.Extension, Extension: "public-api", Benefit: rewards.BenefitFree, Months: 1}
		if _, err := h.svc.billing.GrantReward(context.Background(), hc.tenantID, r, rewards.Source{Kind: rewards.SourceReferral, Label: "tier 1"}); err != nil {
			t.Fatal(err)
		}
		want := billing.AddCycle(now, billing.CycleMonthly)
		if rs := hc.rights("public-api"); len(rs) != 1 || rs[0].source != "referral" || rs[0].ends == nil || !near(*rs[0].ends, want) {
			t.Fatalf("rights: %+v", rs)
		}
		if st := hc.extState("public-api"); st != entitlements.ExtActive {
			t.Fatalf("free by the reward: %s", st)
		}
	})

	// N-1: a pending extension whose requirement is dropped at payment is
	// dropped too, never charged.
	t.Run("pending dependent dropped with its requirement", func(t *testing.T) {
		h := root.in(t)
		var mcpWas, aiWas string
		_ = h.owner.QueryRow(context.Background(), `SELECT state FROM extension_plan_rules WHERE plan_key = 'starter' AND extension_key = 'mcp'`).Scan(&mcpWas)
		_ = h.owner.QueryRow(context.Background(), `SELECT state FROM extension_plan_rules WHERE plan_key = 'starter' AND extension_key = 'ai-assistant'`).Scan(&aiWas)
		defer func() {
			for k, st := range map[string]string{"mcp": mcpWas, "ai-assistant": aiWas} {
				if st == "" {
					h.ownerExec(`DELETE FROM extension_plan_rules WHERE plan_key = 'starter' AND extension_key = $1`, k)
				} else {
					h.matrixCell("starter", k, st)
				}
			}
			h.svc.planDB.InvalidateAll()
		}()
		h.extPrice("mcp", map[string]any{"model": "subscription", "price_month_cents": 1000})
		h.extPrice("ai-assistant", map[string]any{"model": "subscription", "price_month_cents": 2000})
		h.matrixCell("starter", "mcp", entitlements.OfferPurchasable)
		h.matrixCell("starter", "ai-assistant", entitlements.OfferPurchasable)
		ht := h.tenant("extdepdrop")
		tok := ht.setupOwnerAs("owner@extdepdrop.test")
		ht.billingProfile(tok)
		trialEnd := now.AddDate(0, 0, 5)
		ht.setSubscription("trial", &trialEnd, "starter")
		ht.expect(ht.buyExtension(tok, "mcp", nil), 200, "")
		ht.expect(ht.buyExtension(tok, "ai-assistant", nil), 200, "")
		// The plan stops selling mcp before the plan is chosen.
		h.matrixCell("starter", "mcp", entitlements.OfferHidden)
		r := ht.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: tok, body: map[string]any{"plan_key": "starter", "billing_cycle": "monthly"}})
		ht.expect(r, 200, "")
		f := r.data()["proforma"].(map[string]any)
		if len(extLines(f)) != 0 {
			t.Fatalf("lines: %v", f["lines"])
		}
		h.payFull(f)
		if n := h.ownerCount(`SELECT count(*) FROM proformas WHERE tenant_id = $1 AND kind = 'extension'`, ht.tenantID); n != 0 {
			t.Fatalf("extension proformas %d", n)
		}
		if n := h.ownerCount(`SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action = 'billing.extension_pending_dropped'
			AND changes ->> 'extension' = 'ai-assistant' AND changes ->> 'reason' = 'requires mcp'`, ht.tenantID); n != 1 {
			t.Fatalf("dropped audits %d", n)
		}
	})

	// I-2: a free right that covers the whole next period stops the
	// bought subscription's renewal charge.
	t.Run("free right skips the renewal charge", func(t *testing.T) {
		h := root.in(t)
		h.createCode("APIFREEALL", map[string]any{"kind": "extension", "extension_benefit": map[string]any{"extension": "public-api", "benefit": "free"}})
		hc, tok := h.paidCompany("extfreerenew", "starter", start, end)
		h.payFull(hc.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any))
		if err := hc.redeemAs("APIFREEALL"); err != nil {
			t.Fatal(err)
		}
		defer clk.set(now)
		clk.set(end.AddDate(0, 0, -10).Add(time.Minute))
		hc.billingTick()
		rn := hc.renewalOf(tok, end)
		if rn["net"] != "29.00" || len(extLines(rn)) != 0 {
			t.Fatalf("renewal: %v %v", rn["net"], rn["lines"])
		}
	})

	// I-1: /me lists, with their names, the extensions the plan chosen in
	// the trial's last days pauses.
	t.Run("trial banner lists the pausing extensions", func(t *testing.T) {
		h := root.in(t)
		ht := h.tenant("exttrialbanner")
		tok := ht.setupOwnerAs("owner@exttrialbanner.test")
		ht.billingProfile(tok)
		trialEnd := now.AddDate(0, 0, 2)
		ht.setSubscription("trial", &trialEnd, "growth")
		h.svc.planDB.InvalidateAll()
		m := marketCase{h: ht, tok: tok}
		// Installed (growth includes it; it may be installed already).
		if r := m.install("public-api"); r.status != 200 && r.status != 201 {
			t.Fatalf("install: %d %s", r.status, r.raw)
		}
		plan := func() map[string]any {
			return ht.do(call{method: "GET", path: "/api/v1/me", token: tok}).data()["tenant"].(map[string]any)["plan"].(map[string]any)
		}
		if p := plan(); p["trial_pausing_extensions"] != nil {
			t.Fatalf("no plan chosen yet: %v", p["trial_pausing_extensions"])
		}
		ht.expect(ht.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: tok,
			body: map[string]any{"plan_key": "starter", "billing_cycle": "monthly"}}), 200, "")
		p := plan()
		keys, _ := p["trial_pausing_extensions"].([]any)
		names, _ := p["trial_pausing_extension_names"].(map[string]any)
		pa, _ := names["public-api"].(map[string]any)
		if !slices.Contains(keys, any("public-api")) || pa["en"] == nil || pa["en"] == "" {
			t.Fatalf("pausing: %v %v", keys, names)
		}
		if slices.Contains(keys, any("webhooks")) {
			t.Fatalf("starter includes webhooks: %v", keys)
		}
	})
}
