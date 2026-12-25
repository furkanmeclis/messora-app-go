package departments

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// PermTransfer moves a conversation to another department.
const PermTransfer = "conversations.transfer"

// Transfer visibility (department_settings.transfer_visibility, D10): who
// keeps read-only access to a conversation that left a department.
const (
	VisibilityNobody        = "nobody"
	VisibilityTransferrer   = "transferrer"
	VisibilityOldDepartment = "old_department"
)

// Actor is who transfers: a user, an API key, an automation or the AI.
type Actor struct {
	Type string
	ID   *uuid.UUID
}

// ActorOf is the principal as a transfer actor.
func ActorOf(p *principal.Principal) Actor {
	if p == nil {
		return Actor{Type: "system"}
	}
	id := p.ID
	return Actor{Type: string(p.Kind), ID: &id}
}

// TransferInput is a transfer: the target department, optionally a member
// of it as the assignee, and a note (at most 2000 characters).
type TransferInput struct {
	DepartmentID uuid.UUID
	AssigneeID   *uuid.UUID
	Note         string
	// bulk: one of many handed over at once (HandOver): nobody is notified
	// of it, and the department's assignment mode passes over who had it.
	bulk bool
}

// HandOver transfers c, locked in the caller's transaction, as part of a
// bulk hand-over: the inbox tells the receivers once.
func (s *Service) HandOver(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, c db.Conversation, to uuid.UUID) (db.Conversation, error) {
	res, err := s.transfer(ctx, tx, q, p, c, TransferInput{DepartmentID: to, bulk: true}, ActorOf(p))
	return res.Conversation, err
}

// TransferResult is a done transfer.
type TransferResult struct {
	Transfer     db.ConversationTransfer
	Conversation db.Conversation
}

// Access levels the conversation access hook answers (the inbox's rule).
const (
	AccessNone = iota
	AccessReadOnly
	AccessFull
)

// SetConversationAccess installs the inbox's access rule (the
// conversations wiring): p's access to c.
func (s *Service) SetConversationAccess(fn func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (int, error)) {
	s.convAccess = fn
}

// TransferHook is told about a done transfer in its transaction (SLA
// clocks follow the new department).
type TransferHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, to uuid.UUID) error

// OnTransfer adds a transfer hook.
func (s *Service) OnTransfer(h TransferHook) { s.transferHooks = append(s.transferHooks, h) }

// transferError is the 422 of a refused transfer with its detail code.
func transferError(field, code, message string) *apperr.Error {
	e := apperr.Validation(field, message)
	e.Details = []apperr.Detail{{Field: field, Code: code, Message: message}}
	return e
}

// errorCode is the code a failed transfer row records.
func errorCode(err error) string {
	if e, ok := apperr.As(err); ok {
		if len(e.Details) > 0 && e.Details[0].Code != "" {
			return e.Details[0].Code
		}
		return e.Code
	}
	return "internal"
}

