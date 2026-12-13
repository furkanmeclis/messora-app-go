package mcp

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/google/uuid"
	sdk "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apiguard"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// adminInstructions tell the model what the admin gate is.
const adminInstructions = `This is Messora's platform admin gate. Messora is a WhatsApp Business SaaS; you act as the signed-in platform admin.
You can triage server, panel and mobile app errors, work the support inbox, and read companies, users, system health, failed jobs, Google (Search Console, Analytics, conversions, index) and acquisition figures.
A ticket reply that is not internal reaches the customer by e-mail at once: read the ticket with get_ticket first and write in the customer's language. Internal notes are never shown to customers.
Ids are UUIDs: look them up with the list tools first. Every call is recorded in the platform audit log.`

// adminServer is the MCP server of the admin gate: every admin tool, the
// same for every admin (the tools read the admin from the call).
func (s *Service) adminServer() *sdk.Server {
	s.adminOnce.Do(func() {
		srv := sdk.NewServer(&sdk.Implementation{Name: "messora-admin", Title: "Messora Admin", Version: or(s.o.Version, "dev")},
			&sdk.ServerOptions{Instructions: adminInstructions})
		for _, t := range s.o.AdminCatalogue.Tools() {
			ro := t.ReadOnly()
			destructive := false
			openWorld := t.Name == "reply_to_ticket"
			srv.AddTool(&sdk.Tool{Name: t.Name, Title: t.Title, Description: t.description, InputSchema: t.schema,
				Annotations: &sdk.ToolAnnotations{Title: t.Title, ReadOnlyHint: ro, DestructiveHint: &destructive,
					IdempotentHint: ro || t.Method == http.MethodPut, OpenWorldHint: &openWorld}}, s.adminToolHandler(t))
		}
		s.adminSrv = srv
	})
	return s.adminSrv
}

// adminAuthenticate checks the access token of an admin gate request and
// answers failures itself (401 with the RFC 9728 challenge, 429).
func (s *Service) adminAuthenticate(w http.ResponseWriter, r *http.Request) (*callSession, error) {
	ctx := tenant.Platform(r.Context())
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
	unavailable := func(what string, err error) error {
		s.o.Logger.ErrorContext(ctx, "admin mcp "+what, "err", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "temporarily_unavailable"})
		return err
	}
	token := bearer(r)
	if token == "" {
		return nil, challenge("", "")
	}
	if !strings.HasPrefix(token, adminAccessPrefix) || len(token) > 200 {
		return nil, challenge("invalid_token", "The access token is invalid")
	}
	// The per-token budget is spent before any database query, so a flood
	// (made-up tokens included) stops here; the per-connection one below
	// covers a client that holds several tokens.
	if s.adminLimited(ctx, w, "rl:pmcp:t:"+hex.EncodeToString(crypto.HashToken(token)[:16])) {
		return nil, errors.New("rate")
	}
	row, err := s.q.GetPlatformOAuthAccessToken(ctx, crypto.HashToken(token))
	if isNoRows(err) {
		return nil, challenge("invalid_token", "The access token is invalid, expired or revoked")
	}
	if err != nil {
		return nil, unavailable("token", err)
	}
	if strings.TrimSuffix(row.Resource, "/") != origin+EndpointPath {
		return nil, challenge("invalid_token", "The access token was issued for another MCP address")
	}
	p, err := s.o.Admins.PlatformAdminPrincipal(ctx, row.UserID)
	if err != nil {
		return nil, challenge("invalid_token", "The account is no longer a platform admin with two-factor authentication")
	}
	p.PlatformMCP = &principal.MCP{GrantID: row.GrantID, ClientID: row.ClientKey, ClientName: row.ClientName}
	if s.adminLimited(ctx, w, "rl:pmcp:"+row.GrantID.String()) {
		return nil, errors.New("rate")
	}
	ip := principal.Meta(ctx).IP
	ipp := &ip
	if !ip.IsValid() {
		ipp = nil
	}
	_ = s.q.TouchPlatformOAuthGrant(ctx, db.TouchPlatformOAuthGrantParams{ID: row.GrantID, Ip: ipp})
	return &callSession{values: apiguard.WithDelegate(principal.With(ctx, p), p), p: p, scopes: row.Scopes, grantID: row.GrantID}, nil
}

