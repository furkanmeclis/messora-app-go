package departments

import (
	"context"
	"encoding/json"
	"errors"
	"slices"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// PermTemplatesCreate is what a department lead gets while Departments
// mode runs (D28): creating templates through the company's approval.
const PermTemplatesCreate = "templates.create"

// SetMembers makes members the department's member list (owners and
// admins, or a lead of the department keeping a lead).
func (s *Service) SetMembers(ctx context.Context, p *principal.Principal, id uuid.UUID, members []Member) (Department, error) {
	if err := s.Require(ctx); err != nil {
		return Department{}, err
	}
	var out Department
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := q.GetDepartmentForUpdate(ctx, id); errors.Is(err, pgx.ErrNoRows) {
			return notFound()
		} else if err != nil {
			return err
		}
		a, err := actorFor(ctx, q, p, &id)
		if err != nil {
			return err
		}
		if !a.manage && !a.lead {
			return forbidden()
		}
		if err := checkMembers(a, members); err != nil {
			return err
		}
		ids := make([]uuid.UUID, len(members))
		type row struct {
			UserID uuid.UUID `json:"user_id"`
			Role   string    `json:"role"`
		}
		rows := make([]row, len(members))
		for i, m := range members {
			ids[i] = m.UserID
			rows[i] = row(m)
		}
		active, err := q.ListActiveMemberIDs(ctx, ids)
		if err != nil {
			return err
		}
		for _, uid := range ids {
			if !slices.Contains(active, uid) {
				return apperr.Validation("members", "Every member must be an active member of the workspace.")
			}
		}
		raw, err := json.Marshal(rows)
		if err != nil {
			return err
		}
		if err := q.ReplaceDepartmentMembers(ctx, db.ReplaceDepartmentMembersParams{DepartmentID: id, Members: raw}); err != nil {
			return err
		}
		if out, err = s.load(ctx, q, p, id); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "department.members", EntityType: "department", EntityID: &id,
			Changes: map[string]any{"members": len(members)}}); err != nil {
			return err
		}
		return s.emit(ctx, tx, webhooks.TypeDepartmentUpdated, out, []string{"members"})
	})
	return out, err
}

// MemberCandidates lists the active workspace members who can still join
// the department: for owners and admins, and for the department's leads,
// who set its members without managing the workspace's.
func (s *Service) MemberCandidates(ctx context.Context, p *principal.Principal, id uuid.UUID) ([]db.ListDepartmentMemberCandidatesRow, error) {
	if err := s.Require(ctx); err != nil {
		return nil, err
	}
	q := db.New(s.pool)
	if _, err := q.GetDepartment(ctx, id); errors.Is(err, pgx.ErrNoRows) {
		return nil, notFound()
	} else if err != nil {
		return nil, err
	}
	a, err := actorFor(ctx, q, p, &id)
	if err != nil {
		return nil, err
	}
	if !a.manage && !a.lead {
		return nil, forbidden()
	}
	return q.ListDepartmentMemberCandidates(ctx, id)
}

// LeadPermissions is the identity permission extender of the package: a
// lead of an active department gets templates.create while Departments
// mode runs (the template then goes to the company's approval).
func (s *Service) LeadPermissions(ctx context.Context, q *db.Queries, userID uuid.UUID) ([]string, error) {
	lead, err := q.UserIsAnyLead(ctx, userID)
	if err != nil || !lead {
		return nil, err
	}
	mode, err := s.Mode(ctx)
	if err != nil || !mode {
		return nil, err
	}
	return []string{PermTemplatesCreate}, nil
}
