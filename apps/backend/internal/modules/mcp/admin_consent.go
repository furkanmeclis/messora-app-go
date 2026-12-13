package mcp

import (
	"context"
	"net/url"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The admin gate's consent and connections (docs/MCP.md "Admin gate"):
// served to the admin panel on the admin host (platform operations).

var errAdminGateOff = apperr.NotFound("The admin MCP gate is not available")

func (s *Service) adminReady() error {
	if s.o.AdminCatalogue == nil || s.o.Admins == nil {
		return errAdminGateOff
	}
	return nil
}

// requireAdmin refuses anything but a platform admin with two-factor
// authentication done.
func requireAdmin(p *principal.Principal) error {
	if p == nil || !p.Platform || p.MFAPending {
		return apperr.Forbidden("FORBIDDEN", "Only platform admins with two-factor authentication can connect apps to the admin gate")
	}
	return nil
}

// checkAdminAuthorization is checkAuthorization for the admin gate: one
// scope (admin) and the admin host's MCP address as the resource.
func (s *Service) checkAdminAuthorization(ctx context.Context, in api.OAuthAuthorizationRequest) (authzRequest, error) {
	a, err := s.checkClientRequest(ctx, in)
	if err != nil {
		return a, err
	}
	if sc := strings.Fields(deref(in.Scope)); len(sc) > 0 && (len(sc) != 1 || sc[0] != AdminScope) {
		return a, s.errReturn(ctx, a, "invalid_scope", "The admin gate's only scope is "+AdminScope)
	}
	a.scopes = []string{AdminScope}
	a.resource = s.Endpoint(ctx)
	if r := strings.TrimSuffix(deref(in.Resource), "/"); r != "" && r != a.resource {
		return a, s.errReturn(ctx, a, "invalid_target", "The resource must be the admin gate's MCP address, "+a.resource)
	}
	return a, nil
}

// AdminTools describes the admin tools in the catalogue's order.
func (s *Service) AdminTools() []api.PlatformAdminMCPTool {
	if s.o.AdminCatalogue == nil {
		return nil
	}
	out := make([]api.PlatformAdminMCPTool, 0, len(s.o.AdminCatalogue.Tools()))
	for _, t := range s.o.AdminCatalogue.Tools() {
		out = append(out, api.PlatformAdminMCPTool{Name: t.Name, Title: t.Title, Group: api.PlatformAdminMCPToolGroup(t.Category), ReadOnly: t.ReadOnly()})
	}
	return out
}

// AdminPreview describes the admin gate's consent screen.
func (s *Service) AdminPreview(ctx context.Context, p *principal.Principal, in api.OAuthAuthorizationRequest) (api.PlatformOAuthConsent, error) {
	if err := s.adminReady(); err != nil {
		return api.PlatformOAuthConsent{}, err
	}
	if err := requireAdmin(p); err != nil {
		return api.PlatformOAuthConsent{}, err
	}
	ctx = tenant.Platform(ctx)
	a, err := s.checkAdminAuthorization(ctx, in)
	if err != nil {
		return api.PlatformOAuthConsent{}, err
	}
	out := api.PlatformOAuthConsent{Client: clientInfo(a.client.ClientID, a.client.Name, a.client.ClientUri, []string{a.redirect}),
		Resource: a.resource, Tools: s.AdminTools()}
	rec := recognise(a.client.ClientID, a.client.Name, a.client.RedirectUris)
	out.Client.Verified, out.Client.Brand, out.Client.Claims = rec.Verified, strPtr(rec.Brand), strPtr(rec.Claims)
	out.Admin.Name, out.Admin.Email = p.Name, p.Email
	if _, err := s.q.GetLivePlatformOAuthGrant(ctx, db.GetLivePlatformOAuthGrantParams{UserID: p.ID, ClientID: a.client.ID}); err == nil {
		t := true
		out.Existing = &t
	}
	return out, nil
}

// AdminDecide approves or denies an admin gate authorization request and
// returns where the browser goes.
func (s *Service) AdminDecide(ctx context.Context, p *principal.Principal, in api.OAuthConsentDecision) (string, error) {
	if err := s.adminReady(); err != nil {
		return "", err
	}
	if err := requireAdmin(p); err != nil {
		return "", err
	}
	ctx = tenant.Platform(ctx)
	a, err := s.checkAdminAuthorization(ctx, api.OAuthAuthorizationRequest{ClientId: in.ClientId, RedirectUri: in.RedirectUri,
		ResponseType: in.ResponseType, Scope: in.Scope, State: in.State, CodeChallenge: in.CodeChallenge,
		CodeChallengeMethod: in.CodeChallengeMethod, Resource: in.Resource})
	if err != nil {
		return "", err
	}
	if !in.Approve {
		return s.redirectURL(ctx, a, url.Values{"error": {"access_denied"}, "error_description": {"The admin did not allow access"}}), nil
	}
	code, err := crypto.NewToken(adminCodePrefix)
	if err != nil {
		return "", err
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		_, err := q.GetLivePlatformOAuthGrant(ctx, db.GetLivePlatformOAuthGrantParams{UserID: p.ID, ClientID: a.client.ID})
		again := err == nil
		if err != nil && !isNoRows(err) {
			return err
		}
		g, err := q.UpsertPlatformOAuthGrant(ctx, db.UpsertPlatformOAuthGrantParams{UserID: p.ID, ClientID: a.client.ID, Scopes: a.scopes, Resource: a.resource})
		if err != nil {
			return err
		}
		if again {
			// Allowed again: the app starts over with the new code; what it
			// held before (tokens, unused codes) ends, and the connection is
			// still the one recorded when it was first allowed.
			if _, err := q.RevokePlatformOAuthGrantTokens(ctx, g.ID); err != nil {
				return err
			}
			if err := q.DeletePlatformOAuthGrantCodes(ctx, g.ID); err != nil {
				return err
			}
		}
		if err := q.InsertPlatformOAuthCode(ctx, db.InsertPlatformOAuthCodeParams{CodeHash: crypto.HashToken(code), GrantID: g.ID,
			RedirectUri: a.redirect, CodeChallenge: a.challenge, Scopes: a.scopes, Resource: a.resource, ExpiresAt: s.now().Add(codeTTL)}); err != nil {
			return err
		}
		if again {
			return nil
		}
		return audit.Record(ctx, q, audit.Entry{Action: adminConnectionCreated, EntityType: adminConnectionEntity, EntityID: &g.ID,
			Changes: map[string]any{"client": a.client.Name, "client_id": a.client.ClientID, "redirect": a.redirect}})
	})
	if err != nil {
		return "", err
	}
	return s.redirectURL(ctx, a, url.Values{"code": {code}}), nil
}