// Transfer moves a conversation to another department (D10). Everything
// happens in one transaction with the conversation locked; when it fails,
// the transaction is rolled back and a failed row is written on its own,
// then the error is returned.
func (s *Service) Transfer(ctx context.Context, p *principal.Principal, conversationID uuid.UUID, in TransferInput, actor Actor) (TransferResult, error) {
	if err := s.Require(ctx); err != nil {
		return TransferResult{}, err
	}
	if p != nil && !p.Has(PermTransfer) {
		return TransferResult{}, apperr.Forbidden("FORBIDDEN", "You may not transfer conversations.")
	}
	in.Note = strings.TrimSpace(in.Note)
	if len([]rune(in.Note)) > 2000 {
		return TransferResult{}, apperr.Validation("note", "A transfer note has at most 2000 characters.")
	}
	if mode, err := s.Mode(ctx); err != nil {
		return TransferResult{}, err
	} else if !mode {
		return TransferResult{}, apperr.Conflict("DEPARTMENTS_MODE_OFF", "Finish the departments setup first.")
	}
	var res TransferResult
	var found, conflicted db.Conversation
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversationNoWait(ctx, conversationID)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Conversation not found")
		}
		var pe *pgconn.PgError
		if errors.As(err, &pe) && pe.Code == "55P03" {
			// Another change holds the conversation: a 409 and a failed row.
			if cur, gerr := db.New(s.pool).GetConversation(ctx, conversationID); gerr == nil {
				conflicted = cur
			}
			return apperr.Conflict("CONFLICT", "The conversation is being changed by someone else; try again.")
		}
		if err != nil {
			return err
		}
		if p != nil && s.convAccess != nil {
			a, err := s.convAccess(ctx, q, p, c)
			switch {
			case err != nil:
				return err
			case a == AccessNone:
				return apperr.NotFound("Conversation not found")
			case a < AccessFull:
				return apperr.Forbidden("CONVERSATION_READ_ONLY", "You can read this conversation but not act on it: it was transferred to another department.")
			}
		}
		found = c
		res, err = s.transfer(ctx, tx, q, p, c, in, actor)
		return err
	})
	if found.ID == uuid.Nil {
		found = conflicted
	}
	if err != nil && found.ID != uuid.Nil {
		if lerr := s.failedTransfer(ctx, found, in, actor, err); lerr != nil {
			return TransferResult{}, errors.Join(err, lerr)
		}
	}
	return res, err
}

// failedTransfer writes the failed row of a refused transfer.
func (s *Service) failedTransfer(ctx context.Context, c db.Conversation, in TransferInput, actor Actor, cause error) error {
	var to *uuid.UUID
	if in.DepartmentID != uuid.Nil {
		if _, err := db.New(s.pool).GetDepartment(ctx, in.DepartmentID); err == nil {
			to = &in.DepartmentID
		}
	}
	code := errorCode(cause)
	var note *string
	if in.Note != "" {
		note = &in.Note
	}
	_, err := db.New(s.pool).InsertConversationTransfer(ctx, db.InsertConversationTransferParams{ConversationID: c.ID, ContactID: c.ContactID,
		Kind: "transfer", FromDepartmentID: c.DepartmentID, ToDepartmentID: to, Reason: "transfer", ActorType: actor.Type, ActorID: actor.ID,
		Note: note, Result: "failed", ErrorCode: &code, Detail: []byte(`{}`)})
	return err
}

