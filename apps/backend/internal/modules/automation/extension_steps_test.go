package automation

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// countingDoer answers 200 and counts the requests it was given.
type countingDoer struct{ calls int }

func (d *countingDoer) Do(*http.Request) (*safehttp.Response, error) {
	d.calls++
	return &safehttp.Response{StatusCode: http.StatusOK}, nil
}

// planWith is a catalogue plan (with the extension system) where the
// listed extensions have these states; nil states = no extension system.
func planWith(states map[string]entitlements.ExtState) entitlements.Provider {
	return entitlements.Static(entitlements.Plan{Key: "starter", Features: map[entitlements.Feature]bool{}, Extensions: states})
}

func tenantCtx() context.Context { return tenant.WithID(context.Background(), uuid.New()) }

// extensionStepError checks a step refused because extension key is not
// active in state st: code extension_not_active, not retried, the key and
// the state in the step's detail.
func extensionStepError(t *testing.T, res stepResult, key string, st entitlements.ExtState) {
	t.Helper()
	var se *StepError
	if !errors.As(res.err, &se) {
		t.Fatalf("want a StepError, got %+v", res)
	}
	if se.Code != CodeExtensionNotActive || se.Retryable {
		t.Fatalf("step error: %+v", se)
	}
	if !strings.Contains(se.Message, key) {
		t.Fatalf("message does not name %s: %q", key, se.Message)
	}
	if res.detail["extension"] != key || res.detail["state"] != string(st) {
		t.Fatalf("detail: %v", res.detail)
	}
}

// An HTTP request step needs the webhooks extension (preflight F-17):
// without it the step fails with extension_not_active and sends nothing.
func TestHTTPStepWithoutWebhooks(t *testing.T) {
	st := &Step{Type: "http_request", URL: "https://crm.example.com/hook"}
	for _, state := range []entitlements.ExtState{entitlements.ExtNotInstalled, entitlements.ExtNotEntitled, entitlements.ExtPaused} {
		d := &countingDoer{}
		s := &Service{http: d, plans: planWith(map[string]entitlements.ExtState{"webhooks": state})}
		if state == entitlements.ExtNotInstalled {
			// Not installed: the key is absent from the states.
			s.plans = planWith(map[string]entitlements.ExtState{"ai-agents": entitlements.ExtActive})
		}
		res := s.external(tenantCtx(), st, runCtx{})
		extensionStepError(t, res, "webhooks", state)
		if d.calls != 0 {
			t.Fatalf("%s: the request was sent", state)
		}
	}
	// Active: the request goes out.
	d := &countingDoer{}
	s := &Service{http: d, plans: planWith(map[string]entitlements.ExtState{"webhooks": entitlements.ExtActive})}
	if res := s.external(tenantCtx(), st, runCtx{}); res.err != nil || res.outcome != "ok" || d.calls != 1 {
		t.Fatalf("active webhooks: %+v (calls %d)", res, d.calls)
	}
	// Without the extension system (self-host, the default plan) nothing
	// changes: HTTP steps never needed a plan feature.
	d = &countingDoer{}
	s = &Service{http: d, plans: planWith(nil)}
	if res := s.external(tenantCtx(), st, runCtx{}); res.err != nil || d.calls != 1 {
		t.Fatalf("no extension system: %+v (calls %d)", res, d.calls)
	}
	// A plan that cannot be read fails the step with a retryable error,
	// never a refusal.
	s = &Service{http: &countingDoer{}, plans: entitlements.ProviderFunc(func(context.Context, uuid.UUID) (entitlements.Plan, error) {
		return entitlements.Plan{}, entitlements.ErrPlanUnavailable
	})}
	res := s.external(tenantCtx(), st, runCtx{})
	var se *StepError
	if res.err == nil || (errors.As(res.err, &se) && !se.Retryable) {
		t.Fatalf("unreadable plan: %+v", res)
	}
}

