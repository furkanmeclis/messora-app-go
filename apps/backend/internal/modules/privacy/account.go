package privacy

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Self-service account deletion (docs/ACCOUNT_DELETION.md): a person
// deletes their own account from the panel or the mobile app.
//
// The request needs the password (and a two-factor code), a confirmation
// and a decision for every workspace the person is the only owner of:
// hand it to another member (at once) or delete it with the account (a
// company deletion request, approved by the request itself, that runs at
// the same time). Every session of the person ends. Signing in again
// before the grace period ends cancels the deletion and its workspace
// deletions; then the worker erases the account (account_erase.go).

// DefaultAccountGraceDays is the grace period when the installation sets
// none (ACCOUNT_DELETION_GRACE_DAYS).
const DefaultAccountGraceDays = 30

// Account deletion statuses (account_deletions.status).
const (
	AccountScheduled = "scheduled"
	AccountRunning   = "running"
	AccountCancelled = "cancelled"
	AccountCompleted = "completed"
	AccountFailed    = "failed"
)

// Workspace actions.
const (
	ActionLeave    = "leave"
	ActionTransfer = "transfer"
	ActionDelete   = "delete"
)

// ownerRole is the role key of a workspace owner.
const ownerRole = "owner"

// LoginPath is the panel's sign-in page (the scheduled e-mail's button).
const LoginPath = "/login"

// ProfilePath is the panel page of the person's profile, where the
// deletion is requested.
const ProfilePath = "/account/profile"

// accountDeclarationVersion versions the statements stored with the
// company deletion requests an account deletion makes.
const accountDeclarationVersion = "account-2026-12-08"

// storedWorkspace is one element of account_deletions.workspaces.
type storedWorkspace struct {
	TenantID      uuid.UUID  `json:"tenant_id"`
	Name          string     `json:"name"`
	Role          string     `json:"role"`
	Action        string     `json:"action"`
	NewOwnerID    *uuid.UUID `json:"new_owner_id,omitempty"`
	DataRequestID *uuid.UUID `json:"data_request_id,omitempty"`
}

// graceDays is the configured grace period.
func (s *Service) graceDays() int {
	if s.o.AccountGraceDays < 1 {
		return DefaultAccountGraceDays
	}
	return s.o.AccountGraceDays
}

