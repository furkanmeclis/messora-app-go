package connect

import (
	"context"

	"github.com/google/uuid"
)

// AccessQuerier is the part of db.Queries EndAccess needs.
type AccessQuerier interface {
	RevokeConnectionApiKeys(ctx context.Context, connectionID uuid.UUID) (int64, error)
	DeleteConnectionWebhookEndpoints(ctx context.Context, connectionID uuid.UUID) (int64, error)
}

// EndAccess takes back what a connection has in Messora: its keys of the
// public API stop working and the webhook addresses registered with them are
// removed. It runs in the transaction that ends the connection, so access
// never outlives it, whatever the third party answers later.
func EndAccess(ctx context.Context, q AccessQuerier, connection uuid.UUID) error {
	if _, err := q.RevokeConnectionApiKeys(ctx, connection); err != nil {
		return err
	}
	_, err := q.DeleteConnectionWebhookEndpoints(ctx, connection)
	return err
}
