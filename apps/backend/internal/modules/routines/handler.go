package routines

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"slices"
	"strconv"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the routines and the suggestions for the AI profiles.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

// weekdays in the order of the bits.
var weekdays = []api.AssistantWeekday{"mon", "tue", "wed", "thu", "fri", "sat", "sun"}

func daysOf(bits int64) []api.AssistantWeekday {
	out := []api.AssistantWeekday{}
	for i, d := range weekdays {
		if bits&(1<<i) != 0 {
			out = append(out, d)
		}
	}
	return out
}

// ParseDays are the bits of the days a client names.
func ParseDays[T ~string](days []T) (int64, error) {
	var bits int64
	for _, d := range days {
		at := -1
		for i, w := range weekdays {
			if string(w) == string(d) {
				at = i
			}
		}
		if at < 0 {
			return 0, apperr.Validation("days", "Name the days mon, tue, wed, thu, fri, sat or sun.")
		}
		bits |= 1 << at
	}
	return bits, nil
}

// ParseTime is the minute of the day of "HH:MM".
func ParseTime(t string) (int, error) {
	bad := apperr.Validation("time", "Give the time as HH:MM.")
	if len(t) != 5 || t[2] != ':' {
		return 0, bad
	}
	h, err1 := strconv.ParseUint(t[:2], 10, 8)
	m, err2 := strconv.ParseUint(t[3:], 10, 8)
	if err1 != nil || err2 != nil || h > 23 || m > 59 {
		return 0, bad
	}
	return int(h)*60 + int(m), nil //nolint:gosec // bounded above
}

func milli(m int64) float64 { return float64(m) / 1000 }

func runToAPI(r Run) api.AssistantRoutineRun {
	out := api.AssistantRoutineRun{Id: r.ID, RoutineId: r.RoutineID, Kind: api.AssistantRoutineKind(r.Kind), Title: r.Title,
		Status: api.AssistantRoutineRunStatus(r.Status), ErrorCode: r.ErrorCode, DueAt: r.DueAt, FinishedAt: r.FinishedAt, Credits: milli(r.Credits),
		ThreadId: r.ThreadID, WaitsForApproval: r.Waits}
	var rep Report
	if len(r.Result) == 0 || json.Unmarshal(r.Result, &rep) != nil {
		return out
	}
	sum := api.AssistantNightSummary{From: rep.From, To: rep.To, Comment: rep.Comment, Items: make([]api.AssistantSummaryItem, len(rep.Items)),
		Reasons: make([]api.AIEscalationReason, len(rep.Reasons)), Questions: make([]api.AssistantSummaryQuestion, len(rep.Questions))}
	for i, f := range rep.Items {
		sum.Items[i] = api.AssistantSummaryItem{Key: f.Key, Count: f.Count, Conversations: f.Conversations, Since: f.Since, Link: f.Link}
	}
	for i, x := range rep.Reasons {
		sum.Reasons[i] = api.AIEscalationReason{Reason: x.Reason, Count: x.Count}
	}
	for i, x := range rep.Questions {
		sum.Questions[i] = api.AssistantSummaryQuestion{Question: x.Question, Asked: x.Asked}
		if x.ID != nil && slices.Contains(r.Answerable, *x.ID) {
			sum.Questions[i].Id = x.ID
		}
	}
	if len(r.Before) > 0 {
		before := make([]api.AssistantSummaryBefore, len(r.Before))
		for i, b := range r.Before {
			before[i] = api.AssistantSummaryBefore{From: b.From, To: b.To, Items: make([]api.AssistantSummaryCount, len(b.Items))}
			for j, f := range b.Items {
				before[i].Items[j] = api.AssistantSummaryCount{Key: f.Key, Count: f.Count}
			}
		}
		sum.Before = &before
	}
	out.Summary = &sum
	return out
}