// person is the signed-in person acting for themselves: support sessions,
// API keys and connected apps cannot delete an account.
func person(ctx context.Context) (*principal.Principal, error) {
	p := principal.From(ctx)
	if p == nil || p.Kind != principal.KindUser || p.Platform {
		return nil, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	if p.Support != nil {
		return nil, apperr.Forbidden("SUPPORT_SESSION", "Support sessions cannot delete an account")
	}
	if p.MCP != nil || p.Assistant != nil {
		return nil, apperr.Forbidden("FORBIDDEN", "An account is deleted by its owner in the app")
	}
	return p, nil
}

// workspaceOptions are the rules of each workspace (pure, see tests): a
// workspace with another active owner is left; one the person is the only
// owner of is handed to a member (when there is one) or deleted.
func workspaceOptions(rows []db.AccountDeletionMembershipsRow, cands []db.AccountDeletionCandidatesRow) []api.AccountDeletionWorkspaceOption {
	out := make([]api.AccountDeletionWorkspaceOption, 0, len(rows))
	for _, r := range rows {
		o := api.AccountDeletionWorkspaceOption{Tenant: api.TenantRef{Id: r.TenantID, Name: r.TenantName, Slug: r.TenantSlug},
			Role: r.RoleKey, SoleOwner: r.RoleKey == ownerRole && r.OtherOwners == 0, Candidates: []api.AccountDeletionPerson{}}
		for _, c := range cands {
			if c.TenantID == r.TenantID {
				o.Candidates = append(o.Candidates, api.AccountDeletionPerson{Id: c.ID, Name: c.Name, Email: c.Email})
			}
		}
		switch {
		case !o.SoleOwner:
			o.Actions = []api.AccountDeletionAction{ActionLeave}
		case len(o.Candidates) > 0:
			o.Actions = []api.AccountDeletionAction{ActionTransfer, ActionDelete}
		default:
			o.Actions = []api.AccountDeletionAction{ActionDelete}
		}
		out = append(out, o)
	}
	return out
}

// decide applies the person's choices to the options (pure, see tests).
// A workspace that needs no decision is left; every sole-owner workspace
// needs one; a hand-over names one of its candidates.
func decide(opts []api.AccountDeletionWorkspaceOption, choices []api.AccountDeletionChoice) ([]storedWorkspace, error) {
	byTenant := map[uuid.UUID]api.AccountDeletionChoice{}
	for _, c := range choices {
		if _, dup := byTenant[c.TenantId]; dup {
			return nil, apperr.Validation("workspaces", "One decision per workspace")
		}
		byTenant[c.TenantId] = c
	}
	out := make([]storedWorkspace, 0, len(opts))
	for _, o := range opts {
		w := storedWorkspace{TenantID: o.Tenant.Id, Name: o.Tenant.Name, Role: o.Role, Action: ActionLeave}
		c, ok := byTenant[o.Tenant.Id]
		delete(byTenant, o.Tenant.Id)
		if !o.SoleOwner {
			if ok && c.Action != ActionLeave {
				return nil, apperr.Validation("workspaces", "Another owner stays in "+o.Tenant.Name+": nothing to decide")
			}
			out = append(out, w)
			continue
		}
		if !ok {
			return nil, apperr.Validation("workspaces", "Decide what happens to "+o.Tenant.Name)
		}
		if !slices.Contains(o.Actions, c.Action) {
			return nil, apperr.Validation("workspaces", "Transfer or delete "+o.Tenant.Name)
		}
		w.Action = string(c.Action)
		if c.Action == ActionTransfer {
			if c.NewOwnerId == nil || !slices.ContainsFunc(o.Candidates, func(p api.AccountDeletionPerson) bool { return p.Id == *c.NewOwnerId }) {
				return nil, apperr.Validation("workspaces", "Choose a member of "+o.Tenant.Name+" as its new owner")
			}
			id := *c.NewOwnerId
			w.NewOwnerID = &id
		}
		out = append(out, w)
	}
	if len(byTenant) > 0 {
		return nil, apperr.Validation("workspaces", "Unknown workspace")
	}
	return out, nil
}

// options loads the person's workspaces and their rules.
func (s *Service) accountOptions(ctx context.Context, userID uuid.UUID) ([]api.AccountDeletionWorkspaceOption, error) {
	c := pctx(ctx)
	rows, err := s.q.AccountDeletionMemberships(c, userID)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, 0, len(rows))
	for _, r := range rows {
		if r.RoleKey == ownerRole && r.OtherOwners == 0 {
			ids = append(ids, r.TenantID)
		}
	}
	var cands []db.AccountDeletionCandidatesRow
	if len(ids) > 0 {
		if cands, err = s.q.AccountDeletionCandidates(c, db.AccountDeletionCandidatesParams{TenantIds: ids, UserID: userID}); err != nil {
			return nil, err
		}
	}
	return workspaceOptions(rows, cands), nil
}

// AccountDeletion is what deleting the signed-in account involves.
func (s *Service) AccountDeletion(ctx context.Context) (api.AccountDeletionOverview, error) {
	p, err := person(ctx)
	if err != nil {
		return api.AccountDeletionOverview{}, err
	}
	u, err := s.q.GetUserByID(tenant.System(ctx), p.ID)
	if err != nil {
		return api.AccountDeletionOverview{}, err
	}
	opts, err := s.accountOptions(ctx, p.ID)
	if err != nil {
		return api.AccountDeletionOverview{}, err
	}
	out := api.AccountDeletionOverview{GraceDays: s.graceDays(), BackupRetentionDays: BackupRetentionDays,
		RequiresCode: u.TotpConfirmedAt != nil && u.TotpSecretEnc != nil, Allowed: !u.IsPlatformAdmin, Workspaces: opts}
	d, err := s.q.LatestAccountDeletion(pctx(ctx), p.ID)
	switch {
	case noRows(err):
	case err != nil:
		return out, err
	default:
		v := accountView(d)
		out.Deletion = &v
	}
	return out, nil
}

