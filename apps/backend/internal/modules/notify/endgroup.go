package notify

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
)

// EndGroup marks everybody's unread notifications of kind about one object
// (their GroupKey) read, in tx: it is settled and nobody needs to look.
func EndGroup(ctx context.Context, tx pgx.Tx, kind Kind, group string) error {
	q := db.New(tx)
	rows, err := q.EndGroupNotifications(ctx, db.EndGroupNotificationsParams{Kind: string(kind), GroupKey: group})
	if err != nil {
		return err
	}
	at := time.Now().UTC()
	for _, n := range rows {
		if !n.InApp {
			continue
		}
		unread, err := q.CountUnreadNotifications(ctx, n.UserID)
		if err != nil {
			return err
		}
		if err := realtime.Publish(ctx, tx, realtime.UserChannel(n.UserID), centerEvent{Envelope: realtime.NewEnvelope(TypeNotificationRead),
			NotificationID: &n.ID, UnreadCount: unread, At: at}); err != nil {
			return err
		}
	}
	return nil
}
