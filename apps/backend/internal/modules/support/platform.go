package support

import (
	"cmp"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The platform admin panel's side. Reads run with the platform role
// across companies; every write runs in a platform transaction scoped to
// the ticket's company (tenantTx) and is recorded in the platform audit
// log, and — when the company can see the change — in its own.

func admin(ctx context.Context) (*principal.Principal, error) {
	p := principal.From(ctx)
	if p == nil || !p.Platform {
		return nil, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	return p, nil
}

// both records an action in the platform audit log and, when public, in
// the company's.
func both(ctx context.Context, q txq, tenantID *uuid.UUID, public bool, action string, id uuid.UUID, changes map[string]any) error {
	if public && tenantID != nil {
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: action, EntityType: "support_ticket", EntityID: &id, Changes: changes}); err != nil {
			return err
		}
	}
	return audit.Record(ctx, q, audit.Entry{Action: "tenant." + strings.TrimPrefix(action, "support."), EntityType: "support_ticket",
		EntityID: &id, Tenant: tenantID, Changes: changes})
}

// tenantRef is a company reference (nil without one).
func tenantRef(id *uuid.UUID, name, slug *string) *api.TenantRef {
	if id == nil {
		return nil
	}
	return &api.TenantRef{Id: *id, Name: deref(name), Slug: deref(slug)}
}

// requester is an e-mail ticket's external sender.
func requester(t db.SupportTicket) *api.SupportRequester {
	if t.RequesterEmail == nil {
		return nil
	}
	loc := templates.Locale(cmp.Or(deref(t.RequesterLocale), "tr"))
	return &api.SupportRequester{Email: *t.RequesterEmail, Name: deref(t.RequesterName), Locale: api.SupportLocale(loc), UserId: t.LinkedUserID}
}

// PlatformList is the support inbox.
func (s *Service) PlatformList(ctx context.Context, p api.ListPlatformSupportTicketsParams) (api.PlatformSupportTicketList, error) {
	a, err := admin(ctx)
	if err != nil {
		return api.PlatformSupportTicketList{}, err
	}
	c := pctx(ctx)
	params := db.PlatformListSupportTicketsParams{Lim: 500, Category: p.Category, TenantID: p.TenantId}
	if p.Source != nil {
		params.Source = ptr(string(*p.Source))
	}
	if p.Status != nil {
		params.Status = ptr(string(*p.Status))
	}
	if p.Priority != nil {
		params.Priority = ptr(string(*p.Priority))
	}
	if p.Assignee != nil {
		switch v := strings.TrimSpace(*p.Assignee); v {
		case "", "all":
		case "me":
			params.AssigneeID = &a.ID
		case "none":
			params.Unassigned = true
		default:
			id, err := uuid.Parse(v)
			if err != nil {
				return api.PlatformSupportTicketList{}, apperr.Validation("assignee", "An admin's id, me or none")
			}
			params.AssigneeID = &id
		}
	}
	if p.Q != nil && strings.TrimSpace(*p.Q) != "" {
		params.Q = ptr(strings.TrimSpace(*p.Q))
	}
	rows, err := s.q.PlatformListSupportTickets(c, params)
	if err != nil {
		return api.PlatformSupportTicketList{}, err
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.PlatformSupportTicketList{}, err
	}
	now := s.now()
	out := api.PlatformSupportTicketList{Tickets: make([]api.PlatformSupportTicket, len(rows))}
	for i, r := range rows {
		t := r.SupportTicket
		v := widen[api.PlatformSupportTicket](ticketView(t, person(t.CreatedBy, r.CreatorName, r.CreatorEmail), 0, true))
		v.Tenant = tenantRef(t.TenantID, r.TenantName, r.TenantSlug)
		v.LinkedTenant = tenantRef(t.LinkedTenantID, r.LinkedTenantName, r.LinkedTenantSlug)
		v.Requester, v.InboundAddress = requester(t), t.InboundAddress
		v.Assignee = person(t.AssigneeID, r.AssigneeName, nil)
		v.Sla = sla(st, t, now)
		out.Tickets[i] = v
	}
	counts, err := s.q.PlatformSupportStatusCounts(c)
	if err != nil {
		return out, err
	}
	for _, n := range counts {
		switch n.Status {
		case "open":
			out.Counts.Open = n.N
		case "pending":
			out.Counts.Pending = n.N
		case "resolved":
			out.Counts.Resolved = n.N
		case "closed":
			out.Counts.Closed = n.N
		}
	}
	return out, nil
}

