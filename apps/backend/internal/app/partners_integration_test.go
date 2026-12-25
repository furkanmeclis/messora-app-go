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
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/partners"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The provider programme (docs/PARTNERS.md, docs/PHASE-20.md P1): the
// public application, the platform admin's decision, the Partner API's
// sub-customers, credit ledger and template tariff.

// providerApplication is the body the website's server posts.
func providerApplication(email, company string) map[string]any {
	return map[string]any{"company": company, "contact_name": "Ayşe Demir", "email": email, "phone": "+90 532 123 45 67",
		"website": "easytrade.com.tr", "expected_monthly_messages": "50k_250k",
		"use_case": "E-fatura ve beyanname hatırlatmaları\nSMS yerine WhatsApp ile.", "locale": "tr",
		"consents": []map[string]any{{"key": "kvkk", "text": "KVKK Aydınlatma Metni'ni okudum."}}, "source_page": "/provider-programme",
		"attribution": map[string]any{"utm_source": "google"}}
}

func (h *harness) apply(body map[string]any) resp {
	h.t.Helper()
	return h.do(fromNewIP(call{host: platformHost, method: "POST", path: "/api/v1/partner-applications", body: body, noBFF: true}))
}

// providerPlan adds an active plan to the catalogue with the partner
// feature (and the API) on.
func (h *harness) providerPlan(key string, partner bool) {
	h.t.Helper()
	features := `{"partner": true, "public_api": true, "webhooks": true}`
	if !partner {
		features = `{"partner": false, "public_api": true}`
	}
	if _, err := h.owner.Exec(context.Background(), `INSERT INTO plans (key, name_tr, name_en, limits, features, price_monthly_cents, public)
		VALUES ($1, $1, $1, '{}', $2, 6900, false)`, key, features); err != nil {
		h.t.Fatal(err)
	}
	// As the plan editor does (Task 1.5): the moved features seed the
	// plan's matrix rows, which approvals and gates read.
	if _, err := h.owner.Exec(context.Background(), `INSERT INTO extension_plan_rules (plan_key, extension_key, state)
		SELECT $1, k, CASE WHEN ($2::jsonb)->>f = 'true' THEN 'included' ELSE 'purchasable' END
		FROM (VALUES ('public_api', 'public-api'), ('webhooks', 'webhooks')) AS m (f, k)`, key, features); err != nil {
		h.t.Fatal(err)
	}
	h.svc.planDB.InvalidateAll()
}

func (h *harness) applicationEvents(id string) []string {
	h.t.Helper()
	r := h.adminDo(call{method: "GET", path: "/partner-applications/" + id})
	h.expect(r, 200, "")
	var out []string
	for _, e := range r.data()["events"].([]any) {
		out = append(out, e.(map[string]any)["event"].(string))
	}
	return out
}

