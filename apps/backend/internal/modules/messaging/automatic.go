package messaging

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Who answers automatically on a number that is open to a ClickFix
// connection, and the pause of a conversation an agent of either side wrote
// in (docs/CLICKFIX.md §6). On every other number Messora answers, and
// nothing here has an effect.

// The systems that can own a number's automatic replies ("off": nobody).
const (
	OwnerMessora  = "messora"
	OwnerClickfix = "clickfix"
)

// AutomaticReplies is the state of a thread's automatic replies.
type AutomaticReplies struct {
	// Linked: the number is open to an active connection.
	Linked bool
	// AI and Automations are the owners: messora, clickfix or off.
	AI, Automations string
	// Paused: silent for both sides, whoever owns them.
	Paused bool
}

// AIAnswers reports whether Messora's AI answers in the thread by itself.
func (a AutomaticReplies) AIAnswers() bool { return a.AI == OwnerMessora && !a.Paused }

// AutomaticRepliesOf reads the state for a thread.
func AutomaticRepliesOf(ctx context.Context, q *db.Queries, contact, number uuid.UUID) (AutomaticReplies, error) {
	r, err := q.ThreadAutomaticReplies(ctx, db.ThreadAutomaticRepliesParams{ContactID: contact, PhoneNumberID: number})
	if errors.Is(err, pgx.ErrNoRows) {
		return AutomaticReplies{AI: OwnerMessora, Automations: OwnerMessora}, nil
	}
	return AutomaticReplies{Linked: true, AI: r.AiReplies, Automations: r.Automations, Paused: r.Paused}, err
}

// Sender is the person, AI or automation of a connected system that wrote a
// message sent through its connection.
type Sender struct {
	Connection uuid.UUID
	Kind       string // webhooks.KindAgent, KindAI or KindAutomation
	ID         *string
	Name       string
}

// SenderFrom checks the sender of a request: the key of a connection always
// names one, nobody else may.
func SenderFrom(p *principal.Principal, by *api.MessageSender) (*Sender, error) {
	if p == nil || p.Connection == nil {
		if by != nil {
			return nil, apperr.Validation("sender", "Only a connection's key names a sender.")
		}
		return nil, nil
	}
	if by == nil {
		return nil, &apperr.Error{Status: 422, Code: "SENDER_REQUIRED", Message: "Say who wrote the message (sender)."}
	}
	return &Sender{Connection: p.Connection.ID, Kind: string(by.Kind), ID: by.Id, Name: deref(by.Name)}, nil
}

// checkAutomatic refuses an automatic reply where the other side, or nobody,
// answers automatically, and in a paused conversation. The conversation
// stays locked until the message is queued, so a pause finds it.
func checkAutomatic(ctx context.Context, q *db.Queries, in SendInput, contact, number uuid.UUID) error {
	kind, side := in.Automatic, OwnerMessora
	if in.Sender != nil {
		kind, side = in.Sender.Kind, OwnerClickfix
	}
	if kind != webhooks.KindAI && kind != webhooks.KindAutomation {
		return nil
	}
	if _, err := q.LockConversationByThread(ctx, db.LockConversationByThreadParams{ContactID: contact, PhoneNumberID: number}); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	st, err := AutomaticRepliesOf(ctx, q, contact, number)
	if err != nil {
		return err
	}
	owner := st.AI
	if kind == webhooks.KindAutomation {
		owner = st.Automations
	}
	if owner != side {
		return apperr.Conflict("AUTOMATIC_REPLIES_NOT_OWNED", "The automatic replies of this number are not sent from here.")
	}
	if st.Paused {
		return apperr.Conflict("AUTOMATIC_REPLIES_PAUSED", "The automatic replies of this conversation are paused.")
	}
	return nil
}

// StopAutomatic drops the automatic replies of a number that wait to be
// sent although their side may not answer any more: in one thread, or in all
// of them with a nil contact.
func StopAutomatic(ctx context.Context, tx pgx.Tx, q *db.Queries, number uuid.UUID, contact *uuid.UUID) error {
	rows, err := q.StopAutomaticReplies(ctx, db.StopAutomaticRepliesParams{PhoneNumberID: number, ContactID: contact})
	if err != nil {
		return err
	}
	for _, m := range rows {
		if err := announceStatus(ctx, tx, q, m); err != nil {
			return err
		}
	}
	return nil
}

// stopped drops one automatic reply right before it is sent, when its side
// may not answer any more.
func (s *Service) stopped(ctx context.Context, m db.Message) (skipped bool, err error) {
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		rows, err := q.StopAutomaticReplies(ctx, db.StopAutomaticRepliesParams{PhoneNumberID: m.PhoneNumberID, ContactID: &m.ContactID, ID: &m.ID})
		if err != nil || len(rows) == 0 {
			return err
		}
		skipped = true
		return announceStatus(ctx, tx, q, rows[0])
	})
	return skipped, err
}

// AgentHook is told, in the transaction that stores it, about every message
// a person of the company wrote to a customer in the panel or through a
// connection, and its conversation.
type AgentHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message) error

// SetAgentHook registers the agent hook.
func (s *Service) SetAgentHook(h AgentHook) { s.agentHook = h }

// byAgent reports whether in is a person's answer to the customer.
func (in SendInput) byAgent() bool {
	if in.Type == "reaction" || in.Aside {
		return false
	}
	if in.Sender != nil {
		return in.Sender.Kind == webhooks.KindAgent
	}
	return in.Source == "panel"
}

// resumeAutomatic ends the pause of a conversation the customer reopened by
// writing again.
func resumeAutomatic(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation) (db.Conversation, error) {
	c, err := q.ResumeAutomaticReplies(ctx, c.ID)
	if err != nil {
		return c, err
	}
	return c, webhooks.AutomaticRepliesChanged(ctx, tx, c, false, "system", nil)
}
