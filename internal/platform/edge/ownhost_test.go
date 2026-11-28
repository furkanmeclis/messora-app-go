package edge

import (
	"context"
	"net/http"
	"testing"

	"github.com/google/uuid"
)

// Only tenants whose plan has own addresses get certificates.
func TestAllowHandlerOwnHosts(t *testing.T) {
	h := AllowHandler(Options{Resolver: fakeResolver{"small.messora.tech": nil}, BaseDomain: "messora.tech",
		OwnHost: func(context.Context, uuid.UUID) (bool, error) { return false, nil }})
	if got := ask(h, "small.messora.tech"); got != http.StatusForbidden {
		t.Fatalf("non-Kurumsal sub-domain: %d", got)
	}
	if got := ask(h, "app.messora.tech"); got != http.StatusOK {
		t.Fatalf("shared host: %d", got)
	}
}
