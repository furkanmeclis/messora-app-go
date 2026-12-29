package departments

import (
	"context"
	"errors"
	"slices"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Assignment modes of a department (D12).
const (
	ModePool       = "pool"
	ModeRoundRobin = "round_robin"
	ModeLeastBusy  = "least_busy"
)

// drainBatch is how many pooled conversations one drain looks at.
const drainBatch = 100

func underCap(d db.Department, c db.AssignCandidatesRow) bool {
	return d.MemberCap == nil || c.OpenCount < int64(*d.MemberCap)
}

// AutoAssign picks who gets a conversation placed in d: preferred (the
// classifier's choice, or the last assignee of a reopened conversation)
// when they are an available member with room, else the department's
// mode: pool leaves it to the members, round robin gives it to the next
// available member with room after the last one, least busy to the
// available member with the fewest open conversations not waiting on the
// customer. Nil: it stays in the pool. It never picks one of not.
func (s *Service) AutoAssign(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, d db.Department, preferred *uuid.UUID, not ...uuid.UUID) (*uuid.UUID, error) {
	cands, err := q.AssignCandidates(ctx, d.ID)
	if err != nil {
		return nil, err
	}
	var ok []db.AssignCandidatesRow
	for _, m := range cands {
		if m.Status == StatusAvailable && underCap(d, m) && !slices.Contains(not, m.UserID) {
			ok = append(ok, m)
		}
	}
	if preferred != nil {
		if i := slices.IndexFunc(ok, func(m db.AssignCandidatesRow) bool { return m.UserID == *preferred }); i >= 0 {
			id := ok[i].UserID
			return &id, nil
		}
	}
	if len(ok) == 0 {
		return nil, nil
	}
	switch d.AssignmentMode {
	case ModeRoundRobin:
		next := ok[0]
		if d.RrCursor != nil {
			for _, m := range ok {
				if m.UserID.String() > d.RrCursor.String() {
					next = m
					break
				}
			}
		}
		id := next.UserID
		if err := q.SetDepartmentRRCursor(ctx, db.SetDepartmentRRCursorParams{ID: d.ID, RrCursor: &id}); err != nil {
			return nil, err
		}
		return &id, nil
	case ModeLeastBusy:
		best := ok[0]
		for _, m := range ok[1:] {
			if m.BusyCount < best.BusyCount {
				best = m
			}
		}
		id := best.UserID
		return &id, nil
	}
	return nil, nil
}

// assignTo gives c to user inside the caller's transaction, with the
// history, the timeline, realtime, the conversation.assigned webhook and
// a notice for the assignee (unless they took it themself).
func (s *Service) assignTo(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, user uuid.UUID, actor Actor) (db.Conversation, error) {
	updated, err := s.assignQuietly(ctx, tx, q, c, user, actor)
	if err != nil || (actor.ID != nil && *actor.ID == user) {
		return updated, err
	}
	// Placed because of an automatic reply nobody is notified of
	// (docs/AUTO_REPLIES.md): the next real message tells them.
	if quiet, err := q.QuietLastMessage(ctx, c.ID); err != nil || quiet {
		return updated, err
	}
	contact := ""
	if ct, err := q.GetContact(ctx, c.ContactID); err == nil {
		contact = messaging.ContactLabel(ctx, q, ct)
	}
	return updated, notify.Send(ctx, tx, notify.Event{Kind: notify.ConversationAssigned, Users: []uuid.UUID{user},
		Params: map[string]string{"actor": "Messora", "contact": contact}, Link: "/inbox?status=all&c=" + c.ID.String(),
		GroupKey: c.ID.String(), Data: map[string]string{"conversation_id": c.ID.String()}})
}

// assignQuietly is assignTo without the notice.
func (s *Service) assignQuietly(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, user uuid.UUID, actor Actor) (db.Conversation, error) {
	updated, err := q.SetConversationAssignee(ctx, db.SetConversationAssigneeParams{ID: c.ID, AssigneeID: &user})
	if err != nil {
		return c, err
	}
	if updated.OwnerType == "none" {
		// Somebody is responsible now: a person owns it (as a manual
		// assignment does).
		if updated, err = q.SetConversationOwnership(ctx, db.SetConversationOwnershipParams{ID: c.ID, OwnerType: "human",
			AiMode: updated.AiMode, AiProfileID: updated.AiProfileID, AiPausedReason: updated.AiPausedReason,
			PendingHandoffID: updated.PendingHandoffID}); err != nil {
			return c, err
		}
	}
	if _, err := q.InsertConversationEvent(ctx, db.InsertConversationEventParams{ConversationID: c.ID, Kind: "assigned", AssigneeID: &user,
		ActorType: actor.Type, ActorID: actor.ID}); err != nil {
		return c, err
	}
	data := activity.Data{"assignee_id": user}
	if u, err := q.GetAssignableUser(ctx, user); err == nil {
		data["assignee_name"] = u.Name
	}
	if _, err := activity.Record(ctx, tx, q, c.ID, activity.AssigneeChanged, activity.Actor{Type: actor.Type, ID: actor.ID}, data); err != nil {
		return c, err
	}
	if err := realtime.PublishConversationChange(ctx, tx, c, updated); err != nil {
		return c, err
	}
	return updated, webhooks.ConversationChanged(ctx, tx, "assigned", updated, actor.Type, actor.ID)
}

// drainDepartment assigns d's pooled conversations, oldest first, while
// an automatic mode finds someone for them (task TypeDrain).
func (s *Service) drainDepartment(ctx context.Context, departmentID uuid.UUID) error {
	if ok, err := s.Mode(ctx); err != nil || !ok {
		return err
	}
	ids, err := db.New(s.pool).PooledConversations(ctx, db.PooledConversationsParams{DepartmentID: &departmentID, Max: drainBatch})
	if err != nil {
		return err
	}
	for _, id := range ids {
		done := false
		err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			d, err := q.GetDepartmentForUpdate(ctx, departmentID)
			if errors.Is(err, pgx.ErrNoRows) {
				done = true
				return nil
			}
			if err != nil {
				return err
			}
			if d.Status != StatusActive || d.AssignmentMode == ModePool {
				done = true
				return nil
			}
			c, err := q.LockConversationForRouting(ctx, id)
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			if err != nil {
				return err
			}
			if c.Status != "open" || c.AssigneeID != nil || c.DepartmentID == nil || *c.DepartmentID != departmentID {
				return nil
			}
			who, err := s.AutoAssign(ctx, tx, q, c, d, nil)
			if err != nil {
				return err
			}
			if who == nil {
				done = true
				return nil
			}
			_, err = s.assignTo(ctx, tx, q, c, *who, Actor{Type: "system"})
			return err
		})
		if err != nil || done {
			return err
		}
	}
	return nil
}

