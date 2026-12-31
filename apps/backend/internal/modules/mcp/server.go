package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/auth"
	sdk "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apiguard"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// instructions tell the model what the server is.
const instructions = `Messora is a WhatsApp Business platform: contacts, a shared inbox, templates, campaigns, automations, webhooks and a media library.
You act as the signed-in member, with exactly their role's permissions; tools the member may not use are not listed.
Ids are UUIDs: look them up with the list and search tools first. Phone numbers are international (E.164, e.g. +905321234567).
Outside the 24-hour customer service window only approved templates can be sent. Campaigns are created as drafts and only send when scheduled.
Changes are recorded in the workspace's audit log as the member, through this connected app.`

// callSession is one authenticated /mcp request: the member, the plan and
// the connection, with the request's context values (tenant, host,
// client address) for the in-process API calls.
type callSession struct {
	values  context.Context
	p       *principal.Principal
	plan    *entitlements.Plan
	scopes  []string
	level   int64 // the ToolsLevel the member approved
	grantID uuid.UUID
}

type sessionKey struct{}

type cachedServer struct {
	srv *sdk.Server
}

// Handler serves /mcp: the bearer token is checked here, then the
// streamable HTTP transport (stateless: any API replica answers any
// request) runs the MCP server of the member's tool set.
func (s *Service) Handler() http.Handler {
	transport := sdk.NewStreamableHTTPHandler(func(r *http.Request) *sdk.Server {
		sess, _ := r.Context().Value(sessionKey{}).(*callSession)
		switch {
		case sess == nil:
			return nil
		case sess.p.PlatformMCP != nil:
			return s.adminServer()
		}
		return s.serverFor(sess)
	}, &sdk.StreamableHTTPOptions{Stateless: true, JSONResponse: true, DisableLocalhostProtection: true,
		MaxRequestBodyBytes: 1 << 20, PropagateRequestCancellation: true})
	// The SDK hands TokenInfo to every tool call; it carries the session.
	withInfo := auth.RequireBearerToken(func(ctx context.Context, _ string, _ *http.Request) (*auth.TokenInfo, error) {
		sess, _ := ctx.Value(sessionKey{}).(*callSession)
		if sess == nil {
			return nil, auth.ErrInvalidToken
		}
		return &auth.TokenInfo{UserID: sess.p.ID.String(), Scopes: sess.scopes, Expiration: s.now().Add(time.Minute),
			Extra: map[string]any{"session": sess}}, nil
	}, nil)(transport)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authenticate := s.authenticate
		if s.adminHost(r.Context()) {
			if !s.serves(r.Context()) {
				http.NotFound(w, r)
				return
			}
			authenticate = s.adminAuthenticate
		}
		sess, err := authenticate(w, r)
		if err != nil || sess == nil {
			return // answered
		}
		withInfo.ServeHTTP(w, r.WithContext(context.WithValue(sess.values, sessionKey{}, sess)))
	})
}

func bearer(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if len(h) > 7 && strings.EqualFold(h[:7], "bearer ") {
		return strings.TrimSpace(h[7:])
	}
	return ""
}