// An application from the website: received (with the applicant's e-mail;
// the admins are not e-mailed), listed with counts, approved into a new workspace with
// the provider plan and its owner invited; a second approval is refused.
// An applicant who already owns a workspace gets that one enabled; a
// rejection e-mails the reason.
func TestPartnerApplications(t *testing.T) {
	h := newHarness(t)
	h.platformSession() // a platform admin to tell
	h.providerPlan("provider", true)
	h.providerPlan("plain", false)
	if _, err := h.owner.Exec(context.Background(), `INSERT INTO plans (key, name_tr, name_en, limits, features, price_monthly_cents, public)
		VALUES ('no-api', 'no-api', 'no-api', '{}', '{"partner": true, "public_api": false}', 6900, false)`); err != nil {
		t.Fatal(err)
	}

	// Validation: a missing consent, a bad volume, a bad e-mail.
	bad := providerApplication("ayse@easytrade.com.tr", "EasyTrade")
	bad["consents"] = []map[string]any{{"key": "newsletter", "text": "Yes"}}
	h.expect(h.apply(bad), 422, "VALIDATION_ERROR")
	bad = providerApplication("ayse@easytrade.com.tr", "EasyTrade")
	bad["expected_monthly_messages"] = "lots"
	h.expect(h.apply(bad), 422, "")
	bad = providerApplication("not-an-address", "EasyTrade")
	h.expect(h.apply(bad), 422, "")

	adminMails := h.countMailTo("platform-admin@messora.test", "")
	r := h.apply(providerApplication("Ayse@EasyTrade.com.tr", "EasyTrade Yazılım A.Ş."))
	h.expect(r, 202, "")
	ref := r.data()["reference"].(string)
	if !strings.HasPrefix(ref, "PA-") || len(ref) != 11 {
		t.Fatalf("reference %q", ref)
	}
	m, _ := h.mailTo("ayse@easytrade.com.tr")
	if !strings.Contains(m.Body, ref) || !strings.Contains(m.Subject, "başvurunuz alındı") {
		t.Fatalf("received mail: %s\n%s", m.Subject, m.Body)
	}
	// The platform admins are not e-mailed: the queue in the admin panel
	// is where applications wait.
	if n := h.countMailTo("platform-admin@messora.test", ""); n != adminMails {
		t.Fatalf("admins got %d e-mails", n-adminMails)
	}
	// The same address again while it is open: the same reference, no
	// second e-mail.
	before := h.countMailTo("ayse@easytrade.com.tr", "")
	r = h.apply(providerApplication("ayse@easytrade.com.tr", "EasyTrade"))
	h.expect(r, 202, "")
	if r.data()["reference"] != ref || h.countMailTo("ayse@easytrade.com.tr", "") != before {
		t.Fatalf("duplicate: %s", r.raw)
	}

	// The queue.
	r = h.adminDo(call{method: "GET", path: "/partner-applications?status=pending"})
	h.expect(r, 200, "")
	apps := r.data()["applications"].([]any)
	counts := r.data()["counts"].(map[string]any)
	if len(apps) != 1 || counts["pending"] != float64(1) || counts["approved"] != float64(0) {
		t.Fatalf("list: %s", r.raw)
	}
	app := apps[0].(map[string]any)
	id := app["id"].(string)
	if app["email"] != "ayse@easytrade.com.tr" || app["website"] != "easytrade.com.tr" || app["submitted_ip"] == nil ||
		app["attribution"].(map[string]any)["utm_source"] != "google" || len(app["consents"].([]any)) != 1 {
		t.Fatalf("application: %v", app)
	}
	h.expect(h.adminDo(call{method: "GET", path: "/partner-applications?q=nobody"}), 200, "")
	r = h.adminDo(call{method: "GET", path: "/partner-applications/" + id})
	h.expect(r, 200, "")
	if len(r.data()["owned_workspaces"].([]any)) != 0 {
		t.Fatalf("owned: %s", r.raw)
	}
	// A workspace's own session cannot reach the queue.
	owner := h.ownerSession("owner@example.com", "Owner")
	h.expect(h.do(call{method: "GET", path: "/api/v1/platform/partner-applications", token: owner}), 404, "")

	// A plan without the partner feature, an unknown plan, a workspace the
	// applicant does not own.
	approve := func(body map[string]any) resp {
		return h.adminDo(call{method: "POST", path: "/partner-applications/" + id + "/approve", body: body})
	}
	h.expect(approve(map[string]any{"plan_key": "plain", "workspace": map[string]any{"mode": "new"}}), 422, "VALIDATION_ERROR")
	// Providers work through API keys: a plan without the public API is refused.
	h.expect(approve(map[string]any{"plan_key": "no-api", "workspace": map[string]any{"mode": "new"}}), 422, "VALIDATION_ERROR")
	h.expect(approve(map[string]any{"plan_key": "nope", "workspace": map[string]any{"mode": "new"}}), 422, "VALIDATION_ERROR")
	h.expect(approve(map[string]any{"plan_key": "provider", "workspace": map[string]any{"mode": "existing", "tenant_id": h.tenantID}}),
		422, "VALIDATION_ERROR")

	r = approve(map[string]any{"plan_key": "provider", "workspace": map[string]any{"mode": "new"}, "note": "Signed the contract"})
	h.expect(r, 200, "")
	inv, _ := r.data()["owner_invitation"].(map[string]any)
	got := r.data()["application"].(map[string]any)
	ws, _ := got["workspace"].(map[string]any)
	if inv == nil || inv["email"] != "ayse@easytrade.com.tr" || got["status"] != "approved" || ws == nil || ws["name"] != "EasyTrade Yazılım A.Ş." ||
		got["plan_key"] != "provider" || got["workspace_mode"] != "new" || got["decided_by"] == nil {
		t.Fatalf("approve: %s", r.raw)
	}
	var plan string
	if err := h.owner.QueryRow(context.Background(), `SELECT plan_key FROM tenants WHERE id = $1`, ws["id"]).Scan(&plan); err != nil || plan != "provider" {
		t.Fatalf("workspace plan %q %v", plan, err)
	}
	pl, err := h.svc.plans.Limits(context.Background(), uuid.MustParse(ws["id"].(string)))
	if err != nil || !pl.Has(entitlements.Partner) {
		t.Fatalf("provider plan: %v %v", pl.Features, err)
	}
	m, _ = h.mailTo("ayse@easytrade.com.tr")
	if !strings.Contains(m.Subject, "onaylandı") {
		t.Fatalf("approved mail: %s", m.Subject)
	}
	if ev := strings.Join(h.applicationEvents(id), ","); ev != "received,email_sent,approved,workspace_created,owner_invited,plan_assigned,email_sent" {
		t.Fatalf("timeline: %s", ev)
	}
	h.expect(approve(map[string]any{"plan_key": "provider", "workspace": map[string]any{"mode": "new"}}), 409, partners.CodeDecided)
	if n := h.platformCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'partner_application.approve'`); n != 1 {
		t.Fatalf("audit: %d", n)
	}

	// The owner of tenant #1 applies: the admin enables that workspace.
	r = h.apply(providerApplication("owner@example.com", "Acme"))
	h.expect(r, 202, "")
	r = h.adminDo(call{method: "GET", path: "/partner-applications?status=pending"})
	id2 := r.data()["applications"].([]any)[0].(map[string]any)["id"].(string)
	r = h.adminDo(call{method: "GET", path: "/partner-applications/" + id2})
	owned := r.data()["owned_workspaces"].([]any)
	if len(owned) != 1 || owned[0].(map[string]any)["id"] != h.tenantID.String() {
		t.Fatalf("owned: %s", r.raw)
	}
	r = h.adminDo(call{method: "POST", path: "/partner-applications/" + id2 + "/approve",
		body: map[string]any{"plan_key": "provider", "workspace": map[string]any{"mode": "existing", "tenant_id": h.tenantID}}})
	h.expect(r, 200, "")
	if r.data()["owner_invitation"] != nil {
		t.Fatalf("existing: %s", r.raw)
	}
	if err := h.owner.QueryRow(context.Background(), `SELECT plan_key FROM tenants WHERE id = $1`, h.tenantID).Scan(&plan); err != nil || plan != "provider" {
		t.Fatalf("tenant #1 plan %q %v", plan, err)
	}
	m, _ = h.mailTo("owner@example.com")
	if !strings.Contains(m.Body, "workspace="+h.tenantID.String()) || !strings.Contains(m.Body, "/docs/partner") {
		t.Fatalf("existing workspace mail: %s", m.Body)
	}

	// A rejection.
	h.expect(h.apply(providerApplication("spam@example.com", "Spam")), 202, "")
	r = h.adminDo(call{method: "GET", path: "/partner-applications?status=pending"})
	id3 := r.data()["applications"].([]any)[0].(map[string]any)["id"].(string)
	reject := func(reason string) resp {
		return h.adminDo(call{method: "POST", path: "/partner-applications/" + id3 + "/reject", body: map[string]any{"reason": reason}})
	}
	h.expect(reject("no"), 422, "")
	r = reject("Ticari unvan doğrulanamadı")
	h.expect(r, 200, "")
	if r.data()["status"] != "rejected" || r.data()["decision_reason"] != "Ticari unvan doğrulanamadı" {
		t.Fatalf("reject: %s", r.raw)
	}
	m, _ = h.mailTo("spam@example.com")
	if !strings.Contains(m.Body, "Ticari unvan doğrulanamadı") {
		t.Fatalf("rejected mail: %s", m.Body)
	}
	h.expect(reject("again please"), 409, partners.CodeDecided)
	r = h.adminDo(call{method: "GET", path: "/partner-applications"})
	counts = r.data()["counts"].(map[string]any)
	if counts["approved"] != float64(2) || counts["rejected"] != float64(1) || counts["pending"] != float64(0) {
		t.Fatalf("counts: %s", r.raw)
	}
}

// partnerPlan is the default plan with the partner feature on.
func partnerPlan() entitlements.Plan {
	p := entitlements.Default()
	f := map[entitlements.Feature]bool{}
	for k, v := range p.Features {
		f[k] = v
	}
	f[entitlements.Partner] = true
	p.Features = f
	return p
}

func grantBody(amount int, in time.Duration) map[string]any {
	return map[string]any{"amount": amount, "expires_at": time.Now().Add(in).UTC().Format(time.RFC3339), "reason": "Package"}
}

func idem(key string) map[string]string { return map[string]string{"Idempotency-Key": key} }

// The Partner API: 403 PARTNER_NOT_ENABLED without the feature, the
// partner scopes of API keys, idempotent sub-customers, grants (expiry
// required, idempotent for good), adjustments that never go below zero,
// the statement, the template tariff and the isolation of two providers.
func TestPartnerAPI(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
		SELECT id, '901', 'invoice_ready', 'tr', 'UTILITY', 'APPROVED',
		'[{"type":"HEADER","format":"TEXT","text":"{{1}}"},{"type":"BODY","text":"Merhaba {{1}}, {{2}} tarihli faturanız hazır."}]'
		FROM whatsapp_accounts`); err != nil {
		t.Fatal(err)
	}
	hb := h.tenant("beta")
	betaOwner := hb.ownerSession("beta@example.com", "Beta Owner")

	// Without the partner feature.
	h.planFor(map[uuid.UUID]entitlements.Plan{})
	r := h.do(call{method: "GET", path: "/api/v1/partner/customers", token: owner})
	h.expect(r, 403, entitlements.CodePartnerNotEnabled)
	if d := r.body["error"].(map[string]any)["details"].([]any)[0].(map[string]any); d["code"] != "partner" {
		t.Fatalf("details: %s", r.raw)
	}

	h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: partnerPlan(), hb.tenantID: partnerPlan()})
	key := h.apiKey(owner, partners.PermissionRead, partners.PermissionManage)
	readOnly := h.apiKey(owner, partners.PermissionRead)
	other := h.apiKey(owner, "contacts.read")
	betaKey := hb.apiKey(betaOwner, partners.PermissionRead, partners.PermissionManage)
	h.expect(h.do(call{method: "GET", path: "/api/v1/partner/customers", token: other}), 403, "FORBIDDEN")
	h.expect(h.do(call{method: "POST", path: "/api/v1/partner/customers", token: readOnly, body: map[string]any{"external_id": "x", "name": "x"}}),
		403, "FORBIDDEN")

	// Sub-customers: idempotent on external_id.
	create := map[string]any{"external_id": "acc-1042", "name": "Yıldız Muhasebe Ltd. Şti.", "display_name": "Yıldız Muhasebe",
		"contact_email": "mehmet@yildiz.com.tr", "metadata": map[string]any{"plan": "gold"}}
	r = h.do(call{method: "POST", path: "/api/v1/partner/customers", token: key, body: create})
	h.expect(r, 201, "")
	cust := r.data()["id"].(string)
	if r.data()["status"] != "active" || r.data()["metadata"].(map[string]any)["plan"] != "gold" {
		t.Fatalf("customer: %s", r.raw)
	}
	create["name"] = "Changed"
	r = h.do(call{method: "POST", path: "/api/v1/partner/customers", token: key, body: create})
	h.expect(r, 200, "")
	if r.data()["id"] != cust || r.data()["name"] != "Yıldız Muhasebe Ltd. Şti." {
		t.Fatalf("idempotent create: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/partner/customers", token: key,
		body: map[string]any{"external_id": "acc-2", "name": "Kaya Gıda", "status": "suspended"}}), 201, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/partner/customers", token: key, body: map[string]any{"external_id": "acc-3", "name": "  "}}), 422, "")
	r = h.do(call{method: "GET", path: "/api/v1/partner/customers?q=yildiz", token: key})
	h.expect(r, 200, "")
	r = h.do(call{method: "GET", path: "/api/v1/partner/customers?q=Yıldız", token: key})
	if len(r.list()) != 1 {
		t.Fatalf("search: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/partner/customers?status=suspended", token: key})
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["external_id"] != "acc-2" {
		t.Fatalf("status filter: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/partner/customers?limit=1", token: key})
	next, _ := r.body["meta"].(map[string]any)["next_cursor"].(string)
	if len(r.list()) != 1 || next == "" {
		t.Fatalf("page 1: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/partner/customers?limit=1&cursor=" + next, token: key})
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["id"] != cust {
		t.Fatalf("page 2: %s", r.raw)
	}
	r = h.do(call{method: "PATCH", path: "/api/v1/partner/customers/" + cust, token: key,
		body: map[string]any{"display_name": "Yıldız Mali Müşavirlik", "contact_email": nil, "contact_phone": "+905321234567"}})
	h.expect(r, 200, "")
	if r.data()["display_name"] != "Yıldız Mali Müşavirlik" || r.data()["contact_email"] != nil || r.data()["contact_phone"] != "+905321234567" ||
		r.data()["metadata"].(map[string]any)["plan"] != "gold" {
		t.Fatalf("patch: %s", r.raw)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/partner/customers/" + uuid.NewString(), token: key}), 404, "")

	// Grants: the expiry is required and in the future; the
	// Idempotency-Key is required and holds for good.
	credits := "/api/v1/partner/customers/" + cust + "/credits"
	noExpiry := map[string]any{"amount": 100, "reason": "Package"}
	h.expect(h.do(call{method: "POST", path: credits, token: key, body: noExpiry, headers: idem("grant-0001")}), 422, partners.CodeExpiryRequired)
	h.expect(h.do(call{method: "POST", path: credits, token: key, body: grantBody(100, -time.Hour), headers: idem("grant-0001")}), 422,
		partners.CodeExpiryRequired)
	h.expect(h.do(call{method: "POST", path: credits, token: key, body: grantBody(100, time.Hour)}), 422, "")
	h.expect(h.do(call{method: "POST", path: credits, token: key, body: grantBody(0, time.Hour), headers: idem("grant-0001")}), 422, "")
	late := grantBody(100, 30*24*time.Hour)
	r = h.do(call{method: "POST", path: credits, token: key, body: late, headers: idem("grant-0001")})
	h.expect(r, 201, "")
	lateLot := r.data()["lot"].(map[string]any)["id"]
	// Another caller with the same key (past the API's own replay window
	// for this principal): the same lot, nothing added.
	r = h.do(call{method: "POST", path: credits, token: owner, body: late, headers: idem("grant-0001")})
	h.expect(r, 200, "")
	if r.data()["lot"].(map[string]any)["id"] != lateLot || r.data()["balance"].(map[string]any)["available"] != float64(100) {
		t.Fatalf("idempotent grant: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: credits, token: owner, body: grantBody(5, time.Hour), headers: idem("grant-0001")}), 409,
		"IDEMPOTENCY_KEY_REUSED")
	r = h.do(call{method: "POST", path: credits, token: key, body: grantBody(50, 48*time.Hour), headers: idem("grant-0002")})
	h.expect(r, 201, "")
	soonLot := r.data()["lot"].(map[string]any)["id"]
	b := r.data()["balance"].(map[string]any)
	if b["available"] != float64(150) || b["next_expiry_amount"] != float64(50) {
		t.Fatalf("balance: %s", r.raw)
	}

	// Adjustments: never below zero, soonest expiry first.
	adjust := credits + "/adjustments"
	h.expect(h.do(call{method: "POST", path: adjust, token: key, body: map[string]any{"amount": -151, "reason": "Too much"}}), 402,
		partners.CodeInsufficientCredits)
	r = h.do(call{method: "POST", path: adjust, token: key, body: map[string]any{"amount": -60, "reason": "Duplicate grant"}})
	h.expect(r, 201, "")
	entries := r.data()["entries"].([]any)
	if len(entries) != 2 || entries[0].(map[string]any)["lot_id"] != soonLot || entries[0].(map[string]any)["amount"] != float64(-50) ||
		entries[1].(map[string]any)["lot_id"] != lateLot || entries[1].(map[string]any)["amount"] != float64(-10) ||
		r.data()["balance"].(map[string]any)["available"] != float64(90) {
		t.Fatalf("adjust: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: adjust, token: key, body: map[string]any{"amount": 5, "reason": "Goodwill"}}), 422,
		partners.CodeExpiryRequired)
	h.expect(h.do(call{method: "POST", path: adjust, token: key, body: map[string]any{"amount": 0, "reason": "Nothing"}}), 422, "")
	r = h.do(call{method: "POST", path: adjust, token: key, body: map[string]any{"amount": 5, "reason": "Goodwill",
		"expires_at": time.Now().Add(time.Hour).UTC().Format(time.RFC3339)}})
	h.expect(r, 201, "")
	if r.data()["lot"].(map[string]any)["source"] != "adjust" || r.data()["balance"].(map[string]any)["available"] != float64(95) {
		t.Fatalf("positive adjust: %s", r.raw)
	}

	// The statement: balance, open lots in spending order, entries newest
	// first with a cursor.
	r = h.do(call{method: "GET", path: credits + "?limit=2", token: readOnly})
	h.expect(r, 200, "")
	lots := r.data()["lots"].([]any)
	if len(lots) != 2 || lots[0].(map[string]any)["source"] != "adjust" || r.data()["balance"].(map[string]any)["available"] != float64(95) {
		t.Fatalf("statement: %s", r.raw)
	}
	if len(r.data()["entries"].([]any)) != 2 || r.body["meta"].(map[string]any)["next_cursor"] == nil {
		t.Fatalf("entries page: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: credits + "?limit=200", token: key})
	kinds := []string{}
	for _, e := range r.data()["entries"].([]any) {
		kinds = append(kinds, e.(map[string]any)["kind"].(string))
	}
	if strings.Join(kinds, ",") != "adjust,adjust,adjust,grant,grant" {
		t.Fatalf("entries: %v", kinds)
	}

	// The template tariff.
	r = h.do(call{method: "GET", path: "/api/v1/partner/templates", token: key})
	h.expect(r, 200, "")
	var invoice map[string]any
	for _, x := range r.list() {
		if x.(map[string]any)["name"] == "invoice_ready" {
			invoice = x.(map[string]any)
		}
	}
	vars, _ := invoice["variables"].(map[string]any)
	if invoice == nil || invoice["credits"] != float64(1) || invoice["cost_source"] != "default" || len(vars["body"].([]any)) != 2 ||
		len(vars["header"].([]any)) != 1 {
		t.Fatalf("templates: %s", r.raw)
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": -1}}), 422, "")
	r = h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 2}})
	h.expect(r, 200, "")
	if r.data()["language"] != nil || r.data()["credits"] != float64(2) {
		t.Fatalf("cost: %s", r.raw)
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 3,
		"language": "tr"}}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: readOnly, body: map[string]any{"credits": 3}}),
		403, "FORBIDDEN")
	r = h.do(call{method: "GET", path: "/api/v1/partner/templates", token: key})
	for _, x := range r.list() {
		if x := x.(map[string]any); x["name"] == "invoice_ready" && (x["credits"] != float64(3) || x["cost_source"] != "language") {
			t.Fatalf("language cost: %v", x)
		}
	}
	if c, err := h.svc.partners.TemplateCost(h.ctx(), h.svc.queries, "invoice_ready", "en"); err != nil || c != 2 {
		t.Fatalf("TemplateCost en: %d %v", c, err)
	}

	// Two providers: the same external_id in each, and neither sees the
	// other's customers, credits or tariff.
	r = hb.do(call{method: "POST", path: "/api/v1/partner/customers", token: betaKey, body: map[string]any{"external_id": "acc-1042", "name": "Beta's"}})
	h.expect(r, 201, "")
	betaCust := r.data()["id"].(string)
	h.expect(hb.do(call{method: "GET", path: "/api/v1/partner/customers/" + cust, token: betaKey}), 404, "")
	h.expect(hb.do(call{method: "GET", path: credits, token: betaKey}), 404, "")
	h.expect(hb.do(call{method: "POST", path: credits, token: betaKey, body: grantBody(5, time.Hour), headers: idem("beta-grant-1")}), 404, "")
	r = hb.do(call{method: "GET", path: "/api/v1/partner/customers", token: betaKey})
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["id"] != betaCust {
		t.Fatalf("beta list: %s", r.raw)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/partner/customers/" + betaCust, token: key}), 404, "")
	for _, table := range []string{"partner_customers", "partner_credit_lots", "partner_credit_entries", "partner_template_costs"} {
		var n int
		if err := h.pool.QueryRow(hb.ctx(), `SELECT count(*) FROM `+table+` WHERE tenant_id = $1`, h.tenantID).Scan(&n); err != nil || n != 0 {
			t.Fatalf("%s: beta sees %d of tenant #1's rows (%v)", table, n, err)
		}
	}
	// The ledger's entries cannot be changed by a workspace.
	if _, err := h.pool.Exec(h.ctx(), `UPDATE partner_credit_entries SET amount = 1`); err == nil || !strings.Contains(err.Error(), "permission denied") {
		t.Fatalf("entries are append-only: %v", err)
	}
}

