package sla

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Clock kinds and states.
const (
	FirstResponse = "first_response"
	NextResponse  = "next_response"
	Resolution    = "resolution"

	Running  = "running"
	Paused   = "paused"
	Met      = "met"
	Breached = "breached"
	Stopped  = "stopped"
)

// Service runs the SLA clocks. Every hook is a no-op unless the
// departments-sla extension is active.
type Service struct {
	pool   *pgxpool.Pool
	q      *db.Queries
	log    *slog.Logger
	active func(ctx context.Context) (bool, error)
	zone   func(ctx context.Context) string
	now    func() time.Time
	// inboxWarns reports whether the inbox itself warns about the closing
	// window of customers who wait (SetInboxWarnings).
	inboxWarns func(ctx context.Context) (bool, error)
}

// SetInboxWarnings installs whether the inbox warns before the window of a
// customer who waits closes: then only the others are left to the tick.
func (s *Service) SetInboxWarnings(fn func(ctx context.Context) (bool, error)) { s.inboxWarns = fn }

// New returns the service; active reports whether departments-sla is
// active, zone is the workspace time zone (IANA name).
func New(pool *pgxpool.Pool, active func(ctx context.Context) (bool, error), zone func(ctx context.Context) string, log *slog.Logger) *Service {
	return &Service{pool: pool, q: db.New(pool), log: log, active: active, zone: zone, now: time.Now}
}

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

// Active reports whether response and resolution targets apply.
func (s *Service) Active(ctx context.Context) (bool, error) { return s.on(ctx) }

func (s *Service) on(ctx context.Context) (bool, error) {
	if s.active == nil {
		return true, nil
	}
	return s.active(ctx)
}

func (s *Service) loc(ctx context.Context) *time.Location {
	name := ""
	if s.zone != nil {
		name = s.zone(ctx)
	}
	if name == "" {
		return time.UTC
	}
	l, err := time.LoadLocation(name)
	if err != nil {
		return time.UTC
	}
	return l
}

// hoursOf are the department's business hours (nil: around the clock,
// also for unreadable or missing hours).
func hoursOf(ctx context.Context, q *db.Queries, department uuid.UUID) *Hours {
	d, err := q.GetDepartment(ctx, department)
	if err != nil || len(d.BusinessHours) == 0 {
		return nil
	}
	h, err := ParseHours(d.BusinessHours)
	if err != nil {
		return nil
	}
	return h
}

func event(ctx context.Context, q *db.Queries, clock uuid.UUID, kind string, at time.Time, data map[string]any) error {
	if data == nil {
		data = map[string]any{}
	}
	raw, err := json.Marshal(data)
	if err != nil {
		return err
	}
	return q.InsertSLAEvent(ctx, db.InsertSLAEventParams{ClockID: clock, Kind: kind, At: at, Data: raw})
}

// remaining is the business time a clock still has.
func remaining(k db.SlaClock) time.Duration {
	return time.Duration(k.TargetMinutes)*time.Minute - time.Duration(k.BusinessElapsedSeconds)*time.Second
}

func save(ctx context.Context, q *db.Queries, k db.SlaClock) (db.SlaClock, error) {
	return q.SaveSLAClock(ctx, db.SaveSLAClockParams{ID: k.ID, State: k.State, BusinessElapsedSeconds: k.BusinessElapsedSeconds,
		RunningSince: k.RunningSince, DueAt: k.DueAt, WarnedAssigneeAt: k.WarnedAssigneeAt, WarnedLeadAt: k.WarnedLeadAt,
		MetAt: k.MetAt, BreachedAt: k.BreachedAt})
}

// start opens a clock of target minutes at at.
func (s *Service) start(ctx context.Context, q *db.Queries, subjectKind string, subject uuid.UUID, kind string, department uuid.UUID,
	target *int32, warn int32, at time.Time) error {
	if target == nil {
		return nil
	}
	due := hoursOf(ctx, q, department).Add(at, time.Duration(*target)*time.Minute, s.loc(ctx))
	k, err := q.InsertSLAClock(ctx, db.InsertSLAClockParams{SubjectKind: subjectKind, SubjectID: subject, Kind: kind, DepartmentID: department,
		TargetMinutes: *target, WarnBeforeMinutes: warn, StartedAt: at, DueAt: &due})
	if err != nil {
		return err
	}
	return event(ctx, q, k.ID, "started", at, map[string]any{"target_minutes": *target, "due_at": due})
}

// pause stops a running clock's time at at.
func (s *Service) pause(ctx context.Context, q *db.Queries, k db.SlaClock, at time.Time) error {
	if k.State != Running || k.RunningSince == nil {
		return nil
	}
	if at.After(*k.RunningSince) {
		k.BusinessElapsedSeconds += int64(hoursOf(ctx, q, k.DepartmentID).Elapsed(*k.RunningSince, at, s.loc(ctx)) / time.Second)
	}
	k.State, k.RunningSince, k.DueAt = Paused, nil, nil
	if _, err := save(ctx, q, k); err != nil {
		return err
	}
	return event(ctx, q, k.ID, "paused", at, nil)
}

