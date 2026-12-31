package conversations

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// "No reply needed" for many conversations at once (docs/INBOX.md "Waiting
// customers"): what a member chose together, and the operator's tidying up
// of waits that only automatic replies began. Nothing is sent to anybody.
// Each run is a batch (no_reply_batches) that can be taken back.

// Kinds of batches.
const (
	batchBulk    = "bulk"
	batchCleanup = "cleanup"
)

// waitingPage is how many waiting conversations are read at once.
const waitingPage = 1000

// BulkNoReplyInput chooses the conversations: IDs, or every waiting one
// matching Filter.
type BulkNoReplyInput struct {
	IDs    []uuid.UUID
	Filter *Filter
	DryRun bool
	// AsOf: conversations whose customer wrote after it stay; nil is now.
	AsOf *time.Time
	// HandedOver also marks those handed over that nobody has taken.
	HandedOver bool
}

// BulkNoReplyResult says what was (DryRun: would be) done with the chosen.
type BulkNoReplyResult struct {
	Marked, Skipped int64
	// HandedOver of the chosen waiting ones nobody has taken.
	HandedOver int64
	AsOf       time.Time
	// Batch takes it back; nil when nothing was marked.
	Batch *uuid.UUID
}

// MarkManyNoReply marks that the customers of the chosen conversations p may
// act on need no answer. A run that breaks off keeps what it did.
func (s *Service) MarkManyNoReply(ctx context.Context, p *principal.Principal, in BulkNoReplyInput) (BulkNoReplyResult, error) {
	var res BulkNoReplyResult
	if (len(in.IDs) == 0) == (in.Filter == nil) {
		return res, apperr.Validation("conversation_ids", "Send either conversation_ids or filter.")
	}
	asOf, err := s.q.DatabaseNow(ctx)
	if err != nil {
		return res, err
	}
	if in.AsOf != nil && in.AsOf.Before(asOf) {
		asOf = *in.AsOf
	}
	res.AsOf = asOf
	free, handed, err := s.waitingIDs(ctx, p, in)
	if err != nil {
		return res, err
	}
	chosen := int64(len(free) + len(handed))
	if in.Filter == nil {
		some := slices.Clone(in.IDs)
		slices.SortFunc(some, func(a, b uuid.UUID) int { return slices.Compare(a[:], b[:]) })
		chosen = int64(len(slices.Compact(some)))
	}
	res.HandedOver = int64(len(handed))
	ids := free
	if in.HandedOver {
		ids = append(ids, handed...)
	}
	if in.DryRun {
		res.Marked, res.Skipped = int64(len(ids)), chosen-int64(len(ids))
		return res, nil
	}
	m := &marking{kind: batchBulk, by: &p.ID}
	res.Marked, err = s.mark(ctx, p, m, ids, func(ctx context.Context, q *db.Queries, ids []uuid.UUID) ([]db.Conversation, error) {
		return q.SetNoReplyNeededMany(ctx, db.SetNoReplyNeededManyParams{Ids: ids, HandedOver: in.HandedOver, AsOf: asOf})
	})
	res.Batch, res.Skipped = m.id, chosen-res.Marked
	if res.Marked == 0 {
		return res, err
	}
	err = errors.Join(err, s.auditWaits(ctx, "conversation.bulk_no_reply", map[string]any{"marked": res.Marked, "all_matching": in.Filter != nil}))
	if err != nil {
		// What was marked stays marked: the answer says how many, and what
		// takes them back.
		s.log.ErrorContext(ctx, "bulk no reply broke off", "marked", res.Marked, "chosen", chosen, "err", err)
	}
	return res, nil
}