// PlatformGet is a ticket with its whole thread, internal notes included.
func (s *Service) PlatformGet(ctx context.Context, id uuid.UUID) (api.PlatformSupportTicketDetail, error) {
	if _, err := admin(ctx); err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	c := pctx(ctx)
	r, err := s.q.PlatformGetSupportTicket(c, id)
	if noRows(err) {
		return api.PlatformSupportTicketDetail{}, notFound()
	}
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	t := r.SupportTicket
	msgs, err := s.q.ListSupportMessages(c, db.ListSupportMessagesParams{TicketID: id, IncludeInternal: true})
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	atts, err := s.q.ListSupportAttachments(c, &id)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	replies := int64(0)
	for _, m := range msgs {
		if m.SupportMessage.Event == nil && !m.SupportMessage.Internal {
			replies++
		}
	}
	d := widen[api.PlatformSupportTicketDetail](ticketView(t, person(t.CreatedBy, r.CreatorName, r.CreatorEmail), replies, true))
	d.Tenant = tenantRef(t.TenantID, r.TenantName, r.TenantSlug)
	d.LinkedTenant = tenantRef(t.LinkedTenantID, r.LinkedTenantName, r.LinkedTenantSlug)
	d.Requester, d.InboundAddress = requester(t), t.InboundAddress
	d.Assignee = person(t.AssigneeID, r.AssigneeName, nil)
	d.Sla = sla(st, t, s.now())
	d.CreatorLocale = deref(r.CreatorLocale)
	if t.RequesterLocale != nil {
		d.CreatorLocale = *t.RequesterLocale
	}
	d.Messages, d.Attachments = thread(msgs, atts, true)
	if fid, err := s.q.GetFeedbackIDByTicket(c, &id); err == nil {
		d.FeedbackId = &fid
	}
	if t.MergedInto != nil {
		if m, err := s.q.GetSupportTicket(c, *t.MergedInto); err == nil {
			d.MergedInto = &struct {
				Id     uuid.UUID `json:"id"`
				Number string    `json:"number"`
			}{m.ID, Number(m.Number)}
		}
	}
	return d, nil
}

// ticketOf loads a ticket with the platform role.
func (s *Service) ticketOf(ctx context.Context, id uuid.UUID) (db.SupportTicket, error) {
	t, err := s.q.GetSupportTicket(pctx(ctx), id)
	if noRows(err) {
		return t, notFound()
	}
	return t, err
}