// authenticate checks the access token of a /mcp request and answers
// failures itself (401 with the RFC 9728 challenge, 403, 429).
func (s *Service) authenticate(w http.ResponseWriter, r *http.Request) (*callSession, error) {
	ctx := r.Context()
	origin := s.origin(ctx)
	challenge := func(code, desc string) error {
		v := fmt.Sprintf(`Bearer resource_metadata=%q`, origin+ResourceMetadataPath+EndpointPath)
		if code != "" {
			v += fmt.Sprintf(`, error=%q, error_description=%q`, code, desc)
		}
		w.Header().Set("WWW-Authenticate", v)
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": or(code, "invalid_request"), "error_description": or(desc, "Authorization required")})
		return errors.New(or(code, "unauthorized"))
	}
	token := bearer(r)
	if token == "" {
		return nil, challenge("", "")
	}
	tid, ok := tokenTenant(token, accessTokenPrefix)
	if !ok {
		return nil, challenge("invalid_token", "The access token is invalid")
	}
	ctx, ok, err := s.enterTokenTenant(ctx, tid)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "mcp tenant", "err", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "temporarily_unavailable"})
		return nil, err
	}
	if !ok {
		return nil, challenge("invalid_token", "The access token is invalid")
	}
	row, err := s.q.GetOAuthAccessToken(ctx, crypto.HashToken(token))
	if isNoRows(err) {
		return nil, challenge("invalid_token", "The access token is invalid, expired or revoked")
	}
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "mcp token", "err", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "temporarily_unavailable"})
		return nil, err
	}
	// Everything below sees only what the connection still has. A token
	// with nothing left answers like a revoked one: its refresh is refused
	// too (invalid_grant), so the app asks the member to connect again.
	if row.Scopes = stillGranted(row.Scopes, row.GrantScopes); len(row.Scopes) == 0 {
		return nil, challenge("invalid_token", "The access token is invalid, expired or revoked")
	}
	// Tokens are for the endpoint they were requested for (RFC 8707): a
	// workspace's own address and the shared address are different
	// resources.
	if strings.TrimSuffix(row.Resource, "/") != origin+EndpointPath {
		return nil, challenge("invalid_token", "The access token was issued for another MCP address")
	}
	p, err := s.o.Members.MemberPrincipal(ctx, row.UserID)
	if e, ok := apperr.As(err); ok && e.Code == "MFA_SETUP_REQUIRED" {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "access_denied", "error_description": e.Message})
		return nil, err
	}
	if err != nil {
		return nil, challenge("invalid_token", "The member is no longer active in this workspace")
	}
	p.MCP = &principal.MCP{GrantID: row.GrantID, ClientID: row.ClientKey, ClientName: row.ClientName}
	plan, err := s.plan(ctx)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "mcp plan", "err", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "temporarily_unavailable"})
		return nil, err
	}
	if plan != nil {
		if err := plan.Require(entitlements.MCPServer); err != nil {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "access_denied", "error_description": denial(err)})
			return nil, errors.New("plan")
		}
	}
	p.MCP.Scopes = grantedPacks(row.Scopes, plan)
	// The endpoint's own flood guard; every tool call is also counted by
	// the API guard against the connection's API key budget.
	if s.o.Limiter != nil && plan != nil {
		lim := ratelimit.PerMinute(max(plan.APIKeyRequestsPerMinute, 1) * endpointBurstFactor)
		res, err := s.o.Limiter.AllowRaw(ctx, tenant.RedisKey(ctx, "rl:mcp:"+row.GrantID.String()), lim)
		if err == nil && !res.Allowed {
			w.Header().Set("Retry-After", strconv.Itoa(int(res.RetryAfter.Seconds())+1))
			writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "rate_limited", "error_description": "Too many requests"})
			return nil, errors.New("rate")
		}
	}
	ip := principal.Meta(ctx).IP
	ipp := &ip
	if !ip.IsValid() {
		ipp = nil
	}
	_ = s.q.TouchOAuthGrant(ctx, db.TouchOAuthGrantParams{ID: row.GrantID, Ip: ipp})
	return &callSession{values: apiguard.WithDelegate(principal.With(ctx, p), p), p: p, plan: plan, scopes: row.Scopes, level: row.ToolsLevel, grantID: row.GrantID}, nil
}

