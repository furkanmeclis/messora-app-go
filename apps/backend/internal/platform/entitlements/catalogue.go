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
	// Extension is the Market extension a moved feature became
	// (ExtensionOf); the plan editor shows it instead of a switch, since
	// the plan matrix decides it. "" for the other features.
	Extension string
}

// LimitInfo describes a plan limit (a PlanLimits / Plan JSON field).
type LimitInfo struct {
	Key   string
	Group string // workspace, messaging, ai, api
	Unit  string // count, per_second, per_minute, per_month, bytes, credits
}

// FeatureCatalogue lists every feature, switchable ones first.
var FeatureCatalogue = []FeatureInfo{
	{Key: PublicAPI, Group: "integrations", Extension: "public-api"},
	{Key: Webhooks, Group: "integrations", Extension: "webhooks"},
	{Key: AIAgents, Group: "ai", Extension: "ai-agents"},
	{Key: BYOAIKeys, Group: "ai"},
	{Key: CustomSMTP, Group: "workspace"},
	{Key: CustomDomain, Group: "workspace"},
	{Key: MCPServer, Group: "integrations", Extension: "mcp"},
	{Key: MCPContacts, Group: "mcp", Extension: "mcp-contacts"},
	{Key: MCPInbox, Group: "mcp", Extension: "mcp-inbox"},
	{Key: MCPMessaging, Group: "mcp", Extension: "mcp-messaging"},
	{Key: MCPTemplates, Group: "mcp", Extension: "mcp-templates"},
	{Key: MCPCampaigns, Group: "mcp", Extension: "mcp-campaigns"},
	{Key: MCPAutomations, Group: "mcp", Extension: "mcp-automations"},
	{Key: MCPWebhooks, Group: "mcp", Extension: "mcp-webhooks"},
	{Key: MCPLibrary, Group: "mcp", Extension: "mcp-library"},
	{Key: MCPInsights, Group: "mcp", Extension: "mcp"},
	{Key: MCPMarket, Group: "mcp", Extension: "mcp"},
	{Key: MCPAIProfiles, Group: "mcp", Extension: "mcp-ai-profiles"},
	{Key: MCPSupport, Group: "mcp", Extension: "mcp"},
	{Key: AIAssistant, Group: "ai", Extension: "ai-assistant"},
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
	{"knowledge_sources", "ai", "count"},
	{"knowledge_pages", "ai", "count"},
	{"knowledge_text_bytes", "ai", "bytes"},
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