// RequestAccountDeletion schedules the deletion of the signed-in account.
func (s *Service) RequestAccountDeletion(ctx context.Context, req api.AccountDeletionRequest) (api.AccountDeletion, error) {
	p, err := person(ctx)
	if err != nil {
		return api.AccountDeletion{}, err
	}
	if !req.Confirm {
		return api.AccountDeletion{}, apperr.Validation("confirm", "Confirm that the account is to be deleted")
	}
	if err := s.o.Identity.ConfirmIdentity(ctx, p, req.Password, req.Code, true); err != nil {
		return api.AccountDeletion{}, err
	}
	u, err := s.q.GetUserByID(tenant.System(ctx), p.ID)
	if err != nil {
		return api.AccountDeletion{}, err
	}
	if u.IsPlatformAdmin {
		return api.AccountDeletion{}, apperr.Forbidden("PLATFORM_ADMIN", "A platform admin's access must be removed before the account is deleted")
	}
	opts, err := s.accountOptions(ctx, p.ID)
	if err != nil {
		return api.AccountDeletion{}, err
	}
	var choices []api.AccountDeletionChoice
	if req.Workspaces != nil {
		choices = *req.Workspaces
	}
	ws, err := decide(opts, choices)
	if err != nil {
		return api.AccountDeletion{}, err
	}
	client := "web"
	if p.Mobile() {
		client = "mobile"
	}
	now := s.now()
	due := now.Add(time.Duration(s.graceDays()) * 24 * time.Hour)
	locale := templates.Locale(u.Locale)
	m := principal.Meta(ctx)
	params := db.InsertAccountDeletionParams{UserID: p.ID, Email: &u.Email, Name: clip(u.Name, 200), Locale: locale,
		Reason: clip(deref(req.Reason), 1000), Client: client, RequestedUserAgent: clip(m.UserAgent, 500), ScheduledFor: due}
	if m.IP.IsValid() {
		ip := m.IP
		params.RequestedIp = &ip
	}
	params.Workspaces, _ = json.Marshal(ws)
	c := pctx(ctx)
	var d db.AccountDeletion
	err = s.tx(c, func(q *db.Queries) error {
		var err error
		if d, err = q.InsertAccountDeletion(c, params); err != nil {
			return err
		}
		for i := range ws {
			if err := s.applyWorkspace(c, q, p, u, d, &ws[i]); err != nil {
				return err
			}
		}
		raw, _ := json.Marshal(ws)
		if err := q.SetAccountDeletionWorkspaces(c, db.SetAccountDeletionWorkspacesParams{ID: d.ID, Workspaces: raw}); err != nil {
			return err
		}
		d.Workspaces = raw
		return audit.Record(c, q, audit.Entry{Action: "account_deletion.requested", EntityType: "user", EntityID: &p.ID,
			Changes: map[string]any{"deletion_id": d.ID, "scheduled_for": due, "client": client, "workspaces": len(ws)}})
	})
	var pe *pgconn.PgError
	if errors.As(err, &pe) && pe.Code == "23505" {
		if pe.ConstraintName == "data_requests_one_open" {
			return api.AccountDeletion{}, apperr.Conflict("DATA_REQUEST_OPEN", "A workspace to delete already has an open deletion request.")
		}
		return api.AccountDeletion{}, apperr.Conflict("ACCOUNT_DELETION_OPEN", "The account's deletion is already scheduled.")
	}
	if err != nil {
		return api.AccountDeletion{}, err
	}
	// Every session ends: the person signs out everywhere, and the next
	// sign-in cancels the deletion.
	if err := s.o.Identity.RevokeEverywhere(ctx, p.ID); err != nil {
		s.o.Logger.ErrorContext(ctx, "account deletion: end sessions", "deletion_id", d.ID, "err", err)
	}
	s.mailAccount(ctx, d, templates.AccountDeletionScheduled, s.o.Identity.WorkspaceLink(ctx, LoginPath))
	return accountView(d), nil
}

// applyWorkspace carries out the person's decision for w at request time
// (in the request's platform transaction): a hand-over makes the new
// owner now; a deletion records a company deletion request that runs with
// the account. Each workspace's audit log records the request.
func (s *Service) applyWorkspace(ctx context.Context, q *db.Queries, p *principal.Principal, u db.User, d db.AccountDeletion, w *storedWorkspace) error {
	if err := q.SetTenantLocal(ctx, w.TenantID.String()); err != nil {
		return err
	}
	changes := map[string]any{"deletion_id": d.ID, "action": w.Action, "scheduled_for": d.ScheduledFor}
	switch w.Action {
	case ActionTransfer:
		n, err := q.MakeWorkspaceOwner(ctx, db.MakeWorkspaceOwnerParams{TenantID: w.TenantID, UserID: *w.NewOwnerID})
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.Conflict("MEMBER_UNAVAILABLE", "The new owner of "+w.Name+" is no longer an active member.")
		}
		changes["new_owner_id"] = *w.NewOwnerID
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "user.owner_transferred", EntityType: "user", EntityID: w.NewOwnerID,
			Actor: p, Changes: map[string]any{"from_user_id": p.ID, "reason": "account_deletion"}}); err != nil {
			return err
		}
	case ActionDelete:
		raw, _ := json.Marshal(accountDeclarations(s.graceDays()))
		now := s.now()
		r, err := q.InsertDataRequest(ctx, db.InsertDataRequestParams{Kind: KindDelete, Status: StatusCoolingOff, RequestedBy: &p.ID,
			RequesterEmail: u.Email, RequesterName: clip(u.Name, 200), RequesterLocale: templates.Locale(u.Locale), Declarations: raw,
			DeclarationVersion: accountDeclarationVersion, DeclaredIp: d.RequestedIp, DeclaredUserAgent: d.RequestedUserAgent,
			AutoApproved: true, DueAt: now.Add(LegalDeadline), RunAfter: &d.ScheduledFor, DecidedAt: &now,
			Note: "Deleted with the owner's account.", AccountDeletionID: &d.ID})
		if err != nil {
			return err
		}
		w.DataRequestID = &r.ID
		changes["data_request_id"] = r.ID
		if err := event(ctx, q, r, "requested", "customer", p, "", map[string]any{"account_deletion_id": d.ID}); err != nil {
			return err
		}
		if err := event(ctx, q, r, "auto_approved", "system", nil, "Deleted with the owner's account.", nil); err != nil {
			return err
		}
	}
	return audit.RecordInTenant(ctx, q, audit.Entry{Action: "account_deletion.requested", EntityType: "user", EntityID: &p.ID,
		Actor: p, Changes: changes})
}