// partnerCustomer creates a customer with credits through the service.
func (h *harness) partnerCustomer(ext string, grants ...partnerGrant) uuid.UUID {
	h.t.Helper()
	c, _, err := h.svc.partners.CreateCustomer(h.ctx(), apiPartnerCustomer(ext))
	if err != nil {
		h.t.Fatal(err)
	}
	for i, g := range grants {
		at := g.expires
		if _, _, err := h.svc.partners.Grant(h.ctx(), c.Id, apiGrant(g.amount, at), ext+"-grant-"+string(rune('a'+i))+"-key"); err != nil {
			h.t.Fatal(err)
		}
	}
	return c.Id
}

type partnerGrant struct {
	amount  int64
	expires time.Time
}

// ledgerConsistent checks every lot against its entries: what is
// available and held is what the entries say.
func (h *harness) ledgerConsistent(customer uuid.UUID) {
	h.t.Helper()
	rows, err := h.pool.Query(h.ctx(), `
		SELECT l.id, l.amount, l.remaining, l.reserved,
		  coalesce(sum(CASE e.kind WHEN 'grant' THEN e.amount WHEN 'adjust' THEN e.amount WHEN 'reserve' THEN -e.amount
		    WHEN 'release' THEN e.amount WHEN 'expire' THEN -e.amount ELSE 0 END), 0),
		  coalesce(sum(CASE e.kind WHEN 'reserve' THEN e.amount WHEN 'consume' THEN -e.amount WHEN 'release' THEN -e.amount ELSE 0 END), 0)
		FROM partner_credit_lots l LEFT JOIN partner_credit_entries e ON e.lot_id = l.id
		WHERE l.customer_id = $1 GROUP BY l.id`, customer)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var id uuid.UUID
		var amount, remaining, reserved, avail, held int64
		if err := rows.Scan(&id, &amount, &remaining, &reserved, &avail, &held); err != nil {
			h.t.Fatal(err)
		}
		if avail != remaining || held != reserved || remaining+reserved > amount {
			h.t.Fatalf("lot %s: remaining %d (entries %d), reserved %d (entries %d), amount %d", id, remaining, avail, reserved, held, amount)
		}
	}
}

