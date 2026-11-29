package search

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Maintain is the platform job: it (re)applies the index settings and
// removes every document of deleted workspaces. It returns how many
// workspaces it purged. sysPool lists the tenants (platform table).
func Maintain(ctx context.Context, e *Engine, sysPool *pgxpool.Pool) (int, error) {
	if e == nil || !e.Healthy(ctx) {
		return 0, nil // nothing to maintain; the next run tries again
	}
	if err := e.EnsureIndexes(ctx); err != nil {
		return 0, err
	}
	rows, err := sysPool.Query(tenant.System(ctx), `SELECT id FROM tenants WHERE status = 'deleted'`)
	if err != nil {
		return 0, err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
	if err != nil {
		return 0, err
	}
	for _, id := range ids {
		if err := e.PurgeTenant(ctx, id, false); err != nil {
			return 0, err
		}
	}
	return len(ids), nil
}
