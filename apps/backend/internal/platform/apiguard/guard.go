// Package apiguard enforces the OpenAPI contract at the edge of every API
// request: it finds the operation in the embedded spec, authenticates the
// caller against the operation's declared security requirements, checks
// permissions (scopes), rate-limits, validates the request against the schema
// and handles Idempotency-Key replays. Because authorization is read from the
// spec, an operation cannot be exposed without an explicit requirement.
package apiguard

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/mail"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/getkin/kin-openapi/routers"
	"github.com/getkin/kin-openapi/routers/gorillamux"
	"github.com/google/uuid"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/trace"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mobileapi"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Security scheme names used in the spec.
const (
	SchemePanel    = "panel"
	SchemeSession  = "session"
	SchemeAPIKey   = "apiKey"
	SchemePlatform = "platform"
	// SchemeMobile is the anonymous alternative of the mobile app's
	// sign-in operations (/mobile/auth/…, x-mobile): callable from outside
	// the internal network, with the anonymous per-address budget and the
	// operations' own limits.
	SchemeMobile = "mobile"
)

// MobileExtension ("x-mobile: true") marks the operations of the mobile
// app's subset (apps/mobile/openapi.yaml, internal/platform/mobileapi). A
// mobile session may call these and nothing else.
const MobileExtension = mobileapi.Extension

func isMobileOp(op *openapi3.Operation) bool {
	v, _ := op.Extensions[MobileExtension].(bool)
	return v
}

// MobileTokenPrefix distinguishes the mobile app's access tokens: session
// tokens honoured from anywhere (not only from the panel), for x-mobile
// operations.
const MobileTokenPrefix = "msa_"

// HostExtension names the kind of host an operation is served on:
// "tenant" (the default: a company's address), "platform" (the admin
// host only) or "any" (sign-up and the other pages that work before a
// workspace exists). Elsewhere the operation answers 404.
const HostExtension = "x-messora-host"

// Host scopes of HostExtension.
const (
	HostTenant   = "tenant"
	HostPlatform = "platform"
	HostAny      = "any"
)

// FeatureExtension names the plan feature (entitlements.Feature) an
// operation needs; without it the operation answers 403
// FEATURE_NOT_IN_PLAN. API keys additionally need the public_api feature
// for every operation.
const FeatureExtension = "x-messora-feature"

func featureOf(op *openapi3.Operation) entitlements.Feature {
	if v, ok := op.Extensions[FeatureExtension].(string); ok {
		return entitlements.Feature(v)
	}
	return ""
}

func hostScope(op *openapi3.Operation) string {
	if v, ok := op.Extensions[HostExtension].(string); ok {
		return v
	}
	return HostTenant
}

// PublicExtension ("x-messora-public: true") marks an anonymous operation:
// no security requirement (security: []), any host, served outside the
// guarded API by its own handler with its own per-address limit
// (internal/app). The guard never serves it; every other operation must
// require credentials.
const PublicExtension = "x-messora-public"

func isPublicOp(op *openapi3.Operation) bool {
	v, _ := op.Extensions[PublicExtension].(bool)
	return v
}

// PlatformTokenPrefix distinguishes platform admin sessions.
const PlatformTokenPrefix = "msp_"

// Default request budgets per minute (GCRA, burst = rate). They are
// published in the API documentation, so change them together with it.
const (
	SessionPerMinute   = 600
	APIKeyPerMinute    = 300
	AnonymousPerMinute = 120
)

// Rate-limit response headers (IETF draft-ietf-httpapi-ratelimit-headers).
const (
	HeaderRateLimitLimit     = "RateLimit-Limit"
	HeaderRateLimitRemaining = "RateLimit-Remaining"
	HeaderRateLimitReset     = "RateLimit-Reset"
	HeaderRateLimitPolicy    = "RateLimit-Policy"
)

// APIKeyPrefix distinguishes API keys from session tokens in the bearer header.
const APIKeyPrefix = "msk_"

// Authenticator resolves credentials.
type Authenticator interface {
	AuthenticateSession(ctx context.Context, token string) (*principal.Principal, error)
	AuthenticateAPIKey(ctx context.Context, key string) (*principal.Principal, error)
	AuthenticatePlatformSession(ctx context.Context, token string) (*principal.Principal, error)
	// CredentialTenant returns the tenant a workspace session or API key
	// belongs to (uuid.Nil when unknown), for the shared app host, where
	// the host names no tenant. It decides only where the credential is
	// then authenticated (under that tenant's row-level security); it is
	// not authentication.
	CredentialTenant(ctx context.Context, token string) (uuid.UUID, error)
}

// Tenants answers the status of a tenant by ID (tenant.Resolver).
type Tenants interface {
	ByID(ctx context.Context, id uuid.UUID) (tenant.Info, error)
}

