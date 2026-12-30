package departments

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// AssignContact gives the contact's open conversations to the member who
// looks after them in a connected system (docs/EXTENSIONS.md §13.8):
// without reassign only those nobody has. It implements the extensions
// runtime's Assigner.
func (s *Service) AssignContact(ctx context.Context, contact, user uuid.UUID, reassign bool) error {
	rows, err := db.New(s.pool).OpenConversationsOfContact(ctx, contact)
	if err != nil {
		return err
	}
	for _, r := range rows {
		if r.AssigneeID != nil && (!reassign || *r.AssigneeID == user) {
			continue
		}
		if err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			c, err := q.LockConversationForRouting(ctx, r.ID)
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			if err != nil {
				return err
			}
			return s.AssignMember(ctx, tx, q, c, user, reassign)
		}); err != nil {
			return err
		}
	}
	return nil
}

// AssignMember gives one locked, open conversation to user inside the
// caller's transaction, with the history, the webhook and the notification
// of any assignment. Nothing happens when the member cannot read
// conversations, when somebody else has it (without reassign) and, in
// Departments mode, when the member is not in the conversation's department
// or it has none yet.
func (s *Service) AssignMember(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, user uuid.UUID, reassign bool) error {
	if c.Status != "open" || (c.AssigneeID != nil && (!reassign || *c.AssigneeID == user)) {
		return nil
	}
	if _, err := q.GetAssignableUser(ctx, user); errors.Is(err, pgx.ErrNoRows) {
		return nil
	} else if err != nil {
		return err
	}
	mode, err := s.modeTx(ctx, q)
	if err != nil {
		return err
	}
	if mode {
		if c.DepartmentID == nil {
			return nil
		}
		if ok, err := s.AssigneeAllowed(ctx, q, c, user); err != nil || !ok {
			return err
		}
	}
	_, err = s.assignTo(ctx, tx, q, c, user, Actor{Type: "system"})
	return err
}
