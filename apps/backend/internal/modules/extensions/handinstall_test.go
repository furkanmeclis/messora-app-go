package extensions

import (
	"bytes"
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// Owner's answer O-1.2 (2026-12-22): the assistant does not see a content
// pack whose requirements are not all active, so it neither suggests nor
// installs it. Other kinds, and plans without the extension system, are
// left as they are.
func TestAssistantSkips(t *testing.T) {
	plan := entitlements.Default()
	if assistantSkips(plan, "content", []string{"webhooks"}) {
		t.Error("a plan without the extension system hides a pack")
	}
	plan.Extensions = map[string]entitlements.ExtState{"webhooks": entitlements.ExtActive, "ai-agents": entitlements.ExtPaused}
	for _, c := range []struct {
		kind     string
		requires []string
		skip     bool
	}{
		{"content", nil, false},
		{"content", []string{"webhooks"}, false},
		{"content", []string{"webhooks", "ai-agents"}, true},
		{"content", []string{"public-api"}, true},
		{"integration", []string{"public-api"}, false},
	} {
		if got := assistantSkips(plan, c.kind, c.requires); got != c.skip {
			t.Errorf("%+v: %v", c, got)
		}
	}
}

// handReport is a report of two workspaces: one whose items come in the
// report's order (packs before mcp), one that could not be read, one
// with nothing to install.
func handReport() (Report, uuid.UUID, uuid.UUID) {
	a, b := uuid.New(), uuid.New()
	rep := Report{Tenants: []TenantReport{
		{TenantID: a, Slug: "a-co", Extensions: true, Install: []HandInstall{
			{Extension: "ai-assistant", Offer: entitlements.OfferIncluded, Because: []string{BecausePlanFeature}},
			{Extension: "mcp-contacts", Offer: entitlements.OfferOwned, Because: []string{BecauseMCPGrants}},
			{Extension: "mcp-inbox", Offer: entitlements.OfferIncluded, Because: []string{BecausePlanFeature}},
			{Extension: "mcp", Offer: entitlements.OfferIncluded, Because: []string{BecauseRequiredBy + "mcp-contacts"}},
			{Extension: "webhooks", Offer: entitlements.OfferHidden, Because: []string{BecauseHTTPFlows}},
			{Extension: "public-api", Offer: entitlements.OfferPurchasable, Because: []string{BecauseAPIKeys}},
			{Extension: "ai-agents", Offer: entitlements.OfferIncluded, Because: []string{BecauseAIFlows}},
		}},
		{TenantID: b, Slug: "b-co", Extensions: true, Error: "read the plan: boom"},
		{TenantID: uuid.New(), Slug: "c-co", Extensions: true},
	}}
	rep.requires = map[string][]string{"ai-assistant": {"mcp"}, "mcp-contacts": {"mcp"}, "mcp-inbox": {"mcp"}, "hooks-pack": {"webhooks"}}
	return rep, a, b
}

func outcomes(steps []HandInstallStep) []string {
	var out []string
	for _, s := range steps {
		out = append(out, s.Extension+"="+s.Outcome)
	}
	return out
}

// Owner's answer O-2: the plan installs what the plan offers (included,
// owned) with each extension after what it requires, and leaves
// purchasable and hidden ones to the owner. A workspace that could not be
// read is a failure.
func TestHandInstallPlan(t *testing.T) {
	rep, a, b := handReport()
	run := rep.InstallPlan(t.Context(), nil)
	if !run.DryRun {
		t.Fatal("a plan is a dry run")
	}
	want := []string{"mcp=install", "ai-assistant=install", "mcp-contacts=install", "mcp-inbox=install", "webhooks=needs_owner",
		"public-api=needs_owner", "ai-agents=install", "=failed"}
	if got := outcomes(run.Steps); !slices.Equal(got, want) {
		t.Fatalf("plan:\n got %v\nwant %v", got, want)
	}
	if run.Steps[0].TenantID != a || run.Steps[len(run.Steps)-1].TenantID != b || !strings.Contains(run.Steps[len(run.Steps)-1].Note, "boom") {
		t.Fatalf("steps: %+v", run.Steps)
	}
	if run.Failed() != 1 {
		t.Fatalf("failed: %d", run.Failed())
	}
	// What requires an item the owner must buy waits for the owner too.
	rep.Tenants[0].Install[3].Offer = entitlements.OfferPurchasable
	want = []string{"mcp=needs_owner", "ai-assistant=needs_owner", "mcp-contacts=needs_owner", "mcp-inbox=needs_owner",
		"webhooks=needs_owner", "public-api=needs_owner", "ai-agents=install", "=failed"}
	run = rep.InstallPlan(t.Context(), nil)
	if got := outcomes(run.Steps); !slices.Equal(got, want) {
		t.Fatalf("blocked:\n got %v\nwant %v", got, want)
	}
	if !strings.Contains(run.Steps[2].Note, "mcp") {
		t.Fatalf("blocked note: %+v", run.Steps[2])
	}
	var text bytes.Buffer
	if err := run.WriteText(&text); err != nil {
		t.Fatal(err)
	}
	for _, w := range []string{"dry run", "--yes", "needs the owner", "a-co", "could not be read"} {
		if !strings.Contains(text.String(), w) {
			t.Errorf("text lacks %q:\n%s", w, text.String())
		}
	}
}

// Running the plan installs in order through install, records each new
// installation, counts one already there as done and fails what an
// earlier failure blocks. Any failure is counted.
func TestRunHandInstalls(t *testing.T) {
	rep, a, _ := handReport()
	rep.Tenants = rep.Tenants[:1]
	var calls, recorded []string
	install := func(_ context.Context, tid uuid.UUID, key string) (bool, error) {
		if tid != a {
			t.Errorf("tenant %s", tid)
		}
		calls = append(calls, key)
		switch key {
		case "mcp-inbox":
			return false, nil
		case "ai-agents":
			return false, errors.New("lock timeout")
		}
		return true, nil
	}
	record := func(_ context.Context, e HandAuditEntry) error {
		recorded = append(recorded, e.Changes["extension"].(string))
		if e.Action != "extension.install" || e.TenantID != a || e.Changes["source"] != HandInstallSource ||
			e.Changes["operator"] != "ops@host" || e.Changes["offer"] == "" || len(e.Changes["because"].([]string)) == 0 {
			t.Errorf("audit entry: %+v", e)
		}
		return nil
	}
	run := RunHandInstalls(t.Context(), rep.InstallPlan(t.Context(), nil), "ops@host", install, record)
	if run.DryRun {
		t.Fatal("still a dry run")
	}
	if !slices.Equal(calls, []string{"mcp", "ai-assistant", "mcp-contacts", "mcp-inbox", "ai-agents"}) {
		t.Fatalf("installs: %v", calls)
	}
	if !slices.Equal(recorded, []string{"mcp", "ai-assistant", "mcp-contacts"}) {
		t.Fatalf("audited: %v", recorded)
	}
	want := []string{"mcp=installed", "ai-assistant=installed", "mcp-contacts=installed", "mcp-inbox=already_installed",
		"webhooks=needs_owner", "public-api=needs_owner", "ai-agents=failed"}
	if got := outcomes(run.Steps); !slices.Equal(got, want) {
		t.Fatalf("run:\n got %v\nwant %v", got, want)
	}
	if run.Failed() != 1 || !strings.Contains(run.Steps[6].Note, "lock timeout") {
		t.Fatalf("failed: %d %+v", run.Failed(), run.Steps[6])
	}
	// A failed requirement fails what requires it, without trying it.
	calls, recorded = nil, nil
	install = func(_ context.Context, _ uuid.UUID, key string) (bool, error) {
		calls = append(calls, key)
		if key == "mcp" {
			return false, errors.New("not in the Market")
		}
		return true, nil
	}
	run = RunHandInstalls(t.Context(), rep.InstallPlan(t.Context(), nil), "ops@host", install, func(context.Context, HandAuditEntry) error { return nil })
	if !slices.Equal(calls, []string{"mcp", "ai-agents"}) {
		t.Fatalf("installs after mcp failed: %v", calls)
	}
	want = []string{"mcp=failed", "ai-assistant=failed", "mcp-contacts=failed", "mcp-inbox=failed", "webhooks=needs_owner",
		"public-api=needs_owner", "ai-agents=installed"}
	if got := outcomes(run.Steps); !slices.Equal(got, want) {
		t.Fatalf("blocked run:\n got %v\nwant %v", got, want)
	}
	if run.Failed() != 4 || !strings.Contains(run.Steps[1].Note, "mcp") {
		t.Fatalf("failed: %d %+v", run.Failed(), run.Steps)
	}
	// A failed audit entry is a failure, but the extension is installed:
	// what requires it still installs, and the entry is printed whole so it
	// can be written by hand.
	calls = nil
	install = func(_ context.Context, _ uuid.UUID, key string) (bool, error) {
		calls = append(calls, key)
		return true, nil
	}
	run = RunHandInstalls(t.Context(), rep.InstallPlan(t.Context(), nil), "ops@host", install, func(_ context.Context, e HandAuditEntry) error {
		if e.Changes["extension"] == "mcp" {
			return errors.New("audit down")
		}
		return nil
	})
	if !slices.Equal(calls, []string{"mcp", "ai-assistant", "mcp-contacts", "mcp-inbox", "ai-agents"}) {
		t.Fatalf("installs after mcp's audit failed: %v", calls)
	}
	want = []string{"mcp=installed", "ai-assistant=installed", "mcp-contacts=installed", "mcp-inbox=installed", "webhooks=needs_owner",
		"public-api=needs_owner", "ai-agents=installed"}
	if got := outcomes(run.Steps); !slices.Equal(got, want) {
		t.Fatalf("audit failed run:\n got %v\nwant %v", got, want)
	}
	m := run.Steps[0]
	if run.Failed() != 1 || !m.AuditFailed || !strings.Contains(m.Note, "audit down") || !strings.Contains(m.Note, `"source":"extensions-report"`) ||
		!strings.Contains(m.Note, `"tenant_id":"`+a.String()+`"`) || !strings.Contains(m.Note, `"operator":"ops@host"`) {
		t.Fatalf("audit failed step: %d %+v", run.Failed(), m)
	}
	var text bytes.Buffer
	if err := run.WriteText(&text); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(text.String(), "dry run") || !strings.Contains(text.String(), "1 failed") || !strings.Contains(text.String(), "audit down") {
		t.Fatalf("text:\n%s", text.String())
	}
}

// Final review I-2: the dry run reads the platform switches the same way
// the install does (InstallIncluded → gate.shows → flagsOn). While a
// switch is off the built-ins it hides, and what requires them, are
// planned as needing the switch: not installed, not a failure.
func TestHandInstallPlanSwitches(t *testing.T) {
	rep, _, _ := handReport()
	// ai-agents requiring mcp is made up here, to test a dependent
	// without a switch of its own.
	rep.requires["ai-agents"] = []string{"mcp"}
	switches := map[string]bool{}
	flag := func(_ context.Context, key string) bool { return switches[key] }

	run := rep.InstallPlan(t.Context(), flag)
	want := []string{"mcp=needs_platform_switch", "ai-assistant=needs_platform_switch", "mcp-contacts=needs_platform_switch",
		"mcp-inbox=needs_platform_switch", "webhooks=needs_owner", "public-api=needs_owner", "ai-agents=needs_platform_switch", "=failed"}
	if got := outcomes(run.Steps); !slices.Equal(got, want) {
		t.Fatalf("switches off:\n got %v\nwant %v", got, want)
	}
	if run.Failed() != 1 {
		t.Fatalf("a missing switch counted as a failure: %d", run.Failed())
	}
	for _, s := range run.Steps[:4] {
		if s.Switch != "mcp_server" || !strings.Contains(s.Note, "mcp_server") {
			t.Fatalf("step %+v", s)
		}
	}
	if s := run.Steps[6]; s.Switch != "mcp_server" || !strings.Contains(s.Note, "needs mcp first") {
		t.Fatalf("dependent: %+v", s)
	}
	var text bytes.Buffer
	if err := run.WriteText(&text); err != nil {
		t.Fatal(err)
	}
	for _, w := range []string{"needs a platform switch", "2 need the owner", "0 to install", "5 need a platform switch",
		"mcp_server is off", "Feature flags"} {
		if !strings.Contains(text.String(), w) {
			t.Errorf("text lacks %q:\n%s", w, text.String())
		}
	}
	if strings.Contains(text.String(), "ai_assistant is off") {
		t.Errorf("names a switch no step needs:\n%s", text.String())
	}
	// Nothing to install is tried, and nothing fails but the unreadable
	// workspace.
	done := RunHandInstalls(t.Context(), run, "ops@host", func(_ context.Context, _ uuid.UUID, key string) (bool, error) {
		t.Errorf("installed %s", key)
		return true, nil
	}, func(context.Context, HandAuditEntry) error { return nil })
	if done.Failed() != 1 {
		t.Fatalf("run failed: %d", done.Failed())
	}

	// The switch wins over the offer: a purchase would not help.
	rep.Tenants[0].Install[3].Offer = entitlements.OfferPurchasable
	if s := rep.InstallPlan(t.Context(), flag).Steps[0]; s.Extension != "mcp" || s.Outcome != HandNeedsSwitch {
		t.Fatalf("purchasable mcp with the switch off: %+v", s)
	}
	rep.Tenants[0].Install[3].Offer = entitlements.OfferIncluded

	// mcp_server on, ai_assistant off: only the assistant waits.
	switches["mcp_server"] = true
	run = rep.InstallPlan(t.Context(), flag)
	want = []string{"mcp=install", "ai-assistant=needs_platform_switch", "mcp-contacts=install", "mcp-inbox=install",
		"webhooks=needs_owner", "public-api=needs_owner", "ai-agents=install", "=failed"}
	if got := outcomes(run.Steps); !slices.Equal(got, want) {
		t.Fatalf("ai_assistant off:\n got %v\nwant %v", got, want)
	}
	if s := run.Steps[1]; s.Switch != "ai_assistant" {
		t.Fatalf("assistant: %+v", s)
	}
	text.Reset()
	if err := run.WriteText(&text); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(text.String(), "ai_assistant is off") || strings.Contains(text.String(), "mcp_server is off") {
		t.Errorf("hint:\n%s", text.String())
	}
	// Both on: the plan is the one without a switch reader.
	switches["ai_assistant"] = true
	if got, all := outcomes(rep.InstallPlan(t.Context(), flag).Steps), outcomes(rep.InstallPlan(t.Context(), nil).Steps); !slices.Equal(got, all) {
		t.Fatalf("switches on:\n got %v\nwant %v", got, all)
	}
}
