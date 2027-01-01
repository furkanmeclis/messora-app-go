package mcp

import (
	"encoding/json"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The embedded spec and its catalogues, read once: that takes seconds, and
// no test writes to them.
var (
	testSpec           = sync.OnceValues(api.GetSpec)
	testCatalogue      = sync.OnceValues(func() (*Catalogue, error) { return ofTestSpec(NewCatalogue) })
	testAdminCatalogue = sync.OnceValues(func() (*Catalogue, error) { return ofTestSpec(NewAdminCatalogue) })
)

func ofTestSpec(build func(*openapi3.T) (*Catalogue, error)) (*Catalogue, error) {
	spec, err := testSpec()
	if err != nil {
		return nil, err
	}
	return build(spec)
}

func embeddedSpec(t *testing.T) *openapi3.T {
	t.Helper()
	spec, err := testSpec()
	if err != nil {
		t.Fatal(err)
	}
	return spec
}

func catalogue(t *testing.T) *Catalogue {
	t.Helper()
	c, err := testCatalogue()
	if err != nil {
		t.Fatal(err)
	}
	return c
}

// Every tool binds to an operation of the spec with a valid object input
// schema, and the whole tool list stays small enough for a model's context.
func TestCatalogueBuildsFromTheSpec(t *testing.T) {
	c := catalogue(t)
	total := 0
	for _, tool := range c.Tools() {
		var s map[string]any
		if err := json.Unmarshal(tool.Schema(), &s); err != nil || s["type"] != "object" {
			t.Fatalf("%s: schema %s", tool.Name, tool.Schema())
		}
		if tool.description == "" || tool.Title == "" {
			t.Errorf("%s: no description or title", tool.Name)
		}
		if len(tool.Permissions()) == 0 {
			t.Errorf("%s: the operation has no session requirement", tool.Name)
		}
		total += len(tool.Schema())
		if testing.Verbose() {
			t.Logf("%-28s %-6s %-48s %6d", tool.Name, tool.Method, tool.Path, len(tool.Schema()))
		}
	}
	if total > 400_000 {
		t.Errorf("the input schemas total %d bytes", total)
	}
	if testing.Verbose() {
		t.Logf("%d tools, %d bytes of schemas", len(c.Tools()), total)
	}
	for _, cat := range Categories {
		if !slices.ContainsFunc(c.Tools(), func(t *Tool) bool { return t.Category == cat.Key }) {
			t.Errorf("category %s has no tools", cat.Key)
		}
		if cat.Extension == "" && !slices.Contains(entitlements.AllFeatures, cat.Feature) {
			t.Errorf("category %s: feature %s is not a plan feature", cat.Key, cat.Feature)
		}
	}
}

// Critical operations are never tools: nothing deletes, nothing touches
// members, roles, API keys, sessions, billing, the plan, security or the
// workspace settings, nothing exports data.
func TestCatalogueExcludesCriticalOperations(t *testing.T) {
	forbidden := []string{"/api-keys", "/users", "/invitations", "/roles", "/billing", "/plan", "/settings", "/me", "/account",
		"/auth", "/setup", "/support-access", "/system", "/channels/meta-connection", "/channels/tech-provider",
		"/ai/settings", "/library/settings", "/audit-logs", "/platform", "/contact-exports", "/contact-imports", "/realtime"}
	// What may be read there, by the exact path: settings that hold no
	// secret, the team, who changed what. Credentials and addresses in their
	// answers are hidden (TestAnswersHoldNoSecrets). Any other path stays
	// forbidden, and changing one of these is not a tool's to do.
	readable := []string{"/settings/quiet-hours", "/settings/auto-replies", "/settings/meta-rates", "/settings", "/settings/region",
		"/settings/consent", "/settings/waiting-alerts", "/settings/email", "/settings/notifications", "/settings/template-defaults",
		"/settings/campaign-protection", "/me/notification-preferences", "/ai/settings", "/ai/settings/editors", "/users", "/invitations",
		"/roles", "/audit-logs", "/support-access", "/system/failed-jobs", "/contact-imports", "/contact-imports/{importId}"}
	// Settings the in-panel assistant changes after its approval card, by
	// their exact operation; never a connected app (AssistantOnly).
	changeable := []string{"updateSettings", "updateConsentSettings", "updateQuietHours", "updateAutoReplySettings", "previewAutoReplies",
		"updateTemplateDefaults", "updateWaitingAlerts", "updateEmailSettings", "updateNotificationDefaults", "updateNotificationPreferences",
		"updateCampaignProtectionSettings", "previewCampaignProtection", "updateLibrarySettings", "updateAISettings", "retryFailedJob"}
	// A member's own presence in Departments mode (available, on a break)
	// is theirs to read and set, like in the panel's header.
	own := "/me/status"
	for _, tool := range catalogue(t).Tools() {
		if tool.Method == http.MethodDelete {
			t.Errorf("%s deletes (%s %s)", tool.Name, tool.Method, tool.Path)
		}
		for _, f := range forbidden {
			if tool.Method == http.MethodGet && slices.Contains(readable, tool.Path) || tool.Path == own ||
				tool.AssistantOnly && slices.Contains(changeable, lowerFirst(tool.Op)) {
				continue
			}
			if tool.Path == f || strings.HasPrefix(tool.Path, f+"/") {
				t.Errorf("%s calls %s %s", tool.Name, tool.Method, tool.Path)
			}
		}
		op := strings.ToLower(tool.Op)
		if tool.Op == "listRoles" || tool.Op == "listInvitations" {
			op = "" // read only, by their exact path above
		}
		if tool.Op == "setCampaignResendPlan" {
			op = "" // when people are tried again, not the company's plan
		}
		for _, w := range []string{"export", "download", "delete", "rotate", "apikey", "role", "invitation", "billing", "plan", "checkout", "purchase"} {
			if strings.Contains(op, w) {
				t.Errorf("%s calls %s", tool.Name, tool.Op)
			}
		}
		// Credits are bought, granted and adjusted by people only: a partner
		// for its customers, the platform admin for a workspace.
		if slices.Contains([]string{"grantPartnerCredits", "adjustPartnerCredits", "grantPlatformTenantAICredits", "uninstallExtension",
			"createExtensionConnection", "restoreExtensionItems"}, tool.Op) {
			t.Errorf("%s calls %s", tool.Name, tool.Op)
		}
		// Installing costs nothing, or it is not a tool's to do: paid
		// extensions are installed by a member in the Market.
		if tool.Op == "installExtension" && !tool.FreeOnly {
			t.Errorf("%s installs paid extensions too", tool.Name)
		}
		if tool.Op == "bulkContacts" {
			var s map[string]any
			_ = json.Unmarshal(tool.Schema(), &s)
			action := s["properties"].(map[string]any)["action"].(map[string]any)
			if slices.Contains(action["enum"].([]any), any("delete")) {
				t.Errorf("%s can delete contacts", tool.Name)
			}
			if _, ok := s["properties"].(map[string]any)["filter"]; ok {
				t.Errorf("%s acts on a filter (bulk changes)", tool.Name)
			}
		}
	}
}

// The tools for what the panel already does in an existing pack: where each
// one is, which operation it calls and whether it changes anything (then
// the in-panel assistant asks first).
func TestPackTools(t *testing.T) {
	c := catalogue(t)
	for _, w := range []struct {
		name, pack, op string
		reads          bool
	}{
		{"create_group", "contacts", "createGroup", false},
		{"update_group", "contacts", "updateGroup", false},
		{"get_segment", "contacts", "getSegment", true},
		{"preview_segment", "contacts", "previewSegment", false},
		{"create_segment", "contacts", "createSegment", false},
		{"list_contact_identity_conflicts", "contacts", "listContactIdentityConflicts", true},
		{"list_quick_replies", "inbox", "listQuickReplies", true},
		{"create_quick_reply", "inbox", "createQuickReply", false},
		{"update_quick_reply", "inbox", "updateQuickReply", false},
		{"get_template_draft", "templates", "getTemplateDraft", true},
		{"update_template_draft", "templates", "updateTemplateDraft", false},
		{"get_group_insights", "insights", "getGroupInsights", true},
		{"get_quiet_hours", "insights", "getQuietHours", true},
		{"get_auto_reply_settings", "insights", "getAutoReplySettings", true},
		{"set_message_auto_reply", "inbox", "setMessageAutoReply", false},
		{"list_meta_rates", "insights", "listMetaRates", true},
		{"list_notifications", "insights", "listNotifications", true},
	} {
		tool, ok := c.Tool(w.name)
		if !ok {
			t.Errorf("no tool %s", w.name)
			continue
		}
		if tool.Category != w.pack || tool.Op != w.op || tool.ReadOnly() != w.reads {
			t.Errorf("%s: pack %s, operation %s, read only %v", w.name, tool.Category, tool.Op, tool.ReadOnly())
		}
	}
	// A member's own decisions: sending a template to Meta, merging two
	// contacts (one of them is deleted) or keeping them apart.
	for _, tool := range c.Tools() {
		if slices.Contains([]string{"createTemplate", "mergeContactIdentityConflict", "dismissContactIdentityConflict"}, tool.Op) {
			t.Errorf("%s calls %s", tool.Name, tool.Op)
		}
	}
}

// The assistant also answers in the mobile app, whose sessions may call
// only x-mobile operations: a tool without the mark would always fail there.
func TestToolsWorkInTheMobileApp(t *testing.T) {
	spec := embeddedSpec(t)
	mobile := map[string]bool{}
	for _, item := range spec.Paths.Map() {
		for _, op := range item.Operations() {
			on, _ := op.Extensions["x-mobile"].(bool)
			mobile[strings.ToLower(op.OperationID)] = on
		}
	}
	for _, tool := range catalogue(t).Tools() {
		// Webhooks are not part of the app.
		if tool.Category != "webhooks" && !mobile[strings.ToLower(tool.Op)] {
			t.Errorf("%s: %s is not an x-mobile operation", tool.Name, tool.Op)
		}
	}
}

// A role sees only the tools whose permission it holds: an agent uses the
// quick replies and reads segments, and changes neither.
func TestPackToolsFollowTheRole(t *testing.T) {
	c := catalogue(t)
	plan, all := entitlements.Default(), CategoryKeys()
	can := func(tool string, scopes []string, perms ...string) bool {
		x, ok := c.Tool(tool)
		if !ok {
			t.Fatalf("no tool %s", tool)
		}
		slices.Sort(perms)
		return x.Allowed(&principal.Principal{Kind: principal.KindUser, Permissions: perms}, &plan, scopes)
	}
	for tool, perms := range map[string][]string{
		"create_group": {"contacts.update"}, "update_group": {"contacts.update"}, "list_contact_identity_conflicts": {"contacts.read"},
		"get_segment": {"segments.read"}, "preview_segment": {"segments.read"}, "create_segment": {"segments.manage"},
		"list_quick_replies": {"quick_replies.read"}, "create_quick_reply": {"quick_replies.manage"}, "update_quick_reply": {"quick_replies.manage"},
		"get_template_draft": {"templates.read"}, "update_template_draft": {"templates.manage"},
		"get_group_insights": {"contacts.read", "campaigns.read"}, "get_quiet_hours": {"settings.read"}, "get_auto_reply_settings": {"settings.read"}, "list_meta_rates": {"settings.read"},
	} {
		if !can(tool, all, perms...) {
			t.Errorf("%s is missing with %v", tool, perms)
		}
		if can(tool, all, "conversations.read") {
			t.Errorf("%s is offered without %v", tool, perms)
		}
		x, _ := c.Tool(tool)
		others := slices.DeleteFunc(slices.Clone(all), func(k string) bool { return k == x.Category })
		if can(tool, others, perms...) {
			t.Errorf("%s is offered without its pack %s", tool, x.Category)
		}
	}
	for read, write := range map[string]string{"quick_replies.read": "create_quick_reply", "segments.read": "create_segment",
		"templates.read": "update_template_draft", "contacts.read": "create_group"} {
		if can(write, all, read) {
			t.Errorf("%s is offered with %s alone", write, read)
		}
	}
	// Notifications are the member's own: no permission, but the pack.
	if !can("list_notifications", all) || can("list_notifications", []string{"contacts"}) {
		t.Error("list_notifications does not follow its pack")
	}
}

// The insights of a tag, a segment and a group name campaigns with their
// results and the most active contacts with their numbers: a connected app
// needs both packs besides insights. The member and the in-panel assistant
// have no packs and keep them.
func TestAudienceInsightsNeedTheirPacks(t *testing.T) {
	c := catalogue(t)
	plan := entitlements.Default()
	owner := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"campaigns.read", "contacts.read", "segments.read"}}
	for _, name := range []string{"get_tag_insights", "get_segment_insights", "get_group_insights"} {
		tool, ok := c.Tool(name)
		if !ok {
			t.Fatalf("no tool %s", name)
		}
		for _, w := range []struct {
			packs []string
			want  bool
		}{
			{[]string{"insights"}, false},
			{[]string{"contacts", "insights"}, false},
			{[]string{"campaigns", "insights"}, false},
			{[]string{"contacts", "campaigns"}, false},
			{[]string{"contacts", "campaigns", "insights"}, true},
		} {
			if got := tool.Allowed(owner, &plan, w.packs); got != w.want {
				t.Errorf("%s with %v: %v", name, w.packs, got)
			}
		}
		// A pack the plan does not include gives nothing, granted or not.
		small := entitlements.Default()
		small.Features[entitlements.MCPCampaigns] = false
		if tool.Allowed(owner, &small, CategoryKeys()) {
			t.Errorf("%s is offered although the plan has no campaigns pack", name)
		}
		if !tool.Usable(owner, &small) {
			t.Errorf("%s: the assistant follows the packs of connected apps", name)
		}
	}
}

