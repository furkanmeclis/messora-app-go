package apiguard

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// sharedAuth knows one session per tenant and authenticates a session
// only in the tenant the request was moved into (as row-level security
// does).
type sharedAuth struct{ tokens map[string]uuid.UUID }

func (a sharedAuth) AuthenticateSession(ctx context.Context, token string) (*principal.Principal, error) {
	if id, ok := a.tokens[token]; ok && id == tenant.ID(ctx) {
		return &principal.Principal{Kind: principal.KindUser, TenantID: id, ID: uuid.New()}, nil
	}
	return nil, apperr.Unauthorized("SESSION_INVALID", "no")
}
func (sharedAuth) AuthenticateAPIKey(context.Context, string) (*principal.Principal, error) {
	return nil, apperr.Unauthorized("API_KEY_INVALID", "no")
}
func (sharedAuth) AuthenticatePlatformSession(context.Context, string) (*principal.Principal, error) {
	return nil, apperr.Unauthorized("SESSION_INVALID", "no")
}
func (a sharedAuth) CredentialTenant(_ context.Context, token string) (uuid.UUID, error) {
	return a.tokens[token], nil
}

type sharedTenants map[uuid.UUID]string

func (s sharedTenants) ByID(_ context.Context, id uuid.UUID) (tenant.Info, error) {
	switch s[id] {
	case tenant.StatusActive:
		return tenant.Info{ID: id, Status: tenant.StatusActive}, nil
	case tenant.StatusSuspended:
		return tenant.Info{ID: id}, tenant.ErrSuspended
	}
	return tenant.Info{}, tenant.ErrUnknownHost
}

// At the shared app host the session's own tenant is authoritative: a
// workspace link naming another one changes nothing, a suspended tenant's
// session is refused, and a tenant operation without credentials 404s.
func TestSharedHostTakesTheSessionsTenant(t *testing.T) {
	a, b, held := uuid.New(), uuid.New(), uuid.New()
	g, err := New(specWith(t, "/contacts", "session", ""), Options{
		Auth:    sharedAuth{tokens: map[string]uuid.UUID{"mss_a": a, "mss_held": held}},
		Tenants: sharedTenants{a: tenant.StatusActive, b: tenant.StatusActive, held: tenant.StatusSuspended},
	})
	if err != nil {
		t.Fatal(err)
	}
	var seen uuid.UUID
	h := httpx.IdentifyBFF("secret-secret-secret-secret-secret-01")(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := tenant.WithHostKind(tenant.System(r.Context()), tenant.HostShared)
		if hint := r.Header.Get("X-Hint"); hint != "" {
			ctx = tenant.Enter(ctx, uuid.MustParse(hint))
		}
		g.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			seen = tenant.ID(r.Context())
			if tenant.IsSystem(r.Context()) {
				t.Error("tenant work still marked as system work")
			}
			w.WriteHeader(http.StatusNoContent)
		})).ServeHTTP(w, r.WithContext(ctx))
	}))
	do := func(token, hint string) int {
		seen = uuid.Nil
		req := httptest.NewRequest(http.MethodGet, "/contacts", nil)
		req.Header.Set(httpx.BFFHeader, "secret-secret-secret-secret-secret-01")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		if hint != "" {
			req.Header.Set("X-Hint", hint)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}
	if code := do("mss_a", ""); code != 204 || seen != a {
		t.Fatalf("A's session: %d %s", code, seen)
	}
	if code := do("mss_a", b.String()); code != 204 || seen != a {
		t.Fatalf("A's session naming B: %d %s", code, seen)
	}
	if code := do("mss_unknown", ""); code != 401 {
		t.Fatalf("unknown session: %d", code)
	}
	if code := do("mss_held", ""); code != 403 {
		t.Fatalf("suspended tenant's session: %d", code)
	}
	if code := do("", ""); code != 401 {
		t.Fatalf("anonymous: %d", code)
	}
}
