//go:build integration

package app

import (
	"context"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
)

// Prices in dollars, the changeover from lira and managed taxes
// (docs/BILLING.md "Currency", "The changeover", "Taxes").

// liraProforma turns an open growth proforma into one of before the
// changeover: 2,990 TL + 20 %.
func (h *harness) liraProforma(id string) {
	h.t.Helper()
	tag, err := h.owner.Exec(context.Background(), `UPDATE proformas SET currency = 'TRY', net_kurus = 299000, vat_rate_bp = 2000, vat_kurus = 59800, total_kurus = 358800,
		tax_exemption_code = NULL, tax_exemption_note = '' WHERE id = $1`, id)
	if err != nil || tag.RowsAffected() != 1 {
		h.t.Fatalf("lira proforma: %v %v", tag, err)
	}
}

func (h *harness) choosePlan(token, key string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: token, body: map[string]any{"plan_key": key, "billing_cycle": "monthly"}})
	h.expect(r, 200, "")
	f, _ := r.data()["proforma"].(map[string]any)
	return f
}

func (h *harness) cardCheckout(token, proforma string, body map[string]any) (oid, iframe string) {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/billing/proformas/" + proforma + "/card-checkout", token: token, body: body})
	h.expect(r, 201, "")
	return r.data()["merchant_oid"].(string), r.data()["iframe_url"].(string)
}

func callbackIn(currency, oid, minor string) url.Values {
	f := signedCallback(oid, "success", minor)
	if currency == "" {
		f.Del("currency")
	} else {
		f.Set("currency", currency)
	}
	return f
}

