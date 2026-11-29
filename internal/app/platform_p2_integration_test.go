//go:build integration

package app

import (
	"context"
	"fmt"
	"strings"
	"testing"
)

// Phase 18 P2: the admin panel's lists (filters, sorting, numbered pages),
// runtime settings, the entitlement catalogue and Tech Provider onboarding
// tracking. Platform scope only: a company's session never reaches them.

func total(t *testing.T, r resp) int {
	t.Helper()
	m, _ := r.body["meta"].(map[string]any)
	n, ok := m["total"].(float64)
	if !ok {
		t.Fatalf("no meta.total: %s", r.raw)
	}
	return int(n)
}

func TestPlatformListsP2(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	h.platformSession()
	for i := range 3 {
		r := h.adminDo(call{method: "POST", path: "/tenants", body: map[string]any{"name": fmt.Sprintf("Liste Firma %d", i), "slug": fmt.Sprintf("liste-%d", i)}})
		h.expect(r, 201, "")
	}

	t.Run("tenants: search, sort, numbered pages", func(t *testing.T) {
		r := h.adminDo(call{method: "GET", path: "/tenants?q=liste-&sort=name_desc&page=1&limit=2"})
		h.expect(r, 200, "")
		if total(t, r) != 3 || len(r.list()) != 2 || r.list()[0].(map[string]any)["slug"] != "liste-2" {
			t.Fatalf("page 1: %s", r.raw)
		}
		r = h.adminDo(call{method: "GET", path: "/tenants?q=liste-&sort=name_desc&page=2&limit=2"})
		if len(r.list()) != 1 || r.list()[0].(map[string]any)["slug"] != "liste-0" {
			t.Fatalf("page 2: %s", r.raw)
		}
		// Cursor paging still works, with the new filters.
		r = h.adminDo(call{method: "GET", path: "/tenants?q=liste-&limit=2&subscription_status=trial"})
		h.expect(r, 200, "")
		next, _ := r.body["meta"].(map[string]any)["next_cursor"].(string)
		if len(r.list()) != 2 || next == "" {
			t.Fatalf("cursor page: %s", r.raw)
		}
		r = h.adminDo(call{method: "GET", path: "/tenants?q=liste-&limit=2&cursor=" + next})
		if len(r.list()) != 1 {
			t.Fatalf("second cursor page: %s", r.raw)
		}
		r = h.adminDo(call{method: "GET", path: "/tenants?plan=none&q=liste-&page=1"})
		if total(t, r) != 0 {
			t.Fatalf("new companies have a plan (trial Growth): %s", r.raw)
		}
		if r := h.adminDo(call{method: "GET", path: "/tenants?sort=bogus"}); r.status < 400 || r.status >= 500 {
			t.Fatalf("unknown sort: %d", r.status)
		}
	})

	t.Run("accounts and audit filters", func(t *testing.T) {
		r := h.adminDo(call{method: "GET", path: "/users?platform_admin=true&page=1"})
		h.expect(r, 200, "")
		if total(t, r) != 1 || r.list()[0].(map[string]any)["is_platform_admin"] != true {
			t.Fatalf("admins: %s", r.raw)
		}
		r = h.adminDo(call{method: "GET", path: "/audit-logs?action=tenant.&page=1"})
		h.expect(r, 200, "")
		if total(t, r) < 3 {
			t.Fatalf("tenant.* entries: %s", r.raw)
		}
		for _, e := range r.list() {
			if !strings.HasPrefix(e.(map[string]any)["action"].(string), "tenant.") {
				t.Fatalf("prefix filter leaked %v", e)
			}
		}
		r = h.adminDo(call{method: "GET", path: "/audit-logs?q=liste-1&page=1"})
		if total(t, r) < 1 {
			t.Fatalf("search: %s", r.raw)
		}
		r = h.adminDo(call{method: "GET", path: "/audit-logs?from=2000-01-01&to=2000-01-02&page=1"})
		if total(t, r) != 0 {
			t.Fatalf("date range: %s", r.raw)
		}
	})

	t.Run("plan audit trail", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PATCH", path: "/plans/pro", body: map[string]any{"sort_order": 31}}), 200, "")
		r := h.adminDo(call{method: "GET", path: "/audit-logs?plan_key=pro&page=1"})
		if total(t, r) != 1 || r.list()[0].(map[string]any)["action"] != "plan.update" {
			t.Fatalf("plan trail: %s", r.raw)
		}
	})

	t.Run("billing and request lists take search and dates", func(t *testing.T) {
		for _, p := range []string{"/billing/proformas?q=x&from=2026-01-01&to=2026-12-31", "/billing/invoices?q=x", "/billing/transfers?q=x&from=2026-01-01",
			"/billing/subscriptions?q=liste-&plan=growth", "/plan-requests?q=x&from=2026-01-01", "/support-sessions?status=active&from=2026-01-01"} {
			h.expect(h.adminDo(call{method: "GET", path: p}), 200, "")
		}
		r := h.adminDo(call{method: "GET", path: "/billing/subscriptions?q=liste-"})
		if len(r.list()) != 3 {
			t.Fatalf("subscriptions search: %s", r.raw)
		}
	})
}

