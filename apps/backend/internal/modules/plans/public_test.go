package plans

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func numeric(t *testing.T, s string) pgtype.Numeric {
	t.Helper()
	var n pgtype.Numeric
	if s == "" {
		return n
	}
	if err := n.Scan(s); err != nil {
		t.Fatal(err)
	}
	return n
}

// The public shape carries names, prices, the marketing limits (null = no
// limit, 0 = the feature is missing) and features, and nothing internal.
func TestPublicCatalogMapping(t *testing.T) {
	updated := time.Date(2026, 11, 28, 9, 0, 0, 123, time.UTC)
	rows := []db.Plan{
		{Key: "starter", NameTr: "Başlangıç", NameEn: "Starter", DescriptionTr: "tr", DescriptionEn: "en", SortOrder: 10,
			Limits: []byte(`{"users": 2, "phone_numbers": 1, "ai_agents": 1, "automation_flows": 3, "ai_credits_per_month": 300,
				"api_calls_per_month": 0, "webhook_endpoints": 3, "storage_bytes": 5368709120, "campaign_messages_per_second": 20,
				"session_requests_per_minute": 600}`),
			Features: []byte(`{"webhooks": true, "ai_agents": true, "public_api": false}`),
			Currency: "TRY", PriceMonthly: numeric(t, "1290.00"), PriceYearly: numeric(t, "12900.50"), Active: true, Public: true,
			ContactTiers: []byte(`[{"key":"t1","max_contacts":1000,"monthly_price":"0.00","yearly_price":null},` +
				`{"key":"t2","max_contacts":5000,"monthly_price":"490.00","yearly_price":"4500.00"},{"key":"t3","max_contacts":0,"monthly_price":"990.50"}]`)},
		{Key: "enterprise", NameTr: "Kurumsal", NameEn: "Enterprise", SortOrder: 40,
			Limits: []byte(`{"users": 0, "phone_numbers": 0, "ai_agents": 0, "automation_flows": 0, "ai_credits_per_month": 20000,
				"api_calls_per_month": 0, "webhook_endpoints": 50, "storage_bytes": 0, "campaign_messages_per_second": 0}`),
			Features: []byte(`{"custom_smtp": true, "byo_ai_keys": true, "custom_domain": true, "public_api": true, "webhooks": true, "ai_agents": true}`),
			Currency: "TRY", PriceMonthly: numeric(t, "14990"), CustomPricing: true, Active: true, Public: true},
	}
	b, err := json.Marshal(publicCatalog(rows, updated, 0.2))
	if err != nil {
		t.Fatal(err)
	}
	want := `{"data":[` +
		`{"contact_tiers":[{"key":"t1","max_contacts":1000,"min_contacts":0,"monthly_try":0,"yearly_try":0},` +
		`{"key":"t2","max_contacts":5000,"min_contacts":1001,"monthly_try":490,"yearly_try":4500},` +
		`{"key":"t3","max_contacts":null,"min_contacts":5001,"monthly_try":990.5,"yearly_try":9905}],` +
		`"description":{"en":"en","tr":"tr"},"features":{"ai_agents":true,"ai_assistant":false,"byo_ai_keys":false,"custom_domain":false,"custom_smtp":false,` +
		`"mcp_automations":false,"mcp_campaigns":false,"mcp_contacts":false,"mcp_inbox":false,"mcp_insights":false,"mcp_library":false,"mcp_messaging":false,"mcp_server":false,"mcp_templates":false,"mcp_webhooks":false,"partner":false,"public_api":false,"webhooks":true},` +
		`"key":"starter","limits":{"ai_agents":1,"ai_credits_per_month":300,"api_calls_per_month":0,"automation_flows":3,"campaign_messages_per_second":20,` +
		`"phone_numbers":1,"storage_bytes":5368709120,"users":2,"webhook_endpoints":3},"name":{"en":"Starter","tr":"Başlangıç"},` +
		`"prices":{"currency":"TRY","custom_pricing":false,"monthly_try":1290,"vat_rate":0.2,"yearly_try":12900.5}},` +
		`{"contact_tiers":[],"description":{"en":"","tr":""},"features":{"ai_agents":true,"ai_assistant":false,"byo_ai_keys":true,"custom_domain":true,"custom_smtp":true,` +
		`"mcp_automations":false,"mcp_campaigns":false,"mcp_contacts":false,"mcp_inbox":false,"mcp_insights":false,"mcp_library":false,"mcp_messaging":false,"mcp_server":false,"mcp_templates":false,"mcp_webhooks":false,"partner":false,"public_api":true,"webhooks":true},` +
		`"key":"enterprise","limits":{"ai_agents":null,"ai_credits_per_month":20000,"api_calls_per_month":null,"automation_flows":null,"campaign_messages_per_second":null,` +
		`"phone_numbers":null,"storage_bytes":null,"users":null,"webhook_endpoints":50},"name":{"en":"Enterprise","tr":"Kurumsal"},` +
		`"prices":{"currency":"TRY","custom_pricing":true,"monthly_try":14990,"vat_rate":0.2,"yearly_try":null}}],` +
		`"updated_at":"2026-11-28T09:00:00Z"}`
	if string(b) != want {
		t.Fatalf("got\n%s\nwant\n%s", b, want)
	}
	for _, internal := range []string{"session_requests", "active", "public\"", "sort_order", "overrides", "tenant"} {
		if strings.Contains(string(b), internal) {
			t.Errorf("leaks %q", internal)
		}
	}
	// No plans: an empty list and no date.
	if b, _ := json.Marshal(publicCatalog(nil, time.Unix(0, 0), 0.2)); string(b) != `{"data":[],"updated_at":null}` {
		t.Fatalf("empty: %s", b)
	}
}

func TestNotModified(t *testing.T) {
	updated := time.Date(2026, 11, 28, 9, 0, 0, 0, time.UTC)
	for _, c := range []struct {
		inm, ims string
		want     bool
	}{
		{`"abc"`, "", true},
		{`W/"abc"`, "", true},
		{`"x", "abc"`, "", true},
		{`*`, "", true},
		{`"x"`, updated.Format(http.TimeFormat), false}, // If-None-Match wins
		{"", updated.Format(http.TimeFormat), true},
		{"", updated.Add(-time.Second).Format(http.TimeFormat), false},
		{"", "", false},
	} {
		r := httptest.NewRequest(http.MethodGet, "/api/v1/plans", nil)
		if c.inm != "" {
			r.Header.Set("If-None-Match", c.inm)
		}
		if c.ims != "" {
			r.Header.Set("If-Modified-Since", c.ims)
		}
		if got := notModified(r, `"abc"`, &updated); got != c.want {
			t.Errorf("%q %q: %v", c.inm, c.ims, got)
		}
	}
}
