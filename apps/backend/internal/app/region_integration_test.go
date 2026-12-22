//go:build integration

package app

import (
	"context"
	"testing"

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
	r = h.do(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": linkToken(r.data()["accept_url"].(string)),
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
	r = h.do(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": linkToken(r.data()["accept_url"].(string)),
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
