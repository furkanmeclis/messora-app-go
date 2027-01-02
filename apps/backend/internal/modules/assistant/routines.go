package assistant

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/routines"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// What Ora does by itself for a member (package routines) and what it
// remembers of them (package memory), as the chat sees them. A routine and a
// memory are proposed with a tool and wait on the approval card like every
// other change. A job runs the same loop as a question, with nobody there:
// its reads run, and what it would change waits in the chat.

const (
	opCreateRoutine = "createAssistantRoutine"
	opRemember      = "createAssistantMemory"
)

// Routines checks a routine before the member approves it
// (routines.Service).
type Routines interface {
	Check(ctx context.Context, p *principal.Principal, in routines.Input) (perRun, perMonth *float64, err error)
	Zone(ctx context.Context, p *principal.Principal) string
	LastSummary(ctx context.Context, p *principal.Principal, since time.Time) (*routines.Run, error)
}

// Memory is what Ora remembers of a member (memory.Service).
type Memory interface {
	Check(ctx context.Context, p *principal.Principal, text string) error
	Note(ctx context.Context, p *principal.Principal) (string, error)
}

// Credits is about how many millicredits a routine uses, for its card.
type Credits struct {
	PerRun   *float64 `json:"per_run,omitempty"`
	PerMonth *float64 `json:"per_month,omitempty"`
}

// withoutRoutines are the tools a job gets: it adds no other jobs.
func withoutRoutines(tools []*mcp.Tool) []*mcp.Tool {
	return slices.DeleteFunc(slices.Clone(tools), func(t *mcp.Tool) bool {
		return t.Op == opCreateRoutine || t.Op == "updateAssistantRoutine" || t.Op == opRemember
	})
}

// checkOwn checks a routine or a memory that would wait for the member's
// approval (ok false: another tool).
func (s *Service) checkOwn(ctx context.Context, sess *session, tool *mcp.Tool, part *Part) (prep mcp.Preparation, ok bool) {
	var err error
	switch {
	case tool.Op == opCreateRoutine && s.o.Routines != nil:
		part.Credits, err = s.checkRoutine(ctx, sess, part)
	case tool.Op == opRemember && s.o.Memory != nil:
		var a struct {
			Text string `json:"text"`
		}
		_ = json.Unmarshal(part.Args, &a)
		err = s.o.Memory.Check(ctx, sess.p, a.Text)
	default:
		return prep, false
	}
	if err == nil {
		return prep, true
	}
	text := errorJSON("INTERNAL", "This could not be checked: try again")
	if e, known := apperr.As(err); known {
		text = errorJSON(e.Code, e.Message)
	} else {
		s.o.Logger.ErrorContext(ctx, "check a routine or a memory", "err", err)
	}
	prep.Refusal = &mcp.Outcome{Text: text, IsError: true}
	return prep, true
}

// checkRoutine checks a new routine. Its time zone is written into the call:
// the card shows the member what "10:00" means.
func (s *Service) checkRoutine(ctx context.Context, sess *session, part *Part) (*Credits, error) {
	var args map[string]any
	_ = json.Unmarshal(part.Args, &args)
	if args == nil {
		args = map[string]any{}
	}
	if z, _ := args["timezone"].(string); z == "" {
		args["timezone"] = s.o.Routines.Zone(ctx, sess.p)
		part.Args, _ = json.Marshal(args)
	}
	var a struct {
		Kind         string   `json:"kind"`
		Title        *string  `json:"title"`
		Instructions *string  `json:"instructions"`
		Days         []string `json:"days"`
		Time         string   `json:"time"`
		Timezone     *string  `json:"timezone"`
	}
	if json.Unmarshal(part.Args, &a) != nil {
		return nil, apperr.Validation("", "Give kind, days and time, and instructions for a task")
	}
	in, err := routines.InputOf(a.Kind, a.Title, a.Instructions, &a.Days, &a.Time, a.Timezone, nil)
	if err != nil {
		return nil, err
	}
	run, month, err := s.o.Routines.Check(ctx, sess.p, in)
	return &Credits{run, month}, err
}