func TestPlatformRuntimeSettings(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	h.platformSession()
	owner, _ := h.setupOwner()

	r := h.adminDo(call{method: "GET", path: "/runtime-settings"})
	h.expect(r, 200, "")
	d := r.data()
	if d["signup"].(map[string]any)["trial_days"] != float64(14) || d["media"].(map[string]any)["import_max_mb"] != float64(50) ||
		d["flags"].(map[string]any)["passkeys"] != false || len(d["catalogue"].(map[string]any)["flags"].([]any)) == 0 {
		t.Fatalf("defaults: %s", r.raw)
	}

	t.Run("validation", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PATCH", path: "/runtime-settings", body: map[string]any{"legal": map[string]any{
			"privacy_url": "http://insecure.example", "terms_url": "https://x.example", "cookies_url": "", "data_request_url": ""}}}), 422, "")
		h.expect(h.adminDo(call{method: "PATCH", path: "/runtime-settings", body: map[string]any{"flags": map[string]any{"teleport": true}}}), 422, "")
	})

	t.Run("a change applies at once and is audited", func(t *testing.T) {
		r := h.adminDo(call{method: "PATCH", path: "/runtime-settings", body: map[string]any{
			"signup":   map[string]any{"trial_days": 30},
			"fairness": map[string]any{"tenant_share": 0.25, "tenant_campaign_mps": 120},
			"media":    map[string]any{"import_max_mb": 1, "logo_max_kb": 100, "inbound_max_mb": 20},
			"legal": map[string]any{"privacy_url": "https://legal.example.com/privacy-policy", "terms_url": "https://legal.example.com/terms",
				"cookies_url": "", "data_request_url": ""},
			"branding": map[string]any{"product_name": "Messora", "company_name": "Messora Teknoloji A.Ş.", "company_address": "",
				"website_url": "https://messora.tech", "support_url": "https://messora.tech/help", "support_email": "help@messora.tech",
				"help_url": "", "status_url": ""},
			"flags": map[string]any{"passkeys": true}}})
		h.expect(r, 200, "")
		if r.data()["flags"].(map[string]any)["passkeys"] != true || r.data()["flags"].(map[string]any)["oauth_github"] != false {
			t.Fatalf("flags: %s", r.raw)
		}
		if n := h.platformCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.settings_update' AND changes ? 'section'`); n != 6 {
			t.Fatalf("audit entries = %d", n)
		}
		if v := h.svc.fairness.Get(context.Background()); v.TenantShare != 0.25 {
			t.Fatalf("fairness not re-read: %+v", v)
		}
		// The sign-in screens link to the new pages.
		c := h.do(call{host: platformHost, method: "GET", path: "/api/v1/auth/capabilities"})
		if l := c.data()["links"].(map[string]any); l["privacy"] != "https://legal.example.com/privacy-policy" || l["help"] != "https://messora.tech/help" {
			t.Fatalf("links: %s", c.raw)
		}
		// New companies get the new trial.
		r = h.adminDo(call{method: "POST", path: "/tenants", body: map[string]any{"name": "Deneme Uzun", "slug": "deneme-uzun"}})
		h.expect(r, 201, "")
		if n := h.platformCount(`SELECT count(*) FROM tenants WHERE slug = 'deneme-uzun' AND trial_ends_at > now() + interval '29 days'`); n != 1 {
			t.Fatal("trial_days not applied")
		}
		// Imports above the platform's limit are refused.
		code, body := h.upload("/api/v1/contact-imports?filename=big.csv", owner, "text/csv",
			strings.NewReader("phone\n"+strings.Repeat("+905551112233\n", 80_000)))
		if code != 422 || !strings.Contains(string(body), "1 MB") {
			t.Fatalf("import above the limit: %d %s", code, body)
		}
	})

	t.Run("platform scope only", func(t *testing.T) {
		for _, p := range []string{"/api/v1/platform/runtime-settings", "/api/v1/platform/entitlements/catalogue",
			"/api/v1/platform/tech-provider/onboardings", "/api/v1/platform/tech-provider/onboarding-stats"} {
			if code, _ := h.rawAt(h.host, "GET", p, owner, true); code != 404 {
				t.Fatalf("tenant host %s: %d", p, code)
			}
		}
		// A company session at the admin host is no platform session.
		if code, _ := h.rawAt(adminHost, "GET", "/api/v1/platform/runtime-settings", owner, true); code != 401 {
			t.Fatalf("company session at the admin host: %d", code)
		}
	})
}