// transfer does the work of Transfer inside its transaction.
func (s *Service) transfer(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, c db.Conversation, in TransferInput,
	actor Actor) (TransferResult, error) {
	to, err := q.GetDepartment(ctx, in.DepartmentID)
	if errors.Is(err, pgx.ErrNoRows) {
		return TransferResult{}, transferError("department_id", "department_not_found", "Choose an active department.")
	}
	if err != nil {
		return TransferResult{}, err
	}
	if to.Status != StatusActive {
		return TransferResult{}, transferError("department_id", "department_archived", "The department is archived.")
	}
	if c.DepartmentID != nil && *c.DepartmentID == to.ID {
		return TransferResult{}, transferError("department_id", "same_department", "The conversation is already in this department.")
	}
	if in.AssigneeID != nil {
		ok, err := q.IsDepartmentMember(ctx, db.IsDepartmentMemberParams{DepartmentID: to.ID, UserID: *in.AssigneeID})
		if err != nil {
			return TransferResult{}, err
		}
		if !ok {
			return TransferResult{}, transferError("assignee_id", "assignee_not_member", "The assignee is not a member of the department.")
		}
	}
	var from *db.Department
	if c.DepartmentID != nil {
		d, err := q.GetDepartment(ctx, *c.DepartmentID)
		if err != nil {
			return TransferResult{}, err
		}
		from = &d
	}
	reason := "transfer"
	if _, err := q.SetConversationDepartment(ctx, db.SetConversationDepartmentParams{ID: c.ID, DepartmentID: &to.ID,
		RoutingState: "placed", RoutingReason: &reason}); err != nil {
		return TransferResult{}, err
	}
	updated, err := q.SetConversationAssignee(ctx, db.SetConversationAssigneeParams{ID: c.ID, AssigneeID: in.AssigneeID})
	if err != nil {
		return TransferResult{}, err
	}
	if in.AssigneeID == nil {
		// Nobody named: the target department's assignment mode decides.
		var not []uuid.UUID
		assign := s.assignTo
		if in.bulk {
			assign = s.assignQuietly
			if c.AssigneeID != nil {
				not = []uuid.UUID{*c.AssigneeID}
			}
		}
		who, err := s.AutoAssign(ctx, tx, q, updated, to, nil, not...)
		if err != nil {
			return TransferResult{}, err
		}
		if who != nil {
			if updated, err = assign(ctx, tx, q, updated, *who, Actor{Type: "system"}); err != nil {
				return TransferResult{}, err
			}
		}
	}
	if _, err := q.RevokeAccessGrants(ctx, c.ID); err != nil {
		return TransferResult{}, err
	}
	var note *string
	if in.Note != "" {
		note = &in.Note
	}
	detail, _ := json.Marshal(map[string]any{"assignee_id": in.AssigneeID, "previous_assignee_id": c.AssigneeID})
	t, err := q.InsertConversationTransfer(ctx, db.InsertConversationTransferParams{ConversationID: c.ID, ContactID: c.ContactID,
		Kind: "transfer", FromDepartmentID: c.DepartmentID, ToDepartmentID: &to.ID, Reason: reason, ActorType: actor.Type, ActorID: actor.ID,
		Note: note, Result: "done", Detail: detail})
	if err != nil {
		return TransferResult{}, err
	}
	st, err := s.settings(ctx, q)
	if err != nil {
		return TransferResult{}, err
	}
	switch {
	case st.TransferVisibility == VisibilityTransferrer && actor.Type == "user" && actor.ID != nil:
		if _, err := q.InsertAccessGrant(ctx, db.InsertAccessGrantParams{ConversationID: c.ID, UserID: actor.ID, TransferID: t.ID}); err != nil {
			return TransferResult{}, err
		}
	case st.TransferVisibility == VisibilityOldDepartment && from != nil:
		if _, err := q.InsertAccessGrant(ctx, db.InsertAccessGrantParams{ConversationID: c.ID, DepartmentID: &from.ID, TransferID: t.ID}); err != nil {
			return TransferResult{}, err
		}
	}
	act := activity.Actor{Type: actor.Type, ID: actor.ID}
	if actor.Type == ActorAutomation.Type {
		// The timeline has no automation actor: the system, by automation.
		act = activity.System
	}
	if to.AiProfileID != nil && (updated.AiProfileID == nil || *updated.AiProfileID != *to.AiProfileID) {
		prev := updated.AiProfileID
		if updated, err = q.SetConversationAIProfile(ctx, db.SetConversationAIProfileParams{ID: c.ID, AiProfileID: to.AiProfileID}); err != nil {
			return TransferResult{}, err
		}
		if _, err := activity.Record(ctx, tx, q, c.ID, activity.AIProfileChanged, act, activity.Data{"from": prev, "to": to.AiProfileID,
			"to_department": map[string]any{"id": to.ID, "code": to.Code, "name": to.Name}}); err != nil {
			return TransferResult{}, err
		}
	}
	data := activity.Data{"transfer_id": t.ID, "to": map[string]any{"id": to.ID, "code": to.Code, "name": to.Name}, "note": in.Note}
	if actor.Type == ActorAutomation.Type {
		data["by"] = "automation"
	}
	if from != nil {
		data["from"] = map[string]any{"id": from.ID, "code": from.Code, "name": from.Name}
	}
	if in.AssigneeID != nil {
		data["assignee_id"] = in.AssigneeID
	}
	if _, err := activity.Record(ctx, tx, q, c.ID, activity.Transferred, act, data); err != nil {
		return TransferResult{}, err
	}
	if in.Note != "" {
		authorType, author := "system", (*uuid.UUID)(nil)
		if actor.Type == "user" {
			authorType, author = "user", actor.ID
		}
		// With departments-notes the note is for the receiving department.
		var audience *string
		var dept *uuid.UUID
		if ok, err := s.gate.Active(ctx, KeyNotes); err != nil {
			return TransferResult{}, err
		} else if ok {
			a := "department"
			audience, dept = &a, &to.ID
		}
		if _, err := q.InsertConversationNote(ctx, db.InsertConversationNoteParams{ConversationID: c.ID, AuthorType: authorType, AuthorID: author,
			Body: in.Note, Audience: audience, DepartmentID: dept}); err != nil {
			return TransferResult{}, err
		}
	}
	if err := audit.Record(ctx, q, audit.Entry{Action: "conversation.transfer", EntityType: "conversation", EntityID: &c.ID,
		Changes: map[string]any{"department_id": []any{c.DepartmentID, to.ID}, "assignee_id": []any{c.AssigneeID, in.AssigneeID}}}); err != nil {
		return TransferResult{}, err
	}
	if err := realtime.PublishConversationChange(ctx, tx, c, updated); err != nil {
		return TransferResult{}, err
	}
	if err := webhooks.ConversationTransferred(ctx, tx, updated, from, to, t); err != nil {
		return TransferResult{}, err
	}
	for _, h := range s.transferHooks {
		if err := h(ctx, tx, q, updated, to.ID); err != nil {
			return TransferResult{}, err
		}
	}
	if !in.bulk {
		if err := s.notifyTransferredIn(ctx, tx, q, p, updated, to, in.Note); err != nil {
			return TransferResult{}, err
		}
	}
	return TransferResult{Transfer: t, Conversation: updated}, nil
}

