package mcp

import (
	"encoding/json"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The market, AI profiles and support packs: each tool, its operation and
// whether it changes anything.
func TestNewPacks(t *testing.T) {
	c := catalogue(t)
	for _, key := range []string{"market", "ai_profiles", "support"} {
		cat, ok := categoryOf(key)
		if !ok {
			t.Fatalf("no pack %s", key)
		}
		if !slices.Contains(entitlements.MCPPacks, cat.Feature) {
			t.Errorf("%s: %s is not an MCP pack feature", key, cat.Feature)
		}
	}
	for _, w := range []struct {
		name, pack, op string
		reads          bool
	}{
		{"list_extensions", "market", "listExtensions", true},
		{"get_extension", "market", "getExtension", true},
		{"list_installed_extensions", "market", "listExtensionInstallations", true},
		{"list_extension_connections", "market", "listExtensionConnections", true},
		{"install_extension", "market", "installExtension", false},
		{"list_ai_profiles", "ai_profiles", "listAIProfiles", true},
		{"get_ai_profile", "ai_profiles", "getAIProfile", true},
		{"update_ai_profile", "ai_profiles", "updateAIProfile", false},
		{"set_conversation_ai_mode", "ai_profiles", "setConversationAIMode", false},
		{"get_support_options", "support", "getSupportOptions", true},
		{"list_support_tickets", "support", "listSupportTickets", true},
		{"get_support_ticket", "support", "getSupportTicket", true},
		{"create_support_ticket", "support", "createSupportTicket", false},
		{"reply_to_support_ticket", "support", "replySupportTicket", false},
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
	// What stays a member's own: removing an extension, connecting a store
	// (credentials), creating or deleting an AI profile, closing, reopening
	// or rating a ticket, attachments, and the support team's side.
	for _, tool := range c.Tools() {
		if slices.Contains([]string{"uninstallExtension", "restoreExtensionItems", "createExtensionConnection", "updateExtensionConnection",
			"checkExtensionConnection", "createAIProfile", "deleteAIProfile", "testAIProfile", "closeSupportTicket", "reopenSupportTicket",
			"rateSupportTicket", "uploadSupportAttachment"}, tool.Op) || strings.HasPrefix(tool.Path, "/platform/") {
			t.Errorf("%s calls %s", tool.Name, tool.Op)
		}
	}
	// A ticket gets no files through a tool: there is no upload tool.
	for _, name := range []string{"create_support_ticket", "reply_to_support_ticket"} {
		tool, _ := c.Tool(name)
		var s struct {
			Properties map[string]any `json:"properties"`
		}
		_ = json.Unmarshal(tool.Schema(), &s)
		if _, ok := s.Properties["attachment_ids"]; ok {
			t.Errorf("%s takes attachments", name)
		}
	}
}

// questionTools are the assistant's tools for the questions the AI could not
// answer.
var questionTools = []string{"answer_unanswered_question", "list_question_answers", "list_unanswered_questions", "merge_unanswered_questions",
	"split_unanswered_question", "suggest_question_groups"}

// A member who only answers questions gets the tools for that; joining needs
// knowledge.manage, and a connected app gets none of them.
func TestQuestionToolsAreTheAssistants(t *testing.T) {
	c := catalogue(t)
	plan := entitlements.Default()
	agent := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"knowledge.answer"}}
	manager := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"knowledge.answer", "knowledge.manage", "knowledge.read"}}
	for _, name := range questionTools {
		tool, ok := c.Tool(name)
		if !ok {
			t.Fatalf("no tool %s", name)
		}
		if tool.Allowed(manager, &plan, CategoryKeys()) || !tool.Usable(manager, &plan) {
			t.Errorf("%s: the assistant's, never a connected app's", name)
		}
		answers := name == "answer_unanswered_question" || strings.HasPrefix(name, "list_")
		if tool.Usable(agent, &plan) != answers {
			t.Errorf("%s with knowledge.answer alone: %v", name, !answers)
		}
		if tool.ReadOnly() != (strings.HasPrefix(name, "list_") || strings.HasPrefix(name, "suggest_")) {
			t.Errorf("%s: read only %v", name, tool.ReadOnly())
		}
	}
}

