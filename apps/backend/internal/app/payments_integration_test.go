//go:build integration

package app

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing/paytr"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing/paytr/paytrfake"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Card payments through PayTR (against the fake PayTR), the
// reference exchange rate of TCMB and contact tiers with the per-period quota
// (docs/BILLING.md, docs/ENTITLEMENTS.md).

const (
	paytrMerchant = "123456"
	paytrKey      = "test-merchant-key-1"  // gitleaks:allow (test fixture)
	paytrSalt     = "test-merchant-salt-1" // gitleaks:allow (test fixture)
)

// fakePaytr starts the fake PayTR, calling back the harness's server.
func (h *harness) fakePaytr() *paytrfake.Server {
	h.t.Helper()
	fake := paytrfake.New(paytrMerchant, paytrKey, paytrSalt, h.srv.URL+billing.PaytrCallbackPath)
	srv := httptest.NewServer(fake.Handler())
	h.t.Cleanup(srv.Close)
	h.svc.billing.SetPaytrEndpoints(srv.URL, "")
	return fake
}

func (h *harness) enablePaytr(extra map[string]any) map[string]any {
	h.t.Helper()
	body := map[string]any{"enabled": true, "merchant_id": paytrMerchant, "merchant_key": paytrKey, "merchant_salt": paytrSalt, "test_mode": true}
	for k, v := range extra {
		body[k] = v
	}
	r := h.adminDo(call{method: "PUT", path: "/billing/paytr", body: body})
	h.expect(r, 200, "")
	return r.data()
}

// postCallback posts a PayTR callback form to the harness's server.
func (h *harness) postCallback(form url.Values) (int, string) {
	h.t.Helper()
	res, err := http.PostForm(h.srv.URL+billing.PaytrCallbackPath, form)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	var b strings.Builder
	buf := make([]byte, 512)
	n, _ := res.Body.Read(buf)
	b.Write(buf[:n])
	return res.StatusCode, b.String()
}

func signedCallback(oid, status string, kurus string) url.Values {
	return url.Values{"merchant_oid": {oid}, "status": {status}, "total_amount": {kurus}, "payment_amount": {kurus}, "currency": {"TL"},
		"hash": {paytr.CallbackHash(paytrKey, paytrSalt, oid, status, kurus)}}
}

func (h *harness) callbacks(query string) []any {
	h.t.Helper()
	r := h.adminDo(call{method: "GET", path: "/billing/paytr/callbacks" + query})
	h.expect(r, 200, "")
	return r.list()
}

// payOnFakePage completes PayTR's page as the customer would.
func payOnFakePage(t *testing.T, iframe, result string, store bool) {
	t.Helper()
	f := url.Values{"result": {result}}
	if store {
		f.Set("store", "1")
	}
	noFollow := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := noFollow.PostForm(iframe, f)
	if err != nil {
		t.Fatal(err)
	}
	_ = res.Body.Close()
	if res.StatusCode != http.StatusSeeOther {
		t.Fatalf("fake page: %d", res.StatusCode)
	}
}

