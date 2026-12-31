package conversations

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// What a profile adds to a handoff (ai.HandoffOptions), and the turns that
// need no person at all.

// assignOnHandoff makes the profile's person responsible for a conversation
// nobody is. In a department the department decides; a person who left or may
// no longer read conversations leaves it in the pool.
func (s *Service) assignOnHandoff(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, prof *ai.Profile) (db.Conversation, error) {
	if prof == nil || prof.HandoffOptions == nil || prof.HandoffOptions.AssignTo == nil || c.AssigneeID != nil || c.DepartmentID != nil {
		return c, nil
	}
	to := *prof.HandoffOptions.AssignTo
	if _, err := q.GetAssignableUser(ctx, to); errors.Is(err, pgx.ErrNoRows) {
		return c, nil
	} else if err != nil {
		return c, err
	}
	updated, err := q.SetConversationAssignee(ctx, db.SetConversationAssigneeParams{ID: c.ID, AssigneeID: &to})
	if err != nil {
		return c, err
	}
	if _, err := q.InsertConversationEvent(ctx, db.InsertConversationEventParams{ConversationID: c.ID, Kind: "assigned", ActorType: "system", AssigneeID: &to}); err != nil {
		return c, err
	}
	return updated, webhooks.ConversationChanged(ctx, tx, "assigned", updated, "system", nil)
}

// sendHandoffMessage tells the customer, in the transaction of the handoff,
// what the profile says then.
func (s *Service) sendHandoffMessage(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, prof *ai.Profile, reason Reason, waiting *time.Time) error {
	if prof == nil || prof.HandoffOptions == nil || reason == ReasonWindowClosed {
		return nil
	}
	return s.sendAside(ctx, tx, q, c, prof.HandoffOptions.Message, waiting)
}

// sendAside sends the customer a message of the profile ("" = none) that is
// no answer: they wait on, since waiting. A send that is refused (the window,
// consent) changes nothing about what the transaction does.
func (s *Service) sendAside(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, text string, waiting *time.Time) error {
	if text == "" || c.Status == "closed" || !messaging.WindowOpen(c.LastInboundAt, time.Now()) {
		return nil
	}
	sp, err := tx.Begin(ctx)
	if err != nil {
		return err
	}
	_, err = s.msg.QueueTx(ctx, sp, messaging.SendInput{PhoneNumberID: &c.PhoneNumberID, ContactID: &c.ContactID, Type: "text",
		Text: &whatsapp.Text{Body: text}, Source: "automation", Automatic: webhooks.KindAI, SentBy: activity.ActorSystem})
	if _, refused := apperr.As(err); refused {
		s.log.WarnContext(ctx, "message of the AI profile not sent", "conversation_id", c.ID, "err", err)
		return sp.Rollback(ctx)
	}
	if err != nil {
		return err
	}
	if err := sp.Commit(ctx); err != nil || waiting == nil {
		return err
	}
	if c, err = q.KeepConversationWaiting(ctx, db.KeepConversationWaitingParams{ID: c.ID, Since: *waiting}); err != nil {
		return err
	}
	return realtime.PublishConversation(ctx, tx, c)
}

// answersMachine reports whether a turn that would hand over only because the
// AI has nothing to say answers automatic messages alone
// (docs/AUTO_REPLIES.md): no person needs to look at a greeting.
func (s *Service) answersMachine(ctx context.Context, t *turn, reason Reason) (bool, error) {
	if reason != ReasonNoAnswer && reason != ReasonLowConfidence {
		return false, nil
	}
	var ids []uuid.UUID
	for i := len(t.msgs) - 1; i >= 0 && t.msgs[i].Direction == "inbound"; i-- {
		ids = append(ids, t.msgs[i].ID)
	}
	if len(ids) == 0 {
		return false, nil
	}
	checks, err := s.q.ListAutoReplyChecks(ctx, ids)
	if err != nil || len(checks) < len(ids) {
		return false, err
	}
	for _, k := range checks {
		if k.Verdict != messaging.AutoReplyAutomatic {
			return false, nil
		}
	}
	return true, nil
}

// leave ends a turn without a reply and without a handoff.
func (s *Service) leave(ctx context.Context, t *turn) error {
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, ok, err := s.lockTurn(ctx, tx, q, t, true)
		if err != nil || !ok {
			return err
		}
		_, err = s.setAIStatus(ctx, tx, q, c.ID, "idle", "")
		return err
	})
}
