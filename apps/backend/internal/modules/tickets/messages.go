package tickets

import (
	"context"
	"slices"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Inbox is what tickets need from the inbox.
type Inbox interface {
	SendToContact(ctx context.Context, p *principal.Principal, contactID, phoneNumberID uuid.UUID, department *uuid.UUID,
		in messaging.SendInput, params *campaigns.Params) (db.Message, uuid.UUID, error)
	Reply(ctx context.Context, p *principal.Principal, id uuid.UUID, in messaging.SendInput, params *campaigns.Params) (db.Message, error)
	Get(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.ListConversationsRow, conversations.Access, error)
}

// SetInbox installs the inbox.
func (s *Service) SetInbox(i Inbox) { s.inbox = i }

// SetActive installs the extension check (departments-tickets active).
func (s *Service) SetActive(fn func(ctx context.Context) (bool, error)) { s.active = fn }

// SetNotes installs departments-notes for ticket notes.
func (s *Service) SetNotes(n conversations.DepartmentNotes) { s.notes = n }

func (s *Service) isActive(ctx context.Context) (bool, error) {
	if s.active == nil {
		return true, nil
	}
	return s.active(ctx)
}

// Send writes to the ticket's contact: in the ticket's conversation, or,
// for a ticket without one, in the contact's conversation on
// phoneNumberID (started if needed), which then becomes the ticket's. The
// message is linked to the ticket.
func (s *Service) Send(ctx context.Context, p *principal.Principal, id uuid.UUID, phoneNumberID *uuid.UUID, in messaging.SendInput,
	params *campaigns.Params) (db.Message, error) {
	t, err := s.load(ctx, s.q, p, id, false)
	if err != nil {
		return db.Message{}, err
	}
	var m db.Message
	conv := t.ConversationID
	if conv != nil {
		m, err = s.inbox.Reply(ctx, p, *conv, in, params)
	} else {
		if phoneNumberID == nil {
			return db.Message{}, apperr.Validation("phone_number_id", "A ticket without a conversation needs the number to write from.")
		}
		var c uuid.UUID
		m, c, err = s.inbox.SendToContact(ctx, p, t.ContactID, *phoneNumberID, t.DepartmentID, in, params)
		conv = &c
	}
	if err != nil {
		return m, windowClosed(err)
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if t.ConversationID == nil && conv != nil && *conv != uuid.Nil {
			if _, err := q.SetTicketConversation(ctx, db.SetTicketConversationParams{ID: id, ConversationID: conv}); err != nil {
				return err
			}
		}
		var by *uuid.UUID
		if p != nil && p.Kind == principal.KindUser {
			by = &p.ID
		}
		if _, err := q.LinkTicketMessage(ctx, db.LinkTicketMessageParams{TicketID: id, MessageID: m.ID, LinkedBy: by}); err != nil {
			return err
		}
		return event(ctx, q, p, id, "message_sent", map[string]any{"message_id": m.ID, "conversation_id": conv})
	})
	return m, err
}

// windowClosed marks the inbox's "outside the 24-hour window" refusal with
// the detail window_closed (template_required).
func windowClosed(err error) error {
	e, ok := apperr.As(err)
	if !ok || e.Code != "OUTSIDE_SERVICE_WINDOW" {
		return err
	}
	out := *e
	out.Details = append(slices.Clone(e.Details), apperr.Detail{Field: "message.template", Code: "window_closed", Message: "template_required"})
	return &out
}

// MessageIDs are the messages linked to the ticket.
func (s *Service) MessageIDs(ctx context.Context, p *principal.Principal, id uuid.UUID) ([]uuid.UUID, error) {
	if _, err := s.load(ctx, s.q, p, id, false); err != nil {
		return nil, err
	}
	return s.q.TicketMessageIDs(ctx, id)
}

// Events is the ticket's history, oldest first.
func (s *Service) Events(ctx context.Context, p *principal.Principal, id uuid.UUID) ([]db.ListTicketEventsRow, error) {
	if _, err := s.load(ctx, s.q, p, id, false); err != nil {
		return nil, err
	}
	return s.q.ListTicketEvents(ctx, db.ListTicketEventsParams{TicketID: id, Lim: 500})
}