// Concurrent reservations never spend a credit twice: 40 sends of 10
// credits against 100 credits reserve exactly 10 times; consuming and
// releasing settle them once each.
func TestPartnerLedgerConcurrency(t *testing.T) {
	h := newHarness(t)
	ps := h.svc.partners
	now := time.Now()
	cust := h.partnerCustomer("conc", partnerGrant{60, now.Add(24 * time.Hour)}, partnerGrant{40, now.Add(time.Hour)})

	const sends = 40
	var wg sync.WaitGroup
	var mu sync.Mutex
	var held []partners.Reservation
	insufficient := 0
	start := make(chan struct{})
	for i := range sends {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			err := ps.InTx(h.ctx(), func(tx pgx.Tx) error {
				r, err := ps.Reserve(h.ctx(), tx, cust, 10, "msg-"+string(rune('A'+i)))
				if err == nil {
					mu.Lock()
					held = append(held, r)
					mu.Unlock()
				}
				return err
			})
			if e, ok := apperr.As(err); ok && e.Code == partners.CodeInsufficientCredits {
				mu.Lock()
				insufficient++
				mu.Unlock()
			} else if err != nil {
				t.Error(err)
			}
		}()
	}
	close(start)
	wg.Wait()
	if len(held) != 10 || insufficient != sends-10 {
		t.Fatalf("%d reserved, %d refused", len(held), insufficient)
	}
	b, err := ps.Balance(h.ctx(), cust)
	if err != nil || b.Available != 0 || b.Reserved != 100 {
		t.Fatalf("after reservations: %+v %v", b, err)
	}
	// The soonest lot went first: the first reservations hold it.
	h.ledgerConsistent(cust)

	// Half are consumed, half released, concurrently; settling one twice
	// is refused.
	for i, r := range held {
		wg.Add(1)
		go func() {
			defer wg.Done()
			err := ps.InTx(h.ctx(), func(tx pgx.Tx) error {
				if i%2 == 0 {
					return ps.Consume(h.ctx(), tx, r.ID)
				}
				return ps.Release(h.ctx(), tx, r.ID)
			})
			if err != nil {
				t.Error(err)
			}
		}()
	}
	wg.Wait()
	err = ps.InTx(h.ctx(), func(tx pgx.Tx) error { return ps.Consume(h.ctx(), tx, held[0].ID) })
	if e, ok := apperr.As(err); !ok || e.Code != partners.CodeSettled {
		t.Fatalf("settled twice: %v", err)
	}
	if b, _ = ps.Balance(h.ctx(), cust); b.Available != 50 || b.Reserved != 0 {
		t.Fatalf("after settling: %+v", b)
	}
	h.ledgerConsistent(cust)

	// A suspended customer cannot reserve; an unknown one is not found.
	if _, err := h.svc.partners.UpdateCustomer(h.ctx(), cust, partners.CustomerPatch{PartnerCustomerUpdate: apiStatus("suspended")}); err != nil {
		t.Fatal(err)
	}
	err = ps.InTx(h.ctx(), func(tx pgx.Tx) error { _, err := ps.Reserve(h.ctx(), tx, cust, 1, ""); return err })
	if e, ok := apperr.As(err); !ok || e.Code != partners.CodeSuspended {
		t.Fatalf("suspended: %v", err)
	}
	err = ps.InTx(h.ctx(), func(tx pgx.Tx) error { _, err := ps.Reserve(h.ctx(), tx, uuid.New(), 1, ""); return err })
	if e, ok := apperr.As(err); !ok || e.Status != 404 {
		t.Fatalf("unknown: %v", err)
	}
}