func TestCardPaymentsPaytr(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(start)
	fake := h.fakePaytr()

	hc := h.tenant("cardco")
	owner := hc.setupOwnerAs("owner@cardco.test")
	trialEnd := start.Add(3 * 24 * time.Hour)
	hc.setSubscription("trial", &trialEnd, "growth")
	hc.billingProfile(owner)

	choose := hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
	hc.expect(choose, 200, "")
	pf := choose.data()["proforma"].(map[string]any)
	pfID := pf["id"].(string)

	t.Run("card payments are off until the platform admin sets PayTR up", func(t *testing.T) {
		if o := hc.billingOverview(owner); o["card_payments"].(map[string]any)["enabled"] != false {
			t.Fatalf("card payments: %v", o["card_payments"])
		}
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/billing/proformas/" + pfID + "/card-checkout", token: owner, body: map[string]any{}}),
			409, billing.CodeCardsDisabled)
		h.expect(h.adminDo(call{method: "PUT", path: "/billing/paytr", body: map[string]any{"enabled": true, "merchant_id": paytrMerchant}}), 422, "VALIDATION_ERROR")
		s := h.enablePaytr(nil)
		if s["merchant_key_set"] != true || s["merchant_salt_set"] != true || s["callback_url"] != "https://hooks.messora.test/webhooks/paytr" ||
			s["auto_renew_days_before"] != float64(3) || len(s["retry_days"].([]any)) != 3 {
			t.Fatalf("settings: %v", s)
		}
		if strings.Contains(string(asJSON(s)), paytrKey) || strings.Contains(string(asJSON(s)), paytrSalt) {
			t.Fatal("a secret is shown")
		}
		var raw string
		if err := h.owner.QueryRow(context.Background(), `SELECT value::text FROM platform_settings WHERE key = 'paytr'`).Scan(&raw); err != nil ||
			strings.Contains(raw, paytrKey) || strings.Contains(raw, paytrSalt) {
			t.Fatalf("secrets stored in clear: %v", err)
		}
		if h.ownerCount("SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.paytr_update'") == 0 {
			t.Fatal("settings change not audited")
		}
		// A workspace cannot reach the settings.
		r := hc.do(call{method: "GET", path: "/api/v1/platform/billing/paytr", token: owner})
		if r.status != 401 && r.status != 403 && r.status != 404 {
			t.Fatalf("workspace read the PayTR settings: %d", r.status)
		}
	})

	var oid, iframe string
	t.Run("checkout opens PayTR's page for what the proforma owes", func(t *testing.T) {
		r := hc.do(call{method: "POST", path: "/api/v1/billing/proformas/" + pfID + "/card-checkout", token: owner, body: map[string]any{"store_card": true}})
		hc.expect(r, 201, "")
		oid, iframe = r.data()["merchant_oid"].(string), r.data()["iframe_url"].(string)
		if r.data()["amount"] != "82.80" || r.data()["test_mode"] != true || !strings.Contains(iframe, "/odeme/guvenli/") || !paytr.OrderID.MatchString(oid) {
			t.Fatalf("checkout: %s", r.raw)
		}
		o, ok := fake.Order(oid)
		if !ok || o.Kurus != 8280 || o.Currency != "TL" || !o.StoreCard || !strings.Contains(o.OKURL, billing.PaymentReturnPath+"?") || !strings.Contains(o.OKURL, "status=success") ||
			!strings.Contains(o.FailURL, "status=failed") || !strings.Contains(o.OKURL, "workspace="+hc.tenantID.String()) {
			t.Fatalf("PayTR order: %+v", o)
		}
		basket, err := paytrfake.DecodeBasket(o.Basket)
		if err != nil || len(basket) != 1 || basket[0][1] != "82.80" {
			t.Fatalf("basket %v %v", basket, err)
		}
		if cp := hc.do(call{method: "GET", path: "/api/v1/billing/card-payments/" + oid, token: owner}).data(); cp["status"] != "pending" {
			t.Fatalf("card payment: %v", cp)
		}
	})

	t.Run("a callback with a wrong hash is refused and logged", func(t *testing.T) {
		bad := signedCallback(oid, "success", "8280")
		bad.Set("hash", "AAAA")
		if code, body := h.postCallback(bad); code != 400 || body == "OK" {
			t.Fatalf("bad hash answered %d %q", code, body)
		}
		if f := hc.proforma(owner, pfID); f["status"] != "open" {
			t.Fatalf("a forged callback paid the proforma: %v", f)
		}
		cbs := h.callbacks("?outcome=rejected")
		if len(cbs) != 1 || cbs[0].(map[string]any)["hash_ok"] != false {
			t.Fatalf("rejected callbacks: %v", cbs)
		}
		// Rejected callbacks are never processed.
		h.expect(h.adminDo(call{method: "POST", path: "/billing/paytr/callbacks/" + cbs[0].(map[string]any)["id"].(string) + "/reprocess"}), 409, "CALLBACK_NOT_VERIFIED")
	})

	t.Run("the address allowlist refuses other senders", func(t *testing.T) {
		h.enablePaytr(map[string]any{"allowed_ips": []string{"10.9.9.0/24"}})
		if code, _ := h.postCallback(signedCallback(oid, "success", "8280")); code != 403 {
			t.Fatalf("outside sender answered %d", code)
		}
		if f := hc.proforma(owner, pfID); f["status"] != "open" {
			t.Fatal("paid from an address outside the allowlist")
		}
		h.expect(h.adminDo(call{method: "PUT", path: "/billing/paytr", body: map[string]any{"allowed_ips": []string{"127.0.0.0/8", "::1"}}}), 200, "")
		h.expect(h.adminDo(call{method: "PUT", path: "/billing/paytr", body: map[string]any{"allowed_ips": []string{"nope"}}}), 422, "VALIDATION_ERROR")
	})

	var cardID string
	t.Run("paying on the page applies the payment like a confirmed transfer", func(t *testing.T) {
		payOnFakePage(t, iframe, "success", true)
		f := hc.proforma(owner, pfID)
		if f["status"] != "paid" || f["due"] != "0.00" {
			t.Fatalf("proforma: %v", f)
		}
		o := hc.billingOverview(owner)
		if sub(o)["status"] != "active" || sub(o)["period_end"] == nil {
			t.Fatalf("subscription: %v", sub(o))
		}
		if hc.count("SELECT count(*) FROM billing_payments WHERE source = 'card' AND card_payment_id IS NOT NULL") != 1 ||
			hc.count("SELECT count(*) FROM invoices WHERE proforma_id = $1", pfID) != 1 {
			t.Fatal("card payment not applied through the transfer path")
		}
		if hc.mailsWith("Ödemeniz alındı")+hc.mailsWith("Payment received") == 0 {
			t.Fatal("no payment_received e-mail")
		}
		cards := o["cards"].([]any)
		if len(cards) != 1 || cards[0].(map[string]any)["last4"] != "4358" || cards[0].(map[string]any)["is_default"] != true {
			t.Fatalf("stored card: %v", cards)
		}
		cardID = cards[0].(map[string]any)["id"].(string)
		// Only PayTR's tokens, sealed: no card number, no token in clear.
		var utok []byte
		var ctok []byte
		if err := h.owner.QueryRow(context.Background(), `SELECT s.paytr_utoken_enc, c.ctoken_enc FROM subscriptions s JOIN saved_cards c ON c.tenant_id = s.tenant_id
			WHERE s.tenant_id = $1`, hc.tenantID).Scan(&utok, &ctok); err != nil || len(utok) == 0 || strings.HasPrefix(string(utok), "UT") || strings.HasPrefix(string(ctok), "CT") {
			t.Fatalf("tokens: %v", err)
		}
		cp := hc.do(call{method: "GET", path: "/api/v1/billing/card-payments/" + oid, token: owner}).data()
		if cp["status"] != "paid" || cp["collected"] != "82.80" {
			t.Fatalf("card payment: %v", cp)
		}
		if p := h.callbacks("?merchant_oid=" + oid); len(p) == 0 || p[0].(map[string]any)["outcome"] != "processed" ||
			strings.Contains(string(asJSON(p[0])), "UT") && strings.Contains(string(asJSON(p[0].(map[string]any)["payload"])), "\"utoken\":\"UT") {
			t.Fatalf("callback log: %v", p)
		}
	})

	t.Run("a repeated callback is acknowledged and applied once", func(t *testing.T) {
		if code, body := h.postCallback(signedCallback(oid, "success", "8280")); code != 200 || body != "OK" {
			t.Fatalf("duplicate answered %d %q", code, body)
		}
		if hc.count("SELECT count(*) FROM billing_payments WHERE source = 'card'") != 1 {
			t.Fatal("applied twice")
		}
		dup := h.callbacks("?outcome=duplicate")
		if len(dup) == 0 {
			t.Fatal("duplicate not logged")
		}
		// Re-processing is idempotent too.
		r := h.adminDo(call{method: "POST", path: "/billing/paytr/callbacks/" + dup[0].(map[string]any)["id"].(string) + "/reprocess"})
		h.expect(r, 200, "")
		if r.data()["outcome"] != "duplicate" || hc.count("SELECT count(*) FROM billing_payments WHERE source = 'card'") != 1 {
			t.Fatalf("reprocess: %s", r.raw)
		}
		// A callback for an order Messora does not know is acknowledged.
		if code, body := h.postCallback(signedCallback("CUNKNOWN1", "success", "100")); code != 200 || body != "OK" {
			t.Fatalf("unknown order answered %d %q", code, body)
		}
		if len(h.callbacks("?outcome=unknown_order")) != 1 {
			t.Fatal("unknown order not logged")
		}
	})

	t.Run("a failed processing is retried by PayTR and re-processed by the admin", func(t *testing.T) {
		// An AI credit pack proforma paid on the page while its order's amount is
		// tampered with: processing fails (not OK, PayTR repeats it).
		r := hc.do(call{method: "POST", path: "/api/v1/billing/proformas", token: owner, body: map[string]any{"kind": "ai_credits", "pack_key": "c1000"}})
		hc.expect(r, 201, "")
		topID := r.data()["id"].(string)
		co := hc.do(call{method: "POST", path: "/api/v1/billing/proformas/" + topID + "/card-checkout", token: owner, body: map[string]any{}})
		hc.expect(co, 201, "")
		topOID := co.data()["merchant_oid"].(string)
		if code, _ := h.postCallback(signedCallback(topOID, "success", "100")); code != 500 {
			t.Fatalf("short payment answered %d", code)
		}
		failed := h.callbacks("?outcome=failed&merchant_oid=" + topOID)
		if len(failed) != 1 {
			t.Fatalf("failed callbacks: %v", failed)
		}
		if hc.proforma(owner, topID)["status"] != "open" {
			t.Fatal("a short payment paid the pack")
		}
		// PayTR's correct callback then arrives.
		if code, body := h.postCallback(signedCallback(topOID, "success", "1680")); code != 200 || body != "OK" {
			t.Fatalf("callback answered %d %q", code, body)
		}
		if hc.proforma(owner, topID)["status"] != "paid" {
			t.Fatal("pack not paid")
		}
		r = h.adminDo(call{method: "POST", path: "/billing/paytr/callbacks/" + failed[0].(map[string]any)["id"].(string) + "/reprocess"})
		h.expect(r, 200, "")
		// It names another amount than the order's, so it stays an alert
		// although the order is paid by now; nothing is applied again.
		if r.data()["outcome"] != "failed" || r.data()["attempts"] != float64(2) ||
			h.ownerCount("SELECT count(*) FROM billing_payments WHERE proforma_id = $1", topID) != 1 {
			t.Fatalf("reprocess: %s", r.raw)
		}
		if h.ownerCount("SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.paytr_reprocess'") < 2 {
			t.Fatal("re-process not audited")
		}
	})

	t.Run("the platform admin refunds through PayTR, audited", func(t *testing.T) {
		list := h.adminDo(call{method: "GET", path: "/billing/card-payments?status=paid&tenant_id=" + hc.tenantID.String()})
		h.expect(list, 200, "")
		var cpID string
		for _, x := range list.list() {
			if x.(map[string]any)["merchant_oid"] == oid {
				cpID = x.(map[string]any)["id"].(string)
			}
		}
		if cpID == "" {
			t.Fatalf("card payments: %s", list.raw)
		}
		h.expect(h.adminDo(call{method: "POST", path: "/billing/card-payments/" + cpID + "/refund", body: map[string]any{"amount": "90.00", "reason": "too much"}}),
			422, "VALIDATION_ERROR")
		r := h.adminDo(call{method: "POST", path: "/billing/card-payments/" + cpID + "/refund", body: map[string]any{"amount": "10.00", "reason": "goodwill"}})
		h.expect(r, 200, "")
		if r.data()["refunded"] != "10.00" || len(r.data()["refunds"].([]any)) != 1 {
			t.Fatalf("refund: %s", r.raw)
		}
		if o, _ := fake.Order(oid); o.Refunded != 1000 {
			t.Fatalf("PayTR refunded %d", o.Refunded)
		}
		st := h.adminDo(call{method: "GET", path: "/billing/card-payments/" + cpID + "/status"})
		h.expect(st, 200, "")
		if st.data()["paid"] != true || st.data()["refunded"] != "10.00" {
			t.Fatalf("status inquiry: %s", st.raw)
		}
		if h.ownerCount("SELECT count(*) FROM platform_audit_logs WHERE action = 'tenant.card_refund'") != 1 ||
			hc.count("SELECT count(*) FROM audit_logs WHERE action = 'billing.card_refund'") != 1 {
			t.Fatal("refund not audited in both logs")
		}
	})

	t.Run("isolation: another company sees none of it", func(t *testing.T) {
		ho := h.tenant("othercard")
		other := ho.setupOwnerAs("owner@othercard.test")
		ho.expect(ho.do(call{method: "GET", path: "/api/v1/billing/card-payments/" + oid, token: other}), 404, "")
		if cards := ho.do(call{method: "GET", path: "/api/v1/billing/cards", token: other}).list(); len(cards) != 0 {
			t.Fatalf("other company's cards: %v", cards)
		}
		ho.expect(ho.do(call{method: "PUT", path: "/api/v1/billing/cards/" + cardID + "/default", token: other}), 404, "")
		ho.expect(ho.do(call{method: "DELETE", path: "/api/v1/billing/cards/" + cardID, token: other}), 404, "")
		ho.expect(ho.do(call{method: "POST", path: "/api/v1/billing/proformas/" + pfID + "/card-checkout", token: other, body: map[string]any{}}), 404, "")
		ho.expect(ho.do(call{method: "PUT", path: "/api/v1/billing/auto-renew", token: other, body: map[string]any{"enabled": true}}), 409, billing.CodeNoSavedCard)
		// The application role cannot write card rows.
		if _, err := h.pool.Exec(ho.ctx(), `INSERT INTO saved_cards (ctoken_enc, ctoken_hash, last4) VALUES ('x', repeat('a', 64), '1111')`); err == nil {
			t.Fatal("the application role wrote a card")
		}
	})

	t.Run("automatic renewal charges the stored card before the period ends", func(t *testing.T) {
		r := hc.do(call{method: "PUT", path: "/api/v1/billing/auto-renew", token: owner, body: map[string]any{"enabled": true}})
		hc.expect(r, 200, "")
		if r.data()["auto_renew"] != true {
			t.Fatalf("auto renew: %s", r.raw)
		}
		end := subPeriodEnd(t, hc, owner)
		clk.set(end.AddDate(0, 0, -10))
		if res := hc.billingTick(); len(res.Issued) != 1 || len(res.Charges) != 0 {
			t.Fatalf("renewal window: %+v", res)
		}
		clk.set(end.AddDate(0, 0, -3).Add(time.Minute))
		if res := hc.billingTick(); len(res.Charges) != 1 {
			t.Fatalf("no charge 3 days before the end: %+v", res)
		}
		if got := subPeriodEnd(t, hc, owner); !got.After(end) {
			t.Fatalf("period not extended: %v → %v", end, got)
		}
		if hc.count("SELECT count(*) FROM card_payments WHERE kind = 'recurring' AND status = 'paid'") != 1 {
			t.Fatal("renewal charge not recorded")
		}
		// billing.payment_due went to the billing people once, naming the
		// card by its last digits only; another tick sends nothing new.
		hc.notifyPump()
		hc.billingTick()
		hc.notifyPump()
		due := hc.notificationsOf(owner, "billing.payment_due")
		if len(due) != 1 || due[0]["count"] != float64(1) || due[0]["link"] != "/settings/billing" {
			t.Fatalf("payment due: %v", due)
		}
		if body := due[0]["body"].(string); !strings.Contains(body, "•••• 4358") || strings.Contains(body, "4355084355084358") {
			t.Fatalf("payment due body: %q", body)
		}
		if !strings.Contains(due[0]["body"].(string), "Otomatik yenileme") && !strings.Contains(due[0]["body"].(string), "Automatic renewal") {
			t.Fatalf("payment due does not name the automatic renewal: %v", due[0])
		}
		// The callback arrives while the answer is on its way: whichever comes
		// second is the duplicate and changes nothing.
		waitFor(t, func() bool {
			return h.ownerCount("SELECT count(*) FROM paytr_callbacks WHERE merchant_oid LIKE 'R%' AND outcome IN ('processed', 'duplicate')") >= 1
		})
		if hc.count("SELECT count(*) FROM billing_payments WHERE source = 'card'") != 3 {
			t.Fatal("renewal applied twice")
		}
	})

	t.Run("failed charges retry after 1, 3 and 5 days, then the grace period runs out", func(t *testing.T) {
		fake.FailCharges(10)
		end := subPeriodEnd(t, hc, owner)
		clk.set(end.AddDate(0, 0, -10))
		hc.billingTick()
		before := hc.countMailTo("owner@cardco.test", "Kartla otomatik ödeme") + hc.countMailTo("owner@cardco.test", "Automatic card payment")
		hc.notifyPump()
		failedBefore := hc.kindTotal(owner, "billing.payment_failed")
		at := end.AddDate(0, 0, -3).Add(time.Minute)
		clk.set(at)
		if res := hc.billingTick(); len(res.Charges) != 1 {
			t.Fatalf("attempt 1: %+v", res)
		}
		if res := hc.billingTick(); len(res.Charges) != 0 {
			t.Fatalf("retried at once: %+v", res)
		}
		for i, days := range []int{1, 3, 5} {
			at = at.AddDate(0, 0, days).Add(time.Minute)
			clk.set(at)
			if res := hc.billingTick(); len(res.Charges) != 1 {
				t.Fatalf("attempt %d after %d days: %+v", i+2, days, res)
			}
		}
		at = at.AddDate(0, 0, 10)
		clk.set(at)
		if res := hc.billingTick(); len(res.Charges) != 0 {
			t.Fatalf("charged after the last retry: %+v", res)
		}
		if n := hc.count("SELECT count(*) FROM card_payments WHERE kind = 'recurring' AND status = 'failed'"); n != 4 {
			t.Fatalf("%d failed attempts", n)
		}
		if hc.count("SELECT count(*) FROM card_payments WHERE kind = 'recurring' AND status = 'failed' AND attempt = 4 AND next_attempt_at IS NULL") != 1 {
			t.Fatal("the last attempt names another one")
		}
		if after := hc.countMailTo("owner@cardco.test", "Kartla otomatik ödeme") + hc.countMailTo("owner@cardco.test", "Automatic card payment"); after-before != 4 {
			t.Fatalf("failure e-mails %d", after-before)
		}
		// One billing.payment_failed per failed attempt (coalesced on the
		// renewal while unread), none for a retried delivery task.
		hc.notifyPump()
		if n := hc.kindTotal(owner, "billing.payment_failed") - failedBefore; n != 4 {
			t.Fatalf("%d payment failed notifications, want 4", n)
		}
		if _, err := h.pool.Exec(hc.ctx(), "UPDATE outbox_events SET published_at = NULL WHERE topic = 'task:notify:deliver'"); err != nil {
			t.Fatal(err)
		}
		hc.notifyPump()
		if n := hc.kindTotal(owner, "billing.payment_failed") - failedBefore; n != 4 {
			t.Fatalf("retried deliveries: %d payment failed notifications", n)
		}
		pf := hc.notificationsOf(owner, "billing.payment_failed")
		if body := pf[0]["body"].(string); !strings.Contains(body, "•••• 4358") || !strings.Contains(body, "alınamadı") && !strings.Contains(body, "could not be charged") {
			t.Fatalf("payment failed body: %q", body)
		}
		if s := hc.subStatus(); s != billing.StatusReadOnly {
			t.Fatalf("status %s after the grace period", s)
		}
	})

	t.Run("deleting the last card switches automatic renewal off", func(t *testing.T) {
		r := hc.do(call{method: "DELETE", path: "/api/v1/billing/cards/" + cardID, token: owner})
		hc.expect(r, 200, "")
		if len(r.list()) != 0 {
			t.Fatalf("cards: %s", r.raw)
		}
		if sub(hc.billingOverview(owner))["auto_renew"] != false {
			t.Fatal("auto renew still on without a card")
		}
	})
}

