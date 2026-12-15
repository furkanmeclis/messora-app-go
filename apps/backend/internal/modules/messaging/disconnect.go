package messaging

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// Sending through a disconnected account (channels.StatusDisconnected).
// What people, automations and the AI write is held, without a task, until
// the account is connected again (AccountReleased); a campaign's messages
// are held until the campaign resumes. API and partner messages are refused
// when they arrive, and the ones already queued fail at once: their sender
// decides what to do, and a partner's credits go back.

// codeOutsideWindow is the error of a free-form message outside the
// customer's 24-hour window.
const codeOutsideWindow = "OUTSIDE_SERVICE_WINDOW"

// SourceAPI marks a message an API key sent.
const SourceAPI = "api"

// waits reports whether a message of source waits for the reconnect.
func waits(source string) bool { return source != SourceAPI && source != SourcePartner }

// stopDisconnected holds (or fails) a message that is due to be sent
// through a disconnected account and reports whether it did.
func (s *Service) stopDisconnected(ctx context.Context, id uuid.UUID) (stopped bool, err error) {
	d, err := s.q.MessageOnDisconnectedAccount(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		stopped, err = s.stopTx(ctx, tx, q, d.AccountID, id, d.Source, "pending")
		return err
	})
	return stopped, err
}

// stopTx is stopDisconnected for a message in status from (pending, or
// sending when this worker claimed it). The account's row stays locked, so
// a reconnect either comes first (nothing is stopped) or finds the held
// message.
func (s *Service) stopTx(ctx context.Context, tx pgx.Tx, q *db.Queries, account, id uuid.UUID, source, from string) (bool, error) {
	st, err := q.ShareWhatsAppAccountStatus(ctx, account)
	if err != nil || st != channels.StatusDisconnected {
		return false, err
	}
	var m db.Message
	if waits(source) {
		m, err = q.HoldDisconnectedMessage(ctx, db.HoldDisconnectedMessageParams{ID: id, FromStatus: from})
	} else {
		m, err = q.FailDisconnectedMessage(ctx, db.FailDisconnectedMessageParams{ID: id, FromStatus: from,
			ErrorCode: ptr(channels.CodeDisconnected), ErrorTitle: ptr("The WhatsApp account was disconnected before this message was sent.")})
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil // handled meanwhile, or deferred and not due yet
	}
	if err != nil {
		return false, err
	}
	return true, s.settled(ctx, tx, q, m)
}

// claimedOnDisconnected stops a message this worker claimed just as the
// account was disconnected.
func (s *Service) claimedOnDisconnected(ctx context.Context, m db.Message, account uuid.UUID) error {
	stopped := false
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) (err error) {
		stopped, err = s.stopTx(ctx, tx, q, account, m.ID, m.Source, "sending")
		return err
	})
	if err == nil && stopped {
		return nil
	}
	// Connected again already (or a database error): try once more.
	if rerr := s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: m.ID}); rerr != nil || err != nil {
		return errors.Join(err, rerr)
	}
	return &ErrRetry{After: time.Second, Reason: "the account is connected again"}
}

// tokenRefused handles Meta refusing the account's token for a send that
// began at started. The message is not lost: it is tried again later, or
// waits with the others when this refusal disconnected the account.
func (s *Service) tokenRefused(ctx context.Context, m db.Message, account uuid.UUID, e *whatsapp.APIError, started time.Time) error {
	code, title := whatsapp.Classify(e, 0).Code(), truncate(e.Error(), 500)
	again := false
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		again = false
		gone, err := s.ch.TokenRefused(ctx, tx, account, e, started)
		if err != nil {
			return err
		}
		if gone {
			_, err := s.stopTx(ctx, tx, q, account, m.ID, m.Source, "sending")
			return err
		}
		if m.Attempts >= maxSendAttempts {
			// Other messages go out meanwhile: the refusal is about this one.
			if err := q.MarkMessageFailed(ctx, db.MarkMessageFailedParams{ID: m.ID, ErrorCode: &code, ErrorTitle: &title,
				FailureClass: ptr(whatsapp.FailureClassOf(e.Code))}); err != nil {
				return err
			}
			cur, err := q.GetMessage(ctx, m.ID)
			if err != nil {
				return err
			}
			return s.settled(ctx, tx, q, cur)
		}
		again = true
		return q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: m.ID, ErrorCode: &code, ErrorTitle: &title})
	})
	if err != nil {
		// Meta refused it, so it was not sent: put it back.
		_ = s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: m.ID, ErrorCode: &code, ErrorTitle: &title})
		return err
	}
	if again {
		return &ErrRetry{After: channels.TokenRetryAfter, Reason: title}
	}
	return nil
}

// waitedTooLong reports whether a free-form message that did not go out at
// once may no longer be sent: the customer's window closed while it waited.
func (s *Service) waitedTooLong(ctx context.Context, m db.Message) (bool, error) {
	if m.Type == "template" || time.Since(m.CreatedAt) < time.Minute {
		return false, nil // checked when it was queued
	}
	last, err := threadLastInbound(ctx, s.q, m.ContactID, m.PhoneNumberID)
	if err != nil {
		return false, err
	}
	return !WindowOpen(last, time.Now()), nil
}

// AccountDisconnected follows a disconnect in its transaction: queued API
// and partner messages are woken up, so each one fails (and is refunded) in
// a transaction of its own, whatever it was waiting for.
func (s *Service) AccountDisconnected(ctx context.Context, tx pgx.Tx, q *db.Queries, acc db.WhatsappAccount) error {
	ids, err := q.UnsentAPIMessagesOfAccount(ctx, acc.ID)
	if err != nil {
		return err
	}
	for _, id := range ids {
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeSend), SendPayload(id, nil), 0); err != nil {
			return err
		}
	}
	return nil
}

// AccountReleased follows a reconnect in its transaction: the messages that
// waited are sent. Send checks each one again (consent, the window).
func (s *Service) AccountReleased(ctx context.Context, tx pgx.Tx, q *db.Queries, acc db.WhatsappAccount) error {
	held, err := q.ReleaseHeldOfAccount(ctx, acc.ID)
	if err != nil {
		return err
	}
	for _, m := range held {
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeSend), SendPayload(m.ID, m.CampaignID), 0); err != nil {
			return err
		}
	}
	return nil
}