// Options configures the guard.
type Options struct {
	Auth Authenticator
	// Tenants checks the tenant a credential brings on the shared app host
	// (suspended: 403 TENANT_SUSPENDED, deleted: as an unknown token).
	// Without it the shared host serves no credentials.
	Tenants Tenants
	Limiter *ratelimit.Limiter
	Queries db.Querier // idempotency storage
	Logger  *slog.Logger
	// MFAEnrolmentOps may be called by sessions that must still enrol a
	// second factor; every other operation answers MFA_SETUP_REQUIRED.
	MFAEnrolmentOps []string
	// Limits per principal kind; anonymous panel calls are limited per IP.
	// With Plans, the session and API key budgets come from the tenant's
	// plan instead (platform sessions keep SessionLimit).
	SessionLimit, APIKeyLimit, AnonymousLimit ratelimit.Limit
	// Plans answers the tenant's plan: request budgets, the monthly API
	// quota and feature flags (docs/ENTITLEMENTS.md). Nil means no plan
	// checks.
	Plans entitlements.Provider
	// ReadOnly reports whether a tenant's subscription is read-only
	// (billing): its sessions and API keys may read, but every POST, PUT
	// and PATCH without x-messora-read-only: allow answers 402
	// SUBSCRIPTION_READ_ONLY. Nil means no check.
	ReadOnly func(ctx context.Context, tenantID uuid.UUID) bool
	// MaxBody caps request bodies (default 1 MiB). An operation with the
	// extension "x-messora-raw-body: <bytes>" accepts a larger streamed
	// body that is not schema-validated (file uploads); its handler parses it.
	MaxBody int64
	// OnQuota hears the monthly API quota crossing 80 % (reached false) and
	// the first call it refuses in the month (reached true), once each:
	// the counter is atomic, so one call sees each count. It runs in the
	// request, outside any transaction (the plan-limit notifications).
	OnQuota func(ctx context.Context, used, limit int64, month time.Time, reached bool)
}

// ReadOnlyExtension marks a changing operation a read-only subscription
// may still call ("allow"): signing in and out, the account, billing,
// exports, previews and stopping work. DELETE is always allowed (removing
// data is never blocked).
const ReadOnlyExtension = "x-messora-read-only"

func allowedReadOnly(op *openapi3.Operation, method string) bool {
	if method == http.MethodGet || method == http.MethodHead || method == http.MethodDelete || method == http.MethodOptions {
		return true
	}
	v, _ := op.Extensions[ReadOnlyExtension].(string)
	return v == "allow"
}

// CodeSubscriptionReadOnly is the 402 answer of a read-only subscription.
const CodeSubscriptionReadOnly = "SUBSCRIPTION_READ_ONLY"

// RawBodyExtension marks operations whose body is a streamed file.
const RawBodyExtension = "x-messora-raw-body"

// rawBodyLimit returns the operation's raw-body limit, or 0.
func rawBodyLimit(op *openapi3.Operation) int64 {
	v, ok := op.Extensions[RawBodyExtension]
	if !ok {
		return 0
	}
	switch n := v.(type) {
	case float64:
		return int64(n)
	case int:
		return int64(n)
	case int64:
		return n
	case json.Number:
		i, _ := n.Int64()
		return i
	}
	return 0
}

// ConnectionExtension marks the operations a ClickFix connection's API key
// may call (docs/CLICKFIX.md §4): "allow" once the connection is active,
// "setup" from the start. Every other operation is closed to such a key,
// whatever its scopes; the operations themselves show it the connection's
// open numbers only.
const ConnectionExtension = "x-messora-connection"

// checkConnection refuses what a connection's key may not call (yet).
func checkConnection(p *principal.Principal, op *openapi3.Operation) error {
	if p == nil || p.Connection == nil {
		return nil
	}
	switch v, _ := op.Extensions[ConnectionExtension].(string); {
	case v == "setup", v == "allow" && p.Connection.Active:
		return nil
	case v == "allow":
		return apperr.Forbidden("CONNECTION_NOT_ACTIVE", "Activate the connection first")
	}
	return apperr.Forbidden("CONNECTION_NOT_ALLOWED", "This operation is not available to a connection's key")
}

// Guard is the middleware.
type Guard struct {
	router routers.Router
	o      Options
}

