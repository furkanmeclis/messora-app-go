package approvals

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// PolicySubject is who an always-allow policy names: one member or one
// company role.
type PolicySubject struct {
	UserID  *uuid.UUID
	RoleKey string
}

// policyRoles are the roles a policy may name (owners and admins never
// need approval).
var policyRoles = map[string]bool{"manager": true, "agent": true}

func needManage(p *principal.Principal) error {
	if p == nil || !p.Has(PermManage) {
		return apperr.Forbidden("FORBIDDEN", "Always-allow rules need the approvals.manage permission")
	}
	return nil
}

// Policies lists the always-allow policies (of actionType, or all).
func (s *Service) Policies(ctx context.Context, p *principal.Principal, actionType string) ([]db.ApprovalPolicy, error) {
	if err := needManage(p); err != nil {
		return nil, err
	}
	var at *string
	if actionType != "" {
		at = &actionType
	}
	return db.New(s.pool).ListApprovalPolicies(ctx, at)
}

// SetPolicy lets subject take actionType without approval.
func (s *Service) SetPolicy(ctx context.Context, p *principal.Principal, actionType string, subject PolicySubject) (db.ApprovalPolicy, error) {
	if err := needManage(p); err != nil {
		return db.ApprovalPolicy{}, err
	}
	// Editing a template follows the rule of creating one.
	if _, ok := s.action(actionType); !ok || actionType == TypeTemplateUpdate {
		return db.ApprovalPolicy{}, apperr.Validation("action_type", "Unknown action type.")
	}
	params := db.InsertApprovalPolicyParams{ActionType: actionType, CreatedBy: &p.ID}
	switch {
	case subject.UserID != nil && subject.RoleKey == "":
		if _, err := db.New(s.pool).GetUserRole(ctx, *subject.UserID); errors.Is(err, pgx.ErrNoRows) {
			return db.ApprovalPolicy{}, apperr.Validation("user_id", "No such member in this workspace.")
		} else if err != nil {
			return db.ApprovalPolicy{}, err
		}
		params.SubjectType, params.UserID = "user", subject.UserID
	case subject.UserID == nil && policyRoles[subject.RoleKey]:
		role := subject.RoleKey
		params.SubjectType, params.RoleKey = "role", &role
	case subject.UserID == nil && subject.RoleKey != "":
		return db.ApprovalPolicy{}, apperr.Validation("role_key", "Choose the manager or agent role (owners and admins never need approval).")
	default:
		return db.ApprovalPolicy{}, apperr.Validation("subject_type", "Name either a member or a role.")
	}
	var out db.ApprovalPolicy
	err := s.tx(ctx, func(tx pgx.Tx) error {
		q := db.New(tx)
		var err error
		out, err = q.InsertApprovalPolicy(ctx, params)
		var pg *pgconn.PgError
		if errors.As(err, &pg) && pg.Code == "23505" {
			return apperr.Conflict("CONFLICT", "This always-allow rule already exists.")
		}
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "approval_policy.create", EntityType: "approval_policy", EntityID: &out.ID,
			Changes: map[string]any{"action_type": actionType, "subject_type": out.SubjectType}})
	})
	return out, err
}

// RemovePolicy deletes an always-allow policy.
func (s *Service) RemovePolicy(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	if err := needManage(p); err != nil {
		return err
	}
	return s.tx(ctx, func(tx pgx.Tx) error {
		q := db.New(tx)
		pol, err := q.GetApprovalPolicy(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Always-allow rule not found.")
		}
		if err != nil {
			return err
		}
		if _, err := q.DeleteApprovalPolicy(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "approval_policy.delete", EntityType: "approval_policy", EntityID: &id,
			Changes: map[string]any{"action_type": pol.ActionType, "subject_type": pol.SubjectType}})
	})
}
