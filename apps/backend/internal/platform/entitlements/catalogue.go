package entitlements

// The catalogue the platform admin panel's plan editor lists:
// every feature and limit with its group and unit, so a new one appears in
// the editor without a panel change. Labels and descriptions are the
// panel's, by key.

// FeatureInfo describes a feature of the catalogue.
type FeatureInfo struct {
	Key   Feature
	Group string // messaging, ai, integrations, workspace, automation, mcp
	// Planned features are shown in the editor as coming later and cannot
	// be switched on yet (they are not in AllFeatures).
	Planned bool
}

// LimitInfo describes a plan limit (a PlanLimits / Plan JSON field).
type LimitInfo struct {
	Key   string
	Group string // workspace, messaging, ai, api
	Unit  string // count, per_second, per_minute, per_month, bytes, credits
}

// FeatureCatalogue lists every feature, switchable ones first.
var FeatureCatalogue = []FeatureInfo{
	{Key: PublicAPI, Group: "integrations"},
	{Key: Webhooks, Group: "integrations"},
	{Key: AIAgents, Group: "ai"},
	{Key: BYOAIKeys, Group: "ai"},
	{Key: CustomSMTP, Group: "workspace"},
	{Key: CustomDomain, Group: "workspace"},
	{Key: MCPServer, Group: "integrations"},
	{Key: MCPContacts, Group: "mcp"},
	{Key: MCPInbox, Group: "mcp"},
	{Key: MCPMessaging, Group: "mcp"},
	{Key: MCPTemplates, Group: "mcp"},
	{Key: MCPCampaigns, Group: "mcp"},
	{Key: MCPAutomations, Group: "mcp"},
	{Key: MCPWebhooks, Group: "mcp"},
	{Key: MCPLibrary, Group: "mcp"},
	{Key: MCPInsights, Group: "mcp"},
	{Key: MCPMarket, Group: "mcp"},
	{Key: MCPAIProfiles, Group: "mcp"},
	{Key: MCPSupport, Group: "mcp"},
	{Key: AIAssistant, Group: "ai"},
	{Key: Partner, Group: "integrations"},
}

// LimitCatalogue lists every limit in the editor's order.
var LimitCatalogue = []LimitInfo{
	{"users", "workspace", "count"},
	{"phone_numbers", "workspace", "count"},
	{"contacts", "workspace", "count"},
	{"storage_bytes", "workspace", "bytes"},
	{"automation_flows", "workspace", "count"},
	{"campaign_messages_per_second", "messaging", "per_second"},
	{"ai_agents", "ai", "count"},
	{"ai_credits_per_month", "ai", "credits"},
	{"api_calls_per_month", "api", "per_month"},
	{"session_requests_per_minute", "api", "per_minute"},
	{"api_key_requests_per_minute", "api", "per_minute"},
	{"webhook_endpoints", "api", "count"},
	{"webhook_deliveries_per_minute", "api", "per_minute"},
}

// Known reports whether f is a switchable feature.
func Known(f Feature) bool {
	for _, x := range AllFeatures {
		if x == f {
			return true
		}
	}
	return false
}
