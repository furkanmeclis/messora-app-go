package tenant

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
)

// HostHeader carries the host the browser asked for from the panel BFF,
// which reaches the API on its internal address. It is believed only on
// requests that also carry the BFF secret (httpx.IdentifyBFF).
const HostHeader = "X-Messora-Tenant-Host"

// WorkspaceHeader names, on the shared app host, the workspace a request
// without credentials acts for: links into the shared host carry
// ?workspace=<id> (WorkspaceParam), which the panel forwards here. It is
// believed only with the BFF secret, and it grants nothing: every token
// such a request carries (a reset, invitation, hand-over or confirmation
// token) is looked up within that workspace under row-level security,
// exactly as a tenant's own host chooses the tenant. Credentials (a
// session or an API key) always act in their own tenant and win over it.
const WorkspaceHeader = "X-Messora-Workspace"

// CodeHostNotInPlan answers API calls at the own host (sub-domain or
// custom domain) of a tenant whose plan has no hosts of its own: the
// address is kept, but the workspace is used at the shared app host.
const CodeHostNotInPlan = "TENANT_HOST_NOT_IN_PLAN"

// Tenant statuses.
const (
	StatusActive    = "active"
	StatusSuspended = "suspended"
	StatusDeleted   = "deleted"
)

// Info is a resolved tenant.
type Info struct {
	ID     uuid.UUID
	Slug   string
	Name   string
	Status string
}

// Errors of Resolve.
var (
	ErrUnknownHost = errors.New("tenant: no tenant at this host")
	ErrSuspended   = errors.New("tenant: suspended")
)

// Resolver maps request hosts to tenants through tenant_domains, with a
// short in-process cache. Unknown hosts are cached too (briefly), so random
// Host headers cannot turn every request into a query.
type Resolver struct {
	find             func(ctx context.Context, host string) (Info, bool, error)
	findID           func(ctx context.Context, id uuid.UUID) (Info, bool, error)
	ownHost          func(ctx context.Context, id uuid.UUID) (bool, error)
	ttl, negativeTTL time.Duration
	now              func() time.Time

	mu      sync.Mutex
	entries map[string]resolved
	ids     map[uuid.UUID]resolved
}

type resolved struct {
	info    Info
	found   bool
	expires time.Time
}

// maxCachedHosts bounds the cache; past it the cache starts over.
const maxCachedHosts = 10_000

// NewResolver returns a resolver reading pool (the application pool: the
// tables it reads are platform tables, readable without a tenant). A
// suspension or a removed domain takes effect within ttl on every replica,
// at once on the replica that made the change (Invalidate).
func NewResolver(pool *pgxpool.Pool, ttl time.Duration) *Resolver {
	r := newResolver(func(ctx context.Context, host string) (Info, bool, error) { return lookup(ctx, pool, host) }, ttl)
	r.findID = func(ctx context.Context, id uuid.UUID) (Info, bool, error) { return lookupID(ctx, pool, id) }
	return r
}

func newResolver(find func(ctx context.Context, host string) (Info, bool, error), ttl time.Duration) *Resolver {
	if ttl <= 0 {
		ttl = 15 * time.Second
	}
	return &Resolver{find: find, ttl: ttl, negativeTTL: min(ttl, 5*time.Second), now: time.Now,
		entries: map[string]resolved{}, ids: map[uuid.UUID]resolved{}}
}

// SetOwnHost sets the check whether a tenant may serve hosts of its own
// (its sub-domain and its custom domains): the custom_domain feature of its
// plan, Kurumsal only (docs/PHASE-17.md §5.14). Without it every tenant may
// (single-tenant tools and tests). The check is asked on every request to a
// tenant host, so it must be cheap (the plan provider caches).
func (r *Resolver) SetOwnHost(f func(ctx context.Context, id uuid.UUID) (bool, error)) { r.ownHost = f }