// PlatformUpdate changes a ticket's status, priority, category or assignee.
func (s *Service) PlatformUpdate(ctx context.Context, id uuid.UUID, req api.PlatformSupportTicketPatch) (api.PlatformSupportTicketDetail, error) {
	a, err := admin(ctx)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	t, err := s.ticketOf(ctx, id)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	statusChanged := ""
	err = s.tenantTx(ctx, t.TenantID, func(ctx context.Context, q txq) error {
		cur, err := q.GetSupportTicketForUpdate(ctx, id)
		if err != nil {
			return err
		}
		p := db.UpdateSupportTicketFieldsParams{ID: id}
		changes := map[string]any{}
		event := func(name string, internal bool, data map[string]any) error {
			raw, _ := json.Marshal(data)
			_, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: id, AuthorKind: "system", AuthorID: &a.ID,
				Internal: internal, Event: &name, EventData: raw})
			return err
		}
		if req.Priority != nil && string(*req.Priority) != cur.Priority {
			pr := string(*req.Priority)
			cat := cur.Category
			if req.Category != nil {
				cat = *req.Category
			}
			first, resolution := movedDueDates(st, cat, pr, cur, s.now())
			p.Priority, p.SetDue, p.FirstResponseDueAt, p.ResolutionDueAt = &pr, true, &first, &resolution
			changes["priority"] = []string{cur.Priority, pr}
			if err := event("priority", false, map[string]any{"from": cur.Priority, "to": pr}); err != nil {
				return err
			}
		}
		if req.Category != nil && *req.Category != cur.Category {
			if _, ok := category(st, *req.Category); !ok {
				return apperr.Validation("category", "Unknown category")
			}
			p.Category = req.Category
			if !p.SetDue {
				// A category with its own targets (KVKK) moves the due times.
				first, resolution := movedDueDates(st, *req.Category, cur.Priority, cur, s.now())
				p.SetDue, p.FirstResponseDueAt, p.ResolutionDueAt = true, &first, &resolution
			}
			changes["category"] = []string{cur.Category, *req.Category}
			if err := event("category", false, map[string]any{"from": cur.Category, "to": *req.Category}); err != nil {
				return err
			}
		}
		assigned := false
		switch {
		case req.Unassign != nil && *req.Unassign && cur.AssigneeID != nil:
			p.SetAssignee, assigned = true, true
			if err := event("assigned", true, map[string]any{"assignee_id": nil, "assignee": ""}); err != nil {
				return err
			}
		case req.AssigneeId != nil && (cur.AssigneeID == nil || *cur.AssigneeID != *req.AssigneeId):
			ad, err := q.GetPlatformAdmin(ctx, *req.AssigneeId)
			if noRows(err) {
				return apperr.Validation("assignee_id", "Not an active platform admin")
			}
			if err != nil {
				return err
			}
			p.SetAssignee, p.AssigneeID, assigned = true, req.AssigneeId, true
			if err := event("assigned", true, map[string]any{"assignee_id": ad.ID, "assignee": ad.Name}); err != nil {
				return err
			}
		}
		if len(changes) > 0 || assigned {
			if _, err := q.UpdateSupportTicketFields(ctx, p); err != nil {
				return err
			}
		}
		if req.Status != nil && string(*req.Status) != cur.Status {
			if cur.MergedInto != nil {
				return apperr.Conflict("SUPPORT_TICKET_MERGED", "A merged ticket stays closed")
			}
			if err := statusChange(ctx, q, cur, string(*req.Status), "support", &a.ID); err != nil {
				return err
			}
			statusChanged = string(*req.Status)
			changes["status"] = []string{cur.Status, statusChanged}
		}
		if len(changes) > 0 || assigned {
			// The company is told only about what it can see.
			if err := announce(ctx, q, t.TenantID, id, len(changes) > 0); err != nil {
				return err
			}
		}
		if len(changes) > 0 {
			if err := both(ctx, q, t.TenantID, true, "support.ticket_update", id, changes); err != nil {
				return err
			}
		}
		if assigned {
			return both(ctx, q, t.TenantID, false, "support.ticket_assign", id, map[string]any{"assignee_id": p.AssigneeID})
		}
		return nil
	})
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	if statusChanged != "" {
		if t, err = s.ticketOf(ctx, id); err == nil {
			s.notifyCustomer(ctx, t, a.Name, "", statusChanged)
		}
	}
	return s.PlatformGet(ctx, id)
}

