package platform

import (
	"context"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Platform admins ────────────────────────────────────────────────────────
//
// Admins grant and revoke the platform admin role of other accounts. Both
// need a reason and a current code from the acting admin's authenticator
// app, and are recorded with the reason in the platform audit log. The rules hold in the
// transaction, whatever the panel shows: nobody revokes their own role, and
// the last active admin keeps theirs.
//
// Only existing accounts are granted the role: the admin panel has no
// invitation e-mail of its own (a password reset link belongs to a
// workspace). The person signs up first, or an operator runs `messora admin
// create`, which can create the account.

var (
	errAdminNotFound  = apperr.NotFound("Platform admin not found")
	errAdminNoAccount = apperr.Conflict("PLATFORM_ADMIN_NO_ACCOUNT",
		"No account uses this address. The person signs up first, then you add them here.")
	errAdminExists   = apperr.Conflict("PLATFORM_ADMIN_EXISTS", "This account is already a platform admin")
	errAdminDisabled = apperr.Conflict("PLATFORM_ADMIN_ACCOUNT_DISABLED", "This account is disabled. Enable it first.")
	errAdminSelf     = apperr.Forbidden("SELF_MODIFICATION", "You cannot remove your own platform admin role")
	errPermissionOwn = apperr.Forbidden("SELF_MODIFICATION", "You cannot change your own permission")
	errNoPermission  = apperr.Forbidden("TWO_FACTOR_RESET_NOT_ALLOWED", "Only an admin who may reset two-factor sign-in gives or takes this permission")
	errLastAdmin     = apperr.Conflict("LAST_PLATFORM_ADMIN", "The platform needs at least one active admin")
)

func adminAccountView(u db.ListPlatformAdminAccountsRow, self uuid.UUID) api.PlatformAdminAccount {
	return api.PlatformAdminAccount{Id: u.ID, Email: u.Email, Name: u.Name, Status: api.PlatformAdminAccountStatus(u.Status),
		MfaEnabled: u.TotpConfirmedAt != nil, CanResetTwoFactor: u.PlatformMfaReset, LastLoginAt: u.LastLoginAt, AdminSince: u.PlatformAdminSince,
		CreatedAt: u.CreatedAt, IsSelf: u.ID == self}
}

// Admins lists the platform admins, oldest first.
func (s *Service) Admins(ctx context.Context, admin *principal.Principal) ([]api.PlatformAdminAccount, error) {
	rows, err := s.q.ListPlatformAdminAccounts(pctx(ctx))
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformAdminAccount, len(rows))
	for i, u := range rows {
		out[i] = adminAccountView(u, admin.ID)
	}
	return out, nil
}

func (s *Service) admin(ctx context.Context, self, id uuid.UUID) (api.PlatformAdminAccount, error) {
	all, err := s.Admins(ctx, &principal.Principal{ID: self})
	if err != nil {
		return api.PlatformAdminAccount{}, err
	}
	i := slices.IndexFunc(all, func(a api.PlatformAdminAccount) bool { return a.Id == id })
	if i < 0 {
		return api.PlatformAdminAccount{}, errAdminNotFound
	}
	return all[i], nil
}

// adminReason is the trimmed reason of a grant or revocation. It is checked
// before the code, which works only once.
func adminReason(s string) (string, error) {
	s = strings.TrimSpace(s)
	if len([]rune(s)) < 3 {
		return "", apperr.Validation("reason", "Say why, in at least 3 characters")
	}
	return s, nil
}

// GrantAdmin makes the account at req.Email a platform admin.
func (s *Service) GrantAdmin(ctx context.Context, admin *principal.Principal, req api.GrantPlatformAdminRequest) (api.PlatformAdminAccount, error) {
	email := strings.TrimSpace(string(req.Email))
	if email == "" {
		return api.PlatformAdminAccount{}, apperr.Validation("email", "Enter a valid e-mail address")
	}
	reason, err := adminReason(req.Reason)
	if err != nil {
		return api.PlatformAdminAccount{}, err
	}
	if err := s.id.ConfirmPlatformStepUp(ctx, admin, &req.Code); err != nil {
		return api.PlatformAdminAccount{}, err
	}
	var id uuid.UUID
	err = s.tx(ctx, func(q *db.Queries) error {
		ctx := pctx(ctx) // platform work
		found, err := q.GetUserByEmail(ctx, email)
		if isNoRows(err) {
			return errAdminNoAccount
		}
		if err != nil {
			return err
		}
		u, err := q.GetUserForUpdate(ctx, found.ID)
		if err != nil {
			return err
		}
		switch {
		case u.IsPlatformAdmin:
			return errAdminExists
		case u.Status != "active":
			return errAdminDisabled
		}
		if err := q.SetPlatformAdmin(ctx, db.SetPlatformAdminParams{ID: u.ID, IsPlatformAdmin: true}); err != nil {
			return err
		}
		id = u.ID
		return audit.Record(ctx, q, audit.Entry{Action: "platform.admin_grant", EntityType: "user", EntityID: &id,
			Changes: map[string]any{"email": u.Email, "is_platform_admin": []bool{false, true}, "reason": reason}})
	})
	if err != nil {
		return api.PlatformAdminAccount{}, err
	}
	return s.admin(ctx, admin.ID, id)
}

