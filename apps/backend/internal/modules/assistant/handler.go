package assistant

import (
	"encoding/json"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"sync"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the assistant's operations.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	httpx.WriteError(w, r, err, h.log)
}

// ── Conversions ────────────────────────────────────────────────────────────

func threadToAPI(t db.AssistantThread) api.AssistantThread {
	return api.AssistantThread{Id: t.ID, Title: t.Title, CreatedAt: t.CreatedAt, UpdatedAt: t.UpdatedAt, LastMessageAt: t.LastMessageAt}
}

func partToAPI(p Part) api.AssistantPart {
	out := api.AssistantPart{Type: api.AssistantPartType(p.Type)}
	switch p.Type {
	case PartText:
		out.Text = &p.Text
	case PartTool:
		id, name, title, write, state := p.ID, p.Name, p.Title, p.Write, api.AssistantPartState(p.State)
		out.Id, out.Name, out.Title, out.Write, out.State = &id, &name, &title, &write, &state
		var args map[string]any
		_ = json.Unmarshal(p.Args, &args)
		if args == nil {
			args = map[string]any{}
		}
		out.Args = &args
		if len(p.Extension) > 0 {
			var ext api.AssistantExtensionNotice
			if json.Unmarshal(p.Extension, &ext) == nil {
				out.Extension = &ext
			}
		}
		if p.Result != "" {
			var v any
			if json.Unmarshal([]byte(p.Result), &v) == nil {
				out.Result = v
			} else {
				out.Result = p.Result // a cut answer
			}
		}
	}
	return out
}

func msgToAPI(m *Msg) api.AssistantMessage {
	out := api.AssistantMessage{Id: m.ID, Role: api.AssistantMessageRole(m.Role), Status: api.AssistantMessageStatus(m.Status),
		Parts: make([]api.AssistantPart, 0, len(m.Parts)), CreatedAt: m.CreatedAt, ErrorCode: nonEmpty(m.ErrorCode)}
	for _, p := range m.Parts {
		out.Parts = append(out.Parts, partToAPI(p))
	}
	// The tokens stay null: with them the model of Messora AI could be worked
	// out. The platform admin panel reads them in the assistant's usage.
	out.Usage.Credits = math.Round(float64(m.Credits)) / 1000
	out.Usage.Steps, out.Usage.ToolCalls = m.Steps, m.ToolCalls
	return out
}

// eventData turns a run's event payload into its API shape.
func eventData(v any) any {
	switch x := v.(type) {
	case *Msg:
		return msgToAPI(x)
	case *Part:
		return partToAPI(*x)
	case map[string]any:
		out := make(map[string]any, len(x))
		for k, e := range x {
			out[k] = eventData(e)
		}
		return out
	}
	return v
}

// ── Threads ────────────────────────────────────────────────────────────────