// resume runs a paused clock again from at.
func (s *Service) resume(ctx context.Context, q *db.Queries, k db.SlaClock, at time.Time) error {
	if k.State != Paused {
		return nil
	}
	due := hoursOf(ctx, q, k.DepartmentID).Add(at, max(remaining(k), 0), s.loc(ctx))
	k.State, k.RunningSince, k.DueAt = Running, &at, &due
	if _, err := save(ctx, q, k); err != nil {
		return err
	}
	return event(ctx, q, k.ID, "resumed", at, map[string]any{"due_at": due})
}

// finish ends a clock: met (a breached clock keeps its breach and only
// records the answer) or stopped.
func finish(ctx context.Context, q *db.Queries, k db.SlaClock, state string, at time.Time) error {
	switch k.State {
	case Running, Paused:
		k.State, k.RunningSince, k.DueAt = state, nil, nil
		if state == Met {
			k.MetAt = &at
		}
	case Breached:
		if state != Met || k.MetAt != nil {
			return nil
		}
		k.MetAt = &at
	default:
		return nil
	}
	if _, err := save(ctx, q, k); err != nil {
		return err
	}
	return event(ctx, q, k.ID, state, at, nil)
}

func isResponse(k db.SlaClock) bool { return k.Kind == FirstResponse || k.Kind == NextResponse }

