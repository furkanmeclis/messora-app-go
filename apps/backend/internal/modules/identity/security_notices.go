package identity

import (
	"context"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// notifySecurity tells u by e-mail that how they sign in changed: d names
// the event, the time, address and rough device come from the request
// (docs/SECURITY.md "Security notices"). Best effort, after the change is
// stored. In the admin panel the links lead to the admin host.
func (s *Service) notifySecurity(ctx context.Context, u db.User, d templates.AccountSecurityData) {
	ip, ua := requestOrigin(ctx)
	d.At = s.now()
	if ip != nil {
		d.IP = ip.String()
	}
	if ua != nil {
		d.Device = deviceOf(*ua)
	}
	if tenant.IsPlatform(ctx) {
		w := workspace{Name: s.runtime(ctx).Branding.ProductName, URL: s.o.Hosts.AdminURL()}
		d.Common, d.SecureURL = w.common(u.Name), w.URL+"/login"
		s.sendTo(ctx, w, u.Email, u.Locale, templates.AccountSecurity, d)
		return
	}
	s.sendToUser(ctx, tenant.ID(ctx), u, templates.AccountSecurity, func(w workspace) templates.Data {
		d.Common, d.SecureURL = w.common(u.Name), w.accountLink("/forgot-password")
		return d
	})
}

// notifyRecoveryCodeUsed tells u that a recovery code signed them in, and
// how many are left.
func (s *Service) notifyRecoveryCodeUsed(ctx context.Context, u db.User) {
	left, err := s.q.CountUnusedRecoveryCodes(ctx, u.ID)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "count the recovery codes", "err", logger.SafeErr(err))
	}
	s.notifySecurity(ctx, u, templates.AccountSecurityData{Event: templates.SecurityRecoveryUsed, CodesLeft: int(left)})
}

// mfaPending reports whether u must set two-factor sign-in up before doing
// anything else: the workspace asks it of the role, or support reset it.
func mfaPending(st settings.Settings, role string, u db.User) bool {
	return u.TotpConfirmedAt == nil && (st.MFARequired(role) || u.MfaSetupRequiredAt != nil)
}
