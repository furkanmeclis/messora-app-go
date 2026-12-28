package support

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Who may do what in a workspace: every member sees the workspace's
// tickets and opens new ones; replying to, closing, reopening and rating
// a ticket is for its creator or a member with support.manage (owners and
// admins). A platform admin in the company's panel through support access
// may read but not write: support answers from the platform panel.

func member(ctx context.Context) (*principal.Principal, error) {
	p := principal.From(ctx)
	if p == nil || p.Kind != principal.KindUser {
		return nil, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	return p, nil
}

func writer(ctx context.Context) (*principal.Principal, error) {
	p, err := member(ctx)
	if err != nil {
		return nil, err
	}
	if p.Support != nil {
		return nil, apperr.Forbidden("SUPPORT_SESSION_NOT_ALLOWED", "Support access cannot write to the workspace's support tickets; answer in the platform panel.")
	}
	return p, nil
}

func canReply(p *principal.Principal, t db.SupportTicket) bool {
	if p.Support != nil {
		return false
	}
	return (t.CreatedBy != nil && *t.CreatedBy == p.ID) || p.Has(PermissionManage)
}

// Options of the form: the active categories in the person's language.
func (s *Service) Options(ctx context.Context) (api.SupportOptions, error) {
	p, err := member(ctx)
	if err != nil {
		return api.SupportOptions{}, err
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.SupportOptions{}, err
	}
	locale := "tr"
	if u, err := s.q.GetUserByID(tenant.System(ctx), p.ID); err == nil {
		locale = u.Locale
	}
	out := api.SupportOptions{Attachments: st.Attachments, AppVersion: s.o.AppVersion,
		Priorities: []api.SupportPriority{api.SupportPriorityLow, api.SupportPriorityNormal, api.SupportPriorityHigh}}
	for _, c := range st.Categories {
		if c.Active {
			out.Categories = append(out.Categories, struct {
				Key   string `json:"key"`
				Label string `json:"label"`
			}{c.Key, categoryLabel(st, c.Key, locale)})
		}
	}
	return out, nil
}

// Summary is the help menu's counts.
func (s *Service) Summary(ctx context.Context) (api.SupportSummary, error) {
	p, err := member(ctx)
	if err != nil {
		return api.SupportSummary{}, err
	}
	unread, err := s.q.CountUnreadSupportTickets(ctx, &p.ID)
	if err != nil {
		return api.SupportSummary{}, err
	}
	open, err := s.q.CountOpenSupportTickets(ctx)
	return api.SupportSummary{Unread: unread, Open: open}, err
}

// List is the workspace's tickets.
func (s *Service) List(ctx context.Context, status *api.SupportStatus, mine bool) ([]api.SupportTicket, error) {
	p, err := member(ctx)
	if err != nil {
		return nil, err
	}
	params := db.ListSupportTicketsParams{Lim: 500}
	if status != nil {
		params.Status = ptr(string(*status))
	}
	if mine {
		params.CreatedBy = &p.ID
	}
	rows, err := s.q.ListSupportTickets(ctx, params)
	if err != nil {
		return nil, err
	}
	out := make([]api.SupportTicket, len(rows))
	for i, r := range rows {
		v := ticketView(r.SupportTicket, person(r.SupportTicket.CreatedBy, r.CreatorName, r.CreatorEmail), r.ReplyCount, canReply(p, r.SupportTicket))
		if r.SupportTicket.CreatedBy == nil || *r.SupportTicket.CreatedBy != p.ID {
			v.Unread = false // unread is the creator's
		}
		if aiClient(p) {
			hideFromAIClient(&v)
		}
		out[i] = v
	}
	return out, nil
}

// Get is a ticket with its thread (without internal notes); opening one's
// own ticket marks the replies read.
func (s *Service) Get(ctx context.Context, id uuid.UUID) (api.SupportTicketDetail, error) {
	p, err := member(ctx)
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	d, t, err := s.detail(ctx, p, id)
	if err != nil {
		return d, err
	}
	if p.Support == nil && t.CreatedBy != nil && *t.CreatedBy == p.ID && unread(t) {
		if err := s.q.MarkSupportTicketSeen(ctx, id); err != nil {
			return d, err
		}
		d.Unread = false
	}
	return d, nil
}

func (s *Service) detail(ctx context.Context, p *principal.Principal, id uuid.UUID) (api.SupportTicketDetail, db.SupportTicket, error) {
	t, err := s.q.GetSupportTicket(ctx, id)
	if noRows(err) {
		return api.SupportTicketDetail{}, t, notFound()
	}
	if err != nil {
		return api.SupportTicketDetail{}, t, err
	}
	msgs, err := s.q.ListSupportMessages(ctx, db.ListSupportMessagesParams{TicketID: id, IncludeInternal: false})
	if err != nil {
		return api.SupportTicketDetail{}, t, err
	}
	atts, err := s.q.ListSupportAttachments(ctx, &id)
	if err != nil {
		return api.SupportTicketDetail{}, t, err
	}
	var creator *api.SupportPerson
	if t.CreatedBy != nil {
		if u, err := s.q.GetUserByID(tenant.System(ctx), *t.CreatedBy); err == nil {
			creator = &api.SupportPerson{Id: u.ID, Name: u.Name, Email: &u.Email}
		} else {
			creator = &api.SupportPerson{Id: *t.CreatedBy}
		}
	}
	replies := int64(0)
	for _, m := range msgs {
		if m.SupportMessage.Event == nil {
			replies++
		}
	}
	base := ticketView(t, creator, replies, canReply(p, t))
	if t.CreatedBy == nil || *t.CreatedBy != p.ID {
		base.Unread = false
	}
	if aiClient(p) {
		hideFromAIClient(&base)
	}
	d := widen[api.SupportTicketDetail](base)
	d.Messages, d.Attachments = thread(msgs, atts, false)
	if aiClient(p) {
		supportTeamForAIClient(d.Messages)
	}
	if t.MergedInto != nil {
		if m, err := s.q.GetSupportTicket(ctx, *t.MergedInto); err == nil {
			d.MergedInto = &struct {
				Id     uuid.UUID `json:"id"`
				Number string    `json:"number"`
			}{m.ID, Number(m.Number)}
		}
	}
	return d, t, nil
}

// clientContext is what is stored with a ticket or feedback: the page's
// values from the panel and, from the server, the browser and operating
// system, the app version, the workspace and the user.
func (s *Service) clientContext(ctx context.Context, p *principal.Principal, c *api.SupportClientContext) map[string]string {
	out := map[string]string{}
	set := func(k, v string, n int) {
		if v = clip(v, n); v != "" {
			out[k] = v
		}
	}
	if c != nil {
		set("page_url", deref(c.PageUrl), 2000)
		set("locale", deref(c.Locale), 20)
		set("timezone", deref(c.Timezone), 64)
		set("screen", deref(c.Screen), 20)
		set("viewport", deref(c.Viewport), 20)
	}
	ua := principal.Meta(ctx).UserAgent
	set("user_agent", ua, 512)
	b, o := browserOS(ua)
	set("browser", b, 60)
	set("os", o, 60)
	set("app_version", s.o.AppVersion, 60)
	id := tenant.ID(ctx)
	set("workspace_id", id.String(), 60)
	if t, err := s.q.GetTenant(tenant.System(ctx), id); err == nil {
		set("workspace", t.Name, 200)
	}
	set("user_id", p.ID.String(), 60)
	set("user", p.Name, 200)
	if u, err := s.q.GetUserByID(tenant.System(ctx), p.ID); err == nil {
		set("user", u.Name, 200)
		set("user_email", u.Email, 254)
	}
	return out
}

// Create opens a ticket.
func (s *Service) Create(ctx context.Context, req api.CreateSupportTicketRequest) (api.SupportTicketDetail, error) {
	p, err := writer(ctx)
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	cat, ok := category(st, strings.TrimSpace(req.Category))
	if !ok || !cat.Active {
		return api.SupportTicketDetail{}, apperr.Validation("category", "Choose one of the categories")
	}
	priority := "normal"
	if req.Priority != nil {
		priority = string(*req.Priority)
	}
	subject, desc := clip(req.Subject, 200), strings.TrimSpace(req.Description)
	if len([]rune(subject)) < 3 {
		return api.SupportTicketDetail{}, apperr.Validation("subject", "Write a short subject")
	}
	if desc == "" {
		return api.SupportTicketDetail{}, apperr.Validation("description", "Describe the problem or the question")
	}
	cctx, _ := json.Marshal(s.clientContext(ctx, p, req.Context))
	now := s.now()
	first, resolution := dueDates(st, cat.Key, priority, now)
	var t db.SupportTicket
	err = s.tx(ctx, func(q txq) error {
		var err error
		t, err = q.InsertSupportTicket(ctx, db.InsertSupportTicketParams{Category: cat.Key, Priority: priority, Subject: subject,
			Description: desc, Context: cctx, Source: "panel", CreatedBy: &p.ID, FirstResponseDueAt: &first, ResolutionDueAt: &resolution})
		if err != nil {
			return err
		}
		if req.AttachmentIds != nil {
			if err := link(ctx, q, *req.AttachmentIds, p.ID, st.Attachments.MaxFiles, db.LinkSupportAttachmentsParams{TicketID: &t.ID}); err != nil {
				return err
			}
		}
		if err := announce(ctx, q, t.TenantID, t.ID, true); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "support.ticket_create", EntityType: "support_ticket", EntityID: &t.ID,
			Changes: map[string]any{"number": Number(t.Number), "category": t.Category, "priority": t.Priority}})
	})
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	s.afterCreate(ctx, st, t, p.ID)
	d, _, err := s.detail(ctx, p, t.ID)
	return d, err
}