// The expiry job writes the remainder of a lot past its expiry off with an
// expire entry (as the platform job, across companies); credits held by a
// send stay held, and expire when the send is released.
func TestPartnerCreditExpiry(t *testing.T) {
	h := newHarness(t)
	ps := h.svc.partners
	now := time.Now()
	cust := h.partnerCustomer("exp", partnerGrant{30, now.Add(time.Hour)}, partnerGrant{20, now.Add(48 * time.Hour)})
	hb := h.tenant("beta")
	other, _, err := ps.CreateCustomer(hb.ctx(), apiPartnerCustomer("exp"))
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := ps.Grant(hb.ctx(), other.Id, apiGrant(7, now.Add(time.Hour)), "beta-exp-grant-1"); err != nil {
		t.Fatal(err)
	}
	var held partners.Reservation
	if err := ps.InTx(h.ctx(), func(tx pgx.Tx) error {
		var err error
		held, err = ps.Reserve(h.ctx(), tx, cust, 12, "msg-1")
		return err
	}); err != nil {
		t.Fatal(err)
	}
	if len(held.Lots) != 1 || held.Lots[0].Amount != 12 {
		t.Fatalf("reservation: %+v", held)
	}

	// Nothing is due yet.
	if res, err := ps.ExpireDue(context.Background()); err != nil || res.Credits != 0 {
		t.Fatalf("early: %+v %v", res, err)
	}
	// Two hours later the first lot (and beta's) has expired.
	ps.SetClock(func() time.Time { return now.Add(2 * time.Hour) })
	defer ps.SetClock(time.Now)
	if b, _ := ps.Balance(h.ctx(), cust); b.Available != 20 || b.Reserved != 12 {
		t.Fatalf("before the job: %+v", b)
	}
	res, err := ps.ExpireDue(context.Background())
	if err != nil || res.Credits != 18+7 || res.Customers != 2 {
		t.Fatalf("expire: %+v %v", res, err)
	}
	if res, _ = ps.ExpireDue(context.Background()); res.Credits != 0 {
		t.Fatalf("twice: %+v", res)
	}
	if b, _ := ps.Balance(h.ctx(), cust); b.Available != 20 || b.Reserved != 12 {
		t.Fatalf("after the job: %+v", b)
	}
	if b, _ := ps.Balance(hb.ctx(), other.Id); b.Available != 0 {
		t.Fatalf("beta after the job: %+v", b)
	}
	// The held credits come back after the expiry: they expire at once.
	if err := ps.InTx(h.ctx(), func(tx pgx.Tx) error { return ps.Release(h.ctx(), tx, held.ID) }); err != nil {
		t.Fatal(err)
	}
	if b, _ := ps.Balance(h.ctx(), cust); b.Available != 20 || b.Reserved != 0 {
		t.Fatalf("after the release: %+v", b)
	}
	st, _, err := ps.Statement(h.ctx(), cust, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	var kinds []string
	for _, e := range st.Entries {
		kinds = append(kinds, string(e.Kind))
	}
	if strings.Join(kinds, ",") != "expire,release,expire,reserve,grant,grant" {
		t.Fatalf("entries: %v", kinds)
	}
	var expiredAt *time.Time
	if err := h.pool.QueryRow(h.ctx(), `SELECT expired_at FROM partner_credit_lots WHERE id = $1`, held.Lots[0].LotID).Scan(&expiredAt); err != nil ||
		expiredAt == nil {
		t.Fatalf("expired_at: %v %v", expiredAt, err)
	}
	h.ledgerConsistent(cust)
	// A new reservation spends the lot that is left.
	err = ps.InTx(h.ctx(), func(tx pgx.Tx) error { _, err := ps.Reserve(h.ctx(), tx, cust, 21, ""); return err })
	if e, ok := apperr.As(err); !ok || e.Code != partners.CodeInsufficientCredits || e.Status != 402 {
		t.Fatalf("over the rest: %v", err)
	}
	if errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
}

func apiPartnerCustomer(ext string) api.PartnerCustomerCreate {
	return api.PartnerCustomerCreate{ExternalId: ext, Name: "Customer " + ext}
}

func apiGrant(amount int64, expires time.Time) api.PartnerCreditGrant {
	return api.PartnerCreditGrant{Amount: amount, ExpiresAt: &expires, Reason: "Package"}
}

func apiStatus(s string) api.PartnerCustomerUpdate {
	st := api.PartnerCustomerStatus(s)
	return api.PartnerCustomerUpdate{Status: &st}
}