func subPeriodEnd(t *testing.T, h *harness, token string) time.Time {
	t.Helper()
	s := sub(h.billingOverview(token))
	v, ok := s["period_end"].(string)
	if !ok {
		t.Fatalf("no period: %v", s)
	}
	end, err := time.Parse(time.RFC3339, v)
	if err != nil {
		t.Fatal(err)
	}
	return end
}

func waitFor(t *testing.T, ok func() bool) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for !ok() {
		if time.Now().After(deadline) {
			t.Fatal("timed out")
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func TestTCMBExchangeRate(t *testing.T) {
	h := newHarness(t)
	var mu sync.Mutex
	file, down := "today-2026-11-27.xml", false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		f, d := file, down
		mu.Unlock()
		if d {
			http.Error(w, "maintenance", http.StatusServiceUnavailable)
			return
		}
		raw, err := os.ReadFile("../modules/billing/tcmb/testdata/" + f)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		_, _ = w.Write(raw)
	}))
	t.Cleanup(srv.Close)
	h.svc.billing.SetTCMBURL(srv.URL + "/kurlar/today.xml")
	fx := func() map[string]any {
		r := h.adminDo(call{method: "GET", path: "/billing/fx"})
		h.expect(r, 200, "")
		return r.data()
	}
	fetch := func() map[string]any {
		r := h.adminDo(call{method: "POST", path: "/billing/fx/fetch"})
		h.expect(r, 200, "")
		return r.data()
	}

	if s := fx()["settings"].(map[string]any); s["auto"] != true || s["rate_type"] != billing.RateForexSelling {
		t.Fatalf("defaults: %v", s)
	}
	// The job is a platform task (runs once, without a tenant).
	if !queue.IsPlatformTask(billing.TypeFXFetch) {
		t.Fatal("the TCMB job is not a platform task")
	}
	o := fetch()
	if o["usd_try"] != "42.3833" || o["last_bulletin_day"] != "2026-11-27" || len(o["history"].([]any)) != 2 {
		t.Fatalf("after the first fetch: %v", o)
	}
	// It is a reference: nothing that is sold follows it.
	_, pricing, err := billing.ReadSettings(h.ctx(), h.svc.queries)
	if p, ok := pricing.Pack("c1000"); err != nil || !ok || p.Price != 1400 {
		t.Fatalf("a dollar price followed the rate: %+v %v", p, err)
	}
	// Weekends and holidays: today.xml keeps the last bulletin; nothing new.
	if o := fetch(); len(o["history"].([]any)) != 2 || o["usd_try"] != "42.3833" {
		t.Fatalf("same bulletin again: %v", o)
	}
	// A manual rate applies at once and is kept in the history; the same
	// bulletin does not replace it.
	r := h.adminDo(call{method: "POST", path: "/billing/fx/manual", body: map[string]any{"usd_try": "43.5"}})
	h.expect(r, 200, "")
	if r.data()["usd_try"] != "43.5" {
		t.Fatalf("manual: %s", r.raw)
	}
	if o := fetch(); o["usd_try"] != "43.5" {
		t.Fatalf("a known bulletin replaced the manual rate: %v", o["usd_try"])
	}
	// The cash rate and a new bulletin.
	h.expect(h.adminDo(call{method: "PUT", path: "/billing/fx", body: map[string]any{"auto": true, "rate_type": "banknote_selling"}}), 200, "")
	mu.Lock()
	file = "today-2016-12-09.xml"
	mu.Unlock()
	if o := fetch(); o["usd_try"] != "3.4638" {
		t.Fatalf("new bulletin, banknote selling: %v", o["usd_try"])
	}
	// TCMB down: the last rate stays, the error is shown.
	mu.Lock()
	down = true
	mu.Unlock()
	if o := fetch(); o["usd_try"] != "3.4638" || o["last_fetch_error"] == "" {
		t.Fatalf("TCMB down: %v", o)
	}
	// The daily rate off: a new bulletin is stored, not applied.
	h.expect(h.adminDo(call{method: "PUT", path: "/billing/fx", body: map[string]any{"auto": false, "rate_type": "forex_selling"}}), 200, "")
	h.expect(h.adminDo(call{method: "POST", path: "/billing/fx/manual", body: map[string]any{"usd_try": "44"}}), 200, "")
	if _, err := h.owner.Exec(context.Background(), `DELETE FROM fx_rates WHERE source = 'tcmb'`); err != nil {
		t.Fatal(err)
	}
	mu.Lock()
	down, file = false, "today-2026-11-27.xml"
	mu.Unlock()
	if o := fetch(); o["usd_try"] != "44" {
		t.Fatalf("applied with the daily rate off: %v", o["usd_try"])
	}
	if h.ownerCount("SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.fx_rate'") < 3 {
		t.Fatal("rates not audited")
	}
}