// PlatformReply adds a public reply (default status pending) or an
// internal note.
func (s *Service) PlatformReply(ctx context.Context, id uuid.UUID, req api.PlatformSupportReplyRequest) (api.PlatformSupportTicketDetail, error) {
	a, err := admin(ctx)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	body := strings.TrimSpace(req.Body)
	if body == "" {
		return api.PlatformSupportTicketDetail{}, apperr.Validation("body", "Write a reply")
	}
	internal := req.Internal != nil && *req.Internal
	t, err := s.ticketOf(ctx, id)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	status := "pending"
	if req.Status != nil {
		status = string(*req.Status)
	}
	var (
		after db.SupportTicket
		m     db.SupportMessage
	)
	err = s.tenantTx(ctx, t.TenantID, func(ctx context.Context, q txq) error {
		cur, err := q.GetSupportTicketForUpdate(ctx, id)
		if err != nil {
			return err
		}
		if cur.MergedInto != nil && !internal {
			return apperr.Conflict("SUPPORT_TICKET_MERGED", "This ticket was merged; reply on the other one")
		}
		m, err = q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: id, AuthorKind: "support", AuthorID: &a.ID,
			Body: body, Internal: internal, EventData: []byte("{}")})
		if err != nil {
			return err
		}
		if req.AttachmentIds != nil {
			if err := link(ctx, q, *req.AttachmentIds, a.ID, st.Attachments.MaxFiles,
				db.LinkSupportAttachmentsParams{TicketID: &id, MessageID: &m.ID, Internal: internal}); err != nil {
				return err
			}
		}
		if internal {
			// Changes nothing the company sees (not even the activity time).
			if err := announce(ctx, q, t.TenantID, id, false); err != nil {
				return err
			}
			return both(ctx, q, t.TenantID, false, "support.ticket_note", id, nil)
		}
		if after, err = q.RecordSupportReply(ctx, db.RecordSupportReplyParams{ID: id, Status: status}); err != nil {
			return err
		}
		if status != cur.Status {
			data, _ := json.Marshal(map[string]any{"from": cur.Status, "to": status, "by": "support"})
			if _, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: id, AuthorKind: "system", AuthorID: &a.ID,
				Event: ptr("status"), EventData: data}); err != nil {
				return err
			}
		}
		if err := announce(ctx, q, t.TenantID, id, true); err != nil {
			return err
		}
		return both(ctx, q, t.TenantID, true, "support.ticket_answer", id, map[string]any{"status": status})
	})
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	switch {
	case internal:
	case after.RequesterEmail != nil:
		// An e-mail ticket: the whole reply goes out by e-mail.
		s.emailReply(ctx, after, m, a.Name)
	default:
		changed := ""
		if status != t.Status {
			changed = status
		}
		s.notifyCustomer(ctx, after, a.Name, excerpt(body, 3000), changed)
	}
	return s.PlatformGet(ctx, id)
}

// PlatformUpload stores a file of the support team for a ticket.
func (s *Service) PlatformUpload(ctx context.Context, id uuid.UUID, filename, contentType string, body io.Reader) (api.SupportAttachment, error) {
	a, err := admin(ctx)
	if err != nil {
		return api.SupportAttachment{}, err
	}
	t, err := s.ticketOf(ctx, id)
	if err != nil {
		return api.SupportAttachment{}, err
	}
	return s.store(ctx, upload{tenantID: t.TenantID, by: a.ID, kind: "support", filename: filename, declared: contentType, body: body},
		func(p db.InsertSupportAttachmentParams) (db.SupportAttachment, error) {
			var out db.SupportAttachment
			err := s.tenantTx(ctx, t.TenantID, func(ctx context.Context, q txq) error {
				var err error
				out, err = q.InsertSupportAttachment(ctx, p)
				return err
			})
			return out, err
		})
}

// PlatformDownload serves any company's attachment.
func (s *Service) PlatformDownload(w http.ResponseWriter, r *http.Request, id uuid.UUID) error {
	if _, err := admin(r.Context()); err != nil {
		return err
	}
	a, err := s.q.GetSupportAttachment(pctx(r.Context()), id)
	if noRows(err) {
		return apperr.NotFound("Attachment not found.")
	}
	if err != nil {
		return err
	}
	return s.serve(w, r, a)
}

