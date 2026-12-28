package support

import (
	"context"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// afterCreate confirms a new ticket to its creator and tells the support
// team (per the notification setting).
func (s *Service) afterCreate(ctx context.Context, st api.SupportSettings, t db.SupportTicket, creator uuid.UUID) {
	ctx = context.WithoutCancel(ctx)
	number := Number(t.Number)
	if s.o.Identity == nil || t.TenantID == nil {
		return
	}
	tctx := tenant.WithID(ctx, *t.TenantID)
	locale := "tr"
	if u, err := s.q.GetUserByID(tenant.System(ctx), creator); err == nil {
		locale = u.Locale
	}
	s.o.Identity.NotifySupportCustomer(tctx, creator, templates.SupportTicketReceived, func(c templates.Common, link func(string) string) templates.Data {
		return templates.SupportTicketReceivedData{Common: c, TicketNumber: number, Subject: t.Subject,
			Category: categoryLabel(st, t.Category, locale), Priority: t.Priority,
			ResponseHours: target(st, t.Category, t.Priority).FirstResponseHours, TicketURL: link("/support/" + t.ID.String())}
	})
	switch st.Notify.NewTickets {
	case api.SupportSettingsNotifyNewTicketsNone:
		return
	case api.SupportSettingsNotifyNewTicketsHigh:
		if t.Priority != "high" {
			return
		}
	}
	s.notifyTeam(tctx, st, t)
}

// notifyTeam e-mails the support team about ticket t (of ctx's company,
// or an e-mail ticket: then the address it came to and the sender).
func (s *Service) notifyTeam(ctx context.Context, st api.SupportSettings, t db.SupportTicket) {
	workspace := ""
	switch {
	case t.TenantID != nil:
		if tn, err := s.q.GetTenant(tenant.System(ctx), *t.TenantID); err == nil {
			workspace = tn.Name
		}
	case t.LinkedTenantID != nil:
		if tn, err := s.q.GetTenant(tenant.System(ctx), *t.LinkedTenantID); err == nil {
			workspace = deref(t.InboundAddress) + " · " + tn.Name
		}
	default:
		workspace = deref(t.InboundAddress)
	}
	who := "—"
	if t.CreatedBy != nil {
		if u, err := s.q.GetUserByID(tenant.System(ctx), *t.CreatedBy); err == nil {
			who = strings.TrimSpace(u.Name + " <" + u.Email + ">")
		}
	}
	if e := deref(t.RequesterEmail); e != "" {
		who = strings.TrimSpace(deref(t.RequesterName) + " <" + e + ">")
	}
	rec := make([]string, len(st.Notify.Recipients))
	for i, r := range st.Notify.Recipients {
		rec[i] = string(r)
	}
	to := s.o.Identity.SupportRecipients(ctx, rec)
	s.o.Identity.NotifySupportTeam(ctx, to, templates.SupportNewTicket, func(name, locale string, admin func(string) string) templates.Data {
		return templates.SupportNewTicketData{Common: templates.Common{Name: name}, Workspace: workspace, TicketNumber: Number(t.Number),
			Subject: t.Subject, Category: categoryLabel(st, t.Category, locale), Priority: t.Priority, RequestedBy: who,
			Excerpt: excerpt(t.Description, 400), CreatedAt: t.CreatedAt, TicketURL: admin("/tickets/" + t.ID.String())}
	})
}

// notifyCustomer tells ticket t's creator about a support reply (excerpt)
// or a status change (status): e-mail, the in-app notice and the hook.
func (s *Service) notifyCustomer(ctx context.Context, t db.SupportTicket, agent, excerptText, status string) {
	ctx = context.WithoutCancel(ctx)
	if t.CreatedBy == nil || t.TenantID == nil {
		return // an e-mail ticket's replies go out by e-mail (emailReply)
	}
	creator := *t.CreatedBy
	number := Number(t.Number)
	tctx := tenant.WithID(ctx, *t.TenantID)
	// In-app and push through the notification centre; the branded
	// e-mail below is the support module's own (the catalogue's e-mail
	// channel for support.reply is off by default).
	if excerptText != "" {
		ev := notify.Event{Kind: notify.SupportReply, Users: []uuid.UUID{creator}, Link: "/support/" + t.ID.String(),
			Params: map[string]string{"subject": number + " · " + t.Subject}, GroupKey: "support:" + t.ID.String(),
			Data: map[string]string{"ticket_id": t.ID.String(), "number": number}}
		if err := notify.Send(tenant.Enter(ctx, *t.TenantID), s.pool, ev); err != nil {
			s.o.Logger.WarnContext(ctx, "queue support notification", "err", err)
		}
	}
	if s.o.Identity == nil {
		return
	}
	signature := ""
	if excerptText != "" { // a reply, not a status change
		locale := "tr"
		if u, err := s.q.GetUserByID(tenant.System(ctx), creator); err == nil {
			locale = u.Locale
		}
		if st, err := s.Settings(ctx); err == nil {
			signature = signatureFor(st, locale)
		}
	}
	s.o.Identity.NotifySupportCustomer(tctx, creator, templates.SupportReply, func(c templates.Common, link func(string) string) templates.Data {
		return templates.SupportReplyData{Common: c, TicketNumber: number, Subject: t.Subject, Agent: firstName(agent),
			Excerpt: excerptText, Status: status, TicketURL: link("/support/" + t.ID.String()), Signature: signature}
	})
}

func firstName(name string) string {
	if f := strings.Fields(name); len(f) > 0 {
		return f[0]
	}
	return ""
}

// AutoClose closes ctx's company's tickets that waited for the customer
// (or were resolved) longer than the setting, and removes unsent uploads.
// It runs per company (the scheduler's fan-out).
func (s *Service) AutoClose(ctx context.Context) (closed int, err error) {
	if _, err := s.CleanUploads(ctx); err != nil {
		s.o.Logger.WarnContext(ctx, "clean support uploads", "err", err)
	}
	st, err := s.Settings(ctx)
	if err != nil || st.AutoCloseDays <= 0 {
		return 0, err
	}
	before := s.now().AddDate(0, 0, -st.AutoCloseDays)
	var rows []db.SupportTicket
	err = s.tx(ctx, func(q txq) error {
		var err error
		if rows, err = q.AutoCloseSupportTickets(ctx, before); err != nil {
			return err
		}
		for _, t := range rows {
			if _, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: t.ID, AuthorKind: "system",
				Event: ptr("auto_closed"), EventData: []byte(`{"days":` + strconv.Itoa(st.AutoCloseDays) + `}`)}); err != nil {
				return err
			}
			if err := announce(ctx, q, t.TenantID, t.ID, true); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return 0, err
	}
	for _, t := range rows {
		s.notifyCustomer(ctx, t, "", "", "closed")
	}
	return len(rows), nil
}
