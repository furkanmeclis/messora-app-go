package privacy

import (
	"context"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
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

// An AI client reads who decided a request as "Messora": the platform's
// admins are not named to it. Members and system events keep their names.
func TestAIClientsDoNotNamePlatformAdmins(t *testing.T) {
	name := func(s string) *string { return &s }
	v := api.DataRequest{Events: []api.DataRequestEvent{
		{ActorKind: api.DataRequestEventActorKindCustomer, ActorName: name("Ayşe Owner")},
		{ActorKind: api.DataRequestEventActorKindAdmin, ActorName: name("Zeynep Admin")},
		{ActorKind: api.DataRequestEventActorKindSystem},
	}}
	got := forAIClient(v)
	if *got.Events[0].ActorName != "Ayşe Owner" || *got.Events[1].ActorName != "Messora" || got.Events[2].ActorName != nil {
		t.Fatalf("actors: %v %v %v", got.Events[0].ActorName, got.Events[1].ActorName, got.Events[2].ActorName)
	}
	if *v.Events[1].ActorName != "Zeynep Admin" {
		t.Fatal("the caller's request was changed")
	}
}

// An AI client never reads a member's e-mail: not the requester's, not an
// event actor's (whose name falls back to the e-mail when it is empty).
// The view the panel gets is not changed.
func TestAIClientsReadNoEmail(t *testing.T) {
	name := func(s string) *string { return &s }
	v := api.DataRequest{
		RequestedBy: &api.DataRequestPerson{Name: "Ayşe Owner", Email: "owner@example.com"},
		Events: []api.DataRequestEvent{
			{ActorKind: api.DataRequestEventActorKindCustomer, ActorName: name("ayse@example.com")},
			{ActorKind: api.DataRequestEventActorKindCustomer, ActorName: name("Ayşe Owner")},
		},
	}
	got := forAIClient(v)
	if got.RequestedBy.Email != "" || got.RequestedBy.Name != "Ayşe Owner" {
		t.Fatalf("requester: %+v", got.RequestedBy)
	}
	if got.Events[0].ActorName != nil || *got.Events[1].ActorName != "Ayşe Owner" {
		t.Fatalf("actors: %v %v", got.Events[0].ActorName, got.Events[1].ActorName)
	}
	noName := forAIClient(api.DataRequest{RequestedBy: &api.DataRequestPerson{Email: "x@example.com", Name: "x@example.com"}})
	if noName.RequestedBy.Name != "" || noName.RequestedBy.Email != "" {
		t.Fatalf("a name that is an e-mail: %+v", noName.RequestedBy)
	}
	if v.RequestedBy.Email != "owner@example.com" || *v.Events[0].ActorName != "ayse@example.com" {
		t.Fatal("the panel's view was changed")
	}
}
