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
	tag, err := h.owner.Exec(context.Background(), `UPDATE proformas SET currency = 'TRY', net_kurus = 299000, vat_kurus = 59800, total_kurus = 358800 WHERE id = $1`, id)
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
	hc.billingProfile(owner)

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
		}{{"TL", 358800}, {"USD", 8280}} {
			end := subPeriodEnd(t, hc, owner)
			clk.set(end.AddDate(0, 0, -10))
			if res := hc.billingTick(); len(res.Issued) != 1 {
				t.Fatalf("renewal %d: %+v", i, res)
			}
			open := hc.billingOverview(owner)["open_proformas"].([]any)[0].(map[string]any)
			if open["currency"] != "USD" || open["total"] != "82.80" {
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
		if f["currency"] != "USD" || f["net"] != billing.FormatKurus(want) || f["total"] != billing.FormatKurus(billing.Taxed(want, 2000, false).Total) {
			t.Fatalf("upgrade: %v, want %d", f, want)
		}
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/billing/proformas/" + f["id"].(string) + "/cancel", token: owner}), 200, "")
	})

	t.Run("callbacks: the currency and the amount must be the order's, once", func(t *testing.T) {
		r := hc.do(call{method: "POST", path: "/api/v1/billing/proformas", token: owner, body: map[string]any{"kind": "ai_credits", "pack_key": "c1000"}})
		hc.expect(r, 201, "")
		id := r.data()["id"].(string)
		oid, iframe := hc.cardCheckout(owner, id, map[string]any{})
		// 16.80 TL is not 16.80 USD; PayTR's hash does not cover the currency.
		for _, f := range []url.Values{callbackIn("TL", oid, "1680"), callbackIn("", oid, "1680"), callbackIn("EUR", oid, "1680"), callbackIn("USD", oid, "1679")} {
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
			if code, body := h.postCallback(callbackIn("USD", oid, "1680")); code != 200 || body != "OK" {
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
			if p["currency"] != "USD" || p["amount"] != "16.80" {
				t.Fatalf("card payment: %v", p)
			}
			path := "/billing/card-payments/" + p["id"].(string) + "/refund"
			h.expect(h.adminDo(call{method: "POST", path: path, body: map[string]any{"amount": "16.81", "reason": "too much"}}), 422, "VALIDATION_ERROR")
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
		if r.data()["due"] != "16.80" {
			t.Fatalf("lira credit paid a dollar proforma: %s", r.raw)
		}
		// A lira transfer cannot pay it either.
		tr := h.adminDo(call{method: "POST", path: "/billing/transfers", body: map[string]any{"amount": "16.80", "currency": "TRY",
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
		if err := h.owner.QueryRow(context.Background(), `SELECT i.id FROM invoices i WHERE i.tenant_id = $1 AND i.currency = 'USD' AND i.total_kurus = 8280 LIMIT 1`, hc.tenantID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		body := map[string]any{"official_number": "ABC2026000000001", "issued_on": "2026-12-04", "try_rate": "42.3833", "try_rate_on": "2026-12-03"}
		r := h.adminDo(call{method: "PATCH", path: "/billing/invoices/" + id, body: body})
		h.expect(r, 200, "")
		// 82.80 × 42.3833 = 3,509.33724
		if e := r.data()["try_equivalent"].(map[string]any); e["total"] != "3509.34" || e["rate"] != "42.3833" || e["rate_on"] != "2026-12-03" {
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
	first := rates()
	if len(first) != 1 || first[0].(map[string]any)["country"] != "TR" || first[0].(map[string]any)["is_default"] != true {
		t.Fatalf("seeded rates: %v", first)
	}
	tr := first[0].(map[string]any)["id"].(string)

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
	tx := h.transfer("69.00", f["reference"].(string))
	h.match(tx["id"].(string), f["id"].(string))
	if f = ht.proforma(owner, f["id"].(string)); f["status"] != "paid" {
		t.Fatalf("paid: %v", f)
	}
	// Without a rate of its own a country gets the default.
	profile("FR", "", 200)
	pack := ht.do(call{method: "POST", path: "/api/v1/billing/proformas", token: owner, body: map[string]any{"kind": "ai_credits", "pack_key": "c1000"}})
	ht.expect(pack, 201, "")
	if x := pack.data(); x["tax_name"] != "KDV" || x["total"] != "14.00" || x["net"] != "11.67" || x["vat"] != "2.33" {
		t.Fatalf("default rate: %v", x)
	}
	tx = h.transfer("14.00", pack.data()["reference"].(string))
	h.match(tx["id"].(string), pack.data()["id"].(string))
	if x := ht.proforma(owner, pack.data()["id"].(string)); x["status"] != "paid" {
		t.Fatalf("pack: %v", x)
	}
	// The website shows the same.
	p := h.do(call{method: "GET", path: "/api/v1/plans"}).list()[0].(map[string]any)["prices"].(map[string]any)
	if p["tax_included"] != true || p["tax_name"] != "KDV" || p["currency"] != "USD" {
		t.Fatalf("public prices: %v", p)
	}
	h.expect(h.adminDo(call{method: "DELETE", path: "/billing/tax-rates/" + de.data()["id"].(string)}), 204, "")
	if len(rates()) != 1 {
		t.Fatal("not deleted")
	}
}
