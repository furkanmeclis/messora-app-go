// Package mcp is Messora's MCP server (Model Context Protocol, streamable
// HTTP) and the OAuth 2.1 authorization server that connects AI clients
// to it (docs/MCP.md).
//
// A client registers itself (RFC 7591) or names its Client ID Metadata
// Document by an https client_id (metadata.go), a member approves it on the
// panel's consent screen for the workspace (PKCE S256 only), and the
// client then calls /mcp with short-lived access tokens and rotating
// refresh tokens. Every tool is an API operation: the call runs through
// the API guard as the member (apiguard.WithDelegate), so the member's
// role, the plan, validation, rate limits, idempotency and the audit log
// are exactly the panel's. Critical operations are not tools at all.
package mcp

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	sdk "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Paths served outside the guarded API (internal/app mounts them; the
// edge routes them to the API, deployments/caddy/routes.caddy).
const (
	EndpointPath          = "/mcp"
	ResourceMetadataPath  = "/.well-known/oauth-protected-resource"
	AuthServerMetadata    = "/.well-known/oauth-authorization-server"
	RegisterPath          = "/oauth/register"
	TokenPath             = "/oauth/token" //nolint:gosec // a URL path, not a credential
	RevokePath            = "/oauth/revoke"
	AuthorizePath         = "/oauth/authorize" // the panel's consent page
	accessTokenPrefix     = "mca_"
	refreshTokenPrefix    = "mcr_"
	codePrefix            = "mcc_"
	clientIDPrefix        = "mcp_"
	clientSecretPrefix    = "mcs_"
	accessTokenTTL        = time.Hour
	refreshTokenTTL       = 30 * 24 * time.Hour
	codeTTL               = 10 * time.Minute
	registrationsPerHour  = 30
	tokenRequestsPerMin   = 60
	endpointBurstFactor   = 2
	maxRegistrationBody   = 64 << 10
	maxTokenRequestBody   = 16 << 10
	maxToolResultBytes    = 200 << 10
	connectionCreated     = "mcp.connection_create"
	connectionRevoked     = "mcp.connection_revoke"
	toolCallAction        = "mcp.tool_call"
	refreshReuseAction    = "mcp.refresh_reuse"
	connectionEntity      = "mcp_connection"
	revokedByUser         = "user"
	revokedByAdmin        = "admin"
	defaultServerCacheMax = 256

	// The admin gate (admin_*.go): its own codes and tokens, a refresh
	// token of a week, a fixed call budget for one human admin.
	adminAccessPrefix       = "mpa_"
	adminRefreshPrefix      = "mpr_"
	adminCodePrefix         = "mpc_"
	adminRefreshTTL         = 7 * 24 * time.Hour
	adminCallsPerMinute     = 120
	adminConnectionCreated  = "platform.admin_mcp_connection_create"
	adminConnectionRevoked  = "platform.admin_mcp_connection_revoke"
	adminToolCallAction     = "platform.admin_mcp_tool_call"
	adminRefreshReuseAction = "platform.admin_mcp_refresh_reuse"
	adminConnectionEntity   = "admin_mcp_connection"
)

// Admins resolves the platform admin behind an admin gate connection
// (identity): an active platform admin with two-factor authentication.
type Admins interface {
	PlatformAdminPrincipal(ctx context.Context, userID uuid.UUID) (*principal.Principal, error)
}

// Members resolves the member behind a connection (identity).
type Members interface {
	MemberPrincipal(ctx context.Context, userID uuid.UUID) (*principal.Principal, error)
}

// Tenants answers a tenant by ID (tenant.Resolver).
type Tenants interface {
	ByID(ctx context.Context, id uuid.UUID) (tenant.Info, error)
}