// OwnHost reports whether tenant id may serve hosts of its own. A tenant
// that may not keeps its domains (nothing is deleted); they answer again
// once its plan includes them.
func (r *Resolver) OwnHost(ctx context.Context, id uuid.UUID) (bool, error) {
	if r.ownHost == nil {
		return true, nil
	}
	return r.ownHost(ctx, id)
}

// NormalizeHost lowercases host, drops a port and a trailing dot, and
// returns "" when what is left is not a plausible DNS name.
func NormalizeHost(host string) string {
	host = strings.TrimSpace(host)
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	if host == "" || len(host) > 253 {
		return ""
	}
	for _, c := range host {
		if (c < 'a' || c > 'z') && (c < '0' || c > '9') && c != '-' && c != '.' {
			return ""
		}
	}
	return host
}

// Resolve returns the tenant reached at host. Deleted tenants and
// unverified domains are unknown; suspended tenants are returned together
// with ErrSuspended.
func (r *Resolver) Resolve(ctx context.Context, host string) (Info, error) {
	host = NormalizeHost(host)
	if host == "" {
		return Info{}, ErrUnknownHost
	}
	now := r.now()
	r.mu.Lock()
	e, ok := r.entries[host]
	r.mu.Unlock()
	if !ok || !now.Before(e.expires) {
		info, found, err := r.find(ctx, host)
		if err != nil {
			return Info{}, err
		}
		ttl := r.ttl
		if !found {
			ttl = r.negativeTTL
		}
		e = resolved{info: info, found: found, expires: now.Add(ttl)}
		r.mu.Lock()
		if len(r.entries) >= maxCachedHosts {
			clear(r.entries)
		}
		r.entries[host] = e
		r.mu.Unlock()
	}
	return e.result()
}

func (e resolved) result() (Info, error) {
	switch {
	case !e.found || e.info.Status == StatusDeleted:
		return Info{}, ErrUnknownHost
	case e.info.Status != StatusActive:
		return e.info, ErrSuspended
	}
	return e.info, nil
}

// ByID returns tenant id, cached like hosts, with the errors of Resolve:
// on the shared app host the tenant comes from a credential or a workspace
// link rather than from the host, and must be active all the same.
func (r *Resolver) ByID(ctx context.Context, id uuid.UUID) (Info, error) {
	if id == uuid.Nil || r.findID == nil {
		return Info{}, ErrUnknownHost
	}
	now := r.now()
	r.mu.Lock()
	e, ok := r.ids[id]
	r.mu.Unlock()
	if !ok || !now.Before(e.expires) {
		info, found, err := r.findID(ctx, id)
		if err != nil {
			return Info{}, err
		}
		ttl := r.ttl
		if !found {
			ttl = r.negativeTTL
		}
		e = resolved{info: info, found: found, expires: now.Add(ttl)}
		r.mu.Lock()
		if len(r.ids) >= maxCachedHosts {
			clear(r.ids)
		}
		r.ids[id] = e
		r.mu.Unlock()
	}
	return e.result()
}

func lookup(ctx context.Context, pool *pgxpool.Pool, host string) (Info, bool, error) {
	var i Info
	err := pool.QueryRow(System(ctx), `
		SELECT t.id, t.slug, t.name, t.status
		FROM tenant_domains d JOIN tenants t ON t.id = d.tenant_id
		WHERE d.hostname = $1 AND d.verified_at IS NOT NULL`, host).Scan(&i.ID, &i.Slug, &i.Name, &i.Status)
	if errors.Is(err, pgx.ErrNoRows) {
		return Info{}, false, nil
	}
	if err != nil {
		return Info{}, false, err
	}
	return i, true, nil
}

func lookupID(ctx context.Context, pool *pgxpool.Pool, id uuid.UUID) (Info, bool, error) {
	var i Info
	err := pool.QueryRow(System(ctx), `SELECT id, slug, name, status FROM tenants WHERE id = $1`, id).
		Scan(&i.ID, &i.Slug, &i.Name, &i.Status)
	if errors.Is(err, pgx.ErrNoRows) {
		return Info{}, false, nil
	}
	if err != nil {
		return Info{}, false, err
	}
	return i, true, nil
}

