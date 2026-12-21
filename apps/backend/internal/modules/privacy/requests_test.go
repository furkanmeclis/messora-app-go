package privacy

import (
	"context"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// A member's AI client (a connected app or the in-panel assistant) may read
// the status of the company's data requests, never make, cancel or open
// one; a support session does neither.
func TestAIClientsReadDataRequestsOnly(t *testing.T) {
	ctx := func(p *principal.Principal) context.Context { return principal.With(context.Background(), p) }
	app := ctx(&principal.Principal{Kind: principal.KindUser, MCP: &principal.MCP{}})
	assistant := ctx(&principal.Principal{Kind: principal.KindUser, Assistant: &principal.Assistant{}})
	support := ctx(&principal.Principal{Kind: principal.KindUser, Support: &principal.Support{}})
	person := ctx(&principal.Principal{Kind: principal.KindUser})
	for name, c := range map[string]context.Context{"app": app, "assistant": assistant, "person": person} {
		if _, err := reader(c); err != nil {
			t.Errorf("%s cannot read the requests: %v", name, err)
		}
	}
	if _, err := reader(support); err == nil {
		t.Error("a support session reads the requests")
	}
	for name, c := range map[string]context.Context{"app": app, "assistant": assistant, "support": support} {
		_, err := member(c)
		if e, ok := apperr.As(err); !ok || e.Status != 403 {
			t.Errorf("%s may make, cancel or open a request: %v", name, err)
		}
	}
	if _, err := reader(ctx(&principal.Principal{Kind: principal.KindAPIKey})); err == nil {
		t.Error("an API key reads the requests")
	}
}