// Options configures the service.
type Options struct {
	Pool      *pgxpool.Pool
	Members   Members
	Tenants   Tenants
	Hosts     tenant.Hosts
	Plans     entitlements.Provider
	Limiter   *ratelimit.Limiter
	Catalogue *Catalogue
	// Admins and AdminCatalogue serve the admin gate at the admin host;
	// without them the admin host answers 404.
	Admins         Admins
	AdminCatalogue *Catalogue
	Version        string
	Logger         *slog.Logger
}

// Service is the MCP server and its authorization server.
type Service struct {
	o   Options
	q   *db.Queries
	api http.Handler
	now func() time.Time

	mu      sync.Mutex
	servers map[string]*cachedServer

	// adminSrv is the admin gate's one server (admin_server.go).
	adminOnce sync.Once
	adminSrv  *sdk.Server

	// docs caches metadata document clients per replica (metadata.go).
	docMu   sync.Mutex
	docs    map[string]cachedClient
	docHTTP *safehttp.Client
}

// New returns the service; SetAPI must follow before /mcp serves tools.
func New(o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{o: o, q: db.New(o.Pool), now: time.Now, servers: map[string]*cachedServer{}, docs: map[string]cachedClient{},
		docHTTP: safehttp.New(safehttp.Options{Timeout: metadataTimeout, MaxResponseBytes: maxMetadataBytes, UserAgent: "Messora-MCP/1"})}
}

// SetAPI installs the guarded API handler (the /api/v1 routes behind the
// API guard, without the host middleware) that tools call in-process.
func (s *Service) SetAPI(h http.Handler) { s.api = h }

// Catalogue returns the tool catalogue.
func (s *Service) Catalogue() *Catalogue { return s.o.Catalogue }

// origin is the public origin of the request's host: the issuer, and the
// MCP endpoint's base.
func (s *Service) origin(ctx context.Context) string {
	return s.o.Hosts.URL(tenant.RequestHostOf(ctx))
}

// Endpoint is the MCP endpoint at the request's host (the OAuth resource).
func (s *Service) Endpoint(ctx context.Context) string { return s.origin(ctx) + EndpointPath }

func (s *Service) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	t, err := s.o.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = t.Rollback(ctx) }()
	if err := fn(s.q.WithTx(t)); err != nil {
		return err
	}
	return t.Commit(ctx)
}

func (s *Service) plan(ctx context.Context) (*entitlements.Plan, error) {
	if s.o.Plans == nil {
		return nil, nil
	}
	p, err := entitlements.For(ctx, s.o.Plans)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func isNoRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }

// tokenTenant reads the tenant a code or token names
// (<prefix><tenant hex>_<secret>).
func tokenTenant(token, prefix string) (uuid.UUID, bool) {
	rest, ok := strings.CutPrefix(token, prefix)
	if !ok || len(rest) < 34 || rest[32] != '_' || len(token) > 200 {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(rest[:32])
	if err != nil || id == uuid.Nil {
		return uuid.Nil, false
	}
	return id, true
}

// tokenPrefix is the prefix of a new code or token of tenant id.
func tokenPrefix(prefix string, id uuid.UUID) string {
	return prefix + strings.ReplaceAll(id.String(), "-", "") + "_"
}

// enterTokenTenant moves ctx into the tenant a token names: at a
// workspace's own address the token must be that workspace's; at the
// shared app host the token brings its tenant (as API keys do there).
func (s *Service) enterTokenTenant(ctx context.Context, id uuid.UUID) (context.Context, bool, error) {
	switch tenant.HostKindOf(ctx) {
	case tenant.HostTenant:
		return ctx, tenant.ID(ctx) == id, nil
	case tenant.HostShared:
		info, err := s.o.Tenants.ByID(ctx, id)
		switch {
		case errors.Is(err, tenant.ErrSuspended), errors.Is(err, tenant.ErrUnknownHost):
			return ctx, false, nil
		case err != nil:
			return ctx, false, err
		}
		return tenant.Enter(ctx, info.ID), true, nil
	}
	return ctx, false, nil
}