// accountDeclarations are the statements stored with a workspace deleted
// with its owner's account (the person accepted them by confirming).
func accountDeclarations(days int) []storedDeclaration {
	return []storedDeclaration{
		{Key: "account_deletion",
			TR: fmt.Sprintf("Bu çalışma alanının hesabımla birlikte, %d günlük bekleme süresinin sonunda silineceğini; bu süre içinde yeniden giriş yaparsam silmenin iptal edileceğini anlıyorum.", days),
			EN: fmt.Sprintf("I understand that this workspace is deleted with my account at the end of the %d-day grace period, and that signing in again before then cancels the deletion.", days)},
		{Key: "invoices_kept",
			TR: "Fatura, proforma ve ödeme kayıtlarının vergi mevzuatı gereği 10 yıl boyunca, kişisel iletişim bilgileri maskelenerek saklanacağını kabul ederim.",
			EN: "I accept that invoices, proformas and payment records are kept for 10 years as tax law requires, with personal contact details masked."},
		{Key: "backups",
			TR: fmt.Sprintf("Silinen verilerin yedek döngüsü (%d gün) tamamlanana kadar yedeklerde kalacağını anlıyorum.", BackupRetentionDays),
			EN: fmt.Sprintf("I understand that deleted data stays in backups until the backup rotation (%d days) completes.", BackupRetentionDays)},
	}
}

// CancelAccountDeletionOnSignIn cancels the person's scheduled deletion
// and the workspace deletions made with it (identity's SignedIn hook).
// Best effort: errors are logged, never returned.
func (s *Service) CancelAccountDeletionOnSignIn(ctx context.Context, userID uuid.UUID) {
	if _, err := s.cancelAccount(ctx, userID, "signed_in"); err != nil {
		s.o.Logger.ErrorContext(ctx, "cancel account deletion on sign-in", "user_id", userID, "err", err)
	}
}

// cancelAccount cancels userID's scheduled deletion; false when there was
// none.
func (s *Service) cancelAccount(ctx context.Context, userID uuid.UUID, by string) (bool, error) {
	c := pctx(ctx)
	var d db.AccountDeletion
	err := s.tx(c, func(q *db.Queries) error {
		var err error
		d, err = q.CancelAccountDeletion(c, db.CancelAccountDeletionParams{UserID: userID, CancelledBy: &by})
		if err != nil {
			return err
		}
		reqs, err := q.CancelAccountDeletionRequests(c, &d.ID)
		if err != nil {
			return err
		}
		for _, r := range reqs {
			if err := q.SetTenantLocal(c, r.TenantID.String()); err != nil {
				return err
			}
			if err := event(c, q, r, "cancelled", "customer", nil, "The owner signed in again; the account deletion was cancelled.", nil); err != nil {
				return err
			}
			if err := audit.RecordInTenant(c, q, audit.Entry{Action: "account_deletion.cancelled", EntityType: "user", EntityID: &userID,
				Changes: map[string]any{"deletion_id": d.ID, "cancelled_by": by}}); err != nil {
				return err
			}
		}
		return audit.Record(c, q, audit.Entry{Action: "account_deletion.cancelled", EntityType: "user", EntityID: &userID,
			Actor: &principal.Principal{Kind: principal.KindUser, ID: userID}, Changes: map[string]any{"deletion_id": d.ID, "cancelled_by": by}})
	})
	if noRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	s.mailAccount(ctx, d, templates.AccountDeletionCancelled, s.o.Identity.WorkspaceLink(ctx, ProfilePath))
	return true, nil
}