// AdminInfo is the admin gate's address and tools.
func (s *Service) AdminInfo(ctx context.Context) (api.PlatformAdminMCPInfo, error) {
	if err := s.adminReady(); err != nil {
		return api.PlatformAdminMCPInfo{}, err
	}
	return api.PlatformAdminMCPInfo{Endpoint: s.Endpoint(ctx), Tools: s.AdminTools()}, nil
}

// AdminConnections lists every platform admin's connections.
func (s *Service) AdminConnections(ctx context.Context, p *principal.Principal) ([]api.PlatformAdminMCPConnection, error) {
	rows, err := s.q.ListPlatformOAuthAdminGrants(tenant.Platform(ctx))
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformAdminMCPConnection, 0, len(rows))
	for _, g := range rows {
		c := api.PlatformAdminMCPConnection{Id: g.ID, Client: clientInfo(g.ClientKey, g.ClientName, g.ClientUri, g.RedirectUris),
			CreatedAt: g.CreatedAt, LastUsedAt: g.LastUsedAt, ToolCalls: g.ToolCalls, RevokedAt: g.RevokedAt, Mine: p != nil && g.UserID == p.ID}
		if g.RevokedBy != nil {
			rb := api.PlatformAdminMCPConnectionRevokedBy(*g.RevokedBy)
			c.RevokedBy = &rb
		}
		c.Admin.Id, c.Admin.Name, c.Admin.Email = g.UserID, g.UserName, g.UserEmail
		out = append(out, c)
	}
	return out, nil
}

// AdminRevokeConnection ends an admin gate connection (any admin's).
func (s *Service) AdminRevokeConnection(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	ctx = tenant.Platform(ctx)
	return s.tx(ctx, func(q *db.Queries) error {
		g, err := q.GetPlatformOAuthGrant(ctx, id)
		if isNoRows(err) || err == nil && g.RevokedAt != nil {
			return apperr.NotFound("Connection not found")
		}
		if err != nil {
			return err
		}
		by := revokedByUser
		if p == nil || g.UserID != p.ID {
			by = revokedByAdmin
		}
		if _, err := q.RevokePlatformOAuthGrant(ctx, db.RevokePlatformOAuthGrantParams{ID: id, RevokedBy: &by}); err != nil {
			if isNoRows(err) {
				return apperr.NotFound("Connection not found")
			}
			return err
		}
		if _, err := q.RevokePlatformOAuthGrantTokens(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: adminConnectionRevoked, EntityType: adminConnectionEntity, EntityID: &id,
			Changes: map[string]any{"by": by, "admin_id": g.UserID, "client": g.ClientName}})
	})
}
