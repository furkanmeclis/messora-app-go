package routines

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Task types.
const (
	// TypeTick starts what is due, every minute per workspace.
	TypeTick = "routines:tick"
	// TypeRun does one run.
	TypeRun = "routines:run"
	// TypeRetention removes old runs, once a day.
	TypeRetention = "routines:retention"
)

// RunPayload is the payload of TypeRun.
type RunPayload struct {
	RunID uuid.UUID `json:"run_id"`
}

// States of a run.
const (
	Queued  = "queued"
	Running = "running"
	Done    = "done"
	Nothing = "nothing"
	Missed  = "missed"
	Skipped = "skipped"
	Failed  = "failed"
)

const (
	// Grace is how late a run may start. What was due longer ago (Messora
	// was down) is missed: a morning's summary is of no use in the evening.
	Grace = time.Hour
	// lostAfter is when a run without an end is given up: its process ended.
	lostAfter = 15 * time.Minute
	// maxRun bounds one run.
	maxRun = 6 * time.Minute
	// maxFailures in a row stop a routine: the same error is not tried again
	// and again.
	maxFailures = 3
)

const (
	codeNoAccess   = "NO_ACCESS"
	codeLost       = "LOST"
	codeCreditsLow = "AI_CREDITS_LOW"
)

// outcome is how a run ended.
type outcome struct {
	status, code string
	waits        bool
	result       []byte
	credits      int64
	// noAccess stops the routine: its member may not have it any more.
	noAccess bool
	// params and link of the notification of a run that has something to
	// tell (kind: which).
	kind   notify.Kind
	params map[string]string
	link   string
}

func skipped(code string) outcome { return outcome{status: Skipped, code: code} }

// Tick starts what is due. The moment moves on in the same transaction, and a
// moment has one run (its key), so nothing runs twice, however many ticks
// come at once.
func (s *Service) Tick(ctx context.Context) error {
	now := s.now()
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		due, err := q.LockDueRoutines(ctx, now)
		if err != nil {
			return err
		}
		for _, r := range due {
			if err := q.MoveRoutine(ctx, db.MoveRoutineParams{ID: r.ID, NextRunAt: scheduleOf(r).Next(now)}); err != nil {
				return err
			}
			status := Queued
			if now.Sub(r.NextRunAt) > Grace {
				status = Missed
			}
			runs, err := q.InsertRoutineRun(ctx, db.InsertRoutineRunParams{RoutineID: r.ID, DueAt: r.NextRunAt, Status: status})
			if err != nil {
				return err
			}
			if len(runs) == 1 && status == Queued {
				if err := enqueue(ctx, tx, runs[0].ID); err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return err
	}
	lost, err := s.q.LostRoutineRuns(ctx, now.Add(-lostAfter))
	if err != nil {
		return err
	}
	var errs []error
	for _, r := range lost {
		errs = append(errs, s.finish(ctx, r, outcome{status: Failed, code: codeLost}))
	}
	return errors.Join(errs...)
}

// Forget removes old runs.
func (s *Service) Forget(ctx context.Context) error { return s.q.DeleteOldRoutineRuns(ctx) }

// Run does one run. A repeated task finds nothing to do.
func (s *Service) Run(ctx context.Context, id uuid.UUID) error {
	runs, err := s.q.StartRoutineRun(ctx, id)
	if err != nil || len(runs) == 0 {
		return err
	}
	run := runs[0]
	out, err := s.do(ctx, run)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "a routine failed", "run_id", run.ID, "err", err)
		out.status, out.code, out.kind = Failed, "INTERNAL", ""
	}
	// Also when the worker is told to stop.
	return s.finish(context.WithoutCancel(ctx), run, out)
}

func (s *Service) do(ctx context.Context, run db.AssistantRoutineRun) (outcome, error) {
	ctx, cancel := context.WithTimeout(ctx, maxRun)
	defer cancel()
	r, err := s.q.LockRoutine(ctx, run.RoutineID)
	if err != nil {
		return outcome{}, err
	}
	p, err := s.o.Member(ctx, r.UserID)
	if _, refused := apperr.As(err); refused || (err == nil && !Allowed(p, r.Kind)) {
		return outcome{status: Skipped, code: codeNoAccess, noAccess: true}, nil
	}
	if err != nil {
		return outcome{}, err
	}
	if s.o.Plans != nil {
		plan, err := entitlements.For(ctx, s.o.Plans)
		if err != nil {
			return outcome{}, err
		}
		if !plan.Has(entitlements.AIAssistant) {
			return skipped("NOT_IN_PLAN"), nil
		}
	}
	if s.o.ReadOnly != nil && s.o.ReadOnly(ctx) {
		return skipped("READ_ONLY"), nil
	}
	ctx = ai.Unattended(principal.With(ctx, p))
	if r.Kind == Summary {
		return s.summarize(ctx, r, run)
	}
	if _, err := s.o.Model.AssistantReady(ctx); err != nil {
		code := refusalCode(err)
		if code == "" {
			return outcome{}, err
		}
		return skipped(code), nil
	}
	if r.Kind == Suggestions {
		return s.suggest(ctx)
	}
	return s.task(ctx, p, r, run)
}

