package support

import (
	"encoding/json"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// aiClient reports a member acting through an AI client: a connected app
// (MCP) or the in-panel assistant.
func aiClient(p *principal.Principal) bool { return p.MCP != nil || p.Assistant != nil }

// hideFromAIClient leaves members' e-mails out of a ticket an AI client
// reads (the creator's and the one stored with the ticket's context): no
// tool shows a member's e-mail. The panel keeps the full view.
func hideFromAIClient(v *api.SupportTicket) {
	if v.CreatedBy != nil {
		c := *v.CreatedBy
		c.Email = nil
		v.CreatedBy = &c
	}
	if v.Context != nil {
		delete(v.Context, "user_email")
	}
}

// supportTeamForAIClient names the support team's replies "Messora" for an
// AI client, without the agent's name or id, drops who caused a system event
// (often a support agent) and drops any e-mail.
func supportTeamForAIClient(msgs []api.SupportMessage) {
	for i := range msgs {
		switch {
		case msgs[i].Author == nil:
		case msgs[i].AuthorKind == api.SupportMessageAuthorKindSystem:
			msgs[i].Author = nil
		case msgs[i].AuthorKind == api.SupportMessageAuthorKindSupport:
			msgs[i].Author = &api.SupportPerson{Name: "Messora"}
		default:
			a := *msgs[i].Author
			a.Email = nil
			msgs[i].Author = &a
		}
	}
}

// ticketView is the API view of a ticket (the fields every variant shares).
func ticketView(t db.SupportTicket, creator *api.SupportPerson, replies int64, canReply bool) api.SupportTicket {
	ctx := map[string]string{}
	_ = json.Unmarshal(t.Context, &ctx)
	v := api.SupportTicket{
		Id: t.ID, Number: Number(t.Number), Category: t.Category, Priority: api.SupportPriority(t.Priority),
		Status: api.SupportStatus(t.Status), Subject: t.Subject, Description: t.Description, Context: ctx,
		Source: api.SupportTicketSource(t.Source), CreatedBy: creator, FirstRespondedAt: t.FirstRespondedAt,
		ResolvedAt: t.ResolvedAt, ClosedAt: t.ClosedAt, LastActivityAt: t.LastActivityAt,
		LastSupportReplyAt: t.LastSupportReplyAt, Unread: unread(t), ReplyCount: replies, RatingComment: t.RatingComment,
		RatedAt: t.RatedAt, CreatedAt: t.CreatedAt, CanReply: canReply,
	}
	if t.Rating != nil {
		v.Rating = ptr(int(*t.Rating))
	}
	return v
}

// unread reports a support reply the creator has not opened yet.
func unread(t db.SupportTicket) bool {
	return t.LastSupportReplyAt != nil && (t.CustomerSeenAt == nil || t.LastSupportReplyAt.After(*t.CustomerSeenAt))
}

func person(id *uuid.UUID, name, email *string) *api.SupportPerson {
	if id == nil {
		return nil
	}
	p := &api.SupportPerson{Id: *id, Name: deref(name)}
	if email != nil {
		p.Email = email
	}
	return p
}

func attachmentView(a db.SupportAttachment, platform bool) api.SupportAttachment {
	v := api.SupportAttachment{Id: a.ID, Filename: a.Filename, ContentType: a.ContentType, SizeBytes: a.SizeBytes,
		UploaderKind: api.SupportAttachmentUploaderKind(a.UploaderKind), CreatedAt: a.CreatedAt}
	if platform {
		v.Internal = ptr(a.Internal)
	}
	return v
}

// thread is the API view of messages with their attachments; ticket-level
// attachments (sent with the ticket itself) are returned apart.
func thread(msgs []db.ListSupportMessagesRow, atts []db.SupportAttachment, platform bool) ([]api.SupportMessage, []api.SupportAttachment) {
	byMsg := map[uuid.UUID][]api.SupportAttachment{}
	top := []api.SupportAttachment{}
	for _, a := range atts {
		if a.MessageID == nil {
			top = append(top, attachmentView(a, platform))
			continue
		}
		byMsg[*a.MessageID] = append(byMsg[*a.MessageID], attachmentView(a, platform))
	}
	out := make([]api.SupportMessage, 0, len(msgs))
	for _, r := range msgs {
		m := r.SupportMessage
		data := map[string]any{}
		_ = json.Unmarshal(m.EventData, &data)
		files := byMsg[m.ID]
		if files == nil {
			files = []api.SupportAttachment{}
		}
		var email *string
		if platform {
			email = r.AuthorEmail
		}
		author := person(m.AuthorID, r.AuthorName, email)
		v := api.SupportMessage{Id: m.ID, AuthorKind: api.SupportMessageAuthorKind(m.AuthorKind),
			Author: author, Body: m.Body, Internal: m.Internal, Event: m.Event, EventData: data, Attachments: files,
			CreatedAt: m.CreatedAt}
		if platform && len(m.EmailMeta) > 0 {
			var e api.SupportMessageEmail
			if json.Unmarshal(m.EmailMeta, &e) == nil {
				e.HasHtml = m.BodyHtml != nil
				if e.To == nil {
					e.To = []string{}
				}
				v.Email = &e
			}
		}
		out = append(out, v)
	}
	return out, top
}

// widen copies the shared fields of base into a larger variant of the
// ticket (the allOf schemas are separate Go types with the same names).
func widen[T any](base any) T {
	var out T
	raw, _ := json.Marshal(base)
	_ = json.Unmarshal(raw, &out)
	return out
}

// excerpt is the start of a Markdown text as one plain line.
func excerpt(s string, n int) string {
	r := strings.NewReplacer("**", "", "__", "", "`", "", "#", "", "> ", "", "\r", "")
	s = strings.Join(strings.Fields(r.Replace(s)), " ")
	if len([]rune(s)) <= n {
		return s
	}
	return strings.TrimSpace(string([]rune(s)[:n])) + "…"
}

func feedbackView(f db.FeedbackItem) api.FeedbackItem {
	return api.FeedbackItem{Id: f.ID, Rating: int(f.Rating), Message: f.Message, PageUrl: f.PageUrl,
		Status: api.FeedbackItemStatus(f.Status), Tags: f.Tags, TicketId: f.TicketID, CreatedAt: f.CreatedAt}
}

func cannedView(c db.SupportCannedResponse) api.CannedResponse {
	return api.CannedResponse{Id: c.ID, Title: c.Title, Body: c.Body, Locale: api.CannedResponseLocale(c.Locale),
		CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt}
}
