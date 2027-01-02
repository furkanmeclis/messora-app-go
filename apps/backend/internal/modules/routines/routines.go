// Package routines is the work Ora does by itself (docs/ASSISTANT.md "Ora's
// own work"): the summary of the night, suggestions for the AI profiles, and
// jobs a member described. A member has none until they add one, and each
// runs with what that member may do at that moment: a role that changed or a
// member who left stops it.
//
// Nothing here changes a customer's or the workspace's data. A job prepares:
// what it would change waits for the member's approval in the chat, and a
// suggestion is applied by a person.
package routines

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Kinds of a routine.
const (
	Summary     = "summary"
	Suggestions = "suggestions"
	TaskKind    = "task"
)

// Kinds are all of them, in the order they are shown.
var Kinds = []string{Summary, Suggestions, TaskKind}

// States of a routine.
const (
	Active  = "active"
	Paused  = "paused"
	Stopped = "stopped"
)

const (
	maxTasks        = 10
	maxTitle        = 120
	maxInstructions = 2000
	shownRuns       = 30
)

// Permissions behind the kinds: the figures and the instructions of the AI
// profiles are the company's, so both ask for somebody who sees every
// conversation (owners, admins and managers).
const (
	permReadAll = "conversations.read_all"
	permAIRead  = "ai.read"
	permAI      = "ai.manage"
)

// Allowed reports whether p may have a routine of a kind.
func Allowed(p *principal.Principal, kind string) bool {
	switch kind {
	case Summary:
		return p.Has(permReadAll) && p.Has(permAIRead)
	case Suggestions:
		return p.Has(permReadAll) && p.Has(permAI)
	}
	return kind == TaskKind
}

// Model is the AI service as the routines use it (ai.Service).
type Model interface {
	Assist(ctx context.Context, req ai.Request, onText func(string)) (ai.Result, error)
	AssistantReady(ctx context.Context) (string, error)
	EstimateCredits(ctx context.Context, input, output int64) (*int64, error)
}

// Task is a job of a member, for the assistant.
type Task struct {
	// Thread is the chat it writes into; nil: a new one, named Title.
	Thread              *uuid.UUID
	Title, Instructions string
	// Started is told the chat before the work begins.
	Started func(ctx context.Context, thread uuid.UUID) error
}

// TaskResult is how it went.
type TaskResult struct {
	// Code says why it failed or what cut it short ("": nothing).
	Code   string
	Failed bool
	// Waits: a change it prepared waits for the member's approval.
	Waits   bool
	Credits int64
}

// Runner does a member's job (assistant.Service).
type Runner interface {
	RunTask(ctx context.Context, p *principal.Principal, t Task) (TaskResult, error)
}

// Options configures the service.
type Options struct {
	Pool  *pgxpool.Pool
	Model Model
	// Member is a member as their role is now (identity.MemberPrincipal).
	Member func(ctx context.Context, id uuid.UUID) (*principal.Principal, error)
	// Zone is a member's time zone, else the workspace's.
	Zone  func(ctx context.Context, id uuid.UUID) string
	Plans entitlements.Provider
	// ReadOnly reports whether the workspace's subscription has ended.
	ReadOnly func(ctx context.Context) bool
	Logger   *slog.Logger
}

// Service keeps the routines and runs them.
type Service struct {
	o      Options
	q      *db.Queries
	runner Runner
	now    func() time.Time
}

// New returns the service.
func New(o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{o: o, q: db.New(o.Pool), now: time.Now}
}

// SetRunner installs the assistant that does the members' jobs.
func (s *Service) SetRunner(r Runner) { s.runner = r }

// SetAI replaces the AI service (tests).
func (s *Service) SetAI(m Model) { s.o.Model = m }

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