func init() {
	openapi3.DefineStringFormatValidator("email", openapi3.NewCallbackValidator(func(s string) error {
		a, err := mail.ParseAddress(s)
		if err != nil || a.Address != s {
			return errors.New("not a valid e-mail address")
		}
		return nil
	}))
	// Any RFC 9562 version, including the time-ordered v7 IDs Messora uses.
	openapi3.DefineStringFormatValidator("uuid", openapi3.NewRegexpFormatValidator(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`))
}

// Contract is a checked spec with its routes. It is read-only once built,
// so any number of guards may share one.
type Contract struct {
	router routers.Router
}

// New validates the spec (every operation must declare security) and builds
// the guard.
func New(spec *openapi3.T, o Options) (*Guard, error) {
	c, err := NewContract(spec, false)
	if err != nil {
		return nil, err
	}
	return c.Guard(o), nil
}

// Guard is a guard of the contract's operations.
func (c *Contract) Guard(o Options) *Guard {
	if o.MaxBody <= 0 {
		o.MaxBody = 1 << 20
	}
	return &Guard{router: c.router, o: o}
}

// NewContract checks the spec: it is valid OpenAPI and every operation
// declares its security. validated skips the first part (seconds on a spec
// of this size) for a spec that was validated already; the checks of every
// operation still run.
func NewContract(spec *openapi3.T, validated bool) (*Contract, error) {
	if !validated {
		if err := spec.Validate(context.Background()); err != nil {
			return nil, fmt.Errorf("apiguard: invalid spec: %w", err)
		}
	}
	for path, item := range spec.Paths.Map() {
		for method, op := range item.Operations() {
			if op.Security == nil {
				return nil, fmt.Errorf("apiguard: %s %s has no explicit security requirement", method, path)
			}
			if isPublicOp(op) {
				if len(*op.Security) != 0 || hostScope(op) != HostAny || strings.HasPrefix(path, "/platform/") {
					return nil, fmt.Errorf("apiguard: %s %s: %s operations declare security: [] and %s: any", method, path, PublicExtension, HostExtension)
				}
				continue
			}
			if len(*op.Security) == 0 {
				return nil, fmt.Errorf("apiguard: %s %s allows anonymous access; use the panel scheme or %s", method, path, PublicExtension)
			}
			for _, req := range *op.Security {
				if len(req) == 0 {
					return nil, fmt.Errorf("apiguard: %s %s allows anonymous access; use the panel scheme", method, path)
				}
				for scheme := range req {
					if scheme != SchemePanel && scheme != SchemeSession && scheme != SchemeAPIKey && scheme != SchemePlatform && scheme != SchemeMobile {
						return nil, fmt.Errorf("apiguard: %s %s uses unknown scheme %q", method, path, scheme)
					}
					if scheme == SchemeMobile && (len(req) != 1 || !isMobileOp(op) || !strings.HasPrefix(path, "/mobile/auth/")) {
						return nil, fmt.Errorf("apiguard: %s %s: the %s scheme stands alone, on /mobile/auth/ operations marked %s", method, path, SchemeMobile, MobileExtension)
					}
				}
			}
			// Platform operations live on the admin host and only there;
			// nothing else may accept a platform session.
			scope := hostScope(op)
			if scope != HostTenant && scope != HostPlatform && scope != HostAny {
				return nil, fmt.Errorf("apiguard: %s %s has unknown %s %q", method, path, HostExtension, scope)
			}
			if v, ok := op.Extensions[ReadOnlyExtension]; ok && v != "allow" {
				return nil, fmt.Errorf("apiguard: %s %s has %s %v; the only value is allow", method, path, ReadOnlyExtension, v)
			}
			if f := featureOf(op); f != "" && !slices.Contains(entitlements.AllFeatures, f) {
				return nil, fmt.Errorf("apiguard: %s %s has unknown %s %q", method, path, FeatureExtension, f)
			}
			if v, ok := op.Extensions[ConnectionExtension]; ok && v != "allow" && v != "setup" {
				return nil, fmt.Errorf("apiguard: %s %s has %s %v; use allow or setup", method, path, ConnectionExtension, v)
			}
			platformPath := strings.HasPrefix(path, "/platform/")
			if platformPath != (scope == HostPlatform) {
				return nil, fmt.Errorf("apiguard: %s %s: /platform/ operations, and only they, are %s: platform", method, path, HostExtension)
			}
			for _, req := range *op.Security {
				for scheme := range req {
					if (scheme == SchemePlatform) != platformPath && scheme != SchemePanel {
						return nil, fmt.Errorf("apiguard: %s %s: the platform scheme belongs to /platform/ operations", method, path)
					}
					if platformPath && (scheme == SchemeSession || scheme == SchemeAPIKey) {
						return nil, fmt.Errorf("apiguard: %s %s: platform operations accept no workspace credentials", method, path)
					}
				}
			}
		}
	}
	if err := lintMobile(spec); err != nil {
		return nil, err
	}
	router, err := gorillamux.NewRouter(spec)
	if err != nil {
		return nil, err
	}
	return &Contract{router: router}, nil
}

// Middleware wraps the generated API handler.
func (g *Guard) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		route, pathParams, err := g.router.FindRoute(r)
		if err != nil {
			if errors.Is(err, routers.ErrMethodNotAllowed) {
				httpx.MethodNotAllowed(w, r)
				return
			}
			httpx.NotFound(w, r)
			return
		}
		op := route.Operation
		if isPublicOp(op) { // served by its own handler, never here
			httpx.NotFound(w, r)
			return
		}
		if span := trace.SpanFromContext(r.Context()); span.IsRecording() {
			span.SetName(r.Method + " /api/v1" + route.Path)
			span.SetAttributes(attribute.String("http.route", "/api/v1"+route.Path), attribute.String("messora.operation", op.OperationID))
		}
		// Each kind of host serves its own operations: a workspace's
		// address never serves the platform panel and vice versa.
		if err := checkHost(r, hostScope(op)); err != nil {
			httpx.WriteError(w, r, err, g.o.Logger)
			return
		}

		var (
			p   *principal.Principal
			ctx context.Context
		)
		if d := delegated(r.Context()); d != nil {
			p, ctx, err = d, r.Context(), authorizeDelegate(d, *op.Security)
		} else {
			p, ctx, err = g.authorize(r, *op.Security)
		}
		if err != nil {
			httpx.WriteError(w, r, err, g.o.Logger)
			return
		}
		// On the shared app host a tenant operation needs a tenant: the
		// credentials' own, or the workspace an anonymous link names.
		if err := checkTenant(ctx, op); err != nil {
			httpx.WriteError(w, r, err, g.o.Logger)
			return
		}
		if p != nil && p.Mobile() && !isMobileOp(op) {
			httpx.WriteError(w, r, apperr.Forbidden("MOBILE_NOT_AVAILABLE", "This operation is not available in the mobile app"), g.o.Logger)
			return
		}
		if err := checkConnection(p, op); err != nil {
			httpx.WriteError(w, r, err, g.o.Logger)
			return
		}
		if p != nil {
			ctx = principal.With(ctx, p)
			// The embedded spec may change the case of operation IDs.
			if p.MFAPending && !slices.ContainsFunc(g.o.MFAEnrolmentOps, func(id string) bool { return strings.EqualFold(id, op.OperationID) }) {
				httpx.WriteError(w, r, apperr.Forbidden("MFA_SETUP_REQUIRED", "Set up two-factor authentication to continue"), g.o.Logger)
				return
			}
			// A read-only support session changes nothing (sign-out aside).
			if p.ReadOnly() && r.Method != http.MethodGet && r.Method != http.MethodHead && !slices.ContainsFunc(readOnlyOps, func(id string) bool { return strings.EqualFold(id, op.OperationID) }) {
				httpx.WriteError(w, r, apperr.Forbidden("SUPPORT_READ_ONLY", "This support session is read-only"), g.o.Logger)
				return
			}
		}
		r = r.WithContext(ctx)

		plan, err := g.plan(ctx, p)
		if err != nil {
			httpx.WriteError(w, r, err, g.o.Logger)
			return
		}
		if err := g.rateLimit(w, r, p, plan); err != nil {
			httpx.WriteError(w, r, err, g.o.Logger)
			return
		}
		if err := g.entitled(w, r, p, plan, featureOf(op)); err != nil {
			httpx.WriteError(w, r, err, g.o.Logger)
			return
		}
		if g.o.ReadOnly != nil && plan != nil && !allowedReadOnly(op, r.Method) && g.o.ReadOnly(ctx, tenant.ID(ctx)) {
			httpx.WriteError(w, r, apperr.PaymentRequired(CodeSubscriptionReadOnly,
				"The workspace is read-only until its subscription is paid: reading and exports work, sending and creating do not."), g.o.Logger)
			return
		}

		limit, raw := g.o.MaxBody, rawBodyLimit(op)
		if raw > 0 {
			limit = raw
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		if err := openapi3filter.ValidateRequest(ctx, &openapi3filter.RequestValidationInput{
			Request: r, PathParams: pathParams, Route: route,
			Options: &openapi3filter.Options{AuthenticationFunc: openapi3filter.NoopAuthenticationFunc, MultiError: true,
				ExcludeRequestBody: raw > 0},
		}); err != nil {
			httpx.WriteError(w, r, validationError(err), g.o.Logger)
			return
		}

		// Streamed uploads are not replayable (the body is not buffered).
		if r.Method == http.MethodPost && r.Header.Get("Idempotency-Key") != "" && p != nil && raw == 0 {
			g.idempotent(w, r, p, next)
			return
		}
		next.ServeHTTP(w, r)
	})
}

type delegateKey struct{}

// WithDelegate marks ctx as an in-process call for p, a member already
// authenticated: by an OAuth access token of a connected app (the MCP
// server, internal/modules/mcp) or by the panel session (the in-panel
// assistant, internal/modules/assistant). The guard then serves the
// operation as for p's panel session (the session scheme and its
// permissions; nothing that only the panel or only API keys may call);
// a connected app has the budget and monthly quota of an API key, the
// assistant the member's session budget. A platform admin (p.Platform, the
// admin MCP gate) is served as for a platform session instead, and only on
// platform operations. A context value set by Go code only: no request can
// carry it.
func WithDelegate(ctx context.Context, p *principal.Principal) context.Context {
	return context.WithValue(ctx, delegateKey{}, p)
}

func delegated(ctx context.Context) *principal.Principal {
	p, _ := ctx.Value(delegateKey{}).(*principal.Principal)
	return p
}

// authorizeDelegate checks a delegated member against the operation's
// session alternatives.
func authorizeDelegate(p *principal.Principal, reqs openapi3.SecurityRequirements) error {
	if p.Platform {
		// A platform admin (the admin MCP gate) reaches the platform
		// panel's operations and nothing else.
		for _, req := range reqs {
			if _, ok := req[SchemePlatform]; ok {
				return nil
			}
		}
		return apperr.Forbidden("FORBIDDEN", "This operation is not available to connected apps")
	}
	var missing []string
	session := false
	for _, req := range reqs {
		scopes, ok := req[SchemeSession]
		if !ok || len(req) != 1 {
			continue
		}
		session = true
		if p.Has(scopes...) {
			return nil
		}
		for _, s := range scopes {
			if !p.Has(s) {
				missing = append(missing, s)
			}
		}
	}
	if !session {
		return apperr.Forbidden("FORBIDDEN", "This operation is not available to connected apps")
	}
	slices.Sort(missing)
	return apperr.Forbidden("FORBIDDEN", "Missing permission: "+strings.Join(slices.Compact(missing), ", "))
}

// readOnlyOps change nothing despite their method: a read-only support
// session may call them (signing out, realtime connection tokens).
var readOnlyOps = []string{"logout", "createRealtimeConnectionToken", "createRealtimeSubscriptionToken"}

// checkHost refuses an operation on the wrong kind of host with 404, as if
// it did not exist there.
func checkHost(r *http.Request, scope string) error {
	kind := tenant.HostKindOf(r.Context())
	switch scope {
	case HostAny:
		return nil
	case HostPlatform:
		if kind != tenant.HostAdmin {
			return &apperr.Error{Status: http.StatusNotFound, Code: "NOT_FOUND", Message: "Not found"}
		}
	default:
		if kind == tenant.HostShared {
			return nil // the tenant comes with the credentials (checkTenant)
		}
		if _, ok := tenant.FromCtx(r.Context()); !ok || kind == tenant.HostAdmin || kind == tenant.HostPlatform {
			return errNoWorkspace
		}
	}
	return nil
}

var errNoWorkspace = &apperr.Error{Status: http.StatusNotFound, Code: "TENANT_NOT_FOUND", Message: "There is no Messora workspace at this address"}

// sharedAccountOps are the tenant operations the shared app host serves
// without a tenant: signing in and asking for a password reset belong to
// the account, and choose its workspace themselves (identity).
var sharedAccountOps = []string{"login", "loginMfa", "loginEmailCode", "resendLoginEmailCode", "requestPasswordReset", "startPasskeyLogin", "passkeyLogin",
	"getMobileAuthCapabilities", "mobileLogin", "mobileLoginMfa", "mobileLoginEmailCode", "resendMobileLoginEmailCode",
	"startMobilePasskeyLogin", "mobilePasskeyLogin", "createMobileGoogleNonce", "mobileGoogleLogin",
	"createMobileAppleNonce", "mobileAppleLogin", "refreshMobileSession"}

// checkTenant refuses a tenant operation on the shared app host that ended
// up without a tenant (no credentials and no workspace link), with 404 as
// at an unknown address.
func checkTenant(ctx context.Context, op *openapi3.Operation) error {
	if hostScope(op) != HostTenant || tenant.HostKindOf(ctx) != tenant.HostShared {
		return nil
	}
	if slices.ContainsFunc(sharedAccountOps, func(id string) bool { return strings.EqualFold(id, op.OperationID) }) {
		return nil
	}
	if _, ok := tenant.FromCtx(ctx); !ok {
		return errNoWorkspace
	}
	return nil
}

// errWrongTenant is the error for credentials of another tenant; it looks
// exactly like an unknown token.
func errWrongTenant(isKey bool) error {
	if isKey {
		return apperr.Unauthorized("API_KEY_INVALID", "The API key is invalid, expired or revoked")
	}
	return apperr.Unauthorized("SESSION_INVALID", "Your session has ended. Sign in again.")
}

// authorize evaluates the alternatives of the security requirement (OR of
// ANDs) and returns the authenticated principal, if any, with the context
// the request continues in: on the shared app host a workspace credential
// moves it into its own tenant.
func (g *Guard) authorize(r *http.Request, reqs openapi3.SecurityRequirements) (*principal.Principal, context.Context, error) {
	ctx := r.Context()
	// tctx is ctx moved into the credential's tenant (shared host only).
	tctx := ctx
	token := bearer(r)
	fromPanel := httpx.FromBFF(ctx)

	var (
		authenticated *principal.Principal
		authErr       error
		missing       []string
		panelOnly     bool
	)
	// Authenticate once, lazily, for whichever scheme the token belongs to.
	resolve := func(scheme string) (*principal.Principal, error) {
		isKey := strings.HasPrefix(token, APIKeyPrefix)
		isPlatform := strings.HasPrefix(token, PlatformTokenPrefix)
		isMobile := strings.HasPrefix(token, MobileTokenPrefix)
		switch {
		case token == "":
			return nil, nil
		case scheme == SchemeAPIKey && !isKey, scheme == SchemeSession && (isKey || isPlatform),
			scheme == SchemePlatform && !isPlatform:
			return nil, nil
		case scheme == SchemePlatform && !fromPanel, scheme == SchemeSession && !fromPanel && !isMobile:
			// Panel session tokens are only honoured on the internal
			// network; the mobile app's access tokens from anywhere.
			return nil, nil
		}
		if authenticated != nil || authErr != nil {
			return authenticated, authErr
		}
		switch {
		case isPlatform:
			authenticated, authErr = g.o.Auth.AuthenticatePlatformSession(ctx, token)
			// Platform sessions work on the admin host only.
			if authenticated != nil && (!authenticated.Platform || tenant.HostKindOf(ctx) != tenant.HostAdmin) {
				authenticated, authErr = nil, errWrongTenant(false)
			}
			return authenticated, authErr
		}
		actx := ctx
		if tenant.HostKindOf(ctx) == tenant.HostShared {
			// The shared host names no tenant: the credential's own tenant
			// is authoritative (a workspace link's is ignored), and the
			// credential is then authenticated as at that tenant's address.
			var err error
			if actx, err = g.sharedTenant(ctx, token, isKey); err != nil {
				authErr = err
				return nil, authErr
			}
		}
		if isKey {
			authenticated, authErr = g.o.Auth.AuthenticateAPIKey(actx, token)
		} else {
			authenticated, authErr = g.o.Auth.AuthenticateSession(actx, token)
		}
		// A session or key works only in its own tenant: at that tenant's
		// address, or at the shared host. The lookup already ran as that
		// tenant (row-level security), so a mismatch here means a bug; it
		// is refused all the same.
		if authenticated != nil {
			if want, ok := tenant.FromCtx(actx); !ok || authenticated.TenantID != want || authenticated.Platform {
				authenticated = nil
				authErr = errWrongTenant(isKey)
			}
		}
		if authenticated != nil {
			tctx = actx
		}
		return authenticated, authErr
	}

	for _, req := range reqs {
		ok := true
		var who *principal.Principal
		for scheme, scopes := range req {
			switch scheme {
			case SchemePanel:
				if !fromPanel {
					ok, panelOnly = false, true
				}
			case SchemeMobile:
				// Anonymous: the mobile app's sign-in operations.
			case SchemeSession, SchemeAPIKey, SchemePlatform:
				p, err := resolve(scheme)
				if err != nil || p == nil {
					ok = false
					continue
				}
				if (scheme == SchemeAPIKey) == (p.Kind == principal.KindUser) || (scheme == SchemePlatform) != p.Platform {
					ok = false
					continue
				}
				if !p.Has(scopes...) {
					ok = false
					for _, s := range scopes {
						if !p.Has(s) {
							missing = append(missing, s)
						}
					}
					continue
				}
				who = p
			}
		}
		if ok {
			if who == nil {
				return nil, ctx, nil // an anonymous alternative: the request's own context
			}
			return who, tctx, nil
		}
	}
	switch {
	case authErr != nil:
		return nil, ctx, authErr
	case authenticated != nil && len(missing) > 0:
		slices.Sort(missing)
		return nil, ctx, apperr.Forbidden("FORBIDDEN", "Missing permission: "+strings.Join(slices.Compact(missing), ", "))
	case authenticated != nil:
		return nil, ctx, apperr.Forbidden("FORBIDDEN", "These credentials cannot be used for this operation")
	case strings.HasPrefix(token, APIKeyPrefix) && !acceptsScheme(reqs, SchemeAPIKey):
		return nil, ctx, apperr.Forbidden("FORBIDDEN", "API keys cannot be used for this operation")
	case panelOnly && token == "":
		return nil, ctx, apperr.Forbidden("FORBIDDEN", "This endpoint is only available to the Messora panel")
	default:
		return nil, ctx, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
}

// sharedTenant moves ctx (a request to the shared app host) into the
// tenant of a workspace session or API key. An unknown credential, or one
// of a deleted tenant, is refused like an unknown token; a suspended
// tenant's with 403 TENANT_SUSPENDED, as at its own address.
func (g *Guard) sharedTenant(ctx context.Context, token string, isKey bool) (context.Context, error) {
	if g.o.Tenants == nil {
		return ctx, errWrongTenant(isKey)
	}
	id, err := g.o.Auth.CredentialTenant(ctx, token)
	if err != nil {
		return ctx, err
	}
	if id == uuid.Nil {
		return ctx, errWrongTenant(isKey)
	}
	info, err := g.o.Tenants.ByID(ctx, id)
	switch {
	case errors.Is(err, tenant.ErrSuspended):
		return ctx, apperr.Forbidden("TENANT_SUSPENDED", "This workspace is suspended")
	case errors.Is(err, tenant.ErrUnknownHost):
		return ctx, errWrongTenant(isKey)
	case err != nil:
		return ctx, err
	}
	ctx = tenant.Enter(ctx, info.ID)
	return logger.WithAttrs(ctx, slog.String("tenant_id", info.ID.String())), nil
}

// lintMobile applies the mobile subset's rules (mobileapi.Lint) to the
// spec: no billing or platform operation, nothing only the panel or API
// keys may call.
func lintMobile(spec *openapi3.T) error {
	raw, err := json.Marshal(spec)
	if err != nil {
		return err
	}
	doc, err := mobileapi.Load(raw)
	if err != nil {
		return err
	}
	if problems := mobileapi.Lint(doc); len(problems) > 0 {
		return fmt.Errorf("apiguard: %s: %s", MobileExtension, strings.Join(problems, "; "))
	}
	return nil
}

func acceptsScheme(reqs openapi3.SecurityRequirements, scheme string) bool {
	for _, req := range reqs {
		if _, ok := req[scheme]; ok {
			return true
		}
	}
	return false
}

func bearer(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if len(h) > 7 && strings.EqualFold(h[:7], "bearer ") {
		return strings.TrimSpace(h[7:])
	}
	return ""
}

// plan returns the tenant's plan for a workspace principal; nil for
// anonymous callers, platform sessions, or without a provider.
func (g *Guard) plan(ctx context.Context, p *principal.Principal) (*entitlements.Plan, error) {
	if g.o.Plans == nil || p == nil || p.Platform {
		return nil, nil
	}
	id, ok := tenant.FromCtx(ctx)
	if !ok || tenant.IsSystem(ctx) || tenant.IsPlatform(ctx) {
		return nil, nil
	}
	pl, err := g.o.Plans.Limits(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("apiguard: plan of %s: %w", id, err)
	}
	return &pl, nil
}

// Monthly quota headers on API key responses when the plan has a quota.
const (
	HeaderQuotaLimit     = "X-Messora-Quota-Limit"
	HeaderQuotaRemaining = "X-Messora-Quota-Remaining"
)

// QuotaApproachingAt is the call of the month that reaches 80 % of limit
// (rounded up, at least the first).
func QuotaApproachingAt(limit int64) int64 { return max((limit*80+99)/100, 1) }

// entitled applies the plan's feature flags and the monthly API quota:
// API keys need public_api, an operation with x-messora-feature needs its
// feature, and API key calls count against api_calls_per_month.
func (g *Guard) entitled(w http.ResponseWriter, r *http.Request, p *principal.Principal, plan *entitlements.Plan, feature entitlements.Feature) error {
	if plan == nil {
		return nil
	}
	if p.Kind == principal.KindAPIKey {
		if err := plan.Require(entitlements.PublicAPI); err != nil {
			return err
		}
	}
	// A connected app (MCP) needs the MCP server in the plan.
	metered := p.Kind == principal.KindAPIKey || p.MCP != nil
	if p.MCP != nil {
		if err := plan.Require(entitlements.MCPServer); err != nil {
			return err
		}
	}
	// The in-panel assistant's tool calls need the assistant in the plan
	// (they are paid with AI credits, not counted as API calls).
	if p.Assistant != nil {
		if err := plan.Require(entitlements.AIAssistant); err != nil {
			return err
		}
	}
	if feature != "" {
		if err := plan.Require(feature); err != nil {
			return err
		}
	}
	// Every API key call is counted (the plan page shows the month's
	// calls), and so is every call of a connected app; only a plan with a
	// quota refuses calls past it.
	if !metered || g.o.Limiter == nil {
		return nil
	}
	now := time.Now().UTC()
	month := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	next := month.AddDate(0, 1, 0)
	key := QuotaKey(tenant.ID(r.Context()), now)
	n, err := g.o.Limiter.Count(r.Context(), key, next.Sub(now)+24*time.Hour)
	if err != nil {
		g.o.Logger.WarnContext(r.Context(), "quota counter unavailable; allowing request", "err", err)
		return nil // fail open, like the rate limiter
	}
	if plan.APICallsPerMonth == entitlements.Unlimited {
		return nil
	}
	h := w.Header()
	h.Set(HeaderQuotaLimit, strconv.FormatInt(plan.APICallsPerMonth, 10))
	h.Set(HeaderQuotaRemaining, strconv.FormatInt(max(plan.APICallsPerMonth-n, 0), 10))
	if g.o.OnQuota != nil {
		switch n {
		case QuotaApproachingAt(plan.APICallsPerMonth):
			g.o.OnQuota(r.Context(), n, plan.APICallsPerMonth, month, false)
		case plan.APICallsPerMonth + 1:
			g.o.OnQuota(r.Context(), plan.APICallsPerMonth, plan.APICallsPerMonth, month, true)
		}
	}
	if n <= plan.APICallsPerMonth {
		return nil
	}
	wait := next.Sub(now)
	// The budget headers describe the limit that binds now: the month's.
	h.Set(HeaderRateLimitLimit, strconv.FormatInt(plan.APICallsPerMonth, 10))
	h.Set(HeaderRateLimitRemaining, "0")
	h.Set(HeaderRateLimitReset, strconv.Itoa(ceilSeconds(wait)))
	h.Set(HeaderRateLimitPolicy, fmt.Sprintf("%d;w=%d", plan.APICallsPerMonth, ceilSeconds(next.Sub(month))))
	e := apperr.RateLimited(entitlements.CodeQuotaExceeded, "The workspace's monthly API quota is used up", wait)
	e.Details = []apperr.Detail{{Field: "limit", Code: "api_calls_per_month", Message: strconv.FormatInt(plan.APICallsPerMonth, 10)}}
	return e
}

// rateLimit consumes one request from the caller's budget and reports the
// budget in the RateLimit-* headers (on 429 too, next to Retry-After).
func (g *Guard) rateLimit(w http.ResponseWriter, r *http.Request, p *principal.Principal, plan *entitlements.Plan) error {
	if g.o.Limiter == nil {
		return nil
	}
	// Sessions and API keys count per tenant (messora:t:{<tenant>}:rl:api:…);
	// anonymous callers per IP address across tenants, so moving between
	// tenants' addresses gives no extra budget.
	var key string
	lim := g.o.AnonymousLimit
	switch {
	case p == nil:
		ip := principal.Meta(r.Context()).IP
		if !ip.IsValid() {
			return nil
		}
		key = tenant.GlobalRedisKey("rl:api:anon:" + ip.String())
	case p.Kind == principal.KindAPIKey, p.MCP != nil:
		// A connected app (MCP) has an API key's budget of its own.
		key, lim = tenant.RedisKey(r.Context(), "rl:api:"+p.Key()), g.o.APIKeyLimit
		if plan != nil {
			lim = ratelimit.PerMinute(plan.APIKeyRequestsPerMinute)
		}
	case p.Platform:
		// The admin panel's sessions belong to no tenant.
		key, lim = tenant.GlobalRedisKey("rl:api:platform:"+p.Key()), g.o.SessionLimit
	default:
		key, lim = tenant.RedisKey(r.Context(), "rl:api:"+p.Key()), g.o.SessionLimit
		if plan != nil {
			lim = ratelimit.PerMinute(plan.SessionRequestsPerMinute)
		}
	}
	if lim.Rate == 0 {
		return nil
	}
	res, err := g.o.Limiter.AllowRaw(r.Context(), key, lim)
	if err != nil {
		g.o.Logger.WarnContext(r.Context(), "rate limiter unavailable; allowing request", "err", err)
		return nil // fail open: Redis outages must not take the panel down
	}
	h := w.Header()
	h.Set(HeaderRateLimitLimit, strconv.Itoa(max(lim.Burst, 1)))
	h.Set(HeaderRateLimitRemaining, strconv.Itoa(res.Remaining))
	h.Set(HeaderRateLimitReset, strconv.Itoa(ceilSeconds(res.Reset)))
	h.Set(HeaderRateLimitPolicy, fmt.Sprintf("%d;w=%d", lim.Rate, ceilSeconds(lim.Period)))
	if !res.Allowed {
		return apperr.RateLimited("RATE_LIMITED", "Too many requests", res.RetryAfter)
	}
	return nil
}

func ceilSeconds(d time.Duration) int {
	return int((d + time.Second - 1) / time.Second)
}

// validationError converts kin-openapi errors into a 422 with field details.
// A parameter's schema error points into its value ("" for the value
// itself), so the parameter's name comes first; a body's points into the
// body.
func validationError(err error) error {
	out := &httpx.ValidationErrors{}
	var walk func(e error, param string)
	walk = func(e error, param string) {
		// A MultiError answers errors.As for what its members hold: take it
		// apart before asking for a RequestError or SchemaError.
		var multi openapi3.MultiError
		var re *openapi3filter.RequestError
		var se *openapi3.SchemaError
		if list, ok := e.(openapi3.MultiError); ok { //nolint:errorlint // only an unwrapped list
			for _, m := range list {
				walk(m, param)
			}
			return
		}
		if errors.As(e, &re) {
			if re.Parameter != nil {
				param = re.Parameter.Name
			}
			if errors.As(re.Err, &multi) {
				walk(multi, param)
				return
			}
			if !errors.As(re.Err, &se) {
				out.Add(param, re.Reason)
				return
			}
		}
		if se != nil || errors.As(e, &se) {
			field := strings.Join(se.JSONPointer(), ".")
			if param != "" {
				field = strings.TrimSuffix(param+"."+field, ".")
			}
			out.Add(field, se.Reason)
			return
		}
		if errors.As(e, &multi) {
			walk(multi, param)
			return
		}
		out.Add("", "Invalid request")
	}
	walk(err, "")
	return out
}

// QuotaKey is the Redis counter of a tenant's API key calls in now's
// calendar month (UTC): messora:t:{<tenant>}:quota:api:<yyyymm>.
func QuotaKey(tenantID uuid.UUID, now time.Time) string {
	return tenant.RedisPrefix(tenantID) + "quota:api:" + now.UTC().Format("200601")
}