// Reply adds the customer's reply; a ticket that waited for the customer,
// was resolved or closed is open again.
func (s *Service) Reply(ctx context.Context, id uuid.UUID, req api.SupportReplyRequest) (api.SupportTicketDetail, error) {
	p, err := writer(ctx)
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	body := strings.TrimSpace(req.Body)
	if body == "" {
		return api.SupportTicketDetail{}, apperr.Validation("body", "Write a reply")
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	var t db.SupportTicket
	err = s.tx(ctx, func(q txq) error {
		var err error
		if t, err = s.lockForWrite(ctx, q, p, id); err != nil {
			return err
		}
		m, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: id, AuthorKind: "customer", AuthorID: &p.ID,
			Body: body, EventData: []byte("{}")})
		if err != nil {
			return err
		}
		if req.AttachmentIds != nil {
			if err := link(ctx, q, *req.AttachmentIds, p.ID, st.Attachments.MaxFiles, db.LinkSupportAttachmentsParams{TicketID: &id, MessageID: &m.ID}); err != nil {
				return err
			}
		}
		if t.Status != "open" {
			if err := statusChange(ctx, q, t, "open", "customer", &p.ID); err != nil {
				return err
			}
		} else if err := q.TouchSupportTicket(ctx, id); err != nil {
			return err
		}
		if err := announce(ctx, q, t.TenantID, id, true); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "support.ticket_reply", EntityType: "support_ticket", EntityID: &id})
	})
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	d, _, err := s.detail(ctx, p, id)
	return d, err
}

