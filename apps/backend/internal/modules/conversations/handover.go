package conversations

import (
	"context"
	"errors"
	"strconv"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Who is responsible for a conversation: whoever answers one that nobody
// has (answered), and handing over everything a member has at once
// (HandOver).

// PermTransfer moves conversations between departments.
const PermTransfer = "conversations.transfer"

// answered makes the member who wrote responsible for the conversation when
// nobody is: the first of two who answer at once, the other one's message
// went out, too. One that has somebody stays with them, also when the AI
// owned it or it waited for a person (then the AI stops). The reply replaces
// the AI's drafts.
func (s *Service) answered(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversation(ctx, id)
		if err != nil {
			return err
		}
		if c.OwnerType == string(OwnerAI) || c.PendingHandoffID != nil {
			contact, err := q.GetContact(ctx, c.ContactID)
			if err != nil {
				return err
			}
			if err := s.takeOver(ctx, tx, q, p, c, contact, true); err != nil {
				return err
			}
		} else if err := s.takeUnowned(ctx, tx, q, p, id); err != nil {
			return err
		}
		return q.SupersedeAIDrafts(ctx, id)
	})
}

// takeUnowned gives the conversation to p when nobody has it.
func (s *Service) takeUnowned(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, id uuid.UUID) error {
	before, err := q.GetConversation(ctx, id)
	if err != nil {
		return err
	}
	updated, err := q.AssignUnowned(ctx, db.AssignUnownedParams{ID: id, AssigneeID: p.ID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	before.AssigneeID = nil
	if err := s.recordAssignment(ctx, tx, q, p, before, updated, true); err != nil {
		return err
	}
	return assignmentWebhook(ctx, tx, p, updated)
}

// recordAssignment writes a new assignee into the conversation's history and
// timeline and announces it; audited also into the audit log.
func (s *Service) recordAssignment(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, before, after db.Conversation, audited bool) error {
	kind := "assigned"
	if after.AssigneeID == nil {
		kind = "unassigned"
	}
	if _, err := q.InsertConversationEvent(ctx, db.InsertConversationEventParams{ConversationID: after.ID, Kind: kind, ActorType: string(p.Kind),
		ActorID: &p.ID, AssigneeID: after.AssigneeID}); err != nil {
		return err
	}
	data := activity.Data{"assignee_id": after.AssigneeID}
	if after.AssigneeID != nil {
		if u, err := q.GetAssignableUser(ctx, *after.AssigneeID); err == nil {
			data["assignee_name"] = u.Name
		}
	}
	if _, err := activity.Record(ctx, tx, q, after.ID, activity.AssigneeChanged, activity.Of(p), data); err != nil {
		return err
	}
	if audited {
		if err := audit.Record(ctx, q, audit.Entry{Action: "conversation." + kind, EntityType: "conversation", EntityID: &after.ID,
			Changes: map[string]any{"assignee_id": []any{before.AssigneeID, after.AssigneeID}}}); err != nil {
			return err
		}
	}
	return realtime.PublishConversationChange(ctx, tx, before, after)
}

func assignmentWebhook(ctx context.Context, tx pgx.Tx, p *principal.Principal, c db.Conversation) error {
	kind := "assigned"
	if c.AssigneeID == nil {
		kind = "unassigned"
	}
	return webhooks.ConversationChanged(ctx, tx, kind, c, string(p.Kind), &p.ID)
}

// Where HandOver moves conversations to.
const (
	ToUser       = "user"
	ToDepartment = "department"
	ToPool       = "pool"
)

// HandOverInput is a bulk hand-over: every open conversation of From goes to
// a person (User), a department (Department) or nobody.
type HandOverInput struct {
	From       uuid.UUID
	To         string
	User       *uuid.UUID
	Department *uuid.UUID
}

// HandOverFunc moves one locked conversation to a department without
// notifying anybody, never to the person it is taken from (the departments
// wiring).
type HandOverFunc func(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, c db.Conversation, department uuid.UUID) (db.Conversation, error)

// SetHandOver installs the departments side of a bulk hand-over.
func (s *Service) SetHandOver(fn HandOverFunc) { s.handOver = fn }

// handOverBatch is how many conversations one transaction moves.
const handOverBatch = 100

func (s *Service) checkHandOver(ctx context.Context, p *principal.Principal, in HandOverInput) error {
	if !p.Has(PermAssign) || (!SeesAll(p) && (p.Kind != principal.KindUser || in.From != p.ID)) {
		return apperr.Forbidden("FORBIDDEN", "Handing over the conversations of someone else needs conversations.read_all.")
	}
	switch in.To {
	case ToUser:
		if in.User == nil || *in.User == in.From {
			return apperr.Validation("assignee_id", "Choose another person.")
		}
		if _, err := s.q.GetAssignableUser(ctx, *in.User); errors.Is(err, pgx.ErrNoRows) {
			return apperr.Validation("assignee_id", "Choose an active user who can read conversations.")
		} else if err != nil {
			return err
		}
	case ToDepartment:
		if in.Department == nil {
			return apperr.Validation("department_id", "Choose a department.")
		}
		if !p.Has(PermTransfer) {
			return apperr.Forbidden("FORBIDDEN", "You may not transfer conversations.")
		}
		if mode, err := s.DepartmentsMode(ctx); err != nil {
			return err
		} else if !mode || s.handOver == nil {
			return apperr.Conflict("DEPARTMENTS_MODE_OFF", "Finish the departments setup first.")
		}
		d, err := s.q.GetDepartment(ctx, *in.Department)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && d.Status != "active") {
			return apperr.Validation("department_id", "Choose an active department.")
		}
		return err
	case ToPool:
	default:
		return apperr.Validation("to", "Use user, department or pool.")
	}
	return nil
}

// HandOver moves every open conversation of a member (holiday, illness) and
// returns how many. Each has it in its history; the audit log has one entry
// with the count, and whoever received them one notification. A run that
// breaks off keeps what it moved: the next one continues.
func (s *Service) HandOver(ctx context.Context, p *principal.Principal, in HandOverInput) (int64, error) {
	if err := s.checkHandOver(ctx, p, in); err != nil {
		return 0, err
	}
	var moved int64
	received := map[uuid.UUID]int64{} // by whom; uuid.Nil: nobody yet
	done := []uuid.UUID{}
	var failed error
	for {
		batch := map[uuid.UUID]int64{}
		var ids []uuid.UUID
		failed = s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			rows, err := q.LockOpenConversationsOf(ctx, db.LockOpenConversationsOfParams{AssigneeID: in.From, Done: done, Lim: handOverBatch})
			if err != nil {
				return err
			}
			for _, c := range rows {
				after, err := s.handOverOne(ctx, tx, q, p, c, in)
				if err != nil {
					return err
				}
				ids = append(ids, c.ID)
				if after.AssigneeID != nil {
					batch[*after.AssigneeID]++
				} else {
					batch[uuid.Nil]++
				}
			}
			return nil
		})
		if failed != nil {
			break
		}
		for u, n := range batch {
			received[u] += n
			moved += n
		}
		done = append(done, ids...)
		if len(ids) < handOverBatch {
			break
		}
	}
	if moved > 0 {
		failed = errors.Join(failed, s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			return s.recordHandOver(ctx, tx, q, p, in, moved, received)
		}))
	}
	return moved, failed
}