func (s *Service) tx(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	tx, err := s.o.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, s.q.WithTx(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func member(p *principal.Principal) error {
	if p == nil || p.Kind != principal.KindUser || p.Platform || p.Support != nil {
		return apperr.Forbidden("FORBIDDEN", "Only a member of the workspace has routines")
	}
	return nil
}

var (
	errNotFound   = apperr.NotFound("Routine not found")
	errNotAllowed = apperr.Forbidden("ROUTINE_NOT_ALLOWED", "Your role does not allow this")
)

// Input is a routine as a member describes it; nil fields are left out.
type Input struct {
	Kind                string
	Title, Instructions *string
	Days                *int64
	Minute              *int
	Timezone            *string
	Active              *bool
}

// Routine is a routine with its last run.
type Routine struct {
	db.AssistantRoutine
	Last *db.AssistantRoutineRun
}

func scheduleOf(r db.AssistantRoutine) Schedule {
	loc, err := time.LoadLocation(r.Timezone)
	if err != nil {
		loc = time.UTC
	}
	return Schedule{Days: r.Days, Minute: int(r.AtMinute), Location: loc}
}

// merge is r with what in changes, checked.
func merge(r db.AssistantRoutine, in Input) (db.AssistantRoutine, error) {
	if in.Title != nil {
		r.Title = strings.Join(strings.Fields(*in.Title), " ")
	}
	if in.Instructions != nil {
		r.Instructions = strings.TrimSpace(*in.Instructions)
	}
	if in.Days != nil {
		r.Days = *in.Days
	}
	if in.Minute != nil {
		r.AtMinute = int64(*in.Minute)
	}
	if in.Timezone != nil {
		r.Timezone = *in.Timezone
	}
	if r.Kind != TaskKind {
		r.Title, r.Instructions = "", ""
	} else {
		if n := utf8.RuneCountInString(r.Instructions); n == 0 || n > maxInstructions {
			return r, apperr.Validation("instructions", fmt.Sprintf("Say what to do, in at most %d characters.", maxInstructions))
		}
		if r.Title == "" {
			r.Title = strings.Join(strings.Fields(r.Instructions), " ")
			if x := []rune(r.Title); len(x) > 60 {
				r.Title = strings.TrimSpace(string(x[:59])) + "…"
			}
		}
		if utf8.RuneCountInString(r.Title) > maxTitle {
			return r, apperr.Validation("title", fmt.Sprintf("The name has at most %d characters.", maxTitle))
		}
	}
	if r.Days < 1 || r.Days > 127 {
		return r, apperr.Validation("days", "Choose at least one day.")
	}
	if in.Minute != nil && (*in.Minute < 0 || *in.Minute > 1439) {
		return r, apperr.Validation("time", "Give the time as HH:MM.")
	}
	// "Local" is the server's own time zone, which nobody means.
	if _, err := time.LoadLocation(r.Timezone); err != nil || r.Timezone == "" || r.Timezone == "Local" {
		return r, apperr.Validation("timezone", "Unknown time zone.")
	}
	return r, nil
}

// Zone is the time zone a new routine of p gets.
func (s *Service) Zone(ctx context.Context, p *principal.Principal) string {
	if s.o.Zone != nil {
		z := s.o.Zone(ctx, p.ID)
		if _, err := time.LoadLocation(z); err == nil && z != "" {
			return z
		}
	}
	return "UTC"
}

// check is a new routine as it would be stored.
func (s *Service) check(ctx context.Context, q *db.Queries, p *principal.Principal, in Input) (db.AssistantRoutine, error) {
	var r db.AssistantRoutine
	if err := member(p); err != nil {
		return r, err
	}
	if !slices.Contains(Kinds, in.Kind) {
		return r, apperr.Validation("kind", "Unknown kind.")
	}
	if !Allowed(p, in.Kind) {
		return r, errNotAllowed
	}
	if in.Timezone == nil || *in.Timezone == "" {
		z := s.Zone(ctx, p)
		in.Timezone = &z
	}
	r, err := merge(db.AssistantRoutine{UserID: p.ID, Kind: in.Kind}, in)
	if err != nil {
		return r, err
	}
	have, err := q.ListRoutines(ctx, p.ID)
	if err != nil {
		return r, err
	}
	tasks := 0
	for _, h := range have {
		switch {
		case h.Kind != TaskKind && h.Kind == in.Kind:
			return r, apperr.Conflict("ROUTINE_EXISTS", "You have this already: change it instead of adding another.")
		case h.Kind == TaskKind:
			tasks++
		}
	}
	if in.Kind == TaskKind && tasks >= maxTasks {
		return r, apperr.Conflict("ROUTINES_FULL", "You have ten jobs already. Delete one first.")
	}
	return r, nil
}

// Check says whether a routine could be added now, before the member
// approves it, and about how many millicredits it uses (nil: not known).
func (s *Service) Check(ctx context.Context, p *principal.Principal, in Input) (perRun, perMonth *float64, err error) {
	r, err := s.check(ctx, s.q, p, in)
	if err != nil {
		return nil, nil, err
	}
	perRun, _, err = s.Estimate(ctx, in.Kind)
	if err == nil && perRun != nil {
		m := *perRun * scheduleOf(r).PerMonth()
		perMonth = &m
	}
	return perRun, perMonth, err
}

// Create adds a routine of p.
func (s *Service) Create(ctx context.Context, p *principal.Principal, in Input) (Routine, error) {
	var out Routine
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if p != nil {
			if err := q.LockRoutineMember(ctx, p.ID.String()); err != nil {
				return err
			}
		}
		r, err := s.check(ctx, q, p, in)
		if err != nil {
			return err
		}
		out.AssistantRoutine, err = q.InsertRoutine(ctx, db.InsertRoutineParams{UserID: p.ID, Kind: r.Kind, Title: r.Title, Instructions: r.Instructions,
			Days: r.Days, AtMinute: r.AtMinute, Timezone: r.Timezone, NextRunAt: scheduleOf(r).Next(s.now())})
		if err != nil {
			return err
		}
		return record(ctx, q, "create", out.AssistantRoutine)
	})
	return out, err
}