func TestContactTiersAndQuota(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	tiers := []map[string]any{{"key": "c3", "max_contacts": 3, "monthly_price": "0.00"},
		{"key": "c6", "max_contacts": 6, "monthly_price": "490.00"}, {"key": "cx", "max_contacts": 0, "monthly_price": "990.00", "yearly_price": "9000.00"}}

	t.Run("the plans editor validates and stores tiers; the public catalogue lists them", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PATCH", path: "/plans/starter", body: map[string]any{"contact_tiers": []map[string]any{
			{"key": "a", "max_contacts": 0, "monthly_price": "0.00"}, {"key": "b", "max_contacts": 10, "monthly_price": "1.00"}}}}), 422, "VALIDATION_ERROR")
		h.expect(h.adminDo(call{method: "PATCH", path: "/plans/starter", body: map[string]any{"contact_tiers": []map[string]any{
			{"key": "a", "max_contacts": 10, "monthly_price": "0.00"}, {"key": "a", "max_contacts": 20, "monthly_price": "1.00"}}}}), 422, "VALIDATION_ERROR")
		r := h.adminDo(call{method: "PATCH", path: "/plans/starter", body: map[string]any{"contact_tiers": tiers}})
		h.expect(r, 200, "")
		got := r.data()["contact_tiers"].([]any)
		if len(got) != 3 || got[1].(map[string]any)["min_contacts"] != float64(4) || got[2].(map[string]any)["yearly_price"] != "9000.00" ||
			got[1].(map[string]any)["yearly_price"] != "4900.00" {
			t.Fatalf("tiers: %v", got)
		}
		r = h.do(call{method: "GET", path: "/api/v1/plans"})
		h.expect(r, 200, "")
		for _, p := range r.list() {
			if p.(map[string]any)["key"] == "starter" {
				ts := p.(map[string]any)["contact_tiers"].([]any)
				if len(ts) != 3 || ts[2].(map[string]any)["max_contacts"] != nil || ts[1].(map[string]any)["monthly_usd"] != float64(490) {
					t.Fatalf("public tiers: %v", ts)
				}
			}
		}
	})

	hq := h.tenant("quotaco")
	owner := hq.setupOwnerAs("owner@quotaco.test")
	hq.setSubscription("active", nil, "starter")

	var deleted string
	t.Run("the first tier's limit counts the period's unique contacts", func(t *testing.T) {
		ids := []string{}
		for _, p := range []string{"+905551000001", "+905551000002", "+905551000003"} {
			ids = append(ids, hq.created(owner, "/api/v1/contacts", map[string]any{"phone": p}))
		}
		limitErr(t, hq.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "+905551000004"}}), "contacts", "3", "3")
		// Deleting gives no quota back within the period…
		hq.expect(hq.do(call{method: "DELETE", path: "/api/v1/contacts/" + ids[0], token: owner}), 204, "")
		deleted = ids[0]
		limitErr(t, hq.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "+905551000004"}}), "contacts", "3", "3")
		// …but the same number may come back (it is counted already).
		hq.created(owner, "/api/v1/contacts", map[string]any{"phone": "+905551000001"})
		p := hq.do(call{method: "GET", path: "/api/v1/plan", token: owner}).data()
		u := usageOf(t, p, "contacts")
		if u["used"] != float64(3) || u["limit"] != float64(3) || u["period_start"] == nil || p["contact_tier"] != "c3" {
			t.Fatalf("usage: %v tier %v", u, p["contact_tier"])
		}
	})

	t.Run("delete and re-import is still blocked; the import says why", func(t *testing.T) {
		var id string
		if err := h.owner.QueryRow(context.Background(), `SELECT id FROM contacts WHERE tenant_id = $1 AND phone_e164 = '+905551000002'`, hq.tenantID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		hq.expect(hq.do(call{method: "DELETE", path: "/api/v1/contacts/" + id, token: owner}), 204, "")
		code, raw, _ := hq.uploadAt(hq.host, owner, "POST", "/api/v1/contact-imports?filename=more.csv", "text/csv",
			[]byte("phone\n+905552000001\n+905552000002\n+905551000003\n"))
		if code != 201 {
			t.Fatalf("upload: %d %s", code, raw)
		}
		var up resp
		_ = jsonUnmarshal(raw, &up.body)
		imp := up.data()
		hq.expect(hq.do(call{method: "POST", path: "/api/v1/contact-imports/" + imp["id"].(string) + "/start", token: owner,
			body: map[string]any{"mapping": map[string]string{"phone": "phone"}, "duplicate_policy": "update"}}), 202, "")
		if err := h.svc.contacts.Run(hq.ctx(), uuid.MustParse(imp["id"].(string))); err != nil {
			t.Fatal(err)
		}
		d := hq.do(call{method: "GET", path: "/api/v1/contact-imports/" + imp["id"].(string), token: owner}).data()
		if d["created_count"] != float64(0) || d["updated_count"] != float64(1) || d["failed_count"] != float64(2) ||
			!strings.Contains(asString(d["last_error"]), "contact limit") {
			t.Fatalf("import: %v", d)
		}
		// A send to a new number (API, automations) creates no contact either.
		tx, err := h.pool.Begin(hq.ctx())
		if err != nil {
			t.Fatal(err)
		}
		err = h.svc.contacts.AllowNewContact(hq.ctx(), tx, "+905553000001")
		_ = tx.Rollback(hq.ctx())
		if e := asAppErr(err); e == nil || e.Code != entitlements.CodePlanLimitReached {
			t.Fatalf("send to a new number: %v", err)
		}
		// Inbound customers are never refused: counted, the quota is over and
		// campaigns cannot start.
		if _, err := h.pool.Exec(hq.ctx(), `INSERT INTO contacts (phone_e164) VALUES ('+905554000001')`); err != nil {
			t.Fatal(err)
		}
		tx, _ = h.pool.Begin(hq.ctx())
		room, err := h.svc.contacts.CampaignRoom(hq.ctx(), db.New(tx))
		if err == nil {
			err = room.Err(0)
		}
		_ = tx.Rollback(hq.ctx())
		if e := asAppErr(err); e == nil || e.Code != entitlements.CodePlanLimitReached {
			t.Fatalf("campaign over the quota: %v", err)
		}
		_ = deleted
	})

	t.Run("a new period starts from the contacts that exist then", func(t *testing.T) {
		now := time.Now().UTC()
		if _, err := h.owner.Exec(context.Background(), `INSERT INTO subscriptions (tenant_id, code, period_start, period_end)
			VALUES ($1, 'Q7Q7', $2, $3) ON CONFLICT (tenant_id) DO UPDATE SET period_start = $2, period_end = $3`,
			hq.tenantID, now.Add(-time.Hour), now.AddDate(0, 1, 0)); err != nil {
			t.Fatal(err)
		}
		// Existing: +..01, +..03, +..4000001 = 3 of 3.
		limitErr(t, hq.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "+905555000001"}}), "contacts", "3", "3")
		var id string
		if err := h.owner.QueryRow(context.Background(), `SELECT id FROM contacts WHERE tenant_id = $1 AND phone_e164 = '+905554000001'`, hq.tenantID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		hq.expect(hq.do(call{method: "DELETE", path: "/api/v1/contacts/" + id, token: owner}), 204, "")
		// Another new period: the deletion is behind it.
		if _, err := h.owner.Exec(context.Background(), `UPDATE subscriptions SET period_start = $2, period_end = $3 WHERE tenant_id = $1`,
			hq.tenantID, now.Add(-time.Minute), now.AddDate(0, 1, 1)); err != nil {
			t.Fatal(err)
		}
		hq.created(owner, "/api/v1/contacts", map[string]any{"phone": "+905555000001"})
		limitErr(t, hq.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "+905555000002"}}), "contacts", "3", "3")
		// Isolation: another company's quota is its own.
		ho := h.tenant("quotaother")
		other := ho.setupOwnerAs("owner@quotaother.test")
		ho.setSubscription("active", nil, "starter")
		ho.created(other, "/api/v1/contacts", map[string]any{"phone": "+905555000002"})
		if h.count("SELECT count(*) FROM contact_quota_members") != 0 {
			t.Fatal("tenant A's context sees quota rows of other tenants")
		}
	})

	t.Run("a higher tier is a prorated upgrade; a lower one waits for the renewal", func(t *testing.T) {
		hq.billingProfile(owner)
		now := time.Now().UTC().Truncate(time.Second)
		if _, err := h.owner.Exec(context.Background(), `UPDATE subscriptions SET period_start = $2, period_end = $3, billing_cycle = 'monthly' WHERE tenant_id = $1`,
			hq.tenantID, now.Add(-15*24*time.Hour), now.Add(15*24*time.Hour)); err != nil {
			t.Fatal(err)
		}
		h.svc.billing.SetClock(func() time.Time { return now })
		r := hq.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "starter", "billing_cycle": "monthly",
			"contact_tier": "c6"}})
		hq.expect(r, 200, "")
		f := r.data()["proforma"].(map[string]any)
		want := billing.Prorate(49000, now, now.Add(-15*24*time.Hour), now.Add(15*24*time.Hour))
		if r.data()["effect"] != "proforma" || f["kind"] != "upgrade" || f["net"] != billing.FormatKurus(want) || f["contact_tier"] != "c6" {
			t.Fatalf("upgrade: %s (want net %s)", r.raw, billing.FormatKurus(want))
		}
		tr := h.transfer(f["total"].(string), f["reference"].(string))
		h.match(tr["id"].(string), f["id"].(string))
		h.svc.planDB.InvalidateAll()
		if s := sub(hq.billingOverview(owner)); s["contact_tier"].(map[string]any)["key"] != "c6" || s["price"] != "519.00" {
			t.Fatalf("subscription after the upgrade: %v", s)
		}
		hq.created(owner, "/api/v1/contacts", map[string]any{"phone": "+905555000002"})
		// Down to c3: scheduled.
		r = hq.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "starter", "billing_cycle": "monthly",
			"contact_tier": "c3"}})
		hq.expect(r, 200, "")
		if r.data()["effect"] != "scheduled" || sub(r.data())["pending_contact_tier"] != "c3" {
			t.Fatalf("downgrade: %s", r.raw)
		}
		hq.expect(hq.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "starter",
			"billing_cycle": "monthly", "contact_tier": "nope"}}), 422, "VALIDATION_ERROR")
		// The renewal carries the plan and the scheduled tier as lines.
		clk := func() time.Time { return now.Add(6 * 24 * time.Hour) }
		h.svc.billing.SetClock(clk)
		res := hq.billingTick()
		if len(res.Issued) != 1 {
			t.Fatalf("renewal: %+v", res)
		}
		var lines int
		var tier *string
		if err := h.owner.QueryRow(context.Background(), `SELECT jsonb_array_length(lines), contact_tier FROM proformas WHERE tenant_id = $1 AND renewal`,
			hq.tenantID).Scan(&lines, &tier); err != nil || lines != 1 || tier == nil || *tier != "c3" {
			t.Fatalf("renewal lines %d tier %v %v", lines, tier, err)
		}
	})
}

// ownerCount counts as the database owner (platform tables).
func (h *harness) ownerCount(sql string, args ...any) int {
	h.t.Helper()
	var n int
	if err := h.owner.QueryRow(context.Background(), sql, args...).Scan(&n); err != nil {
		h.t.Fatal(err)
	}
	return n
}

func asAppErr(err error) *apperr.Error {
	e, _ := apperr.As(err)
	return e
}

func asString(v any) string {
	s, _ := v.(string)
	return s
}