func TestBillingChangeoverFromLira(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(start)
	fake := h.fakePaytr()
	h.enablePaytr(nil)
	hc := h.tenant("changeco")
	owner := hc.setupOwnerAs("owner@changeco.test")
	trialEnd := start.Add(3 * 24 * time.Hour)
	hc.setSubscription("trial", &trialEnd, "growth")
	hc.foreignProfile(owner)

	t.Run("a lira proforma is paid in lira, with the card that renews it", func(t *testing.T) {
		f := hc.choosePlan(owner, "growth")
		id := f["id"].(string)
		hc.liraProforma(id)
		f = hc.proforma(owner, id)
		if f["currency"] != "TRY" || f["due"] != "3588.00" {
			t.Fatalf("proforma: %v", f)
		}
		oid, iframe := hc.cardCheckout(owner, id, map[string]any{"store_card": true})
		if o, _ := fake.Order(oid); o.Kurus != 358800 || o.Currency != "TL" {
			t.Fatalf("order: %+v", o)
		}
		// The same number in dollars is another payment.
		if code, _ := h.postCallback(callbackIn("USD", oid, "358800")); code != 500 {
			t.Fatalf("dollars for a lira order answered %d", code)
		}
		payOnFakePage(t, iframe, "success", true)
		if f := hc.proforma(owner, id); f["status"] != "paid" {
			t.Fatalf("not paid: %v", f)
		}
		inv := hc.do(call{method: "GET", path: "/api/v1/billing/invoices", token: owner}).list()[0].(map[string]any)
		if inv["currency"] != "TRY" || inv["total"] != "3588.00" || inv["tax_rate_percent"] != "20" {
			t.Fatalf("invoice: %v", inv)
		}
	})

	t.Run("an open lira renewal is charged in lira, the next one in dollars", func(t *testing.T) {
		hc.expect(hc.do(call{method: "PUT", path: "/api/v1/billing/auto-renew", token: owner, body: map[string]any{"enabled": true}}), 200, "")
		for i, want := range []struct {
			currency string
			minor    int64
		}{{"TL", 358800}, {"USD", 6900}} {
			end := subPeriodEnd(t, hc, owner)
			clk.set(end.AddDate(0, 0, -10))
			if res := hc.billingTick(); len(res.Issued) != 1 {
				t.Fatalf("renewal %d: %+v", i, res)
			}
			open := hc.billingOverview(owner)["open_proformas"].([]any)[0].(map[string]any)
			if open["currency"] != "USD" || open["total"] != "69.00" || open["tax_exemption_code"] != "302" {
				t.Fatalf("renewal %d issued after the changeover: %v", i, open)
			}
			if i == 0 { // as if it had been issued the day before
				hc.liraProforma(open["id"].(string))
			}
			clk.set(end.AddDate(0, 0, -3).Add(time.Minute))
			if res := hc.billingTick(); len(res.Charges) != 1 {
				t.Fatalf("charge %d: %+v", i, res)
			}
			var found bool
			for _, o := range fake.Orders() {
				found = found || o.Recurring && o.Currency == want.currency && o.Kurus == want.minor
			}
			if f := hc.proforma(owner, open["id"].(string)); !found || f["status"] != "paid" {
				t.Fatalf("renewal %d: %v, orders %+v", i, f, fake.Orders())
			}
			if got := subPeriodEnd(t, hc, owner); !got.After(end) {
				t.Fatalf("renewal %d did not extend", i)
			}
		}
		if hc.count("SELECT count(*) FROM card_payments c JOIN proformas p ON p.id = c.proforma_id WHERE c.currency <> p.currency") != 0 {
			t.Fatal("a payment in another currency than its proforma")
		}
	})

	t.Run("an upgrade after a lira period is prorated on dollar prices", func(t *testing.T) {
		s := sub(hc.billingOverview(owner))
		ps, _ := time.Parse(time.RFC3339, s["period_start"].(string))
		pe, _ := time.Parse(time.RFC3339, s["period_end"].(string))
		clk.set(ps.AddDate(0, 0, 12))
		f := hc.choosePlan(owner, "pro")
		want := billing.Prorate(14900-6900, clk.Now(), ps, pe)
		if f["currency"] != "USD" || f["net"] != billing.FormatKurus(want) || f["total"] != billing.FormatKurus(billing.Taxed(want, 0, false).Total) {
			t.Fatalf("upgrade: %v, want %d", f, want)
		}
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/billing/proformas/" + f["id"].(string) + "/cancel", token: owner}), 200, "")
	})

	t.Run("callbacks: the currency and the amount must be the order's, once", func(t *testing.T) {
		r := hc.do(call{method: "POST", path: "/api/v1/billing/proformas", token: owner, body: map[string]any{"kind": "ai_credits", "pack_key": "c1000"}})
		hc.expect(r, 201, "")
		id := r.data()["id"].(string)
		oid, iframe := hc.cardCheckout(owner, id, map[string]any{})
		// 14.00 TL is not 14.00 USD; PayTR's hash does not cover the currency.
		for _, f := range []url.Values{callbackIn("TL", oid, "1400"), callbackIn("", oid, "1400"), callbackIn("EUR", oid, "1400"), callbackIn("USD", oid, "1399")} {
			if code, body := h.postCallback(f); code != 500 || body == "OK" {
				t.Fatalf("%v answered %d %q", f, code, body)
			}
		}
		if hc.proforma(owner, id)["status"] != "open" {
			t.Fatal("a payment in another currency was applied")
		}
		if cbs := h.callbacks("?outcome=failed&merchant_oid=" + oid); len(cbs) != 4 || !strings.Contains(string(asJSON(cbs)), "TRY") {
			t.Fatalf("the admin does not see why: %v", cbs)
		}
		payOnFakePage(t, iframe, "success", false)
		for range 2 {
			if code, body := h.postCallback(callbackIn("USD", oid, "1400")); code != 200 || body != "OK" {
				t.Fatalf("answered %d %q", code, body)
			}
		}
		// Applied once.
		if hc.proforma(owner, id)["status"] != "paid" || hc.count("SELECT count(*) FROM billing_payments WHERE proforma_id = $1", id) != 1 {
			t.Fatal("the payment was not applied once")
		}
		// Refunds are in the order's currency.
		list := h.adminDo(call{method: "GET", path: "/billing/card-payments?status=paid&tenant_id=" + hc.tenantID.String()})
		h.expect(list, 200, "")
		for _, x := range list.list() {
			p := x.(map[string]any)
			if p["merchant_oid"] != oid {
				continue
			}
			if p["currency"] != "USD" || p["amount"] != "14.00" {
				t.Fatalf("card payment: %v", p)
			}
			path := "/billing/card-payments/" + p["id"].(string) + "/refund"
			h.expect(h.adminDo(call{method: "POST", path: path, body: map[string]any{"amount": "14.01", "reason": "too much"}}), 422, "VALIDATION_ERROR")
			r := h.adminDo(call{method: "POST", path: path, body: map[string]any{"amount": "12.34", "reason": "goodwill"}})
			h.expect(r, 200, "")
			if o, _ := fake.Order(oid); r.data()["refunded"] != "12.34" || o.Refunded != 1234 {
				t.Fatalf("refund: %s, PayTR %d", r.raw, o.Refunded)
			}
		}
	})

	t.Run("a late lira top-up becomes lira account credit", func(t *testing.T) {
		r := hc.do(call{method: "POST", path: "/api/v1/billing/proformas", token: owner, body: map[string]any{"kind": "ai_credits", "pack_key": "c1000"}})
		hc.expect(r, 201, "")
		id := r.data()["id"].(string)
		// A top-up of 1,000 TL + 20 % an earlier version issued (the message
		// balance is retired, docs/BILLING.md "Meta message fees").
		if _, err := h.owner.Exec(context.Background(), `UPDATE proformas SET kind = 'message_balance', ai_credits = NULL, pack_key = NULL, currency = 'TRY',
			net_kurus = 100000, vat_kurus = 20000, total_kurus = 120000, message_amount_kurus = 100000 WHERE id = $1`, id); err != nil {
			t.Fatal(err)
		}
		tr := h.adminDo(call{method: "POST", path: "/billing/transfers", body: map[string]any{"amount": "1200.00", "currency": "TRY",
			"received_on": time.Now().Format(time.DateOnly), "description": r.data()["reference"]}})
		h.expect(tr, 201, "")
		h.match(tr.data()["id"].(string), id)
		// Everything paid is kept as account credit in the proforma's currency.
		if n := h.ownerCount(`SELECT count(*) FROM billing_account_entries WHERE proforma_id = $1 AND currency = 'TRY' AND amount_kurus = 120000`, id); n != 1 {
			t.Fatalf("lira credit entries: %d", n)
		}
		if hc.count("SELECT count(*) FROM message_wallet_entries WHERE kind = 'top_up' AND currency = 'USD'") != 0 {
			t.Fatal("the message balance was topped up")
		}
	})

	t.Run("lira credit pays lira only until an admin converts it", func(t *testing.T) {
		if _, err := h.owner.Exec(context.Background(), `UPDATE subscriptions SET account_credit_kurus = 29200 WHERE tenant_id = $1`, hc.tenantID); err != nil {
			t.Fatal(err)
		}
		r := hc.do(call{method: "POST", path: "/api/v1/billing/proformas", token: owner, body: map[string]any{"kind": "ai_credits", "pack_key": "c1000"}})
		hc.expect(r, 201, "")
		id := r.data()["id"].(string)
		if r.data()["due"] != "14.00" {
			t.Fatalf("lira credit paid a dollar proforma: %s", r.raw)
		}
		// A lira transfer cannot pay it either.
		tr := h.adminDo(call{method: "POST", path: "/billing/transfers", body: map[string]any{"amount": "14.00", "currency": "TRY",
			"received_on": time.Now().Format(time.DateOnly), "description": r.data()["reference"]}})
		h.expect(tr, 201, "")
		h.expect(h.adminDo(call{method: "POST", path: "/billing/transfers/" + tr.data()["id"].(string) + "/match", body: map[string]any{"proforma_id": id}}), 409, "CURRENCY_MISMATCH")
		act := func(body map[string]any) resp {
			return h.adminDo(call{method: "POST", path: "/tenants/" + hc.tenantID.String() + "/billing/actions", body: body})
		}
		h.expect(act(map[string]any{"action": "convert_account_credit", "reason": "agreed"}), 422, "VALIDATION_ERROR")
		// 292 TL at 40 = 7.30 USD, applied to the open proforma at once.
		h.expect(act(map[string]any{"action": "convert_account_credit", "rate": "40", "reason": "agreed"}), 200, "")
		f := hc.proforma(owner, id)
		if s := sub(hc.billingOverview(owner)); s["account_credit_try"] != "0.00" || f["paid"] != "7.30" && s["account_credit"] != "7.30" {
			t.Fatalf("converted: %v %v", s, f)
		}
		if n := h.ownerCount(`SELECT count(*) FROM billing_account_entries WHERE tenant_id = $1 AND reason = 'conversion' AND note LIKE '%at 40%'
			AND ((currency = 'TRY' AND amount_kurus = -29200 AND balance_after = 0) OR (currency = 'USD' AND amount_kurus = 730 AND balance_after = 730))`, hc.tenantID); n != 2 {
			t.Fatalf("%d ledger entries", n)
		}
		h.expect(act(map[string]any{"action": "convert_account_credit", "rate": "40", "reason": "again"}), 409, "NO_TRY_CREDIT")
	})

	t.Run("a dollar invoice can carry its lira equivalent", func(t *testing.T) {
		var id string
		if err := h.owner.QueryRow(context.Background(), `SELECT i.id FROM invoices i WHERE i.tenant_id = $1 AND i.currency = 'USD' AND i.total_kurus = 6900 LIMIT 1`, hc.tenantID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		body := map[string]any{"official_number": "ABC2026000000001", "issued_on": "2026-12-04", "try_rate": "42.3833", "try_rate_on": "2026-12-03"}
		r := h.adminDo(call{method: "PATCH", path: "/billing/invoices/" + id, body: body})
		h.expect(r, 200, "")
		// 69.00 × 42.3833 = 2,924.44770
		if e := r.data()["try_equivalent"].(map[string]any); e["total"] != "2924.45" || e["rate"] != "42.3833" || e["rate_on"] != "2026-12-03" {
			t.Fatalf("equivalent: %v", e)
		}
	})
}

func TestTaxRates(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	h.useBillingClock(start)
	ht := h.tenant("taxco")
	owner := ht.setupOwnerAs("owner@taxco.test")
	ht.setSubscription("trial", ptrTime(start.Add(48*time.Hour)), "growth")
	rates := func() []any {
		r := h.adminDo(call{method: "GET", path: "/billing/tax-rates"})
		h.expect(r, 200, "")
		return r.list()
	}
	in := func(country any, name, pct string, def bool) map[string]any {
		return map[string]any{"country": country, "name": name, "rate_percent": pct, "valid_from": nil, "valid_to": nil, "is_default": def}
	}
	// Seeded: KDV 20 % in Türkiye (the default) and 0 % for every other
	// country, exempt as a service export (code 302).
	var tr string
	first := rates()
	for _, x := range first {
		r := x.(map[string]any)
		switch {
		case r["country"] == "TR" && r["is_default"] == true && r["rate_percent"] == "20" && r["exemption_code"] == nil:
			tr = r["id"].(string)
		case r["country"] == nil && r["is_default"] == false && r["rate_percent"] == "0" && r["exemption_code"] == "302" && r["name"] == "KDV":
		default:
			t.Fatalf("seeded rate: %v", r)
		}
	}
	if len(first) != 2 || tr == "" {
		t.Fatalf("seeded rates: %v", first)
	}

	// The last default cannot go, two rates of a country cannot overlap.
	h.expect(h.adminDo(call{method: "DELETE", path: "/billing/tax-rates/" + tr}), 409, billing.CodeTaxRequired)
	h.expect(h.adminDo(call{method: "PUT", path: "/billing/tax-rates/" + tr, body: in("TR", "KDV", "20", false)}), 409, billing.CodeTaxRequired)
	h.expect(h.adminDo(call{method: "POST", path: "/billing/tax-rates", body: in("TR", "KDV", "18", false)}), 409, billing.CodeTaxOverlap)
	h.expect(h.adminDo(call{method: "POST", path: "/billing/tax-rates", body: in("XX", "VAT", "18", false)}), 422, "VALIDATION_ERROR")
	de := h.adminDo(call{method: "POST", path: "/billing/tax-rates", body: in("DE", "MwSt.", "19", false)})
	h.expect(de, 201, "")
	if h.ownerCount("SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.tax_rate_create'") != 1 {
		t.Fatal("a new rate is not audited")
	}
	// Companies neither reach nor write them.
	if r := ht.do(call{method: "GET", path: "/api/v1/platform/billing/tax-rates", token: owner}); r.status != 404 {
		t.Fatalf("on a workspace host: %d", r.status)
	}
	for _, q := range []string{"UPDATE tax_rates SET rate_bp = 0", "DELETE FROM tax_rates", "INSERT INTO tax_rates (name, rate_bp) VALUES ('x', 0)"} {
		if _, err := h.pool.Exec(ht.ctx(), q); err == nil || !strings.Contains(err.Error(), "permission denied") {
			t.Errorf("%s: %v", q, err)
		}
	}

	profile := func(country, number string, status int) {
		t.Helper()
		r := ht.do(call{method: "PUT", path: "/api/v1/billing/profile", token: owner, body: map[string]any{"kind": "company", "title": "Beispiel GmbH",
			"country": country, "tax_number": number, "address": "Musterstr. 1", "city": "Berlin", "email": "rechnung@taxco.test"}})
		ht.expect(r, status, "")
	}
	// The country's tax, frozen on the document.
	profile("DE", "DE 123456789", 409)
	ht.setRegion("DE")
	profile("DE", "DE12", 422)
	profile("DE", "DE 123456789", 200)
	offer := ht.billingOverview(owner)["offer"].(map[string]any)["tax"].(map[string]any)
	if offer["name"] != "MwSt." || offer["rate_percent"] != "19" || offer["included"] != false {
		t.Fatalf("offer: %v", offer)
	}
	f := ht.choosePlan(owner, "growth")
	if f["tax_name"] != "MwSt." || f["tax_country"] != "DE" || f["net"] != "69.00" || f["vat"] != "13.11" || f["total"] != "82.11" {
		t.Fatalf("exclusive: %v", f)
	}
	h.expect(h.adminDo(call{method: "PUT", path: "/billing/tax-rates/" + de.data()["id"].(string), body: in("DE", "VAT", "7", false)}), 200, "")
	if again := ht.proforma(owner, f["id"].(string)); again["tax_name"] != "MwSt." || again["vat"] != "13.11" || again["vat_rate_percent"] != "19" {
		t.Fatalf("an issued proforma changed: %v", again)
	}

	// Prices that include the tax: the price is what is paid.
	st := h.adminDo(call{method: "GET", path: "/billing/settings"}).data()["pricing"].(map[string]any)
	st["prices_include_tax"] = true
	h.expect(h.adminDo(call{method: "PUT", path: "/billing/settings", body: map[string]any{"pricing": st}}), 200, "")
	ht.expect(ht.do(call{method: "POST", path: "/api/v1/billing/proformas/" + f["id"].(string) + "/cancel", token: owner}), 200, "")
	f = ht.choosePlan(owner, "growth")
	if f["prices_include_tax"] != true || f["total"] != "69.00" || f["net"] != "64.49" || f["vat"] != "4.51" || f["tax_name"] != "VAT" {
		t.Fatalf("inclusive: %v", f)
	}
	if code, pdf, _ := ht.uploadAt(ht.host, owner, "GET", "/api/v1/billing/proformas/"+f["id"].(string)+"/pdf", "", nil); code != 200 || !strings.HasPrefix(string(pdf), "%PDF") {
		t.Fatalf("pdf %d", code)
	}
	tx := h.transferIn("USD", "69.00", f["reference"].(string))
	h.match(tx["id"].(string), f["id"].(string))
	if f = ht.proforma(owner, f["id"].(string)); f["status"] != "paid" {
		t.Fatalf("paid: %v", f)
	}
	// Without a rate of its own a country gets every other country's rate:
	// exempt, with the exemption on the document. (The company moved: the
	// platform admin changed its region.)
	ht.setRegion("FR")
	profile("FR", "", 200)
	pack := ht.do(call{method: "POST", path: "/api/v1/billing/proformas", token: owner, body: map[string]any{"kind": "ai_credits", "pack_key": "c1000"}})
	ht.expect(pack, 201, "")
	if x := pack.data(); x["tax_name"] != "KDV" || x["total"] != "14.00" || x["net"] != "14.00" || x["vat"] != "0.00" || x["currency"] != "USD" ||
		x["tax_exemption_code"] != "302" || !strings.Contains(x["tax_exemption_note"].(string), "11/1-a") {
		t.Fatalf("other countries: %v", x)
	}
	tx = h.transferIn("USD", "14.00", pack.data()["reference"].(string))
	h.match(tx["id"].(string), pack.data()["id"].(string))
	if x := ht.proforma(owner, pack.data()["id"].(string)); x["status"] != "paid" {
		t.Fatalf("pack: %v", x)
	}
	// The website shows the same.
	p := h.do(call{method: "GET", path: "/api/v1/plans"}).list()[0].(map[string]any)["prices"].(map[string]any)
	if p["tax_included"] != true || p["tax_name"] != "KDV" || p["tax_rate"] != 0.0 || p["tax_rate_try"] != 0.2 || p["currency"] != "USD" {
		t.Fatalf("public prices: %v", p)
	}
	h.expect(h.adminDo(call{method: "DELETE", path: "/billing/tax-rates/" + de.data()["id"].(string)}), 204, "")
	if len(rates()) != 2 {
		t.Fatal("not deleted")
	}
}

// Buyers in Türkiye are priced, charged and invoiced in TL at the TL price
// rate; buyers abroad in dollars, exempt as a service export (docs/BILLING.md
// "Currency").
func TestTwoCurrencies(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	h.useBillingClock(start)
	ctx := context.Background()
	if _, err := h.owner.Exec(ctx, `DELETE FROM try_price_rates`); err != nil {
		t.Fatal(err)
	}
	h.svc.billing.InvalidateSettings()
	next := start.AddDate(0, 0, 15).Format(time.DateOnly)
	rates := func(body map[string]any, status int, code string) map[string]any {
		t.Helper()
		r := h.adminDo(call{method: "POST", path: "/billing/try-price-rates", body: body})
		h.expect(r, status, code)
		return r.data()
	}
	growthOf := func(o map[string]any) map[string]any {
		for _, p := range o["plans"].([]any) {
			if p.(map[string]any)["key"] == "growth" {
				return p.(map[string]any)
			}
		}
		return nil
	}
	public := func() (map[string]any, map[string]any) {
		r := h.do(call{method: "GET", path: "/api/v1/plans"})
		h.expect(r, 200, "")
		for _, p := range r.list() {
			if p.(map[string]any)["key"] == "growth" {
				return r.body, p.(map[string]any)["prices"].(map[string]any)
			}
		}
		t.Fatal("no growth plan")
		return nil, nil
	}

	tr := h.tenant("lirasco")
	trOwner := tr.setupOwnerAs("owner@lirasco.test")
	tr.setSubscription("trial", ptrTime(start.Add(72*time.Hour)), "growth")
	tr.billingProfile(trOwner)

	t.Run("without a TL price rate nothing is sold in TL", func(t *testing.T) {
		o := tr.billingOverview(trOwner)["offer"].(map[string]any)
		if o["currency"] != "TRY" || o["available"] != false || len(o["plans"].([]any)) != 0 {
			t.Fatalf("offer: %v", o)
		}
		r := tr.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: trOwner, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
		tr.expect(r, 409, billing.CodeTryRateRequired)
		if body, p := public(); body["try_prices_from"] != nil || p["monthly_try"] != nil || p["monthly_usd"] != 69.0 {
			t.Fatalf("public: %v %v", body["try_prices_from"], p)
		}
	})

	t.Run("the platform sets the rate from TCMB's buying rate and a margin", func(t *testing.T) {
		in := map[string]any{"from_tcmb": true, "margin_percent": "2", "next_update_on": next, "valid_from": nil}
		rates(in, 409, billing.CodeTCMBRateMissing)
		if _, err := h.owner.Exec(ctx, `INSERT INTO fx_rates (day, currency, source, forex_buying, forex_selling, rate, bulletin)
			VALUES (current_date, 'USD', 'tcmb', 41.6667, 41.7417, 41.6667, '2026/240')`); err != nil {
			t.Fatal(err)
		}
		for name, bad := range map[string]map[string]any{
			"started":       {"rate": "42", "next_update_on": next, "valid_from": start.Add(-time.Hour).Format(time.RFC3339)},
			"next too soon": {"rate": "42", "next_update_on": start.Format(time.DateOnly), "valid_from": nil},
			"next too late": {"rate": "42", "next_update_on": start.AddDate(0, 4, 0).Format(time.DateOnly), "valid_from": nil},
			"a typo":        {"rate": "42500", "next_update_on": next, "valid_from": nil},
			"no rate":       {"next_update_on": next, "valid_from": nil},
			"big margin":    {"from_tcmb": true, "margin_percent": "51", "next_update_on": next, "valid_from": nil},
		} {
			if r := h.adminDo(call{method: "POST", path: "/billing/try-price-rates", body: bad}); r.status != 422 {
				t.Errorf("%s: %d %s", name, r.status, r.raw)
			}
		}
		// 41.6667 × 1.02 = 42.500034, kept to four decimals.
		d := rates(in, 201, "")
		cur, _ := d["current"].(map[string]any)
		if cur == nil || cur["rate"] != "42.5" || cur["source"] != "tcmb" || cur["tcmb_buying"] != "41.6667" || cur["margin_percent"] != "2" ||
			cur["next_update_on"] != next || cur["state"] != "current" {
			t.Fatalf("current: %v", d)
		}
		// $29 at 42.5 = 1,232.50 TL, whole lira by default.
		if ex := d["example"].(map[string]any); ex["usd"] != "29.00" || ex["try"] != "1233.00" || d["rounding"] != "lira" {
			t.Fatalf("example: %v", d)
		}
		h.expect(h.adminDo(call{method: "DELETE", path: "/billing/try-price-rates/" + cur["id"].(string)}), 409, billing.CodeTryRateInEffect)
		// The next one may be scheduled, and deleted before it starts.
		d = rates(map[string]any{"rate": "44", "valid_from": start.Add(48 * time.Hour).Format(time.RFC3339),
			"next_update_on": start.AddDate(0, 0, 17).Format(time.DateOnly)}, 201, "")
		s := d["scheduled"].([]any)
		if len(s) != 1 || s[0].(map[string]any)["state"] != "scheduled" || d["current"].(map[string]any)["rate"] != "42.5" {
			t.Fatalf("scheduled: %v", d)
		}
		h.expect(h.adminDo(call{method: "DELETE", path: "/billing/try-price-rates/" + s[0].(map[string]any)["id"].(string)}), 204, "")
		if h.ownerCount(`SELECT count(*) FROM platform_audit_logs WHERE action IN ('platform.try_price_rate', 'platform.try_price_rate_delete')`) != 3 {
			t.Fatal("rate changes are not audited")
		}
		// Companies neither reach nor write it.
		if r := tr.do(call{method: "GET", path: "/api/v1/platform/billing/try-price-rates", token: trOwner}); r.status != 404 {
			t.Fatalf("on a workspace host: %d", r.status)
		}
		if _, err := h.pool.Exec(tr.ctx(), `INSERT INTO try_price_rates (rate, source) VALUES (1, 'manual')`); err == nil || !strings.Contains(err.Error(), "permission denied") {
			t.Fatalf("a company wrote a rate: %v", err)
		}
	})

	t.Run("a buyer in Türkiye is priced, charged and invoiced in TL", func(t *testing.T) {
		o := tr.billingOverview(trOwner)["offer"].(map[string]any)
		// $69 at 42.5 = 2,932.50 TL → 2,933 TL.
		if g := growthOf(o); o["currency"] != "TRY" || o["available"] != true || g == nil || g["monthly"] != "2933.00" {
			t.Fatalf("offer: %v", o)
		}
		body, p := public()
		if body["try_prices_from"] == nil || p["monthly_try"] != 2933.0 || p["monthly_usd"] != 69.0 || p["tax_rate_try"] != 0.2 || p["tax_rate"] != 0.0 {
			t.Fatalf("public: %v %v", body["try_prices_from"], p)
		}
		f := tr.choosePlan(trOwner, "growth")
		if f["currency"] != "TRY" || f["net"] != "2933.00" || f["vat"] != "586.60" || f["total"] != "3519.60" || f["vat_rate_percent"] != "20" ||
			f["tax_exemption_code"] != nil || f["tax_exemption_note"] != "" {
			t.Fatalf("proforma: %v", f)
		}
		if banks := f["seller"].(map[string]any)["bank_accounts"].([]any); len(banks) != 1 || banks[0].(map[string]any)["currency"] == "USD" {
			t.Fatalf("banks: %v", banks)
		}
		// A dollar transfer does not pay a lira proforma.
		usd := h.transferIn("USD", "3519.60", f["reference"].(string))
		h.expect(h.adminDo(call{method: "POST", path: "/billing/transfers/" + usd["id"].(string) + "/match", body: map[string]any{"proforma_id": f["id"]}}), 409, "CURRENCY_MISMATCH")
		// A new rate changes no proforma issued before.
		rates(map[string]any{"rate": "50", "next_update_on": next, "valid_from": nil}, 201, "")
		if again := tr.proforma(trOwner, f["id"].(string)); again["total"] != "3519.60" {
			t.Fatalf("an issued proforma changed: %v", again)
		}
		tx := h.transfer("3519.60", f["reference"].(string))
		h.match(tx["id"].(string), f["id"].(string))
		inv := tr.do(call{method: "GET", path: "/api/v1/billing/invoices", token: trOwner}).list()[0].(map[string]any)
		if inv["currency"] != "TRY" || inv["total"] != "3519.60" || inv["try_equivalent"] != nil || inv["tax_exemption_code"] != nil {
			t.Fatalf("invoice: %v", inv)
		}
		// A lira invoice never carries a "lira equivalent" of a dollar figure.
		rec := map[string]any{"official_number": "ABC2026000000002", "issued_on": "2026-12-04", "try_rate": "42.5"}
		h.expect(h.adminDo(call{method: "PATCH", path: "/billing/invoices/" + inv["id"].(string), body: rec}), 422, "VALIDATION_ERROR")
		// Rounding to ten lira: $69 at 50 = 3,450 TL.
		st := h.adminDo(call{method: "GET", path: "/billing/settings"}).data()["pricing"].(map[string]any)
		st["try_rounding"] = "ten_lira"
		h.expect(h.adminDo(call{method: "PUT", path: "/billing/settings", body: map[string]any{"pricing": st}}), 200, "")
		if g := growthOf(tr.billingOverview(trOwner)["offer"].(map[string]any)); g["monthly"] != "3450.00" {
			t.Fatalf("ten lira: %v", g)
		}
	})

	t.Run("a buyer abroad pays dollars without VAT, exemption 302", func(t *testing.T) {
		ab := h.tenant("abroadco")
		abOwner := ab.setupOwnerAs("owner@abroadco.test")
		ab.setSubscription("trial", ptrTime(start.Add(72*time.Hour)), "growth")
		ab.foreignProfile(abOwner)
		o := ab.billingOverview(abOwner)["offer"].(map[string]any)
		if g := growthOf(o); o["currency"] != "USD" || g["monthly"] != "69.00" || o["tax"].(map[string]any)["exemption_code"] != "302" {
			t.Fatalf("offer: %v", o)
		}
		f := ab.choosePlan(abOwner, "growth")
		if f["currency"] != "USD" || f["net"] != "69.00" || f["vat"] != "0.00" || f["total"] != "69.00" || f["vat_rate_percent"] != "0" ||
			f["tax_exemption_code"] != "302" || !strings.Contains(f["tax_exemption_note"].(string), "11/1-a") {
			t.Fatalf("proforma: %v", f)
		}
		if banks := f["seller"].(map[string]any)["bank_accounts"].([]any); len(banks) != 1 {
			t.Fatalf("banks: %v", banks)
		}
		if code, pdf, _ := ab.uploadAt(ab.host, abOwner, "GET", "/api/v1/billing/proformas/"+f["id"].(string)+"/pdf", "", nil); code != 200 || !strings.HasPrefix(string(pdf), "%PDF") {
			t.Fatalf("pdf %d", code)
		}
		tx := h.transferIn("USD", "69.00", f["reference"].(string))
		h.match(tx["id"].(string), f["id"].(string))
		inv := ab.do(call{method: "GET", path: "/api/v1/billing/invoices", token: abOwner}).list()[0].(map[string]any)
		if inv["currency"] != "USD" || inv["total"] != "69.00" || inv["tax_exemption_code"] != "302" {
			t.Fatalf("invoice: %v", inv)
		}
	})
}

// The company's region decides the currency and the tax of its first
// proforma; the invoice country must be the region.
func TestRegionDecidesProformaCurrency(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	h.useBillingClock(start)

	us := h.tenant("usco")
	usOwner := us.setupOwnerAs("owner@usco.test")
	us.setSubscription("trial", ptrTime(start.Add(72*time.Hour)), "growth")
	us.setRegion("US")
	// A Turkish invoice address for a US company is refused.
	r := us.do(call{method: "PUT", path: "/api/v1/billing/profile", token: usOwner, body: map[string]any{"kind": "company",
		"title": "Acme Inc", "country": "TR", "tax_office": "Kadıköy", "tax_number": "1234567890", "address": "Moda Cd. 1", "email": "billing@usco.test"}})
	us.expect(r, 409, billing.CodeCountryMismatch)
	// Without a country the region is taken.
	r = us.do(call{method: "PUT", path: "/api/v1/billing/profile", token: usOwner, body: map[string]any{"kind": "company",
		"title": "Acme Inc", "address": "1 Main St, Springfield", "email": "billing@usco.test"}})
	us.expect(r, 200, "")
	if r.data()["country"] != "US" {
		t.Fatalf("profile: %s", r.raw)
	}
	f := us.choosePlan(usOwner, "growth")
	if f["currency"] != "USD" || f["tax_country"] == "TR" || f["vat_rate_percent"] != "0" {
		t.Fatalf("US proforma: %v", f)
	}

	tr := h.tenant("trco")
	trOwner := tr.setupOwnerAs("owner@trco.test")
	tr.setSubscription("trial", ptrTime(start.Add(72*time.Hour)), "growth")
	tr.billingProfile(trOwner)
	f = tr.choosePlan(trOwner, "growth")
	if f["currency"] != "TRY" || f["tax_name"] != "KDV" || f["vat_rate_percent"] != "20" {
		t.Fatalf("TR proforma: %v", f)
	}
	// The platform admin moves it abroad: the issued proforma keeps its
	// lira, the next one is in dollars.
	admin := h.platformAdmin("ops@messora.test")
	h.expect(h.admin(admin, "PATCH", "/tenants/"+tr.tenantID.String(), map[string]any{"country": "DE", "country_reason": "Moved HQ"}), 200, "")
	tr.expect(tr.do(call{method: "POST", path: "/api/v1/billing/proformas/" + f["id"].(string) + "/cancel", token: trOwner}), 200, "")
	if old := tr.proforma(trOwner, f["id"].(string)); old["currency"] != "TRY" {
		t.Fatalf("issued proforma changed: %v", old)
	}
	g := tr.choosePlan(trOwner, "growth")
	if g["currency"] != "USD" || g["tax_country"] != "DE" {
		t.Fatalf("after the move: %v", g)
	}
}
