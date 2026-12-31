// Package presence is a member's status (docs/PRESENCE.md): available, busy,
// on a break or offline. It is the core's: the panel and the app show it with
// or without the Departmanlar extension, which adds its own rules through
// OnChange (automatic assignment, the history and its report).
//
// The status follows real use. Whoever uses the panel or the app is not
// offline; a break or busy the member chose stays theirs, also after an
// absence; ten minutes without activity is offline.
package presence

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Member statuses.
const (
	Available = "available"
	Busy      = "busy"
	Break     = "break"
	Offline   = "offline"
)

// OfflineAfter is how long without panel or app activity a member counts as
// offline (current_member_status in the database says the same).
const OfflineAfter = 10 * time.Minute

// Event is presence.updated: on the member's own channel, and on their
// departments' in Departments mode.
type Event struct {
	realtime.Envelope
	UserID uuid.UUID  `json:"user_id"`
	Status string     `json:"status"`
	BackAt *time.Time `json:"back_at"`
}

// Change is a status that was written; Changed: it is another one than before.
type Change struct {
	Event   Event
	Changed bool
}

// Service keeps the members' statuses.
type Service struct {
	pool     *pgxpool.Pool
	log      *slog.Logger
	now      func() time.Time
	onChange []func(ctx context.Context, tx pgx.Tx, q *db.Queries, c Change) error
	// assigns reports whether automatic assignment reads the stored statuses
	// (Departments mode): then whoever is here has one.
	assigns func(ctx context.Context) (bool, error)
}

// New returns the service.
func New(pool *pgxpool.Pool, log *slog.Logger) *Service {
	return &Service{pool: pool, log: log, now: time.Now}
}

// OnChange installs a hook that runs in the transaction of every change.
func (s *Service) OnChange(fn func(ctx context.Context, tx pgx.Tx, q *db.Queries, c Change) error) {
	s.onChange = append(s.onChange, fn)
}

// SetAssigns installs the check whether automatic assignment runs.
func (s *Service) SetAssigns(fn func(ctx context.Context) (bool, error)) { s.assigns = fn }

func valid(s string) bool { return s == Available || s == Busy || s == Break || s == Offline }

func (s *Service) tx(ctx context.Context, fn func(pgx.Tx, *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// Set stores the status a member chose.
func (s *Service) Set(ctx context.Context, userID uuid.UUID, status string, backAt *time.Time) (db.MemberStatus, error) {
	if !valid(status) {
		return db.MemberStatus{}, apperr.Validation("status", "The status is available, busy, break or offline.")
	}
	arg := db.UpsertMemberStatusParams{UserID: userID, Status: status}
	if status == Break || status == Busy {
		arg.BackAt, arg.Chosen, arg.ChosenBackAt = backAt, &status, backAt
	}
	return s.write(ctx, arg)
}

// Away marks a member offline after an absence. What they chose is kept for
// their return.
func (s *Service) Away(ctx context.Context, userID uuid.UUID) error {
	cur, err := db.New(s.pool).GetMemberStatus(ctx, userID)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && cur.Status == Offline) {
		return nil
	}
	if err != nil {
		return err
	}
	_, err = s.write(ctx, db.UpsertMemberStatusParams{UserID: userID, Status: Offline, Auto: true, Chosen: cur.Chosen, ChosenBackAt: cur.ChosenBackAt})
	return err
}

func (s *Service) write(ctx context.Context, arg db.UpsertMemberStatusParams) (out db.MemberStatus, err error) {
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		cur, err := q.GetMemberStatus(ctx, arg.UserID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		c := Change{Changed: errors.Is(err, pgx.ErrNoRows) || cur.Status != arg.Status,
			Event: Event{Envelope: realtime.NewEnvelope(realtime.TypePresenceUpdated), UserID: arg.UserID, Status: arg.Status, BackAt: arg.BackAt}}
		if out, err = q.UpsertMemberStatus(ctx, arg); err != nil {
			return err
		}
		// The member's other tabs and devices.
		if err := realtime.Publish(ctx, tx, realtime.UserChannel(arg.UserID), c.Event); err != nil {
			return err
		}
		for _, fn := range s.onChange {
			if err := fn(ctx, tx, q, c); err != nil {
				return err
			}
		}
		return nil
	})
	return out, err
}

// kept is what a returning member has again: a break or busy they chose,
// unless the time they named for its end has passed.
func kept(m db.MemberStatus, now time.Time) (status string, backAt *time.Time) {
	if m.Chosen == nil || (m.ChosenBackAt != nil && !m.ChosenBackAt.After(now)) {
		return Available, nil
	}
	return *m.Chosen, m.ChosenBackAt
}

// Seen follows a member's use of the panel or the app; before the session's
// own time is renewed, at most once a minute (identity). since is when their
// session began. Whoever comes back is available again, or what they chose.
func (s *Service) Seen(ctx context.Context, userID uuid.UUID, since time.Time) error {
	q := db.New(s.pool)
	cur, err := q.GetMemberStatus(ctx, userID)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		// Nobody assigns by it: current_member_status needs no row.
		if s.assigns == nil {
			return nil
		}
		if ok, err := s.assigns(ctx); err != nil || !ok {
			return err
		}
		_, err := s.write(ctx, db.UpsertMemberStatusParams{UserID: userID, Status: Available, Auto: true})
		return err
	case err != nil:
		return err
	case cur.Status != Offline:
		return nil
	}
	if !cur.Auto && cur.UpdatedAt.After(since) {
		// They chose offline: it lasts until they were away.
		last, err := q.LastMemberActivity(ctx, userID)
		if err != nil {
			return err
		}
		if s.now().Sub(last) < OfflineAfter {
			return nil
		}
	}
	status, back := kept(cur, s.now())
	arg := db.UpsertMemberStatusParams{UserID: userID, Status: status, Auto: status == Available, BackAt: back}
	if status != Available {
		arg.Chosen, arg.ChosenBackAt = &status, back
	}
	_, err = s.write(ctx, arg)
	return err
}

// Current is a member's status now, as others see it.
func (s *Service) Current(ctx context.Context, userID uuid.UUID) (string, error) {
	return db.New(s.pool).CurrentMemberStatus(ctx, userID)
}

func member(p *principal.Principal) error {
	if p == nil || p.Kind != principal.KindUser || p.Support != nil {
		return apperr.Forbidden("FORBIDDEN", "Only a member has a status.")
	}
	return nil
}

// Mine is the caller's status. They are here, so without a choice of their
// own they are available.
func (s *Service) Mine(ctx context.Context, p *principal.Principal) (db.MemberStatus, error) {
	if err := member(p); err != nil {
		return db.MemberStatus{}, err
	}
	st, err := db.New(s.pool).GetMemberStatus(ctx, p.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.MemberStatus{UserID: p.ID, Status: Available, Auto: true, UpdatedAt: s.now()}, nil
	}
	if err == nil && st.Status == Offline && st.Auto {
		st.Status, st.BackAt = kept(st, s.now())
		st.Auto = st.Status == Available
	}
	return st, err
}

// SetMine sets the caller's own status.
func (s *Service) SetMine(ctx context.Context, p *principal.Principal, status string, backAt *time.Time) (db.MemberStatus, error) {
	if err := member(p); err != nil {
		return db.MemberStatus{}, err
	}
	if backAt != nil && !backAt.After(s.now()) {
		return db.MemberStatus{}, apperr.Validation("back_at", "The return time is in the future.")
	}
	return s.Set(ctx, p.ID, status, backAt)
}