// The consent screen counts a tool under its own pack, and says how many of
// them come only together with other packs.
func TestCategoryInfoCountsToolsThatNeedOtherPacks(t *testing.T) {
	s := &Service{o: Options{Catalogue: catalogue(t)}}
	plan := entitlements.Default()
	owner := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"campaigns.read", "contacts.read", "segments.read", "settings.read"}}
	tools := func(keys ...string) (int, int, int) {
		out, total := s.categoryInfo(owner, &plan, keys)
		for _, c := range out {
			if c.Key != "insights" {
				continue
			}
			together := 0
			if c.Together != nil {
				for _, g := range *c.Together {
					if len(g.Needs) != 2 || g.Needs[0] != "contacts" || g.Needs[1] != "campaigns" {
						t.Errorf("needs %v", g.Needs)
					}
					together += g.Tools
				}
			}
			return c.Tools, together, total
		}
		t.Fatal("no insights")
		return 0, 0, 0
	}
	alone, together, total := tools("insights")
	if together != 0 || total != alone {
		t.Errorf("insights alone: %d tools, %d together, %d in all", alone, together, total)
	}
	if n, with, _ := tools("contacts", "insights"); n != alone || with != 0 {
		t.Errorf("with contacts: %d tools, %d together, want %d and 0", n, with, alone)
	}
	if n, with, _ := tools("contacts", "campaigns", "insights"); n != alone+3 || with != 3 {
		t.Errorf("with both: %d tools, %d together, want %d and 3", n, with, alone+3)
	}
}

