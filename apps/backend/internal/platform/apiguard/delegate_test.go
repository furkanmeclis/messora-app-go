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

// A platform admin acting through the admin MCP gate reaches the platform
// panel's operations only; a workspace member never reaches them.
func TestAuthorizeDelegatePlatform(t *testing.T) {
	admin := &principal.Principal{Kind: principal.KindUser, Platform: true, PlatformMCP: &principal.MCP{ClientName: "Claude"}}
	platform := openapi3.SecurityRequirements{{"platform": {}}}
	if err := authorizeDelegate(admin, platform); err != nil {
		t.Fatalf("platform op: %v", err)
	}
	if err := authorizeDelegate(admin, openapi3.SecurityRequirements{{"panel": {}, "platform": {}}}); err != nil {
		t.Fatalf("panel+platform op: %v", err)
	}
	for _, reqs := range []openapi3.SecurityRequirements{{{"session": {}}}, {{"session": {"contacts.read"}}}, {{"apiKey": {}}}, {{"panel": {}}}} {
		if e, ok := apperr.As(authorizeDelegate(admin, reqs)); !ok || e.Code != "FORBIDDEN" {
			t.Fatalf("%v allowed for a platform admin: %v", reqs, e)
		}
	}
	member := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"contacts.read"}, MCP: &principal.MCP{ClientName: "Claude"}}
	if authorizeDelegate(member, platform) == nil {
		t.Fatal("a workspace member reached a platform operation")
	}
	if admin.Key() == (&principal.Principal{Kind: principal.KindUser, ID: admin.ID, Platform: true}).Key() {
		t.Fatal("the admin gate shares the admin's panel rate-limit and idempotency key")
	}
}
