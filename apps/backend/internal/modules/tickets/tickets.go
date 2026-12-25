// Package tickets is the departments-tickets extension (departments spec
// D13): tickets about a contact, numbered per company from #1001, linked
// to conversations and messages, seen by the conversation rule.
package tickets

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Permissions.
const (
	PermRead    = "tickets.read"
	PermManage  = "tickets.manage"
	PermReadAll = "conversations.read_all"
)

// Statuses and priorities.
var (
	Statuses   = []string{"open", "waiting_customer", "waiting_internal", "resolved", "closed"}
	Priorities = []string{"low", "normal", "high", "urgent"}
)

// Service manages tickets.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	log  *slog.Logger
	// hooks run in the transaction of a change (webhooks, notifications,
	// SLA); nil entries are skipped.
	hooks []Hook
	inbox Inbox
	// active reports whether departments-tickets is active (nil: always).
	active func(ctx context.Context) (bool, error)
	notes  conversations.DepartmentNotes
}

// Hook is told about a ticket change in its transaction: created (before
// is nil) or updated.
type Hook func(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, before *db.Ticket, after db.Ticket) error

// New returns the service.
func New(pool *pgxpool.Pool, log *slog.Logger) *Service {
	return &Service{pool: pool, q: db.New(pool), log: log}
}

// OnChange adds a hook.
func (s *Service) OnChange(h Hook) { s.hooks = append(s.hooks, h) }

// CreateInput is a new ticket. Without a department the conversation's
// department is used.
type CreateInput struct {
	Subject        string
	Priority       string
	ContactID      uuid.UUID
	ConversationID *uuid.UUID
	DepartmentID   *uuid.UUID
	AssigneeID     *uuid.UUID
}

// UpdateInput changes a ticket; nil fields stay, Clear* empties them.
type UpdateInput struct {
	Subject         *string
	Status          *string
	Priority        *string
	DepartmentID    *uuid.UUID
	ClearDepartment bool
	AssigneeID      *uuid.UUID
	ClearAssignee   bool
}

// Filter narrows List.
type Filter struct {
	Status, Priority, Q *string
	DepartmentID        *uuid.UUID
	AssigneeID          *uuid.UUID
	Unassigned          bool
	// Overdue lists only open tickets past their resolution target.
	Overdue        bool
	ContactID      *uuid.UUID
	ConversationID *uuid.UUID
}

// Viewer is who reads tickets.
type Viewer struct {
	UserID      uuid.UUID
	SeesAll     bool
	Departments []uuid.UUID
}

// Sees reports whether v may read t: everything with SeesAll; else a
// ticket assigned to v, in one of v's departments, or without a
// department and created by v.
func (v Viewer) Sees(t db.Ticket) bool {
	switch {
	case v.SeesAll:
		return true
	case t.AssigneeID != nil && *t.AssigneeID == v.UserID:
		return true
	case t.DepartmentID != nil:
		return slices.Contains(v.Departments, *t.DepartmentID)
	default:
		return t.CreatedBy != nil && *t.CreatedBy == v.UserID
	}
}

// ViewerOf describes p. A member with conversations.read_all and an API
// key (its scopes decide) see every ticket.
func (s *Service) ViewerOf(ctx context.Context, q *db.Queries, p *principal.Principal) (Viewer, error) {
	if p == nil || p.Kind != principal.KindUser {
		return Viewer{SeesAll: true}, nil
	}
	v := Viewer{UserID: p.ID, SeesAll: p.Has(PermReadAll)}
	if v.SeesAll {
		return v, nil
	}
	var err error
	v.Departments, err = q.ListUserDepartmentIDs(ctx, p.ID)
	return v, err
}

var errNotFound = apperr.NotFound("Ticket not found.")

