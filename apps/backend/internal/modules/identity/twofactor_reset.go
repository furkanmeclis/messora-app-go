package identity

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Two-factor reset by support (docs/SECURITY.md): for a person who lost
// their device and their recovery codes. It must not become a way around
// the second factor, so
//   - only a platform admin with the permission does it, with a fresh code
//     of their own, a reason and a note of how the identity was checked;
//   - it never works on a platform admin, nor on an account that was one in
//     the last days (removing the role first would be the way around);
//   - whoever asked for it still needs the person's mailbox: every session
//     ends and the next sign-in needs a new password, chosen through a link
//     sent there, and then a new authenticator;
//   - the person is told by e-mail, and it does not run while no e-mail can
//     be sent.

const (
	// minResetText is the least a reason and an identity note say.
	minResetText = 10
	// formerAdminDays is how long a former platform admin's second factor
	// stays out of reach.
	formerAdminDays = 30
	// newAddressDays is how long a reset waits after a change of the
	// account's e-mail address: the reset relies on the mailbox.
	newAddressDays = 14
)

// twoFactorResets bounds how many resets one admin makes.
var twoFactorResets = ratelimit.Limit{Rate: 5, Period: time.Hour, Burst: 5}

var (
	errTwoFactorResetPermission = apperr.Forbidden("TWO_FACTOR_RESET_NOT_ALLOWED", "You do not have the permission to reset two-factor sign-in")
	errTwoFactorResetAdmin      = apperr.Forbidden("TWO_FACTOR_RESET_ADMIN", "The two-factor sign-in of a platform admin cannot be reset here")
	errTwoFactorResetOff        = apperr.Conflict("MFA_NOT_ENABLED", "This account has no two-factor sign-in to reset")
	errTwoFactorResetNoMail     = apperr.Unavailable("EMAIL_NOT_CONFIGURED", "The person must be told by e-mail, and no e-mail can be sent now")
	errTwoFactorResetAddress    = apperr.Conflict("TWO_FACTOR_RESET_NEW_ADDRESS", "The account's e-mail address was changed in the last 14 days")
	errTwoFactorResetMailLost   = apperr.Unavailable("TWO_FACTOR_RESET_MAIL_FAILED", "Two-factor sign-in was reset, but the e-mail could not be sent. Send the link again by requiring a new password.")
	errTwoFactorResetNoCompany  = apperr.Conflict("NO_ACTIVE_WORKSPACE", "The person has no active workspace to sign in to")
)

// TwoFactorReset is a request to reset a person's second factor.
type TwoFactorReset struct {
	Reason, IdentityCheck string
	// Code is the admin's own current authenticator code.
	Code string
}

func resetText(field, v, message string) (string, error) {
	v = strings.TrimSpace(v)
	if len([]rune(v)) < minResetText {
		return "", apperr.Validation(field, message)
	}
	return v, nil
}

