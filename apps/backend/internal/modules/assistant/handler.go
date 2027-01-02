package assistant

import (
	"encoding/json"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"slices"
	"sync"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/extract"
	"github.com/furkanmeclis/messora-app-go/internal/modules/routines"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/paper"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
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
	manual := t.Icon != nil || t.Color != nil
	out := api.AssistantThread{Id: t.ID, Title: t.Title, CreatedAt: t.CreatedAt, UpdatedAt: t.UpdatedAt, LastMessageAt: t.LastMessageAt,
		Color: t.Color, LookManual: &manual}
	icon := t.Icon
	if l := lookOf(t); l != nil {
		out.Suggestion = &struct {
			Color string                  `json:"color"`
			Icon  api.AssistantThreadIcon `json:"icon"`
			Names []string                `json:"names"`
		}{l.Color, api.AssistantThreadIcon(l.Icon), l.Names}
		if icon == nil {
			icon = &l.Icon
		}
		if out.Color == nil {
			out.Color = &l.Color
		}
	}
	if icon != nil {
		i := api.AssistantThreadIcon(*icon)
		out.Icon = &i
	}
	return out
}

// partToAPI is a part as the member's apps get it. What a tool was given and
// what it answered stay on the server: a step carries its name, its state and
// a summary. The one exception is a call that waits for approval, whose
// arguments the card spells out. ok is false for a part nobody sees (a chart
// the model asked for wrongly, the assistant's own housekeeping).
func partToAPI(p Part) (out api.AssistantPart, ok bool) {
	if p.Type == PartTool && isDisplayTool(p.Name) {
		return viewToAPI(p)
	}
	if ownTools[p.Name] != "" {
		return api.AssistantPart{}, false // choosing tools and reading on: not a step of the member's work
	}
	out = api.AssistantPart{Type: api.AssistantPartType(p.Type)}
	if p.Type == PartFile {
		if p.File == nil {
			return out, false
		}
		out.Id, out.File = &p.ID, fileToAPI(*p.File)
	}
	switch p.Type {
	case PartText:
		out.Text = &p.Text
	case PartTool:
		id, name, title, write, state := p.ID, p.Name, p.Title, p.Write, api.AssistantPartState(p.State)
		out.Id, out.Name, out.Title, out.Write, out.State = &id, &name, &title, &write, &state
		if p.State == StatePending {
			var args map[string]any
			_ = json.Unmarshal(p.Args, &args)
			if args == nil {
				args = map[string]any{}
			}
			delete(args, "idempotency_key")
			out.Args = &args
			records := make([]api.AssistantRecord, 0, len(p.Records))
			for _, r := range p.Records {
				records = append(records, api.AssistantRecord{Id: r.ID, Name: r.Name})
			}
			out.Records = &records
			if p.People != nil {
				out.People = &api.AssistantPeople{Count: p.People.Count}
			}
			if p.Credits != nil {
				out.Credits = &api.AssistantRoutineCredits{PerRun: routines.Credits(p.Credits.PerRun), PerMonth: routines.Credits(p.Credits.PerMonth)}
			}
			if p.Cost != nil {
				out.Cost = &api.AssistantCost{Amount: p.Cost.Amount, Currency: p.Cost.Currency, Unpriced: p.Cost.Unpriced}
			}
		}
		if len(p.Extension) > 0 {
			var ext api.AssistantExtensionNotice
			if json.Unmarshal(p.Extension, &ext) == nil {
				out.Extension = &ext
			}
		}
		if p.Write {
			out.Subject = nonEmpty(subjectOf(p))
		}
		out.Summary = summaryOf(p)
		if p.Millis > 0 {
			out.DurationMs = &p.Millis
		}
	}
	return out, true
}