// RevokeAdmin removes the platform admin role of account id and ends its
// admin panel sessions (its workspace sessions stay).
func (s *Service) RevokeAdmin(ctx context.Context, admin *principal.Principal, id uuid.UUID, req api.RevokePlatformAdminRequest) error {
	if id == admin.ID {
		return errAdminSelf
	}
	reason, err := adminReason(req.Reason)
	if err != nil {
		return err
	}
	if err := s.id.ConfirmPlatformStepUp(ctx, admin, &req.Code); err != nil {
		return err
	}
	return s.tx(ctx, func(q *db.Queries) error {
		ctx := pctx(ctx) // platform work
		// Lock the active admins first, always in the same order, then
		// the account: concurrent revocations wait for each other here
		// and see the outcome of the one before.
		active, err := q.LockActivePlatformAdmins(ctx)
		if err != nil {
			return err
		}
		u, err := q.GetUserForUpdate(ctx, id)
		if isNoRows(err) || (err == nil && !u.IsPlatformAdmin) {
			return errAdminNotFound
		}
		if err != nil {
			return err
		}
		if id == admin.ID {
			return errAdminSelf
		}
		if slices.Contains(active, id) && len(active) <= 1 {
			return errLastAdmin
		}
		if err := q.SetPlatformAdmin(ctx, db.SetPlatformAdminParams{ID: id, IsPlatformAdmin: false}); err != nil {
			return err
		}
		n, err := q.RevokePlatformSessionsOf(ctx, db.RevokePlatformSessionsOfParams{UserID: id})
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.admin_revoke", EntityType: "user", EntityID: &id,
			Changes: map[string]any{"email": u.Email, "is_platform_admin": []bool{true, false}, "sessions_ended": n, "reason": reason}})
	})
}

// SetTwoFactorResetPermission lets the platform admin id reset people's
// two-factor sign-in, or stops it. Only an admin who has the permission
// gives or takes it, and never for themselves, so nobody widens what they
// may do on their own.
func (s *Service) SetTwoFactorResetPermission(ctx context.Context, admin *principal.Principal, id uuid.UUID, req api.SetTwoFactorResetPermissionRequest) (api.PlatformAdminAccount, error) {
	if id == admin.ID {
		return api.PlatformAdminAccount{}, errPermissionOwn
	}
	reason, err := adminReason(req.Reason)
	if err != nil {
		return api.PlatformAdminAccount{}, err
	}
	me, err := s.q.GetUserByID(pctx(ctx), admin.ID)
	if err != nil {
		return api.PlatformAdminAccount{}, err
	}
	if !me.PlatformMfaReset {
		return api.PlatformAdminAccount{}, errNoPermission
	}
	if err := s.id.ConfirmPlatformStepUp(ctx, admin, &req.Code); err != nil {
		return api.PlatformAdminAccount{}, err
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		ctx := pctx(ctx) // platform work
		// The active admins first, in a fixed order (see RevokeAdmin): two
		// admins taking it from each other cannot both succeed, so one
		// always keeps it.
		if _, err := q.LockActivePlatformAdmins(ctx); err != nil {
			return err
		}
		me, err := q.GetUserForUpdate(ctx, admin.ID)
		if err != nil {
			return err
		}
		if me.Status != "active" || !me.IsPlatformAdmin || !me.PlatformMfaReset {
			return errNoPermission
		}
		u, err := q.GetUserForUpdate(ctx, id)
		if isNoRows(err) || (err == nil && !u.IsPlatformAdmin) {
			return errAdminNotFound
		}
		if err != nil {
			return err
		}
		if u.PlatformMfaReset == req.Allowed {
			return nil
		}
		if err := q.SetPlatformMFAReset(ctx, db.SetPlatformMFAResetParams{ID: id, Allowed: req.Allowed}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.admin_permission", EntityType: "user", EntityID: &id,
			Changes: map[string]any{"email": u.Email, "can_reset_two_factor": []bool{u.PlatformMfaReset, req.Allowed}, "reason": reason}})
	})
	if err != nil {
		return api.PlatformAdminAccount{}, err
	}
	return s.admin(ctx, admin.ID, id)
}