// GetAssistantInfo implements api.ServerInterface.
func (h *Handler) GetAssistantInfo(w http.ResponseWriter, r *http.Request) {
	in, err := h.svc.Info(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.AssistantInfo{Available: in.Available, InPlan: in.InPlan, Model: nonEmpty(in.Model), Tools: make([]api.AssistantTool, 0, len(in.Tools))}
	if in.Reason != "" {
		reason := api.AssistantInfoReason(in.Reason)
		out.Reason = &reason
	}
	for _, t := range in.Tools {
		out.Tools = append(out.Tools, api.AssistantTool{Name: t.Name, Title: t.Title, Category: t.Category, Write: !t.ChangesNothing()})
	}
	out.Limits.MaxSteps, out.Limits.MaxMessageLength = MaxSteps, MaxMessageLength
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListAssistantThreads implements api.ServerInterface.
func (h *Handler) ListAssistantThreads(w http.ResponseWriter, r *http.Request, p api.ListAssistantThreadsParams) {
	cursor, limit := "", 50
	if p.Cursor != nil {
		cursor = *p.Cursor
	}
	if p.Limit != nil {
		limit = *p.Limit
	}
	rows, next, err := h.svc.ListThreads(r.Context(), principal.From(r.Context()), cursor, limit)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.AssistantThread, 0, len(rows))
	for _, t := range rows {
		out = append(out, threadToAPI(t))
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}

// CreateAssistantThread implements api.ServerInterface.
func (h *Handler) CreateAssistantThread(w http.ResponseWriter, r *http.Request) {
	var in api.AssistantThreadInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	title := ""
	if in.Title != nil {
		title = *in.Title
	}
	t, err := h.svc.CreateThread(r.Context(), principal.From(r.Context()), title)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, threadToAPI(t))
}

// GetAssistantThread implements api.ServerInterface.
func (h *Handler) GetAssistantThread(w http.ResponseWriter, r *http.Request, id api.ThreadId) {
	t, msgs, err := h.svc.Thread(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.AssistantThreadDetail{Thread: threadToAPI(t), Messages: make([]api.AssistantMessage, 0, len(msgs))}
	for _, m := range msgs {
		out.Messages = append(out.Messages, msgToAPI(msgOf(m)))
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// RenameAssistantThread implements api.ServerInterface.
func (h *Handler) RenameAssistantThread(w http.ResponseWriter, r *http.Request, id api.ThreadId) {
	var in api.AssistantThreadInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	title := ""
	if in.Title != nil {
		title = *in.Title
	}
	t, err := h.svc.RenameThread(r.Context(), principal.From(r.Context()), id, title)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, threadToAPI(t))
}

// DeleteAssistantThread implements api.ServerInterface.
func (h *Handler) DeleteAssistantThread(w http.ResponseWriter, r *http.Request, id api.ThreadId) {
	if err := h.svc.DeleteThread(r.Context(), principal.From(r.Context()), id); err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}

// ── Runs (server-sent events) ─────────────────────────────────────────────

// heartbeat keeps the stream open through proxies while the model thinks.
const heartbeat = 10 * time.Second

// sse writes a run's events. The stream starts with the first event, so a
// run refused before it starts answers with the usual JSON error.
type sse struct {
	mu      sync.Mutex
	w       http.ResponseWriter
	rc      *http.ResponseController
	started bool
	closed  bool
}

func (s *sse) start() {
	h := s.w.Header()
	h.Set("Content-Type", "text/event-stream; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	h.Set("X-Accel-Buffering", "no")
	h.Set("X-Content-Type-Options", "nosniff")
	// A run may take longer than the server's write timeout.
	_ = s.rc.SetWriteDeadline(time.Now().Add(maxRunDuration + 2*time.Minute))
	s.w.WriteHeader(http.StatusOK)
	s.started = true
}

func (s *sse) send(ev Event) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return
	}
	if !s.started {
		s.start()
	}
	b, err := json.Marshal(eventData(ev.Data))
	if err != nil {
		return
	}
	_, _ = fmt.Fprintf(s.w, "event: %s\ndata: %s\n\n", ev.Name, b)
	_ = s.rc.Flush()
}

func (s *sse) ping() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.started && !s.closed {
		_, _ = fmt.Fprint(s.w, ": ping\n\n")
		_ = s.rc.Flush()
	}
}

func (s *sse) close() {
	s.mu.Lock()
	s.closed = true
	s.mu.Unlock()
}

func (h *Handler) stream(w http.ResponseWriter, r *http.Request, run func(Emit) error) {
	s := &sse{w: w, rc: http.NewResponseController(w)}
	stop := make(chan struct{})
	go func() {
		t := time.NewTicker(heartbeat)
		defer t.Stop()
		for {
			select {
			case <-stop:
				return
			case <-t.C:
				s.ping()
			}
		}
	}()
	err := run(s.send)
	close(stop)
	if err == nil {
		s.close()
		return
	}
	s.mu.Lock()
	started := s.started
	s.mu.Unlock()
	if !started {
		s.close()
		h.fail(w, r, err)
		return
	}
	h.log.ErrorContext(r.Context(), "assistant run", "err", err)
	s.send(Event{"error", map[string]any{"code": "INTERNAL", "message": "The assistant could not answer: try again."}})
	s.close()
}

func locale(l *string) string {
	if l != nil && *l == "en" {
		return "en"
	}
	return "tr"
}

// SendAssistantMessage implements api.ServerInterface.
func (h *Handler) SendAssistantMessage(w http.ResponseWriter, r *http.Request, id api.ThreadId) {
	var in api.AssistantMessageInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	page := ""
	if in.Page != nil {
		page = *in.Page
	}
	var loc *string
	if in.Locale != nil {
		l := string(*in.Locale)
		loc = &l
	}
	h.stream(w, r, func(emit Emit) error {
		return h.svc.Send(r.Context(), principal.From(r.Context()), id, Input{Text: in.Text, Locale: locale(loc), Page: page}, emit)
	})
}

// DecideAssistantToolCall implements api.ServerInterface.
func (h *Handler) DecideAssistantToolCall(w http.ResponseWriter, r *http.Request, id api.ThreadId, callID api.ToolCallId) {
	var in api.AssistantToolDecision
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	var loc *string
	if in.Locale != nil {
		l := string(*in.Locale)
		loc = &l
	}
	h.stream(w, r, func(emit Emit) error {
		return h.svc.Decide(r.Context(), principal.From(r.Context()), id, callID, in.Approve, locale(loc), emit)
	})
}

// ── Platform ──────────────────────────────────────────────────────────────

// ListPlatformAssistantUsage implements api.ServerInterface.
func (h *Handler) ListPlatformAssistantUsage(w http.ResponseWriter, r *http.Request, p api.ListPlatformAssistantUsageParams) {
	days := 30
	if p.Days != nil {
		days = *p.Days
	}
	ctx := tenant.Platform(r.Context())
	rows, err := h.svc.q.PlatformAssistantUsage(ctx, h.svc.o.Now().AddDate(0, 0, -days))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.PlatformAssistantUsage, 0, len(rows))
	for _, u := range rows {
		v := api.PlatformAssistantUsage{Members: u.Members, Threads: u.Threads, Turns: u.Turns, ToolCalls: u.ToolCalls,
			InputTokens: u.InputTokens, OutputTokens: u.OutputTokens, Credits: float64(u.Credits) / 1000, Cost: u.Cost,
			Errors: u.Errors, LastUsedAt: u.LastUsedAt}
		v.Tenant.Id, v.Tenant.Name, v.Tenant.Slug = u.TenantID, u.TenantName, u.TenantSlug
		out = append(out, v)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