// PlatformMerge merges a duplicate into another ticket of the same company.
func (s *Service) PlatformMerge(ctx context.Context, id uuid.UUID, into uuid.UUID) (api.PlatformSupportTicketDetail, error) {
	a, err := admin(ctx)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	if id == into {
		return api.PlatformSupportTicketDetail{}, apperr.Validation("into_ticket_id", "A ticket cannot be merged into itself")
	}
	src, err := s.ticketOf(ctx, id)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	dst, err := s.ticketOf(ctx, into)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, apperr.Validation("into_ticket_id", "Ticket not found")
	}
	if owner(dst.TenantID) != owner(src.TenantID) {
		return api.PlatformSupportTicketDetail{}, apperr.Validation("into_ticket_id", "Only tickets of the same company can be merged")
	}
	if src.MergedInto != nil || dst.MergedInto != nil {
		return api.PlatformSupportTicketDetail{}, apperr.Conflict("SUPPORT_TICKET_MERGED", "One of the tickets was merged already")
	}
	err = s.tenantTx(ctx, src.TenantID, func(ctx context.Context, q txq) error {
		if _, err := q.MergeSupportTicket(ctx, db.MergeSupportTicketParams{ID: id, MergedInto: &into}); err != nil {
			return err
		}
		ev := func(ticket uuid.UUID, name string, data map[string]any) error {
			raw, _ := json.Marshal(data)
			_, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: ticket, AuthorKind: "system", AuthorID: &a.ID,
				Event: &name, EventData: raw})
			return err
		}
		if err := ev(id, "merged", map[string]any{"into_id": into, "into_number": Number(dst.Number)}); err != nil {
			return err
		}
		if err := ev(into, "merged_from", map[string]any{"from_id": id, "from_number": Number(src.Number), "subject": src.Subject}); err != nil {
			return err
		}
		if err := q.TouchSupportTicket(ctx, into); err != nil {
			return err
		}
		for _, ticket := range []uuid.UUID{id, into} {
			if err := announce(ctx, q, src.TenantID, ticket, true); err != nil {
				return err
			}
		}
		return both(ctx, q, src.TenantID, true, "support.ticket_merge", id, map[string]any{"into": Number(dst.Number)})
	})
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	return s.PlatformGet(ctx, into)
}

// PlatformSupportAccess opens the company's panel through support access
// for this ticket; the grant's reason names the ticket.
func (s *Service) PlatformSupportAccess(ctx context.Context, id uuid.UUID, req api.PlatformSupportAccessRequest) (api.SupportSessionStarted, error) {
	a, err := admin(ctx)
	if err != nil {
		return api.SupportSessionStarted{}, err
	}
	if s.o.StartSupport == nil {
		return api.SupportSessionStarted{}, apperr.Unavailable("SUPPORT_ACCESS_UNAVAILABLE", "Support access is not available.")
	}
	t, err := s.ticketOf(ctx, id)
	if err != nil {
		return api.SupportSessionStarted{}, err
	}
	// An e-mail ticket opens the requester's workspace, when there is one.
	company := t.TenantID
	if company == nil {
		company = t.LinkedTenantID
	}
	if company == nil {
		return api.SupportSessionStarted{}, apperr.Validation("", "This ticket has no company")
	}
	reason := "Destek talebi " + Number(t.Number) + ": " + t.Subject
	if n := clip(deref(req.Note), 300); n != "" {
		reason += " — " + n
	}
	minutes, write := 30, false
	if req.Minutes != nil {
		minutes = *req.Minutes
	}
	if req.Write != nil {
		write = *req.Write
	}
	started, err := s.o.StartSupport(ctx, a, *company, api.StartSupportSessionRequest{Reason: clip(reason, 500), Minutes: &minutes, Write: &write})
	if err != nil {
		return started, err
	}
	err = s.tenantTx(ctx, t.TenantID, func(ctx context.Context, q txq) error {
		raw, _ := json.Marshal(map[string]any{"minutes": minutes, "write": write, "grant_id": started.Grant.Id})
		if _, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: id, AuthorKind: "system", AuthorID: &a.ID,
			Internal: true, Event: ptr("support_access"), EventData: raw}); err != nil {
			return err
		}
		return announce(ctx, q, t.TenantID, id, false)
	})
	return started, err
}