func or(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

// grantedPacks are the packs of scopes that plan includes: what the tools
// follow (Tool.Allowed), for an operation that spans several packs.
// denial is the OAuth error_description of a workspace whose plan refuses
// the MCP server: EXTENSION_NOT_ACTIVE with the mcp extension's state, or
// FEATURE_NOT_IN_PLAN for a plan without the extension system.
func denial(refusal error) string {
	if e, ok := apperr.As(refusal); ok && e.Code == entitlements.CodeExtensionNotActive {
		state := ""
		for _, d := range e.Details {
			if d.Field == "state" {
				state = d.Code
			}
		}
		return "The workspace's MCP extension is not active (" + entitlements.CodeExtensionNotActive + ": " + state + ")"
	}
	return "The workspace's plan does not include the MCP server (" + entitlements.CodeFeatureNotInPlan + ")"
}

func grantedPacks(scopes []string, plan *entitlements.Plan) []string {
	var out []string
	for _, key := range scopes {
		if c, ok := categoryOf(key); ok && c.InPlan(plan) {
			out = append(out, key)
		}
	}
	return out
}

// allows reports whether the connection may use t now: its member approved
// the pack with the tool in it, and Allowed.
func (c *callSession) allows(t *Tool) bool {
	return t.Level <= max(c.level, 1) && t.Allowed(c.p, c.plan, c.scopes)
}

// allowedTools is the member's tool set now.
func (s *Service) allowedTools(sess *callSession) []*Tool {
	var out []*Tool
	for _, t := range s.o.Catalogue.Tools() {
		if sess.allows(t) {
			out = append(out, t)
		}
	}
	return out
}

// serverFor returns the MCP server listing exactly sess's tools. Servers
// are shared by every member with the same tool set (the tools read the
// member from the call).
func (s *Service) serverFor(sess *callSession) *sdk.Server {
	tools := s.allowedTools(sess)
	names := make([]string, len(tools))
	for i, t := range tools {
		names[i] = t.Name
	}
	key := strings.Join(names, ",")
	s.mu.Lock()
	defer s.mu.Unlock()
	if c, ok := s.servers[key]; ok {
		return c.srv
	}
	srv := sdk.NewServer(&sdk.Implementation{Name: "messora", Title: "Messora", Version: or(s.o.Version, "dev")},
		&sdk.ServerOptions{Instructions: instructions})
	for _, t := range tools {
		ro := t.ChangesNothing()
		destructive := false
		openWorld := t.Name == "send_message" || t.Name == "reply_to_conversation" || t.Name == "schedule_campaign" || t.Name == "test_webhook_endpoint"
		srv.AddTool(&sdk.Tool{Name: t.Name, Title: t.Title, Description: t.description, InputSchema: t.schema,
			Annotations: &sdk.ToolAnnotations{Title: t.Title, ReadOnlyHint: ro, DestructiveHint: &destructive,
				IdempotentHint: ro || t.Method == http.MethodPut, OpenWorldHint: &openWorld}}, s.toolHandler(t))
	}
	if len(s.servers) >= defaultServerCacheMax {
		clear(s.servers)
	}
	s.servers[key] = &cachedServer{srv: srv}
	return srv
}

// callCtx carries the values of the /mcp request (tenant, host, client
// address, the delegated member) and the cancellation of the tool call.
type callCtx struct {
	context.Context
	values context.Context
}

func (c callCtx) Value(k any) any { return c.values.Value(k) }

func (s *Service) toolHandler(t *Tool) sdk.ToolHandler {
	return func(ctx context.Context, req *sdk.CallToolRequest) (*sdk.CallToolResult, error) {
		var sess *callSession
		if ti := req.Extra.TokenInfo; ti != nil {
			sess, _ = ti.Extra["session"].(*callSession)
		}
		if sess == nil {
			return nil, errors.New("not authenticated")
		}
		// The tool set is the member's at listing time; the call checks
		// again (a role may change in between).
		if !sess.allows(t) {
			return toolError("FORBIDDEN", "This tool is not available to you in this workspace", nil), nil
		}
		var args map[string]any
		if len(req.Params.Arguments) > 0 {
			if err := json.Unmarshal(req.Params.Arguments, &args); err != nil {
				return toolError("VALIDATION_ERROR", "The arguments must be a JSON object", nil), nil
			}
		}
		return s.call(callCtx{Context: ctx, values: sess.values}, sess, t, args), nil
	}
}

func toolError(code, message string, details any) *sdk.CallToolResult {
	body := map[string]any{"error": map[string]any{"code": code, "message": message}}
	if details != nil {
		body["error"].(map[string]any)["details"] = details
	}
	b, _ := json.Marshal(body)
	return &sdk.CallToolResult{IsError: true, Content: []sdk.Content{&sdk.TextContent{Text: string(b)}}}
}

// call runs t's API operation in-process as the member.
func (s *Service) call(ctx context.Context, sess *callSession, t *Tool, args map[string]any) *sdk.CallToolResult {
	if s.api == nil {
		return toolError("SERVICE_UNAVAILABLE", "The MCP server is starting", nil)
	}
	out := s.Invoke(ctx, t, args)
	if out.Status != 0 {
		_ = s.q.CountOAuthGrantToolCall(sess.values, sess.grantID)
	}
	if out.IsError {
		return &sdk.CallToolResult{IsError: true, Content: []sdk.Content{&sdk.TextContent{Text: out.Text}}}
	}
	if !t.ReadOnly() {
		s.auditCall(sess, t, args, out.Status)
	}
	res := &sdk.CallToolResult{Content: []sdk.Content{&sdk.TextContent{Text: out.Text}}}
	if out.Structured != nil && out.Text != `{"ok":true}` {
		res.StructuredContent = out.Structured
	}
	return res
}

// auditCall records a changing tool call in the workspace's audit log:
// the member is the actor, the entry names the connected app (via mcp).
func (s *Service) auditCall(sess *callSession, t *Tool, args map[string]any, status int) {
	ctx := sess.values
	changes := map[string]any{"tool": t.Name, "operation": t.Op, "status": status, "client": sess.p.MCP.ClientName}
	var entity *uuid.UUID
	for _, name := range t.pathParams {
		if id, err := uuid.Parse(fmt.Sprint(args[name])); err == nil {
			entity = &id
			changes[name] = id
			break
		}
	}
	err := s.tx(ctx, func(q *db.Queries) error {
		return audit.RecordInTenant(ctx, q, audit.Entry{Action: toolCallAction, EntityType: connectionEntity, EntityID: &sess.grantID,
			Changes: withTarget(changes, entity)})
	})
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "audit mcp tool call", "tool", t.Name, "err", err)
	}
}

func withTarget(m map[string]any, id *uuid.UUID) map[string]any {
	if id != nil {
		m["target_id"] = id.String()
	}
	return m
}

// recorder captures the in-process API response.
type recorder struct {
	header http.Header
	status int
	body   bytes.Buffer
	wrote  bool
	// truncated: the answer was larger than a tool result may be.
	truncated bool
}

func (r *recorder) Header() http.Header { return r.header }
func (r *recorder) WriteHeader(code int) {
	if !r.wrote {
		r.status, r.wrote = code, true
	}
}
func (r *recorder) Write(b []byte) (int, error) {
	r.wrote = true
	if r.body.Len()+len(b) > 4*maxToolResultBytes {
		r.truncated = true // a huge answer is dropped; the tool says so
		return len(b), nil
	}
	return r.body.Write(b)
}
