package mcp

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/apiguard"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The MCP and OAuth paths answer at workspace addresses and at the admin
// host; every other host (the marketing domain, hooks) answers 404.
func TestGateHosts(t *testing.T) {
	for kind, want := range map[tenant.HostKind]int{tenant.HostTenant: 200, tenant.HostShared: 200, tenant.HostAdmin: 200, tenant.HostPlatform: 404} {
		h := GateHosts(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(200) }))
		rec := httptest.NewRecorder()
		req := httptest.NewRequest("POST", "/mcp", nil).WithContext(tenant.WithHostKind(context.Background(), kind))
		h.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Errorf("host kind %v: %d, want %d", kind, rec.Code, want)
		}
	}
}

// Admin codes and tokens never look like workspace ones or platform sessions.
func TestAdminTokenPrefixesDistinct(t *testing.T) {
	admin := []string{adminAccessPrefix, adminRefreshPrefix, adminCodePrefix}
	other := []string{accessTokenPrefix, refreshTokenPrefix, codePrefix, clientIDPrefix, clientSecretPrefix, apiguard.PlatformTokenPrefix,
		apiguard.APIKeyPrefix, apiguard.MobileTokenPrefix}
	for _, a := range admin {
		for _, o := range other {
			if strings.HasPrefix(a, o) || strings.HasPrefix(o, a) {
				t.Errorf("%s collides with %s", a, o)
			}
		}
	}
	if adminRefreshTTL.Hours() != 7*24 {
		t.Errorf("admin refresh tokens live %v", adminRefreshTTL)
	}
}