// record audits a change: which kind and when, never what a member had Ora do.
func record(ctx context.Context, q *db.Queries, what string, r db.AssistantRoutine) error {
	return audit.Record(ctx, q, audit.Entry{Action: "assistant_routine." + what, EntityType: "assistant_routine", EntityID: &r.ID,
		Changes: map[string]any{"kind": r.Kind, "status": r.Status, "days": r.Days, "time": clock(int(r.AtMinute)), "timezone": r.Timezone}})
}

func clock(minute int) string { return fmt.Sprintf("%02d:%02d", minute/60, minute%60) }

// List returns p's routines with their last runs.
func (s *Service) List(ctx context.Context, p *principal.Principal) ([]Routine, error) {
	if err := member(p); err != nil {
		return nil, err
	}
	rows, err := s.q.ListRoutines(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	runs, err := s.q.LastRoutineRuns(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	out := make([]Routine, len(rows))
	for i, r := range rows {
		out[i].AssistantRoutine = r
		if at := slices.IndexFunc(runs, func(x db.AssistantRoutineRun) bool { return x.RoutineID == r.ID }); at >= 0 {
			out[i].Last = &runs[at]
		}
	}
	return out, nil
}

// Get returns one routine of p.
func (s *Service) Get(ctx context.Context, p *principal.Principal, id uuid.UUID) (Routine, error) {
	rows, err := s.List(ctx, p)
	if err != nil {
		return Routine{}, err
	}
	if i := slices.IndexFunc(rows, func(r Routine) bool { return r.ID == id }); i >= 0 {
		return rows[i], nil
	}
	return Routine{}, errNotFound
}

// Update changes a routine of p. A new time counts from now on; what passed
// while it was paused is not made up for.
func (s *Service) Update(ctx context.Context, p *principal.Principal, id uuid.UUID, in Input) (Routine, error) {
	if err := member(p); err != nil {
		return Routine{}, err
	}
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		old, err := q.LockRoutine(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && old.UserID != p.ID) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		r, err := merge(old, in)
		if err != nil {
			return err
		}
		if in.Active != nil {
			switch {
			case !*in.Active:
				r.Status = Paused
			case !Allowed(p, r.Kind):
				return errNotAllowed
			default:
				r.Status = Active
			}
		}
		if r.Days != old.Days || r.AtMinute != old.AtMinute || r.Timezone != old.Timezone || (r.Status == Active && old.Status != Active) {
			r.NextRunAt = scheduleOf(r).Next(s.now())
		}
		if r, err = q.UpdateRoutine(ctx, db.UpdateRoutineParams{ID: id, UserID: p.ID, Title: r.Title, Instructions: r.Instructions, Days: r.Days,
			AtMinute: r.AtMinute, Timezone: r.Timezone, NextRunAt: r.NextRunAt, Status: r.Status}); err != nil {
			return err
		}
		return record(ctx, q, "update", r)
	})
	if err != nil {
		return Routine{}, err
	}
	return s.Get(ctx, p, id)
}

// Delete removes a routine of p with its runs.
func (s *Service) Delete(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	if err := member(p); err != nil {
		return err
	}
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		r, err := q.GetRoutine(ctx, db.GetRoutineParams{ID: id, UserID: p.ID})
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		if _, err := q.DeleteRoutine(ctx, db.DeleteRoutineParams{ID: id, UserID: p.ID}); err != nil {
			return err
		}
		return record(ctx, q, "delete", r)
	})
}

// Run is a run with its routine.
type Run struct {
	db.AssistantRoutineRun
	Kind, Title string
	// Before are the summaries before this one, oldest first, and Answerable
	// the questions of this one p may still answer (GetRun only).
	Before     []Report
	Answerable []uuid.UUID
}

