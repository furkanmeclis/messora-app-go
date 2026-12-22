package plans

import (
	"encoding/json"
	"maps"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
)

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
			Currency: "TRY", PriceMonthlyCents: ptr[int64](2900), PriceYearlyCents: ptr[int64](29050), Active: true, Public: true,
			ContactTiers: []byte(`[{"key":"t1","max_contacts":1000,"monthly_price":"9.00","monthly_usd":"0.00","yearly_usd":null},` +
				`{"key":"t2","max_contacts":5000,"monthly_usd":"12.00","yearly_usd":"110.00"},{"key":"t3","max_contacts":0,"monthly_usd":"24.50"}]`)},
		{Key: "enterprise", NameTr: "Kurumsal", NameEn: "Enterprise", SortOrder: 40,
			Limits: []byte(`{"users": 0, "phone_numbers": 0, "ai_agents": 0, "automation_flows": 0, "ai_credits_per_month": 20000,
				"api_calls_per_month": 0, "webhook_endpoints": 50, "storage_bytes": 0, "campaign_messages_per_second": 0}`),
			Features: []byte(`{"custom_smtp": true, "byo_ai_keys": true, "custom_domain": true, "public_api": true, "webhooks": true, "ai_agents": true}`),
			Currency: "TRY", PriceMonthlyCents: ptr[int64](34900), CustomPricing: true, Active: true, Public: true},
	}
	rate, err := billing.ParseRate("42.5")
	if err != nil {
		t.Fatal(err)
	}
	from := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	q := publicQuote{usdTax: billing.Tax{Name: "KDV", RateBP: 0}, tryTax: billing.Tax{Name: "KDV", RateBP: 2000},
		try: billing.Prices{Currency: billing.TRY, Rate: rate, Rounding: billing.RoundLira, From: from}, tryOK: true}
	b, err := json.Marshal(publicCatalog(rows, updated, q))
	if err != nil {
		t.Fatal(err)
	}
	want := `{"data":[` +
		`{"contact_tiers":[{"key":"t1","max_contacts":1000,"min_contacts":0,"monthly_try":0,"monthly_usd":0,"yearly_try":0,"yearly_usd":0},` +
		`{"key":"t2","max_contacts":5000,"min_contacts":1001,"monthly_try":510,"monthly_usd":12,"yearly_try":4675,"yearly_usd":110},` +
		`{"key":"t3","max_contacts":null,"min_contacts":5001,"monthly_try":1041,"monthly_usd":24.5,"yearly_try":10410,"yearly_usd":245}],` +
		`"description":{"en":"en","tr":"tr"},"extensions":[],"features":{"ai_agents":true,"ai_assistant":false,"byo_ai_keys":false,"custom_domain":false,"custom_smtp":false,` +
		`"mcp_ai_profiles":false,"mcp_automations":false,"mcp_campaigns":false,"mcp_contacts":false,"mcp_inbox":false,"mcp_insights":false,"mcp_library":false,"mcp_market":false,"mcp_messaging":false,"mcp_server":false,"mcp_support":false,"mcp_templates":false,"mcp_webhooks":false,"partner":false,"public_api":false,"webhooks":true},` +
		`"key":"starter","limits":{"ai_agents":1,"ai_credits_per_month":300,"api_calls_per_month":0,"automation_flows":3,"campaign_messages_per_second":20,` +
		`"phone_numbers":1,"storage_bytes":5368709120,"users":2,"webhook_endpoints":3},"name":{"en":"Starter","tr":"Başlangıç"},` +
		`"prices":{"currency":"USD","custom_pricing":false,"monthly_try":1233,"monthly_usd":29,"tax_included":false,"tax_name":"KDV","tax_name_try":"KDV","tax_rate":0,"tax_rate_try":0.2,"yearly_try":12346,"yearly_usd":290.5}},` +
		`{"contact_tiers":[],"description":{"en":"","tr":""},"extensions":[],"features":{"ai_agents":true,"ai_assistant":false,"byo_ai_keys":true,"custom_domain":true,"custom_smtp":true,` +
		`"mcp_ai_profiles":false,"mcp_automations":false,"mcp_campaigns":false,"mcp_contacts":false,"mcp_inbox":false,"mcp_insights":false,"mcp_library":false,"mcp_market":false,"mcp_messaging":false,"mcp_server":false,"mcp_support":false,"mcp_templates":false,"mcp_webhooks":false,"partner":false,"public_api":true,"webhooks":true},` +
		`"key":"enterprise","limits":{"ai_agents":null,"ai_credits_per_month":20000,"api_calls_per_month":null,"automation_flows":null,"campaign_messages_per_second":null,` +
		`"phone_numbers":null,"storage_bytes":null,"users":null,"webhook_endpoints":50},"name":{"en":"Enterprise","tr":"Kurumsal"},` +
		`"prices":{"currency":"USD","custom_pricing":true,"monthly_try":14833,"monthly_usd":349,"tax_included":false,"tax_name":"KDV","tax_name_try":"KDV","tax_rate":0,"tax_rate_try":0.2,"yearly_try":null,"yearly_usd":null}}],` +
		`"try_prices_from":"2026-12-01T09:00:00Z","updated_at":"2026-11-28T09:00:00Z"}`
	if string(b) != want {
		t.Fatalf("got\n%s\nwant\n%s", b, want)
	}
	for _, internal := range []string{"session_requests", "active", "public\"", "sort_order", "overrides", "tenant"} {
		if strings.Contains(string(b), internal) {
			t.Errorf("leaks %q", internal)
		}
	}
	// No plans: an empty list and no date.
	// No TL price rate yet: no TL prices, the dollar ones stay.
	norate := publicCatalog(rows[:1], updated, publicQuote{usdTax: q.usdTax, tryTax: q.tryTax})
	if p := norate.Data[0]; norate.TryPricesFrom != nil || p.Prices.MonthlyTry != nil || p.Prices.YearlyTry != nil ||
		p.ContactTiers[1].MonthlyTry != nil || *p.Prices.MonthlyUsd != 29 {
		t.Fatalf("without a rate: %+v", p.Prices)
	}
	if b, _ := json.Marshal(publicCatalog(nil, time.Unix(0, 0), publicQuote{})); string(b) != `{"data":[],"try_prices_from":null,"updated_at":null}` {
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

// Each plan lists what it offers of every Market extension: the matrix
// cell, else the extension's default; names in the six website languages
// (English for a missing one); never a price.
func TestPublicPlansExtensions(t *testing.T) {
	rows := []db.Plan{
		{Key: "starter", NameTr: "Başlangıç", NameEn: "Starter", Limits: []byte(`{}`), Features: []byte(`{}`), PriceMonthlyCents: ptr[int64](2900)},
		{Key: "pro", NameTr: "Pro", NameEn: "Pro", Limits: []byte(`{}`), Features: []byte(`{}`), PriceMonthlyCents: ptr[int64](9900)},
	}
	var exts []publicExtension
	for _, r := range []db.ListPublicExtensionsRow{
		{Key: "mcp", Names: []byte(`{"en":"MCP","tr":"MCP sunucusu"}`), Pricing: []byte(`[{"id":"standard","model":"subscription"}]`)},
		{Key: "mcp-campaigns", Names: []byte(`{"en":"Campaign tools","de":"Kampagnen-Tools"}`), Package: "mcp", PriceModel: "subscription"},
		// No matrix row: the manifest includes it on pro, hides it elsewhere.
		{Key: "twenty", Names: []byte(`{}`), Plans: []byte(`{"visible":["pro"],"included":["pro"]}`), PriceModel: "subscription"},
		// No matrix row, free: included everywhere. (Content packs never
		// come: ListPublicExtensions leaves them out.)
		{Key: "free-addon", Names: []byte(`{"en":"Free add-on"}`), PriceModel: "free"},
	} {
		e, err := toPublicExtension(r)
		if err != nil {
			t.Fatal(err)
		}
		exts = append(exts, e)
	}
	q := publicQuote{
		matrix: matrix{
			"starter": {"mcp": "purchasable", "mcp-campaigns": "hidden"},
			"pro":     {"mcp": "included", "mcp-campaigns": "purchasable"},
		},
		extensions: exts,
	}
	out := publicCatalog(rows, time.Unix(0, 0), q)
	b, err := json.Marshal(out.Data[0].Extensions)
	if err != nil {
		t.Fatal(err)
	}
	want := `[{"key":"mcp","name":{"de":"MCP","en":"MCP","es":"MCP","fr":"MCP","it":"MCP","tr":"MCP sunucusu"},"package":null,"state":"purchasable"},` +
		`{"key":"mcp-campaigns","name":{"de":"Kampagnen-Tools","en":"Campaign tools","es":"Campaign tools","fr":"Campaign tools","it":"Campaign tools","tr":"Campaign tools"},"package":"mcp","state":"hidden"},` +
		`{"key":"twenty","name":{"de":"twenty","en":"twenty","es":"twenty","fr":"twenty","it":"twenty","tr":"twenty"},"package":null,"state":"hidden"},` +
		`{"key":"free-addon","name":{"de":"Free add-on","en":"Free add-on","es":"Free add-on","fr":"Free add-on","it":"Free add-on","tr":"Free add-on"},"package":null,"state":"included"}]`
	if string(b) != want {
		t.Fatalf("starter:\n%s\nwant\n%s", b, want)
	}
	states := map[string]string{}
	for _, e := range out.Data[1].Extensions {
		states[e.Key] = string(e.State)
	}
	if want := map[string]string{"mcp": "included", "mcp-campaigns": "purchasable", "twenty": "included", "free-addon": "included"}; !maps.Equal(states, want) {
		t.Fatalf("pro: %v, want %v", states, want)
	}
	// No price anywhere in an extension entry.
	for _, p := range out.Data {
		b, _ := json.Marshal(p.Extensions)
		for _, f := range []string{"price", "usd", "try", "cents", "amount", "trial"} {
			if strings.Contains(strings.ToLower(string(b)), f) {
				t.Errorf("%s: extensions carry %q: %s", p.Key, f, b)
			}
		}
	}
	// Without extensions: an empty list, never null.
	if b, _ := json.Marshal(publicCatalog(rows[:1], time.Unix(0, 0), publicQuote{}).Data[0].Extensions); string(b) != `[]` {
		t.Fatalf("no extensions: %s", b)
	}
}
