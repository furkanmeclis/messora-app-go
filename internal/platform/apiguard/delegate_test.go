package apiguard

import (
	"testing"

	"github.com/getkin/kin-openapi/openapi3"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// A member acting through a connected app (MCP) gets what their session
// would: the session alternatives and their permissions, nothing that
// only the panel or only API keys may call.
func TestAuthorizeDelegate(t *testing.T) {
	p := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"contacts.read"},
		MCP: &principal.MCP{ClientName: "Claude"}}
	read := openapi3.SecurityRequirements{{"session": {"contacts.read"}}, {"apiKey": {"contacts.read"}}}
	if err := authorizeDelegate(p, read); err != nil {
		t.Fatalf("read: %v", err)
	}
	write := openapi3.SecurityRequirements{{"session": {"contacts.update"}}}
	if e, ok := apperr.As(authorizeDelegate(p, write)); !ok || e.Code != "FORBIDDEN" || e.Message != "Missing permission: contacts.update" {
		t.Fatalf("write: %v", e)
	}
	for _, reqs := range []openapi3.SecurityRequirements{{{"apiKey": {}}}, {{"panel": {}}}, {{"panel": {}, "session": {}}}} {
		if authorizeDelegate(p, reqs) == nil {
			t.Fatalf("%v allowed", reqs)
		}
	}
	if p.Key() == (&principal.Principal{Kind: principal.KindUser, ID: p.ID}).Key() {
		t.Fatal("the connected app shares the member's idempotency and rate-limit key")
	}
}