// Take gives a pooled conversation of the caller's department to the
// caller; 409 when somebody has it already.
func (s *Service) Take(ctx context.Context, p *principal.Principal, conversationID uuid.UUID) (db.Conversation, error) {
	if err := s.Require(ctx); err != nil {
		return db.Conversation{}, err
	}
	if p == nil || p.Kind != principal.KindUser {
		return db.Conversation{}, apperr.Forbidden("FORBIDDEN", "Only a member takes conversations.")
	}
	if ok, err := s.Mode(ctx); err != nil {
		return db.Conversation{}, err
	} else if !ok {
		return db.Conversation{}, apperr.Conflict("DEPARTMENTS_MODE_OFF", "Finish the departments setup first.")
	}
	var out db.Conversation
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversationForRouting(ctx, conversationID)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Conversation not found")
		}
		if err != nil {
			return err
		}
		member := false
		if c.DepartmentID != nil {
			if member, err = q.IsDepartmentMember(ctx, db.IsDepartmentMemberParams{DepartmentID: *c.DepartmentID, UserID: p.ID}); err != nil {
				return err
			}
		}
		if !member {
			return apperr.NotFound("Conversation not found")
		}
		if c.AssigneeID != nil {
			return apperr.Conflict("CONVERSATION_TAKEN", "Somebody has this conversation already.")
		}
		if c.Status != "open" {
			return apperr.Conflict("CONFLICT", "The conversation is closed.")
		}
		out, err = s.assignTo(ctx, tx, q, c, p.ID, Actor{Type: "user", ID: &p.ID})
		return err
	})
	return out, err
}