// mailAccount e-mails the person what happened to their deletion (best
// effort, through the platform sender, to the address of the request).
func (s *Service) mailAccount(ctx context.Context, d db.AccountDeletion, stage, link string) {
	if s.o.Identity == nil || d.Email == nil {
		return
	}
	ctx = context.WithoutCancel(ctx)
	if stage == templates.AccountDeletionScheduled && link == "" {
		link = s.o.Identity.Hosts().SharedURL()
		if link != "" {
			link += LoginPath
		}
	}
	if stage == templates.AccountDeletionCompleted {
		link = ""
	}
	var ws []storedWorkspace
	_ = json.Unmarshal(d.Workspaces, &ws)
	var deleted []string
	for _, w := range ws {
		if w.Action == ActionDelete {
			deleted = append(deleted, w.Name)
		}
	}
	data := templates.AccountDeletionUpdateData{Common: templates.Common{Name: firstName(d.Name)}, Stage: stage, RequestedAt: d.RequestedAt,
		ScheduledFor: d.ScheduledFor, DeletedWorkspaces: strings.Join(deleted, ", "), SignInURL: link}
	if err := s.o.Identity.SendSupportEmail(ctx, *d.Email, d.Locale, templates.AccountDeletionUpdate, data, nil); err != nil {
		s.o.Logger.WarnContext(ctx, "account deletion e-mail", "deletion_id", d.ID, "stage", stage, "err", logger.SafeErr(err))
	}
}

// accountView is d as the API shows it to the person.
func accountView(d db.AccountDeletion) api.AccountDeletion {
	v := api.AccountDeletion{Id: d.ID, Status: api.AccountDeletionStatus(d.Status), Client: api.AccountDeletionClient(d.Client),
		RequestedAt: d.RequestedAt, ScheduledFor: d.ScheduledFor, CancelledAt: d.CancelledAt, CompletedAt: d.CompletedAt,
		Workspaces: workspacesView(d.Workspaces)}
	if d.CancelledBy != nil {
		by := api.AccountDeletionCancelledBy(*d.CancelledBy)
		v.CancelledBy = &by
	}
	return v
}

func workspacesView(raw []byte) []api.AccountDeletionWorkspace {
	var ws []storedWorkspace
	_ = json.Unmarshal(raw, &ws)
	out := make([]api.AccountDeletionWorkspace, len(ws))
	for i, w := range ws {
		out[i] = api.AccountDeletionWorkspace{TenantId: w.TenantID, Name: w.Name, Role: w.Role, Action: api.AccountDeletionAction(w.Action),
			NewOwnerId: w.NewOwnerID, DataRequestId: w.DataRequestID}
	}
	return out
}

// platformAccountView is d as the platform admin panel shows it.
func platformAccountView(d db.AccountDeletion) api.PlatformAccountDeletion {
	v := accountView(d)
	out := api.PlatformAccountDeletion{Id: v.Id, Status: v.Status, Client: api.PlatformAccountDeletionClient(v.Client),
		RequestedAt: v.RequestedAt, ScheduledFor: v.ScheduledFor, CancelledAt: v.CancelledAt, CompletedAt: v.CompletedAt,
		Workspaces: v.Workspaces, UserId: d.UserID, Email: d.Email, Name: d.Name, Reason: d.Reason, Attempts: int(d.Attempts), Error: d.Error}
	if d.CancelledBy != nil {
		by := api.PlatformAccountDeletionCancelledBy(*d.CancelledBy)
		out.CancelledBy = &by
	}
	return out
}

// PlatformAccountDeletions lists the deletions for the platform panel.
func (s *Service) PlatformAccountDeletions(ctx context.Context, status *string) ([]api.PlatformAccountDeletion, error) {
	rows, err := s.q.PlatformListAccountDeletions(pctx(ctx), status)
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformAccountDeletion, len(rows))
	for i, r := range rows {
		out[i] = platformAccountView(r)
	}
	return out, nil
}

// LatestAccountDeletionOf is an account's latest deletion (the platform
// panel's account page), nil when it has none.
func (s *Service) LatestAccountDeletionOf(ctx context.Context, userID uuid.UUID) (*api.AccountDeletion, error) {
	d, err := s.q.LatestAccountDeletion(pctx(ctx), userID)
	if noRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	v := accountView(d)
	return &v, nil
}
