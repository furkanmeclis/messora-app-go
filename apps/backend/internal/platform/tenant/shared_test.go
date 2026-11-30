package tenant

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// The shared app host: tenant-less unless the panel names a workspace
// (only with its secret, only an active one); a tenant's own host without
// own addresses in its plan redirects there (404 JSON for the API).
func TestMiddlewareSharedHost(t *testing.T) {
	acme := Info{ID: uuid.New(), Slug: "acme", Status: StatusActive}
	small := Info{ID: uuid.New(), Slug: "small", Status: StatusActive}
	held := Info{ID: uuid.New(), Slug: "held", Status: StatusSuspended}
	byHost := map[string]Info{"acme.messora.tech": acme, "small.messora.tech": small}
	byID := map[uuid.UUID]Info{acme.ID: acme, small.ID: small, held.ID: held}
	r := newResolver(func(_ context.Context, host string) (Info, bool, error) {
		i, ok := byHost[host]
		return i, ok, nil
	}, time.Minute)
	r.findID = func(_ context.Context, id uuid.UUID) (Info, bool, error) { i, ok := byID[id]; return i, ok, nil }
	r.SetOwnHost(func(_ context.Context, id uuid.UUID) (bool, error) { return id == acme.ID, nil })
	const secret = "bff-secret-0123456789abcdef0123456789" // gitleaks:allow (test fixture)
	hosts := NewHosts("https://app.messora.tech", "messora.tech")
	var seen uuid.UUID
	var system bool
	serve := func(opts ...MiddlewareOption) http.Handler {
		return httpx.IdentifyBFF(secret)(Middleware(r, hosts, slog.New(slog.NewTextHandler(io.Discard, nil)), opts...)(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
			seen, system = ID(req.Context()), IsSystem(req.Context())
			if req.Header.Get(WorkspaceHeader) != "" {
				t.Error("the workspace header reached the handler")
			}
			w.WriteHeader(http.StatusNoContent)
		})))
	}
	h := serve()
	do := func(h http.Handler, host, path, workspace string, bff bool) *httptest.ResponseRecorder {
		seen = uuid.Nil
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.Host = host
		if workspace != "" {
			req.Header.Set(WorkspaceHeader, workspace)
		}
		if bff {
			req.Header.Set(httpx.BFFHeader, secret)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}
	if rec := do(h, "app.messora.tech", "/api/v1/me", "", true); rec.Code != 204 || seen != uuid.Nil || !system {
		t.Fatalf("shared host: %d %s", rec.Code, seen)
	}
	if rec := do(h, "app.messora.tech", "/api/v1/x", small.ID.String(), true); rec.Code != 204 || seen != small.ID || system {
		t.Fatalf("workspace link: %d %s system=%v", rec.Code, seen, system)
	}
	if rec := do(h, "app.messora.tech", "/api/v1/x", small.ID.String(), false); rec.Code != 204 || seen != uuid.Nil {
		t.Fatalf("workspace header without the secret: %d %s", rec.Code, seen)
	}
	if rec := do(h, "app.messora.tech", "/api/v1/x", uuid.NewString(), true); rec.Code != 204 || seen != uuid.Nil {
		t.Fatalf("unknown workspace: %d %s", rec.Code, seen)
	}
	if rec := do(h, "app.messora.tech", "/api/v1/x", held.ID.String(), true); rec.Code != 403 {
		t.Fatalf("suspended workspace: %d", rec.Code)
	}
	// Own hosts: served with the plan, not without.
	if rec := do(h, "acme.messora.tech", "/api/v1/me", "", false); rec.Code != 204 || seen != acme.ID {
		t.Fatalf("Kurumsal host: %d", rec.Code)
	}
	rec := do(h, "small.messora.tech", "/api/v1/me", "", false)
	if rec.Code != 404 || !strings.Contains(rec.Body.String(), CodeHostNotInPlan) || !strings.Contains(rec.Body.String(), "https://app.messora.tech") || seen != uuid.Nil {
		t.Fatalf("not in plan (API): %d %s", rec.Code, rec.Body)
	}
	rec = do(h, "small.messora.tech", "/media/s/t/x?sig=1", "", false)
	if rec.Code != http.StatusPermanentRedirect || rec.Header().Get("Location") != "https://app.messora.tech/media/s/t/x?sig=1" {
		t.Fatalf("not in plan (page): %d %q", rec.Code, rec.Header().Get("Location"))
	}
	if rec := do(serve(AnyPlan()), "small.messora.tech", "/webhooks/whatsapp", "", false); rec.Code != 204 || seen != small.ID {
		t.Fatalf("any-plan route: %d", rec.Code)
	}
}

// Enter makes a tenant-less request tenant work.
func TestEnter(t *testing.T) {
	id := uuid.New()
	ctx := Enter(System(context.Background()), id)
	if ID(ctx) != id || IsSystem(ctx) || IsPlatform(ctx) {
		t.Fatal("Enter keeps the system marker")
	}
	if Enter(ctx, uuid.Nil) != ctx {
		t.Fatal("nil tenant changed the context")
	}
}
