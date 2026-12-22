package conversations

import (
	"errors"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// An AI turn refused because the ai-agents extension is not active hands
// the conversation to a person with extension_inactive (the privacy texts
// promise it); credits and other failures keep their reasons, and a plan
// without the extension system keeps ai_error.
func TestAIFailureReason(t *testing.T) {
	ext := entitlements.Default()
	ext.Extensions = map[string]entitlements.ExtState{"ai-agents": entitlements.ExtPaused}
	old := entitlements.Default()
	old.Features[entitlements.AIAgents] = false
	for _, c := range []struct {
		name string
		err  error
		want Reason
	}{
		{"extension paused", ai.NotInPlan("no AI", ext.Require(entitlements.AIAgents)), ReasonExtensionInactive},
		{"plan without extensions", ai.NotInPlan("no AI", old.Require(entitlements.AIAgents)), ReasonAIError},
		{"credits", ai.ErrCreditsExhausted, ReasonAICredits},
		{"provider", &ai.Error{Kind: ai.KindQuotaExceeded}, ReasonAIError},
		{"other", errors.New("boom"), ReasonAIError},
	} {
		if got := aiFailureReason(c.err); got != c.want {
			t.Errorf("%s: %s, want %s", c.name, got, c.want)
		}
	}
	for _, l := range []ai.Language{ai.LangTR, ai.LangEN} {
		if s := FallbackSummary(nil, ReasonExtensionInactive, "", l); s.NextAction == "" {
			t.Errorf("%s: no next action", l)
		}
	}
}
