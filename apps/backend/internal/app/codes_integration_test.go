//go:build integration

package app

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Discount and bonus codes (docs/BILLING.md "Discount and bonus codes").

// createCode creates a code as the platform admin and returns it.
func (h *harness) createCode(code string, rules map[string]any) map[string]any {
	h.t.Helper()
	r := h.adminDo(call{method: "POST", path: "/billing/codes", body: map[string]any{"code": code, "rules": rules}})
	h.expect(r, 201, "")
	return r.data()
}

func (h *harness) codeRow(code string) (count, max int64) {
	h.t.Helper()
	var m *int64
	if err := h.owner.QueryRow(context.Background(), `SELECT redemption_count, max_redemptions FROM promo_codes WHERE code = $1`, code).Scan(&count, &m); err != nil {
		h.t.Fatal(err)
	}
	if m != nil {
		max = *m
	}
	return count, max
}

func (h *harness) redemptionStatus(code string) (status string, used int64, discount int64) {
	h.t.Helper()
	if err := h.owner.QueryRow(context.Background(), `SELECT status, periods_used, discount_kurus FROM promo_redemptions
		WHERE tenant_id = $1 AND code = $2 ORDER BY created_at DESC LIMIT 1`, h.tenantID, code).Scan(&status, &used, &discount); err != nil {
		h.t.Fatal(err)
	}
	return status, used, discount
}

// redeemAs redeems a code through the service (no session needed).
func (h *harness) redeemAs(code string) error {
	_, err := h.svc.billing.Redeem(tenant.WithID(context.Background(), h.tenantID), nil, code)
	return err
}

func errCodeOf(err error) string {
	var e *apperr.Error
	if errors.As(err, &e) {
		return e.Code
	}
	if err != nil {
		return err.Error()
	}
	return ""
}