func (s *Service) tx(ctx context.Context, fn func(pgx.Tx, *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// actor is p as a ticket event's actor.
func actor(p *principal.Principal) (string, *uuid.UUID) {
	if p == nil {
		return "system", nil
	}
	id := p.ID
	switch p.Kind {
	case principal.KindUser:
		return "user", &id
	case principal.KindAPIKey:
		return "api_key", &id
	}
	return "system", nil
}

// event records a ticket event.
func event(ctx context.Context, q *db.Queries, p *principal.Principal, ticket uuid.UUID, kind string, data map[string]any) error {
	if data == nil {
		data = map[string]any{}
	}
	raw, err := json.Marshal(data)
	if err != nil {
		return err
	}
	typ, id := actor(p)
	_, err = q.InsertTicketEvent(ctx, db.InsertTicketEventParams{TicketID: ticket, Kind: kind, ActorType: typ, ActorID: id, Data: raw})
	return err
}

func (s *Service) checkDepartment(ctx context.Context, q *db.Queries, id *uuid.UUID) error {
	if id == nil {
		return nil
	}
	d, err := q.GetDepartment(ctx, *id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && d.Status != "active") {
		return apperr.Validation("department_id", "Choose an active department.")
	}
	return err
}

func (s *Service) checkAssignee(ctx context.Context, q *db.Queries, id *uuid.UUID) error {
	if id == nil {
		return nil
	}
	ok, err := q.IsWorkspaceMember(ctx, *id)
	if err == nil && !ok {
		return apperr.Validation("assignee_id", "Choose an active member of the workspace.")
	}
	return err
}

func validSubject(s string) (string, error) {
	s = strings.TrimSpace(s)
	if n := len([]rune(s)); n < 1 || n > 200 {
		return "", apperr.Validation("subject", "A subject has 1 to 200 characters.")
	}
	return s, nil
}

// Create opens a ticket with the company's next number.
func (s *Service) Create(ctx context.Context, p *principal.Principal, in CreateInput) (db.Ticket, error) {
	subject, err := validSubject(in.Subject)
	if err != nil {
		return db.Ticket{}, err
	}
	if in.Priority == "" {
		in.Priority = "normal"
	}
	if !slices.Contains(Priorities, in.Priority) {
		return db.Ticket{}, apperr.Validation("priority", "Choose low, normal, high or urgent.")
	}
	var t db.Ticket
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := q.GetContact(ctx, in.ContactID); errors.Is(err, pgx.ErrNoRows) {
			return apperr.Validation("contact_id", "Choose a contact of the workspace.")
		} else if err != nil {
			return err
		}
		if in.ConversationID != nil {
			c, err := q.GetConversation(ctx, *in.ConversationID)
			if errors.Is(err, pgx.ErrNoRows) || (err == nil && c.ContactID != in.ContactID) {
				return apperr.Validation("conversation_id", "Choose a conversation of the ticket's contact.")
			} else if err != nil {
				return err
			}
			if in.DepartmentID == nil {
				in.DepartmentID = c.DepartmentID
			}
		}
		if err := s.checkDepartment(ctx, q, in.DepartmentID); err != nil {
			return err
		}
		if err := s.checkAssignee(ctx, q, in.AssigneeID); err != nil {
			return err
		}
		number, err := q.NextTicketNumber(ctx)
		if err != nil {
			return err
		}
		var creator *uuid.UUID
		if p != nil && p.Kind == principal.KindUser {
			creator = &p.ID
		}
		if t, err = q.InsertTicket(ctx, db.InsertTicketParams{Number: number, Subject: subject, Status: "open", Priority: in.Priority,
			DepartmentID: in.DepartmentID, AssigneeID: in.AssigneeID, ContactID: in.ContactID, ConversationID: in.ConversationID,
			CreatedBy: creator}); err != nil {
			return err
		}
		if err := event(ctx, q, p, t.ID, "created", map[string]any{"number": t.Number, "subject": t.Subject, "priority": t.Priority}); err != nil {
			return err
		}
		return s.run(ctx, tx, q, p, nil, t)
	})
	return t, err
}

func (s *Service) run(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, before *db.Ticket, after db.Ticket) error {
	for _, h := range s.hooks {
		if err := h(ctx, tx, q, p, before, after); err != nil {
			return err
		}
	}
	return nil
}