// The packs follow the role and the plan: the market needs
// extensions.manage, AI profiles ai.read or ai.manage and the plan's AI
// agents, a conversation's AI mode also the inbox; support is every
// member's.
func TestNewPacksFollowThePlanAndRole(t *testing.T) {
	c := catalogue(t)
	all := CategoryKeys()
	can := func(tool string, plan entitlements.Plan, scopes []string, perms ...string) bool {
		x, ok := c.Tool(tool)
		if !ok {
			t.Fatalf("no tool %s", tool)
		}
		slices.Sort(perms)
		return x.Allowed(&principal.Principal{Kind: principal.KindUser, Permissions: perms}, &plan, scopes)
	}
	plan := entitlements.Default()
	for tool, perms := range map[string][]string{
		"list_extensions": {"extensions.manage"}, "list_extension_connections": {"extensions.manage"},
		"list_ai_profiles": {"ai.read"}, "get_ai_profile": {"ai.read"}, "update_ai_profile": {"ai.manage"},
		"set_conversation_ai_mode": {"conversations.reply"},
	} {
		if !can(tool, plan, all, perms...) {
			t.Errorf("%s is missing with %v", tool, perms)
		}
		if can(tool, plan, all, "contacts.read") {
			t.Errorf("%s is offered without %v", tool, perms)
		}
	}
	if can("update_ai_profile", plan, all, "ai.read") {
		t.Error("update_ai_profile with ai.read alone")
	}
	for _, tool := range []string{"list_support_tickets", "get_support_ticket", "create_support_ticket", "reply_to_support_ticket"} {
		if !can(tool, plan, all) {
			t.Errorf("%s: every member has their workspace's tickets", tool)
		}
		if can(tool, plan, []string{"insights"}) {
			t.Errorf("%s without the support pack", tool)
		}
	}
	// Installing accepts a privacy declaration that a connected app cannot
	// be made to show: the install tool is the in-panel assistant's only,
	// whose approval card shows it.
	install, _ := c.Tool("install_extension")
	owner := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"extensions.manage"}}
	if install.Allowed(owner, &plan, all) || !install.Usable(owner, &plan) {
		t.Error("install_extension: the assistant's, never a connected app's")
	}
	for _, tool := range c.Tools() {
		if tool.AssistantOnly && tool.Name != "install_extension" && !slices.Contains(questionTools, tool.Name) {
			t.Errorf("%s is the assistant's only", tool.Name)
		}
	}
	// Handing a conversation to the AI answers with the conversation.
	if can("set_conversation_ai_mode", plan, []string{"ai_profiles"}, "conversations.reply") {
		t.Error("set_conversation_ai_mode without the inbox pack")
	}
	// No AI agents in the plan: no AI profile tools, for apps and the
	// assistant alike, even with the pack switched on.
	noAgents := entitlements.Default()
	noAgents.Features[entitlements.AIAgents] = false
	for _, name := range []string{"list_ai_profiles", "get_ai_profile", "update_ai_profile", "set_conversation_ai_mode"} {
		tool, _ := c.Tool(name)
		p := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"ai.manage", "ai.read", "conversations.reply"}}
		if tool.Allowed(p, &noAgents, all) || tool.Usable(p, &noAgents) {
			t.Errorf("%s without AI agents in the plan", name)
		}
	}
	for _, f := range []entitlements.Feature{entitlements.MCPMarket, entitlements.MCPAIProfiles, entitlements.MCPSupport} {
		small := entitlements.Default()
		small.Features[f] = false
		for _, tool := range c.Tools() {
			if tool.category.Feature == f && tool.Allowed(&principal.Principal{Kind: principal.KindUser,
				Permissions: []string{"ai.manage", "ai.read", "conversations.reply", "extensions.manage"}}, &small, all) {
				t.Errorf("%s without %s in the plan", tool.Name, f)
			}
		}
	}
}