// Some tools are POST and change nothing: they say so, although they wait for
// approval like every other POST. x-messora-read-only does not decide it:
// an expired workspace may also close a conversation or pause a campaign.
func TestToolsThatChangeNothing(t *testing.T) {
	var dry []string
	for _, tool := range catalogue(t).Tools() {
		if tool.ReadOnly() && !tool.ChangesNothing() {
			t.Errorf("%s reads but is said to change something", tool.Name)
		}
		if !tool.ReadOnly() && tool.ChangesNothing() {
			dry = append(dry, tool.Name)
		}
	}
	if !slices.Equal(dry, []string{"preview_segment", "preflight_campaign", "forecast_campaign", "preview_campaign_resume", "preview_campaign_protection"}) {
		t.Errorf("tools that only check: %v", dry)
	}
}

// Meta's prices: the tool asks for today's prices unless told otherwise,
// and its schema says how to narrow the card.
func TestMetaRatesToolDefaultsToToday(t *testing.T) {
	tool, _ := catalogue(t).Tool("list_meta_rates")
	var s struct {
		Properties map[string]map[string]any `json:"properties"`
	}
	if err := json.Unmarshal(tool.Schema(), &s); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"country", "market", "category", "currency", "current"} {
		if s.Properties[name] == nil {
			t.Errorf("no filter %s", name)
		}
	}
	if s.Properties["current"]["default"] != true {
		t.Errorf("current: %v", s.Properties["current"])
	}
	var got []string
	svc := &Service{}
	svc.SetAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = append(got, r.URL.RawQuery)
		_, _ = w.Write([]byte(`{"data":[]}`))
	}))
	svc.Invoke(t.Context(), tool, map[string]any{"country": "TR"})
	svc.Invoke(t.Context(), tool, map[string]any{"country": "TR", "currency": "USD", "current": false})
	// Without a country the whole card would not fit in one answer.
	if out := svc.Invoke(t.Context(), tool, map[string]any{"currency": "USD"}); !out.IsError || !strings.Contains(out.Text, "country") {
		t.Errorf("without a country: %s", out.Text)
	}
	if !slices.Equal(got, []string{"country=TR&current=true", "country=TR&currency=USD&current=false"}) {
		t.Errorf("queries: %q", got)
	}
	var req struct {
		Required []string `json:"required"`
	}
	_ = json.Unmarshal(tool.Schema(), &req)
	if !slices.Equal(req.Required, []string{"country"}) {
		t.Errorf("required: %v", req.Required)
	}
}

