package conversations

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// TypeHeldReply is the task of a reply that waits for its time (docs/AI.md
// "Natural reply speed"): it shows "typing…" and queues itself again, or
// sends. Its payload names the customer message answered. Nothing waits
// inside a worker, and what waits survives a restart.
const TypeHeldReply = "ai:held_reply"

const (
	// typingStep is how often the typing indicator is shown again: WhatsApp
	// takes it away after 25 seconds, and messaging lets one through every 20.
	typingStep = 21 * time.Second
	// dueSlack: a reply this close to its time is sent.
	dueSlack = 300 * time.Millisecond
)

// HeldReplyPayload is the payload of TypeHeldReply.
type HeldReplyPayload struct {
	MessageID uuid.UUID `json:"message_id"`
}

// SetClock replaces the clock of held replies (tests).
func (s *Service) SetClock(now func() time.Time) { s.clock = now }

func (s *Service) now() time.Time {
	if s.clock != nil {
		return s.clock()
	}
	return time.Now()
}

// sendTime is when the reply of a turn goes out: the profile's wait after
// the customer's last message, at most twice the longest wait after the
// first one still unanswered.
func sendTime(t *turn, reply string) time.Time {
	pace := t.profile.ReplyPace
	at := t.msgs[len(t.msgs)-1].CreatedAt.Add(pace.Wait(reply))
	if latest := burstStart(t.msgs).Add(2 * pace.Longest()); latest.Before(at) {
		return latest
	}
	return at
}

// hold keeps a composed reply until its time instead of sending it. Nothing
// is claimed yet: the reply is only sent when the conversation is still as
// it was (HandleHeldReply). held is false when it is time already.
func (s *Service) hold(ctx context.Context, t *turn, reply ai.Reply, usageID *uuid.UUID) (held bool, err error) {
	if t.profile == nil || !t.profile.ReplyPace.On() || len(t.msgs) == 0 || t.msgs[len(t.msgs)-1].Direction != "inbound" {
		return false, nil
	}
	at := sendTime(t, reply.Reply)
	wait := at.Sub(s.now())
	if wait <= dueSlack {
		return false, nil
	}
	raw, err := json.Marshal(reply)
	if err != nil {
		return false, err
	}
	cited := ai.Cited(reply, t.lookups)
	if cited == nil {
		cited = []uuid.UUID{}
	}
	return true, s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversation(ctx, t.conv.ID)
		if err != nil {
			return err
		}
		if err := recordLookups(ctx, tx, q, t); err != nil {
			return err
		}
		ok, err := s.stillWanted(ctx, q, c, t.msgID)
		if err != nil {
			return err
		}
		if !ok {
			return s.dropHeld(ctx, tx, q, c)
		}
		if err := q.HoldAIReply(ctx, db.HoldAIReplyParams{MessageID: t.msgID, ConversationID: c.ID, Reply: raw, Cited: cited, AiUsageID: usageID, SendAt: at}); err != nil {
			return err
		}
		if t.profile.ReplyPace.Typing {
			wait = 0
		}
		return queueHeld(ctx, tx, t.msgID, wait)
	})
}

func queueHeld(ctx context.Context, tx pgx.Tx, message uuid.UUID, in time.Duration) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeHeldReply), HeldReplyPayload{MessageID: message}, in)
	return err
}

// stillWanted reports whether the AI may still answer message id in c, which
// is locked: it answers the conversation, which is open, and the message is
// neither handled nor followed by a newer one (whose turn answers both).
func (s *Service) stillWanted(ctx context.Context, q *db.Queries, c db.Conversation, id uuid.UUID) (bool, error) {
	if c.OwnerType != string(OwnerAI) || c.AiMode != string(ModeAutoReply) || c.Status == "closed" || handled(c, id) {
		return false, nil
	}
	if may, err := aiMayAct(ctx, q, c, true); err != nil || !may {
		return false, err
	}
	latest, err := q.LatestInboundMessage(ctx, db.LatestInboundMessageParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID})
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return latest.ID == id, err
}

