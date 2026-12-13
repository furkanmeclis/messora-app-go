package mcp

import (
	"context"
	"net/http"
	"net/url"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The admin gate's token endpoint (docs/MCP.md "Admin gate"): the same
// grants, PKCE, rotation and reuse detection as the workspace gate, on the
// platform_oauth_* tables, for platform admins only.

func (s *Service) adminExchangeCode(ctx context.Context, client db.OauthClient, f url.Values) (tokenResponse, error) {
	ctx = tenant.Platform(ctx)
	code := f.Get("code")
	if !strings.HasPrefix(code, adminCodePrefix) || len(code) > 200 {
		return tokenResponse{}, errInvalidGrant
	}
	var out tokenResponse
	replayed := uuid.Nil
	err := s.tx(ctx, func(q *db.Queries) error {
		c, err := q.GetPlatformOAuthCodeForUpdate(ctx, crypto.HashToken(code))
		if isNoRows(err) {
			return errInvalidGrant
		}
		if err != nil {
			return err
		}
		if c.UsedAt != nil {
			replayed = c.GrantID
			return errInvalidGrant
		}
		if !s.now().Before(c.ExpiresAt) {
			return errInvalidGrant
		}
		g, err := q.GetPlatformOAuthGrant(ctx, c.GrantID)
		if err != nil {
			return err
		}
		if g.ClientID != client.ID || g.RevokedAt != nil {
			return errInvalidGrant
		}
		if f.Get("redirect_uri") != c.RedirectUri {
			return oerr(http.StatusBadRequest, "invalid_grant", "redirect_uri does not match the authorization request")
		}
		if !pkceMatches(f.Get("code_verifier"), c.CodeChallenge) {
			return oerr(http.StatusBadRequest, "invalid_grant", "The PKCE code_verifier does not match")
		}
		if res := f.Get("resource"); res != "" && strings.TrimSuffix(res, "/") != c.Resource {
			return oerr(http.StatusBadRequest, "invalid_target", "The resource does not match the authorization request")
		}
		if err := q.UsePlatformOAuthCode(ctx, c.CodeHash); err != nil {
			return err
		}
		if _, err := s.o.Admins.PlatformAdminPrincipal(ctx, g.UserID); err != nil {
			return errInvalidGrant
		}
		out, err = s.adminIssue(ctx, q, g.ID, c.Scopes)
		return err
	})
	if replayed != uuid.Nil {
		_, _ = s.q.RevokePlatformOAuthGrantTokens(ctx, replayed)
	}
	return out, err
}

func (s *Service) adminRefresh(ctx context.Context, client db.OauthClient, f url.Values) (tokenResponse, error) {
	ctx = tenant.Platform(ctx)
	token := f.Get("refresh_token")
	if !strings.HasPrefix(token, adminRefreshPrefix) || len(token) > 200 {
		return tokenResponse{}, errInvalidGrant
	}
	var out tokenResponse
	reused, reusedBy := uuid.Nil, uuid.Nil
	err := s.tx(ctx, func(q *db.Queries) error {
		t, err := q.GetPlatformOAuthTokenForUpdate(ctx, crypto.HashToken(token))
		if isNoRows(err) {
			return errInvalidGrant
		}
		if err != nil {
			return err
		}
		if t.Kind != "refresh" || t.ClientUuid != client.ID || t.GrantRevokedAt != nil || t.RevokedAt != nil {
			return errInvalidGrant
		}
		if t.UsedAt != nil {
			reused, reusedBy = t.GrantID, t.UserID
			return errInvalidGrant
		}
		if !s.now().Before(t.ExpiresAt) {
			return errInvalidGrant
		}
		if res := f.Get("resource"); res != "" && strings.TrimSuffix(res, "/") != t.Resource {
			return oerr(http.StatusBadRequest, "invalid_target", "The resource does not match the connection")
		}
		if sc := strings.Fields(f.Get("scope")); len(sc) > 0 && (len(sc) != 1 || sc[0] != AdminScope) {
			return oerr(http.StatusBadRequest, "invalid_scope", "A refresh cannot widen the granted scopes")
		}
		if err := q.UsePlatformOAuthRefreshToken(ctx, t.ID); err != nil {
			return err
		}
		if _, err := s.o.Admins.PlatformAdminPrincipal(ctx, t.UserID); err != nil {
			return errInvalidGrant
		}
		out, err = s.adminIssue(ctx, q, t.GrantID, t.Scopes)
		return err
	})
	if reused != uuid.Nil {
		if err := s.tx(ctx, func(q *db.Queries) error {
			if _, err := q.RevokePlatformOAuthGrantTokens(ctx, reused); err != nil {
				return err
			}
			return audit.Record(ctx, q, audit.Entry{Action: adminRefreshReuseAction, EntityType: adminConnectionEntity, EntityID: &reused,
				Actor: &principal.Principal{Kind: principal.KindUser, ID: reusedBy}, Changes: map[string]any{"client": client.Name}})
		}); err != nil {
			s.o.Logger.ErrorContext(ctx, "revoke reused admin refresh token", "err", err)
		}
	}
	return out, err
}

// adminIssue creates an access and a refresh token of grant within q's
// transaction.
func (s *Service) adminIssue(ctx context.Context, q *db.Queries, grantID uuid.UUID, scopes []string) (tokenResponse, error) {
	access, err := crypto.NewToken(adminAccessPrefix)
	if err != nil {
		return tokenResponse{}, err
	}
	refresh, err := crypto.NewToken(adminRefreshPrefix)
	if err != nil {
		return tokenResponse{}, err
	}
	now := s.now()
	if _, err := q.InsertPlatformOAuthToken(ctx, db.InsertPlatformOAuthTokenParams{GrantID: grantID, Kind: "access",
		TokenHash: crypto.HashToken(access), Scopes: scopes, ExpiresAt: now.Add(accessTokenTTL)}); err != nil {
		return tokenResponse{}, err
	}
	if _, err := q.InsertPlatformOAuthToken(ctx, db.InsertPlatformOAuthTokenParams{GrantID: grantID, Kind: "refresh",
		TokenHash: crypto.HashToken(refresh), Scopes: scopes, ExpiresAt: now.Add(adminRefreshTTL)}); err != nil {
		return tokenResponse{}, err
	}
	if err := q.DeleteExpiredPlatformOAuthTokens(ctx, grantID); err != nil {
		return tokenResponse{}, err
	}
	if err := q.DeleteExpiredPlatformOAuthCodes(ctx, grantID); err != nil {
		return tokenResponse{}, err
	}
	return tokenResponse{AccessToken: access, TokenType: "Bearer", ExpiresIn: int(accessTokenTTL.Seconds()), RefreshToken: refresh,
		Scope: strings.Join(scopes, " ")}, nil
}

// adminRevokeToken is RFC 7009 at the admin gate.
func (s *Service) adminRevokeToken(ctx context.Context, client db.OauthClient, token string) error {
	ctx = tenant.Platform(ctx)
	if !strings.HasPrefix(token, adminAccessPrefix) && !strings.HasPrefix(token, adminRefreshPrefix) || len(token) > 200 {
		return nil
	}
	return s.tx(ctx, func(q *db.Queries) error {
		t, err := q.GetPlatformOAuthTokenForUpdate(ctx, crypto.HashToken(token))
		if isNoRows(err) {
			return nil
		}
		if err != nil {
			return err
		}
		if t.ClientUuid != client.ID {
			return nil
		}
		if t.Kind == "refresh" {
			_, err = q.RevokePlatformOAuthGrantTokens(ctx, t.GrantID)
			return err
		}
		return q.RevokePlatformOAuthToken(ctx, t.ID)
	})
}
