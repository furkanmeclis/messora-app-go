//go:build integration

package app

import (
	"testing"
	"time"
)

// The tenant offer's price, trial and current right (modules as
// extensions, Stage 3; docs/BILLING.md "Extensions").

// offerOf is the workspace's offer of extension key (GET /extensions/{key}).
func (h *harness) offerOf(tok, key string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/extensions/" + key, token: tok})
	h.expect(r, 200, "")
	o, _ := r.data()["offer"].(map[string]any)
	return o
}

func TestTenantOfferPriceTrialRight(t *testing.T) {
	root := newHarness(t)
	h := root
	h.setupSeller()
	h.tryPriceRate("40")
	now := time.Now().UTC().Truncate(time.Second)
	h.useBillingClock(now)
	// starter: public-api purchasable at $30 a month with a 7-day trial;
	// starter includes webhooks.
	h.extPrice("public-api", map[string]any{"model": "subscription", "price_month_cents": 3000})
	h.expect(h.adminDo(call{method: "PATCH", path: "/extensions/public-api", body: map[string]any{"trial_days": 7}}), 200, "")
	start, end := now.AddDate(0, 0, -20), now.AddDate(0, 0, 10)

	t.Run("TestTLPriceAndTrial", func(t *testing.T) {
		h := root.in(t)
		hc, tok := h.paidCompany("offertrial", "starter", start, end)
		o := hc.offerOf(tok, "public-api")
		p, _ := o["price"].(map[string]any)
		// $30 × 40 = 1200 TL a month; ten monthly prices a year.
		if p == nil || p["model"] != "subscription" || p["currency"] != "TRY" || p["month"] != "1200.00" || p["year"] != "12000.00" {
			t.Fatalf("price: %v", o["price"])
		}
		if o["trial_days"] != float64(7) || o["trial_available"] != true || o["right"] != nil {
			t.Fatalf("before the trial: %v", o)
		}
		if w := hc.offerOf(tok, "webhooks"); w["price"] != nil || w["trial_days"] != nil {
			t.Fatalf("an included extension has a price: %v", w)
		}
		hc.expect(hc.startTrial(tok, "public-api"), 200, "")
		o = hc.offerOf(tok, "public-api")
		r, _ := o["right"].(map[string]any)
		if o["trial_available"] != false || r == nil || r["source"] != "trial" || r["state"] != "active" || r["price"] != nil {
			t.Fatalf("after the trial: %v", o)
		}
		ends, _ := time.Parse(time.RFC3339, r["ends_at"].(string))
		if !near(ends, now.AddDate(0, 0, 7)) {
			t.Fatalf("trial right ends %v", ends)
		}
	})

	t.Run("TestBoughtRightCancel", func(t *testing.T) {
		h := root.in(t)
		hc, tok := h.paidCompany("offercancel", "starter", start, end)
		f := hc.buyExtension(tok, "public-api", nil).data()["proforma"].(map[string]any)
		h.payFull(f)
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/extensions/public-api/cancel", token: tok}), 200, "")
		o := hc.offerOf(tok, "public-api")
		r, _ := o["right"].(map[string]any)
		if r == nil || r["source"] != "purchase" || r["state"] != "active" || r["model"] != "subscription" ||
			r["cancel_at_period_end"] != true || r["price"] != "1200.00" || r["currency"] != "TRY" {
			t.Fatalf("bought and cancelled: %v", o)
		}
		ends, _ := time.Parse(time.RFC3339, r["ends_at"].(string))
		if !near(ends, end) {
			t.Fatalf("bought right ends %v, want %v", ends, end)
		}
		// The catalogue carries the same right.
		lr := hc.do(call{method: "GET", path: "/api/v1/extensions", token: tok})
		hc.expect(lr, 200, "")
		found := false
		for _, e := range lr.list() {
			if m := e.(map[string]any); m["key"] == "public-api" {
				rr, _ := m["offer"].(map[string]any)["right"].(map[string]any)
				found = rr != nil && rr["cancel_at_period_end"] == true
			}
		}
		if !found {
			t.Fatal("the catalogue misses the right")
		}
	})
}
