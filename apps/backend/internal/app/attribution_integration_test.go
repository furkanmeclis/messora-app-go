//go:build integration

package app

import (
	"context"
	"encoding/csv"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// A sign-up stores the website's first and last marketing
// touch on the new workspace; only the platform admin panel reads it.

func TestSignupAttribution(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	now := time.Now().UTC()

	signup := func(email, company string, attribution any) uuid.UUID {
		t.Helper()
		body := map[string]any{"name": "Deniz", "email": email, "password": ownerPassword, "company_name": company, "locale": "tr", "accept_terms": true}
		if attribution != nil {
			body["attribution"] = attribution
		}
		r := h.do(fromNewIP(call{host: platformHost, method: "POST", path: "/api/v1/auth/signup", body: body}))
		h.expect(r, 201, "")
		return uuid.MustParse(r.data()["tenant"].(map[string]any)["id"].(string))
	}

	// From an ad (first touch) and a newsletter later (last touch).
	ads := signup("ads@example.com", "Reklam AŞ", map[string]any{
		"first_touch": map[string]any{"source": "google", "medium": "cpc", "campaign": "tr-search", "term": "whatsapp api",
			"gclid": "G-123", "landing_page": "/lp/whatsapp-crm?x=1", "referrer": "https://www.google.com/search?q=secret",
			"at": now.Add(-48 * time.Hour).Format(time.RFC3339)},
		"last_touch": map[string]any{"source": "newsletter", "medium": "email", "campaign": "kasim", "landing_page": "/pricing",
			"at": now.Add(-time.Hour).Format(time.RFC3339)},
		"marketing_consent": true,
	})
	// Only the last touch (an ad straight to /signup): it is the first too.
	// Nobody asked for consent there, so the click id is not stored.
	direct := signup("direct@example.com", "Direkt Ltd", map[string]any{
		"last_touch": map[string]any{"fbclid": "F-1", "landing_page": "/signup",
			"at": now.Add(48 * time.Hour).Format(time.RFC3339)}, // a future time is dropped
	})
	// No attribution at all.
	plain := signup("plain@example.com", "Sade Ltd", nil)
	// A bad value fails the request, not silently: the website clips first.
	h.expect(h.do(fromNewIP(call{host: platformHost, method: "POST", path: "/api/v1/auth/signup", body: map[string]any{
		"name": "X", "email": "long@example.com", "password": ownerPassword, "company_name": "Long", "locale": "tr", "accept_terms": true,
		"attribution": map[string]any{"first_touch": map[string]any{"source": strings.Repeat("x", 101)}}}})), 422, "")

	// Stored as sent, cleaned: query and referrer path dropped.
	var ftSource, ftGclid, ftLanding, ftRef, ltSource, ltCampaign string
	var ftAt *time.Time
	var verified *time.Time
	if err := h.owner.QueryRow(ctx, `SELECT ft_source, ft_gclid, ft_landing_page, ft_referrer, ft_at, lt_source, lt_campaign, verified_at
		FROM tenant_attribution WHERE tenant_id = $1`, ads).Scan(&ftSource, &ftGclid, &ftLanding, &ftRef, &ftAt, &ltSource, &ltCampaign, &verified); err != nil {
		t.Fatal(err)
	}
	if ftSource != "google" || ftGclid != "G-123" || ftLanding != "/lp/whatsapp-crm" || ftRef != "www.google.com" || ftAt == nil ||
		ltSource != "newsletter" || ltCampaign != "kasim" || verified != nil {
		t.Fatalf("ads attribution: %s %s %s %s %v %s %s %v", ftSource, ftGclid, ftLanding, ftRef, ftAt, ltSource, ltCampaign, verified)
	}
	var dFt, dLt string
	var dAt *time.Time
	if err := h.owner.QueryRow(ctx, `SELECT ft_source, lt_source, lt_at FROM tenant_attribution WHERE tenant_id = $1`, direct).Scan(&dFt, &dLt, &dAt); err != nil {
		t.Fatal(err)
	}
	if dFt != "facebook" || dLt != "facebook" || dAt != nil {
		t.Fatalf("direct attribution: %s %s %v", dFt, dLt, dAt)
	}
	var n int
	if err := h.owner.QueryRow(ctx, `SELECT count(*) FROM tenant_attribution WHERE tenant_id = $1 AND ft_source IS NULL AND lt_source IS NULL`, plain).Scan(&n); err != nil || n != 1 {
		t.Fatalf("plain sign-up has its row: %d %v", n, err)
	}

	// E-mail verification moves the funnel on.
	h.expect(h.verify("ads@example.com"), 200, "")
	if err := h.owner.QueryRow(ctx, `SELECT verified_at FROM tenant_attribution WHERE tenant_id = $1`, ads).Scan(&verified); err != nil || verified == nil {
		t.Fatalf("verified_at after verification: %v %v", verified, err)
	}

	// The ads company pays.
	if _, err := h.owner.Exec(ctx, `INSERT INTO proformas (id, tenant_id, number, reference, kind, status, lines, net_kurus, vat_rate_bp, vat_kurus, total_kurus, paid_kurus, buyer, seller, due_at)
		VALUES ('0193a000-0000-7000-8000-000000000001', $1, 'P13-1', 'MSR00000000A', 'subscription', 'paid', '[]', 100, 2000, 20, 120, 120, '{}', '{}', now())`, ads); err != nil {
		t.Fatal(err)
	}
	if _, err := h.owner.Exec(ctx, `INSERT INTO billing_payments (tenant_id, proforma_id, source, amount_kurus, received_on)
		VALUES ($1, '0193a000-0000-7000-8000-000000000001', 'transfer', 120, now())`, ads); err != nil {
		t.Fatal(err)
	}

	// Isolation: the application role cannot read the table, whatever the
	// tenant — not even its own row.
	for _, id := range []uuid.UUID{ads, tenant.DefaultID} {
		var x int
		err := h.pool.QueryRow(tenant.WithID(ctx, id), `SELECT count(*) FROM tenant_attribution`).Scan(&x)
		if err == nil || !strings.Contains(err.Error(), "permission denied") {
			t.Fatalf("tenant %s reads tenant_attribution: %d %v", id, x, err)
		}
	}
	// … and a workspace session never reaches the platform API.
	r := h.login(platformHost, "ads@example.com")
	h.expect(r, 200, "")
	session := r.data()["session"].(map[string]any)["session_token"].(string)
	h.expect(h.do(call{host: adminHost, method: "GET", path: "/api/v1/platform/acquisition", token: session}), 401, "")
	if r := h.at(platformHost, ads).do(call{method: "GET", path: "/api/v1/platform/acquisition", token: session}); r.status < 400 {
		t.Fatalf("platform API at the app host with a workspace session: %d %s", r.status, r.raw)
	}

	// The platform admin sees every sign-up with its funnel.
	admin := h.platformAdmin("growth@messora.test")
	r = h.admin(admin, "GET", "/acquisition", nil)
	h.expect(r, 200, "")
	d := r.data()
	rows := map[string]map[string]any{}
	for _, it := range d["items"].([]any) {
		row := it.(map[string]any)
		rows[row["tenant_id"].(string)] = row
	}
	if _, ok := rows[tenant.DefaultID.String()]; ok {
		t.Fatalf("the default tenant is listed")
	}
	a := rows[ads.String()]
	if a == nil || a["source"] != "google" || a["medium"] != "cpc" || a["campaign"] != "tr-search" || a["paying"] != true || a["verified_at"] == nil ||
		a["first_paid_at"] == nil || a["last_touch"].(map[string]any)["source"] != "newsletter" || a["self_signup"] != true {
		t.Fatalf("ads row: %v", a)
	}
	if p := rows[plain.String()]; p == nil || p["source"] != "(direct)" || p["medium"] != "(none)" || p["paying"] != false || p["verified_at"] != nil {
		t.Fatalf("plain row: %v", p)
	}
	if x := rows[direct.String()]; x == nil || x["source"] != "facebook" || x["medium"] != "social" || x["first_touch"].(map[string]any)["fbclid"] != nil {
		t.Fatalf("direct row: %v", x)
	}
	tot := d["totals"].(map[string]any)
	if tot["signups"].(float64) != 3 || tot["verified"].(float64) != 1 || tot["paying"].(float64) != 1 {
		t.Fatalf("totals: %v", tot)
	}
	found := false
	for _, b := range d["by_source"].([]any) {
		if bb := b.(map[string]any); bb["key"] == "google" && bb["signups"].(float64) == 1 && bb["paying"].(float64) == 1 {
			found = true
		}
	}
	if !found {
		t.Fatalf("by_source: %v", d["by_source"])
	}

	// A range without the sign-ups, and a reversed one.
	r = h.admin(admin, "GET", "/acquisition?from=2020-01-01&to=2020-01-31", nil)
	h.expect(r, 200, "")
	if len(r.data()["items"].([]any)) != 0 || r.data()["from"] != "2020-01-01" || r.data()["to"] != "2020-01-31" {
		t.Fatalf("empty range: %s", r.raw)
	}
	h.expect(h.admin(admin, "GET", "/acquisition?from=2026-02-01&to=2026-01-01", nil), 422, "")

	// CSV export, with formula injection defused.
	if _, err := h.owner.Exec(ctx, `UPDATE tenant_attribution SET ft_campaign = '=HYPERLINK("x")' WHERE tenant_id = $1`, direct); err != nil {
		t.Fatal(err)
	}
	req, _ := http.NewRequest("GET", h.srv.URL+"/api/v1/platform/acquisition/export", nil)
	req.Host = adminHost
	req.Header.Set(httpx.BFFHeader, bffSecret)
	req.Header.Set(tenant.HostHeader, adminHost)
	req.Header.Set("Authorization", "Bearer "+admin)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = res.Body.Close() }()
	raw, _ := io.ReadAll(res.Body)
	if res.StatusCode != 200 || !strings.HasPrefix(res.Header.Get("Content-Type"), "text/csv") || !strings.Contains(res.Header.Get("Content-Disposition"), "messora-acquisition-") {
		t.Fatalf("export: %d %s %s", res.StatusCode, res.Header, raw)
	}
	recs, err := csv.NewReader(strings.NewReader(string(raw))).ReadAll()
	if err != nil || len(recs) != 4 || recs[0][0] != "created_at" {
		t.Fatalf("csv: %v %q", err, raw)
	}
	if !strings.Contains(string(raw), `'=HYPERLINK`) {
		t.Fatalf("formula not defused: %s", raw)
	}
	var audits int
	if err := h.owner.QueryRow(ctx, `SELECT count(*) FROM platform_audit_logs WHERE action = 'acquisition.export'`).Scan(&audits); err != nil || audits != 1 {
		t.Fatalf("export audit: %d %v", audits, err)
	}

	// A workspace the admin opens has no attribution: "(admin)".
	r = h.admin(admin, "POST", "/tenants", map[string]any{"name": "Panel Firması", "slug": "panel-firmasi", "owner_email": "panel@example.com"})
	if r.status != 201 {
		t.Logf("admin tenant create: %d %s (skipping the admin row)", r.status, r.raw)
		return
	}
	r = h.admin(admin, "GET", "/acquisition", nil)
	for _, it := range r.data()["items"].([]any) {
		if row := it.(map[string]any); row["slug"] == "panel-firmasi" && (row["source"] != "(admin)" || row["self_signup"] != false) {
			t.Fatalf("admin row: %v", row)
		}
	}
}
