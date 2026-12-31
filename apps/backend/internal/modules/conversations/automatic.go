package conversations

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The automatic replies of numbers that are open to a ClickFix connection
// (docs/CLICKFIX.md §6): Messora's AI is silent where ClickFix or nobody
// answers automatically, and in a conversation an agent of either side
// wrote in, until a person lifts the pause or the customer reopens the
// closed conversation.

// errOtherOwner refuses to give a conversation to the AI.
var errOtherOwner = apperr.Conflict("AUTOMATIC_REPLIES_NOT_OWNED", "Messora's AI does not answer on this number; see the ClickFix connection's settings.")

// automatic is the state of c's automatic replies.
func automatic(ctx context.Context, q *db.Queries, c db.Conversation) (messaging.AutomaticReplies, error) {
	return messaging.AutomaticRepliesOf(ctx, q, c.ContactID, c.PhoneNumberID)
}

// aiMayAct reports whether an AI turn may act in c: answer by itself
// (owned), or draft for the people who write there. A pause leaves the
// drafts.
func aiMayAct(ctx context.Context, q *db.Queries, c db.Conversation, owned bool) (bool, error) {
	a, err := automatic(ctx, q, c)
	if owned {
		return a.AIAnswers(), err
	}
	return a.AI == messaging.OwnerMessora, err
}

// release takes c from the AI without giving it to anybody: something else
// answers there now.
func (s *Service) release(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation) (db.Conversation, error) {
	after, err := q.ReleaseFromAI(ctx, c.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return c, nil
	}
	if err != nil {
		return c, err
	}
	if err := s.dropHeld(ctx, tx, q, after); err != nil {
		return after, err
	}
	if err := s.endTeamQuestion(ctx, tx, q, after, teamQuestionEnd{status: TeamQuestionCancelled}); err != nil {
		return after, err
	}
	return after, realtime.PublishConversationChange(ctx, tx, c, after)
}

// pause silences the automatic replies of c for both sides, drops those that
// wait and tells the connection. Nothing happens on a number without one,
// and in a conversation that is paused already.
func (s *Service) pause(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, actorType string, actorID *uuid.UUID) error {
	a, err := automatic(ctx, q, c)
	if err != nil || !a.Linked || a.Paused {
		return err
	}
	after, err := q.PauseAutomaticReplies(ctx, c.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := s.CancelPendingReply(ctx, tx, q, c.ID); err != nil {
		return err
	}
	if err := messaging.StopAutomatic(ctx, tx, q, c.PhoneNumberID, &c.ContactID); err != nil {
		return err
	}
	if err := realtime.PublishConversation(ctx, tx, after); err != nil {
		return err
	}
	return webhooks.AutomaticRepliesChanged(ctx, tx, after, true, actorType, actorID)
}

// lift ends the pause of c by hand.
func (s *Service) lift(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, p *principal.Principal) (db.Conversation, error) {
	c, err := q.ResumeAutomaticReplies(ctx, c.ID)
	if err != nil {
		return c, err
	}
	if err := realtime.PublishConversation(ctx, tx, c); err != nil {
		return c, err
	}
	return c, webhooks.AutomaticRepliesChanged(ctx, tx, c, false, string(p.Kind), &p.ID)
}

// OnAgentMessage is messaging's agent hook: somebody of the company wrote to
// the customer, in the panel or in ClickFix. An agent of ClickFix has no
// account here, so what the AI had goes to the team, as after an answer from
// the phone.
func (s *Service) OnAgentMessage(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, m db.Message) error {
	if m.ConnectionID != nil {
		if err := s.answeredElsewhere(ctx, tx, q, c, "clickfix"); err != nil {
			return err
		}
		return s.pause(ctx, tx, q, c, string(principal.KindAPIKey), m.CreatedBy)
	}
	// A person's answer, from the question's card or the chat, settles it.
	if err := s.endTeamQuestion(ctx, tx, q, c, teamQuestionEnd{status: TeamQuestionAnswered, by: m.CreatedBy, message: &m.ID}); err != nil {
		return err
	}
	return s.pause(ctx, tx, q, c, string(principal.KindUser), m.CreatedBy)
}

// SetAutomaticReplies pauses the automatic replies of a conversation, or
// lets them go on, for both sides.
func (s *Service) SetAutomaticReplies(ctx context.Context, p *principal.Principal, id uuid.UUID, paused bool) error {
	return s.ownershipChange(ctx, p, id, func(tx pgx.Tx, q *db.Queries, c db.Conversation, contact db.Contact) error {
		a, err := automatic(ctx, q, c)
		if err != nil {
			return err
		}
		if !a.Linked {
			return apperr.Conflict("NUMBER_NOT_CONNECTED", "The conversation's number is not open to a ClickFix connection.")
		}
		if a.Paused == paused {
			return nil
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "conversation.automatic_replies", EntityType: "conversation", EntityID: &id,
			Changes: map[string]any{"paused": []any{a.Paused, paused}}}); err != nil {
			return err
		}
		if paused {
			if err := s.pause(ctx, tx, q, c, string(p.Kind), &p.ID); err != nil {
				return err
			}
			_, err := s.release(ctx, tx, q, c)
			return err
		}
		if c, err = s.lift(ctx, tx, q, c, p); err != nil {
			return err
		}
		if c, err = s.startAI(ctx, tx, q, c, contact); err != nil || c.OwnerType != string(OwnerAI) {
			return err
		}
		return s.scheduleUnanswered(ctx, tx, q, c)
	})
}

// OwnerChanged follows a change of who answers automatically on a number, in
// the transaction that makes it: the replies of the side that may not answer
// any more are dropped, those still being written too.
func (s *Service) OwnerChanged(ctx context.Context, tx pgx.Tx, q *db.Queries, number uuid.UUID) error {
	a, err := messaging.AutomaticRepliesOf(ctx, q, uuid.Nil, number)
	if err != nil {
		return err
	}
	if a.AI != messaging.OwnerMessora {
		if err := s.CancelPendingRepliesOfNumber(ctx, tx, q, number); err != nil {
			return err
		}
	}
	if !a.Linked {
		if err := q.ForgetAutomaticRepliesPauses(ctx, []uuid.UUID{number}); err != nil {
			return err
		}
	}
	return messaging.StopAutomatic(ctx, tx, q, number, nil)
}

// startAI gives the AI a conversation it has not decided about yet, as its
// number's profile says: to answer, or to draft for the team. One with an
// open handoff waits for a person.
func (s *Service) startAI(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, contact db.Contact) (db.Conversation, error) {
	if s.ai == nil || contact.AiDisabled || c.AiModeSetAt != nil || c.PendingHandoffID != nil || c.OwnerType != string(OwnerNone) {
		return c, nil
	}
	if a, err := automatic(ctx, q, c); err != nil || !a.AIAnswers() {
		return c, err
	}
	p, ok, _ := s.availability(ctx, c, contact)
	if !ok {
		return c, nil
	}
	next := State{Owner: OwnerAI, Mode: ModeAutoReply}
	kind := activity.HandedToAI
	if !p.AutoReply {
		next, kind = State{Owner: OwnerNone, Mode: ModeSuggest}, activity.AIModeChanged
	}
	c, err := s.persist(ctx, tx, q, c, next, &p.ID, nil, "")
	if err != nil {
		return c, err
	}
	_, err = activity.Record(ctx, tx, q, c.ID, kind, activity.System, activity.Data{"mode": next.Mode, "by": "profile",
		"profile_id": p.ID, "profile_name": p.Name})
	return c, err
}
