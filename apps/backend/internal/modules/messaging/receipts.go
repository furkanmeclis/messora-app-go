package messaging

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	goredis "github.com/redis/go-redis/v9"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// TypeMarkRead is the task that tells WhatsApp the customer's latest message
// of a conversation was read. Its payload names the conversation.
const TypeMarkRead = "whatsapp:mark_read"

const (
	// receiptMaxAge is how old a message may be: Meta refuses receipts for
	// older ones.
	receiptMaxAge = 30 * 24 * time.Hour
	// typingEvery is the shortest time between two typing indicators of a
	// conversation (WhatsApp dismisses one after 25 seconds).
	typingEvery = 20 * time.Second
)

// SetReceipts installs what read receipts need: the Redis that guards the
// typing indicator's pace and the workspace setting "send read receipts"
// (nil: always on).
func (s *Service) SetReceipts(rdb goredis.UniversalClient, enabled func(ctx context.Context) (bool, error)) {
	s.typingRDB, s.receiptsOn = rdb, enabled
}

// ScheduleMarkRead queues the read receipt of a conversation in tx, with
// the change that made the agent read it.
func ScheduleMarkRead(ctx context.Context, tx pgx.Tx, conversationID uuid.UUID) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeMarkRead), map[string]string{"conversation_id": conversationID.String()}, 0)
	return err
}

// MarkRead is the TypeMarkRead task: the newest customer message becomes
// read at WhatsApp (earlier ones with it). A refusal from Meta is logged,
// never retried: the next time an agent opens the conversation tries again.
func (s *Service) MarkRead(ctx context.Context, conversationID uuid.UUID) error {
	return s.notifyCustomer(ctx, conversationID, false)
}

// Typing shows "typing..." to the customer, at most once per 20 seconds per
// conversation. Callers check that the person may reply in the conversation.
// Like the receipt, it marks the latest customer message read, so it
// follows the same workspace setting.
func (s *Service) Typing(ctx context.Context, conversationID uuid.UUID) error {
	return s.notifyCustomer(ctx, conversationID, true)
}

func (s *Service) notifyCustomer(ctx context.Context, conversationID uuid.UUID, typing bool) error {
	if s.receiptsOn != nil {
		on, err := s.receiptsOn(ctx)
		if err != nil {
			return err
		}
		if !on {
			return nil
		}
	}
	conv, err := s.q.GetConversation(ctx, conversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	last, err := s.q.LatestInboundForReceipt(ctx, db.LatestInboundForReceiptParams{ContactID: conv.ContactID, PhoneNumberID: conv.PhoneNumberID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if last.Wamid == nil || time.Since(last.OccurredAt) > receiptMaxAge {
		return nil
	}
	if typing && s.typingRDB != nil {
		// One indicator per conversation and window; the key's expiry is the
		// pace. A Redis problem lets it through rather than blocking typing.
		ok, err := s.typingRDB.SetNX(ctx, tenant.RedisKey(ctx, "typing:"+conversationID.String()), 1, typingEvery).Result()
		if err == nil && !ok {
			return nil
		}
	}
	sender, err := s.ch.SenderFor(ctx, conv.PhoneNumberID)
	if err != nil {
		s.log.WarnContext(ctx, "read receipt: sender not available", "conversation_id", conversationID, "err", err)
		return nil
	}
	if err := s.ch.Client().MarkRead(ctx, sender.PhoneNumber.PhoneNumberID, sender.Token, *last.Wamid, typing); err != nil {
		s.log.WarnContext(ctx, "read receipt not delivered", "conversation_id", conversationID, "typing", typing, "err", err)
	}
	return nil
}
