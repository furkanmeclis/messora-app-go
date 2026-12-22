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
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Member statuses (D11).
const (
	StatusAvailable = "available"
	StatusBusy      = "busy"
	StatusBreak     = "break"
	StatusOffline   = "offline"
)

// OfflineAfter is how long without panel or app activity marks a present
// member offline.
const OfflineAfter = 10 * time.Minute

// Task types of presence and assignment.
const (
	// TypePresenceSweep marks members without recent activity offline.
	TypePresenceSweep = "departments:presence_sweep"
	// TypeDrain assigns a department's pooled conversations while its
	// members have room (automatic assignment modes).
	TypeDrain = "departments:drain"
)

// PresenceEvent is presence.updated on the member's department channels.
type PresenceEvent struct {
	realtime.Envelope
	UserID uuid.UUID  `json:"user_id"`
	Status string     `json:"status"`
	BackAt *time.Time `json:"back_at"`
}

// DrainPayload is the payload of TypeDrain.
type DrainPayload struct {
	DepartmentID uuid.UUID `json:"department_id"`
}

func validStatus(s string) bool {
	return s == StatusAvailable || s == StatusBusy || s == StatusBreak || s == StatusOffline
}

// SetStatus changes a member's status: the history row of the previous
// status ends and a new one starts, the member's departments hear
// presence.updated, and becoming available lets them drain their pools.
func (s *Service) SetStatus(ctx context.Context, userID uuid.UUID, status string, backAt *time.Time, auto bool) (db.MemberStatus, error) {
	if !validStatus(status) {
		return db.MemberStatus{}, apperr.Validation("status", "The status is available, busy, break or offline.")
	}
	if status != StatusBreak && status != StatusBusy {
		backAt = nil
	}
	var out db.MemberStatus
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		return s.setStatus(ctx, tx, q, userID, status, backAt, auto, &out)
	})
	return out, err
}

func (s *Service) setStatus(ctx context.Context, tx pgx.Tx, q *db.Queries, userID uuid.UUID, status string, backAt *time.Time, auto bool,
	out *db.MemberStatus) error {
	cur, err := q.GetMemberStatus(ctx, userID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	changed := errors.Is(err, pgx.ErrNoRows) || cur.Status != status
	if *out, err = q.UpsertMemberStatus(ctx, db.UpsertMemberStatusParams{UserID: userID, Status: status, BackAt: backAt, Auto: auto}); err != nil {
		return err
	}
	if changed {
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
	ev := PresenceEvent{Envelope: realtime.NewEnvelope(realtime.TypePresenceUpdated), UserID: userID, Status: status, BackAt: backAt}
	for _, d := range depts {
		if err := realtime.Publish(ctx, tx, realtime.DepartmentChannel(d), ev); err != nil {
			return err
		}
		if changed && status == StatusAvailable {
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeDrain), DrainPayload{DepartmentID: d}, 0); err != nil {
				return err
			}
		}
	}
	return nil
}

// MyStatus is the caller's status (offline until they set one).
func (s *Service) MyStatus(ctx context.Context, p *principal.Principal) (db.MemberStatus, error) {
	if err := s.Require(ctx); err != nil {
		return db.MemberStatus{}, err
	}
	if p == nil || p.Kind != principal.KindUser {
		return db.MemberStatus{}, apperr.Forbidden("FORBIDDEN", "Only a member has a status.")
	}
	st, err := db.New(s.pool).GetMemberStatus(ctx, p.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.MemberStatus{UserID: p.ID, Status: StatusOffline, UpdatedAt: s.now()}, nil
	}
	return st, err
}

// SetMyStatus sets the caller's own status.
func (s *Service) SetMyStatus(ctx context.Context, p *principal.Principal, status string, backAt *time.Time) (db.MemberStatus, error) {
	if err := s.Require(ctx); err != nil {
		return db.MemberStatus{}, err
	}
	if p == nil || p.Kind != principal.KindUser {
		return db.MemberStatus{}, apperr.Forbidden("FORBIDDEN", "Only a member has a status.")
	}
	if backAt != nil && !backAt.After(s.now()) {
		return db.MemberStatus{}, apperr.Validation("back_at", "The return time is in the future.")
	}
	return s.SetStatus(ctx, p.ID, status, backAt, false)
}

// PresenceSweep marks offline the present members without panel or app
// activity in OfflineAfter (task TypePresenceSweep, every minute).
func (s *Service) PresenceSweep(ctx context.Context) (int, error) {
	if ok, err := s.gate.Active(ctx, KeyDepartments); err != nil || !ok {
		return 0, err
	}
	ids, err := db.New(s.pool).StaleMemberStatuses(ctx, s.now().Add(-OfflineAfter))
	if err != nil {
		return 0, err
	}
	for _, id := range ids {
		if _, err := s.SetStatus(ctx, id, StatusOffline, nil, true); err != nil {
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

// HandleDrain runs task TypeDrain (the assignment modes fill it in).
func (s *Service) HandleDrain(ctx context.Context, raw []byte) error {
	var p DrainPayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	if s.drain == nil {
		return nil
	}
	return s.drain(ctx, p.DepartmentID)
}
