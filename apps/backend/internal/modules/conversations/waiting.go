package conversations

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Customers who wait for an answer: which of them wait too long, who hears
// of it, and saying that one needs no answer.

// TypeWaitingTick is the per-workspace minute task (AnnounceWaiting).
const TypeWaitingTick = "conversations:waiting"

// SetWaiting installs the company's waiting times and whether response
// targets of departments (departments-sla) are active.
func (s *Service) SetWaiting(alerts func(ctx context.Context) (settings.WaitingAlerts, error), sla func(ctx context.Context) (bool, error)) {
	s.waitingAlerts, s.slaActive = alerts, sla
}

// NoReplyHook is told in its transaction that a waiting conversation needs
// no answer, or that it does after all (response clocks follow it).
type NoReplyHook func(ctx context.Context, q *db.Queries, c db.Conversation, needed bool) error

// SetNoReplyHook installs the hook (the SLA wiring).
func (s *Service) SetNoReplyHook(fn NoReplyHook) { s.noReplyHook = fn }

// SetAutoReplies installs whether automatic messages are recognised on a
// number (autoreply.Service.On): only then can a member correct one.
func (s *Service) SetAutoReplies(on func(ctx context.Context, phone uuid.UUID) (bool, error)) {
	s.autoReplies = on
}

// late is what overdue means now: waiting since before the time, unless a
// response target decides (sla).
func (s *Service) late(ctx context.Context) (before time.Time, sla bool, err error) {
	a := settings.Defaults().WaitingAlerts
	if s.waitingAlerts != nil {
		if a, err = s.waitingAlerts(ctx); err != nil {
			return before, false, err
		}
	}
	if s.slaActive != nil {
		if sla, err = s.slaActive(ctx); err != nil {
			return before, false, err
		}
	}
	return time.Now().Add(-a.Waiting()), sla, nil
}

var errNotWaiting = apperr.Conflict("NOT_WAITING", "Nobody waits for an answer in this conversation.")

// SetNoReplyNeeded marks that the customer's last message needs no answer
// (needed false: "thank you"), or takes it back. Doing it twice is fine.
func (s *Service) SetNoReplyNeeded(ctx context.Context, p *principal.Principal, id uuid.UUID, noReply bool) error {
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := s.load(ctx, q, p, id, AccessFull); err != nil {
			return err
		}
		before, err := q.LockConversation(ctx, id)
		if err != nil {
			return err
		}
		if (before.NoReplyAt != nil) == noReply {
			return nil
		}
		if noReply && (before.Status != "open" || before.WaitingSince == nil) {
			return errNotWaiting
		}
		change, kind := q.SetNoReplyNeeded, activity.NoReplyNeeded
		if !noReply {
			change, kind = q.ClearNoReplyNeeded, activity.ReplyNeeded
		}
		after, err := change(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotWaiting
		}
		if err != nil {
			return err
		}
		if s.noReplyHook != nil {
			if err := s.noReplyHook(ctx, q, after, !noReply); err != nil {
				return err
			}
		}
		if _, err := activity.Record(ctx, tx, q, id, kind, activity.Of(p), nil); err != nil {
			return err
		}
		return realtime.PublishConversationChange(ctx, tx, before, after)
	})
}