// PlatformAdmins are the admins a ticket can be assigned to.
func (s *Service) PlatformAdmins(ctx context.Context) ([]api.SupportPerson, error) {
	rows, err := s.q.ListPlatformAdmins(pctx(ctx))
	if err != nil {
		return nil, err
	}
	out := make([]api.SupportPerson, len(rows))
	for i, r := range rows {
		out[i] = api.SupportPerson{Id: r.ID, Name: r.Name, Email: ptr(r.Email)}
	}
	return out, nil
}

// SaveSettings replaces the support settings.
func (s *Service) SaveSettings(ctx context.Context, v api.SupportSettings) (api.SupportSettings, error) {
	if _, err := admin(ctx); err != nil {
		return v, err
	}
	if err := validateSettings(&v); err != nil {
		return v, err
	}
	raw, _ := json.Marshal(v)
	c := pctx(ctx)
	err := s.tx(c, func(q txq) error {
		if err := q.UpsertPlatformSetting(c, db.UpsertPlatformSettingParams{Key: SettingKey, Value: raw}); err != nil {
			return err
		}
		return audit.Record(c, q, audit.Entry{Action: "platform.support_settings_update", EntityType: "platform_settings",
			Changes: map[string]any{"categories": len(v.Categories), "auto_close_days": v.AutoCloseDays,
				"max_bytes": v.Attachments.MaxBytes, "new_tickets": v.Notify.NewTickets}})
	})
	s.invalidateSettings()
	if err != nil {
		return v, err
	}
	return s.Settings(ctx)
}

// ── Canned responses ───────────────────────────────────────────────────────

// Canned lists the canned responses.
func (s *Service) Canned(ctx context.Context) ([]api.CannedResponse, error) {
	rows, err := s.q.ListSupportCannedResponses(pctx(ctx))
	if err != nil {
		return nil, err
	}
	out := make([]api.CannedResponse, len(rows))
	for i, r := range rows {
		out[i] = cannedView(r)
	}
	return out, nil
}

// CreateCanned adds a canned response.
func (s *Service) CreateCanned(ctx context.Context, in api.CannedResponseInput) (api.CannedResponse, error) {
	a, err := admin(ctx)
	if err != nil {
		return api.CannedResponse{}, err
	}
	title, body := clip(in.Title, 120), strings.TrimSpace(in.Body)
	if title == "" || body == "" {
		return api.CannedResponse{}, apperr.Validation("", "A title and a text are required")
	}
	locale := "any"
	if in.Locale != nil {
		locale = string(*in.Locale)
	}
	c := pctx(ctx)
	var row db.SupportCannedResponse
	err = s.tx(c, func(q txq) error {
		var err error
		if row, err = q.InsertSupportCannedResponse(c, db.InsertSupportCannedResponseParams{Title: title, Body: body, Locale: locale, CreatedBy: &a.ID}); err != nil {
			return err
		}
		return audit.Record(c, q, audit.Entry{Action: "platform.canned_response_create", EntityType: "support_canned_response", EntityID: &row.ID})
	})
	return cannedView(row), err
}

// UpdateCanned changes a canned response.
func (s *Service) UpdateCanned(ctx context.Context, id uuid.UUID, in api.CannedResponsePatch) (api.CannedResponse, error) {
	if _, err := admin(ctx); err != nil {
		return api.CannedResponse{}, err
	}
	p := db.UpdateSupportCannedResponseParams{ID: id}
	if in.Title != nil {
		if p.Title = ptr(clip(*in.Title, 120)); *p.Title == "" {
			return api.CannedResponse{}, apperr.Validation("title", "A title is required")
		}
	}
	if in.Body != nil {
		if p.Body = ptr(strings.TrimSpace(*in.Body)); *p.Body == "" {
			return api.CannedResponse{}, apperr.Validation("body", "A text is required")
		}
	}
	if in.Locale != nil {
		p.Locale = ptr(string(*in.Locale))
	}
	c := pctx(ctx)
	var row db.SupportCannedResponse
	err := s.tx(c, func(q txq) error {
		var err error
		row, err = q.UpdateSupportCannedResponse(c, p)
		if noRows(err) {
			return apperr.NotFound("Canned response not found.")
		}
		if err != nil {
			return err
		}
		return audit.Record(c, q, audit.Entry{Action: "platform.canned_response_update", EntityType: "support_canned_response", EntityID: &id})
	})
	return cannedView(row), err
}

