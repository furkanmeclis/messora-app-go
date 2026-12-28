package identity

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// workspace is what links and e-mails need to know about a tenant.
type workspace struct {
	ID   uuid.UUID
	Slug string
	// Name is the company's display name (its organisation name setting,
	// else the tenant's name).
	Name string
	// URL is the origin its links point at: its own primary address on the
	// Kurumsal plan (https://acme.messora.tech), else the shared app host
	// (https://app.messora.tech).
	URL string
	// Shared reports that URL is the shared app host: links then name the
	// workspace (?workspace=<id>), which the host does not.
	Shared bool
	// AccountURL is the shared app host ("" without a platform domain),
	// where links about the person's account lead (accountLink).
	AccountURL string
	// LogoURL is an absolute link to its logo, or "".
	LogoURL string
}

// workspaceOf loads the tenant's name, address and logo. It reads the
// registry (readable without a tenant) and the tenant's settings.
func (s *Service) workspaceOf(ctx context.Context, id uuid.UUID) (workspace, error) {
	t, err := s.q.GetTenant(tenant.System(ctx), id)
	if err != nil {
		return workspace{}, err
	}
	w := workspace{ID: id, Slug: t.Slug, Name: t.Name}
	w.URL, w.Shared, err = s.linkOrigin(ctx, id)
	if err != nil {
		return workspace{}, err
	}
	if s.o.Hosts.Base != "" {
		w.AccountURL = s.o.Hosts.SharedURL()
	}
	if st, err := s.settings.Get(tenant.WithID(ctx, id)); err == nil {
		if n := strings.TrimSpace(st.OrganizationName); n != "" && n != "Messora" {
			w.Name = n
		}
		if st.Logo != nil {
			w.LogoURL = w.link("/bff/logo", "v", st.Logo.Version)
		}
	}
	return w, nil
}

// tenantOrigin is linkOrigin, "" when it cannot be read (best effort).
func (s *Service) tenantOrigin(ctx context.Context, id uuid.UUID) string {
	o, _, err := s.linkOrigin(ctx, id)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "workspace address", "tenant_id", id, "err", err)
		return ""
	}
	return o
}

// link returns an absolute link into the workspace. At the shared app host
// it names the workspace (tenant.WorkspaceParam), so a reset, invitation
// or hand-over token is looked up in it, and a panel page opens it.
func (w workspace) link(path string, query ...string) string {
	u := w.URL + path
	v := url.Values{}
	for i := 0; i+1 < len(query); i += 2 {
		v.Set(query[i], query[i+1])
	}
	if w.Shared && w.ID != uuid.Nil {
		v.Set(tenant.WorkspaceParam, w.ID.String())
	}
	if len(v) > 0 {
		u += "?" + v.Encode()
	}
	return u
}

// accountLink is link for what concerns the person's Messora account and not
// the workspace alone (password, address, sign-in notices): it leads to the
// platform's own host, never to a domain the company holds. An installation
// without a platform domain has only the workspace's address.
func (w workspace) accountLink(path string, query ...string) string {
	if w.AccountURL != "" {
		w.URL, w.Shared = w.AccountURL, true
	}
	return w.link(path, query...)
}

// common is the branding block of e-mails about w for the person called name.
func (w workspace) common(name string) templates.Common {
	c := templates.Common{Name: firstName(name), TenantName: w.Name}
	if w.LogoURL != "" {
		c.TenantLogoURL = w.LogoURL
	}
	return c
}

func firstName(name string) string {
	if f := strings.Fields(name); len(f) > 0 {
		return f[0]
	}
	return ""
}

// accountMail are the e-mails about a person's own Messora account and its
// security: they come from Messora, not from the workspace (docs/EMAIL.md
// "Sender").
var accountMail = map[templates.Kind]bool{
	templates.VerifyEmail: true, templates.EmailChangeConfirm: true, templates.PasswordReset: true, templates.PasswordChanged: true,
	templates.LoginAlert: true, templates.TwoFactorCode: true, templates.AccountSecurity: true, templates.AccountDeletionUpdate: true,
}

// companyMail reports whether the workspace's e-mails go through a server of
// its own while Messora has one too: what such an e-mail carries is not
// known to the recipient alone.
func (s *Service) companyMail(ctx context.Context) bool {
	m, ok := s.mail.(interface{ CompanyServer(context.Context) bool })
	return ok && m.CompanyServer(ctx)
}

