package mcp

import (
	"context"
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// authzRequest is a checked authorization request.
type authzRequest struct {
	client    db.OauthClient
	redirect  string
	scopes    []string
	state     string
	challenge string
	resource  string
}

// errNoReturn is an authorization request error the browser cannot be
// sent back with (unknown client, unregistered redirect address): the
// consent page shows it (RFC 6749 §4.1.2.1).
func errNoReturn(code, message string) *apperr.Error {
	return &apperr.Error{Status: http.StatusUnprocessableEntity, Code: code, Message: message}
}

// errReturn is an error the client hears about at its redirect address;
// the details carry that address (field redirect_url).
func (s *Service) errReturn(ctx context.Context, a authzRequest, oauthCode, message string) *apperr.Error {
	return &apperr.Error{Status: http.StatusUnprocessableEntity, Code: "OAUTH_" + strings.ToUpper(oauthCode), Message: message,
		Details: []apperr.Detail{{Field: "redirect_url", Code: oauthCode, Message: s.redirectURL(ctx, a, url.Values{"error": {oauthCode},
			"error_description": {message}})}}}
}

// redirectURL is the client's redirect address with params, the state and
// the issuer (RFC 9207).
func (s *Service) redirectURL(ctx context.Context, a authzRequest, params url.Values) string {
	u, err := url.Parse(a.redirect)
	if err != nil {
		return a.redirect
	}
	q := u.Query()
	for k, v := range params {
		q[k] = v
	}
	if a.state != "" {
		q.Set("state", a.state)
	}
	q.Set("iss", s.origin(ctx))
	u.RawQuery = q.Encode()
	return u.String()
}

func deref(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// checkAuthorization validates the authorization request of the consent
// page against the registered client.
func (s *Service) checkAuthorization(ctx context.Context, in api.OAuthAuthorizationRequest) (authzRequest, error) {
	a, err := s.checkClientRequest(ctx, in)
	if err != nil {
		return a, err
	}
	if sc := strings.Fields(deref(in.Scope)); len(sc) > 0 {
		for _, x := range sc {
			if _, ok := categoryOf(x); !ok {
				return a, s.errReturn(ctx, a, "invalid_scope", "Unknown scope "+x)
			}
		}
		// The catalogue's order, once each.
		for _, c := range Categories {
			if slices.Contains(sc, c.Key) {
				a.scopes = append(a.scopes, c.Key)
			}
		}
	} else {
		a.scopes = CategoryKeys()
	}
	a.resource = s.Endpoint(ctx)
	if r := strings.TrimSuffix(deref(in.Resource), "/"); r != "" && r != a.resource {
		return a, s.errReturn(ctx, a, "invalid_target", "The resource must be this workspace's MCP address, "+a.resource)
	}
	return a, nil
}

// checkClientRequest checks what both gates' authorization requests share:
// the client, its redirect address, the response type and PKCE.
func (s *Service) checkClientRequest(ctx context.Context, in api.OAuthAuthorizationRequest) (authzRequest, error) {
	c, err := s.lookupClient(ctx, in.ClientId)
	if isNoRows(err) {
		return authzRequest{}, errNoReturn("OAUTH_INVALID_CLIENT", "This app is not registered with Messora. Start the connection again from the app.")
	}
	if err != nil {
		return authzRequest{}, err
	}
	a := authzRequest{client: c, state: deref(in.State)}
	redirect := deref(in.RedirectUri)
	if redirect == "" && len(c.RedirectUris) == 1 {
		redirect = c.RedirectUris[0]
	}
	// A metadata document's redirect addresses match exactly: the
	// document is the whole registration, with no loopback port leeway.
	matches := redirectMatches
	if isMetadataClientID(c.ClientID) {
		matches = func(registered, requested string) bool { return registered == requested }
	}
	if redirect == "" || !slices.ContainsFunc(c.RedirectUris, func(r string) bool { return matches(r, redirect) }) {
		return authzRequest{}, errNoReturn("OAUTH_INVALID_REDIRECT_URI", "The app's return address is not one it registered.")
	}
	a.redirect = redirect
	if rt := deref(in.ResponseType); rt != "code" {
		return a, s.errReturn(ctx, a, "unsupported_response_type", "Only response_type=code is supported")
	}
	a.challenge = deref(in.CodeChallenge)
	if a.challenge == "" || len(a.challenge) < 43 || len(a.challenge) > 128 {
		return a, s.errReturn(ctx, a, "invalid_request", "PKCE is required: send code_challenge (S256)")
	}
	if m := deref(in.CodeChallengeMethod); m != "S256" {
		return a, s.errReturn(ctx, a, "invalid_request", "Only code_challenge_method=S256 is supported")
	}
	return a, nil
}

// clientInfo describes a client for the panel.
func clientInfo(clientID, name string, uri *string, redirects []string) api.MCPClientInfo {
	rec := recognise(clientID, name, redirects)
	out := api.MCPClientInfo{ClientId: clientID, Name: name, Verified: rec.Verified, ClientUri: uri}
	if isMetadataClientID(clientID) {
		if u, err := url.Parse(clientID); err == nil {
			out.MetadataHost = &u.Host
		}
	}
	if rec.Brand != "" {
		b := rec.Brand
		out.Brand = &b
	}
	if rec.Claims != "" {
		c := rec.Claims
		out.Claims = &c
	}
	if len(redirects) > 0 {
		if u, err := url.Parse(redirects[0]); err == nil {
			out.RedirectHost = u.Host
			if out.RedirectHost == "" || u.Scheme != "https" && u.Scheme != "http" {
				out.RedirectHost = u.Scheme + "://" + u.Host
			}
		}
	}
	return out
}

// categoryInfo describes the categories keys for p on plan, as a connection
// granted all of them gets them; a tool that needs several of them is
// counted under its own and named in Together, so that the consent screen
// can take it away with the other category.
func (s *Service) categoryInfo(p *principal.Principal, plan *entitlements.Plan, keys []string) ([]api.MCPCategoryInfo, int) {
	out := make([]api.MCPCategoryInfo, 0, len(keys))
	total := 0
	for _, k := range keys {
		c, _ := categoryOf(k)
		n, readOnly := 0, true
		var together []api.MCPToolsTogether
		for _, t := range s.o.Catalogue.Tools() {
			if t.Category != k || !t.Allowed(p, plan, keys) {
				continue
			}
			n++
			readOnly = readOnly && t.ChangesNothing()
			if len(t.AlsoNeeds) == 0 {
				continue
			}
			needs := make([]api.MCPCategory, len(t.AlsoNeeds))
			for i, o := range t.AlsoNeeds {
				needs[i] = api.MCPCategory(o)
			}
			i := slices.IndexFunc(together, func(g api.MCPToolsTogether) bool { return slices.Equal(g.Needs, needs) })
			if i < 0 {
				together, i = append(together, api.MCPToolsTogether{Needs: needs}), len(together)
			}
			together[i].Tools++
		}
		total += n
		// A pack whose every tool needs a feature the plan lacks (AI
		// profiles without AI agents) is not part of the plan.
		inPlan := plan == nil || plan.Has(entitlements.MCPServer) && c.InPlan(plan) &&
			slices.ContainsFunc(s.o.Catalogue.Tools(), func(t *Tool) bool { return t.Category == k && !t.AssistantOnly && t.inPlan(plan) })
		info := api.MCPCategoryInfo{Key: api.MCPCategory(k), InPlan: inPlan, Tools: n, ReadOnly: n == 0 || readOnly}
		if ext := c.extension(); ext != "" {
			info.Extension = &ext
			if plan != nil {
				if st := plan.Extension(ext); st != "" {
					state := api.MCPCategoryInfoExtensionState(st)
					info.ExtensionState = &state
				}
			}
		}
		if len(together) > 0 {
			info.Together = &together
		}
		out = append(out, info)
	}
	return out, total
}

// Preview describes the consent screen of an authorization request.
func (s *Service) Preview(ctx context.Context, p *principal.Principal, in api.OAuthAuthorizationRequest) (api.OAuthConsent, error) {
	a, err := s.checkAuthorization(ctx, in)
	if err != nil {
		return api.OAuthConsent{}, err
	}
	plan, err := s.plan(ctx)
	if err != nil {
		return api.OAuthConsent{}, err
	}
	out := api.OAuthConsent{Client: clientInfo(a.client.ClientID, a.client.Name, a.client.ClientUri, []string{a.redirect}),
		Resource: a.resource, McpInPlan: plan == nil || plan.Has(entitlements.MCPServer)}
	// The client is recognised by every address it registered.
	rec := recognise(a.client.ClientID, a.client.Name, a.client.RedirectUris)
	out.Client.Verified, out.Client.Brand, out.Client.Claims = rec.Verified, strPtr(rec.Brand), strPtr(rec.Claims)
	out.Categories, _ = s.categoryInfo(p, plan, a.scopes)
	out.User.Name, out.User.Email, out.User.Role = p.Name, p.Email, p.RoleKey
	out.Workspace.Id = tenant.ID(ctx)
	if info, err := s.o.Tenants.ByID(ctx, tenant.ID(ctx)); err == nil {
		out.Workspace.Name = info.Name
	}
	if _, err := s.q.GetLiveOAuthGrant(ctx, db.GetLiveOAuthGrantParams{UserID: p.ID, ClientID: a.client.ID}); err == nil {
		t := true
		out.Existing = &t
	}
	return out, nil
}

func strPtr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// Decide approves or denies an authorization request and returns where
// the browser goes.
func (s *Service) Decide(ctx context.Context, p *principal.Principal, in api.OAuthConsentDecision) (string, error) {
	if p.Support != nil {
		return "", apperr.Forbidden("SUPPORT_SESSION_NOT_ALLOWED", "Support sessions cannot connect apps")
	}
	a, err := s.checkAuthorization(ctx, api.OAuthAuthorizationRequest{ClientId: in.ClientId, RedirectUri: in.RedirectUri, ResponseType: in.ResponseType,
		Scope: in.Scope, State: in.State, CodeChallenge: in.CodeChallenge, CodeChallengeMethod: in.CodeChallengeMethod, Resource: in.Resource})
	if err != nil {
		return "", err
	}
	if !in.Approve {
		return s.redirectURL(ctx, a, url.Values{"error": {"access_denied"}, "error_description": {"The member did not allow access"}}), nil
	}
	plan, err := s.plan(ctx)
	if err != nil {
		return "", err
	}
	if plan != nil {
		if err := plan.Require(entitlements.MCPServer); err != nil {
			return "", err
		}
	}
	scopes := a.scopes
	if in.Categories != nil {
		scopes = nil
		for _, c := range Categories {
			if slices.Contains(*in.Categories, api.MCPCategory(c.Key)) {
				if !slices.Contains(a.scopes, c.Key) {
					return "", apperr.Validation("categories", "Only the requested categories can be allowed")
				}
				scopes = append(scopes, c.Key)
			}
		}
	}
	if len(scopes) == 0 {
		return "", apperr.Validation("categories", "Allow at least one category")
	}
	code, err := crypto.NewToken(tokenPrefix(codePrefix, tenant.ID(ctx)))
	if err != nil {
		return "", err
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		g, err := q.UpsertOAuthGrant(ctx, db.UpsertOAuthGrantParams{UserID: p.ID, ClientID: a.client.ID, Scopes: scopes, Resource: a.resource,
			ToolsLevel: ToolsLevel})
		if err != nil {
			return err
		}
		if err := q.InsertOAuthCode(ctx, db.InsertOAuthCodeParams{CodeHash: crypto.HashToken(code), GrantID: g.ID, RedirectUri: a.redirect,
			CodeChallenge: a.challenge, Scopes: scopes, Resource: a.resource, ExpiresAt: s.now().Add(codeTTL)}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: connectionCreated, EntityType: connectionEntity, EntityID: &g.ID,
			Changes: map[string]any{"client": a.client.Name, "client_id": a.client.ClientID, "scopes": scopes, "redirect": a.redirect}})
	})
	if err != nil {
		return "", err
	}
	return s.redirectURL(ctx, a, url.Values{"code": {code}}), nil
}