func toAPI(r Routine) api.AssistantRoutine {
	out := api.AssistantRoutine{Id: r.ID, Kind: api.AssistantRoutineKind(r.Kind), Title: r.Title, Instructions: r.Instructions, Days: daysOf(r.Days),
		Time: clock(int(r.AtMinute)), Timezone: r.Timezone, Status: api.AssistantRoutineStatus(r.Status), ThreadId: r.ThreadID, CreatedAt: r.CreatedAt}
	if r.StopReason != nil {
		why := api.AssistantRoutineStopReason(*r.StopReason)
		out.StopReason = &why
	}
	if r.Status == Active {
		out.NextRunAt = &r.NextRunAt
	}
	if r.Last != nil {
		last := runToAPI(Run{AssistantRoutineRun: *r.Last, Kind: r.Kind, Title: r.Title})
		out.LastRun = &last
	}
	return out
}

func respond[T, A any](h *Handler, w http.ResponseWriter, r *http.Request, status int, v T, err error, as func(T) A) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, as(v))
}

func each[T, A any](as func(T) A) func([]T) []A {
	return func(in []T) []A {
		out := make([]A, len(in))
		for i, x := range in {
			out[i] = as(x)
		}
		return out
	}
}

// InputOf reads a routine as a client describes it (nil: left out).
func InputOf[D ~string](kind string, title, instructions *string, days *[]D, at, timezone *string, active *bool) (Input, error) {
	in := Input{Kind: kind, Title: title, Instructions: instructions, Timezone: timezone, Active: active}
	if days != nil {
		bits, err := ParseDays(*days)
		if err != nil {
			return in, err
		}
		in.Days = &bits
	}
	if at != nil {
		m, err := ParseTime(*at)
		if err != nil {
			return in, err
		}
		in.Minute = &m
	}
	return in, nil
}

// ListAssistantRoutines implements api.ServerInterface.
func (h *Handler) ListAssistantRoutines(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.List(r.Context(), principal.From(r.Context()))
	respond(h, w, r, http.StatusOK, rows, err, each(toAPI))
}

// GetAssistantRoutineOptions implements api.ServerInterface.
func (h *Handler) GetAssistantRoutineOptions(w http.ResponseWriter, r *http.Request) {
	p := principal.From(r.Context())
	err := member(p)
	out := api.AssistantRoutineOptions{Kinds: []api.AssistantRoutineEstimate{}}
	if err == nil {
		out.Timezone = h.svc.Zone(r.Context(), p)
	}
	for _, k := range Kinds {
		if err != nil || !Allowed(p, k) {
			continue
		}
		x := api.AssistantRoutineEstimate{Kind: api.AssistantRoutineKind(k)}
		x.CreditsPerRun, x.Measured, err = h.svc.Estimate(r.Context(), k)
		x.CreditsPerRun = Credits(x.CreditsPerRun)
		out.Kinds = append(out.Kinds, x)
	}
	respond(h, w, r, http.StatusOK, out, err, func(o api.AssistantRoutineOptions) api.AssistantRoutineOptions { return o })
}

// CreateAssistantRoutine implements api.ServerInterface.
func (h *Handler) CreateAssistantRoutine(w http.ResponseWriter, r *http.Request) {
	var req api.AssistantRoutineInput
	var out Routine
	err := httpx.Decode(r, &req)
	if err == nil {
		var in Input
		if in, err = InputOf(string(req.Kind), req.Title, req.Instructions, &req.Days, &req.Time, req.Timezone, nil); err == nil {
			out, err = h.svc.Create(r.Context(), principal.From(r.Context()), in)
		}
	}
	respond(h, w, r, http.StatusCreated, out, err, toAPI)
}

// UpdateAssistantRoutine implements api.ServerInterface.
func (h *Handler) UpdateAssistantRoutine(w http.ResponseWriter, r *http.Request, id api.AssistantRoutineId) {
	var req api.AssistantRoutinePatch
	var out Routine
	err := httpx.Decode(r, &req)
	if err == nil {
		var in Input
		if in, err = InputOf("", req.Title, req.Instructions, req.Days, req.Time, req.Timezone, req.Active); err == nil {
			out, err = h.svc.Update(r.Context(), principal.From(r.Context()), id, in)
		}
	}
	respond(h, w, r, http.StatusOK, out, err, toAPI)
}