// A tool is listed only when the plan, the connection's scopes and the
// member's role all allow it.
func TestToolAllowed(t *testing.T) {
	c := catalogue(t)
	reply, _ := c.Tool("reply_to_conversation")
	webhook, _ := c.Tool("create_webhook_endpoint")
	agent := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"conversations.read", "conversations.reply"}}
	plan := entitlements.Default()
	all := CategoryKeys()
	if !reply.Allowed(agent, &plan, all) {
		t.Error("an agent cannot reply")
	}
	if webhook.Allowed(agent, &plan, all) {
		t.Error("an agent may configure webhooks")
	}
	if reply.Allowed(agent, &plan, []string{"contacts"}) {
		t.Error("the inbox was not granted")
	}
	plan.Features[entitlements.MCPInbox] = false
	if reply.Allowed(agent, &plan, all) {
		t.Error("the plan has no inbox pack")
	}
	plan = entitlements.Default()
	plan.Features[entitlements.MCPServer] = false
	if reply.Allowed(agent, &plan, all) {
		t.Error("the plan has no MCP server")
	}
	admin := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"webhooks.manage"}}
	plan = entitlements.Default()
	plan.Features[entitlements.Webhooks] = false
	if webhook.Allowed(admin, &plan, all) {
		t.Error("the operation's own feature (webhooks) is not checked")
	}
}