// Invalidate forgets the cached answer for each host (all hosts when none
// is given), after a domain or tenant status change. Tenants looked up by
// ID are always forgotten (a status change names the tenant's hosts).
func (r *Resolver) Invalidate(hosts ...string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	clear(r.ids)
	if len(hosts) == 0 {
		clear(r.entries)
		return
	}
	for _, h := range hosts {
		delete(r.entries, NormalizeHost(h))
	}
}

// RequestHost returns the host a request was addressed to: the BFF's
// HostHeader on requests that proved the BFF secret, the Host header
// otherwise. The edge proxy (Caddy) passes Host through unchanged;
// X-Forwarded-Host is not used, since a direct caller could set it.
func RequestHost(r *http.Request) string {
	if httpx.FromBFF(r.Context()) {
		if h := r.Header.Get(HostHeader); h != "" {
			return h
		}
	}
	return r.Host
}

type requestHostKey struct{}

// RequestHostOf returns the normalized host the request came to, as
// Middleware resolved it ("" outside requests). Passkeys bind their
// ceremonies to it (the WebAuthn origin).
func RequestHostOf(ctx context.Context) string {
	h, _ := ctx.Value(requestHostKey{}).(string)
	return h
}

// WithRequestHost records the request host (tests and callers outside
// Middleware).
func WithRequestHost(ctx context.Context, host string) context.Context {
	return context.WithValue(ctx, requestHostKey{}, NormalizeHost(host))
}

// MiddlewareOption changes how Middleware treats a route.
type MiddlewareOption func(*middlewareOptions)

type middlewareOptions struct{ anyPlan bool }

// AnyPlan serves a tenant's own host whatever its plan: machine endpoints
// configured at that address before (Meta's host webhook paths), which
// authenticate by the tenant's own secrets and must never drop events.
func AnyPlan() MiddlewareOption { return func(o *middlewareOptions) { o.anyPlan = true } }