// ConversationTickets are the conversation's tickets p may see (404 when
// p may not read the conversation).
func (s *Service) ConversationTickets(ctx context.Context, p *principal.Principal, conversationID uuid.UUID) ([]db.ListTicketsRow, error) {
	if _, _, err := s.inbox.Get(ctx, p, conversationID); err != nil {
		return nil, err
	}
	return s.List(ctx, p, Filter{ConversationID: &conversationID}, nil, 100)
}

// AddNote adds an internal note to a ticket (departments-notes: the
// handler refuses it without the extension). Audience "department" keeps
// it within the ticket's department; "@code" mentions a department, whose
// members who may see the ticket are told.
func (s *Service) AddNote(ctx context.Context, p *principal.Principal, id uuid.UUID, body, audience string) (db.TicketNote, error) {
	body = strings.TrimSpace(body)
	if body == "" || len([]rune(body)) > 4000 {
		return db.TicketNote{}, apperr.Validation("body", "A note has 1 to 4000 characters.")
	}
	var n db.TicketNote
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		t, err := s.load(ctx, q, p, id, false)
		if err != nil {
			return err
		}
		aud, dept := "company", (*uuid.UUID)(nil)
		if audience == "department" {
			if t.DepartmentID == nil {
				return apperr.Validation("audience", "A department note needs a ticket in a department.")
			}
			aud, dept = "department", t.DepartmentID
		}
		var author *uuid.UUID
		if p != nil && p.Kind == principal.KindUser {
			author = &p.ID
		}
		if n, err = q.InsertTicketNote(ctx, db.InsertTicketNoteParams{TicketID: id, AuthorID: author, Body: body, Audience: aud,
			DepartmentID: dept}); err != nil {
			return err
		}
		if err := event(ctx, q, p, id, "note_added", map[string]any{"note_id": n.ID, "audience": aud}); err != nil {
			return err
		}
		return s.notifyMentions(ctx, tx, q, p, t, n)
	})
	return n, err
}

// notifyMentions tells the members of the departments a ticket note
// mentions who may see the ticket, except its author.
func (s *Service) notifyMentions(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, t db.Ticket, n db.TicketNote) error {
	if s.notes == nil {
		return nil
	}
	depts, err := s.notes.MentionDepartments(ctx, q, "ticket", n.ID, n.Body)
	if err != nil || len(depts) == 0 {
		return err
	}
	seen := map[uuid.UUID]bool{}
	if p != nil && p.Kind == principal.KindUser {
		seen[p.ID] = true
	}
	for _, d := range depts {
		var users []uuid.UUID
		for _, u := range d.Members {
			if seen[u] {
				continue
			}
			seen[u] = true
			// A member of the mentioned department sees the ticket when it is
			// theirs, assigned to them, or they read every conversation.
			deps, err := q.ListUserDepartmentIDs(ctx, u)
			if err != nil {
				return err
			}
			if (Viewer{UserID: u, Departments: deps}).Sees(t) {
				users = append(users, u)
			}
		}
		if len(users) == 0 {
			continue
		}
		if err := notify.Send(ctx, tx, notify.Event{Kind: notify.NoteDepartmentMention, Users: users,
			Params: map[string]string{"actor": actorName(p), "department": d.Name, "preview": preview(n.Body)},
			Link:   ticketLink(t.ID), GroupKey: t.ID.String(), Key: "ticket-note:" + n.ID.String() + ":" + d.ID.String(),
			Data: map[string]string{"ticket_id": t.ID.String(), "note_id": n.ID.String(), "department_id": d.ID.String()}}); err != nil {
			return err
		}
	}
	return nil
}

