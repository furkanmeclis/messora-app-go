package mcp

import (
	"net/http"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The tools since level 2 follow the role, the plan and the extension, and a
// connected app's packs, one by one.
func TestAddedToolsFollowRolePlanAndPack(t *testing.T) {
	c := catalogue(t)
	all := CategoryKeys()
	for _, tool := range c.Tools() {
		if tool.Level < 2 {
			continue
		}
		alts := tool.Permissions()
		who := func(perms []string) *principal.Principal {
			p := slices.Clone(perms)
			slices.Sort(p)
			return &principal.Principal{Kind: principal.KindUser, Permissions: p}
		}
		p, plan := who(alts[0]), entitlements.Default()
		if !tool.Usable(p, &plan) || tool.Allowed(p, &plan, all) == tool.AssistantOnly {
			t.Errorf("%s is missing with %v", tool.Name, alts[0])
		}
		if len(alts[0]) > 0 && tool.Usable(who([]string{"nothing.read"}), &plan) {
			t.Errorf("%s without its permission", tool.Name)
		}
		for _, need := range append([]string{tool.Category}, tool.AlsoNeeds...) {
			if tool.Allowed(p, &plan, slices.DeleteFunc(slices.Clone(all), func(k string) bool { return k == need })) {
				t.Errorf("%s without the pack %s", tool.Name, need)
			}
		}
		without := entitlements.Default()
		if ext := tool.category.Extension; ext != "" {
			without.Extensions = map[string]entitlements.ExtState{ext: entitlements.ExtPaused}
		} else {
			without.Features[tool.category.Feature] = false
		}
		if tool.Usable(p, &without) || tool.Allowed(p, &without, all) {
			t.Errorf("%s without its pack in the plan", tool.Name)
		}
	}
}

// secretish names fields that may hold a credential, a person's address or
// where they are.
var secretish = regexp.MustCompile(`(?i)secret|password|credential|token|webhook_url|^ip$|user_agent|(^|_)e?mail$`)

// harmlessNames hold no secret wherever they stand: token counts, dates, flags,
// the last four characters a member tells a secret by, a flow's own marker.
// Contacts' addresses are the contacts pack's data; support tickets and data
// requests empty the members' addresses themselves for an AI client
// (TestTicketsForAIClients, TestMCPPartnerReferralAndPrivacyReads).
var harmlessNames = []string{"cached_tokens", "input_tokens", "output_tokens", "with_email", "flow_token", "token_expires_at", "token_warning",
	"previous_secret_expires_at", "secret_last4", "app_secret_configured", "password_available"}

// harmless are such names that hold no value: "configured" flags, a
// token's health, a switch per notification channel.
var harmless = map[string][]string{
	"get_iys_settings":                {"secret"}, // whether a form field is write-only
	"list_whatsapp_accounts":          {"token"},
	"check_whatsapp_account":          {"token"},
	"list_data_requests":              {"email"},
	"get_data_request":                {"email"},
	"update_notification_defaults":    {"email"},
	"update_notification_preferences": {"email"},
	"get_notification_preferences":    {"email"},
	"get_notification_defaults":       {"email"},
}

// No tool's answer holds a secret or a member's address:
// such a field is hidden, or known to hold none.
func TestAnswersHoldNoSecrets(t *testing.T) {
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	for _, tool := range catalogue(t).Tools() {
		responses := spec.Paths.Find(tool.Path).GetOperation(tool.Method).Responses
		ok := responses.Value("200")
		if ok == nil {
			ok = responses.Value("201")
		}
		if ok == nil || ok.Value.Content.Get("application/json") == nil {
			if tool.Method == http.MethodGet {
				t.Errorf("%s: no JSON answer", tool.Name)
			}
			continue
		}
		seen := map[*openapi3.Schema]bool{}
		var walk func(ref *openapi3.SchemaRef, path string)
		walk = func(ref *openapi3.SchemaRef, path string) {
			if ref == nil || ref.Value == nil || seen[ref.Value] {
				return
			}
			seen[ref.Value] = true
			for name, p := range ref.Value.Properties {
				if slices.Contains(tool.Hide, name) {
					continue
				}
				if name == "email" && slices.Contains([]string{"contacts", "support"}, tool.Category) {
					continue
				}
				if secretish.MatchString(name) && !slices.Contains(harmlessNames, name) && !slices.Contains(harmless[tool.Name], name) {
					t.Errorf("%s answers %s.%s: hide it, or say in harmless why it may be read", tool.Name, path, name)
				}
				walk(p, path+"."+name)
			}
			walk(ref.Value.Items, path+"[]")
			for _, parts := range []openapi3.SchemaRefs{ref.Value.AllOf, ref.Value.OneOf, ref.Value.AnyOf} {
				for _, p := range parts {
					walk(p, path)
				}
			}
		}
		walk(ok.Value.Content.Get("application/json").Schema, "")
	}
}

func TestHiddenFields(t *testing.T) {
	tool, _ := catalogue(t).Tool("list_members")
	svc := &Service{}
	svc.SetAPI(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"data":[{"name":"Ayşe","email":"a@example.com","id":12345678901234567890,"role":{"key":"owner","email":"b@example.com"}}]}`))
	}))
	out := svc.Invoke(t.Context(), tool, map[string]any{})
	if out.IsError || strings.Contains(out.Text, "example.com") || !strings.Contains(out.Text, "Ayşe") || !strings.Contains(out.Text, "12345678901234567890") {
		t.Errorf("%s", out.Text)
	}
	if got := string(without([]byte(`broken`), []string{"x"})); got != "null" {
		t.Errorf("an unreadable answer: %s", got)
	}
}
