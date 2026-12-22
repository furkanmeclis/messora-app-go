package ai

import (
	"errors"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// A call refused by the plan keeps the plan's refusal: the API answers
// EXTENSION_NOT_ACTIVE for an inactive ai-agents extension and
// FEATURE_NOT_IN_PLAN for a plan without the extension system.
func TestNotInPlanKeepsThePlanRefusal(t *testing.T) {
	plan := entitlements.Default()
	plan.Extensions = map[string]entitlements.ExtState{}
	e := NotInPlan("AI is not included in the workspace's plan", plan.Require(entitlements.AIAgents))
	if !errors.Is(e, ErrNotInPlan) || KindOf(e) != KindNotInPlan {
		t.Fatalf("kind: %v", e)
	}
	if !ExtensionInactive(e) {
		t.Fatal("not reported as an inactive extension")
	}
	if got := apiError(e); got.Code != entitlements.CodeExtensionNotActive || len(got.Details) != 3 ||
		got.Details[0].Code != "ai_agents" || got.Details[1].Code != "ai-agents" || got.Details[2].Code != "not_installed" {
		t.Fatalf("api: %+v", got)
	}
	old := entitlements.Default()
	old.Features[entitlements.AIAgents] = false
	e = NotInPlan("AI is not included in the workspace's plan", old.Require(entitlements.AIAgents))
	if ExtensionInactive(e) {
		t.Fatal("a plan without extensions reported as an inactive extension")
	}
	if got := apiError(e); got.Code != entitlements.CodeFeatureNotInPlan {
		t.Fatalf("api: %+v", got)
	}
	if got := apiError(ErrNotInPlan); got.Code != entitlements.CodeFeatureNotInPlan {
		t.Fatalf("bare: %+v", got)
	}
	if ExtensionInactive(errors.New("other")) || ExtensionInactive(nil) {
		t.Fatal("other errors")
	}
}
