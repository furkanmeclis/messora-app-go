package mcp

import (
	"context"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// PlatformConnections lists every workspace's connected apps for the
// platform admin panel (platform work: the platform role reads them
// through the platform_access policy).
func (s *Service) PlatformConnections(ctx context.Context, p api.ListPlatformMCPConnectionsParams) (api.PlatformMCPConnectionListResponse, int64, error) {
	ctx = tenant.Platform(ctx)
	limit, page := 50, 1
	if p.Limit != nil {
		limit = *p.Limit
	}
	if p.Page != nil {
		page = *p.Page
	}
	var status, q *string
	if p.Status != nil {
		v := string(*p.Status)
		status = &v
	}
	if p.Q != nil && *p.Q != "" {
		q = p.Q
	}
	var out api.PlatformMCPConnectionListResponse
	rows, err := s.q.PlatformListOAuthGrants(ctx, db.PlatformListOAuthGrantsParams{TenantID: p.TenantId, Status: status, Q: q,
		PageSize: int32(limit), PageOffset: int32((page - 1) * limit)}) //nolint:gosec // bounded by the schema
	if err != nil {
		return out, 0, err
	}
	counts, err := s.q.PlatformCountOAuthGrants(ctx, db.PlatformCountOAuthGrantsParams{TenantID: p.TenantId, Status: status, Q: q})
	if err != nil {
		return out, 0, err
	}
	out.Data = make([]api.PlatformMCPConnection, 0, len(rows))
	for _, g := range rows {
		c := api.PlatformMCPConnection{Id: g.ID, Scopes: g.Scopes, CreatedAt: g.CreatedAt, LastUsedAt: g.LastUsedAt, ToolCalls: g.ToolCalls,
			RevokedAt: g.RevokedAt, RevokedBy: g.RevokedBy}
		c.Tenant.Id, c.Tenant.Name, c.Tenant.Slug = g.TenantID, g.TenantName, g.TenantSlug
		c.Client.ClientId, c.Client.Name, c.Client.Brand = g.ClientKey, g.ClientName, g.ClientBrand
		c.User.Name, c.User.Email = g.UserName, g.UserEmail
		out.Data = append(out.Data, c)
	}
	out.Summary.Active, out.Summary.Tenants, out.Summary.ToolCalls = counts.Active, counts.Tenants, counts.ToolCalls
	return out, counts.Total, nil
}

// PlatformRevoke ends a workspace's connection from the platform admin
// panel; the platform's audit log and the workspace's own record it.
func (s *Service) PlatformRevoke(ctx context.Context, id uuid.UUID) error {
	pctx := tenant.Platform(ctx)
	var tid uuid.UUID
	err := s.tx(pctx, func(q *db.Queries) error {
		row, err := q.PlatformRevokeOAuthGrant(pctx, id)
		if isNoRows(err) {
			return apperr.NotFound("Connection not found")
		}
		if err != nil {
			return err
		}
		tid = row.TenantID
		return audit.Record(pctx, q, audit.Entry{Action: "platform.mcp_connection_revoke", EntityType: connectionEntity, EntityID: &id, Tenant: &tid})
	})
	if err != nil {
		return err
	}
	tctx := tenant.Enter(ctx, tid)
	return s.tx(tctx, func(q *db.Queries) error {
		if _, err := q.RevokeOAuthGrantTokens(tctx, id); err != nil {
			return err
		}
		return audit.RecordInTenant(tctx, q, audit.Entry{Action: connectionRevoked, EntityType: connectionEntity, EntityID: &id,
			Changes: map[string]any{"by": "platform"}})
	})
}
