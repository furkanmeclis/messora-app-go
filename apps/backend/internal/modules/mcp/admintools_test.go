package mcp

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
)

func adminCatalogue(t *testing.T) *Catalogue {
	t.Helper()
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	c, err := NewAdminCatalogue(spec)
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func TestAdminCatalogueBuilds(t *testing.T) {
	c := adminCatalogue(t)
	if n := len(c.Tools()); n != 38 {
		t.Fatalf("%d tools, want 38", n)
	}
	for _, tool := range c.Tools() {
		var s map[string]any
		if err := json.Unmarshal(tool.Schema(), &s); err != nil || s["type"] != "object" {
			t.Fatalf("%s: schema %s", tool.Name, tool.Schema())
		}
		if tool.description == "" || tool.Title == "" {
			t.Errorf("%s: no description or title", tool.Name)
		}
		if !slices.Contains(AdminGroups, tool.Category) {
			t.Errorf("%s: unknown group %s", tool.Name, tool.Category)
		}
	}
}

func TestAdminCatalogueExactTools(t *testing.T) {
	want := []string{
		"convert_feedback_to_ticket", "get_acquisition", "get_analytics", "get_analytics_realtime", "get_company",
		"get_company_insight", "get_conversions", "get_error", "get_google_sync_status", "get_index_status",
		"get_mobile_error", "get_mobile_version_impact", "get_mobile_versions", "get_overview", "get_search_console",
		"get_search_page", "get_search_query", "get_system_health", "get_tags",
		"get_ticket", "get_user", "list_canned_responses", "list_companies", "list_errors", "list_failed_jobs",
		"list_feedback", "list_mobile_errors", "list_mobile_source_maps", "list_sitemaps", "list_status_incidents",
		"list_support_admins", "list_tickets", "list_users", "reply_to_ticket", "update_error", "update_feedback",
		"update_mobile_error", "update_ticket",
	}
	var got []string
	for _, tool := range adminCatalogue(t).Tools() {
		got = append(got, tool.Name)
	}
	slices.Sort(got)
	if !slices.Equal(got, want) {
		t.Fatalf("tools\n got %v\nwant %v", got, want)
	}
}

func TestAdminCatalogueOnlyPlatformOps(t *testing.T) {
	for _, tool := range adminCatalogue(t).Tools() {
		if !strings.HasPrefix(tool.Path, "/platform/") {
			t.Errorf("%s: %s is not a platform operation", tool.Name, tool.Path)
		}
		for _, req := range tool.security {
			for scheme := range req {
				if scheme != "platform" {
					t.Errorf("%s: scheme %s", tool.Name, scheme)
				}
			}
		}
		if len(tool.security) == 0 {
			t.Errorf("%s: no security", tool.Name)
		}
	}
}

// Account-level, destructive, billing and settings operations are never
// admin tools, read or write.
func TestAdminCatalogueExcludesNeverOps(t *testing.T) {
	never := []string{"suspendPlatformTenant", "unsuspendPlatformTenant", "disablePlatformUser", "enablePlatformUser",
		"forcePlatformUserPasswordReset", "startSupportSession", "startPlatformSupportTicketAccess", "mergePlatformSupportTicket",
		"uploadPlatformSupportAttachment", "downloadPlatformSupportAttachment", "retryPlatformFailedJob", "deletePlatformFailedJob",
		"rotateMobileSourceMapToken", "syncPlatformGoogle", "publishPlatformGoogleTags", "submitPlatformGoogleSitemap",
		"refreshPlatformGoogleIndex", "inspectPlatformGoogleUrl", "exportPlatformAcquisition", "exportPlatformGoogleConversions",
		"setPlatformTenantPlan", "grantPlatformTenantAICredits", "applyPlatformBillingAction", "getPlatformTenantBilling"}
	for _, tool := range adminCatalogue(t).Tools() {
		if slices.ContainsFunc(never, func(op string) bool { return strings.EqualFold(op, tool.Op) }) {
			t.Errorf("%s binds never-operation %s", tool.Name, tool.Op)
		}
		for _, prefix := range []string{"/platform/billing", "/platform/admins", "/platform/settings", "/platform/plans"} {
			if strings.HasPrefix(tool.Path, prefix) {
				t.Errorf("%s: %s", tool.Name, tool.Path)
			}
		}
	}
}