// lockForWrite locks a ticket the caller may write to (not merged).
func (s *Service) lockForWrite(ctx context.Context, q txq, p *principal.Principal, id uuid.UUID) (db.SupportTicket, error) {
	t, err := q.GetSupportTicketForUpdate(ctx, id)
	if noRows(err) {
		return t, notFound()
	}
	if err != nil {
		return t, err
	}
	if !canReply(p, t) {
		return t, apperr.Forbidden("FORBIDDEN", "Only the ticket's creator or a member with support.manage can do this")
	}
	if t.MergedInto != nil {
		return t, apperr.Conflict("SUPPORT_TICKET_MERGED", "This ticket was merged into another one; continue there")
	}
	return t, nil
}

// statusChange sets a ticket's status and notes it in the thread.
func statusChange(ctx context.Context, q txq, t db.SupportTicket, to, by string, who *uuid.UUID) error {
	if _, err := q.SetSupportTicketStatus(ctx, db.SetSupportTicketStatusParams{ID: t.ID, Status: to}); err != nil {
		return err
	}
	data, _ := json.Marshal(map[string]any{"from": t.Status, "to": to, "by": by})
	_, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: t.ID, AuthorKind: "system", AuthorID: who,
		Event: ptr("status"), EventData: data})
	return err
}

// SetStatus closes (to "closed") or reopens (to "open") a ticket.
func (s *Service) SetStatus(ctx context.Context, id uuid.UUID, to string) (api.SupportTicketDetail, error) {
	p, err := writer(ctx)
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	var t db.SupportTicket
	err = s.tx(ctx, func(q txq) error {
		var err error
		if t, err = s.lockForWrite(ctx, q, p, id); err != nil {
			return err
		}
		if to == "open" && t.Status != "resolved" && t.Status != "closed" {
			return nil // open or pending already
		}
		if to == "closed" && t.Status == "closed" {
			return nil
		}
		if err := statusChange(ctx, q, t, to, "customer", &p.ID); err != nil {
			return err
		}
		action := "support.ticket_close"
		if to == "open" {
			action = "support.ticket_reopen"
		}
		if err := announce(ctx, q, t.TenantID, id, true); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "support_ticket", EntityID: &id})
	})
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	d, _, err := s.detail(ctx, p, id)
	return d, err
}

