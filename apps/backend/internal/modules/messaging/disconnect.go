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

// TypeStopDisconnected is the task that fails one queued API or partner
// message after a disconnect (AccountDisconnected). It is not a send: a
// second send task would take a message another worker is sending for one
// that was interrupted.
const TypeStopDisconnected = "whatsapp:stop_disconnected"

// StopDisconnected is the TypeStopDisconnected task. A message on its way,
// or of an account that is connected again, is left to its own task.
func (s *Service) StopDisconnected(ctx context.Context, id uuid.UUID) error {
	_, err := s.stopDisconnected(ctx, id)
	return err
}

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
		m, err = q.HoldDisconnectedMessage(ctx, db.HoldDisconnectedMessageParams{ID: id, FromStatus: from, AccountID: account})
	} else {
		m, err = q.FailDisconnectedMessage(ctx, db.FailDisconnectedMessageParams{ID: id, FromStatus: from, AccountID: account,
			ErrorCode: ptr(channels.CodeDisconnected), ErrorTitle: ptr("The WhatsApp account was disconnected before this message was sent.")})
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil // handled meanwhile, deferred and not due yet, or its number moved to another account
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

// claimedWithoutToken stops a message this worker claimed for an account
// that has no token: it waits like on any disconnected account.
func (s *Service) claimedWithoutToken(ctx context.Context, m db.Message, account uuid.UUID) error {
	err := s.tx(ctx, func(tx pgx.Tx, _ *db.Queries) error { return s.ch.TokenMissing(ctx, tx, account) })
	if err != nil {
		return errors.Join(err, s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: m.ID}))
	}
	return s.claimedOnDisconnected(ctx, m, account)
}

// tokenRefused handles Meta refusing the account's token for a send that
// began at started. The message is not lost: it is tried again later, waits
// with the others when the account is disconnected, or fails alone when Meta
// says the token works. While Meta says nothing it waits; an API or partner
// message only until it is a day old, then its sender is told and the
// credits go back.
func (s *Service) tokenRefused(ctx context.Context, m db.Message, account uuid.UUID, e *whatsapp.APIError, started time.Time) error {
	se := whatsapp.Classify(e, 0)
	code, title := se.Code(), truncate(e.Error(), 500)
	fail := func(tx pgx.Tx, q *db.Queries, from string) error {
		failed, err := q.FailRefusedMessage(ctx, db.FailRefusedMessageParams{ID: m.ID, FromStatus: from, ErrorCode: &code, ErrorTitle: &title,
			FailureClass: ptr(whatsapp.FailureClassOf(e.Code))})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // handled meanwhile
		}
		if err != nil {
			return err
		}
		return s.settled(ctx, tx, q, failed)
	}
	// What an API or partner sender is not told for a day, fails.
	overdue := !waits(m.Source) && time.Since(m.CreatedAt) > channels.TokenErrorWindow
	var v channels.TokenVerdict
	done := false
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) (err error) {
		if v, err = s.ch.TokenRefused(ctx, tx, account, e, started); err != nil {
			return err
		}
		switch {
		case v.State == channels.TokenLost:
			if done, err = s.stopTx(ctx, tx, q, account, m.ID, m.Source, "sending"); err != nil || done {
				return err
			}
		case v.State == channels.TokenDoubted && m.Attempts >= maxSendAttempts:
			// Other messages go out meanwhile: the refusal is about this one.
			done = true
			return fail(tx, q, "sending")
		case v.State == channels.TokenUnconfirmed && overdue:
			done = true
			return fail(tx, q, "sending")
		}
		// It was not sent. It is put back before Meta is asked, so it is not
		// taken for one that was interrupted if this worker stops now.
		return q.ReleaseRefusedMessage(ctx, db.ReleaseRefusedMessageParams{ID: m.ID, ErrorCode: &code, ErrorTitle: &title,
			Uncounted: v.State != channels.TokenDoubted})
	})
	if err != nil {
		_ = s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: m.ID, ErrorCode: &code, ErrorTitle: &title})
		return err
	}
	if v.State == channels.TokenAsk {
		probe := s.ch.ProbeToken(ctx, account)
		err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) (err error) {
			if v, err = s.ch.SettleProbe(ctx, tx, account, probe); err != nil {
				return err
			}
			switch v.State {
			case channels.TokenLost:
				done, err = s.stopTx(ctx, tx, q, account, m.ID, m.Source, "pending")
			case channels.TokenWorks:
				done, err = true, fail(tx, q, "pending")
			case channels.TokenUnconfirmed:
				if overdue {
					done, err = true, fail(tx, q, "pending")
				}
			}
			return err
		})
		if err != nil {
			return err
		}
	}
	if done {
		return nil
	}
	// After TokenLost: its number moved to another account meanwhile.
	return &ErrRetry{After: max(v.RetryAfter, time.Second), Reason: title}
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
// and partner messages fail (and are refunded), each in a transaction of its
// own, whatever it was waiting for.
func (s *Service) AccountDisconnected(ctx context.Context, tx pgx.Tx, q *db.Queries, acc db.WhatsappAccount) error {
	ids, err := q.UnsentAPIMessagesOfAccount(ctx, acc.ID)
	if err != nil {
		return err
	}
	for _, id := range ids {
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeStopDisconnected), map[string]string{"message_id": id.String()}, 0); err != nil {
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