// DeleteCanned removes a canned response.
func (s *Service) DeleteCanned(ctx context.Context, id uuid.UUID) error {
	if _, err := admin(ctx); err != nil {
		return err
	}
	c := pctx(ctx)
	return s.tx(c, func(q txq) error {
		n, err := q.DeleteSupportCannedResponse(c, id)
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.NotFound("Canned response not found.")
		}
		return audit.Record(c, q, audit.Entry{Action: "platform.canned_response_delete", EntityType: "support_canned_response", EntityID: &id})
	})
}

// ── Feedback ───────────────────────────────────────────────────────────────

// PlatformFeedback is the feedback board.
func (s *Service) PlatformFeedback(ctx context.Context, p api.ListPlatformFeedbackParams) ([]api.PlatformFeedbackItem, error) {
	c := pctx(ctx)
	params := db.PlatformListFeedbackParams{Lim: 500, Tag: p.Tag}
	if p.Status != nil {
		params.Status = ptr(string(*p.Status))
	}
	if p.Rating != nil {
		params.Rating = ptr(int16(*p.Rating)) //nolint:gosec // 1..5 by the spec
	}
	rows, err := s.q.PlatformListFeedback(c, params)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, len(rows))
	for i, r := range rows {
		ids[i] = r.FeedbackItem.ID
	}
	atts, err := s.q.ListFeedbackAttachments(c, ids)
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformFeedbackItem, len(rows))
	for i, r := range rows {
		f := r.FeedbackItem
		v := widen[api.PlatformFeedbackItem](feedbackView(f))
		v.Tenant = api.TenantRef{Id: f.TenantID, Name: r.TenantName, Slug: r.TenantSlug}
		v.CreatedBy = person(f.CreatedBy, r.CreatorName, r.CreatorEmail)
		v.Context = map[string]string{}
		_ = json.Unmarshal(f.Context, &v.Context)
		v.Attachments = []api.SupportAttachment{}
		for _, a := range atts {
			if a.FeedbackID != nil && *a.FeedbackID == f.ID {
				v.Attachments = append(v.Attachments, attachmentView(a, true))
			}
		}
		out[i] = v
	}
	return out, nil
}

func (s *Service) feedbackItem(ctx context.Context, id uuid.UUID) (api.PlatformFeedbackItem, error) {
	items, err := s.PlatformFeedback(ctx, api.ListPlatformFeedbackParams{})
	if err != nil {
		return api.PlatformFeedbackItem{}, err
	}
	for _, f := range items {
		if f.Id == id {
			return f, nil
		}
	}
	return api.PlatformFeedbackItem{}, apperr.NotFound("Feedback not found.")
}

// normTags lowercases, trims and de-duplicates tags.
func normTags(in []string) []string {
	out := []string{}
	for _, t := range in {
		t = strings.ToLower(clip(t, 40))
		if t != "" && !slices.Contains(out, t) {
			out = append(out, t)
		}
	}
	return out
}

