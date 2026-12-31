package mcp

import (
	"slices"

	"github.com/getkin/kin-openapi/openapi3"
)

// AdminScope is the one OAuth scope of the admin gate (docs/MCP.md
// "Admin gate"): a platform admin's client gets every admin tool.
const AdminScope = "admin"

// AdminGroups order the admin tools on the consent screen and in the docs.
var AdminGroups = []string{"errors", "mobile", "support", "companies", "system", "google"}

func adminGroupOf(key string) (Category, bool) {
	if slices.Contains(AdminGroups, key) {
		return Category{Key: key}, true
	}
	return Category{}, false
}

// NewAdminCatalogue binds the admin tools to the platform panel's
// operations; like NewCatalogue it fails on a spec change that breaks one.
func NewAdminCatalogue(spec *openapi3.T) (*Catalogue, error) {
	return newCatalogue(spec, adminToolDefs, adminGroupOf)
}

// adminToolDefs are the admin gate's tools: error triage and the support
// inbox (read and change), companies, users, system, Google and
// acquisition (read only). Billing, plans, admins, settings, secrets,
// account actions (suspend, disable, password reset, support access),
// merges, deletions, exports, Google sync and publishing are never tools
// (nor the refresh switch of Google reads, which spends Google's quota);
// TestAdminCatalogueExcludesNeverOps keeps it that way.
var adminToolDefs = []toolDef{
	// Errors
	{Name: "list_errors", Category: "errors", Op: "listErrorGroups", Title: "List server and panel errors"},
	{Name: "get_error", Category: "errors", Op: "getErrorGroup", Title: "Get an error group"},
	{Name: "update_error", Category: "errors", Op: "updateErrorGroup", Title: "Resolve, ignore or reopen an error"},

	// Mobile app
	{Name: "list_mobile_errors", Category: "mobile", Op: "listMobileErrorIssues", Title: "List mobile app errors"},
	{Name: "get_mobile_error", Category: "mobile", Op: "getMobileErrorIssue", Title: "Get a mobile app error"},
	{Name: "update_mobile_error", Category: "mobile", Op: "updateMobileErrorIssue", Title: "Resolve, ignore or reopen a mobile error"},
	{Name: "get_mobile_versions", Category: "mobile", Op: "getPlatformMobileVersions", Title: "Mobile app versions"},
	{Name: "get_mobile_version_impact", Category: "mobile", Op: "getPlatformMobileVersionImpact", Title: "Mobile version impact"},
	{Name: "list_mobile_source_maps", Category: "mobile", Op: "listMobileSourceMaps", Title: "List mobile source maps"},

	// Support
	{Name: "list_tickets", Category: "support", Op: "listPlatformSupportTickets", Title: "List support tickets"},
	{Name: "get_ticket", Category: "support", Op: "getPlatformSupportTicket", Title: "Get a support ticket"},
	{Name: "update_ticket", Category: "support", Op: "updatePlatformSupportTicket", Title: "Update a ticket"},
	{Name: "reply_to_ticket", Category: "support", Op: "replyPlatformSupportTicket", Title: "Reply to a ticket",
		Body:        []string{"body", "internal", "status"},
		Description: "Reply to the customer (they receive it by e-mail) or add an internal note the customer never sees. Check the ticket first with get_ticket."},
	{Name: "list_canned_responses", Category: "support", Op: "listPlatformCannedResponses", Title: "List canned responses"},
	{Name: "list_support_admins", Category: "support", Op: "listPlatformSupportAdmins", Title: "List assignable admins"},
	{Name: "list_feedback", Category: "support", Op: "listPlatformFeedback", Title: "List feedback"},
	{Name: "update_feedback", Category: "support", Op: "updatePlatformFeedback", Title: "Update feedback"},
	{Name: "list_feedback_answers", Category: "support", Op: "listPlatformFeedbackResponses", Title: "List feedback form answers"},
	{Name: "get_feedback_stats", Category: "support", Op: "getPlatformFeedbackStats", Title: "Feedback scores per module"},
	{Name: "list_feedback_publications", Category: "support", Op: "listPlatformFeedbackPublications", Title: "List texts allowed on the website"},
	{Name: "convert_feedback_to_ticket", Category: "support", Op: "convertPlatformFeedback", Title: "Turn feedback into a ticket"},

	// Companies and users
	{Name: "list_companies", Category: "companies", Op: "listPlatformTenants", Title: "List companies"},
	{Name: "get_company", Category: "companies", Op: "getPlatformTenant", Title: "Get a company"},
	{Name: "get_company_insight", Category: "companies", Op: "getPlatformTenantInsight", Title: "Company usage insight"},
	{Name: "list_users", Category: "companies", Op: "listPlatformUsers", Title: "List users"},
	{Name: "get_user", Category: "companies", Op: "getPlatformUser", Title: "Get a user"},

	// System
	{Name: "get_system_health", Category: "system", Op: "getPlatformSystemHealth", Title: "System health"},
	{Name: "list_failed_jobs", Category: "system", Op: "listPlatformFailedJobs", Title: "List failed background jobs"},
	{Name: "list_status_incidents", Category: "system", Op: "listStatusIncidents", Title: "List status page incidents"},

	// Google and acquisition
	{Name: "get_analytics", Category: "google", Op: "getPlatformGoogleAnalytics", Title: "Google Analytics", Query: []string{"from", "to"}},
	{Name: "get_analytics_realtime", Category: "google", Op: "getPlatformGoogleRealtime", Title: "Google Analytics realtime"},
	{Name: "get_search_console", Category: "google", Op: "getPlatformGoogleSearch", Title: "Search Console", Query: []string{"from", "to"}},
	{Name: "get_search_query", Category: "google", Op: "getPlatformGoogleSearchQuery", Title: "Search Console query"},
	{Name: "get_search_page", Category: "google", Op: "getPlatformGoogleSearchPage", Title: "Search Console page"},
	{Name: "get_conversions", Category: "google", Op: "getPlatformGoogleConversions", Title: "Google Ads conversions"},
	{Name: "get_index_status", Category: "google", Op: "getPlatformGoogleIndex", Title: "Index status"},
	{Name: "list_sitemaps", Category: "google", Op: "listPlatformGoogleSitemaps", Title: "List sitemaps", Query: []string{}},
	{Name: "get_tags", Category: "google", Op: "getPlatformGoogleTags", Title: "Tag Manager tags", Query: []string{"workspace"}},
	{Name: "get_google_sync_status", Category: "google", Op: "getPlatformGoogleSync", Title: "Google sync status"},
	{Name: "get_acquisition", Category: "google", Op: "getPlatformAcquisition", Title: "Acquisition"},
}
