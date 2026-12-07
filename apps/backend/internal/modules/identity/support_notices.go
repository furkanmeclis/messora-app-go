package identity

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Support e-mails (docs/SUPPORT.md) come from Messora, not
// from the company: they always go through the platform sender (never a
// company's own SMTP server) with the platform's reply-to address, even
// when they are about a workspace.

// NotifySupportCustomer e-mails a member of ctx's workspace (a ticket's
// creator) in their language, branded with the workspace; build gets the
// branding block and a builder of absolute links into the workspace. It
// reports whether the e-mail went out (best effort).
func (s *Service) NotifySupportCustomer(ctx context.Context, userID uuid.UUID, kind templates.Kind,
	build func(c templates.Common, link func(path string) string) templates.Data) bool {
	id, ok := tenant.FromCtx(ctx)
	if !ok {
		return false
	}
	w, err := s.workspaceOf(ctx, id)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "load workspace for e-mail", "tenant_id", id, "err", err)
		return false
	}
	u, err := s.q.GetUserByID(tenant.System(ctx), userID)
	if err != nil || u.Status != "active" {
		return false
	}
	return s.sendPlatform(ctx, u.Email, u.Locale, kind, build(w.common(u.Name), func(p string) string { return w.link(p) }))
}

// SupportRecipient is one platform address of the support notifications.
type SupportRecipient struct {
	Email, Name, Locale string
}

// SupportRecipients are the addresses the support team is e-mailed at:
// the configured ones (in the language of the platform admin with that
// address, else Turkish), or every active platform admin.
func (s *Service) SupportRecipients(ctx context.Context, configured []string) []SupportRecipient {
	admins, err := s.q.ListPlatformAdmins(tenant.System(ctx))
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "list platform admins for support mail", "err", err)
	}
	if len(configured) == 0 {
		out := make([]SupportRecipient, 0, len(admins))
		for _, a := range admins {
			out = append(out, SupportRecipient{Email: a.Email, Name: a.Name, Locale: a.Locale})
		}
		return out
	}
	out := make([]SupportRecipient, 0, len(configured))
	for _, addr := range configured {
		r := SupportRecipient{Email: addr, Locale: "tr"}
		for _, a := range admins {
			if strings.EqualFold(a.Email, addr) {
				r.Name, r.Locale = a.Name, a.Locale
			}
		}
		out = append(out, r)
	}
	return out
}

// NotifySupportTeam e-mails the support team (platform mail) about ctx's
// workspace: build gets the recipient's first name, language and a
// builder of absolute links into the admin panel. It reports how many
// e-mails went out.
func (s *Service) NotifySupportTeam(ctx context.Context, to []SupportRecipient, kind templates.Kind,
	build func(name, locale string, admin func(path string) string) templates.Data) int {
	base := s.o.Hosts.AdminURL()
	if base == "" {
		return 0
	}
	sent := 0
	for _, r := range to {
		if s.sendPlatform(ctx, r.Email, r.Locale, kind, build(firstName(r.Name), r.Locale, func(p string) string { return base + p })) {
			sent++
		}
	}
	return sent
}

// SendSupportEmail renders kind for an address outside any workspace
// (the sender of an e-mail ticket) and sends it through the
// platform sender; edit sets what the support module decides (the From
// address, threading, attachments). Unlike the notices above it returns
// the error: a reply that did not go out is shown to the support team.
func (s *Service) SendSupportEmail(ctx context.Context, to, locale string, kind templates.Kind, data templates.Data,
	edit func(*mailer.Message)) error {
	pctx := tenant.System(context.WithoutCancel(ctx))
	if !s.mail.Enabled(pctx) {
		return errMailOff
	}
	msg, err := s.tpl.Message(to, kind, locale, data)
	if err != nil {
		return err
	}
	msg.ReplyTo = s.replyTo(pctx)
	if edit != nil {
		edit(&msg)
	}
	return s.mail.Send(pctx, msg)
}

// RenderSupportEmail renders kind as SendSupportEmail would (previews).
func (s *Service) RenderSupportEmail(kind templates.Kind, locale string, data templates.Data) (templates.Email, error) {
	return s.tpl.Email(kind, locale, data)
}

var errMailOff = errors.New("identity: e-mail is not configured")

// ErrMailOff reports that no platform sender is configured.
func ErrMailOff(err error) bool { return errors.Is(err, errMailOff) }

// sendPlatform renders and sends one e-mail through the platform sender.
func (s *Service) sendPlatform(ctx context.Context, to, locale string, kind templates.Kind, data templates.Data) bool {
	pctx := tenant.System(context.WithoutCancel(ctx))
	if !s.mail.Enabled(pctx) {
		return false
	}
	msg, err := s.tpl.Message(to, kind, locale, data)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "render e-mail", "kind", kind, "err", logger.SafeErr(err))
		return false
	}
	msg.ReplyTo = s.replyTo(pctx)
	if err := s.mail.Send(pctx, msg); err != nil {
		s.o.Logger.ErrorContext(ctx, "send e-mail", "kind", kind, "err", err)
		return false
	}
	return true
}