// sendTo renders kind for to and sends it through the sender of the
// workspace (the platform sender unless the company has its own SMTP
// server). It reports whether the e-mail went out; failures are logged,
// never returned: e-mail is best effort for every caller.
//
// TODO: a company's own SMTP server is used only with the custom_smtp
// entitlement; settings.Mail decides today.
func (s *Service) sendTo(ctx context.Context, w workspace, to, locale string, kind templates.Kind, data templates.Data,
	files ...mailer.Attachment) bool {
	mctx := tenant.WithID(ctx, w.ID)
	if !s.mail.Enabled(mctx) {
		return false
	}
	msg, err := s.renderer(ctx).Message(to, kind, locale, data)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "render e-mail", "kind", kind, "err", logger.SafeErr(err))
		return false
	}
	msg.ReplyTo = s.replyTo(ctx)
	msg.Attachments = files
	if accountMail[kind] {
		// About the person's Messora account, not about the company: Messora
		// is the sender, whatever name, reply-to address or SMTP server the
		// company has. Without a platform sender the company's server is the
		// only way out; the name stays Messora's.
		msg.FromName = s.runtime(ctx).Branding.ProductName
		if sys := tenant.System(ctx); s.mail.Enabled(sys) {
			mctx, msg.ReplyTo = sys, s.replyTo(sys)
		}
	}
	if err := s.mail.Send(mctx, msg); err != nil {
		s.o.Logger.ErrorContext(ctx, "send e-mail", "kind", kind, "tenant_id", logger.Safe(w.ID.String()), "err", logger.SafeErr(err))
		return false
	}
	return true
}

// sendToUser sends kind to u in u's language about the workspace id.
func (s *Service) sendToUser(ctx context.Context, id uuid.UUID, u db.User, kind templates.Kind, build func(w workspace) templates.Data) bool {
	w, err := s.workspaceOf(ctx, id)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "load workspace for e-mail", "tenant_id", logger.Safe(id.String()), "err", logger.SafeErr(err))
		return false
	}
	return s.sendTo(ctx, w, u.Email, u.Locale, kind, build(w))
}

// replyTo is the workspace's reply-to address (its e-mail settings), else
// the platform's (platform setting), or "".
func (s *Service) replyTo(ctx context.Context) string {
	if !tenant.IsSystem(ctx) {
		if v := settings.TenantReplyTo(ctx, s.q); v != "" {
			return v
		}
	}
	raw, err := s.q.GetPlatformSetting(tenant.System(ctx), SettingReplyTo)
	if err != nil {
		return ""
	}
	var v string
	if json.Unmarshal(raw, &v) != nil {
		return ""
	}
	return v
}

// roleLabel is the role's name in the recipient's language.
func roleLabel(key, locale string) string {
	if v, ok := roleLabels[templates.Locale(locale)][key]; ok {
		return v
	}
	return key
}

// roleLabels name the built-in roles as the panel does.
var roleLabels = map[string]map[string]string{
	"tr": {"owner": "Sahip", "admin": "Yönetici", "manager": "Müdür", "agent": "Temsilci"},
	"en": {"owner": "Owner", "admin": "Admin", "manager": "Manager", "agent": "Agent"},
	"de": {"owner": "Inhaber", "admin": "Admin", "manager": "Manager", "agent": "Agent"},
	"fr": {"owner": "Propriétaire", "admin": "Admin", "manager": "Manager", "agent": "Agent"},
	"it": {"owner": "Proprietario", "admin": "Admin", "manager": "Manager", "agent": "Agente"},
	"es": {"owner": "Propietario", "admin": "Administrador", "manager": "Responsable", "agent": "Agente"}, //nolint:misspell // Spanish "Responsable"
}

// deviceOf turns a user agent into "Chrome, macOS" (best effort).
func deviceOf(ua string) string {
	if ua == "" {
		return ""
	}
	browser := ""
	for _, b := range []struct{ token, name string }{
		{"Edg/", "Edge"}, {"OPR/", "Opera"}, {"Firefox/", "Firefox"}, {"Chrome/", "Chrome"}, {"Safari/", "Safari"},
	} {
		if strings.Contains(ua, b.token) {
			browser = b.name
			break
		}
	}
	osName := ""
	for _, o := range []struct{ token, name string }{
		{"iPhone", "iOS"}, {"iPad", "iPadOS"}, {"Android", "Android"}, {"Mac OS X", "macOS"}, {"Windows", "Windows"}, {"Linux", "Linux"},
	} {
		if strings.Contains(ua, o.token) {
			osName = o.name
			break
		}
	}
	switch {
	case browser != "" && osName != "":
		return browser + ", " + osName
	case browser != "":
		return browser
	case osName != "":
		return osName
	}
	if len(ua) > 60 {
		ua = ua[:60]
	}
	return ua
}