// personalPrompt is what the instructions say about the member's time, their
// routines and their memory, and to a job that nobody is there.
func (s *Service) personalPrompt(ctx context.Context, sess *session) string {
	var b strings.Builder
	if s.o.Routines != nil {
		zone := s.o.Routines.Zone(ctx, sess.p)
		if loc, err := time.LoadLocation(zone); err == nil {
			b.WriteString("\nThe member's time zone is " + quote(zone) + "; there it is " + s.o.Now().In(loc).Format("Monday 15:04") + " now.\n")
		}
	}
	if ai.IsUnattended(ctx) {
		b.WriteString(`
This is a job the member scheduled: it runs by itself and nobody is there to answer.
- Do what the last message says with the tools and write the result, ready to read. Do not ask questions; say what you assumed.
- What changes something is only prepared: call the tool once with complete arguments, it waits for the member's approval. Say that it waits.
- If there is nothing to report, say so in one sentence.
`)
		return b.String()
	}
	if s.o.Routines != nil {
		b.WriteString(`
- When the member wants something done regularly ("every weekday at 10 give me a summary"), call create_routine: summary for what the AI answered, where it struggled and who still waits (owners, admins and managers), suggestions to look for improvements of the AI profiles, task for anything else, with the member's words as instructions. Take the days and the time from what they said and ask only when they are missing. The card shows days, time, time zone and about how many credits it uses. A job reads and prepares; what it would change waits for approval each time. The list is at [Ora's own work](/assistant/routines): there the member pauses, changes or deletes one.
`)
	}
	if s.o.Memory != nil {
		note, err := s.o.Memory.Note(ctx, sess.p)
		if err != nil {
			s.o.Logger.WarnContext(ctx, "the member's memory", "err", err)
		}
		b.WriteString(note)
	}
	return b.String()
}

// RunTask implements routines.Runner: a member's job in its own chat. The
// job sees nothing of the chat's earlier turns; the member can go on from
// its answer.
func (s *Service) RunTask(ctx context.Context, p *principal.Principal, t routines.Task) (routines.TaskResult, error) {
	ctx = ai.Unattended(ctx)
	var out routines.TaskResult
	thread := uuid.Nil
	if t.Thread != nil {
		if _, err := s.thread(ctx, p, *t.Thread); err == nil {
			thread = *t.Thread
		} else if _, gone := apperr.As(err); !gone {
			return out, err
		}
	}
	if thread == uuid.Nil {
		row, err := s.CreateThread(ctx, p, t.Title)
		if err != nil {
			return out, err
		}
		thread = row.ID
	}
	if t.Started != nil {
		if err := t.Started(ctx, thread); err != nil {
			return out, err
		}
	}
	u, err := s.q.GetUserByID(ctx, p.ID)
	if err != nil {
		return out, err
	}
	in := Input{Text: t.Instructions, Locale: "en", FileLocale: u.Locale}
	if u.Locale == "tr" {
		in.Locale = "tr"
	}
	var last *Msg
	err = s.start(ctx, p, thread, in, func(e Event) {
		if d, ok := e.Data.(map[string]any); ok && e.Name == "done" {
			last, _ = d["message"].(*Msg)
		}
	}, func(*Msg) (string, error) { return strings.TrimSpace(t.Instructions), nil })
	if last != nil {
		out.Credits, out.Code = last.Credits, last.ErrorCode
		out.Waits = last.Status == StatusPendingApproval
		out.Failed = last.Status == StatusError || last.Status == StatusCancelled
	}
	return out, err
}

// busyByItself refuses a message while Ora writes its own job into the chat:
// the worker does that, so the process's own mark does not know.
func (s *Service) busyByItself(ctx context.Context, thread db.AssistantThread) error {
	if s.o.Routines == nil || ai.IsUnattended(ctx) {
		return nil
	}
	busy, err := s.q.RoutineRunsInThread(ctx, thread.ID)
	if err == nil && busy {
		err = apperr.Conflict("ASSISTANT_BUSY", "The assistant is still answering in this thread")
	}
	return err
}