// waitingIDs are the chosen conversations that wait for an answer and p may
// act on: those nobody was asked to take, and those handed over that nobody
// has taken.
func (s *Service) waitingIDs(ctx context.Context, p *principal.Principal, in BulkNoReplyInput) (free, handed []uuid.UUID, err error) {
	v, err := s.ViewerFor(ctx, s.q, p)
	if err != nil {
		return nil, nil, err
	}
	if !v.CanRead {
		return nil, nil, apperr.Forbidden("FORBIDDEN", "You may not read conversations.")
	}
	f := Filter{IDs: in.IDs}
	if in.Filter != nil {
		if f, err = s.narrow(ctx, *in.Filter); err != nil {
			return nil, nil, err
		}
	}
	l, err := f.params(p, v)
	if err != nil {
		return nil, nil, err
	}
	// Whoever names a conversation has it on the screen.
	l.WithCampaignOnly = l.WithCampaignOnly || in.Filter == nil
	l.Lim = waitingPage
	if l.LateBefore, l.Sla, err = s.late(ctx); err != nil {
		return nil, nil, err
	}
	for {
		rows, err := s.q.ListWaitingConversations(ctx, db.ListWaitingConversationsParams(l))
		if err != nil {
			return nil, nil, err
		}
		for _, r := range rows {
			c := db.ListConversationsRow(r)
			switch {
			case rowAccess(v, c) != AccessFull:
			case c.PendingHandoffID != nil:
				handed = append(handed, c.ID)
			default:
				free = append(free, c.ID)
			}
		}
		if len(rows) < waitingPage {
			return free, handed, nil
		}
		last := rows[len(rows)-1]
		l.BeforeAt, l.BeforeID = last.WaitingSince, &last.ID
	}
}

// marking is one batch being marked: its row begins with the first
// conversation, in the same transaction.
type marking struct {
	kind string
	by   *uuid.UUID
	id   *uuid.UUID
}

// mark ends the wait of conversations with change, which returns those it
// changed of the locked ones.
func (s *Service) mark(ctx context.Context, p *principal.Principal, m *marking, ids []uuid.UUID,
	change func(ctx context.Context, q *db.Queries, ids []uuid.UUID) ([]db.Conversation, error)) (int64, error) {
	var begun *uuid.UUID // by a transaction that may still fail
	return s.eachWait(ctx, p, ids, func(ctx context.Context, q *db.Queries, ids []uuid.UUID) ([]db.Conversation, error) {
		begun = m.id
		rows, err := change(ctx, q, ids)
		if err != nil || len(rows) == 0 {
			return nil, err
		}
		if begun == nil {
			b, err := q.InsertNoReplyBatch(ctx, db.InsertNoReplyBatchParams{Kind: m.kind, CreatedBy: m.by})
			if err != nil {
				return nil, err
			}
			begun = &b.ID
		}
		return rows, q.AddNoReplyItems(ctx, db.AddNoReplyItemsParams{Ids: idsOf(rows), BatchID: *begun})
	}, func() { m.id = begun }, activity.NoReplyNeeded, activity.Data{"by": m.kind})
}

// auditWaits writes one entry about a whole batch.
func (s *Service) auditWaits(ctx context.Context, action string, changes map[string]any) error {
	return s.withTx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "conversation", Changes: changes})
	})
}

// UndoManyNoReply takes back what a batch of p marked. Conversations that
// changed since stay as they are.
func (s *Service) UndoManyNoReply(ctx context.Context, p *principal.Principal, batch uuid.UUID) (restored, skipped int64, err error) {
	b, err := s.q.GetNoReplyBatch(ctx, batch)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (b.Kind != batchBulk || b.CreatedBy == nil || *b.CreatedBy != p.ID)) {
		return 0, 0, apperr.NotFound("There is nothing to take back.")
	}
	if err != nil {
		return 0, 0, err
	}
	restored, err = s.undoBatch(ctx, p, b)
	return restored, b.Marked - b.Restored - restored, err
}

func (s *Service) undoBatch(ctx context.Context, p *principal.Principal, b db.NoReplyBatch) (int64, error) {
	ids, err := s.q.NoReplyBatchConversations(ctx, b.ID)
	if err != nil {
		return 0, err
	}
	n, err := s.eachWait(ctx, p, ids, func(ctx context.Context, q *db.Queries, ids []uuid.UUID) ([]db.Conversation, error) {
		rows, err := q.RestoreNoReplyBatch(ctx, db.RestoreNoReplyBatchParams{BatchID: b.ID, Ids: ids})
		if err != nil || len(rows) == 0 {
			return nil, err
		}
		return rows, q.AddNoReplyRestored(ctx, db.AddNoReplyRestoredParams{Restored: int64(len(rows)), ID: b.ID})
	}, func() {}, activity.ReplyNeeded, activity.Data{"by": b.Kind})
	if err != nil {
		return n, err
	}
	// Also when nothing was left to restore.
	if err := s.q.NoReplyBatchUndone(ctx, b.ID); err != nil || n == 0 {
		return n, err
	}
	return n, s.auditWaits(ctx, "conversation.bulk_no_reply_undo", map[string]any{"restored": n, "kind": b.Kind})
}

