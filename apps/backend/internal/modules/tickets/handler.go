package tickets

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the tickets endpoints. Require answers 403
// EXTENSION_NOT_ACTIVE unless the extension key is active.
type Handler struct {
	svc     *Service
	require func(ctx context.Context, key string) error
	log     *slog.Logger
}

// Extension keys the handler checks.
const (
	KeyTickets = "departments-tickets"
	KeyNotes   = "departments-notes"
)

// NewHandler returns the handler.
func NewHandler(svc *Service, require func(ctx context.Context, key string) error, log *slog.Logger) *Handler {
	return &Handler{svc: svc, require: require, log: log}
}

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	httpx.WriteError(w, r, err, h.log)
}

// gate checks the tickets extension (and others) before an operation.
func (h *Handler) gate(w http.ResponseWriter, r *http.Request, keys ...string) bool {
	for _, k := range append([]string{KeyTickets}, keys...) {
		if err := h.require(r.Context(), k); err != nil {
			h.fail(w, r, err)
			return false
		}
	}
	return true
}

func ref(id *uuid.UUID, code, name *string) *api.DepartmentRef {
	if id == nil || code == nil || name == nil {
		return nil
	}
	return &api.DepartmentRef{Id: *id, Code: *code, Name: *name}
}

func userRef(id *uuid.UUID, name *string) *api.UserRef {
	if id == nil {
		return nil
	}
	out := &api.UserRef{Id: *id}
	if name != nil {
		out.Name = *name
	}
	return out
}

// toAPI is the API form of a ticket row.
func toAPI(r db.GetTicketRowRow) api.Ticket {
	return api.Ticket{Id: r.ID, Number: r.Number, Subject: r.Subject, Status: api.TicketStatus(r.Status), Priority: api.TicketPriority(r.Priority),
		Department: ref(r.DepartmentID, r.DepartmentCode, r.DepartmentName), Assignee: userRef(r.AssigneeID, r.AssigneeName),
		Overdue: &r.Overdue, Contact: api.TicketContact{Id: r.ContactID, Name: r.ContactName, Phone: r.ContactPhone}, ConversationId: r.ConversationID,
		CreatedBy: r.CreatedBy, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, ResolvedAt: r.ResolvedAt, ClosedAt: r.ClosedAt}
}

func (h *Handler) writeTicket(w http.ResponseWriter, r *http.Request, status int, id uuid.UUID) {
	row, err := h.svc.q.GetTicketRow(r.Context(), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, status, toAPI(row))
}

func (h *Handler) writeList(w http.ResponseWriter, r *http.Request, rows []db.ListTicketsRow, limit int) {
	next := ""
	if limit > 0 && len(rows) > limit {
		rows = rows[:limit]
		next = rows[limit-1].ID.String()
	}
	out := make([]api.Ticket, len(rows))
	for i, t := range rows {
		out[i] = toAPI(db.GetTicketRowRow(t))
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}

// ListTickets implements api.ServerInterface.
func (h *Handler) ListTickets(w http.ResponseWriter, r *http.Request, params api.ListTicketsParams) {
	if !h.gate(w, r) {
		return
	}
	p := principal.From(r.Context())
	f := Filter{Status: (*string)(params.Status), Priority: (*string)(params.Priority), DepartmentID: params.DepartmentId,
		ContactID: params.ContactId, ConversationID: params.ConversationId, Q: params.Q, Overdue: params.Overdue != nil && *params.Overdue}
	if a := params.Assignee; a != nil {
		switch *a {
		case "me":
			if p.Kind == principal.KindUser {
				id := p.ID
				f.AssigneeID = &id
			}
		case "unassigned":
			f.Unassigned = true
		default:
			id, err := uuid.Parse(*a)
			if err != nil {
				h.fail(w, r, apperr.Validation("assignee", "Use me, unassigned or a user ID."))
				return
			}
			f.AssigneeID = &id
		}
	}
	var cursor *uuid.UUID
	if params.Cursor != nil {
		id, err := uuid.Parse(*params.Cursor)
		if err != nil {
			h.fail(w, r, apperr.Validation("cursor", "Invalid cursor"))
			return
		}
		cursor = &id
	}
	limit := 50
	if params.Limit != nil {
		limit = min(max(*params.Limit, 1), 100)
	}
	rows, err := h.svc.List(r.Context(), p, f, cursor, limit+1)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeList(w, r, rows, limit)
}

// CreateTicket implements api.ServerInterface.
func (h *Handler) CreateTicket(w http.ResponseWriter, r *http.Request) {
	if !h.gate(w, r) {
		return
	}
	var req api.CreateTicketRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	in := CreateInput{Subject: req.Subject, ContactID: req.ContactId, ConversationID: req.ConversationId, DepartmentID: req.DepartmentId,
		AssigneeID: req.AssigneeId}
	if req.Priority != nil {
		in.Priority = string(*req.Priority)
	}
	t, err := h.svc.Create(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeTicket(w, r, http.StatusCreated, t.ID)
}

// GetTicket implements api.ServerInterface.
func (h *Handler) GetTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	if !h.gate(w, r) {
		return
	}
	row, err := h.svc.Get(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, toAPI(row))
}

// UpdateTicket implements api.ServerInterface.
func (h *Handler) UpdateTicket(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	if !h.gate(w, r) {
		return
	}
	var req api.UpdateTicketRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	in := UpdateInput{Subject: req.Subject, Status: (*string)(req.Status), Priority: (*string)(req.Priority), DepartmentID: req.DepartmentId,
		ClearDepartment: req.ClearDepartment != nil && *req.ClearDepartment, AssigneeID: req.AssigneeId,
		ClearAssignee: req.ClearAssignee != nil && *req.ClearAssignee}
	if _, err := h.svc.Update(r.Context(), principal.From(r.Context()), id, in); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeTicket(w, r, http.StatusOK, id)
}

// SendTicketMessage implements api.ServerInterface.
func (h *Handler) SendTicketMessage(w http.ResponseWriter, r *http.Request, id api.TicketId, _ api.SendTicketMessageParams) {
	if !h.gate(w, r) {
		return
	}
	var req api.TicketMessageRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	in, params, err := conversations.ReplyInput(req.Message)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	m, err := h.svc.Send(r.Context(), principal.From(r.Context()), id, req.PhoneNumberId, in, params)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusAccepted, conversations.MessageToAPI(m))
}

