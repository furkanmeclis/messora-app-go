package messaging

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// Automatic greeting and away messages (docs/AUTO_REPLIES.md). The
// autoreply module decides; messaging leaves out what the decision says a
// message does not start, and starts it later when the message turns out to
// be a real one.

// Consequences of a customer message that may be left out
// (auto_reply_checks.skipped).
const (
	SkipUnread        = "unread"
	SkipNotifications = "notifications"
	SkipCampaign      = "campaign"
	SkipAutomation    = "automation"
)

// AutoReplyHook decides about a new customer text inside the webhook
// transaction, before its conversation changes. nil: nothing to say about
// it, a message like any other.
type AutoReplyHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, newContact bool) (*db.AutoReplyCheck, error)

// DeliveryHook is told inside the webhook transaction that the delivery or
// read time of a message of ours became known.
type DeliveryHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error

// SetAutoReplies registers the autoreply module's hooks.
func (s *Service) SetAutoReplies(inbound AutoReplyHook, delivery DeliveryHook) {
	s.autoReplyHook, s.deliveryHook = inbound, delivery
}

// skipped reports whether one of the consequences is left out for a message.
func skipped(k *db.AutoReplyCheck, what ...string) bool {
	return k != nil && slices.ContainsFunc(what, func(w string) bool { return slices.Contains(k.Skipped, w) })
}

// makesWait reports whether a customer message with this decision makes the
// customer wait for an answer: an automatic one never does, whatever else the
// settings let it do.
func makesWait(k *db.AutoReplyCheck) bool {
	return k == nil || (k.Verdict != AutoReplyAutomatic && !skipped(k, SkipUnread, SkipNotifications))
}

// AutoReplyAutomatic is the verdict of an automatic message.
const AutoReplyAutomatic = "automatic"

// InboundParts are the listeners of the inbound hook a message reaches:
// the AI, the people told about it (tickets) and the response clocks.
type InboundParts struct{ AI, Notify, Clocks bool }

func partsOf(k *db.AutoReplyCheck) InboundParts {
	return InboundParts{AI: !skipped(k, SkipAutomation), Notify: !skipped(k, SkipNotifications), Clocks: makesWait(k)}
}

func (s *Service) callInboundHook(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message, p InboundParts) error {
	if s.inboundHook == nil || p == (InboundParts{}) {
		return nil
	}
	if err := s.inboundHook(ctx, tx, q, conv, m, p); err != nil {
		return fmt.Errorf("inbound hook: %w", err)
	}
	return nil
}

// checkOf is the stored decision about a message (nil: none).
func checkOf(ctx context.Context, q *db.Queries, message uuid.UUID) (*db.AutoReplyCheck, error) {
	k, err := q.GetAutoReplyCheck(ctx, message)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &k, nil
}

// ReleaseInbound starts what was left out for a customer message that turned
// out to be a real one: what, of the Skip… consequences, clocks whether the
// customer waits only now. What routing still holds back goes on with
// ResumeInbound.
func (s *Service) ReleaseInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, row db.Message, newContact, clocks bool, what []string) error {
	if slices.Contains(what, SkipNotifications) && conv.AssigneeID != nil && conv.UnreadCount > 0 {
		if err := notifyAssignee(ctx, tx, q, conv, row); err != nil {
			return err
		}
	}
	held, err := q.InboundDeferred(ctx, row.ID)
	if err != nil {
		return err
	}
	if slices.Contains(what, SkipAutomation) && !held {
		pn, err := q.GetPhoneNumber(ctx, row.PhoneNumberID)
		if err != nil {
			return err
		}
		c, err := q.GetContact(ctx, row.ContactID)
		if err != nil {
			return err
		}
		m := RawInbound(row)
		if err := s.inboundTriggers(ctx, tx, q, pn, c, conv, row, &m, newContact); err != nil {
			return err
		}
	}
	if slices.Contains(what, SkipCampaign) && s.hooks.Inbound != nil {
		if err := s.hooks.Inbound(ctx, tx, q, row); err != nil {
			return fmt.Errorf("campaign reply: %w", err)
		}
	}
	if held {
		return nil
	}
	return s.callInboundHook(ctx, tx, q, conv, row, InboundParts{AI: slices.Contains(what, SkipAutomation),
		Notify: slices.Contains(what, SkipNotifications), Clocks: clocks})
}

// RawInbound is a stored customer message as Meta sent it.
func RawInbound(row db.Message) whatsapp.InboundMessage {
	var m whatsapp.InboundMessage
	if err := json.Unmarshal(row.Payload, &m); err != nil || m.ID == "" {
		m = whatsapp.InboundMessage{Type: row.Type}
		if row.Wamid != nil {
			m.ID = *row.Wamid
		}
	}
	return m
}

func sameTime(a, b *time.Time) bool {
	return a == b || (a != nil && b != nil && a.Equal(*b))
}