// Notes lists the ticket's notes, newest first; while departments-notes
// is active a department note is shown to its department, to members who
// read every conversation and to its author.
func (s *Service) Notes(ctx context.Context, p *principal.Principal, id uuid.UUID) ([]db.ListTicketNotesRow, error) {
	if _, err := s.load(ctx, s.q, p, id, false); err != nil {
		return nil, err
	}
	rows, err := s.q.ListTicketNotes(ctx, db.ListTicketNotesParams{TicketID: id, Lim: 100})
	if err != nil || s.notes == nil {
		return rows, err
	}
	if on, err := s.notes.NotesActive(ctx); err != nil || !on {
		return rows, err
	}
	v, err := s.ViewerOf(ctx, s.q, p)
	if err != nil {
		return nil, err
	}
	out := rows[:0:0]
	for _, r := range rows {
		if r.Audience != "department" || r.DepartmentID == nil || v.SeesAll || slices.Contains(v.Departments, *r.DepartmentID) ||
			(r.AuthorID != nil && *r.AuthorID == v.UserID) {
			out = append(out, r)
		}
	}
	return out, nil
}

// OnInbound is messaging's inbound hook: a customer message in the
// conversation of open tickets tells their assignees.
func (s *Service) OnInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message) error {
	if on, err := s.isActive(ctx); err != nil || !on {
		return err
	}
	open, err := q.OpenTicketsOfConversation(ctx, &conv.ID)
	if err != nil {
		return err
	}
	for _, t := range open {
		if t.AssigneeID == nil {
			continue
		}
		if err := notify.Send(ctx, tx, notify.Event{Kind: notify.TicketCustomerReplied, Users: []uuid.UUID{*t.AssigneeID},
			Params: map[string]string{"contact": conversations.ContactLabel(ctx, q, t.ContactID), "number": strconv.FormatInt(t.Number, 10),
				"preview": preview(m.Body)},
			Link: ticketLink(t.ID), GroupKey: t.ID.String(), Key: "ticket-msg:" + t.ID.String() + ":" + m.ID.String(),
			Data: map[string]string{"ticket_id": t.ID.String(), "conversation_id": conv.ID.String(), "message_id": m.ID.String()}}); err != nil {
			return err
		}
	}
	return nil
}

// Announce is the hook that emits the ticket.* webhooks and tells a new
// assignee (ticket.assigned).
func Announce(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, before *db.Ticket, after db.Ticket) error {
	if before == nil {
		if err := webhooks.TicketEvent(ctx, tx, webhooks.TypeTicketCreated, after, "", nil); err != nil {
			return err
		}
	} else {
		if before.Status != after.Status {
			if err := webhooks.TicketEvent(ctx, tx, webhooks.TypeTicketStatusChanged, after, before.Status, nil); err != nil {
				return err
			}
		}
		var changed []string
		if before.Subject != after.Subject {
			changed = append(changed, "subject")
		}
		if before.Priority != after.Priority {
			changed = append(changed, "priority")
		}
		if !sameID(before.DepartmentID, after.DepartmentID) {
			changed = append(changed, "department")
		}
		if !sameID(before.AssigneeID, after.AssigneeID) {
			changed = append(changed, "assignee")
		}
		if len(changed) > 0 {
			if err := webhooks.TicketEvent(ctx, tx, webhooks.TypeTicketUpdated, after, "", changed); err != nil {
				return err
			}
		}
	}
	if after.AssigneeID == nil || (before != nil && sameID(before.AssigneeID, after.AssigneeID)) ||
		(p != nil && p.Kind == principal.KindUser && p.ID == *after.AssigneeID) {
		return nil
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.TicketAssigned, Users: []uuid.UUID{*after.AssigneeID},
		Params: map[string]string{"actor": actorName(p), "number": strconv.FormatInt(after.Number, 10), "subject": after.Subject},
		Link:   ticketLink(after.ID), GroupKey: after.ID.String(),
		Data: map[string]string{"ticket_id": after.ID.String()}})
}

func ticketLink(id uuid.UUID) string { return "/tickets/" + id.String() }

func actorName(p *principal.Principal) string {
	if p == nil || p.Name == "" {
		return "Messora"
	}
	return p.Name
}

func preview(s string) string {
	r := []rune(s)
	if len(r) > 140 {
		return string(r[:139]) + "…"
	}
	return s
}
