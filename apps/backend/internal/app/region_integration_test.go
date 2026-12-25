//go:build integration

package app

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The region of every company and user (docs/superpowers/plans/
// 2026-12-13-tenant-user-region.md).

func (h *harness) signupWith(email string, extra map[string]any) resp {
	h.t.Helper()
	body := map[string]any{"name": "Deniz Kurucu", "email": email, "password": ownerPassword, "company_name": "Firma " + email,
		"locale": "tr", "accept_terms": true}
	for k, v := range extra {
		body[k] = v
	}
	return h.do(fromNewIP(call{host: platformHost, method: "POST", path: "/api/v1/auth/signup", body: body}))
}

// tenantRegion is the company's country and its source.
func (h *harness) tenantRegion(id uuid.UUID) string {
	h.t.Helper()
	var c, s string
	if err := h.owner.QueryRow(context.Background(), `SELECT country, country_source FROM tenants WHERE id = $1`, id).Scan(&c, &s); err != nil {
		h.t.Fatal(err)
	}
	return c + "/" + s
}

func (h *harness) userRegion(email string) string {
	h.t.Helper()
	var c string
	if err := h.owner.QueryRow(context.Background(), `SELECT country FROM users WHERE email = $1`, email).Scan(&c); err != nil {
		h.t.Fatal(err)
	}
	return c
}

func TestSignupStoresCountry(t *testing.T) {
	h := newHarness(t)
	r := h.signupWith("berlin@example.com", map[string]any{"country": "DE", "locale": "en"})
	h.expect(r, 201, "")
	id := uuid.MustParse(r.data()["tenant"].(map[string]any)["id"].(string))
	if got := h.tenantRegion(id); got != "DE/signup" {
		t.Errorf("company region %s", got)
	}
	if got := h.userRegion("berlin@example.com"); got != "DE" {
		t.Errorf("owner region %s", got)
	}
	st, err := h.svc.settings.Get(tenant.WithID(context.Background(), id))
	if err != nil {
		t.Fatal(err)
	}
	if st.DefaultTimezone != "Europe/Berlin" || st.DefaultLocale != "en" {
		t.Errorf("workspace defaults %s %s", st.DefaultLocale, st.DefaultTimezone)
	}
}

func TestSignupWithoutCountryDerives(t *testing.T) {
	h := newHarness(t)
	for email, locale := range map[string]string{"tr@example.com": "tr", "en@example.com": "en"} {
		r := h.signupWith(email, map[string]any{"locale": locale})
		h.expect(r, 201, "")
		id := uuid.MustParse(r.data()["tenant"].(map[string]any)["id"].(string))
		if got := h.tenantRegion(id); got != "TR/derived" {
			t.Errorf("%s: company region %s", locale, got)
		}
		if got := h.userRegion(email); got != "TR" {
			t.Errorf("%s: owner region %s", locale, got)
		}
	}
}

func TestSignupInvalidCountry(t *testing.T) {
	h := newHarness(t)
	r := h.signupWith("xx@example.com", map[string]any{"country": "XX"})
	h.expect(r, 422, "VALIDATION_ERROR")
	if !fieldError(r, "country") {
		t.Fatalf("field: %s", r.raw)
	}
	var n int
	if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM users WHERE email = 'xx@example.com'`).Scan(&n); err != nil || n != 0 {
		t.Fatalf("a refused sign-up left an account: %d %v", n, err)
	}
}

// fieldError reports whether a validation error names field.
func fieldError(r resp, field string) bool {
	e, _ := r.body["error"].(map[string]any)
	if e["field"] == field {
		return true
	}
	fields, _ := e["fields"].([]any)
	for _, f := range fields {
		if m, _ := f.(map[string]any); m["field"] == field {
			return true
		}
	}
	details, _ := e["details"].([]any)
	for _, f := range details {
		if m, _ := f.(map[string]any); m["field"] == field {
			return true
		}
	}
	return false
}

func TestInvitedNewUserTakesCompanyRegion(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	if _, err := h.owner.Exec(context.Background(), `UPDATE tenants SET country = 'FR' WHERE id = $1`, h.tenantID); err != nil {
		t.Fatal(err)
	}
	// A new account takes the company's region.
	r := h.do(call{method: "POST", path: "/api/v1/invitations", token: owner, body: map[string]any{"email": "agent@example.com", "role": "agent"}})
	h.expect(r, 201, "")
	_, tok := h.mailTo("agent@example.com")
	r = h.do(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": tok,
		"name": "Ali Agent", "password": ownerPassword}})
	h.expect(r, 201, "")
	if got := h.userRegion("agent@example.com"); got != "FR" {
		t.Errorf("new account region %s", got)
	}
	// An existing account keeps its own.
	other := h.tenant("other-co")
	if _, err := h.owner.Exec(context.Background(), `INSERT INTO users (email, name, password_hash, country) SELECT 'tr@example.com', 'Tr', password_hash, 'TR' FROM users WHERE email = 'agent@example.com'`); err != nil {
		t.Fatal(err)
	}
	_ = other
	r = h.do(call{method: "POST", path: "/api/v1/invitations", token: owner, body: map[string]any{"email": "tr@example.com", "role": "agent"}})
	h.expect(r, 201, "")
	_, tokTR := h.mailTo("tr@example.com")
	r = h.do(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": tokTR,
		"password": ownerPassword}})
	h.expect(r, 201, "")
	if got := h.userRegion("tr@example.com"); got != "TR" {
		t.Errorf("existing account region %s", got)
	}
}

func TestPlatformCreateTenantCountry(t *testing.T) {
	h := newHarness(t)
	admin := h.platformAdmin("ops@messora.test")
	r := h.admin(admin, "POST", "/tenants", map[string]any{"name": "Usa Inc", "slug": "usa-inc", "country": "US"})
	h.expect(r, 201, "")
	id := uuid.MustParse(r.data()["tenant"].(map[string]any)["id"].(string))
	if got := h.tenantRegion(id); got != "US/admin" {
		t.Errorf("company region %s", got)
	}
	st, err := h.svc.settings.Get(tenant.WithID(context.Background(), id))
	if err != nil {
		t.Fatal(err)
	}
	if st.DefaultLocale != "en" || st.DefaultTimezone != "UTC" {
		t.Errorf("workspace defaults %s %s", st.DefaultLocale, st.DefaultTimezone)
	}
	r = h.admin(admin, "POST", "/tenants", map[string]any{"name": "Tr Ltd", "slug": "tr-ltd"})
	h.expect(r, 201, "")
	if got := h.tenantRegion(uuid.MustParse(r.data()["tenant"].(map[string]any)["id"].(string))); got != "TR/admin" {
		t.Errorf("default company region %s", got)
	}
	h.expect(h.admin(admin, "POST", "/tenants", map[string]any{"name": "Xx", "slug": "xx-ltd", "country": "XX"}), 422, "VALIDATION_ERROR")
}

// openProforma gives the harness's tenant its first billing document.
func (h *harness) openProforma(owner string) string {
	h.t.Helper()
	h.setupSeller()
	trialEnd := time.Now().Add(3 * 24 * time.Hour)
	h.setSubscription("trial", &trialEnd, "growth")
	h.billingProfile(owner)
	return h.choosePlan(owner, "growth")["id"].(string)
}

// auditChanges is the changes of the newest entry of action in the
// company's (platform false) or the platform's audit log.
func (h *harness) auditChanges(platform bool, action string) map[string]any {
	h.t.Helper()
	q := `SELECT changes FROM audit_logs WHERE tenant_id = $1 AND action = $2 ORDER BY occurred_at DESC LIMIT 1`
	if platform {
		q = `SELECT changes FROM platform_audit_logs WHERE tenant_id = $1 AND action = $2 ORDER BY occurred_at DESC LIMIT 1`
	}
	var ch map[string]any
	if err := h.owner.QueryRow(context.Background(), q, h.tenantID, action).Scan(&ch); err != nil {
		h.t.Fatalf("%s: %v", action, err)
	}
	return ch
}

func TestRegionLockedAfterDocuments(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	r := h.do(call{method: "GET", path: "/api/v1/settings/region", token: owner})
	h.expect(r, 200, "")
	if r.data()["country"] != "TR" || r.data()["locked"] != false || r.data()["billing"].(map[string]any)["currency"] != "TRY" {
		t.Fatalf("region: %s", r.raw)
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/region", token: owner, body: map[string]any{"country": "XX"}}), 422, "VALIDATION_ERROR")
	r = h.do(call{method: "PUT", path: "/api/v1/settings/region", token: owner, body: map[string]any{"country": "DE"}})
	h.expect(r, 200, "")
	if r.data()["country"] != "DE" || r.data()["source"] != "owner" || r.data()["billing"].(map[string]any)["currency"] != "USD" {
		t.Fatalf("changed: %s", r.raw)
	}
	if got := h.tenantRegion(h.tenantID); got != "DE/owner" {
		t.Fatalf("stored %s", got)
	}
	if ch := h.auditChanges(false, "tenant.region_update"); fmt.Sprint(ch["country"]) != "[TR DE]" {
		t.Fatalf("audit %v", ch)
	}
	// Back to TR, then a proforma locks it.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/region", token: owner, body: map[string]any{"country": "TR"}}), 200, "")
	h.openProforma(owner)
	r = h.do(call{method: "GET", path: "/api/v1/settings/region", token: owner})
	h.expect(r, 200, "")
	if r.data()["locked"] != true {
		t.Fatalf("not locked: %s", r.raw)
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/region", token: owner, body: map[string]any{"country": "DE"}}), 409, "REGION_LOCKED")
	if got := h.tenantRegion(h.tenantID); got != "TR/owner" {
		t.Fatalf("locked region changed: %s", got)
	}
}

func TestPlatformRegionChangeAudited(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.openProforma(owner)
	admin := h.platformAdmin("ops@messora.test")
	id := h.tenantID.String()
	h.expect(h.admin(admin, "PATCH", "/tenants/"+id, map[string]any{"country": "DE"}), 422, "VALIDATION_ERROR")
	r := h.admin(admin, "PATCH", "/tenants/"+id, map[string]any{"country": "DE", "country_reason": "Moved HQ"})
	h.expect(r, 200, "")
	if r.data()["country"] != "DE" || r.data()["country_source"] != "admin" {
		t.Fatalf("detail %s", r.raw)
	}
	for _, platform := range []bool{false, true} {
		ch := h.auditChanges(platform, "tenant.update")
		if fmt.Sprint(ch["country"]) != "[TR DE]" || ch["country_reason"] != "Moved HQ" {
			t.Errorf("platform log %v: %v", platform, ch)
		}
	}
	// The list filters by region and by who set it. The first company is the
	// platform's own and is never listed, so another one stands in.
	r = h.admin(admin, "POST", "/tenants", map[string]any{"name": "Listed", "slug": "listed", "owner_email": "listed@example.com"})
	h.expect(r, 201, "")
	listed := r.data()["tenant"].(map[string]any)["id"].(string)
	h.expect(h.admin(admin, "PATCH", "/tenants/"+listed, map[string]any{"country": "DE", "country_reason": "Moved HQ"}), 200, "")
	r = h.admin(admin, "GET", "/tenants?country=DE&country_source=admin", nil)
	h.expect(r, 200, "")
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["id"] != listed {
		t.Fatalf("filter %s", r.raw)
	}
	r = h.admin(admin, "GET", "/tenants?country_source=derived&country_source=backfill", nil)
	h.expect(r, 200, "")
	for _, row := range r.list() {
		if row.(map[string]any)["id"] == listed {
			t.Fatalf("an admin-set region is not to review: %s", r.raw)
		}
	}
	// The owner cannot change it back: there are documents.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/region", token: owner, body: map[string]any{"country": "TR"}}), 409, "REGION_LOCKED")
}

func TestMeCarriesTenantCountry(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	if _, err := h.owner.Exec(context.Background(), `UPDATE tenants SET country = 'IT' WHERE id = $1`, h.tenantID); err != nil {
		t.Fatal(err)
	}
	r := h.do(call{method: "GET", path: "/api/v1/me", token: owner})
	h.expect(r, 200, "")
	if r.data()["tenant"].(map[string]any)["country"] != "IT" {
		t.Fatalf("me: %s", r.raw)
	}
}

func TestUpdateMeSetsCountry(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	r := h.do(call{method: "PATCH", path: "/api/v1/me", token: owner, body: map[string]any{"country": "DE"}})
	h.expect(r, 200, "")
	u := r.data()["user"].(map[string]any)
	// The language and time zone stay: the clients only suggest the region's.
	if u["country"] != "DE" || u["locale"] == "de" {
		t.Fatalf("me: %s", r.raw)
	}
	var ch map[string]any
	if err := h.owner.QueryRow(context.Background(), `SELECT changes FROM audit_logs WHERE tenant_id = $1 AND action = 'user.profile_update' ORDER BY occurred_at DESC LIMIT 1`,
		h.tenantID).Scan(&ch); err != nil {
		t.Fatal(err)
	}
	if _, ok := ch["country"]; !ok {
		t.Fatalf("audit %v", ch)
	}
	r = h.do(call{method: "GET", path: "/api/v1/users", token: owner})
	h.expect(r, 200, "")
}

// The store app 1.0.1 sends no country: it stays.
func TestUpdateMeWithoutCountryKeepsIt(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/me", token: owner, body: map[string]any{"country": "FR"}}), 200, "")
	r := h.do(call{method: "PATCH", path: "/api/v1/me", token: owner, body: map[string]any{"name": "Ayşe"}})
	h.expect(r, 200, "")
	if u := r.data()["user"].(map[string]any); u["country"] != "FR" || u["name"] != "Ayşe" {
		t.Fatalf("me: %s", r.raw)
	}
}

func TestUpdateMeInvalidCountry(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	for _, c := range []string{"de", "XX"} {
		r := h.do(call{method: "PATCH", path: "/api/v1/me", token: owner, body: map[string]any{"country": c}})
		if r.status != 422 || !fieldError(r, "country") {
			t.Errorf("%s: %d %s", c, r.status, r.raw)
		}
	}
}

func TestCapabilitiesKVKKLink(t *testing.T) {
	h := newHarness(t)
	r := h.do(call{host: platformHost, method: "GET", path: "/api/v1/auth/capabilities"})
	h.expect(r, 200, "")
	if l := r.data()["links"].(map[string]any); l["kvkk"] != "https://messora.tech/legal/kvkk-notice" {
		t.Fatalf("links: %v", l)
	}
}

// setRegion moves the harness's company to country (no billing documents yet).
func (h *harness) setRegion(country string) {
	h.t.Helper()
	if _, err := h.owner.Exec(context.Background(), `UPDATE tenants SET country = $2, country_source = 'owner' WHERE id = $1`, h.tenantID, country); err != nil {
		h.t.Fatal(err)
	}
}

// Another company's documents do not lock this company's region.
func TestRegionNotLockedByAnotherCompany(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.openProforma(owner)
	other := h.tenant("region-other")
	token := other.ownerSession("owner@region-other.test", "Other Owner")
	r := other.do(call{method: "GET", path: "/api/v1/settings/region", token: token})
	h.expect(r, 200, "")
	if r.data()["locked"] != false {
		t.Fatalf("locked by another company: %s", r.raw)
	}
	admin := h.platformAdmin("ops@messora.test")
	r = h.admin(admin, "PATCH", "/tenants/"+other.tenantID.String(), map[string]any{"country": "DE", "country_reason": "Moved HQ"})
	h.expect(r, 200, "")
}