// dropHeld forgets what waits in a locked conversation.
func (s *Service) dropHeld(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation) error {
	if err := q.DeleteHeldAIReplies(ctx, c.ID); err != nil {
		return err
	}
	if c.AiStatus != "thinking" {
		return nil
	}
	_, err := s.setAIStatus(ctx, tx, q, c.ID, "idle", "")
	return err
}

// HandleHeldReply is the TypeHeldReply task. Before every step, and in the
// transaction that sends, the reply is checked again: a newer customer
// message, a person who writes or takes over, a closed conversation or
// CancelPendingReply drop it; an AI that was switched off hands the
// conversation to a person, as it does for a new message; the send path
// checks the service window and the consent.
func (s *Service) HandleHeldReply(ctx context.Context, msgID uuid.UUID) error {
	if s.ai == nil || (s.readOnly != nil && s.readOnly(ctx)) {
		return nil
	}
	h, err := s.q.GetHeldAIReply(ctx, msgID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // sent, or no longer wanted
	}
	if err != nil {
		return err
	}
	var (
		wanted bool
		c      db.Conversation
	)
	if err := s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if c, err = q.LockConversation(ctx, h.ConversationID); err != nil {
			return err
		}
		if wanted, err = s.stillWanted(ctx, q, c, msgID); err != nil || wanted {
			return err
		}
		return s.dropHeld(ctx, tx, q, c)
	}); err != nil || !wanted {
		return err
	}
	t := &turn{conv: c, msgID: msgID, usageID: h.AiUsageID, cited: h.Cited, held: true, lang: language(ctx, s.q)}
	if t.contact, err = s.q.GetContact(ctx, c.ContactID); err != nil {
		return err
	}
	if t.msgs, err = s.thread(ctx, c); err != nil {
		return err
	}
	if err := s.ai.AgentsRefusal(ctx); err != nil {
		if !ai.ExtensionInactive(err) {
			return err
		}
		return s.fail(ctx, t, ReasonExtensionInactive, ai.ExtensionState(err))
	}
	prof, ok, why := s.availability(ctx, c, t.contact)
	t.profile = prof
	if !ok {
		return s.fail(ctx, t, ReasonAIError, why)
	}
	if left := h.SendAt.Sub(s.now()); left > dueSlack && prof.ReplyPace.On() {
		if prof.ReplyPace.Typing {
			if err := s.msg.Typing(ctx, c.ID); err != nil {
				s.log.WarnContext(ctx, "typing indicator of an AI reply", "conversation_id", c.ID, "err", err)
			}
			left = min(left, typingStep)
		}
		return s.withTx(ctx, func(tx pgx.Tx, _ *db.Queries) error { return queueHeld(ctx, tx, msgID, left) })
	}
	reply, err := ai.DecodeReply(h.Reply)
	if err != nil {
		return s.fail(ctx, t, ReasonAIError, string(ai.KindInvalidOutput))
	}
	t.intent = reply.Intent
	// The profile may have changed meanwhile.
	d := Decide(reply, *prof, customerBurst(t.msgs), c.AiAskedBack)
	if d.Escalate {
		if asked, err := s.askTeam(ctx, t, reply, d); asked || err != nil {
			return err
		}
		return s.escalate(ctx, t, d.Reason, d.Detail, FallbackSummary(t.msgs, d.Reason, t.intent, t.lang), reply.ExtractedFields)
	}
	return s.send(ctx, t, reply, h.AiUsageID, d)
}

// thread is the part of a conversation an AI turn sees, oldest first, with
// the customer messages to answer last.
func (s *Service) thread(ctx context.Context, c db.Conversation) ([]db.Message, error) {
	rows, err := s.threadRows(ctx, c)
	if err != nil {
		return nil, err
	}
	return unansweredLast(rows, c.AiHandledMessageID), nil
}