// summaryOf says how a finished call went: how many items it found, or the
// code of its error. Never the answer itself, nor the error's own words.
func summaryOf(p Part) *api.AssistantStepSummary {
	if p.Result == "" || (p.State != StateDone && p.State != StateError) {
		return nil
	}
	var r struct {
		Data  json.RawMessage `json:"data"`
		Total *int64          `json:"total"`
		Error *struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if json.Unmarshal([]byte(p.Result), &r) != nil {
		return nil // a cut answer
	}
	if r.Error != nil {
		return &api.AssistantStepSummary{Code: &r.Error.Code}
	}
	var items []json.RawMessage
	if len(r.Data) == 0 || r.Data[0] != '[' || json.Unmarshal(r.Data, &items) != nil {
		return nil
	}
	n := int64(len(items))
	if r.Total != nil {
		n = *r.Total
	}
	return &api.AssistantStepSummary{Count: &n}
}

func fileToAPI(f FileRef) *api.AssistantFile {
	return &api.AssistantFile{Id: f.ID, Kind: api.AssistantFileKind(f.Kind), Status: api.AssistantFileStatus(f.Status), Problem: nonEmpty(f.Problem),
		Name: f.Name, MimeType: f.MIME, SizeBytes: f.Size, Rows: f.Rows, Partial: f.Partial, ExpiresAt: f.ExpiresAt}
}

// viewToAPI is a chart, table or question; its text is the same as markdown,
// for apps from before these existed.
func viewToAPI(p Part) (api.AssistantPart, bool) {
	if p.View == nil {
		return api.AssistantPart{}, false
	}
	id, text := p.ID, p.View.fallback()
	out := api.AssistantPart{Id: &id, Text: &text}
	var err error
	convert := func(from, to any) {
		b, _ := json.Marshal(from)
		err = json.Unmarshal(b, to)
	}
	switch {
	case p.View.Chart != nil:
		out.Type, out.Chart = api.AssistantPartTypeChart, &api.AssistantChart{}
		convert(p.View.Chart, out.Chart)
	case p.View.Table != nil:
		out.Type, out.Table = api.AssistantPartTypeTable, &api.AssistantTable{}
		convert(p.View.Table, out.Table)
	case p.View.File != nil:
		out.Type, out.File = api.AssistantPartTypeFile, fileToAPI(*p.View.File)
	case p.View.Question != nil:
		q := *p.View.Question
		if q.Selected == nil {
			q.Selected = []string{}
		}
		out.Type, out.Question = api.AssistantPartTypeQuestion, &api.AssistantQuestion{}
		convert(q, out.Question)
	default:
		return out, false
	}
	return out, err == nil
}

func msgToAPI(m *Msg) api.AssistantMessage {
	out := api.AssistantMessage{Id: m.ID, Role: api.AssistantMessageRole(m.Role), Status: api.AssistantMessageStatus(m.Status),
		Parts: make([]api.AssistantPart, 0, len(m.Parts)), CreatedAt: m.CreatedAt, ErrorCode: nonEmpty(m.ErrorCode)}
	for _, p := range m.Parts {
		if part, ok := partToAPI(p); ok {
			out.Parts = append(out.Parts, part)
		}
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
		part, _ := partToAPI(*x)
		return part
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
	if h.svc.o.Files != nil {
		out.Limits.MaxFiles, out.Limits.MaxFileBytes = ptr(MaxFiles), ptr(int64(MaxFileBytes))
	}
	out.ReadsImages = in.Sees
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
	waits, err := h.svc.waiting(r.Context(), principal.From(r.Context()), rows)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	for _, t := range rows {
		x := threadToAPI(t)
		x.Waiting = ptr(waits[t.ID])
		out = append(out, x)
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
	list := make([]*Msg, 0, len(msgs))
	for _, m := range msgs {
		list = append(list, msgOf(m))
	}
	if h.svc.o.Files != nil {
		if err := h.svc.o.Files.refresh(r.Context(), principal.From(r.Context()), list); err != nil {
			h.fail(w, r, err)
			return
		}
	}
	for _, m := range list {
		out.Messages = append(out.Messages, msgToAPI(m))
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
	e := Edit{Title: in.Title, Icon: (*string)(in.Icon), Color: in.Color, Release: in.AutoLook != nil && *in.AutoLook}
	t, err := h.svc.EditThread(r.Context(), principal.From(r.Context()), id, e)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, threadToAPI(t))
}

// SuggestAssistantThreadLook implements api.ServerInterface.
func (h *Handler) SuggestAssistantThreadLook(w http.ResponseWriter, r *http.Request, id api.ThreadId) {
	var in api.SuggestAssistantThreadLookJSONRequestBody
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	t, err := h.svc.SuggestLook(r.Context(), principal.From(r.Context()), id, in.Again != nil && *in.Again)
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

// fileLocale is the language of prepared files: the member's own, or the
// chat's.
func fileLocale[T ~string](l *T, chat string) string {
	if l != nil && slices.Contains(paper.Languages, string(*l)) {
		return string(*l)
	}
	return chat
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
		msg := Input{Text: in.Text, Locale: locale(loc), Page: page, FileLocale: fileLocale(in.FileLocale, locale(loc))}
		if in.FileIds != nil {
			msg.Files = *in.FileIds
		}
		return h.svc.Send(r.Context(), principal.From(r.Context()), id, msg, emit)
	})
}

// AnswerAssistantQuestion implements api.ServerInterface.
func (h *Handler) AnswerAssistantQuestion(w http.ResponseWriter, r *http.Request, id api.ThreadId, questionID api.QuestionId) {
	var in api.AssistantAnswerInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	a := Answer{OptionIDs: in.OptionIds}
	if in.Other != nil {
		a.Other = *in.Other
	}
	if in.Page != nil {
		a.Page = *in.Page
	}
	var loc *string
	if in.Locale != nil {
		l := string(*in.Locale)
		loc = &l
	}
	a.Locale = locale(loc)
	a.FileLocale = fileLocale(in.FileLocale, a.Locale)
	h.stream(w, r, func(emit Emit) error {
		return h.svc.AnswerQuestion(r.Context(), principal.From(r.Context()), id, questionID, a, emit)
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
		return h.svc.Decide(r.Context(), principal.From(r.Context()), id, callID, in.Approve,
			Input{Locale: locale(loc), FileLocale: fileLocale(in.FileLocale, locale(loc))}, emit)
	})
}

// ── Files ─────────────────────────────────────────────────────────────────

func (h *Handler) file(w http.ResponseWriter, r *http.Request, status int, f FileRef, err error) {
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, status, fileToAPI(f))
}

// UploadAssistantFile implements api.ServerInterface.
func (h *Handler) UploadAssistantFile(w http.ResponseWriter, r *http.Request, p api.UploadAssistantFileParams) {
	f, err := h.svc.o.Files.Upload(r.Context(), principal.From(r.Context()), p.Filename, r.Body)
	h.file(w, r, http.StatusCreated, f, err)
}

// GetAssistantFile implements api.ServerInterface.
func (h *Handler) GetAssistantFile(w http.ResponseWriter, r *http.Request, id api.AssistantFileId) {
	f, err := h.svc.o.Files.Get(r.Context(), principal.From(r.Context()), id)
	h.file(w, r, http.StatusOK, refOf(f), err)
}

// DeleteAssistantFile implements api.ServerInterface.
func (h *Handler) DeleteAssistantFile(w http.ResponseWriter, r *http.Request, id api.AssistantFileId) {
	if err := h.svc.o.Files.Remove(r.Context(), principal.From(r.Context()), id); err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}

// DownloadAssistantFile implements api.ServerInterface.
func (h *Handler) DownloadAssistantFile(w http.ResponseWriter, r *http.Request, id api.AssistantFileId) {
	f, err := h.svc.o.Files.Open(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	disposition := "attachment"
	if extract.IsPicture(f.MimeType) {
		disposition = "inline"
	}
	if err := storage.Serve(w, r, h.svc.o.Files.o.Stores.Private, *f.StorageKey, storage.ServeOptions{ContentType: f.MimeType,
		ContentDisposition: storage.DispositionHeader(disposition, f.Name), CacheControl: "private, no-store"}); err != nil {
		h.fail(w, r, err)
	}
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
