package privacy

import (
	"context"
	"fmt"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// PanelPath is the workspace page of the data requests.
const PanelPath = "/settings/privacy"

// AdminPath is the platform admin panel's page of the data requests.
const AdminPath = "/data-requests"

// mailCustomer e-mails the requester what happened to r (best effort,
// through the platform sender, to the address of the request: it still
// reaches them after their account was anonymized). The e-mail never
// carries an export's password or file.
func (s *Service) mailCustomer(ctx context.Context, r db.DataRequest, stage, reason string) {
	if s.o.Identity == nil {
		return
	}
	ctx = context.WithoutCancel(ctx)
	tctx := tenant.WithID(ctx, r.TenantID)
	c := templates.Common{Name: firstName(r.RequesterName)}
	if t, err := s.q.GetTenant(tenant.System(ctx), r.TenantID); err == nil {
		c.TenantName = t.Name
	}
	panel := ""
	// After an anonymization or deletion there is no workspace to open.
	if stage != templates.DataRequestCompleted || r.Kind == KindExport {
		panel = s.o.Identity.WorkspaceLink(tctx, PanelPath)
		if panel == "" {
			return
		}
	}
	d := templates.DataRequestUpdateData{Common: c, Stage: stage, Kind: r.Kind, RequestedAt: r.CreatedAt, DueAt: r.DueAt,
		Reason: reason, PanelURL: panel}
	if r.RunAfter != nil {
		d.RunAfter = *r.RunAfter
	}
	if r.ExpiresAt != nil {
		d.ExpiresAt = *r.ExpiresAt
	}
	if err := s.o.Identity.SendSupportEmail(tctx, r.RequesterEmail, r.RequesterLocale, templates.DataRequestUpdate, d, nil); err != nil {
		s.o.Logger.WarnContext(ctx, "data request e-mail", "request_id", r.ID, "stage", stage, "err", logger.SafeErr(err))
	}
}

// mailAdmins tells the platform admins a request waits for them.
func (s *Service) mailAdmins(ctx context.Context, r db.DataRequest) {
	if s.o.Identity == nil {
		return
	}
	ctx = context.WithoutCancel(ctx)
	workspace := r.TenantID.String()
	if t, err := s.q.GetTenant(tenant.System(ctx), r.TenantID); err == nil {
		workspace = t.Name
	}
	who := strings.TrimSpace(r.RequesterName + " <" + r.RequesterEmail + ">")
	to := s.o.Identity.SupportRecipients(ctx, nil)
	s.o.Identity.NotifySupportTeam(ctx, to, templates.DataRequestReview, func(name, _ string, adminLink func(string) string) templates.Data {
		return templates.DataRequestReviewData{Common: templates.Common{Name: name}, Workspace: workspace, Kind: r.Kind,
			RequestedBy: who, RequestedAt: r.CreatedAt, DueAt: r.DueAt, Note: r.Note, ReviewURL: adminLink(AdminPath)}
	})
}

// start hands a queued request to the worker at once (the tick does it
// otherwise).
func (s *Service) start(ctx context.Context, r db.DataRequest) {
	if s.o.Enqueue == nil || r.Status != StatusQueued {
		return
	}
	if err := s.o.Enqueue(context.WithoutCancel(ctx), r.ID, r.Attempts); err != nil {
		s.o.Logger.WarnContext(ctx, "queue data request", "request_id", r.ID, "err", err)
	}
}

// alertDue raises the legal deadline alert of r (the support module's
// KVKK deadline alert kind).
func (s *Service) alertDue(ctx context.Context, r db.DataRequest, workspace string) error {
	raise := s.o.Raise
	if raise == nil {
		raise = alerts.Raise
	}
	days := int(r.DueAt.Sub(s.now()).Hours() / 24)
	title := fmt.Sprintf("KVKK data request of %s is due in %d days", workspace, max(days, 0))
	titleTR := fmt.Sprintf("%s KVKK veri talebi için %d gün kaldı", workspace, max(days, 0))
	if days < 0 {
		title = fmt.Sprintf("KVKK data request of %s is overdue", workspace)
		titleTR = fmt.Sprintf("%s KVKK veri talebinin süresi geçti", workspace)
	}
	kinds := map[string][2]string{KindExport: {"Export", "Dışa aktarma"}, KindAnonymize: {"Anonymization", "Anonimleştirme"},
		KindDelete: {"Deletion", "Silme"}}
	_, err := raise(ctx, alerts.Alert{Kind: alerts.SupportSLADue, Key: "data_request:" + r.ID.String(), Title: title, TitleTR: titleTR,
		Fields: []alerts.Field{
			{Label: "Workspace", LabelTR: "Çalışma alanı", Value: workspace},
			{Label: "Request", LabelTR: "Talep", Value: kinds[r.Kind][0], ValueTR: kinds[r.Kind][1]},
			{Label: "Status", LabelTR: "Durum", Value: r.Status, Mono: true},
			{Label: "Requester", LabelTR: "Başvuran", Value: r.RequesterEmail},
			{Label: "Due", LabelTR: "Son gün", Value: r.DueAt.UTC().Format("2006-01-02 15:04 UTC"), Mono: true},
		},
		PanelPath: AdminPath})
	return err
}

func firstName(name string) string {
	if f := strings.Fields(name); len(f) > 0 {
		return f[0]
	}
	return ""
}