// notifyTransferredIn tells the assignee, or else the target's leads, that
// the conversation arrived (never the person who moved it).
func (s *Service) notifyTransferredIn(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, c db.Conversation, to db.Department,
	note string) error {
	var users []uuid.UUID
	if c.AssigneeID != nil {
		users = []uuid.UUID{*c.AssigneeID}
	} else {
		ids, err := q.ListDepartmentLeadIDs(ctx, to.ID)
		if err != nil {
			return err
		}
		users = ids
	}
	var exclude []uuid.UUID
	actorName := "Messora"
	if p != nil {
		if p.Kind == principal.KindUser {
			exclude = []uuid.UUID{p.ID}
		}
		if p.Name != "" {
			actorName = p.Name
		}
	}
	users = without(users, exclude)
	if len(users) == 0 {
		return nil
	}
	contact := ""
	if ct, err := q.GetContact(ctx, c.ContactID); err == nil {
		contact = messaging.ContactLabel(ctx, q, ct)
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.ConversationTransferredIn, Users: users,
		Params: map[string]string{"department": to.Name, "actor": actorName, "contact": contact, "note": activity.Preview(note, 140)},
		Link:   "/inbox?status=all&c=" + c.ID.String(), GroupKey: c.ID.String(), Data: map[string]string{"conversation_id": c.ID.String()}})
}

func without(ids, drop []uuid.UUID) []uuid.UUID {
	out := ids[:0:0]
	for _, id := range ids {
		keep := true
		for _, d := range drop {
			if d == id {
				keep = false
			}
		}
		if keep {
			out = append(out, id)
		}
	}
	return out
}

// Transfers is the conversation's department history for someone who may
// read it.
func (s *Service) Transfers(ctx context.Context, p *principal.Principal, conversationID uuid.UUID) ([]db.ListConversationTransfersNamedRow, error) {
	if err := s.Require(ctx); err != nil {
		return nil, err
	}
	q := db.New(s.pool)
	c, err := q.GetConversation(ctx, conversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, apperr.NotFound("Conversation not found")
	}
	if err != nil {
		return nil, err
	}
	if s.convAccess != nil {
		a, err := s.convAccess(ctx, q, p, c)
		if err != nil {
			return nil, err
		}
		if a == AccessNone {
			return nil, apperr.NotFound("Conversation not found")
		}
	}
	return q.ListConversationTransfersNamed(ctx, conversationID)
}

// TransferRows is the named history of a conversation (no access check:
// the caller just transferred it).
func (s *Service) TransferRows(ctx context.Context, conversationID uuid.UUID) ([]db.ListConversationTransfersNamedRow, error) {
	return db.New(s.pool).ListConversationTransfersNamed(ctx, conversationID)
}