// Middleware resolves the request's tenant and stores it in the context.
// It must run after httpx.IdentifyBFF. The platform's own hosts (see
// Hosts) carry no tenant: the admin host runs as platform work, the bare
// domain and www. as tenant-less system work, and the shared app host as
// tenant-less work whose credentials (the API guard) or workspace link
// (WorkspaceHeader) bring the tenant. Unknown hosts get 404, suspended
// tenants 403 TENANT_SUSPENDED. A tenant's own host whose plan no longer
// includes hosts of its own (OwnHost) answers API calls with 404
// TENANT_HOST_NOT_IN_PLAN and everything else with a 308 redirect to the
// same path at the shared app host.
func Middleware(res *Resolver, hosts Hosts, log *slog.Logger, opts ...MiddlewareOption) func(http.Handler) http.Handler {
	var o middlewareOptions
	for _, f := range opts {
		f(&o)
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			host := RequestHost(r)
			// Nothing downstream may read (or forward) the claimed host or
			// workspace; the host itself is kept (RequestHostOf).
			r.Header.Del(HostHeader)
			r = r.WithContext(context.WithValue(r.Context(), requestHostKey{}, NormalizeHost(host)))
			hint := ""
			if httpx.FromBFF(r.Context()) {
				hint = strings.TrimSpace(r.Header.Get(WorkspaceHeader))
			}
			r.Header.Del(WorkspaceHeader)
			switch hosts.Kind(host) {
			case HostAdmin:
				ctx := WithHostKind(Platform(r.Context()), HostAdmin)
				next.ServeHTTP(w, r.WithContext(ctx))
				return
			case HostPlatform:
				ctx := WithHostKind(System(r.Context()), HostPlatform)
				next.ServeHTTP(w, r.WithContext(ctx))
				return
			case HostShared:
				ctx := WithHostKind(System(r.Context()), HostShared)
				// Presigned local links made here point back here, and
				// are capabilities here (storage.WithSharedHost).
				ctx = storage.WithSharedHost(storage.WithRequestHost(ctx, strings.TrimSpace(host)))
				if id, err := uuid.Parse(hint); err == nil && hint != "" {
					info, err := res.ByID(ctx, id)
					switch {
					case errors.Is(err, ErrSuspended):
						httpx.Error(w, r, http.StatusForbidden, "TENANT_SUSPENDED", "This workspace is suspended")
						return
					case errors.Is(err, ErrUnknownHost):
						// An unknown workspace names nothing: the request
						// stays tenant-less (and tenant operations 404).
					case err != nil:
						log.ErrorContext(r.Context(), "resolve workspace", "err", err)
						httpx.Error(w, r, http.StatusServiceUnavailable, httpx.CodeUnavailable, "Service temporarily unavailable")
						return
					default:
						ctx = logger.WithAttrs(Enter(ctx, info.ID), slog.String("tenant_id", info.ID.String()))
					}
				}
				next.ServeHTTP(w, r.WithContext(ctx))
				return
			}
			info, err := res.Resolve(r.Context(), host)
			switch {
			case errors.Is(err, ErrUnknownHost):
				httpx.Error(w, r, http.StatusNotFound, "TENANT_NOT_FOUND", "There is no Messora workspace at this address")
				return
			case errors.Is(err, ErrSuspended):
				httpx.Error(w, r, http.StatusForbidden, "TENANT_SUSPENDED", "This workspace is suspended")
				return
			case err != nil:
				log.ErrorContext(r.Context(), "resolve tenant", "err", err)
				httpx.Error(w, r, http.StatusServiceUnavailable, httpx.CodeUnavailable, "Service temporarily unavailable")
				return
			}
			if !o.anyPlan {
				own, err := res.OwnHost(r.Context(), info.ID)
				if err != nil {
					log.ErrorContext(r.Context(), "plan of tenant host", "tenant_id", info.ID, "err", err)
					httpx.Error(w, r, http.StatusServiceUnavailable, httpx.CodeUnavailable, "Service temporarily unavailable")
					return
				}
				if !own {
					notInPlan(w, r, hosts)
					return
				}
			}
			ctx := WithHostKind(WithID(r.Context(), info.ID), HostTenant)
			// Presigned local links made for this request point back here.
			ctx = storage.WithRequestHost(ctx, strings.TrimSpace(host))
			ctx = logger.WithAttrs(ctx, slog.String("tenant_id", info.ID.String()))
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// notInPlan answers a request to the own host of a tenant without hosts of
// its own: API calls get a JSON 404 that names the shared address, the
// rest (pages, media links) a permanent redirect to the same path there.
func notInPlan(w http.ResponseWriter, r *http.Request, hosts Hosts) {
	shared := hosts.SharedURL()
	if strings.HasPrefix(r.URL.Path, "/api/") || shared == "" {
		httpx.Error(w, r, http.StatusNotFound, CodeHostNotInPlan,
			"This address is for workspaces on the Kurumsal (Enterprise) plan. Use the shared address instead.",
			httpx.ErrorDetail{Field: "shared_url", Code: "shared_url", Msg: shared})
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	// The origin is the platform's own shared host; only the path and query
	// come from the request, so the target never leaves that host.
	http.Redirect(w, r, shared+r.URL.RequestURI(), http.StatusPermanentRedirect) //nolint:gosec // fixed origin, see above
}

// ListActive returns the IDs of every active tenant, for the per-tenant
// fan-out of periodic jobs. Suspended and deleted tenants are left out.
// pool is the system pool (messora_system) of the worker.
func ListActive(ctx context.Context, pool *pgxpool.Pool) ([]uuid.UUID, error) {
	rows, err := pool.Query(System(ctx), `SELECT id FROM tenants WHERE status = $1 ORDER BY id`, StatusActive)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
}