// UpdateFeedback tags a feedback item or marks it reviewed.
func (s *Service) UpdateFeedback(ctx context.Context, id uuid.UUID, in api.PlatformFeedbackPatch) (api.PlatformFeedbackItem, error) {
	if _, err := admin(ctx); err != nil {
		return api.PlatformFeedbackItem{}, err
	}
	f, err := s.q.GetFeedbackItem(pctx(ctx), id)
	if noRows(err) {
		return api.PlatformFeedbackItem{}, apperr.NotFound("Feedback not found.")
	}
	if err != nil {
		return api.PlatformFeedbackItem{}, err
	}
	p := db.UpdateFeedbackItemParams{ID: id}
	if in.Tags != nil {
		p.Tags = normTags(*in.Tags)
	}
	if in.Status != nil && f.Status != "converted" {
		p.Status = ptr(string(*in.Status))
	}
	err = s.tenantTx(ctx, &f.TenantID, func(ctx context.Context, q txq) error {
		if _, err := q.UpdateFeedbackItem(ctx, p); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "tenant.feedback_update", EntityType: "feedback_item", EntityID: &id, Tenant: &f.TenantID,
			Changes: map[string]any{"tags": p.Tags, "status": p.Status}})
	})
	if err != nil {
		return api.PlatformFeedbackItem{}, err
	}
	return s.feedbackItem(ctx, id)
}

// ConvertFeedback turns a feedback item into a ticket of its company and
// author.
func (s *Service) ConvertFeedback(ctx context.Context, id uuid.UUID, in api.PlatformFeedbackConvertRequest) (api.PlatformSupportTicketDetail, error) {
	a, err := admin(ctx)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	f, err := s.q.GetFeedbackItem(pctx(ctx), id)
	if noRows(err) {
		return api.PlatformSupportTicketDetail{}, apperr.NotFound("Feedback not found.")
	}
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	if f.TicketID != nil {
		return api.PlatformSupportTicketDetail{}, apperr.Conflict("FEEDBACK_CONVERTED", "This feedback is a ticket already")
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	cat := ""
	for _, c := range st.Categories {
		if c.Active {
			cat = c.Key
			break
		}
	}
	if in.Category != nil {
		if _, ok := category(st, *in.Category); !ok {
			return api.PlatformSupportTicketDetail{}, apperr.Validation("category", "Unknown category")
		}
		cat = *in.Category
	}
	priority := "normal"
	if in.Priority != nil {
		priority = string(*in.Priority)
	}
	subject := clip(deref(in.Subject), 200)
	if subject == "" {
		subject = excerpt(f.Message, 80)
	}
	if len([]rune(subject)) < 3 {
		subject = "Geri bildirim / Feedback"
	}
	desc := strings.TrimSpace(f.Message)
	if desc == "" {
		desc = "—"
	}
	now := s.now()
	first, resolution := dueDates(st, cat, priority, now)
	var t db.SupportTicket
	err = s.tenantTx(ctx, &f.TenantID, func(ctx context.Context, q txq) error {
		var err error
		t, err = q.InsertSupportTicket(ctx, db.InsertSupportTicketParams{Category: cat, Priority: priority, Subject: subject,
			Description: desc, Context: f.Context, Source: "feedback", CreatedBy: f.CreatedBy, FirstResponseDueAt: &first, ResolutionDueAt: &resolution})
		if err != nil {
			return err
		}
		if _, err := q.ConvertFeedbackItem(ctx, db.ConvertFeedbackItemParams{ID: id, TicketID: &t.ID}); err != nil {
			return err
		}
		if err := q.MoveFeedbackAttachments(ctx, db.MoveFeedbackAttachmentsParams{FeedbackID: &id, TicketID: &t.ID}); err != nil {
			return err
		}
		raw, _ := json.Marshal(map[string]any{"feedback_id": id, "rating": f.Rating})
		if _, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: t.ID, AuthorKind: "system", AuthorID: &a.ID,
			Internal: true, Event: ptr("from_feedback"), EventData: raw}); err != nil {
			return err
		}
		if err := announce(ctx, q, &f.TenantID, t.ID, true); err != nil {
			return err
		}
		return both(ctx, q, &f.TenantID, true, "support.ticket_from_feedback", t.ID, map[string]any{"number": Number(t.Number)})
	})
	if err != nil {
		return api.PlatformSupportTicketDetail{}, err
	}
	if f.CreatedBy != nil {
		quiet := st
		quiet.Notify.NewTickets = api.SupportSettingsNotifyNewTicketsNone
		s.afterCreate(ctx, quiet, t, *f.CreatedBy)
	}
	return s.PlatformGet(ctx, t.ID)
}