func TestPromoCodesDiscounts(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(start)
	fake := h.fakePaytr()
	h.enablePaytr(nil)

	hc := h.tenant("codeco")
	owner := hc.setupOwnerAs("owner@codeco.test")
	trialEnd := start.Add(3 * 24 * time.Hour)
	hc.setSubscription("trial", &trialEnd, "growth")
	hc.billingProfile(owner)

	t.Run("the platform admin creates codes; codes are unique and case-insensitive", func(t *testing.T) {
		c := h.createCode("bahar25", map[string]any{"kind": "percent", "percent": "25", "duration": "repeating", "duration_periods": 2,
			"plan_keys": []string{"growth"}, "cycles": []string{"monthly"}})
		if c["code"] != "BAHAR25" || c["state"] != "active" || c["percent"] != "25" || c["redemption_count"] != float64(0) {
			t.Fatalf("code: %v", c)
		}
		h.expect(h.adminDo(call{method: "POST", path: "/billing/codes", body: map[string]any{"code": "Bahar25",
			"rules": map[string]any{"kind": "fixed", "amount": "10.00", "duration": "once"}}}), 409, "CODE_EXISTS")
		h.expect(h.adminDo(call{method: "POST", path: "/billing/codes", body: map[string]any{"code": "BADPCT",
			"rules": map[string]any{"kind": "percent", "percent": "0", "duration": "once"}}}), 422, "VALIDATION_ERROR")
		h.expect(h.adminDo(call{method: "POST", path: "/billing/codes", body: map[string]any{"code": "NOPLAN",
			"rules": map[string]any{"kind": "fixed", "amount": "10.00", "duration": "once", "plan_keys": []string{"nope"}}}}), 422, "VALIDATION_ERROR")
		h.createCode("ILK100", map[string]any{"kind": "fixed", "amount": "100.00", "duration": "once", "first_purchase_only": true})
		h.createCode("ESKI", map[string]any{"kind": "percent", "percent": "10", "duration": "once", "ends_at": start.Add(-time.Hour)})
		h.createCode("YAKINDA", map[string]any{"kind": "percent", "percent": "10", "duration": "once", "starts_at": start.Add(48 * time.Hour)})
		h.createCode("BUYUK", map[string]any{"kind": "percent", "percent": "10", "duration": "once", "min_amount": "5000.00"})
		if h.ownerCount("SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.code_create'") != 5 {
			t.Fatal("code creation not audited")
		}
		// A workspace cannot reach the admin operations.
		r := hc.do(call{method: "GET", path: "/api/v1/platform/billing/codes", token: owner})
		if r.status != 401 && r.status != 403 && r.status != 404 {
			t.Fatalf("workspace listed codes: %d", r.status)
		}
		// The application role cannot read codes at all.
		if _, err := h.pool.Exec(hc.ctx(), `SELECT 1 FROM promo_codes`); err == nil {
			t.Fatal("the application role read promo_codes")
		}
	})

	t.Run("preview: the discount before VAT, per plan", func(t *testing.T) {
		r := hc.do(call{method: "POST", path: "/api/v1/billing/codes/preview", token: owner, body: map[string]any{"code": " bahar25 ",
			"billing_cycle": "monthly", "plans": []any{map[string]any{"plan_key": "growth"}, map[string]any{"plan_key": "starter"}}}})
		hc.expect(r, 200, "")
		q := r.data()["quotes"].([]any)
		g, s := q[0].(map[string]any), q[1].(map[string]any)
		// 2,990 − 25 % = 2,242.50; VAT 20 % on that = 448.50.
		if g["applicable"] != true || g["price"] != "2990.00" || g["discount"] != "747.50" || g["net"] != "2242.50" || g["vat"] != "448.50" ||
			g["total"] != "2691.00" {
			t.Fatalf("growth quote: %v", g)
		}
		if s["applicable"] != false || s["reason"] != billing.CodeNotApplicable || s["discount"] != "0.00" {
			t.Fatalf("starter quote: %v", s)
		}
		for code, want := range map[string]string{"NOSUCH": billing.CodeNotFound, "ESKI": billing.CodeExpired, "YAKINDA": billing.CodeNotStarted,
			"x": billing.CodeNotFound} {
			r := hc.do(call{method: "POST", path: "/api/v1/billing/codes/preview", token: owner, body: map[string]any{"code": code}})
			if r.errCode() != want {
				t.Errorf("%s: %d %s, want %s", code, r.status, r.errCode(), want)
			}
		}
		if r := hc.do(call{method: "POST", path: "/api/v1/billing/codes/preview", token: owner, body: map[string]any{"code": "NOSUCH"}}); r.status != 404 {
			t.Fatalf("unknown code: %d", r.status)
		}
	})

	t.Run("a code for another plan, cycle or below its minimum is refused", func(t *testing.T) {
		before := hc.count("SELECT count(*) FROM proformas")
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "growth",
			"billing_cycle": "yearly", "discount_code": "BAHAR25"}}), 409, billing.CodeNotApplicable)
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "starter",
			"billing_cycle": "monthly", "discount_code": "BAHAR25"}}), 409, billing.CodeNotApplicable)
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "growth",
			"billing_cycle": "monthly", "discount_code": "BUYUK"}}), 409, billing.CodeNotApplicable)
		if hc.count("SELECT count(*) FROM proformas") != before {
			t.Fatal("a refused code left a proforma")
		}
		if n, _ := h.codeRow("BAHAR25"); n != 0 {
			t.Fatalf("a refused code counted %d", n)
		}
	})

	var pfID string
	t.Run("choosing a plan with a code: a discount line before VAT; voiding releases it", func(t *testing.T) {
		r := hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "growth",
			"billing_cycle": "monthly", "discount_code": "bahar25"}})
		hc.expect(r, 200, "")
		f := r.data()["proforma"].(map[string]any)
		lines := f["lines"].([]any)
		dl := lines[len(lines)-1].(map[string]any)
		if f["net"] != "2242.50" || f["vat"] != "448.50" || f["total"] != "2691.00" || f["discount"] != "747.50" ||
			dl["kind"] != "discount" || dl["net"] != "-747.50" || !strings.Contains(dl["description_tr"].(string), "BAHAR25") ||
			lines[0].(map[string]any)["kind"] != "item" || lines[0].(map[string]any)["net"] != "2990.00" {
			t.Fatalf("proforma: %v", f)
		}
		if st, _, _ := hc.redemptionStatus("BAHAR25"); st != billing.RedemptionReserved {
			t.Fatalf("redemption %s", st)
		}
		if n, _ := h.codeRow("BAHAR25"); n != 1 {
			t.Fatalf("count %d", n)
		}
		// Choosing again replaces the proforma: the reservation is released
		// and taken again; without the code the new proforma has none.
		r = hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
		hc.expect(r, 200, "")
		if r.data()["proforma"].(map[string]any)["discount"] != "0.00" || r.data()["proforma"].(map[string]any)["total"] != "3588.00" {
			t.Fatalf("without the code: %s", r.raw)
		}
		if n, _ := h.codeRow("BAHAR25"); n != 0 {
			t.Fatalf("not released: count %d", n)
		}
		if st, _, _ := hc.redemptionStatus("BAHAR25"); st != billing.RedemptionReleased {
			t.Fatalf("redemption %s", st)
		}
		r = hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "growth",
			"billing_cycle": "monthly", "discount_code": "BAHAR25"}})
		hc.expect(r, 200, "")
		pfID = r.data()["proforma"].(map[string]any)["id"].(string)
		// One discount at a time: another discount code is refused.
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/billing/codes/preview", token: owner, body: map[string]any{"code": "ILK100"}}),
			409, billing.CodeNotStackable)
		if hc.count("SELECT count(*) FROM audit_logs WHERE action = 'billing.code_release'") != 1 {
			t.Fatal("release not audited")
		}
	})

	t.Run("PayTR charges the discounted total; the invoice carries the discount", func(t *testing.T) {
		r := hc.do(call{method: "POST", path: "/api/v1/billing/proformas/" + pfID + "/card-checkout", token: owner, body: map[string]any{"store_card": true}})
		hc.expect(r, 201, "")
		oid, iframe := r.data()["merchant_oid"].(string), r.data()["iframe_url"].(string)
		if r.data()["amount"] != "2691.00" {
			t.Fatalf("checkout: %s", r.raw)
		}
		if o, ok := fake.Order(oid); !ok || o.Kurus != 269100 {
			t.Fatalf("PayTR order: %+v", o)
		}
		payOnFakePage(t, iframe, "success", true)
		if f := hc.proforma(owner, pfID); f["status"] != "paid" {
			t.Fatalf("proforma: %v", f)
		}
		inv := hc.do(call{method: "GET", path: "/api/v1/billing/invoices", token: owner})
		hc.expect(inv, 200, "")
		i := inv.list()[0].(map[string]any)
		if i["discount"] != "747.50" || i["net"] != "2242.50" || i["total"] != "2691.00" {
			t.Fatalf("invoice: %v", i)
		}
		st, used, disc := hc.redemptionStatus("BAHAR25")
		if st != billing.RedemptionActive || used != 1 || disc != 74750 {
			t.Fatalf("redemption %s %d %d", st, used, disc)
		}
		list := hc.do(call{method: "GET", path: "/api/v1/billing/codes", token: owner})
		hc.expect(list, 200, "")
		if x := list.list()[0].(map[string]any); x["code"] != "BAHAR25" || x["status"] != "active" || x["periods_total"] != float64(2) ||
			x["discount_total"] != "747.50" {
			t.Fatalf("codes: %s", list.raw)
		}
		if len(hc.billingOverview(owner)["cards"].([]any)) != 1 {
			t.Fatal("the card was not stored")
		}
	})

	t.Run("the first-purchase rule refuses a company that paid", func(t *testing.T) {
		hn := h.tenant("codenew")
		if err := hn.redeemAs("ILK100"); errCodeOf(err) != billing.CodeNotApplicable {
			// A new company may not redeem a discount outside a plan choice either.
			t.Fatalf("new company: %v", err)
		}
		// codeco paid: the first-purchase code does not apply (one
		// discount is active too; the first purchase is checked first).
		_, err := h.svc.billing.Preview(hc.ctx(), apiPreview("ILK100"))
		if c := errCodeOf(err); c != billing.CodeNotApplicable {
			t.Fatalf("paid company: %v", err)
		}
	})

	t.Run("automatic renewal: the discount applies to its N periods, then stops", func(t *testing.T) {
		hc.expect(hc.do(call{method: "PUT", path: "/api/v1/billing/auto-renew", token: owner, body: map[string]any{"enabled": true}}), 200, "")
		end := subPeriodEnd(t, hc, owner)
		clk.set(end.AddDate(0, 0, -10))
		res := hc.billingTick()
		if len(res.Issued) != 1 {
			t.Fatalf("renewal 1: %+v", res)
		}
		var total, discount int64
		if err := h.owner.QueryRow(context.Background(), `SELECT total_kurus, discount_kurus FROM proformas WHERE tenant_id = $1 AND renewal AND status <> 'void'
			ORDER BY created_at DESC LIMIT 1`, hc.tenantID).Scan(&total, &discount); err != nil || total != 269100 || discount != 74750 {
			t.Fatalf("renewal 1: total %d discount %d %v", total, discount, err)
		}
		clk.set(end.AddDate(0, 0, -3).Add(time.Minute))
		if res := hc.billingTick(); len(res.Charges) != 1 {
			t.Fatalf("no charge: %+v", res)
		}
		if n := h.ownerCount("SELECT count(*) FROM card_payments WHERE tenant_id = '" + hc.tenantID.String() + "' AND kind = 'recurring' AND status = 'paid' AND amount_kurus = 269100"); n != 1 {
			t.Fatalf("recurring charges at the discounted total: %d", n)
		}
		st, used, disc := hc.redemptionStatus("BAHAR25")
		if st != billing.RedemptionCompleted || used != 2 || disc != 2*74750 {
			t.Fatalf("after 2 periods: %s %d %d", st, used, disc)
		}
		// The third period is at the list price.
		end = subPeriodEnd(t, hc, owner)
		clk.set(end.AddDate(0, 0, -10))
		if res := hc.billingTick(); len(res.Issued) != 1 {
			t.Fatalf("renewal 2: %+v", res)
		}
		if err := h.owner.QueryRow(context.Background(), `SELECT total_kurus, discount_kurus FROM proformas WHERE tenant_id = $1 AND renewal AND status <> 'void'
			ORDER BY created_at DESC LIMIT 1`, hc.tenantID).Scan(&total, &discount); err != nil || total != 358800 || discount != 0 {
			t.Fatalf("renewal 2: total %d discount %d %v", total, discount, err)
		}
	})

	t.Run("a discount redeemed during a paid period re-issues the open renewal", func(t *testing.T) {
		h.createCode("SADIK", map[string]any{"kind": "fixed", "amount": "500.00", "duration": "forever"})
		r := hc.do(call{method: "POST", path: "/api/v1/billing/codes/redeem", token: owner, body: map[string]any{"code": "sadik"}})
		hc.expect(r, 201, "")
		if r.data()["status"] != "active" || r.data()["periods_total"] != nil {
			t.Fatalf("redeem: %s", r.raw)
		}
		var total, discount int64
		if err := h.owner.QueryRow(context.Background(), `SELECT total_kurus, discount_kurus FROM proformas WHERE tenant_id = $1 AND renewal AND status <> 'void'
			ORDER BY created_at DESC LIMIT 1`, hc.tenantID).Scan(&total, &discount); err != nil || discount != 50000 || total != 298800 {
			t.Fatalf("re-issued renewal: total %d discount %d %v", total, discount, err)
		}
		// The plan change endpoint refuses a code during a paid period.
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "pro",
			"billing_cycle": "monthly", "discount_code": "BAHAR25"}}), 409, billing.CodeNotApplicable)
	})

	t.Run("the platform admin sees redemptions and what they gave, releases one, exports CSV", func(t *testing.T) {
		r := h.adminDo(call{method: "GET", path: "/billing/code-redemptions?tenant_id=" + hc.tenantID.String()})
		h.expect(r, 200, "")
		var sadik string
		for _, x := range r.list() {
			m := x.(map[string]any)
			if m["code"] == "SADIK" {
				sadik = m["id"].(string)
				if m["tenant"].(map[string]any)["slug"] != "codeco" {
					t.Fatalf("redemption: %v", m)
				}
			}
		}
		st := h.adminDo(call{method: "GET", path: "/billing/codes/stats"})
		h.expect(st, 200, "")
		if st.data()["discount_total"] != "1495.00" || len(st.data()["by_code"].([]any)) == 0 {
			t.Fatalf("stats: %s", st.raw)
		}
		rel := h.adminDo(call{method: "POST", path: "/billing/code-redemptions/" + sadik + "/release", body: map[string]any{"reason": "goodwill ended"}})
		h.expect(rel, 200, "")
		if rel.data()["status"] != "released" {
			t.Fatalf("release: %s", rel.raw)
		}
		h.expect(h.adminDo(call{method: "POST", path: "/billing/code-redemptions/" + sadik + "/release", body: map[string]any{"reason": "again"}}),
			409, "REDEMPTION_RELEASED")
		if h.ownerCount("SELECT count(*) FROM platform_audit_logs WHERE action = 'tenant.code_release'") < 1 {
			t.Fatal("release not in the platform audit log")
		}
		codes := h.adminDo(call{method: "GET", path: "/billing/codes?q=bahar"})
		h.expect(codes, 200, "")
		if c := codes.list()[0].(map[string]any); c["discount_total"] != "1495.00" || c["redemption_count"] != float64(1) {
			t.Fatalf("code list: %v", c)
		}
		// Switching a code off: no new redemption.
		id := codes.list()[0].(map[string]any)["id"].(string)
		up := h.adminDo(call{method: "PUT", path: "/billing/codes/" + id, body: map[string]any{"active": false, "plan_keys": []string{"growth"},
			"cycles": []string{"monthly"}, "starts_at": nil, "ends_at": nil, "max_redemptions": nil, "per_company_limit": 1,
			"first_purchase_only": false, "min_amount": nil, "note": "closed"}})
		h.expect(up, 200, "")
		if up.data()["state"] != "inactive" || up.data()["discount_total"] != "1495.00" {
			t.Fatalf("update: %s", up.raw)
		}
		ho := h.tenant("codeoff")
		if _, err := h.svc.billing.Preview(ho.ctx(), apiPreview("BAHAR25")); errCodeOf(err) != billing.CodeInactive {
			t.Fatalf("inactive code: %v", err)
		}
		code, body, hdr := h.uploadAt(adminHost, h.platformSession(), "GET", "/api/v1/platform/billing/codes/export", "", nil)
		if code != 200 || !strings.HasPrefix(hdr.Get("Content-Type"), "text/csv") || !strings.Contains(string(body), "BAHAR25") ||
			!strings.HasPrefix(string(body), "code,batch,kind") {
			t.Fatalf("csv: %d %s", code, body)
		}
	})
}