func idsOf(rows []db.Conversation) []uuid.UUID {
	out := make([]uuid.UUID, len(rows))
	for i, c := range rows {
		out[i] = c.ID
	}
	return out
}

// eachWait changes conversations in batches, each its own transaction, and
// returns how many changed: with their response clocks, their timeline and
// the news for open panels (one per channel when there are many). p nil is
// the operator, who may act on all of them. done is called after a
// transaction that changed something.
func (s *Service) eachWait(ctx context.Context, p *principal.Principal, ids []uuid.UUID,
	change func(ctx context.Context, q *db.Queries, ids []uuid.UUID) ([]db.Conversation, error), done func(), kind string, data activity.Data) (int64, error) {
	each := len(ids) <= bulkReadEvents
	var changed int64
	channels := map[string]bool{}
	run := func(batch []uuid.UUID) (missed []uuid.UUID, err error) {
		// Read before anything is locked: it may need a connection of its own.
		var v Viewer
		if p != nil {
			if v, err = s.ViewerFor(ctx, s.q, p); err != nil {
				return nil, err
			}
		}
		var rows []db.Conversation
		var seen []string
		err = database.RetryDeadlock(ctx, s.log, "bulk no reply", func() error {
			return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
				var mine []uuid.UUID
				var err error
				rows, seen = nil, nil
				if mine, missed, err = lockMine(ctx, q, p, v, batch); err != nil || len(mine) == 0 {
					return err
				}
				if rows, err = change(ctx, q, mine); err != nil {
					return err
				}
				seen, err = s.waitsChanged(ctx, tx, q, p, rows, each, kind, data)
				return err
			})
		})
		if err != nil {
			return nil, err
		}
		if changed += int64(len(rows)); len(rows) > 0 {
			done()
		}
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
	if len(channels) > 0 {
		failed = errors.Join(failed, s.withTx(ctx, func(tx pgx.Tx, _ *db.Queries) error {
			ev := realtime.NewEnvelope(realtime.TypeConversationUpdated)
			for ch := range channels {
				if err := realtime.Publish(ctx, tx, ch, realtime.ConversationsEvent{Envelope: ev}); err != nil {
					return err
				}
			}
			return nil
		}))
	}
	return changed, failed
}

// lockMine locks conversations and returns those p (as v) may act on. It waits for
// a single one; of several it returns as missed those it could not lock at
// once.
func lockMine(ctx context.Context, q *db.Queries, p *principal.Principal, v Viewer, ids []uuid.UUID) (mine, missed []uuid.UUID, err error) {
	var locked []db.Conversation
	if len(ids) == 1 {
		c, err := q.LockConversation(ctx, ids[0])
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, nil
		}
		if err != nil {
			return nil, nil, err
		}
		locked = []db.Conversation{c}
	} else {
		if locked, err = q.TryLockConversations(ctx, ids); err != nil {
			return nil, nil, err
		}
		got := idsOf(locked)
		missed = slices.DeleteFunc(slices.Clone(ids), func(id uuid.UUID) bool { return slices.Contains(got, id) })
	}
	if p == nil {
		return idsOf(locked), missed, nil
	}
	for _, c := range locked {
		if v.Access(c, false) == AccessFull {
			mine = append(mine, c.ID)
		}
	}
	return mine, missed, nil
}

