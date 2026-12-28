package identity

import (
	"cmp"
	"context"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// WebhookDisabledNotice describes an outgoing webhook endpoint Messora
// switched off.
type WebhookDisabledNotice struct {
	URL, Description, Reason string
	// Failures is the run of failed attempts (0 for 410 Gone).
	Failures     int64
	FailingSince *time.Time
	DisabledAt   *time.Time
	LastError    string
}

// NotifyWebhookDisabled e-mails the context tenant's active owners and
// admins (branded webhook_disabled template, each in their language) that
// an endpoint was switched off. Best effort: failures are logged.
func (s *Service) NotifyWebhookDisabled(ctx context.Context, n WebhookDisabledNotice) int {
	id, ok := tenant.FromCtx(ctx)
	if !ok {
		return 0
	}
	w, err := s.workspaceOf(ctx, id)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "load workspace for e-mail", "tenant_id", id, "err", err)
		return 0
	}
	members, err := s.q.ListUsersWithRole(ctx)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "list admins for a webhook notice", "err", err)
		return 0
	}
	at := time.Now()
	if n.DisabledAt != nil {
		at = *n.DisabledAt
	}
	sent := 0
	for _, m := range members {
		if m.Status != "active" || (m.RoleKey != "owner" && m.RoleKey != "admin") {
			continue
		}
		loc := userLocation(m.Timezone)
		d := templates.WebhookDisabledData{Common: w.common(m.Name), EndpointURL: n.URL, Description: n.Description,
			Failures: n.Failures, DisabledAt: at.In(loc), LastError: n.LastError, ManageURL: w.link("/settings/webhooks")}
		if n.FailingSince != nil {
			d.FailingSince = n.FailingSince.In(loc)
		}
		if s.sendTo(ctx, w, m.Email, m.Locale, templates.WebhookDisabled, d) {
			sent++
		}
	}
	return sent
}

// userLocation is the person's time zone, UTC when unknown.
func userLocation(name string) *time.Location {
	if name == "" {
		return time.UTC
	}
	if l, err := time.LoadLocation(name); err == nil {
		return l
	}
	return time.UTC
}

// PlanChangeNotice is a workspace's plan change request for the platform
// admins.
type PlanChangeNotice struct {
	// CurrentPlan and RequestedPlan name the plans in Turkish and English.
	CurrentPlan, RequestedPlan [2]string
	BillingCycle               string
	RequestedBy                string
	Message                    string
	RequestedAt                time.Time
}

// NotifyPlanChangeRequest e-mails every active platform admin, in their
// language, about ctx's workspace's plan change request. It reports how
// many e-mails went out (best effort, like every e-mail).
func (s *Service) NotifyPlanChangeRequest(ctx context.Context, n PlanChangeNotice) int {
	id, ok := tenant.FromCtx(ctx)
	if !ok {
		return 0
	}
	w, err := s.workspaceOf(ctx, id)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "load workspace for e-mail", "tenant_id", id, "err", err)
		return 0
	}
	inbox := s.o.Hosts.AdminURL()
	if inbox == "" {
		return 0
	}
	inbox += "/plan-requests"
	admins, err := s.q.ListPlatformAdmins(tenant.System(ctx))
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "list platform admins for a plan request", "err", err)
		return 0
	}
	// Platform mail: the platform sender, never the company's own server.
	pctx := tenant.System(context.WithoutCancel(ctx))
	if !s.mail.Enabled(pctx) {
		return 0
	}
	sent := 0
	for _, a := range admins {
		tr := templates.Locale(a.Locale) == "tr"
		pick := func(v [2]string) string {
			if tr && v[0] != "" {
				return v[0]
			}
			return v[1]
		}
		d := templates.PlanChangeRequestData{Common: templates.Common{Name: firstName(a.Name)}, Workspace: w.Name, WorkspaceURL: w.link("/"),
			CurrentPlan: pick(n.CurrentPlan), RequestedPlan: pick(n.RequestedPlan), BillingCycle: n.BillingCycle,
			RequestedBy: n.RequestedBy, Message: n.Message, RequestedAt: n.RequestedAt.In(userLocation("")), InboxURL: inbox}
		msg, err := s.renderer(ctx).Message(a.Email, templates.PlanChangeRequest, a.Locale, d)
		if err != nil {
			s.o.Logger.ErrorContext(ctx, "render e-mail", "kind", templates.PlanChangeRequest, "err", logger.SafeErr(err))
			continue
		}
		if err := s.mail.Send(pctx, msg); err != nil {
			s.o.Logger.ErrorContext(ctx, "send e-mail", "kind", templates.PlanChangeRequest, "err", err)
			continue
		}
		sent++
	}
	return sent
}

// BillingNotice is a billing e-mail of the context's workspace: it
// goes to the active owners and to the billing contact address of the
// invoice details (in the workspace's default language when it is not an
// owner's address).
type BillingNotice struct {
	Kind templates.Kind
	// Contact is the billing e-mail address ("" for none).
	Contact string
	// Build makes one recipient's data from the branding block, a builder
	// of absolute links into the workspace and the recipient's time zone.
	Build func(c templates.Common, link func(path string) string, loc *time.Location) templates.Data
}

