package departments

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/presence"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// StatusAvailable is the status automatic assignment gives conversations to
// (D11); the statuses are the core's (internal/modules/presence).
const StatusAvailable = presence.Available

// Task types of presence and assignment.
const (
	// TypePresenceSweep marks members without recent activity offline.
	TypePresenceSweep = "departments:presence_sweep"
	// TypeDrain assigns a department's pooled conversations while its
	// members have room (automatic assignment modes).
	TypeDrain = "departments:drain"
)

// DrainPayload is the payload of TypeDrain.
type DrainPayload struct {
	DepartmentID uuid.UUID `json:"department_id"`
}

// UsePresence follows the members' statuses while the extension is active:
// the history row of the previous status ends and a new one starts, the
// member's departments hear presence.updated, and becoming available lets
// them drain their pools.
func (s *Service) UsePresence(p *presence.Service) {
	s.presence = p
	active := func(ctx context.Context) (bool, error) { return s.gate.Active(ctx, KeyDepartments) }
	p.SetAssigns(active)
	p.OnChange(func(ctx context.Context, tx pgx.Tx, q *db.Queries, c presence.Change) error {
		if ok, err := active(ctx); err != nil || !ok {
			return err
		}
		return s.statusChanged(ctx, tx, q, c)
	})
}

func (s *Service) statusChanged(ctx context.Context, tx pgx.Tx, q *db.Queries, c presence.Change) error {
	userID, status := c.Event.UserID, c.Event.Status
	if c.Changed {
		if err := q.CloseMemberStatusHistory(ctx, userID); err != nil {
			return err
		}
		if err := q.OpenMemberStatusHistory(ctx, db.OpenMemberStatusHistoryParams{UserID: userID, Status: status}); err != nil {
			return err
		}
	}
	depts, err := q.ListUserDepartmentIDs(ctx, userID)
	if err != nil {
		return err
	}
	for _, d := range depts {
		if err := realtime.Publish(ctx, tx, realtime.DepartmentChannel(d), c.Event); err != nil {
			return err
		}
		if c.Changed && status == StatusAvailable {
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeDrain), DrainPayload{DepartmentID: d}, 0); err != nil {
				return err
			}
		}
	}
	return nil
}

// PresenceSweep marks offline the present members without panel or app
// activity in presence.OfflineAfter (task TypePresenceSweep, every minute).
func (s *Service) PresenceSweep(ctx context.Context) (int, error) {
	if ok, err := s.gate.Active(ctx, KeyDepartments); err != nil || !ok {
		return 0, err
	}
	ids, err := db.New(s.pool).StaleMemberStatuses(ctx, s.now().Add(-presence.OfflineAfter))
	if err != nil {
		return 0, err
	}
	for _, id := range ids {
		if err := s.presence.Away(ctx, id); err != nil {
			return 0, fmt.Errorf("departments: sweep %s: %w", id, err)
		}
	}
	return len(ids), nil
}

// DepartmentPresence lists a department's members with their status.
func (s *Service) DepartmentPresence(ctx context.Context, p *principal.Principal, id uuid.UUID) ([]db.DepartmentPresenceRow, error) {
	if err := s.Require(ctx); err != nil {
		return nil, err
	}
	q := db.New(s.pool)
	if _, err := q.GetDepartment(ctx, id); errors.Is(err, pgx.ErrNoRows) {
		return nil, apperr.NotFound("Department not found")
	} else if err != nil {
		return nil, err
	}
	if !p.Has(PermRead) && !p.Has(PermManage) {
		member, err := q.IsDepartmentMember(ctx, db.IsDepartmentMemberParams{DepartmentID: id, UserID: p.ID})
		if err != nil {
			return nil, err
		}
		if !member {
			return nil, apperr.NotFound("Department not found")
		}
	}
	return q.DepartmentPresence(ctx, id)
}

// PresenceReport is the seconds per member and status in [from, until):
// managers see everyone, leads the members of their departments.
func (s *Service) PresenceReport(ctx context.Context, p *principal.Principal, from, until time.Time) ([]db.PresenceReportRow, error) {
	if err := s.Require(ctx); err != nil {
		return nil, err
	}
	if !until.After(from) || until.Sub(from) > 93*24*time.Hour {
		return nil, apperr.Validation("to", "The range is up to 93 days and ends after it starts.")
	}
	q := db.New(s.pool)
	ids := []uuid.UUID{}
	if !p.Has(PermManage) {
		if p.Kind != principal.KindUser {
			return nil, apperr.Forbidden("FORBIDDEN", "Only managers and department leads see the presence report.")
		}
		led, err := q.LedDepartmentMemberIDs(ctx, p.ID)
		if err != nil {
			return nil, err
		}
		if len(led) == 0 {
			return nil, apperr.Forbidden("FORBIDDEN", "Only managers and department leads see the presence report.")
		}
		ids = led
	}
	return q.PresenceReport(ctx, db.PresenceReportParams{FromAt: from, UntilAt: until, UserIds: ids})
}

// HandleDrain runs task TypeDrain.
func (s *Service) HandleDrain(ctx context.Context, raw []byte) error {
	var p DrainPayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	return s.drainDepartment(ctx, p.DepartmentID)
}