// OnInbound is messaging's inbound hook: a customer message in a
// conversation of a department starts its first-response clock, or a
// next-response clock when none runs. A conversation the message reopened
// stops its paused response clocks and starts a fresh next-response clock
// from now, so a reopen is never breached at once.
func (s *Service) OnInbound(ctx context.Context, _ pgx.Tx, q *db.Queries, c db.Conversation, m db.Message) error {
	if on, err := s.on(ctx); err != nil || !on {
		return err
	}
	// Routing may have placed the conversation in this transaction.
	c, err := q.GetConversation(ctx, c.ID)
	if err != nil || c.DepartmentID == nil {
		return err
	}
	clocks, err := q.ClocksOf(ctx, db.ClocksOfParams{SubjectKind: "conversation", SubjectID: c.ID})
	if err != nil {
		return err
	}
	// The customer waits from their message (a message held for routing
	// counts from when it arrived).
	at := s.now()
	if !m.CreatedAt.IsZero() && m.CreatedAt.Before(at) {
		at = m.CreatedAt
	}
	hadFirst := false
	for _, k := range clocks {
		if !isResponse(k) {
			continue
		}
		hadFirst = hadFirst || k.Kind == FirstResponse
		switch k.State {
		case Running:
			return nil
		case Paused:
			if err := finish(ctx, q, k, Stopped, at); err != nil {
				return err
			}
		}
	}
	p, err := q.SLAPolicyFor(ctx, db.SLAPolicyForParams{DepartmentID: *c.DepartmentID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if !hadFirst {
		return s.start(ctx, q, "conversation", c.ID, FirstResponse, *c.DepartmentID, p.FirstResponseMinutes, p.WarnBeforeMinutes, at)
	}
	return s.start(ctx, q, "conversation", c.ID, NextResponse, *c.DepartmentID, p.NextResponseMinutes, p.WarnBeforeMinutes, at)
}

// OnReopened is messaging's reopen hook: the conversation's running
// clocks stop counting at the moment it was closed (the minute tick may not
// have paused them yet), so the time it stayed closed is never counted.
func (s *Service) OnReopened(ctx context.Context, _ pgx.Tx, q *db.Queries, c db.Conversation, closedAt *time.Time) error {
	if on, err := s.on(ctx); err != nil || !on {
		return err
	}
	clocks, err := q.ClocksOf(ctx, db.ClocksOfParams{SubjectKind: "conversation", SubjectID: c.ID})
	if err != nil {
		return err
	}
	at := s.now()
	if closedAt != nil && closedAt.Before(at) {
		at = *closedAt
	}
	for _, k := range clocks {
		if err := s.pause(ctx, q, k, at); err != nil {
			return err
		}
	}
	return nil
}

// OnOutbound is messaging's outbound hook: a reply written by a member, an
// API key or the AI meets the conversation's running response clock.
// Automations, campaigns, reactions and internal notes (never messages) do
// not.
func (s *Service) OnOutbound(ctx context.Context, _ pgx.Tx, q *db.Queries, c db.Conversation, m db.Message) error {
	if m.SentBy == nil || (*m.SentBy != "user" && *m.SentBy != "api_key" && *m.SentBy != "ai") || m.Type == "reaction" {
		return nil
	}
	if on, err := s.on(ctx); err != nil || !on {
		return err
	}
	clocks, err := q.ClocksOf(ctx, db.ClocksOfParams{SubjectKind: "conversation", SubjectID: c.ID})
	if err != nil {
		return err
	}
	at := s.now()
	for _, k := range clocks {
		if isResponse(k) && (k.State == Running || k.State == Paused || (k.State == Breached && k.MetAt == nil)) {
			if err := finish(ctx, q, k, Met, at); err != nil {
				return err
			}
		}
	}
	return nil
}

// OnNoReply is the inbox's hook for "no reply needed": the conversation's
// response clocks end (a target that was missed stays missed). Taken back,
// the customer waits since when they did: a missed clock goes on, otherwise
// a new one starts from then.
func (s *Service) OnNoReply(ctx context.Context, q *db.Queries, c db.Conversation, needed bool) error {
	if on, err := s.on(ctx); err != nil || !on {
		return err
	}
	clocks, err := q.ClocksOf(ctx, db.ClocksOfParams{SubjectKind: "conversation", SubjectID: c.ID})
	if err != nil {
		return err
	}
	at := s.now()
	if !needed {
		for _, k := range clocks {
			state := Stopped
			if k.State == Breached {
				state = Met
			}
			if isResponse(k) {
				if err := finish(ctx, q, k, state, at); err != nil {
					return err
				}
			}
		}
		return nil
	}
	if c.DepartmentID == nil || c.WaitingSince == nil {
		return nil
	}
	kind := NextResponse
	for _, k := range slices.Backward(clocks) {
		if !isResponse(k) {
			continue
		}
		if k.State == Breached && k.MetAt != nil && !k.StartedAt.Before(*c.WaitingSince) {
			k.MetAt = nil
			_, err := save(ctx, q, k)
			return err
		}
		if k.State == Stopped {
			kind = k.Kind
		}
		break
	}
	p, err := q.SLAPolicyFor(ctx, db.SLAPolicyForParams{DepartmentID: *c.DepartmentID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	target := p.NextResponseMinutes
	if kind == FirstResponse {
		target = p.FirstResponseMinutes
	}
	return s.start(ctx, q, "conversation", c.ID, kind, *c.DepartmentID, target, p.WarnBeforeMinutes, *c.WaitingSince)
}

// OnTransfer is the departments transfer hook: the first-response clock
// keeps running with its target; a next-response clock stops and a new
// one starts from now with the new department's target.
func (s *Service) OnTransfer(ctx context.Context, _ pgx.Tx, q *db.Queries, c db.Conversation, to uuid.UUID) error {
	if on, err := s.on(ctx); err != nil || !on {
		return err
	}
	clocks, err := q.ClocksOf(ctx, db.ClocksOfParams{SubjectKind: "conversation", SubjectID: c.ID})
	if err != nil {
		return err
	}
	at := s.now()
	restart := false
	for _, k := range clocks {
		if k.Kind == NextResponse && (k.State == Running || k.State == Paused) {
			if err := finish(ctx, q, k, Stopped, at); err != nil {
				return err
			}
			restart = true
		}
	}
	if !restart {
		return nil
	}
	p, err := q.SLAPolicyFor(ctx, db.SLAPolicyForParams{DepartmentID: to})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	return s.start(ctx, q, "conversation", c.ID, NextResponse, to, p.NextResponseMinutes, p.WarnBeforeMinutes, at)
}

// OnTicket is the tickets hook: a new ticket in a department starts its
// resolution clock (the policy of its priority); waiting for the customer
// pauses it, resolving or closing ends it (met), and opening a finished
// ticket again starts a fresh one.
func (s *Service) OnTicket(ctx context.Context, _ pgx.Tx, q *db.Queries, _ *principal.Principal, before *db.Ticket, t db.Ticket) error {
	if on, err := s.on(ctx); err != nil || !on {
		return err
	}
	at := s.now()
	startNew := func() error {
		if t.DepartmentID == nil {
			return nil
		}
		prio := t.Priority
		p, err := q.SLAPolicyFor(ctx, db.SLAPolicyForParams{DepartmentID: *t.DepartmentID, TicketPriority: &prio})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		return s.start(ctx, q, "ticket", t.ID, Resolution, *t.DepartmentID, p.ResolutionMinutes, p.WarnBeforeMinutes, at)
	}
	if before == nil {
		return startNew()
	}
	if before.Status == t.Status {
		return nil
	}
	clocks, err := q.ClocksOf(ctx, db.ClocksOfParams{SubjectKind: "ticket", SubjectID: t.ID})
	if err != nil {
		return err
	}
	var live *db.SlaClock
	for i := range clocks {
		if k := clocks[i]; k.Kind == Resolution && (k.State == Running || k.State == Paused || (k.State == Breached && k.MetAt == nil)) {
			live = &clocks[i]
		}
	}
	switch t.Status {
	case "waiting_customer":
		if live != nil {
			return s.pause(ctx, q, *live, at)
		}
	case "resolved", "closed":
		if live != nil {
			return finish(ctx, q, *live, Met, at)
		}
	default:
		if live == nil {
			return startNew()
		}
		return s.resume(ctx, q, *live, at)
	}
	return nil
}

// Clocks are a subject's clocks, oldest first.
func (s *Service) Clocks(ctx context.Context, kind string, id uuid.UUID) ([]db.SlaClock, error) {
	return s.q.ClocksOf(ctx, db.ClocksOfParams{SubjectKind: kind, SubjectID: id})
}
