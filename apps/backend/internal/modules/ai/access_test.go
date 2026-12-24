package ai

import (
	"errors"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

func TestAccessNeedsExtension(t *testing.T) {
	plan := entitlements.Default()
	plan.Extensions = map[string]entitlements.ExtState{}
	st, err := accessOf(NotInPlan("AI is not included in the workspace's plan", plan.Require(entitlements.AIAgents)))
	if err != nil || st.OK || st.Reason != AccessExtensionInactive {
		t.Fatalf("got %+v, %v", st, err)
	}
}

func TestAccessAIOff(t *testing.T) {
	st, err := accessOf(&Error{Kind: KindDisabled})
	if err != nil || st.OK || st.Reason != AccessAIOff {
		t.Fatalf("got %+v, %v", st, err)
	}
}

func TestAccessNoCredits(t *testing.T) {
	// Messora AI with no credits left.
	st, err := accessOf(errCreditsExhausted)
	if err != nil || st.OK || st.Reason != AccessNoCredits {
		t.Fatalf("got %+v, %v", st, err)
	}
}

func TestAccessChannel(t *testing.T) {
	if st, _ := accessOf(&Error{Kind: KindNotConfigured}); st.Reason != AccessNoChannel {
		t.Fatalf("no channel: %+v", st)
	}
	if st, _ := accessOf(nil); !st.OK {
		t.Fatalf("Messora AI: %+v", st)
	}
	boom := errors.New("db down")
	if _, err := accessOf(boom); !errors.Is(err, boom) {
		t.Fatalf("db error: %v", err)
	}
}
