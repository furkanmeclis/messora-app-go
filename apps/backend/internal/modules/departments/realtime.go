package departments

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Audience is realtime's Departments mode resolver (realtime.SetAudience):
// whether the mode runs, read in the publishing transaction, and who holds
// a read-only grant on c.
func (s *Service) Audience(ctx context.Context, tx outbox.DBTX, c db.Conversation) (bool, []uuid.UUID, error) {
	q := db.New(tx)
	st, err := q.GetDepartmentSettings(ctx)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && st.SetupCompletedAt == nil) {
		return false, nil, nil
	}
	if err != nil {
		return false, nil, err
	}
	ok, err := s.gate.Active(ctx, KeyDepartments)
	if err != nil || !ok {
		return false, nil, err
	}
	if c.DepartmentID == nil {
		return true, nil, nil
	}
	grantees, err := q.ListGrantUserIDs(ctx, c.ID)
	return true, grantees, err
}

// MemberOf is realtime's department channel check: p belongs to
// department id.
func (s *Service) MemberOf(ctx context.Context, p *principal.Principal, id uuid.UUID) (bool, error) {
	if p == nil || p.Kind != principal.KindUser {
		return false, nil
	}
	return db.New(s.pool).IsDepartmentMember(ctx, db.IsDepartmentMemberParams{DepartmentID: id, UserID: p.ID})
}

// InAny reports whether p belongs to an active department.
func (s *Service) InAny(ctx context.Context, p *principal.Principal) (bool, error) {
	if p == nil || p.Kind != principal.KindUser {
		return false, nil
	}
	ids, err := db.New(s.pool).ListUserDepartmentIDs(ctx, p.ID)
	return len(ids) > 0, err
}

// ModeOn is Mode for checks that cannot fail: an error counts as off.
func (s *Service) ModeOn(ctx context.Context) bool {
	ok, err := s.Mode(ctx)
	if err != nil {
		s.log.WarnContext(ctx, "departments mode check", "err", err)
	}
	return ok && err == nil
}