func TestRecogniseClient(t *testing.T) {
	cases := []struct {
		name     string
		redirect []string
		want     Recognition
	}{
		{"Claude", []string{"https://claude.ai/api/mcp/auth_callback"}, Recognition{Brand: "claude", Verified: true}},
		{"anything", []string{"https://chatgpt.com/connector_platform_oauth_redirect"}, Recognition{Brand: "chatgpt", Verified: true}},
		{"Cursor", []string{"cursor://anysphere.cursor-mcp/oauth/callback"}, Recognition{Brand: "cursor", Verified: true}},
		{"Visual Studio Code", []string{"http://127.0.0.1:33418/", "https://vscode.dev/redirect"}, Recognition{Brand: "vscode", Verified: true}},
		{"Claude Code (messora)", []string{"http://localhost:51234/callback"}, Recognition{Brand: "claude", Verified: true}},
		{"Claude", []string{"https://evil.example/cb"}, Recognition{Claims: "claude"}},
		{"Zedonk CRM", []string{"https://crm.example/cb"}, Recognition{}},
		{"My tool", []string{"http://localhost:3000/cb"}, Recognition{}},
	}
	for _, c := range cases {
		if got := RecogniseClient(c.name, c.redirect); got != c.want {
			t.Errorf("%s %v: %+v, want %+v", c.name, c.redirect, got, c.want)
		}
	}
}

func TestRedirectRules(t *testing.T) {
	for _, u := range []string{"https://claude.ai/cb", "http://localhost:8080/cb", "http://127.0.0.1/cb", "cursor://anysphere.cursor-mcp/oauth/callback",
		"com.example.app:/cb"} {
		if !validRedirectURI(u) {
			t.Errorf("%s refused", u)
		}
	}
	for _, u := range []string{"http://example.com/cb", "javascript:alert(1)", "data:text/html,x", "https://a.example/cb#x", "/relative", "https://u:p@a.example/cb", "ab:/x"} {
		if validRedirectURI(u) {
			t.Errorf("%s accepted", u)
		}
	}
	if !redirectMatches("http://127.0.0.1/callback", "http://127.0.0.1:53111/callback") {
		t.Error("loopback port must not matter")
	}
	if redirectMatches("https://claude.ai/cb", "https://claude.ai/cb2") || redirectMatches("http://127.0.0.1/a", "http://127.0.0.1:5/b") {
		t.Error("different addresses matched")
	}
}

// What a connection may reach through an operation that spans packs: the
// granted ones the plan still includes, and no scope that is not a pack.
func TestGrantedPacks(t *testing.T) {
	plan := &entitlements.Plan{Features: map[entitlements.Feature]bool{entitlements.MCPContacts: true, entitlements.MCPInsights: true}}
	if got := grantedPacks([]string{"contacts", "inbox", "insights", "billing", "none"}, plan); !slices.Equal(got, []string{"contacts", "insights"}) {
		t.Errorf("with a plan: %v", got)
	}
	if got := grantedPacks([]string{"inbox", "billing"}, nil); !slices.Equal(got, []string{"inbox"}) {
		t.Errorf("without plans: %v", got)
	}
}

