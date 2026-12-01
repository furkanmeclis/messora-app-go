package partners

import (
	"context"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// mailApplicant e-mails the applicant what happened to a (best effort,
// through the platform sender) and records it in the timeline.
func (s *Service) mailApplicant(ctx context.Context, a db.PartnerApplication, stage, reason string, invited bool, workspace string) {
	if s.o.Identity == nil {
		return
	}
	ctx = context.WithoutCancel(ctx)
	d := templates.PartnerApplicationUpdateData{Common: templates.Common{Name: firstName(a.ContactName)}, Stage: stage,
		Reference: a.Reference, Company: a.Company, Reason: reason, Invited: invited, WorkspaceURL: workspace}
	if stage == templates.PartnerApplicationApproved {
		d.DocsURL = s.o.DocsURL
	}
	event, note := "email_sent", stage
	if err := s.o.Identity.SendSupportEmail(tenant.System(ctx), a.Email, a.Locale, templates.PartnerApplicationUpdate, d, nil); err != nil {
		s.o.Logger.WarnContext(ctx, "partner application e-mail", "application_id", a.ID, "stage", stage, "err", err)
		event, note = "email_failed", stage+": "+clip(err.Error(), 200)
	}
	c := pctx(ctx)
	if err := s.q.InsertPartnerApplicationEvent(c, db.InsertPartnerApplicationEventParams{ApplicationID: a.ID, Event: event,
		ActorKind: "system", Note: note}); err != nil {
		s.o.Logger.WarnContext(ctx, "partner application event", "application_id", a.ID, "err", err)
	}
}

// mailAdmins tells the platform admins that an application waits.
func (s *Service) mailAdmins(ctx context.Context, a db.PartnerApplication) {
	if s.o.Identity == nil {
		return
	}
	ctx = context.WithoutCancel(ctx)
	who := a.ContactName + " <" + a.Email + ">"
	to := s.o.Identity.SupportRecipients(ctx, nil)
	s.o.Identity.NotifySupportTeam(ctx, to, templates.PartnerApplicationReview, func(name, _ string, adminLink func(string) string) templates.Data {
		return templates.PartnerApplicationReviewData{Common: templates.Common{Name: name}, Reference: a.Reference, Company: a.Company,
			Applicant: who, Volume: a.ExpectedMonthlyMessages, UseCase: clip(a.UseCase, 600), SubmittedAt: a.CreatedAt,
			ReviewURL: adminLink(AdminPath + "?id=" + a.ID.String())}
	})
}

func firstName(name string) string {
	for i, r := range name {
		if r == ' ' {
			return name[:i]
		}
	}
	return name
}
