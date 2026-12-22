package departments

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ActorAutomation is the actor of a transfer an automation step made.
var ActorAutomation = Actor{Type: "automation"}

// TransferTx is the automation step transfer_to_department: Transfer in
// the run's transaction, by the automation. A refusal also writes the
// failed row (on its own) and returns the error.
func (s *Service) TransferTx(ctx context.Context, tx pgx.Tx, q *db.Queries, conversationID, departmentID uuid.UUID, note string) error {
	if err := s.Require(ctx); err != nil {
		return err
	}
	in := TransferInput{DepartmentID: departmentID, Note: strings.TrimSpace(note)}
	if len([]rune(in.Note)) > 2000 {
		return apperr.Validation("note", "A transfer note has at most 2000 characters.")
	}
	if mode, err := s.modeTx(ctx, q); err != nil {
		return err
	} else if !mode {
		return apperr.Conflict("DEPARTMENTS_MODE_OFF", "Finish the departments setup first.")
	}
	c, err := q.LockConversationForRouting(ctx, conversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Conversation not found")
	}
	if err != nil {
		return err
	}
	// A savepoint: a refusal leaves the run's transaction as it was.
	sp, err := tx.Begin(ctx)
	if err != nil {
		return err
	}
	if _, err := s.transfer(ctx, sp, q.WithTx(sp), nil, c, in, ActorAutomation); err != nil {
		_ = sp.Rollback(ctx)
		if lerr := s.failedTransfer(ctx, c, in, ActorAutomation, err); lerr != nil {
			return errors.Join(err, lerr)
		}
		return err
	}
	return sp.Commit(ctx)
}

// AssigneeAllowed reports whether an automation may give c to assignee:
// in Departments mode a conversation of a department goes only to its
// members.
func (s *Service) AssigneeAllowed(ctx context.Context, q *db.Queries, c db.Conversation, assignee uuid.UUID) (bool, error) {
	if c.DepartmentID == nil {
		return true, nil
	}
	if mode, err := s.modeTx(ctx, q); err != nil || !mode {
		return err == nil, err
	}
	return q.IsDepartmentMember(ctx, db.IsDepartmentMemberParams{DepartmentID: *c.DepartmentID, UserID: assignee})
}
