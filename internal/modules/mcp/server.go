package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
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
		if sess == nil {
			return nil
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
		sess, err := s.authenticate(w, r)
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
	if plan != nil && !plan.Has(entitlements.MCPServer) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "access_denied",
			"error_description": "The workspace's plan does not include the MCP server (" + entitlements.CodeFeatureNotInPlan + ")"})
		return nil, errors.New("plan")
	}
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
	return &callSession{values: apiguard.WithDelegate(principal.With(ctx, p), p), p: p, plan: plan, scopes: row.Scopes, grantID: row.GrantID}, nil
}

func or(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

// allowedTools is the member's tool set now.
func (s *Service) allowedTools(sess *callSession) []*Tool {
	var out []*Tool
	for _, t := range s.o.Catalogue.Tools() {
		if t.Allowed(sess.p, sess.plan, sess.scopes) {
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
		ro := t.ReadOnly()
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
		if !t.Allowed(sess.p, sess.plan, sess.scopes) {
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
	path := t.Path
	for _, name := range t.pathParams {
		v, ok := args[name]
		str := fmt.Sprint(v)
		if !ok || str == "" {
			return toolError("VALIDATION_ERROR", "Missing argument "+name, nil)
		}
		path = strings.ReplaceAll(path, "{"+name+"}", url.PathEscape(str))
	}
	q := url.Values{}
	for _, name := range t.queryParams {
		switch v := args[name].(type) {
		case nil:
		case []any:
			for _, e := range v {
				q.Add(name, fmt.Sprint(e))
			}
		case float64:
			q.Set(name, strconv.FormatFloat(v, 'f', -1, 64))
		default:
			q.Set(name, fmt.Sprint(v))
		}
	}
	target := "/api/v1" + path
	if len(q) > 0 {
		target += "?" + q.Encode()
	}
	var body io.Reader
	if len(t.bodyProps) > 0 {
		b := map[string]any{}
		for _, name := range t.bodyProps {
			if v, ok := args[name]; ok {
				b[name] = v
			}
		}
		raw, err := json.Marshal(b)
		if err != nil {
			return toolError("VALIDATION_ERROR", "The arguments cannot be encoded", nil)
		}
		body = bytes.NewReader(raw)
	}
	// A fresh routing context: the /mcp route's must not steer the API router.
	req, err := http.NewRequestWithContext(context.WithValue(ctx, chi.RouteCtxKey, (*chi.Context)(nil)), t.Method, target, body)
	if err != nil {
		return toolError("VALIDATION_ERROR", err.Error(), nil)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	} else {
		req.Body = http.NoBody // handlers expect a body, as from the server
	}
	req.RemoteAddr = "127.0.0.1:0" // in-process; the client address is in the context
	req.Header.Set("Accept", "application/json")
	if key, ok := args[idempotencyArg].(string); ok && key != "" && t.idempotent {
		req.Header.Set("Idempotency-Key", key)
	}
	rec := &recorder{header: http.Header{}, status: http.StatusOK}
	s.api.ServeHTTP(rec, req)
	_ = s.q.CountOAuthGrantToolCall(sess.values, sess.grantID)
	if rec.truncated {
		return toolError("RESULT_TOO_LARGE", "The answer is too large: ask for fewer items (limit) or narrow the filters", nil)
	}

	var env struct {
		Data  json.RawMessage `json:"data"`
		Meta  map[string]any  `json:"meta"`
		Error *struct {
			Code    string `json:"code"`
			Message string `json:"message"`
			Details any    `json:"details"`
		} `json:"error"`
	}
	_ = json.Unmarshal(rec.body.Bytes(), &env)
	if rec.status >= 400 {
		if env.Error != nil {
			res := toolError(env.Error.Code, env.Error.Message, env.Error.Details)
			if rec.status == http.StatusTooManyRequests {
				res = toolError(env.Error.Code, env.Error.Message+" (retry in "+rec.header.Get("Retry-After")+" s)", env.Error.Details)
			}
			return res
		}
		return toolError("HTTP_"+strconv.Itoa(rec.status), http.StatusText(rec.status), nil)
	}
	if !t.ReadOnly() {
		s.auditCall(sess, t, args, rec.status)
	}
	if rec.status == http.StatusNoContent || len(env.Data) == 0 {
		return &sdk.CallToolResult{Content: []sdk.Content{&sdk.TextContent{Text: `{"ok":true}`}}}
	}
	out := map[string]any{"data": env.Data}
	if c, ok := env.Meta["next_cursor"].(string); ok && c != "" {
		out["next_cursor"] = c
	}
	if total, ok := env.Meta["total"]; ok {
		out["total"] = total
	}
	text, _ := json.Marshal(out)
	if len(text) > maxToolResultBytes {
		text = append(text[:maxToolResultBytes:maxToolResultBytes], []byte("… (truncated: ask for fewer items with limit or filters)")...)
		return &sdk.CallToolResult{Content: []sdk.Content{&sdk.TextContent{Text: string(text)}}}
	}
	return &sdk.CallToolResult{Content: []sdk.Content{&sdk.TextContent{Text: string(text)}}, StructuredContent: out}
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