// Partners, referrals and privacy requests are read in the insights pack:
// a provider's usage report (balances included), the workspace's referral
// status and its data requests. Nothing that moves credits, starts,
// cancels or downloads a data request is a tool.
func TestPartnerReferralAndPrivacyReads(t *testing.T) {
	c := catalogue(t)
	for _, w := range []struct{ name, op, perm string }{
		{"get_partner_usage", "getPartnerUsage", "partner.read"},
		{"get_referrals", "getReferrals", "settings.read"},
		{"list_data_requests", "listDataRequests", "privacy.manage"},
		{"get_data_request", "getDataRequest", "privacy.manage"},
	} {
		tool, ok := c.Tool(w.name)
		if !ok {
			t.Errorf("no tool %s", w.name)
			continue
		}
		if tool.Category != "insights" || tool.Op != w.op || !tool.ReadOnly() {
			t.Errorf("%s: pack %s, operation %s, read only %v", w.name, tool.Category, tool.Op, tool.ReadOnly())
		}
		partner := entitlements.Default()
		partner.Features[entitlements.Partner] = true
		member := &principal.Principal{Kind: principal.KindUser, Permissions: []string{w.perm}}
		if !tool.Allowed(member, &partner, CategoryKeys()) || !tool.Usable(member, &partner) {
			t.Errorf("%s is missing with %s", w.name, w.perm)
		}
		if tool.Allowed(member, &partner, []string{"contacts", "inbox"}) {
			t.Errorf("%s without the insights pack", w.name)
		}
		if tool.Usable(&principal.Principal{Kind: principal.KindUser, Permissions: []string{"contacts.read"}}, &partner) {
			t.Errorf("%s without %s", w.name, w.perm)
		}
	}
	// Only a provider's workspace has the usage report: for any other the
	// tool is neither listed to apps nor offered by the assistant.
	usage, ok := c.Tool("get_partner_usage")
	if !ok {
		t.Fatal("no tool get_partner_usage")
	}
	plain := entitlements.Default()
	reader := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"partner.read"}}
	if usage.Allowed(reader, &plain, CategoryKeys()) || usage.Usable(reader, &plain) {
		t.Error("get_partner_usage is offered to a workspace that is not a provider")
	}
	// The CSV is an export: the tool answers in JSON only.
	var s struct {
		Properties map[string]any `json:"properties"`
	}
	_ = json.Unmarshal(usage.Schema(), &s)
	if _, ok := s.Properties["format"]; ok {
		t.Error("get_partner_usage can ask for the CSV export")
	}
	for _, tool := range c.Tools() {
		if strings.HasPrefix(tool.Path, "/partner") && tool.Op != "getPartnerUsage" {
			t.Errorf("%s calls %s %s: only the usage report is a partner tool", tool.Name, tool.Method, tool.Path)
		}
		if strings.HasPrefix(tool.Path, "/privacy") && !slices.Contains([]string{"listDataRequests", "getDataRequest"}, tool.Op) {
			t.Errorf("%s calls %s %s: a data request is started, cancelled and opened by a person", tool.Name, tool.Method, tool.Path)
		}
		if slices.Contains([]string{"downloadDataRequest", "revealDataRequestPassword", "getDataRequestOptions"}, tool.Op) {
			t.Errorf("%s calls %s", tool.Name, tool.Op)
		}
	}
	// A data request as the tools read it holds no secret: no password,
	// link or file key. declared_ip is the platform panel's only.
	spec := embeddedSpec(t)
	for name := range spec.Components.Schemas["DataRequest"].Value.Properties {
		if name == "password_available" || name == "declared_ip" {
			continue
		}
		for _, w := range []string{"password", "url", "link", "key", "ip"} {
			if strings.Contains(name, w) {
				t.Errorf("DataRequest.%s may carry a secret", name)
			}
		}
	}
}

// The approval tools only read; deciding stays with a person.
func TestApprovalToolsReadOnly(t *testing.T) {
	c := catalogue(t)
	for _, name := range []string{"list_approval_requests", "get_approval_request"} {
		tool, ok := c.Tool(name)
		if !ok || !tool.ReadOnly() {
			t.Fatalf("%s: bound %v", name, ok)
		}
	}
	for _, tool := range c.Tools() {
		if tool.Op == "decideApprovalRequest" || tool.Op == "createApprovalPolicy" || tool.Op == "deleteApprovalPolicy" {
			t.Fatalf("%s binds %s", tool.Name, tool.Op)
		}
	}
}