// load reads a ticket p may see (404 otherwise).
func (s *Service) load(ctx context.Context, q *db.Queries, p *principal.Principal, id uuid.UUID, lock bool) (db.Ticket, error) {
	var t db.Ticket
	var err error
	if lock {
		t, err = q.GetTicketForUpdate(ctx, id)
	} else {
		t, err = q.GetTicket(ctx, id)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return t, errNotFound
	}
	if err != nil {
		return t, err
	}
	v, err := s.ViewerOf(ctx, q, p)
	if err != nil {
		return t, err
	}
	if !v.Sees(t) {
		return t, errNotFound
	}
	return t, nil
}

// Get returns a ticket p may see with its contact, department and
// assignee.
func (s *Service) Get(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.GetTicketRowRow, error) {
	if _, err := s.load(ctx, s.q, p, id, false); err != nil {
		return db.GetTicketRowRow{}, err
	}
	return s.q.GetTicketRow(ctx, id)
}

// Update changes a ticket. Any status may follow any other, except that a
// closed ticket only opens again.
func (s *Service) Update(ctx context.Context, p *principal.Principal, id uuid.UUID, in UpdateInput) (db.Ticket, error) {
	var t db.Ticket
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		before, err := s.load(ctx, q, p, id, true)
		if err != nil {
			return err
		}
		next := before
		var changes []change
		if in.Subject != nil {
			sub, err := validSubject(*in.Subject)
			if err != nil {
				return err
			}
			if sub != before.Subject {
				next.Subject = sub
				changes = append(changes, change{"subject_changed", map[string]any{"from": before.Subject, "to": sub}})
			}
		}
		if in.Status != nil && *in.Status != before.Status {
			if !slices.Contains(Statuses, *in.Status) {
				return apperr.Validation("status", "Choose open, waiting_customer, waiting_internal, resolved or closed.")
			}
			if before.Status == "closed" && *in.Status != "open" {
				return apperr.Validation("status", "A closed ticket can only be opened again.")
			}
			next.Status = *in.Status
			changes = append(changes, change{"status_changed", map[string]any{"from": before.Status, "to": next.Status}})
		}
		if in.Priority != nil && *in.Priority != before.Priority {
			if !slices.Contains(Priorities, *in.Priority) {
				return apperr.Validation("priority", "Choose low, normal, high or urgent.")
			}
			next.Priority = *in.Priority
			changes = append(changes, change{"priority_changed", map[string]any{"from": before.Priority, "to": next.Priority}})
		}
		if in.ClearDepartment {
			next.DepartmentID = nil
		} else if in.DepartmentID != nil {
			if err := s.checkDepartment(ctx, q, in.DepartmentID); err != nil {
				return err
			}
			next.DepartmentID = in.DepartmentID
		}
		if !sameID(before.DepartmentID, next.DepartmentID) {
			changes = append(changes, change{"department_changed", map[string]any{"from": before.DepartmentID, "to": next.DepartmentID}})
		}
		if in.ClearAssignee {
			next.AssigneeID = nil
		} else if in.AssigneeID != nil {
			if err := s.checkAssignee(ctx, q, in.AssigneeID); err != nil {
				return err
			}
			next.AssigneeID = in.AssigneeID
		}
		if !sameID(before.AssigneeID, next.AssigneeID) {
			changes = append(changes, change{"assignee_changed", map[string]any{"from": before.AssigneeID, "to": next.AssigneeID}})
		}
		if len(changes) == 0 {
			t = before
			return nil
		}
		if t, err = q.UpdateTicket(ctx, db.UpdateTicketParams{ID: id, Subject: next.Subject, Status: next.Status, Priority: next.Priority,
			DepartmentID: next.DepartmentID, AssigneeID: next.AssigneeID, ConversationID: next.ConversationID}); err != nil {
			return err
		}
		for _, c := range changes {
			if err := event(ctx, q, p, id, c.kind, c.data); err != nil {
				return err
			}
		}
		return s.run(ctx, tx, q, p, &before, t)
	})
	return t, err
}