// Rate records the satisfaction rating of a resolved or closed ticket.
func (s *Service) Rate(ctx context.Context, id uuid.UUID, req api.SupportRatingRequest) (api.SupportTicketDetail, error) {
	p, err := writer(ctx)
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	if req.Rating < 1 || req.Rating > 5 {
		return api.SupportTicketDetail{}, apperr.Validation("rating", "1 to 5")
	}
	comment := clip(deref(req.Comment), 2000)
	err = s.tx(ctx, func(q txq) error {
		t, err := q.GetSupportTicketForUpdate(ctx, id)
		if noRows(err) {
			return notFound()
		}
		if err != nil {
			return err
		}
		if !canReply(p, t) {
			return apperr.Forbidden("FORBIDDEN", "Only the ticket's creator or a member with support.manage can rate it")
		}
		if t.Status != "resolved" && t.Status != "closed" {
			return apperr.Conflict("SUPPORT_TICKET_NOT_RESOLVED", "A ticket can be rated once it is resolved or closed")
		}
		if _, err := q.RateSupportTicket(ctx, db.RateSupportTicketParams{ID: id, Rating: ptr(int16(req.Rating)), RatingComment: comment}); err != nil { //nolint:gosec // 1..5, checked above
			return err
		}
		data, _ := json.Marshal(map[string]any{"rating": req.Rating})
		if _, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: id, AuthorKind: "system", AuthorID: &p.ID,
			Event: ptr("rated"), EventData: data}); err != nil {
			return err
		}
		if err := announce(ctx, q, t.TenantID, id, true); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "support.ticket_rate", EntityType: "support_ticket", EntityID: &id,
			Changes: map[string]any{"rating": req.Rating}})
	})
	if err != nil {
		return api.SupportTicketDetail{}, err
	}
	d, _, err := s.detail(ctx, p, id)
	return d, err
}

// Upload stores a file the person will send with a ticket, a reply or
// feedback.
func (s *Service) Upload(ctx context.Context, filename, contentType string, body io.Reader) (api.SupportAttachment, error) {
	p, err := writer(ctx)
	if err != nil {
		return api.SupportAttachment{}, err
	}
	return s.store(ctx, upload{tenantID: ptr(tenant.ID(ctx)), by: p.ID, kind: "customer", filename: filename, declared: contentType, body: body},
		func(a db.InsertSupportAttachmentParams) (db.SupportAttachment, error) {
			return s.q.InsertSupportAttachment(ctx, a)
		})
}

// Download serves an attachment of the workspace's tickets (internal
// files are invisible to the company's connection), or one's own upload.
func (s *Service) Download(w http.ResponseWriter, r *http.Request, id uuid.UUID) error {
	ctx := r.Context()
	p, err := member(ctx)
	if err != nil {
		return err
	}
	a, err := s.q.GetSupportAttachment(ctx, id)
	if noRows(err) || (err == nil && a.Internal) {
		return apperr.NotFound("Attachment not found.")
	}
	if err != nil {
		return err
	}
	if a.TicketID == nil && (a.UploadedBy == nil || *a.UploadedBy != p.ID) {
		return apperr.NotFound("Attachment not found.")
	}
	return s.serve(w, r, a)
}

// CreateFeedback records quick feedback.
func (s *Service) CreateFeedback(ctx context.Context, req api.CreateFeedbackRequest) (api.FeedbackItem, error) {
	p, err := writer(ctx)
	if err != nil {
		return api.FeedbackItem{}, err
	}
	if req.Rating < 1 || req.Rating > 5 {
		return api.FeedbackItem{}, apperr.Validation("rating", "1 to 5")
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.FeedbackItem{}, err
	}
	c := s.clientContext(ctx, p, req.Context)
	raw, _ := json.Marshal(c)
	var f db.FeedbackItem
	err = s.tx(ctx, func(q txq) error {
		var err error
		f, err = q.InsertFeedbackItem(ctx, db.InsertFeedbackItemParams{Rating: int16(req.Rating), Message: clip(deref(req.Message), 5000), //nolint:gosec // 1..5
			PageUrl: c["page_url"], Context: raw, CreatedBy: &p.ID})
		if err != nil {
			return err
		}
		if req.AttachmentIds != nil {
			if err := link(ctx, q, *req.AttachmentIds, p.ID, min(3, st.Attachments.MaxFiles), db.LinkSupportAttachmentsParams{FeedbackID: &f.ID}); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "support.feedback", EntityType: "feedback_item", EntityID: &f.ID,
			Changes: map[string]any{"rating": req.Rating}})
	})
	if err != nil {
		return api.FeedbackItem{}, err
	}
	return feedbackView(f), nil
}