// LinkTicketMessages implements api.ServerInterface.
func (h *Handler) LinkTicketMessages(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	if !h.gate(w, r) {
		return
	}
	var req api.LinkTicketMessagesRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	p := principal.From(r.Context())
	n, err := h.svc.LinkMessages(r.Context(), p, id, req.MessageIds)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	ids, err := h.svc.MessageIDs(r.Context(), p, id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, map[string]any{"linked": n, "message_ids": ids})
}

// ListTicketNotes implements api.ServerInterface.
func (h *Handler) ListTicketNotes(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	if !h.gate(w, r) {
		return
	}
	rows, err := h.svc.Notes(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.TicketNote, len(rows))
	for i, n := range rows {
		out[i] = api.TicketNote{Id: n.ID, Author: userRef(n.AuthorID, n.AuthorName), Body: n.Body, Audience: api.NoteAudience(n.Audience),
			Department: ref(n.DepartmentID, n.DepartmentCode, n.DepartmentName), CreatedAt: n.CreatedAt}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateTicketNote implements api.ServerInterface.
func (h *Handler) CreateTicketNote(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	if !h.gate(w, r, KeyNotes) {
		return
	}
	var req api.CreateTicketNoteRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	audience := ""
	if req.Audience != nil {
		audience = string(*req.Audience)
	}
	p := principal.From(r.Context())
	n, err := h.svc.AddNote(r.Context(), p, id, req.Body, audience)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	rows, err := h.svc.q.ListTicketNotes(r.Context(), db.ListTicketNotesParams{TicketID: id, Lim: 100})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	for _, row := range rows {
		if row.ID == n.ID {
			httpx.JSON(w, r, http.StatusCreated, api.TicketNote{Id: row.ID, Author: userRef(row.AuthorID, row.AuthorName), Body: row.Body,
				Audience: api.NoteAudience(row.Audience), Department: ref(row.DepartmentID, row.DepartmentCode, row.DepartmentName),
				CreatedAt: row.CreatedAt})
			return
		}
	}
	h.fail(w, r, errNotFound)
}

// ListTicketEvents implements api.ServerInterface.
func (h *Handler) ListTicketEvents(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	if !h.gate(w, r) {
		return
	}
	rows, err := h.svc.Events(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.TicketEvent, len(rows))
	for i, e := range rows {
		data := map[string]any{}
		_ = json.Unmarshal(e.Data, &data)
		out[i] = api.TicketEvent{Id: e.ID, Kind: api.TicketEventKind(e.Kind), ActorType: api.TicketEventActorType(e.ActorType),
			Actor: userRef(e.ActorID, e.ActorName), Data: data, CreatedAt: e.CreatedAt}
		if e.ActorType != "user" {
			out[i].Actor = nil
		}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListConversationTickets implements api.ServerInterface.
func (h *Handler) ListConversationTickets(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	if !h.gate(w, r) {
		return
	}
	rows, err := h.svc.ConversationTickets(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeList(w, r, rows, 0)
}