// waitsChanged does what follows from a wait that ended or goes on, as for a
// single conversation (SetNoReplyNeeded). With each it announces every one;
// otherwise it returns the channels that must hear about them.
func (s *Service) waitsChanged(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, rows []db.Conversation, each bool, kind string, data activity.Data) (channels []string, err error) {
	for _, c := range rows {
		if s.noReplyHook != nil {
			if err := s.noReplyHook(ctx, q, c, kind == activity.ReplyNeeded); err != nil {
				return nil, err
			}
		}
		if _, err := activity.Record(ctx, tx, q, c.ID, kind, activity.Of(p), data); err != nil {
			return nil, err
		}
		if each {
			if err := realtime.PublishConversation(ctx, tx, c); err != nil {
				return nil, err
			}
			continue
		}
		of, err := realtime.AudienceChannels(ctx, tx, c)
		if err != nil {
			return nil, err
		}
		for _, ch := range of {
			// Who has the thread open also hears its inbox channel.
			if ch != realtime.ConversationChannel(c.ID) && !slices.Contains(channels, ch) {
				channels = append(channels, ch)
			}
		}
	}
	return channels, nil
}

// What tidying up does with a waiting conversation (wait_cleanup in the
// database, the one place that decides).
const (
	// CleanupAutomatic: only automatic replies since they wait; it leaves
	// the waiting list.
	CleanupAutomatic = "automatic"
	// CleanupReal: a real or undecided message, one nobody looked at, or an
	// answer of ours that failed.
	CleanupReal = "real"
	// CleanupAssigned, CleanupHandedOver, CleanupReplyNeeded: somebody is
	// responsible, the team was asked, or a member said it needs an answer.
	CleanupAssigned    = "assigned"
	CleanupHandedOver  = "handed_over"
	CleanupReplyNeeded = "reply_needed"
)

// CountWaitCleanup is how many waiting conversations tidying up would treat
// in which way (Cleanup…). It changes nothing.
func (s *Service) CountWaitCleanup(ctx context.Context) (map[string]int64, error) {
	rows, err := s.q.CountCleanup(ctx)
	out := make(map[string]int64, len(rows))
	for _, r := range rows {
		out[r.Outcome] = r.N
	}
	return out, err
}

// CleanUpWaits marks the waiting conversations of the company in which only
// automatic replies came since the customer waits (docs/AUTO_REPLIES.md
// "Older automatic replies"). It returns how many; running it again changes
// nothing.
func (s *Service) CleanUpWaits(ctx context.Context) (int64, error) {
	m := &marking{kind: batchCleanup}
	var n int64
	var after uuid.UUID
	var failed error
	for failed == nil {
		var ids []uuid.UUID
		if ids, failed = s.q.CleanUpWaitIDs(ctx, db.CleanUpWaitIDsParams{After: after, Lim: waitingPage}); failed != nil || len(ids) == 0 {
			break
		}
		after = ids[len(ids)-1]
		var some int64
		some, failed = s.mark(ctx, nil, m, ids, func(ctx context.Context, q *db.Queries, ids []uuid.UUID) ([]db.Conversation, error) {
			return q.CleanUpWaits(ctx, ids)
		})
		n += some
	}
	if n > 0 {
		failed = errors.Join(failed, s.auditWaits(ctx, "conversation.no_reply_cleanup", map[string]any{"marked": n}))
	}
	return n, failed
}

// CountCleanupUndo is how many conversations UndoCleanUpWaits would let wait
// again.
func (s *Service) CountCleanupUndo(ctx context.Context) (int64, error) {
	runs, err := s.q.OpenCleanups(ctx)
	if err != nil {
		return 0, err
	}
	var n int64
	for _, b := range runs {
		ids, err := s.q.NoReplyBatchConversations(ctx, b.ID)
		if err != nil {
			return n, err
		}
		n += int64(len(ids))
	}
	return n, nil
}

// UndoCleanUpWaits takes back every run of CleanUpWaits that was not yet.
// Conversations that changed since stay as they are.
func (s *Service) UndoCleanUpWaits(ctx context.Context) (int64, error) {
	runs, err := s.q.OpenCleanups(ctx)
	if err != nil {
		return 0, err
	}
	var n int64
	for _, b := range runs {
		some, err := s.undoBatch(ctx, nil, b)
		n += some
		if err != nil {
			return n, err
		}
	}
	return n, nil
}