// AI steps need the ai-agents extension: without it they fail with
// extension_not_active before the AI is asked; ai_not_in_plan stays for
// plans without the extension system.
func TestAIStepWithoutAIAgents(t *testing.T) {
	for _, typ := range AISteps {
		s := &Service{plans: planWith(map[string]entitlements.ExtState{"webhooks": entitlements.ExtActive})}
		extensionStepError(t, s.external(tenantCtx(), &Step{Type: typ}, runCtx{}), "ai-agents", entitlements.ExtNotInstalled)
	}
	s := &Service{plans: planWith(map[string]entitlements.ExtState{"ai-agents": entitlements.ExtRequiresInactive})}
	extensionStepError(t, s.external(tenantCtx(), &Step{Type: "ai_detect_intent"}, runCtx{}), "ai-agents", entitlements.ExtRequiresInactive)

	// Active, or no extension system: the step goes on to the AI checks
	// (here: no AI service, ai_not_configured).
	for _, p := range []entitlements.Provider{planWith(map[string]entitlements.ExtState{"ai-agents": entitlements.ExtActive}), planWith(nil)} {
		s := &Service{plans: p}
		var se *StepError
		if res := s.external(tenantCtx(), &Step{Type: "ai_detect_intent"}, runCtx{}); !errors.As(res.err, &se) || se.Code != CodeAINotConfigured {
			t.Fatalf("passes the gate: %+v", res)
		}
	}

	// The AI service's own refusal of an inactive extension (the state
	// changed between the gate and the call) reads the same.
	refusal := entitlements.ErrExtension("ai-agents", entitlements.ExtPaused, entitlements.AIAgents)
	e := aiFailure(ai.NotInPlan("AI agents are not active", refusal))
	if e.Code != CodeExtensionNotActive || e.Retryable || !strings.Contains(e.Message, "ai-agents") {
		t.Fatalf("ai service refusal: %+v", e)
	}
	// A plan without AI (no extension system) keeps ai_not_in_plan.
	if e := aiFailure(ai.NotInPlan("no AI", entitlements.ErrFeature(entitlements.AIAgents))); e.Code != CodeAINotInPlan {
		t.Fatalf("plan refusal: %+v", e)
	}
}

// Handing a conversation to the AI needs ai-agents too (review I-1): the
// step fails before the conversation is touched; handing to a person or
// writing a note does not need it.
func TestHandoffToAIWithoutAIAgents(t *testing.T) {
	s := &Service{plans: planWith(map[string]entitlements.ExtState{"webhooks": entitlements.ExtActive})}
	extensionStepError(t, s.inboxStep(tenantCtx(), nil, nil, &Step{Type: "handoff_to_ai"}, runCtx{}, nil), "ai-agents", entitlements.ExtNotInstalled)
	s = &Service{plans: planWith(map[string]entitlements.ExtState{"ai-agents": entitlements.ExtPaused})}
	extensionStepError(t, s.inboxStep(tenantCtx(), nil, nil, &Step{Type: "handoff_to_ai"}, runCtx{}, nil), "ai-agents", entitlements.ExtPaused)
	// Not gated: the inbox is missing here, so they are skipped.
	for _, typ := range []string{"handoff_to_human", "add_internal_note"} {
		if res := s.inboxStep(tenantCtx(), nil, nil, &Step{Type: typ}, runCtx{}, nil); res.err != nil || res.outcome != "skipped" {
			t.Fatalf("%s: %+v", typ, res)
		}
	}
	// Active, or no extension system: passes the gate.
	for _, p := range []entitlements.Provider{planWith(map[string]entitlements.ExtState{"ai-agents": entitlements.ExtActive}), planWith(nil)} {
		s := &Service{plans: p}
		if res := s.inboxStep(tenantCtx(), nil, nil, &Step{Type: "handoff_to_ai"}, runCtx{}, nil); res.err != nil || res.outcome != "skipped" {
			t.Fatalf("passes the gate: %+v", res)
		}
	}
}