// A paid extension is never installed through a tool: the call is refused
// with the Market's link before the installation runs, and the refusal
// says so. A free one installs.
func TestPaidExtensionInstallRefused(t *testing.T) {
	tool, ok := catalogue(t).Tool("install_extension")
	if !ok {
		t.Fatal("no tool install_extension")
	}
	var posts []string
	svc := &Service{}
	svc.SetAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/api/v1/extensions/crm-sync":
			_, _ = w.Write([]byte(`{"data":{"key":"crm-sync","name":"CRM Sync","version":"1.2.0","free":false,"privacy":{"version":3}}}`))
		case r.Method == http.MethodGet && r.URL.Path == "/api/v1/extensions/welcome-pack":
			_, _ = w.Write([]byte(`{"data":{"key":"welcome-pack","name":"Welcome pack","version":"1.0.0","kind":"content","free":true,` +
				`"privacy":{"version":2,"flows":[],"stored":[]}}}`))
		case r.Method == http.MethodGet:
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"error":{"code":"NOT_FOUND","message":"Extension not found"}}`))
		case r.Method == http.MethodPost:
			posts = append(posts, r.URL.Path)
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"data":{"key":"welcome-pack"}}`))
		}
	}))
	args := func(key string) map[string]any {
		return map[string]any{"extensionKey": key, "accept_privacy": true, "privacy_version": 3}
	}
	out := svc.Invoke(t.Context(), tool, args("crm-sync"))
	if !out.IsError || out.Code != "PAID_EXTENSION" || out.Status != 0 || !strings.Contains(out.Text, "/market/crm-sync") {
		t.Errorf("paid: %+v", out)
	}
	if prep := svc.Prepare(t.Context(), tool, args("crm-sync")); prep.Refusal == nil || prep.Refusal.Code != "PAID_EXTENSION" {
		t.Errorf("paid, before approval: %+v", prep)
	}
	if out := svc.Invoke(t.Context(), tool, args("gone")); !out.IsError || out.Code != "NOT_FOUND" || out.Status != 0 {
		t.Errorf("unknown: %+v", out)
	}
	if len(posts) != 0 {
		t.Fatalf("installed: %v", posts)
	}
	// A free one: the approval card gets its privacy declaration, and it
	// installs.
	prep := svc.Prepare(t.Context(), tool, args("welcome-pack"))
	if prep.Refusal != nil || !strings.Contains(string(prep.Extension), `"privacy":{"version":2`) || !strings.Contains(string(prep.Extension), "Welcome pack") ||
		!strings.Contains(string(prep.Extension), `"market_url":"/market/welcome-pack"`) {
		t.Errorf("free, before approval: %+v %s", prep.Refusal, prep.Extension)
	}
	if out := svc.Invoke(t.Context(), tool, args("welcome-pack")); out.IsError || out.Status != http.StatusCreated {
		t.Errorf("free: %+v", out)
	}
	if !slices.Equal(posts, []string{"/api/v1/extensions/welcome-pack/installation"}) {
		t.Errorf("installs: %v", posts)
	}
	// Other tools need no preparation.
	other, _ := catalogue(t).Tool("create_contact")
	if prep := svc.Prepare(t.Context(), other, map[string]any{}); prep.Refusal != nil || prep.Extension != nil {
		t.Errorf("create_contact: %+v", prep)
	}
}

// The consent screen does not call a pack part of the plan when the plan
// opens none of its tools: AI profiles without AI agents in the plan.
func TestConsentPackNotInPlanWithoutItsTools(t *testing.T) {
	s := &Service{o: Options{Catalogue: catalogue(t)}}
	owner := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"ai.manage", "ai.read", "conversations.reply"}}
	inPlan := func(plan entitlements.Plan) bool {
		out, _ := s.categoryInfo(owner, &plan, []string{"ai_profiles", "inbox"})
		for _, c := range out {
			if c.Key == "ai_profiles" {
				return c.InPlan
			}
		}
		t.Fatal("no ai_profiles")
		return false
	}
	if !inPlan(entitlements.Default()) {
		t.Error("ai_profiles not in the full plan")
	}
	noAgents := entitlements.Default()
	noAgents.Features[entitlements.AIAgents] = false
	if inPlan(noAgents) {
		t.Error("ai_profiles in a plan without AI agents")
	}
}

// A built-in extension (Public API, MCP, the packs, the assistant) is
// never installed through a tool, even when the Market would call it free:
// the call is refused with MARKET_ONLY and the Market's link (preflight
// F-07).
func TestPrepareRefusesBuiltin(t *testing.T) {
	tool, ok := catalogue(t).Tool("install_extension")
	if !ok {
		t.Fatal("no tool install_extension")
	}
	var posts []string
	svc := &Service{}
	svc.SetAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet && r.URL.Path == "/api/v1/extensions/mcp-contacts" {
			_, _ = w.Write([]byte(`{"data":{"key":"mcp-contacts","name":"Contacts pack","version":"1.0.0","free":true,"privacy":{"version":1}}}`))
			return
		}
		posts = append(posts, r.Method+" "+r.URL.Path)
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"data":{"key":"mcp-contacts"}}`))
	}))
	args := map[string]any{"extensionKey": "mcp-contacts", "accept_privacy": true, "privacy_version": 1}
	prep := svc.Prepare(t.Context(), tool, args)
	if prep.Refusal == nil || prep.Refusal.Code != "MARKET_ONLY" || prep.Refusal.Status != 0 ||
		!strings.Contains(prep.Refusal.Text, "/market/mcp-contacts") || prep.Extension != nil {
		t.Fatalf("before approval: %+v", prep)
	}
	if out := svc.Invoke(t.Context(), tool, args); !out.IsError || out.Code != "MARKET_ONLY" {
		t.Fatalf("invoke: %+v", out)
	}
	if len(posts) != 0 {
		t.Fatalf("installed: %v", posts)
	}
}