func TestPromoCodesLimitsAndBonuses(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(start)

	t.Run("a total limit holds under parallel redemptions", func(t *testing.T) {
		h.createCode("KREDI50", map[string]any{"kind": "ai_credits", "credits": 50, "max_redemptions": 3})
		const n = 8
		tenants := make([]*harness, n)
		for i := range tenants {
			tenants[i] = h.tenant("par" + string(rune('a'+i)))
		}
		var wg sync.WaitGroup
		errs := make([]error, n)
		for i, x := range tenants {
			wg.Add(1)
			go func() {
				defer wg.Done()
				errs[i] = x.redeemAs("kredi50")
			}()
		}
		wg.Wait()
		ok, limited := 0, 0
		for _, err := range errs {
			switch errCodeOf(err) {
			case "":
				ok++
			case billing.CodeLimitReached:
				limited++
			default:
				t.Errorf("unexpected: %v", err)
			}
		}
		if cnt, _ := h.codeRow("KREDI50"); ok != 3 || limited != n-3 || cnt != 3 {
			t.Fatalf("%d redeemed, %d limited, count %d", ok, limited, cnt)
		}
		if h.ownerCount("SELECT count(*) FROM promo_redemptions WHERE code = 'KREDI50'") != 3 {
			t.Fatal("redemption rows")
		}
	})

	t.Run("a per-company limit holds under parallel redemptions", func(t *testing.T) {
		h.createCode("KREDI25", map[string]any{"kind": "ai_credits", "credits": 25, "per_company_limit": 2})
		hp := h.tenant("percomp")
		var wg sync.WaitGroup
		errs := make([]error, 6)
		for i := range errs {
			wg.Add(1)
			go func() {
				defer wg.Done()
				errs[i] = hp.redeemAs("KREDI25")
			}()
		}
		wg.Wait()
		ok := 0
		for _, err := range errs {
			if err == nil {
				ok++
			} else if errCodeOf(err) != billing.CodeAlreadyUsed {
				t.Errorf("unexpected: %v", err)
			}
		}
		var granted int64
		if err := h.owner.QueryRow(context.Background(), `SELECT coalesce(sum(granted), 0) FROM ai_credit_lots WHERE tenant_id = $1 AND source = 'grant'`,
			hp.tenantID).Scan(&granted); err != nil || ok != 2 || granted != 2*25*1000 {
			t.Fatalf("%d redeemed, credit lots %d %v", ok, granted, err)
		}
	})

	t.Run("expiry: the code's window follows the clock", func(t *testing.T) {
		h.createCode("HAFTA", map[string]any{"kind": "ai_credits", "credits": 10, "starts_at": start.Add(time.Hour), "ends_at": start.Add(7 * 24 * time.Hour)})
		hx := h.tenant("expco")
		if err := hx.redeemAs("HAFTA"); errCodeOf(err) != billing.CodeNotStarted {
			t.Fatalf("before: %v", err)
		}
		clk.set(start.Add(8 * 24 * time.Hour))
		if err := hx.redeemAs("HAFTA"); errCodeOf(err) != billing.CodeExpired {
			t.Fatalf("after: %v", err)
		}
		clk.set(start.Add(2 * time.Hour))
		if err := hx.redeemAs("HAFTA"); err != nil {
			t.Fatalf("inside: %v", err)
		}
		clk.set(start)
	})

	t.Run("AI credits land in the company's balance; the message balance is retired", func(t *testing.T) {
		hb := h.tenant("bonusco")
		h.createCode("KREDI500", map[string]any{"kind": "ai_credits", "credits": 500})
		if err := hb.redeemAs("kredi500"); err != nil {
			t.Fatal(err)
		}
		// No new message balance code: every company pays Meta itself.
		h.expect(h.adminDo(call{method: "POST", path: "/billing/codes",
			body: map[string]any{"code": "BAKIYE100", "rules": map[string]any{"kind": "message_balance", "amount": "100.00"}}}), 422, "VALIDATION_ERROR")
		// One made before the retirement is no longer valid, and grants nothing.
		h.createCode("ESKIBAKIYE", map[string]any{"kind": "ai_credits", "credits": 1})
		if _, err := h.owner.Exec(context.Background(), `UPDATE promo_codes SET kind = 'message_balance', credits = NULL, amount_kurus = 10000
			WHERE code = 'ESKIBAKIYE'`); err != nil {
			t.Fatal(err)
		}
		if err := hb.redeemAs("ESKIBAKIYE"); errCodeOf(err) != billing.CodeInactive {
			t.Fatalf("legacy message balance code: %v", err)
		}
		var granted int64
		if err := h.owner.QueryRow(context.Background(), `SELECT coalesce(sum(granted), 0) FROM ai_credit_lots WHERE tenant_id = $1 AND source = 'grant'`,
			hb.tenantID).Scan(&granted); err != nil || granted != 500*1000 {
			t.Fatalf("credit lots %d %v", granted, err)
		}
		if hb.wallet() != 0 {
			t.Fatalf("wallet %d", hb.wallet())
		}
		if err := hb.redeemAs("KREDI500"); errCodeOf(err) != billing.CodeAlreadyUsed {
			t.Fatalf("twice: %v", err)
		}
		if hb.count("SELECT count(*) FROM audit_logs WHERE action = 'billing.code_redeem'") != 1 {
			t.Fatal("redemptions not audited")
		}
	})

	t.Run("trial days extend a trial, restart an ended one, never a paying company", func(t *testing.T) {
		h.createCode("UZAT14", map[string]any{"kind": "trial_days", "days": 14, "per_company_limit": 2})
		ht := h.tenant("trialco")
		trialEnd := start.Add(2 * 24 * time.Hour)
		ht.setSubscription("trial", &trialEnd, "growth")
		if err := ht.redeemAs("UZAT14"); err != nil {
			t.Fatal(err)
		}
		var ends time.Time
		if err := h.owner.QueryRow(context.Background(), `SELECT trial_ends_at FROM tenants WHERE id = $1`, ht.tenantID).Scan(&ends); err != nil ||
			!ends.Equal(trialEnd.AddDate(0, 0, 14)) {
			t.Fatalf("trial end %v %v", ends, err)
		}
		// The trial ends unpaid → read-only; the code starts it again.
		clk.set(ends.Add(time.Minute))
		ht.billingTick()
		if ht.subStatus() != billing.StatusReadOnly {
			t.Fatalf("status %s", ht.subStatus())
		}
		if err := ht.redeemAs("UZAT14"); err != nil {
			t.Fatal(err)
		}
		if ht.subStatus() != billing.StatusTrial || h.svc.billing.ReadOnlyTenant(context.Background(), ht.tenantID) {
			t.Fatalf("status %s after the code", ht.subStatus())
		}
		clk.set(start)
		ha := h.tenant("activeco")
		ha.setSubscription("active", nil, "growth")
		if err := ha.redeemAs("UZAT14"); errCodeOf(err) != billing.CodeNotApplicable {
			t.Fatalf("active company: %v", err)
		}
		if n, _ := h.codeRow("UZAT14"); n != 2 {
			t.Fatalf("count %d", n)
		}
	})

	t.Run("a feature for N days: on with the code, off when it ends", func(t *testing.T) {
		h.createCode("APIDENE", map[string]any{"kind": "feature", "feature": "public_api", "days": 3})
		hf := h.tenant("featco")
		hf.setSubscription("active", nil, "starter")
		has := func() bool {
			p, err := h.svc.planDB.Limits(context.Background(), hf.tenantID)
			if err != nil {
				t.Fatal(err)
			}
			return p.Features[entitlements.PublicAPI]
		}
		if has() {
			t.Fatal("starter has the public API already")
		}
		h.expect(h.adminDo(call{method: "POST", path: "/billing/codes", body: map[string]any{"code": "BADFEAT",
			"rules": map[string]any{"kind": "feature", "feature": "teleport", "days": 3}}}), 422, "VALIDATION_ERROR")
		if err := hf.redeemAs("APIDENE"); err != nil {
			t.Fatal(err)
		}
		if !has() {
			t.Fatal("the feature is not on")
		}
		// Another company's plan is untouched.
		fo := h.tenant("featother")
		fo.setSubscription("active", nil, "starter")
		if p, _ := h.svc.planDB.Limits(context.Background(), fo.tenantID); p.Features[entitlements.PublicAPI] {
			t.Fatal("the grant leaked to another company")
		}
		h.svc.planDB.SetClock(func() time.Time { return time.Now().Add(4 * 24 * time.Hour) })
		defer h.svc.planDB.SetClock(time.Now)
		if has() {
			t.Fatal("the feature outlived its days")
		}
		// The application role reads grants but cannot write them.
		if _, err := h.pool.Exec(hf.ctx(), `INSERT INTO tenant_feature_grants (feature, starts_at, expires_at, source) VALUES ('x', now(), now() + interval '1 day', 'admin')`); err == nil {
			t.Fatal("the application role granted a feature")
		}
	})

	t.Run("a batch generates unique codes, exports them and switches them off", func(t *testing.T) {
		r := h.adminDo(call{method: "POST", path: "/billing/code-batches", body: map[string]any{"name": "Fuar 2026", "prefix": "fuar", "count": 1500,
			"rules": map[string]any{"kind": "ai_credits", "credits": 20, "max_redemptions": 1}}})
		h.expect(r, 201, "")
		b := r.data()
		if b["codes"] != float64(1500) || b["prefix"] != "FUAR" {
			t.Fatalf("batch: %s", r.raw)
		}
		var total, distinct int
		if err := h.owner.QueryRow(context.Background(), `SELECT count(*), count(DISTINCT code) FROM promo_codes WHERE batch_id = $1 AND code LIKE 'FUAR-%'`,
			b["id"]).Scan(&total, &distinct); err != nil || total != 1500 || distinct != 1500 {
			t.Fatalf("codes %d distinct %d %v", total, distinct, err)
		}
		code, body, _ := h.uploadAt(adminHost, h.platformSession(), "GET", "/api/v1/platform/billing/codes/export?batch_id="+b["id"].(string), "", nil)
		if lines := strings.Count(strings.TrimSpace(string(body)), "\n"); code != 200 || lines != 1500 || !strings.Contains(string(body), "Fuar 2026") {
			t.Fatalf("csv: %d, %d lines", code, lines)
		}
		var one string
		if err := h.owner.QueryRow(context.Background(), `SELECT code FROM promo_codes WHERE batch_id = $1 LIMIT 1`, b["id"]).Scan(&one); err != nil {
			t.Fatal(err)
		}
		hb := h.tenant("batchco")
		if err := hb.redeemAs(strings.ToLower(one)); err != nil {
			t.Fatal(err)
		}
		if err := h.tenant("batchco2").redeemAs(one); errCodeOf(err) != billing.CodeLimitReached {
			t.Fatalf("single-use: %v", err)
		}
		h.expect(h.adminDo(call{method: "PUT", path: "/billing/code-batches/" + b["id"].(string), body: map[string]any{"active": false}}), 200, "")
		var other string
		if err := h.owner.QueryRow(context.Background(), `SELECT code FROM promo_codes WHERE batch_id = $1 AND code <> $2 LIMIT 1`, b["id"], one).Scan(&other); err != nil {
			t.Fatal(err)
		}
		if err := hb.redeemAs(other); errCodeOf(err) != billing.CodeInactive {
			t.Fatalf("switched-off batch: %v", err)
		}
		list := h.adminDo(call{method: "GET", path: "/billing/code-batches"})
		h.expect(list, 200, "")
		if x := list.list()[0].(map[string]any); x["active"] != false || x["redemptions"] != float64(1) {
			t.Fatalf("batches: %v", x)
		}
	})

	t.Run("grants for the referral programme: GrantReward in its own transaction", func(t *testing.T) {
		hr := h.tenant("refco")
		g, err := h.svc.billing.GrantReward(context.Background(), hr.tenantID, rewardCredits(30), rewardSource())
		if err != nil || g.Credits != 30 {
			t.Fatalf("grant: %+v %v", g, err)
		}
		if hr.count("SELECT count(*) FROM audit_logs WHERE action = 'billing.reward'") != 1 {
			t.Fatal("reward not audited")
		}
	})
}

func apiPreview(code string) api.PromoCodePreviewRequest {
	return api.PromoCodePreviewRequest{Code: code}
}

func rewardCredits(n int64) rewards.Reward {
	return rewards.Reward{Kind: rewards.AICredits, Credits: n}
}

func rewardSource() rewards.Source {
	id := uuid.New()
	return rewards.Source{Kind: rewards.SourceReferral, ID: &id, Label: "referral test"}
}
