package conversations

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Marking many conversations read at once. It is tidying up, not reading:
// customers get no read receipt for it, whatever the workspace setting says,
// so it neither claims that somebody read their messages nor sends thousands
// of requests to Meta. Opening a conversation (MarkRead) still does.

const (
	// bulkReadBatch is how many conversations one transaction reads.
	bulkReadBatch = 200
	// bulkReadEvents is up to how many conversations each get an event of
	// their own; more are announced with one event per channel.
	bulkReadEvents = 100
)

// BulkReadInput chooses the conversations: IDs, or every one matching Filter.
type BulkReadInput struct {
	IDs    []uuid.UUID
	Filter *Filter
	DryRun bool
	// AsOf: conversations with a newer message stay unread; nil is now.
	AsOf *time.Time
}

// MarkManyRead resets the unread counters of the chosen conversations p may
// act on, and returns how many (with DryRun: how many it would be) as of
// when. A run that breaks off keeps what it did.
func (s *Service) MarkManyRead(ctx context.Context, p *principal.Principal, in BulkReadInput) (int64, time.Time, error) {
	if (len(in.IDs) == 0) == (in.Filter == nil) {
		return 0, time.Time{}, apperr.Validation("conversation_ids", "Send either conversation_ids or filter.")
	}
	asOf, err := s.q.DatabaseNow(ctx)
	if err != nil {
		return 0, asOf, err
	}
	if in.AsOf != nil && in.AsOf.Before(asOf) {
		asOf = *in.AsOf
	}
	ids, err := s.unreadIDs(ctx, p, in, asOf)
	if err != nil || in.DryRun || len(ids) == 0 {
		return int64(len(ids)), asOf, err
	}
	each := len(ids) <= bulkReadEvents
	var read int64
	channels := map[string]bool{}
	run := func(batch []uuid.UUID) (missed []uuid.UUID, err error) {
		var rows []db.Conversation
		var seen []string
		err = database.RetryDeadlock(ctx, s.log, "bulk read", func() error {
			return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
				var err error
				rows, seen, missed, err = s.readBatch(ctx, tx, q, p, batch, asOf, each)
				return err
			})
		})
		if err != nil {
			return nil, err
		}
		read += int64(len(rows))
		for _, ch := range seen {
			channels[ch] = true
		}
		return missed, nil
	}
	var busy []uuid.UUID
	var failed error
	for batch := range slices.Chunk(ids, bulkReadBatch) {
		var missed []uuid.UUID
		if missed, failed = run(batch); failed != nil {
			break
		}
		busy = append(busy, missed...)
	}
	// Those somebody else held, one at a time.
	for _, id := range busy {
		if failed != nil {
			break
		}
		_, failed = run([]uuid.UUID{id})
	}
	if read > 0 {
		failed = errors.Join(failed, s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			if err := audit.Record(ctx, q, audit.Entry{Action: "conversation.bulk_read", EntityType: "conversation",
				Changes: map[string]any{"read": read, "all_matching": in.Filter != nil}}); err != nil {
				return err
			}
			ev := realtime.NewEnvelope(realtime.TypeConversationUpdated)
			for ch := range channels {
				if err := realtime.Publish(ctx, tx, ch, realtime.ConversationsEvent{Envelope: ev}); err != nil {
					return err
				}
			}
			return nil
		}))
	}
	return read, asOf, failed
}

// unreadIDs are the chosen conversations that are unread and p may act on.
func (s *Service) unreadIDs(ctx context.Context, p *principal.Principal, in BulkReadInput, asOf time.Time) ([]uuid.UUID, error) {
	v, err := s.ViewerFor(ctx, s.q, p)
	if err != nil {
		return nil, err
	}
	if !v.CanRead {
		return nil, apperr.Forbidden("FORBIDDEN", "You may not read conversations.")
	}
	f := Filter{IDs: in.IDs}
	if in.Filter != nil {
		if f, err = s.narrow(ctx, *in.Filter); err != nil {
			return nil, err
		}
	}
	l, err := f.params(p, v)
	if err != nil {
		return nil, err
	}
	if l.LateBefore, l.Sla, err = s.late(ctx); err != nil {
		return nil, err
	}
	return s.q.ListUnreadConversationIDs(ctx, db.ListUnreadConversationIDsParams{SeeAll: l.SeeAll, ViewerID: l.ViewerID, DeptMode: l.DeptMode,
		MyDepartments: l.MyDepartments, Status: l.Status, OnlyUnassigned: l.OnlyUnassigned, AssigneeID: l.AssigneeID, PhoneNumberID: l.PhoneNumberID,
		DepartmentID: l.DepartmentID, OnlyRouting: l.OnlyRouting, ContactID: l.ContactID, Ids: l.Ids, OwnerType: l.OwnerType,
		OnlyPendingHandoff: l.OnlyPendingHandoff, OnlyOverdue: l.OnlyOverdue, LateBefore: l.LateBefore, Sla: l.Sla, Q: l.Q, PhoneQ: l.PhoneQ,
		UsernameQ: l.UsernameQ, ServiceWindow: l.ServiceWindow, WindowFloor: l.WindowFloor, WindowClosingCeil: l.WindowClosingCeil,
		// Whoever names a conversation has it on the screen.
		WithCampaignOnly: l.WithCampaignOnly || in.Filter == nil, OnlyWaiting: f.Waiting, AsOf: asOf})
}

// readBatch reads some conversations, those still unread and still p's to
// act on. With each it announces every one; otherwise it returns the
// channels that must hear about them. It waits for a single conversation;
// of several it returns as missed the ones it could not lock at once (or
// that are not unread any more).
func (s *Service) readBatch(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, ids []uuid.UUID, asOf time.Time, each bool) (rows []db.Conversation, channels []string, missed []uuid.UUID, err error) {
	var locked []db.Conversation
	if len(ids) == 1 {
		locked, err = q.LockUnreadConversation(ctx, db.LockUnreadConversationParams{ID: ids[0], AsOf: asOf})
	} else {
		locked, err = q.TryLockUnreadConversations(ctx, db.TryLockUnreadConversationsParams{Ids: ids, AsOf: asOf})
		got := make(map[uuid.UUID]bool, len(locked))
		for _, c := range locked {
			got[c.ID] = true
		}
		for _, id := range ids {
			if !got[id] {
				missed = append(missed, id)
			}
		}
	}
	if err != nil {
		return nil, nil, nil, err
	}
	v, err := s.ViewerFor(ctx, q, p)
	if err != nil {
		return nil, nil, nil, err
	}
	mine := make([]uuid.UUID, 0, len(locked))
	for _, c := range locked {
		if v.Access(c, false) == AccessFull {
			mine = append(mine, c.ID)
		}
	}
	if len(mine) == 0 {
		return nil, nil, missed, nil
	}
	if rows, err = q.MarkConversationsRead(ctx, mine); err != nil {
		return nil, nil, nil, err
	}
	for _, c := range rows {
		if each {
			if err := realtime.PublishConversation(ctx, tx, c); err != nil {
				return nil, nil, nil, err
			}
			continue
		}
		of, err := realtime.AudienceChannels(ctx, tx, c)
		if err != nil {
			return nil, nil, nil, err
		}
		for _, ch := range of {
			// Who has the thread open also hears its inbox channel.
			if ch != realtime.ConversationChannel(c.ID) && !slices.Contains(channels, ch) {
				channels = append(channels, ch)
			}
		}
	}
	if p.Kind == principal.KindUser {
		if _, err := notify.ReadConversations(ctx, tx, p.ID, mine); err != nil {
			return nil, nil, nil, err
		}
	}
	return rows, channels, missed, nil
}