func (s *Service) handOverOne(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, c db.Conversation, in HandOverInput) (db.Conversation, error) {
	if in.To == ToDepartment && (c.DepartmentID == nil || *c.DepartmentID != *in.Department) {
		return s.handOver(ctx, tx, q, p, c, *in.Department)
	}
	var user *uuid.UUID
	if in.To == ToUser {
		user = in.User
	}
	updated, err := q.SetConversationAssignee(ctx, db.SetConversationAssigneeParams{ID: c.ID, AssigneeID: user})
	if err != nil {
		return c, err
	}
	if err := s.recordAssignment(ctx, tx, q, p, c, updated, false); err != nil {
		return c, err
	}
	return updated, assignmentWebhook(ctx, tx, p, updated)
}

// recordHandOver writes the audit entry and tells the receivers.
func (s *Service) recordHandOver(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, in HandOverInput, moved int64,
	received map[uuid.UUID]int64) error {
	changes := map[string]any{"from_user_id": in.From, "to": in.To, "moved": moved}
	if in.To == ToUser {
		changes["assignee_id"] = in.User
	}
	if in.To == ToDepartment {
		changes["department_id"] = in.Department
	}
	if err := audit.Record(ctx, q, audit.Entry{Action: "conversation.bulk_handover", EntityType: "user", EntityID: &in.From, Changes: changes}); err != nil {
		return err
	}
	from := ""
	if u, err := q.GetUserByID(ctx, in.From); err == nil {
		from = u.Name
	}
	var exclude []uuid.UUID
	if p.Kind == principal.KindUser {
		exclude = []uuid.UUID{p.ID}
	}
	send := func(users []uuid.UUID, n int64, assignee string) error {
		if users = without(users, exclude); len(users) == 0 || n == 0 {
			return nil
		}
		return notify.Send(ctx, tx, notify.Event{Kind: notify.ConversationsHandedOver, Users: users,
			Params: map[string]string{"from": from, "actor": actorName(p), "conversations": strconv.FormatInt(n, 10)},
			Link:   "/inbox?assignee=" + assignee})
	}
	for u, n := range received {
		if u == uuid.Nil {
			continue
		}
		if err := send([]uuid.UUID{u}, n, "me"); err != nil {
			return err
		}
	}
	if in.To != ToDepartment {
		return nil
	}
	// What waits for somebody of the department is its leads' business.
	leads, err := q.ListDepartmentLeadIDs(ctx, *in.Department)
	if err != nil {
		return err
	}
	return send(without(leads, []uuid.UUID{in.From}), received[uuid.Nil], "unassigned")
}

func without(ids, drop []uuid.UUID) []uuid.UUID {
	var out []uuid.UUID
next:
	for _, id := range ids {
		for _, d := range drop {
			if d == id {
				continue next
			}
		}
		out = append(out, id)
	}
	return out
}