// adminLimited spends one of key's adminCallsPerMinute and answers 429
// when none is left.
func (s *Service) adminLimited(ctx context.Context, w http.ResponseWriter, key string) bool {
	if s.o.Limiter == nil {
		return false
	}
	res, err := s.o.Limiter.AllowRaw(ctx, tenant.GlobalRedisKey(key), ratelimit.PerMinute(adminCallsPerMinute))
	if err != nil || res.Allowed {
		return false
	}
	w.Header().Set("Retry-After", strconv.Itoa(int(res.RetryAfter.Seconds())+1))
	writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "rate_limited", "error_description": "Too many requests"})
	return true
}

func (s *Service) adminToolHandler(t *Tool) sdk.ToolHandler {
	return func(ctx context.Context, req *sdk.CallToolRequest) (*sdk.CallToolResult, error) {
		var sess *callSession
		if ti := req.Extra.TokenInfo; ti != nil {
			sess, _ = ti.Extra["session"].(*callSession)
		}
		if sess == nil || sess.p.PlatformMCP == nil {
			return nil, errors.New("not authenticated")
		}
		var args map[string]any
		if len(req.Params.Arguments) > 0 {
			if err := json.Unmarshal(req.Params.Arguments, &args); err != nil {
				return toolError("VALIDATION_ERROR", "The arguments must be a JSON object", nil), nil
			}
		}
		return s.adminCall(callCtx{Context: ctx, values: sess.values}, sess, t, args), nil
	}
}

// adminCall runs t's platform operation in-process as the admin and
// records the call, reads and failures included.
func (s *Service) adminCall(ctx context.Context, sess *callSession, t *Tool, args map[string]any) *sdk.CallToolResult {
	if s.api == nil {
		return toolError("SERVICE_UNAVAILABLE", "The MCP server is starting", nil)
	}
	out := s.Invoke(ctx, t, args)
	// The call may have changed something (a reply e-mailed) before the
	// client went away: its count and audit entry are written regardless.
	if out.Status != 0 {
		_ = s.q.CountPlatformOAuthGrantToolCall(context.WithoutCancel(sess.values), sess.grantID)
	}
	s.adminAuditCall(sess, t, args, out)
	if out.IsError {
		return &sdk.CallToolResult{IsError: true, Content: []sdk.Content{&sdk.TextContent{Text: out.Text}}}
	}
	res := &sdk.CallToolResult{Content: []sdk.Content{&sdk.TextContent{Text: out.Text}}}
	if out.Structured != nil && out.Text != `{"ok":true}` {
		res.StructuredContent = out.Structured
	}
	return res
}

func (s *Service) adminAuditCall(sess *callSession, t *Tool, args map[string]any, out Outcome) {
	ctx := context.WithoutCancel(sess.values)
	changes := map[string]any{"tool": t.Name, "operation": t.Op, "status": out.Status, "client": sess.p.PlatformMCP.ClientName}
	if out.Code != "" {
		changes["error"] = out.Code
	}
	var target *uuid.UUID
	for _, name := range t.pathParams {
		if id, err := uuid.Parse(fmt.Sprint(args[name])); err == nil {
			target = &id
			break
		}
	}
	err := s.tx(ctx, func(q *db.Queries) error {
		return audit.Record(ctx, q, audit.Entry{Action: adminToolCallAction, EntityType: adminConnectionEntity, EntityID: &sess.grantID,
			Changes: withTarget(changes, target)})
	})
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "audit admin mcp tool call", "tool", t.Name, "err", err)
	}
}
