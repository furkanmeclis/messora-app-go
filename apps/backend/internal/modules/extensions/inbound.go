package extensions

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// copyAge is how old the copy of a contact's record may be before a new
// message of the contact has it read again.
const copyAge = 24 * time.Hour

// AssignFunc gives a locked conversation to a member (departments.AssignMember).
type AssignFunc func(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, user uuid.UUID, reassign bool) error

// OnInbound follows a customer's message (docs/EXTENSIONS.md §13.8): a
// contact whose record was never read from a connected system, or not
// lately, has it read by messora-extensions, and a conversation nobody has
// goes to the member who looks after the contact there (setting
// assign_representative). It only writes to the database.
func (s *Service) OnInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, assign AssignFunc) error {
	cards, err := s.cards(ctx, q)
	if err != nil || len(cards) == 0 {
		return err
	}
	for _, cc := range cards {
		if cc.row.Status != connect.StatusActive {
			continue
		}
		got, err := q.GetExtensionContact(ctx, db.GetExtensionContactParams{ConnectionID: cc.row.ID, ContactID: c.ContactID})
		if err == nil && time.Since(got.SyncedAt) < copyAge {
			continue
		}
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if _, err := queueRefresh(ctx, tx, q, cc.row.ID, c.ContactID); err != nil {
			return err
		}
	}
	if c.AssigneeID != nil || assign == nil {
		return nil
	}
	user, err := q.ExtensionAssignee(ctx, c.ContactID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	return assign(ctx, tx, q, c, user, false)
}

// queueRefresh asks messora-extensions to read a contact's record; the
// operation that was waiting already is answered instead of a second one.
func queueRefresh(ctx context.Context, tx pgx.Tx, q *db.Queries, connection, contact uuid.UUID) (uuid.UUID, error) {
	op, err := q.InsertExtensionRefresh(ctx, db.InsertExtensionRefreshParams{ConnectionID: connection, ContactID: contact})
	if errors.Is(err, pgx.ErrNoRows) {
		return q.PendingExtensionRefresh(ctx, db.PendingExtensionRefreshParams{ConnectionID: connection, ContactID: contact})
	}
	if err != nil {
		return uuid.Nil, err
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(connect.TypeOperation), connect.OperationTask{ConnectionID: connection, OperationID: op.ID}, 0)
	return op.ID, err
}

// cardConnection is a connection whose extension has a contact card.
type cardConnection struct {
	row    db.ListCardConnectionsRow
	v      version
	points registry.Contributions
	card   *registry.Card
}

// cards are the workspace's connections with a contact card.
func (s *Service) cards(ctx context.Context, q *db.Queries) ([]cardConnection, error) {
	rows, err := q.ListCardConnections(ctx)
	if err != nil {
		return nil, err
	}
	var out []cardConnection
	for _, r := range rows {
		row, err := q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: r.ExtensionKey, Version: r.Version})
		if err != nil {
			return nil, err
		}
		pts, err := registry.ParseContributions(row.Manifest)
		if err != nil || pts.Card() == nil {
			continue
		}
		v, err := decode(row)
		if err != nil {
			continue
		}
		out = append(out, cardConnection{row: r, v: v, points: pts, card: pts.Card()})
	}
	return out, nil
}