// comparedRuns is how many earlier summaries a summary is shown with.
const comparedRuns = 6

// Runs returns the last runs of a routine of p, newest first.
func (s *Service) Runs(ctx context.Context, p *principal.Principal, id uuid.UUID) ([]Run, error) {
	r, err := s.Get(ctx, p, id)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListRoutineRuns(ctx, db.ListRoutineRunsParams{RoutineID: id, Lim: shownRuns})
	out := make([]Run, len(rows))
	for i, x := range rows {
		out[i] = Run{AssistantRoutineRun: x, Kind: r.Kind, Title: r.Title}
	}
	return out, err
}

// GetRun returns one run of p's routines.
func (s *Service) GetRun(ctx context.Context, p *principal.Principal, id uuid.UUID) (Run, error) {
	if err := member(p); err != nil {
		return Run{}, err
	}
	r, err := s.q.GetRoutineRun(ctx, db.GetRoutineRunParams{ID: id, UserID: p.ID})
	if errors.Is(err, pgx.ErrNoRows) {
		return Run{}, apperr.NotFound("Run not found")
	}
	if err != nil {
		return Run{}, err
	}
	out := Run{AssistantRoutineRun: r.AssistantRoutineRun, Kind: r.AssistantRoutine.Kind, Title: r.AssistantRoutine.Title}
	var rep Report
	if out.Kind != Summary || len(out.Result) == 0 || json.Unmarshal(out.Result, &rep) != nil {
		return out, nil
	}
	rows, err := s.q.RoutineSummariesBefore(ctx, db.RoutineSummariesBeforeParams{RoutineID: out.RoutineID, DueAt: out.DueAt, Lim: comparedRuns})
	if err != nil {
		return Run{}, err
	}
	for _, raw := range slices.Backward(rows) {
		var b Report
		if json.Unmarshal(raw, &b) == nil {
			out.Before = append(out.Before, b)
		}
	}
	var ids []uuid.UUID
	for _, q := range rep.Questions {
		if q.ID != nil {
			ids = append(ids, *q.ID)
		}
	}
	if len(ids) > 0 && (p.Has("knowledge.manage") || p.Has("knowledge.answer")) {
		out.Answerable, err = s.q.AnswerableQuestions(ctx, ids)
	}
	return out, err
}

// RunNow starts one more run, beside the routine's times.
func (s *Service) RunNow(ctx context.Context, p *principal.Principal, id uuid.UUID) (Run, error) {
	if err := member(p); err != nil {
		return Run{}, err
	}
	var out Run
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		r, err := q.LockRoutine(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && r.UserID != p.ID) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		if !Allowed(p, r.Kind) {
			return errNotAllowed
		}
		busy, err := q.HasOpenRoutineRun(ctx, id)
		if err != nil {
			return err
		}
		if busy {
			return apperr.Conflict("ROUTINE_RUNNING", "This is running already.")
		}
		runs, err := q.InsertRoutineRun(ctx, db.InsertRoutineRunParams{RoutineID: id, DueAt: s.now(), Status: Queued})
		if err != nil {
			return err
		}
		if len(runs) == 0 {
			return apperr.Conflict("ROUTINE_RUNNING", "This is running already.")
		}
		out = Run{AssistantRoutineRun: runs[0], Kind: r.Kind, Title: r.Title}
		return enqueue(ctx, tx, runs[0].ID)
	})
	return out, err
}

func enqueue(ctx context.Context, tx pgx.Tx, run uuid.UUID) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeRun), RunPayload{RunID: run}, 0)
	return err
}

// usual is the size of a usual run of a kind in tokens, for an estimate
// before there are runs to measure.
var usual = map[string]struct{ in, out int64 }{Summary: {900, 200}, Suggestions: {5000, 700}, TaskKind: {40_000, 1500}}

// Estimate is about how many millicredits a run of a kind uses: measured on
// the workspace's own runs, else from the model's price (nil: not known).
func (s *Service) Estimate(ctx context.Context, kind string) (credits *float64, measured bool, err error) {
	size, ok := usual[kind]
	if !ok {
		return nil, false, apperr.Validation("kind", "Unknown kind.")
	}
	row, err := s.q.RoutineRunCredits(ctx, kind)
	if err != nil {
		return nil, false, err
	}
	if row.Runs >= 3 {
		return &row.Credits, true, nil
	}
	n, err := s.o.Model.EstimateCredits(ctx, size.in, size.out)
	if err != nil || n == nil {
		return nil, false, err
	}
	c := float64(*n)
	return &c, false, nil
}