// refusalCode names why the assistant cannot work now ("": another error).
// None of these counts as a failure: the workspace knows and decides.
func refusalCode(err error) string {
	switch ai.KindOf(err) {
	case ai.KindCreditsLow:
		return codeCreditsLow
	case ai.KindCreditsExhausted:
		return "AI_CREDITS_EXHAUSTED"
	case ai.KindDisabled:
		return "AI_DISABLED"
	case ai.KindNotConfigured:
		return "ASSISTANT_NOT_CONFIGURED"
	case ai.KindNotInPlan:
		return "NOT_IN_PLAN"
	}
	return ""
}

func (s *Service) task(ctx context.Context, p *principal.Principal, r db.AssistantRoutine, run db.AssistantRoutineRun) (outcome, error) {
	if s.runner == nil {
		return outcome{}, errors.New("routines: no assistant")
	}
	thread := r.ThreadID
	res, err := s.runner.RunTask(ctx, p, Task{Thread: r.ThreadID, Title: r.Title, Instructions: r.Instructions,
		Started: func(ctx context.Context, id uuid.UUID) error {
			thread = &id
			return errors.Join(s.q.SetRoutineRunThread(ctx, db.SetRoutineRunThreadParams{ID: run.ID, ThreadID: &id}),
				s.q.SetRoutineThread(ctx, db.SetRoutineThreadParams{ID: r.ID, ThreadID: &id}))
		}})
	if err != nil {
		return outcome{credits: res.Credits}, err
	}
	out := outcome{status: Done, code: res.Code, waits: res.Waits, credits: res.Credits}
	if res.Failed {
		out.status = Failed
		return out, nil
	}
	detail := taskReady
	if res.Waits {
		detail = taskWaits
	}
	out.kind, out.params = notify.RoutineResult, notify.InLanguages(map[string]string{"title": r.Title}, "detail", detail)
	if thread != nil {
		out.link = "/assistant?chat=" + thread.String()
	}
	return out, nil
}

// finish stores how a run ended, stops the routine when it must not go on,
// and tells the member what there is to tell.
func (s *Service) finish(ctx context.Context, run db.AssistantRoutineRun, out outcome) error {
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		r, err := q.LockRoutine(ctx, run.RoutineID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // deleted meanwhile
		}
		if err != nil {
			return err
		}
		arg := db.FinishRoutineRunParams{ID: run.ID, Status: out.status, Waits: out.waits, Result: out.result, Credits: out.credits}
		if out.code != "" {
			arg.ErrorCode = &out.code
		}
		n, err := q.FinishRoutineRun(ctx, arg)
		if err != nil || n == 0 {
			return err // given up as lost before
		}
		failures, stop := int64(0), ""
		switch out.status {
		case Failed:
			failures = r.Failures + 1
		case Skipped:
			failures = r.Failures
		}
		if failures != r.Failures {
			if err := q.SetRoutineFailures(ctx, db.SetRoutineFailuresParams{ID: r.ID, Failures: failures}); err != nil {
				return err
			}
		}
		switch {
		case r.Status != Active:
		case out.noAccess:
			stop = "no_access"
		case failures >= maxFailures:
			stop = "failing"
		}
		if stop != "" {
			if err := q.StopRoutine(ctx, db.StopRoutineParams{ID: r.ID, Reason: stop}); err != nil {
				return err
			}
			r.Status = Stopped
			if err := record(ctx, q, "stop", r); err != nil {
				return err
			}
			return s.problem(ctx, tx, r, run, stop)
		}
		if out.status == Skipped && out.code == codeCreditsLow {
			told, err := toldBefore(ctx, q, r.ID, run.ID)
			if err != nil || told {
				return err
			}
			return s.problem(ctx, tx, r, run, codeCreditsLow)
		}
		if out.kind == "" {
			return nil
		}
		return notify.Send(ctx, tx, notify.Event{Kind: out.kind, Users: []uuid.UUID{r.UserID}, Link: out.link, GroupKey: r.ID.String(),
			Key: "routine:" + run.ID.String(), Params: out.params, Data: map[string]string{"routine_run_id": run.ID.String()}})
	})
}

// toldBefore reports whether the run before this one ended the same way.
func toldBefore(ctx context.Context, q *db.Queries, routine, run uuid.UUID) (bool, error) {
	rows, err := q.ListRoutineRuns(ctx, db.ListRoutineRunsParams{RoutineID: routine, Lim: 2})
	i := slices.IndexFunc(rows, func(x db.AssistantRoutineRun) bool { return x.ID != run })
	return i >= 0 && rows[i].ErrorCode != nil && *rows[i].ErrorCode == codeCreditsLow, err
}

func (s *Service) problem(ctx context.Context, tx pgx.Tx, r db.AssistantRoutine, run db.AssistantRoutineRun, why string) error {
	params := map[string]string{}
	name := kindNames[r.Kind]
	if r.Kind == TaskKind {
		params["title"] = r.Title
	} else {
		notify.InLanguages(params, "title", name)
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.RoutineProblem, Users: []uuid.UUID{r.UserID}, Link: "/assistant/routines", GroupKey: r.ID.String(),
		Key: "routine:" + run.ID.String(), Params: notify.InLanguages(params, "detail", problems[why])})
}

func encode(v any) []byte {
	b, _ := json.Marshal(v)
	return b
}