// DeleteAssistantRoutine implements api.ServerInterface.
func (h *Handler) DeleteAssistantRoutine(w http.ResponseWriter, r *http.Request, id api.AssistantRoutineId) {
	if err := h.svc.Delete(r.Context(), principal.From(r.Context()), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// Credits are millicredits as AI credits.
func Credits(milli *float64) *float64 {
	if milli == nil {
		return nil
	}
	c := *milli / 1000
	return &c
}

// ListAssistantRoutineRuns implements api.ServerInterface.
func (h *Handler) ListAssistantRoutineRuns(w http.ResponseWriter, r *http.Request, id api.AssistantRoutineId) {
	rows, err := h.svc.Runs(r.Context(), principal.From(r.Context()), id)
	respond(h, w, r, http.StatusOK, rows, err, each(runToAPI))
}

// RunAssistantRoutine implements api.ServerInterface.
func (h *Handler) RunAssistantRoutine(w http.ResponseWriter, r *http.Request, id api.AssistantRoutineId) {
	run, err := h.svc.RunNow(r.Context(), principal.From(r.Context()), id)
	respond(h, w, r, http.StatusAccepted, run, err, runToAPI)
}

// GetAssistantRoutineRun implements api.ServerInterface.
func (h *Handler) GetAssistantRoutineRun(w http.ResponseWriter, r *http.Request, id api.AssistantRoutineRunId) {
	run, err := h.svc.GetRun(r.Context(), principal.From(r.Context()), id)
	respond(h, w, r, http.StatusOK, run, err, runToAPI)
}

func suggestionToAPI(s Suggestion) api.AIProfileSuggestion {
	g := s.AiProfileSuggestion
	out := api.AIProfileSuggestion{Id: g.ID, ProfileId: g.ProfileID, ProfileName: s.ProfileName, Question: s.Question, Asked: s.Asked, Addition: g.Addition,
		Status: api.AIProfileSuggestionStatus(g.Status), CurrentText: s.Current, NewText: s.New, CanUndo: s.CanUndo, DecidedAt: g.DecidedAt,
		CreatedAt: g.CreatedAt, Sources: make([]api.AIProfileSuggestionSource, len(s.Sources))}
	if s.DecidedByName != "" {
		out.DecidedByName = &s.DecidedByName
	}
	for i, x := range s.Sources {
		out.Sources[i] = api.AIProfileSuggestionSource{ConversationId: x.ConversationID, Question: x.Question, AskedAt: x.AskedAt}
	}
	return out
}

// ListAIProfileSuggestions implements api.ServerInterface.
func (h *Handler) ListAIProfileSuggestions(w http.ResponseWriter, r *http.Request, p api.ListAIProfileSuggestionsParams) {
	rows, err := h.svc.ListSuggestions(r.Context(), principal.From(r.Context()), nil, p.ProfileId)
	respond(h, w, r, http.StatusOK, rows, err, each(suggestionToAPI))
}

// ApplyAIProfileSuggestion implements api.ServerInterface.
func (h *Handler) ApplyAIProfileSuggestion(w http.ResponseWriter, r *http.Request, id api.AIProfileSuggestionId) {
	var req api.ApplyAIProfileSuggestionRequest
	var out Suggestion
	err := httpx.Decode(r, &req)
	if err == nil {
		out, err = h.svc.Apply(r.Context(), principal.From(r.Context()), id, req.CurrentText, req.NewText)
	}
	respond(h, w, r, http.StatusOK, out, err, suggestionToAPI)
}

// DismissAIProfileSuggestion implements api.ServerInterface.
func (h *Handler) DismissAIProfileSuggestion(w http.ResponseWriter, r *http.Request, id api.AIProfileSuggestionId) {
	out, err := h.svc.Dismiss(r.Context(), principal.From(r.Context()), id)
	respond(h, w, r, http.StatusOK, out, err, suggestionToAPI)
}

// UndoAIProfileSuggestion implements api.ServerInterface.
func (h *Handler) UndoAIProfileSuggestion(w http.ResponseWriter, r *http.Request, id api.AIProfileSuggestionId) {
	out, err := h.svc.Undo(r.Context(), principal.From(r.Context()), id)
	respond(h, w, r, http.StatusOK, out, err, suggestionToAPI)
}