// NotifyBilling sends a billing notice; it reports how many e-mails went
// out (best effort: failures are logged).
func (s *Service) NotifyBilling(ctx context.Context, n BillingNotice) int {
	id, ok := tenant.FromCtx(ctx)
	if !ok {
		return 0
	}
	w, err := s.workspaceOf(ctx, id)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "load workspace for e-mail", "tenant_id", id, "err", err)
		return 0
	}
	members, err := s.q.ListUsersWithRole(ctx)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "list owners for a billing notice", "err", err)
		return 0
	}
	link := func(path string) string { return w.link(path) }
	sent := 0
	seen := map[string]bool{}
	for _, m := range members {
		if m.Status != "active" || m.RoleKey != "owner" {
			continue
		}
		seen[strings.ToLower(m.Email)] = true
		if s.sendTo(ctx, w, m.Email, m.Locale, n.Kind, n.Build(w.common(m.Name), link, userLocation(m.Timezone))) {
			sent++
		}
	}
	if c := strings.TrimSpace(n.Contact); c != "" && !seen[strings.ToLower(c)] {
		locale, zone := "tr", ""
		if st, err := s.settings.Get(ctx); err == nil {
			locale, zone = st.DefaultLocale, st.DefaultTimezone
		}
		if s.sendTo(ctx, w, c, locale, n.Kind, n.Build(w.common(""), link, userLocation(zone))) {
			sent++
		}
	}
	return sent
}

// BuyerNotice is an e-mail with files to the person who ordered something
// for the context's workspace.
type BuyerNotice struct {
	Kind                templates.Kind
	Email, Name, Locale string
	Attachments         []mailer.Attachment
	Build               func(c templates.Common, link func(path string) string, loc *time.Location) templates.Data
}

// NotifyBuyer sends n and reports whether it went out (failures are
// logged).
func (s *Service) NotifyBuyer(ctx context.Context, n BuyerNotice) bool {
	id, ok := tenant.FromCtx(ctx)
	if !ok {
		return false
	}
	w, err := s.workspaceOf(ctx, id)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "load workspace for e-mail", "tenant_id", id, "err", err)
		return false
	}
	link := func(path string) string { return w.link(path) }
	return s.sendTo(ctx, w, n.Email, n.Locale, n.Kind, n.Build(w.common(n.Name), link, userLocation("")), n.Attachments...)
}

// ChannelAttentionNotice is a WhatsApp account that needs attention.
type ChannelAttentionNotice struct {
	AccountName, WabaID string
	// Reason is the problem in a language (an e-mail locale).
	Reason func(locale string) string
}

// NotifyChannelAttention e-mails the context tenant's active owners and
// admins (branded channel_attention template, each in their language) that
// a WhatsApp account needs attention, with a link to the Meta connection
// settings. Best effort: failures are logged.
func (s *Service) NotifyChannelAttention(ctx context.Context, n ChannelAttentionNotice) int {
	id, ok := tenant.FromCtx(ctx)
	if !ok {
		return 0
	}
	w, err := s.workspaceOf(ctx, id)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "load workspace for e-mail", "tenant_id", id, "err", err)
		return 0
	}
	members, err := s.q.ListUsersWithRole(ctx)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "list admins for a channel notice", "err", err)
		return 0
	}
	sent := 0
	for _, m := range members {
		if m.Status != "active" || (m.RoleKey != "owner" && m.RoleKey != "admin") {
			continue
		}
		d := templates.ChannelAttentionData{Common: w.common(m.Name), AccountName: n.AccountName, WabaID: n.WabaID,
			Reason: n.Reason(m.Locale), ManageURL: w.link("/settings/meta")}
		if s.sendTo(ctx, w, m.Email, m.Locale, templates.ChannelAttention, d) {
			sent++
		}
	}
	return sent
}

// SMTPTestMessage builds the branded test e-mail of an SMTP server (the
// smtp_test template) in the language of the person who asked for it: a
// workspace's own server when ctx names a tenant, else the platform
// sender (admin panel).
func (s *Service) SMTPTestMessage(ctx context.Context, to, server string) (mailer.Message, error) {
	locale, zone, name := "", "", ""
	if p := principal.From(ctx); p != nil && p.Kind == principal.KindUser {
		if u, err := s.q.GetUserByID(tenant.System(ctx), p.ID); err == nil {
			locale, zone, name = u.Locale, u.Timezone, u.Name
		}
	}
	d := templates.SMTPTestData{Server: server}
	if id, ok := tenant.FromCtx(ctx); ok && !tenant.IsPlatform(ctx) {
		w, err := s.workspaceOf(ctx, id)
		if err != nil {
			return mailer.Message{}, err
		}
		if st, err := s.settings.Get(ctx); err == nil {
			locale = cmp.Or(locale, st.DefaultLocale)
			zone = cmp.Or(zone, st.DefaultTimezone)
		}
		d.Common, d.SettingsURL = w.common(name), w.link("/settings/email")
	} else {
		d.Name = firstName(name)
		if admin := s.o.Hosts.AdminURL(); admin != "" {
			d.SettingsURL = admin + "/settings/notifications"
		}
	}
	d.SentAt = time.Now().In(userLocation(zone))
	return s.renderer(ctx).Message(to, templates.SMTPTest, cmp.Or(locale, "tr"), d)
}
