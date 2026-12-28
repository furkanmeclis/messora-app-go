package support

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
)

// TypeInboxTick is the hourly platform job of the support inbox:
// e-mail tickets (no company, so the companies' support:tick never
// sees them) close automatically, their unsent uploads go, and tickets of
// a category with a legal deadline (KVKK) raise an alert before it lapses.
const TypeInboxTick = "support:inbox_tick"

// InboxTick runs the platform job; it reports the tickets closed and the
// alerts raised.
func (s *Service) InboxTick(ctx context.Context) (closed, alerted int, err error) {
	c := pctx(ctx)
	st, err := s.Settings(c)
	if err != nil {
		return 0, 0, err
	}
	s.cleanEmailUploads(c)
	if st.AutoCloseDays > 0 {
		var rows []db.SupportTicket
		err = s.tx(c, func(q txq) error {
			var err error
			if rows, err = q.PlatformAutoCloseEmailTickets(c, s.now().AddDate(0, 0, -st.AutoCloseDays)); err != nil {
				return err
			}
			for _, t := range rows {
				if _, err := q.InsertSupportMessage(c, db.InsertSupportMessageParams{TicketID: t.ID, AuthorKind: "system",
					Event: ptr("auto_closed"), EventData: []byte(`{"days":` + strconv.Itoa(st.AutoCloseDays) + `}`)}); err != nil {
					return err
				}
				if err := announce(c, q, nil, t.ID, true); err != nil {
					return err
				}
			}
			return nil
		})
		if err != nil {
			return 0, 0, err
		}
		closed = len(rows)
	}
	for _, cat := range st.Categories {
		if cat.AlertBeforeHours == nil {
			continue
		}
		before := s.now().Add(time.Duration(*cat.AlertBeforeHours) * time.Hour)
		rows, err := s.q.PlatformSupportTicketsToAlert(c, db.PlatformSupportTicketsToAlertParams{Categories: []string{cat.Key}, Before: &before})
		if err != nil {
			return closed, alerted, err
		}
		for _, t := range rows {
			if err := s.alertDue(c, cat.LabelEn, cat.LabelTr, t); err != nil {
				s.o.Logger.WarnContext(ctx, "support deadline alert", "ticket", Number(t.Number), "err", err)
				continue
			}
			if err := s.q.MarkSupportTicketAlerted(c, t.ID); err != nil {
				return closed, alerted, err
			}
			alerted++
		}
	}
	return closed, alerted, nil
}

// alertDue raises the support_sla_due alert of ticket t.
func (s *Service) alertDue(ctx context.Context, labelEn, labelTr string, t db.SupportTicket) error {
	raise := s.o.Raise
	if raise == nil {
		raise = alerts.Raise
	}
	due := *t.ResolutionDueAt
	days := max(0, int(due.Sub(s.now()).Hours()/24))
	who := deref(t.RequesterEmail)
	if who == "" && t.CreatedBy != nil {
		if u, err := s.q.GetUserByID(ctx, *t.CreatedBy); err == nil {
			who = u.Email
		}
	}
	_, err := raise(ctx, alerts.Alert{Kind: alerts.SupportSLADue, Key: "support_sla:" + t.ID.String(),
		Title:   fmt.Sprintf("%s %s is due in %d days", labelEn, Number(t.Number), days),
		TitleTR: fmt.Sprintf("%s %s için %d gün kaldı", labelTr, Number(t.Number), days),
		Fields: []alerts.Field{
			{Label: "Ticket", LabelTR: "Talep", Value: Number(t.Number) + " · " + t.Subject},
			{Label: "Requester", LabelTR: "Başvuran", Value: who},
			{Label: "Due", LabelTR: "Son gün", Value: due.UTC().Format("2006-01-02 15:04 UTC"), Mono: true},
		},
		PanelPath: "/tickets/" + t.ID.String()})
	return err
}

// cleanEmailUploads removes the support team's unsent uploads of e-mail
// tickets (as support:tick does for a company's).
func (s *Service) cleanEmailUploads(ctx context.Context) {
	rows, err := s.q.PlatformListStaleEmailAttachments(ctx, db.PlatformListStaleEmailAttachmentsParams{Before: s.now().Add(-StaleUpload), Lim: 200})
	if err != nil {
		s.o.Logger.WarnContext(ctx, "list unsent e-mail ticket uploads", "err", err)
		return
	}
	for _, a := range rows {
		if s.o.Store != nil && storage.CheckTenantKey(platformOwner, a.StorageKey) == nil {
			if err := s.o.Store.Delete(storageCtx(ctx, nil), a.StorageKey); err != nil && !errors.Is(err, storage.ErrNotFound) {
				continue
			}
		}
		_ = s.q.DeleteSupportAttachment(ctx, a.ID)
	}
}