// change is one recorded change of an update.
type change struct {
	kind string
	data map[string]any
}

func sameID(a, b *uuid.UUID) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

// List returns a page of the tickets p may see, newest first.
func (s *Service) List(ctx context.Context, p *principal.Principal, f Filter, cursor *uuid.UUID, limit int) ([]db.ListTicketsRow, error) {
	v, err := s.ViewerOf(ctx, s.q, p)
	if err != nil {
		return nil, err
	}
	if f.Status != nil && !slices.Contains(Statuses, *f.Status) {
		return nil, apperr.Validation("status", "Choose open, waiting_customer, waiting_internal, resolved or closed.")
	}
	if f.Priority != nil && !slices.Contains(Priorities, *f.Priority) {
		return nil, apperr.Validation("priority", "Choose low, normal, high or urgent.")
	}
	if f.Q != nil {
		if q := strings.TrimPrefix(strings.TrimSpace(*f.Q), "#"); q != "" {
			f.Q = &q
		} else {
			f.Q = nil
		}
	}
	// A number is found however it is written: 0555 101 51 03.
	var phone *string
	if f.Q != nil {
		phone = phoneDigits(*f.Q)
	}
	deps := v.Departments
	if deps == nil {
		deps = []uuid.UUID{}
	}
	return s.q.ListTickets(ctx, db.ListTicketsParams{Cursor: cursor, SeesAll: v.SeesAll, Viewer: &v.UserID, Departments: deps,
		Status: f.Status, Priority: f.Priority, DepartmentID: f.DepartmentID, AssigneeID: f.AssigneeID, Unassigned: f.Unassigned, OnlyOverdue: f.Overdue,
		ContactID: f.ContactID, ConversationID: f.ConversationID, Q: f.Q, Phone: phone, Lim: int32(min(max(limit, 1), 100))})
}

// phoneDigits returns the digits of a search that looks like (part of) a
// phone number, without the leading zeros of a national or 00 prefix; nil
// for anything else.
func phoneDigits(q string) *string {
	if strings.Trim(q, "0123456789 +-()./") != "" {
		return nil
	}
	d := strings.TrimLeft(strings.Map(func(r rune) rune {
		if r < '0' || r > '9' {
			return -1
		}
		return r
	}, q), "0")
	if len(d) < 4 {
		return nil
	}
	return &d
}

// LinkMessages links messages of the ticket's contact to it (422 for a
// message of another contact). It returns how many were new.
func (s *Service) LinkMessages(ctx context.Context, p *principal.Principal, id uuid.UUID, messageIDs []uuid.UUID) (int, error) {
	if len(messageIDs) == 0 || len(messageIDs) > 100 {
		return 0, apperr.Validation("message_ids", "Link 1 to 100 messages.")
	}
	added := 0
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		t, err := s.load(ctx, q, p, id, true)
		if err != nil {
			return err
		}
		own, err := q.MessagesOfContact(ctx, db.MessagesOfContactParams{Ids: messageIDs, ContactID: t.ContactID})
		if err != nil {
			return err
		}
		for _, m := range messageIDs {
			if !slices.Contains(own, m) {
				return apperr.Validation("message_ids", "Only messages of the ticket's contact can be linked.")
			}
		}
		var by *uuid.UUID
		if p != nil && p.Kind == principal.KindUser {
			by = &p.ID
		}
		var linked []uuid.UUID
		seen := map[uuid.UUID]bool{}
		for _, m := range messageIDs {
			if seen[m] {
				continue
			}
			seen[m] = true
			n, err := q.LinkTicketMessage(ctx, db.LinkTicketMessageParams{TicketID: id, MessageID: m, LinkedBy: by})
			if err != nil {
				return err
			}
			if n > 0 {
				linked = append(linked, m)
			}
		}
		added = len(linked)
		if added == 0 {
			return nil
		}
		return event(ctx, q, p, id, "messages_linked", map[string]any{"message_ids": linked})
	})
	return added, err
}
