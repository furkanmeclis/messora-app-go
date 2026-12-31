package mcp

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The assistant and MCP apps never install a built-in or an integration,
// and never uninstall, buy, try or cancel anything: no tool calls an
// operation that writes extension rights, proformas or the plan, and the
// only installing tool refuses everything but a ready content pack (the
// owner's rule, Stage 4). A content pack waits for the member's approval
// (it is not read only) and for every extension it requires to be active.
func TestAssistantCannotInstall(t *testing.T) {
	c := catalogue(t)
	// Operations that write extension_installations' state,
	// tenant_extension_rights or proformas, or the plan.
	writesRights := []string{"uninstallExtension", "purchaseExtension", "startExtensionTrial", "cancelExtensionSubscription",
		"resumeExtensionSubscription", "restoreExtensionItems", "grantPlatformTenantExtensionRight", "revokePlatformTenantExtensionRight",
		"updatePlatformPlanExtensions", "updatePlatformExtension", "setPlatformExtensionVersionState"}
	installers := 0
	for _, tool := range c.Tools() {
		if slices.Contains(writesRights, tool.Op) {
			t.Errorf("%s calls %s", tool.Name, tool.Op)
		}
		op := strings.ToLower(tool.Op)
		if tool.Op == "cancelCampaign" || tool.Op == "cancelApprovalRequest" {
			op = "" // a campaign's or a request's end, not a subscription's
		}
		for _, w := range []string{"purchase", "trial", "cancel", "proforma", "uninstall", "checkout", "subscription", "right"} {
			if strings.Contains(op, w) {
				t.Errorf("%s calls %s", tool.Name, tool.Op)
			}
		}
		if strings.HasPrefix(tool.Path, "/billing") || strings.HasPrefix(tool.Path, "/platform/") {
			t.Errorf("%s calls %s %s", tool.Name, tool.Method, tool.Path)
		}
		if tool.Op == "installExtension" {
			installers++
			if !tool.FreeOnly || !tool.AssistantOnly || tool.ReadOnly() {
				t.Errorf("%s installs without the checks or the approval: %+v", tool.Name, tool.toolDef)
			}
		}
	}
	if installers != 1 {
		t.Fatalf("%d installing tools", installers)
	}
	install, _ := c.Tool("install_extension")

	tid := uuid.New()
	plan := entitlements.Default()
	plan.Extensions = map[string]entitlements.ExtState{"mcp": entitlements.ExtActive, "ai-assistant": entitlements.ExtActive}
	var posts []string
	svc := &Service{o: Options{Plans: entitlements.ProviderFunc(func(context.Context, uuid.UUID) (entitlements.Plan, error) { return plan, nil })}}
	svc.SetAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			posts = append(posts, r.URL.Path)
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"data":{}}`))
			return
		}
		key := strings.TrimPrefix(r.URL.Path, "/api/v1/extensions/")
		kind, requires := "content", `[]`
		switch key {
		case "woocommerce":
			kind = "integration"
		case "mcp-contacts", "webhooks":
			kind = "addon"
		case "automation-ai-reply":
			requires = `["ai-agents"]`
		}
		_, _ = w.Write([]byte(`{"data":{"key":"` + key + `","name":"` + key + `","version":"1.0.0","kind":"` + kind + `","free":true,` +
			`"privacy":{"version":1},"offer":{"state":"included","requires":` + requires + `}}}`))
	}))
	member := &principal.Principal{Kind: principal.KindUser, ID: uuid.New(), Permissions: []string{"extensions.manage"},
		Assistant: &principal.Assistant{ThreadID: uuid.New()}}
	ctx := principal.With(tenant.WithID(t.Context(), tid), member)
	args := func(key string) map[string]any {
		return map[string]any{"extensionKey": key, "accept_privacy": true, "privacy_version": 1}
	}
	for key, code := range map[string]string{
		"webhooks": "MARKET_ONLY", "mcp-contacts": "MARKET_ONLY", "woocommerce": "MARKET_ONLY",
		// ai-agents is not installed: the ready AI reply waits for it.
		"automation-ai-reply": CodeRequiresInactive,
	} {
		if prep := svc.Prepare(ctx, install, args(key)); prep.Refusal == nil || prep.Refusal.Code != code || prep.Extension != nil {
			t.Errorf("%s: %+v", key, prep)
		}
		if out := svc.Invoke(ctx, install, args(key)); !out.IsError || out.Code != code {
			t.Errorf("%s invoked: %+v", key, out)
		}
	}
	if len(posts) != 0 {
		t.Fatalf("installed: %v", posts)
	}
	// With ai-agents active the pack is offered on an approval card.
	plan.Extensions["ai-agents"] = entitlements.ExtActive
	if prep := svc.Prepare(ctx, install, args("automation-ai-reply")); prep.Refusal != nil || len(prep.Extension) == 0 {
		t.Fatalf("ready pack: %+v", prep)
	}
}

// The Market tools come with the mcp extension alone (the always-included
// market pack): no tool pack is needed. They follow the role
// (extensions.manage), and only update_extension_settings changes
// anything, so the assistant asks before it.
func TestMarketToolsNeedOnlyMCP(t *testing.T) {
	c := catalogue(t)
	plan := entitlements.Default()
	plan.Extensions = map[string]entitlements.ExtState{"mcp": entitlements.ExtActive, "ai-assistant": entitlements.ExtActive}
	for _, f := range entitlements.MCPPacks {
		if ext := entitlements.ExtensionOf[f]; ext != "" && ext != "mcp" && plan.Has(f) {
			t.Fatalf("the plan has the pack %s", f)
		}
	}
	admin := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"extensions.manage"}}
	agent := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"contacts.read"}}
	for name, reads := range map[string]bool{"list_extension_states": true, "suggest_extension": true,
		"get_extension_settings": true, "update_extension_settings": false} {
		tool, ok := c.Tool(name)
		if !ok {
			t.Errorf("no tool %s", name)
			continue
		}
		if tool.Category != "market" || tool.ReadOnly() != reads || tool.AssistantOnly || tool.FreeOnly {
			t.Errorf("%s: pack %s, read only %v", name, tool.Category, tool.ReadOnly())
		}
		if !tool.Usable(admin, &plan) || !tool.Allowed(admin, &plan, []string{"market"}) {
			t.Errorf("%s needs more than mcp", name)
		}
		if tool.Usable(agent, &plan) {
			t.Errorf("%s without extensions.manage", name)
		}
	}
	off := plan
	off.Extensions = map[string]entitlements.ExtState{"mcp": entitlements.ExtPaused}
	if tool, _ := c.Tool("suggest_extension"); tool.Usable(admin, &off) {
		t.Error("suggest_extension with mcp paused")
	}
}