// Info describes the workspace's MCP address and packs for p.
func (s *Service) Info(ctx context.Context, p *principal.Principal) (api.MCPInfo, error) {
	plan, err := s.plan(ctx)
	if err != nil {
		return api.MCPInfo{}, err
	}
	cats, total := s.categoryInfo(p, plan, CategoryKeys())
	return api.MCPInfo{Endpoint: s.Endpoint(ctx), InPlan: plan == nil || plan.Has(entitlements.MCPServer), Categories: cats, Tools: total}, nil
}

// Connections lists the connected apps: p's own, or everyone's (all).
func (s *Service) Connections(ctx context.Context, p *principal.Principal, all bool) ([]api.MCPConnection, error) {
	var user *uuid.UUID
	if !all {
		user = &p.ID
	} else if !p.Has("api_keys.manage") {
		return nil, apperr.Forbidden("FORBIDDEN", "Missing permission: api_keys.manage")
	}
	rows, err := s.q.ListOAuthGrants(ctx, user)
	if err != nil {
		return nil, err
	}
	out := make([]api.MCPConnection, 0, len(rows))
	for _, g := range rows {
		c := api.MCPConnection{Id: g.ID, Client: clientInfo(g.ClientKey, g.ClientName, g.ClientUri, g.RedirectUris), Scopes: g.Scopes,
			CreatedAt: g.CreatedAt, LastUsedAt: g.LastUsedAt, ToolCalls: g.ToolCalls, RevokedAt: g.RevokedAt, Mine: g.UserID == p.ID}
		if g.RevokedBy != nil {
			rb := api.MCPConnectionRevokedBy(*g.RevokedBy)
			c.RevokedBy = &rb
		}
		c.User.Id, c.User.Name, c.User.Email = g.UserID, g.UserName, g.UserEmail
		out = append(out, c)
	}
	return out, nil
}

// RevokeConnection ends a connection: the member's own, or anyone's with
// api_keys.manage.
func (s *Service) RevokeConnection(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	return s.tx(ctx, func(q *db.Queries) error {
		g, err := q.GetOAuthGrant(ctx, id)
		if isNoRows(err) || err == nil && (g.RevokedAt != nil || g.UserID != p.ID && !p.Has("api_keys.manage")) {
			return apperr.NotFound("Connection not found")
		}
		if err != nil {
			return err
		}
		by := revokedByUser
		if g.UserID != p.ID {
			by = revokedByAdmin
		}
		if _, err := q.RevokeOAuthGrant(ctx, db.RevokeOAuthGrantParams{ID: id, RevokedBy: &by}); err != nil {
			if isNoRows(err) {
				return apperr.NotFound("Connection not found")
			}
			return err
		}
		if _, err := q.RevokeOAuthGrantTokens(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: connectionRevoked, EntityType: connectionEntity, EntityID: &id,
			Changes: map[string]any{"by": by, "member_id": g.UserID, "client": g.ClientName}})
	})
}