func TestPlatformEntitlementCatalogue(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	r := h.adminDo(call{method: "GET", path: "/entitlements/catalogue"})
	h.expect(r, 200, "")
	// Every Phase 18 package shipped: nothing is "planned" any more (the
	// status stays for later packages).
	planned := 0
	for _, f := range r.data()["features"].([]any) {
		if f.(map[string]any)["status"] == "planned" {
			planned++
		}
	}
	if planned != 0 || len(r.data()["limits"].([]any)) != 13 {
		t.Fatalf("catalogue: %s", r.raw)
	}
	// A feature outside the catalogue cannot be switched on.
	h.expect(h.adminDo(call{method: "PATCH", path: "/plans/pro", body: map[string]any{"features": map[string]any{"time_travel": true}}}), 422, "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/plans/pro", body: map[string]any{"features": map[string]any{"ai_assistant": true}}}), 200, "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/plans/pro", body: map[string]any{"features": map[string]any{"mcp_server": true, "mcp_inbox": false}}}), 200, "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/plans/pro", body: map[string]any{"features": map[string]any{"webhooks": true}}}), 200, "")
}

func TestPlatformOnboardingTracking(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.enableTechProvider()
	const waba, phone = "3100000001", "3110000001"

	r := h.adminDo(call{method: "GET", path: "/tech-provider/onboarding-stats"})
	h.expect(r, 200, "")
	if r.data()["enabled"] != true || r.data()["failed"] != float64(0) {
		t.Fatalf("stats: %s", r.raw)
	}

	// The company's onboarding fails at the subscription step.
	code := h.esSignup(waba, phone)
	h.meta.FailOnce("POST", "subscribed_apps", 100, "temporarily unavailable")
	o := h.onboard(owner, map[string]any{"code": code, "waba_id": waba, "phone_number_id": phone})
	wantOnboarding(t, o, "failed", "subscribe", "subscribe_failed")
	id := o["id"].(string)

	r = h.adminDo(call{method: "GET", path: "/tech-provider/onboardings?status=failed"})
	h.expect(r, 200, "")
	if total(t, r) != 1 || r.list()[0].(map[string]any)["tenant"].(map[string]any)["id"] != h.tenantID.String() ||
		r.list()[0].(map[string]any)["can_retry"] != true {
		t.Fatalf("list: %s", r.raw)
	}
	r = h.adminDo(call{method: "GET", path: "/tech-provider/onboardings/" + id})
	h.expect(r, 200, "")
	tl := r.data()["timeline"].([]any)
	if len(tl) != 5 || tl[1].(map[string]any)["state"] != "done" || tl[2].(map[string]any)["state"] != "failed" || tl[3].(map[string]any)["state"] != "pending" {
		t.Fatalf("timeline: %s", r.raw)
	}

	// The platform retries it as the company: it completes.
	r = h.adminDo(call{method: "POST", path: "/tech-provider/onboardings/" + id + "/retry"})
	h.expect(r, 200, "")
	wantOnboarding(t, r.data(), "completed", "done", "")
	if n := h.platformCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'tech_provider.onboarding_retry' AND tenant_id = $1`, h.tenantID); n != 1 {
		t.Fatalf("retry audit = %d", n)
	}
	h.expect(h.adminDo(call{method: "POST", path: "/tech-provider/onboardings/" + id + "/retry"}), 409, "ONBOARDING_FINISHED")
	h.expect(h.adminDo(call{method: "POST", path: "/tech-provider/onboardings/" + id + "/abandon"}), 409, "ONBOARDING_FINISHED")

	// A failure at the code exchange needs the company; abandoning works.
	const waba2, phone2 = "3100000002", "3110000002"
	code = h.esSignup(waba2, phone2)
	h.meta.FailOnce("GET", "oauth", 100, "temporarily unavailable")
	o = h.onboard(owner, map[string]any{"code": code, "waba_id": waba2, "phone_number_id": phone2})
	wantOnboarding(t, o, "failed", "exchange", "code_invalid")
	id2 := o["id"].(string)
	h.expect(h.adminDo(call{method: "POST", path: "/tech-provider/onboardings/" + id2 + "/retry"}), 409, "ONBOARDING_CODE_REQUIRED")
	r = h.adminDo(call{method: "POST", path: "/tech-provider/onboardings/" + id2 + "/abandon", body: map[string]any{"reason": "Customer gave up"}})
	h.expect(r, 200, "")
	if r.data()["status"] != "cancelled" {
		t.Fatalf("abandon: %s", r.raw)
	}
	// The company's own audit log has the cancellation too.
	var n int
	if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action = 'channel.tech_provider.cancel'`,
		h.tenantID).Scan(&n); err != nil || n != 1 {
		t.Fatalf("company audit: %d %v", n, err)
	}
	r = h.adminDo(call{method: "GET", path: "/tech-provider/onboardings?q=" + waba2})
	if total(t, r) != 1 {
		t.Fatalf("search by WABA: %s", r.raw)
	}
}