// ResetTwoFactor removes the second factor of account id for admin.
func (s *Service) ResetTwoFactor(ctx context.Context, admin *principal.Principal, id uuid.UUID, in TwoFactorReset) error {
	if admin == nil || !admin.Platform || admin.PlatformMCP != nil {
		return errTwoFactorResetPermission
	}
	ctx = tenant.Platform(ctx)
	// Everything that can be refused without the code comes first: a code
	// works only once.
	reason, err := resetText("reason", in.Reason, "Say why, in at least 10 characters")
	if err != nil {
		return err
	}
	check, err := resetText("identity_check", in.IdentityCheck, "Say how you checked the person's identity, in at least 10 characters")
	if err != nil {
		return err
	}
	me, err := s.q.GetUserByID(ctx, admin.ID)
	if err != nil {
		return err
	}
	if !me.IsPlatformAdmin || !me.PlatformMfaReset {
		return errTwoFactorResetPermission
	}
	if _, err := s.twoFactorResetTarget(ctx, s.q, id, false); err != nil {
		return err
	}
	if !s.mail.Enabled(tenant.System(ctx)) {
		return errTwoFactorResetNoMail
	}
	if err := s.ConfirmPlatformStepUp(ctx, admin, &in.Code); err != nil {
		return err
	}
	if err := s.rateLimit(ctx, "mfa-reset:"+admin.ID.String(), twoFactorResets); err != nil {
		return err
	}
	var u db.User
	var first uuid.UUID
	err = s.platformTx(ctx, func(q *db.Queries) error {
		// Both checks again, on locked rows (the admins always first):
		// neither the permission nor the target's role changes meanwhile.
		me, err := q.GetUserForUpdate(ctx, admin.ID)
		if err != nil {
			return err
		}
		if me.Status != "active" || !me.IsPlatformAdmin || !me.PlatformMfaReset {
			return errTwoFactorResetPermission
		}
		if u, err = s.twoFactorResetTarget(ctx, q, id, true); err != nil {
			return err
		}
		companies, err := q.ListMembershipsOfUser(ctx, id)
		if err != nil {
			return err
		}
		for _, m := range companies {
			if first == uuid.Nil && m.Status == "active" && m.TenantStatus == tenant.StatusActive {
				first = m.TenantID
			}
		}
		if first == uuid.Nil {
			return errTwoFactorResetNoCompany
		}
		if err := q.ResetSecondFactor(ctx, db.ResetSecondFactorParams{ID: id, At: s.now()}); err != nil {
			return err
		}
		if err := q.DeleteRecoveryCodes(ctx, id); err != nil {
			return err
		}
		passkeys, err := q.DeletePasskeysOfUser(ctx, id)
		if err != nil {
			return err
		}
		if _, err := q.DeleteRecognizedDevicesOfUser(ctx, id); err != nil {
			return err
		}
		sessions, err := q.RevokeUserSessionsEverywhere(ctx, db.RevokeUserSessionsEverywhereParams{UserID: id})
		if err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "user.mfa_reset", EntityType: "user", EntityID: &id,
			Changes: map[string]any{"email": u.Email, "reason": reason, "identity_check": check, "passkeys_removed": passkeys, "sessions_ended": sessions}}); err != nil {
			return err
		}
		if _, err := q.RevokeOAuthGrantsOfUser(ctx, db.RevokeOAuthGrantsOfUserParams{UserID: id, RevokedBy: "platform"}); err != nil {
			return err
		}
		// Every company the person works in sees it too: by Messora, without
		// the note about their identity.
		for _, m := range companies {
			if m.TenantStatus == tenant.StatusDeleted || m.Status != "active" {
				continue
			}
			if err := q.SetTenantLocal(ctx, m.TenantID.String()); err != nil {
				return err
			}
			if err := audit.RecordInTenant(byMessora(ctx), q, audit.Entry{Action: "user.mfa_reset", EntityType: "user", EntityID: &id,
				Changes: map[string]any{"email": u.Email, "reason": reason}}); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return err
	}
	told := s.notifyToSupport(byMessora(ctx), first, u, templates.SecurityMFAResetBySupport)
	if ok, err := s.SendPasswordResetIn(byMessora(ctx), first, id); err != nil || !ok || !told {
		s.o.Logger.ErrorContext(ctx, "e-mails of a two-factor reset not sent", "user_id", id, "notice_sent", told, "err", err)
		return errTwoFactorResetMailLost
	}
	return nil
}

// byMessora is ctx without the admin who acts and where they are: neither
// the person nor their companies see that.
func byMessora(ctx context.Context) context.Context {
	return principal.WithMeta(principal.With(ctx, nil), principal.RequestMeta{})
}

// twoFactorResetTarget is the account id when its second factor may be
// reset.
func (s *Service) twoFactorResetTarget(ctx context.Context, q *db.Queries, id uuid.UUID, lock bool) (db.User, error) {
	get := q.GetUserByID
	if lock {
		get = q.GetUserForUpdate
	}
	u, err := get(ctx, id)
	if isNoRows(err) {
		return u, apperr.NotFound("Account not found")
	}
	if err != nil {
		return u, err
	}
	if u.IsPlatformAdmin {
		return u, errTwoFactorResetAdmin
	}
	former, err := q.WasPlatformAdminSince(ctx, db.WasPlatformAdminSinceParams{ID: id, Since: s.now().AddDate(0, 0, -formerAdminDays)})
	if err != nil {
		return u, err
	}
	if former {
		return u, errTwoFactorResetAdmin
	}
	if u.Status != "active" {
		return u, apperr.Conflict("ACCOUNT_DISABLED", "This account is disabled")
	}
	if u.TotpConfirmedAt == nil {
		return u, errTwoFactorResetOff
	}
	if u.EmailChangedAt != nil && u.EmailChangedAt.After(s.now().AddDate(0, 0, -newAddressDays)) {
		return u, errTwoFactorResetAddress
	}
	return u, nil
}

// notifyToSupport tells u of a change whose remedy is Messora's support, not
// the person's own sign-in. It reports whether the e-mail went out.
func (s *Service) notifyToSupport(ctx context.Context, tenantID uuid.UUID, u db.User, event string) bool {
	tctx := tenant.WithID(context.WithoutCancel(ctx), tenantID)
	return s.sendToUser(tctx, tenantID, u, templates.AccountSecurity, func(w workspace) templates.Data {
		return templates.AccountSecurityData{Common: w.common(u.Name), Event: event, At: s.now(),
			SecureURL: s.runtime(ctx).Branding.SupportURL}
	})
}
