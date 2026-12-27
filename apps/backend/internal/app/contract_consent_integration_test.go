//go:build integration

package app

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
)

// failingMailer refuses every message.
type failingMailer struct{}

func (failingMailer) Enabled(context.Context) bool               { return true }
func (failingMailer) Send(context.Context, mailer.Message) error { return errors.New("smtp is down") }

// contractMails are the captured e-mails to addr that carry the contracts.
func (h *harness) contractMails(addr string) []mailer.Message {
	h.mail.mu.Lock()
	defer h.mail.mu.Unlock()
	var out []mailer.Message
	for _, m := range h.mail.sent {
		if m.To == addr && len(m.Attachments) > 0 {
			out = append(out, m)
		}
	}
	return out
}

// Nothing is ordered without the consent to the distance sales agreement
// and the pre-information form, and every consent is recorded with exactly
// the texts that were shown (docs/BILLING.md "Contract consent").
func TestContractConsent(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	h.useBillingClock(time.Now().UTC().Truncate(time.Second))
	h.extPrice("public-api", map[string]any{"model": "subscription", "price_month_cents": 3000})
	h.matrixCell("growth", "public-api", "purchasable")

	hc := h.tenant("consentco")
	owner := hc.setupOwnerAs("owner@consentco.test")
	trialEnd := time.Now().Add(3 * 24 * time.Hour)
	hc.setSubscription("trial", &trialEnd, "growth")
	hc.billingProfile(owner)

	texts := func(lang string) map[string]any {
		r := hc.do(call{method: "GET", path: "/api/v1/billing/contracts?language=" + lang, token: owner})
		hc.expect(r, 200, "")
		return r.data()
	}
	sha := func(texts map[string]any, key string) string { return texts[key].(map[string]any)["sha256"].(string) }
	consent := func(lang string) map[string]any {
		d := texts(lang)
		return map[string]any{"accepted": true, "distance_sales": sha(d, "distance_sales"), "pre_information": sha(d, "pre_information")}
	}
	order := func(path string, body map[string]any) resp {
		return hc.do(call{method: "POST", path: "/api/v1" + path, token: owner, body: body, noConsent: true})
	}
	count := func() (n int) {
		if err := h.owner.QueryRow(context.Background(), `SELECT (SELECT count(*) FROM proformas WHERE tenant_id = $1) + (SELECT count(*) FROM contract_acceptances WHERE tenant_id = $1)`,
			hc.tenantID).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	plan := map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}
	with := func(body, c map[string]any) map[string]any {
		out := map[string]any{"consent": c}
		for k, v := range body {
			out[k] = v
		}
		return out
	}

	t.Run("the texts name the seller and are in the member's language", func(t *testing.T) {
		tr, de := texts("tr"), texts("de")
		body := tr["distance_sales"].(map[string]any)["body"].(string)
		if !strings.Contains(body, "Messora Teknoloji A.Ş.") || strings.Contains(body, "{{") {
			t.Fatalf("the seller is not filled in: %.300s", body)
		}
		if de["pre_information"].(map[string]any)["language"] != "de" || sha(tr, "distance_sales") == sha(de, "distance_sales") {
			t.Fatal("the German texts are not German")
		}
	})

	t.Run("an order without consent is refused and leaves nothing behind", func(t *testing.T) {
		notTicked := consent("tr")
		notTicked["accepted"] = false
		for _, o := range []struct {
			path string
			body map[string]any
		}{
			{"/billing/plan-change", plan},
			{"/billing/plan-change", with(plan, notTicked)},
			{"/billing/proformas", map[string]any{"kind": "ai_credits", "pack_key": "c1000"}},
			{"/extensions/public-api/purchase", map[string]any{}},
		} {
			hc.expect(order(o.path, o.body), 409, billing.CodeConsentRequired)
		}
		mixed := consent("tr")
		mixed["pre_information"] = consent("en")["pre_information"]
		hc.expect(order("/billing/plan-change", with(plan, mixed)), 409, billing.CodeContractChanged)
		stale := consent("tr")
		stale["distance_sales"] = strings.Repeat("0", 64)
		hc.expect(order("/billing/plan-change", with(plan, stale)), 409, billing.CodeContractChanged)
		if n := count(); n != 0 {
			t.Fatalf("%d records of refused orders", n)
		}
	})

	t.Run("a support session cannot accept for the company", func(t *testing.T) {
		r := h.adminDo(call{method: "POST", path: "/tenants/" + hc.tenantID.String() + "/support-sessions", body: map[string]any{"reason": "Help with the order", "write": true}})
		if r.status >= 300 {
			t.Fatalf("support session: %d %s", r.status, r.raw)
		}
		u, err := url.Parse(r.data()["redirect_url"].(string))
		if err != nil {
			t.Fatal(err)
		}
		r = hc.do(call{method: "POST", path: "/api/v1/auth/handoff", body: map[string]any{"token": u.Query().Get("token")}})
		hc.expect(r, 200, "")
		support := r.data()["session_token"].(string)
		hc.expect(hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: support, body: with(plan, consent("tr"))}), 403, billing.CodeConsentPersonOnly)
	})

	t.Run("the preview prices an order and keeps nothing", func(t *testing.T) {
		preview := func(body map[string]any) map[string]any {
			r := order("/billing/order-preview", body)
			hc.expect(r, 200, "")
			if r.data()["consent_required"] != true {
				t.Fatalf("no consent required: %s", r.raw)
			}
			return r.data()["order"].(map[string]any)
		}
		if o := preview(map[string]any{"plan": plan}); o["effect"] != "proforma" || o["kind"] != "plan" || o["total"] == "0.00" || len(o["lines"].([]any)) == 0 ||
			o["buyer"].(map[string]any)["name"] == "" || o["proforma_number"] != nil {
			t.Fatalf("plan: %v", o)
		}
		if o := preview(map[string]any{"pack_key": "c1000"}); o["effect"] != "proforma" || o["kind"] != "ai_credits" {
			t.Fatalf("credits: %v", o)
		}
		if o := preview(map[string]any{"extension": "public-api"}); o["effect"] != "pending" || o["net"] != "30.00" {
			t.Fatalf("extension: %v", o)
		}
		hc.expect(order("/billing/order-preview", map[string]any{}), 422, "VALIDATION_ERROR")
		hc.expect(order("/billing/order-preview", map[string]any{"pack_key": "c1000", "plan": plan}), 422, "VALIDATION_ERROR")
		hc.expect(order("/billing/order-preview", map[string]any{"pack_key": "none"}), 422, "VALIDATION_ERROR")
		if n := count(); n != 0 {
			t.Fatalf("a preview left %d records", n)
		}
	})

	var proforma map[string]any
	t.Run("an accepted order is recorded and the buyer gets the texts", func(t *testing.T) {
		c := consent("tr")
		c["immediate_start"] = true
		r := order("/billing/plan-change", with(plan, c))
		hc.expect(r, 200, "")
		proforma = r.data()["proforma"].(map[string]any)
		b := h.adminDo(call{method: "GET", path: "/tenants/" + hc.tenantID.String() + "/billing"})
		h.expect(b, 200, "")
		list := b.data()["contract_acceptances"].([]any)
		if len(list) != 1 {
			t.Fatalf("acceptances: %v", list)
		}
		a := list[0].(map[string]any)
		o := a["order"].(map[string]any)
		if a["user_email"] != "owner@consentco.test" || a["proforma_id"] != proforma["id"] || a["language"] != "tr" || a["immediate_start"] != true ||
			a["distance_sales_sha256"] != c["distance_sales"] || a["pre_information_version"] == "" || a["mailed_at"] == nil ||
			o["proforma_number"] != proforma["number"] || o["total"] != proforma["total"] {
			t.Fatalf("acceptance: %v", a)
		}
		mails := h.contractMails("owner@consentco.test")
		if len(mails) != 1 || len(mails[0].Attachments) != 2 {
			t.Fatalf("contract e-mails: %d", len(mails))
		}
		for _, f := range mails[0].Attachments {
			if !bytes.HasPrefix(f.Data, []byte("%PDF-")) || !strings.HasSuffix(f.Filename, ".pdf") {
				t.Fatalf("attachment %s", f.Filename)
			}
		}
		// The website's text or the seller may change later: the record still
		// shows what was accepted.
		h.expect(h.adminDo(call{method: "PUT", path: "/billing/settings", body: map[string]any{"seller": map[string]any{
			"company_name": "Another Seller Ltd", "tax_office": "Beşiktaş", "tax_number": "9876543210", "address": "Levent, İstanbul",
			"email": "fatura@messora.test", "phone": "", "website": "https://messora.tech", "invoice_note": "", "bank_accounts": []any{
				map[string]any{"bank_name": "Örnek Bank", "account_holder": "Messora", "iban": "TR33 0006 1005 1978 6457 8413 26"}}}}}), 200, "")
		hc.expect(order("/billing/plan-change", with(plan, c)), 409, billing.CodeContractChanged)
		var body string
		if err := h.owner.QueryRow(context.Background(), `SELECT body FROM contract_texts WHERE sha256 = $1`, c["distance_sales"]).Scan(&body); err != nil ||
			!strings.Contains(body, "Messora Teknoloji A.Ş.") {
			t.Fatalf("stored text: %v %.200s", err, body)
		}
		for _, doc := range []string{"distance_sales", "pre_information"} {
			st, _, pdf := h.libGet(adminHost, h.platformSession(), "/api/v1/platform/billing/contract-acceptances/"+a["id"].(string)+"/pdf?document="+doc)
			if st != 200 || !bytes.HasPrefix(pdf, []byte("%PDF-")) {
				t.Fatalf("%s: %d %.200s", doc, st, pdf)
			}
		}
	})

	t.Run("the record cannot be changed by the company or by billing", func(t *testing.T) {
		if _, err := h.pool.Exec(hc.ctx(), `UPDATE contract_acceptances SET user_name = 'x'`); err == nil {
			t.Fatal("the application role changed an acceptance")
		}
		if _, err := h.pool.Exec(hc.ctx(), `DELETE FROM contract_acceptances`); err == nil {
			t.Fatal("the application role deleted an acceptance")
		}
	})

	t.Run("an extension ordered in the trial is recorded without a proforma", func(t *testing.T) {
		r := order("/extensions/public-api/purchase", map[string]any{"consent": consent("en")})
		hc.expect(r, 200, "")
		var kind, summary string
		var pf *string
		if err := h.owner.QueryRow(context.Background(), `SELECT order_kind, proforma_id::text, order_summary::text FROM contract_acceptances WHERE tenant_id = $1 ORDER BY id DESC LIMIT 1`,
			hc.tenantID).Scan(&kind, &pf, &summary); err != nil {
			t.Fatal(err)
		}
		var o map[string]any
		_ = json.Unmarshal([]byte(summary), &o)
		if kind != "extension" || pf != nil || o["effect"] != "pending" || o["net"] != "30.00" {
			t.Fatalf("%s %v %s", kind, pf, summary)
		}
	})

	t.Run("a copy that could not be sent is sent by the billing job", func(t *testing.T) {
		before := len(h.contractMails("owner@consentco.test"))
		h.mail.mu.Lock()
		h.mail.to = failingMailer{}
		h.mail.mu.Unlock()
		hc.expect(order("/billing/proformas", map[string]any{"kind": "ai_credits", "pack_key": "c1000", "consent": consent("tr")}), 201, "")
		h.mail.mu.Lock()
		h.mail.to = nil
		h.mail.mu.Unlock()
		if n := hc.count(`SELECT count(*) FROM contract_acceptances WHERE mailed_at IS NULL`); n != 1 {
			t.Fatalf("%d unsent", n)
		}
		if _, err := h.owner.Exec(context.Background(), `UPDATE contract_acceptances SET accepted_at = accepted_at - interval '10 minutes' WHERE mailed_at IS NULL`); err != nil {
			t.Fatal(err)
		}
		hc.billingTick()
		hc.billingTick()
		// The failed attempt, then one copy.
		if n := len(h.contractMails("owner@consentco.test")) - before; n != 2 {
			t.Fatalf("%d attempts", n)
		}
		if n := hc.count(`SELECT count(*) FROM contract_acceptances WHERE mailed_at IS NULL`); n != 0 {
			t.Fatalf("%d unsent", n)
		}
	})

	t.Run("paying by card asks only when the proforma has no consent yet", func(t *testing.T) {
		h.fakePaytr()
		h.enablePaytr(nil)
		id := proforma["id"].(string)
		r := order("/billing/order-preview", map[string]any{"proforma_id": id})
		hc.expect(r, 200, "")
		if r.data()["consent_required"] != false {
			t.Fatalf("asked again: %s", r.raw)
		}
		hc.expect(order("/billing/proformas/"+id+"/card-checkout", map[string]any{}), 201, "")
		// As a renewal: issued without an order.
		if _, err := h.owner.Exec(context.Background(), `UPDATE contract_acceptances SET proforma_id = NULL WHERE proforma_id = $1`, id); err != nil {
			t.Fatal(err)
		}
		r = order("/billing/order-preview", map[string]any{"proforma_id": id})
		if r.data()["consent_required"] != true || r.data()["order"].(map[string]any)["effect"] != "card_payment" {
			t.Fatalf("not asked: %s", r.raw)
		}
		hc.expect(order("/billing/proformas/"+id+"/card-checkout", map[string]any{}), 409, billing.CodeConsentRequired)
		hc.expect(order("/billing/proformas/"+id+"/card-checkout", map[string]any{"consent": consent("fr")}), http.StatusCreated, "")
		hc.expect(order("/billing/proformas/"+id+"/card-checkout", map[string]any{}), http.StatusCreated, "")
	})
}
