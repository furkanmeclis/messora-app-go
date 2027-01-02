package assistant

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apiguard"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Event is one server-sent event of a run.
type Event struct {
	Name string
	Data any
}

// Emit sends an event to the member (the handler writes it to the
// stream); it must not block for long.
type Emit func(Event)

// Input is a member's message.
type Input struct {
	Text   string
	Locale string
	Page   string
	// FileLocale is the language of prepared files.
	FileLocale string
	// Files are uploads the message carries.
	Files []uuid.UUID
}

// Msg is a stored message as the run works on it.
type Msg struct {
	ID           uuid.UUID
	ThreadID     uuid.UUID
	Role         string
	Parts        []Part
	Status       string
	ErrorCode    string
	Model        string
	Steps        int
	ToolCalls    int
	InputTokens  int64
	OutputTokens int64
	Credits      int64
	Cost         *big.Rat
	CreatedAt    time.Time
}

func msgOf(m db.AssistantMessage) *Msg {
	out := &Msg{ID: m.ID, ThreadID: m.ThreadID, Role: m.Role, Parts: decodeParts(m.Parts), Status: m.Status,
		Steps: int(m.Steps), ToolCalls: int(m.ToolCalls), InputTokens: m.InputTokens, OutputTokens: m.OutputTokens,
		Credits: m.Credits, CreatedAt: m.CreatedAt}
	if m.ErrorCode != nil {
		out.ErrorCode = *m.ErrorCode
	}
	if m.Model != nil {
		out.Model = *m.Model
	}
	if m.Cost.Valid {
		if f, err := m.Cost.Value(); err == nil {
			if str, ok := f.(string); ok {
				out.Cost, _ = new(big.Rat).SetString(str)
			}
		}
	}
	return out
}

// MsgOf exposes a stored message to the handler.
func MsgOf(m db.AssistantMessage) *Msg { return msgOf(m) }

func (m *Msg) costString() *string {
	if m.Cost == nil {
		return nil
	}
	s := m.Cost.FloatString(6)
	return &s
}

func nonEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func (s *Service) insertMsg(ctx context.Context, q *db.Queries, m *Msg) error {
	steps, calls := int64(m.Steps), int64(m.ToolCalls)
	row, err := q.InsertAssistantMessage(ctx, db.InsertAssistantMessageParams{ThreadID: m.ThreadID, Role: m.Role,
		Parts: encodeParts(m.Parts), Status: m.Status, ErrorCode: nonEmpty(m.ErrorCode), Model: nonEmpty(m.Model),
		Steps: steps, ToolCalls: calls, InputTokens: m.InputTokens, OutputTokens: m.OutputTokens, Credits: m.Credits,
		Cost: m.costString()})
	if err != nil {
		return err
	}
	m.ID, m.CreatedAt = row.ID, row.CreatedAt
	return q.TouchAssistantThread(ctx, m.ThreadID)
}

func (s *Service) saveMsg(ctx context.Context, q *db.Queries, m *Msg) error {
	steps, calls := int64(m.Steps), int64(m.ToolCalls)
	return q.UpdateAssistantMessage(ctx, db.UpdateAssistantMessageParams{ID: m.ID, Parts: encodeParts(m.Parts), Status: m.Status,
		ErrorCode: nonEmpty(m.ErrorCode), Model: nonEmpty(m.Model), Steps: steps, ToolCalls: calls,
		InputTokens: m.InputTokens, OutputTokens: m.OutputTokens, Credits: m.Credits, Cost: m.costString()})
}

// ── Starting and continuing a run ─────────────────────────────────────────

// session is a member's run: who, in which workspace, with which tools.
type session struct {
	p      *principal.Principal
	plan   *entitlements.Plan
	tools  []*mcp.Tool
	byName map[string]*mcp.Tool
	locale string
	page   string
	thread db.AssistantThread
	// fileLocale is the language of the files the assistant prepares.
	fileLocale string
	// memberLocale is the language of the member's profile.
	memberLocale string
}

// noteLocale is the language of the assistant's own notes. The panel and the
// app ask for Turkish or English only; a member who uses one of the other
// four has it in their profile.
func (s *session) noteLocale() string {
	if s.locale == "en" && s.memberLocale != "" && s.memberLocale != "tr" {
		return s.memberLocale
	}
	return s.locale
}

// prepare checks the member, the rate and the AI service before a run and
// marks the thread as running. done must be called when the run ends.
func (s *Service) prepare(ctx context.Context, p *principal.Principal, threadID uuid.UUID) (*session, func(), error) {
	if err := member(p); err != nil {
		return nil, nil, err
	}
	t, err := s.thread(ctx, p, threadID)
	if err != nil {
		return nil, nil, err
	}
	plan, err := s.plan(ctx)
	if err != nil {
		return nil, nil, err
	}
	if plan != nil {
		if err := plan.Require(entitlements.AIAssistant); err != nil {
			return nil, nil, err
		}
	}
	if err := s.rate(ctx, p); err != nil {
		return nil, nil, err
	}
	if _, err := s.o.Model.AssistantReady(ctx); err != nil {
		return nil, nil, refusal(err)
	}
	if err := s.busyByItself(ctx, t); err != nil {
		return nil, nil, err
	}
	if _, busy := s.running.LoadOrStore(threadID, true); busy {
		return nil, nil, apperr.Conflict("ASSISTANT_BUSY", "The assistant is still answering in this thread")
	}
	sess := &session{p: p, plan: plan, thread: t, byName: map[string]*mcp.Tool{}}
	if u, err := s.q.GetUserByID(ctx, p.ID); err == nil {
		sess.memberLocale = u.Locale
	}
	sess.tools = s.ToolSet(p, plan)
	if ai.IsUnattended(ctx) {
		sess.tools = withoutRoutines(sess.tools)
	}
	for _, tool := range sess.tools {
		sess.byName[tool.Name] = tool
	}
	return sess, func() { s.running.Delete(threadID) }, nil
}

// rate bounds the runs of a member and of the workspace per minute.
func (s *Service) rate(ctx context.Context, p *principal.Principal) error {
	if s.o.Limiter == nil || ai.IsUnattended(ctx) {
		return nil
	}
	for _, c := range []struct {
		key string
		n   int
	}{{"rl:assistant:user:" + p.ID.String(), runsPerMinutePerMember}, {"rl:assistant:tenant", runsPerMinutePerTenant}} {
		res, err := s.o.Limiter.AllowRaw(ctx, tenant.RedisKey(ctx, c.key), ratelimit.PerMinute(c.n))
		if err != nil {
			s.o.Logger.WarnContext(ctx, "assistant rate limiter unavailable", "err", err)
			return nil
		}
		if !res.Allowed {
			return apperr.RateLimited("ASSISTANT_RATE_LIMITED", "Too many questions in a minute: wait a moment", res.RetryAfter)
		}
	}
	return nil
}

// Send stores the member's message and runs the assistant on it.
// Calls still waiting for approval in the thread are cancelled first (the
// member moved on). The user message is emitted before the run starts.
func (s *Service) Send(ctx context.Context, p *principal.Principal, threadID uuid.UUID, in Input, emit Emit) error {
	text := strings.TrimSpace(in.Text)
	if len(in.Files) > MaxFiles || len(in.Files) > 0 && s.o.Files == nil {
		return apperr.Validation("file_ids", fmt.Sprintf("A message carries at most %d files", MaxFiles))
	}
	if text == "" && len(in.Files) == 0 || utf8.RuneCountInString(text) > MaxMessageLength {
		return apperr.Validation("text", fmt.Sprintf("Write a message of at most %d characters", MaxMessageLength))
	}
	return s.start(ctx, p, threadID, in, emit, func(*Msg) (string, error) { return text, nil })
}

// Answer is a member's answer to a question of the assistant.
type Answer struct {
	OptionIDs  []string
	Other      string
	Locale     string
	Page       string
	FileLocale string
}

// AnswerQuestion stores the member's choice as their own message and runs
// the assistant on it. Only the open question of the newest turn takes an
// answer, once. A choice approves nothing: a tool that changes something
// still waits on its own card.
func (s *Service) AnswerQuestion(ctx context.Context, p *principal.Principal, threadID uuid.UUID, questionID string, a Answer, emit Emit) error {
	return s.start(ctx, p, threadID, Input{Locale: a.Locale, Page: a.Page, FileLocale: a.FileLocale}, emit, func(last *Msg) (string, error) {
		if last != nil {
			for i := range last.Parts {
				if q := last.Parts[i].question(); q != nil && last.Parts[i].ID == questionID {
					return q.answer(a)
				}
			}
		}
		return "", apperr.Conflict("ASSISTANT_QUESTION_CLOSED", "This question no longer takes an answer")
	})
}

// answer checks a choice, locks the question and returns the choice in
// words.
func (q *Question) answer(a Answer) (string, error) {
	if q.State != QuestionOpen {
		return "", apperr.Conflict("ASSISTANT_QUESTION_CLOSED", "This question no longer takes an answer")
	}
	other := strings.TrimSpace(a.Other)
	if other != "" && !q.AllowOther {
		return "", apperr.Validation("other", "Choose one of the options")
	}
	if utf8.RuneCountInString(other) > maxOtherRunes {
		return "", apperr.Validation("other", fmt.Sprintf("Write at most %d characters", maxOtherRunes))
	}
	var words, chosen []string
	for _, o := range q.Options {
		if slices.Contains(a.OptionIDs, o.ID) {
			chosen, words = append(chosen, o.ID), append(words, o.Label)
		}
	}
	for _, id := range a.OptionIDs {
		if !slices.Contains(chosen, id) {
			return "", apperr.Validation("option_ids", "Choose from the options of the question")
		}
	}
	n := len(chosen)
	if other != "" {
		words = append(words, other)
	}
	if len(words) == 0 {
		return "", apperr.Validation("option_ids", "Choose an option")
	}
	if q.Kind != "multiple" && (n > 1 || n == 1 && other != "") {
		return "", apperr.Validation("option_ids", "Choose one option")
	}
	q.State, q.Selected, q.Other = QuestionAnswered, chosen, other
	return strings.Join(words, ", "), nil
}

// start stores a message of the member and runs the assistant on it. compose
// is the message's text; it may change the newest turn (last, nil in a new
// chat), whose waiting calls and questions close after it.
func (s *Service) start(ctx context.Context, p *principal.Principal, threadID uuid.UUID, in Input, emit Emit, compose func(last *Msg) (string, error)) error {
	sess, done, err := s.prepare(ctx, p, threadID)
	if err != nil {
		return err
	}
	defer done()
	sess.locale, sess.page, sess.fileLocale = in.Locale, cleanPage(in.Page), in.FileLocale
	user := &Msg{ThreadID: threadID, Role: "user", Status: StatusComplete}
	reply := &Msg{ThreadID: threadID, Role: "assistant", Status: StatusComplete}
	var closed *Msg // the turn the message closed
	err = s.tx(ctx, func(q *db.Queries) error {
		var m *Msg
		last, err := q.LastAssistantMessage(ctx, threadID)
		if err == nil {
			last, err = q.LockAssistantMessage(ctx, db.LockAssistantMessageParams{ID: last.ID, ThreadID: threadID})
			m = msgOf(last)
		}
		if err != nil {
			if !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
			m = nil
		}
		text, err := compose(m)
		if err != nil {
			return err
		}
		files, err := sendFiles(ctx, q, p.ID, threadID, in.Files)
		if err != nil {
			return err
		}
		if user.Parts = files; text != "" {
			user.Parts = append(user.Parts, Part{Type: PartText, Text: text})
		} else {
			text = files[0].File.Name // names the chat
		}
		// The member moved on: calls that still wait never run, and a
		// question closes (an answered one stays answered).
		if m != nil {
			if closeParts(m.Parts) || m.Status == StatusPendingApproval || answered(m.Parts) {
				closed = m
				if m.Status == StatusPendingApproval {
					m.Status = StatusComplete
				}
				if err := s.saveMsg(ctx, q, m); err != nil {
					return err
				}
			}
		}
		if err := s.insertMsg(ctx, q, user); err != nil {
			return err
		}
		if err := q.TitleAssistantThread(ctx, db.TitleAssistantThreadParams{ID: threadID, Title: titleOf(text)}); err != nil {
			return err
		}
		return s.insertMsg(ctx, q, reply)
	})
	if err != nil {
		return err
	}
	emit(Event{"message", user})
	if closed != nil {
		emit(Event{"updated", map[string]any{"message": closed}})
	}
	emit(Event{"start", map[string]any{"message_id": reply.ID}})
	return s.loop(ctx, sess, reply, emit)
}

// answered reports whether parts hold an answered question.
func answered(parts []Part) bool {
	for i := range parts {
		if q := parts[i].question(); q != nil && q.State == QuestionAnswered {
			return true
		}
	}
	return false
}

// Decide approves or denies a pending tool call. An approved call runs as
// the member; once no call of the message is pending the run continues.
func (s *Service) Decide(ctx context.Context, p *principal.Principal, threadID uuid.UUID, callID string, approve bool, in Input, emit Emit) error {
	sess, done, err := s.prepare(ctx, p, threadID)
	if err != nil {
		return err
	}
	defer done()
	sess.locale, sess.fileLocale = in.Locale, in.FileLocale
	var m *Msg
	idx := -1
	err = s.tx(ctx, func(q *db.Queries) error {
		last, err := q.LastAssistantMessage(ctx, threadID)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Tool call not found")
		}
		if err != nil {
			return err
		}
		row, err := q.LockAssistantMessage(ctx, db.LockAssistantMessageParams{ID: last.ID, ThreadID: threadID})
		if err != nil {
			return err
		}
		m = msgOf(row)
		for i, part := range m.Parts {
			if part.Type == PartTool && part.ID == callID {
				idx = i
			}
		}
		if idx < 0 {
			return apperr.NotFound("Tool call not found")
		}
		if m.Parts[idx].State != StatePending {
			return apperr.Conflict("ASSISTANT_NOT_PENDING", "This action was already decided")
		}
		if approve {
			if tool := sess.byName[m.Parts[idx].Name]; tool != nil && tool.FreeOnly {
				v, mobile, err := clientAppVersion(ctx, q, p)
				if err != nil {
					return err
				}
				if err := approvalNeedsUpdate(v, mobile, tool, &m.Parts[idx]); err != nil {
					return err
				}
			}
			m.Parts[idx].State = StateRunning
		} else {
			m.Parts[idx].State = StateDenied
		}
		return s.saveMsg(ctx, q, m)
	})
	if err != nil {
		return err
	}
	emit(Event{"start", map[string]any{"message_id": m.ID}})
	part := &m.Parts[idx]
	tool := sess.byName[part.Name]
	switch {
	case !approve:
		s.hooks.audit(ctx, sess, actionToolDenied, part, nil, 0)
	case tool == nil:
		// The role or the plan changed since the call was proposed.
		part.State, part.Result = StateError, errorJSON("FORBIDDEN", "This tool is no longer available to you")
	case tool.FreeOnly && !cardMatchesCall(part):
		// The member approved the declaration on the card; a call that
		// accepts another version does not run.
		part.State, part.Result = StateError, errorJSON("PRIVACY_DECLARATION_CHANGED",
			"The privacy declaration shown is not the one this call accepts: read the extension again with get_extension and propose the install again")
	default:
		emit(Event{"tool", part})
		s.execute(ctx, sess, tool, part)
	}
	emit(Event{"tool", part})
	if pending(m.Parts) {
		m.Status = StatusPendingApproval
		if err := s.save(ctx, m); err != nil {
			return err
		}
		emit(Event{"done", map[string]any{"message": m}})
		return nil
	}
	m.Status = StatusComplete
	if err := s.save(ctx, m); err != nil {
		return err
	}
	return s.loop(ctx, sess, m, emit)
}

func (s *Service) save(ctx context.Context, m *Msg) error { return s.hooks.save(ctx, m) }

func (s *Service) saveDB(ctx context.Context, m *Msg) error {
	return s.saveMsg(context.WithoutCancel(ctx), s.q, m)
}

func cleanPage(p string) string {
	p = strings.TrimSpace(p)
	if !strings.HasPrefix(p, "/") || utf8.RuneCountInString(p) > 200 || strings.ContainsAny(p, "\n\r\"") {
		return ""
	}
	return p
}

func errorJSON(code, message string) string {
	b, _ := json.Marshal(map[string]any{"error": map[string]string{"code": code, "message": message}})
	return string(b)
}

// ── The loop ───────────────────────────────────────────────────────────────

// historyDB is the thread's earlier turns for the model (before m).
func (s *Service) historyDB(ctx context.Context, threadID, before uuid.UUID) ([]ai.Message, error) {
	size := int32(historyMessages + 1)
	if ai.IsUnattended(ctx) {
		size = 2 // the job's own message and its answer
	}
	rows, err := s.q.ListAssistantMessages(ctx, db.ListAssistantMessagesParams{ThreadID: threadID, PageSize: size})
	if err != nil {
		return nil, err
	}
	var out []ai.Message
	files := map[int][]Part{}
	for _, r := range rows {
		if r.ID == before {
			break
		}
		if r.Role == "assistant" && r.Status == StatusError && len(decodeParts(r.Parts)) == 0 {
			continue
		}
		parts := decodeParts(r.Parts)
		if given := slices.DeleteFunc(slices.Clone(parts), func(p Part) bool { return p.Type != PartFile }); r.Role == "user" && len(given) > 0 {
			files[len(out)] = given
		}
		out = append(out, turnMessages(r.Role, parts, historyResultChars)...)
	}
	if len(files) > 0 && s.o.Files != nil {
		if err := s.attach(ctx, threadID, out, files); err != nil {
			return nil, err
		}
	}
	// The model's conversation starts with the member.
	for len(out) > 0 && out[0].Role != ai.RoleUser {
		out = out[1:]
	}
	return out, nil
}

// partsDB are the thread's tool calls before a message, oldest first.
func (s *Service) partsDB(ctx context.Context, threadID, before uuid.UUID) ([]Part, error) {
	rows, err := s.q.ListAssistantMessages(ctx, db.ListAssistantMessagesParams{ThreadID: threadID, PageSize: threadMessages})
	if err != nil {
		return nil, err
	}
	var out []Part
	for _, r := range rows {
		if r.ID == before {
			break
		}
		for _, p := range decodeParts(r.Parts) {
			if p.Type == PartTool {
				out = append(out, p)
			}
		}
	}
	return out, nil
}

// display runs one of the assistant's own display tools. A question stands
// alone: not beside another one, nor beside a call that waits for approval.
func (s *Service) display(ctx context.Context, sess *session, m *Msg, part *Part, waits bool) error {
	if part.Name == toolQuestion && (waits || asks(m.Parts)) {
		part.State, part.Result = StateError, errorJSON("NOT_NOW", "Ask one question at a time, and not beside an action that waits for approval")
		return nil
	}
	switch part.Name {
	case toolReadFile:
		return s.readFile(ctx, m.ThreadID, part)
	case toolPrepareFile:
		return s.prepareFile(ctx, sess, part)
	}
	res := results{allowed: func(name string) bool { return sess.byName[name] != nil || name == toolReadFile }}
	if part.Name != toolQuestion {
		earlier, err := s.hooks.parts(ctx, m.ThreadID, m.ID)
		if err != nil {
			return err
		}
		res.parts = append(earlier, m.Parts...)
	}
	show(part, res)
	return nil
}

// aiTools describes tools to the model.
func aiTools(tools []*mcp.Tool) []ai.Tool {
	out := make([]ai.Tool, 0, len(tools)+2)
	for _, t := range tools {
		var params map[string]any
		_ = json.Unmarshal(t.Schema(), &params)
		desc := t.Description()
		switch {
		case !t.ChangesNothing():
			desc = strings.TrimSpace(desc + " (Changes data: runs after the member approves it in the panel.)")
		case !t.ReadOnly():
			desc = strings.TrimSpace(desc + " (Changes nothing, but runs after the member approves it in the panel.)")
		}
		out = append(out, ai.Tool{Name: t.Name, Description: desc, Parameters: params})
	}
	return out
}

// offer is what a model call may use: the member's tools that fit the
// conversation (chooseTools), the assistant's own and, always, the two that
// work with files.
func (s *Service) offer(sess *session, hist []ai.Message, m *Msg) []ai.Tool {
	some := len(sess.tools) > 0
	var out []ai.Tool
	var closed []string
	if some {
		var chosen []*mcp.Tool
		chosen, closed = chooseTools(sess.tools, topicOf(hist, m.Parts, sess.page))
		out = aiTools(chosen)
	}
	out = append(out, displayTools(some)...)
	if s.o.Files != nil {
		out = append(out, readFileTool)
		if some {
			out = append(out, prepareFileTool())
		}
	}
	if some {
		out = append(out, readMoreTool)
	}
	if len(closed) > 0 {
		out = append(out, openTool(sess.tools, closed))
	}
	return out
}

func (s *Service) workspaceName(ctx context.Context) string {
	if s.o.Tenants == nil {
		return ""
	}
	info, err := s.o.Tenants.ByID(ctx, tenant.ID(ctx))
	if err != nil {
		return ""
	}
	return info.Name
}

// loop runs model steps on m until the model answers without tools, a
// write tool waits for approval, or a budget ends the run.
func (s *Service) loop(ctx context.Context, sess *session, m *Msg, emit Emit) error {
	ctx, cancel := context.WithTimeout(ctx, maxRunDuration)
	defer cancel()
	hist, err := s.hooks.history(ctx, m.ThreadID, m.ID)
	if err != nil {
		return s.fail(ctx, m, "INTERNAL", err, emit)
	}
	system := systemPrompt(promptContext{Workspace: s.workspaceName(ctx), Member: sess.p.Name, Role: roleName(sess.p),
		Locale: sess.locale, Page: sess.page, Now: s.o.Now(), Tools: len(sess.tools)})
	system += s.personalPrompt(ctx, sess)
	note := s.colleagueNote(ctx, sess)
	// An answer cut at the output limit that the next call goes on with, and
	// how often that happened in this run.
	var cont *unfinished
	continued := 0
	cutShort := func(code string) error {
		return s.finish(ctx, m, StatusComplete, code, closeFence(m.Parts)+limitNote(sess.noteLocale(), "cut"), emit)
	}
	for {
		if m.Steps >= MaxSteps {
			if cont != nil {
				return cutShort("MAX_STEPS")
			}
			return s.finish(ctx, m, StatusComplete, "MAX_STEPS", limitNote(sess.noteLocale(), "steps"), emit)
		}
		if m.InputTokens+m.OutputTokens >= maxRunTokens {
			if cont != nil {
				return cutShort("TOKEN_BUDGET")
			}
			return s.finish(ctx, m, StatusComplete, "TOKEN_BUDGET", limitNote(sess.noteLocale(), "tokens"), emit)
		}
		step := lastStep(m.Parts) + 1
		msgs := append(withNote(slices.Clone(hist), note), turnMessages("assistant", m.Parts, maxResultChars)...)
		textIdx, before := -1, ""
		if cont != nil {
			msgs = append(msgs, ai.Message{Role: ai.RoleUser, Text: cont.note()})
			if textIdx = cont.text; textIdx >= 0 {
				before = m.Parts[textIdx].Text
			}
		}
		join, streamed := newJoiner(before), false
		add := func(d string) {
			if d == "" {
				return
			}
			if textIdx < 0 {
				m.Parts = append(m.Parts, Part{Type: PartText, Step: step})
				textIdx = len(m.Parts) - 1
			}
			m.Parts[textIdx].Text += d
			emit(Event{"text", map[string]any{"delta": d}})
		}
		onText := func(d string) {
			streamed = true
			add(join.write(d))
		}
		res, err := s.o.Model.Assist(ctx, ai.Request{System: system, Messages: msgs, Tools: s.offer(sess, hist, m), MaxTokens: maxStepOutput}, onText)
		m.Steps++
		m.InputTokens += res.Usage.TotalInput()
		m.OutputTokens += res.Usage.OutputTokens
		m.Credits += res.Credits
		if res.Cost != nil {
			if c, ok := new(big.Rat).SetString(*res.Cost); ok {
				if m.Cost == nil {
					m.Cost = new(big.Rat)
				}
				m.Cost.Add(m.Cost, c)
			}
		}
		if res.Model != "" {
			m.Model = res.Model
		}
		if streamed {
			add(join.flush())
			// The answer's text is the provider's final word. A call that
			// failed or was stopped has none: what was streamed stays.
			if res.Text != "" && textIdx >= 0 {
				m.Parts[textIdx].Text = before + withoutRepetition(before, res.Text)
			}
		} else {
			add(withoutRepetition(before, res.Text))
		}
		if err != nil {
			if ctx.Err() != nil {
				code := "CANCELLED"
				note := ""
				if errors.Is(ctx.Err(), context.DeadlineExceeded) {
					code, note = "TIME_BUDGET", closeFence(m.Parts)+limitNote(sess.noteLocale(), "cut")
				}
				return s.finish(ctx, m, StatusCancelled, code, note, emit)
			}
			return s.fail(ctx, m, errorCode(err), err, emit)
		}
		if res.StopReason == ai.StopMaxTokens {
			// Whichever call was cut, none of this answer's runs: the last one
			// may look whole and not be.
			cut := len(res.ToolCalls) > 0
			wrote := textIdx >= 0 && m.Parts[textIdx].Text != before
			if continued >= maxContinuations {
				return cutShort(codeOutputLimit)
			}
			continued++
			cont = &unfinished{text: textIdx, call: cut, empty: !cut && !wrote}
			if err := s.save(ctx, m); err != nil {
				return err
			}
			continue
		}
		cont = nil
		if len(res.ToolCalls) == 0 {
			return s.finish(ctx, m, StatusComplete, "", "", emit)
		}
		// Calls of this step that will wait for approval.
		waits := slices.ContainsFunc(res.ToolCalls, func(c ai.ToolCall) bool {
			t := sess.byName[c.Name]
			return t != nil && !t.ReadOnly() && !brokenCall(c)
		})
		for _, call := range res.ToolCalls {
			part := Part{Type: PartTool, Step: step, ID: call.ID, Name: call.Name, Args: normArgs(call.Arguments), Signature: call.Signature}
			if part.ID == "" {
				part.ID = "call_" + strconv.Itoa(step) + "_" + strconv.Itoa(len(m.Parts))
			}
			if brokenCall(call) {
				part.State, part.Result = StateError, errorJSON("INVALID_ARGUMENTS", "The arguments are not a complete JSON object: nothing ran. Make the call again")
				if t := sess.byName[call.Name]; t != nil {
					part.Title = t.Title
				}
				m.Parts = append(m.Parts, part)
				emit(Event{"tool", &m.Parts[len(m.Parts)-1]})
				m.ToolCalls++
				continue
			}
			if isDisplayTool(call.Name) {
				if err := s.display(ctx, sess, m, &part, waits); err != nil {
					return s.fail(ctx, m, "INTERNAL", err, emit)
				}
				m.Parts = append(m.Parts, part)
				if part.View != nil {
					emit(Event{"part", &m.Parts[len(m.Parts)-1]})
				}
				m.ToolCalls++
				continue
			}
			tool := sess.byName[call.Name]
			own := ownTools[call.Name]
			if own != "" {
				part.Title, part.State = own, StateRunning
			} else if tool == nil {
				part.State, part.Result = StateError, errorJSON("UNKNOWN_TOOL", "There is no tool "+quote(call.Name)+" for this member")
			} else {
				part.Title, part.Write = tool.Title, !tool.ChangesNothing()
				part.State = StateRunning
				if !tool.ReadOnly() {
					part.State = StatePending
					var prep mcp.Preparation
					if tool.Name == toolAskColleague && s.hooks.ask != nil {
						if refused := s.hooks.ask(ctx, sess, part.Args); refused != "" {
							prep.Refusal = &mcp.Outcome{Text: refused, IsError: true}
						}
					} else {
						prep = s.prepareCall(ctx, sess, tool, &part)
					}
					if prep.Refusal != nil {
						part.State, part.Result = StateError, cut(prep.Refusal.Text, maxResultChars)
					}
					part.Extension = prep.Extension
					if part.State == StatePending {
						part.Records = s.records(ctx, sess, tool, &part)
						part.People, part.Cost = prep.People, prep.Cost
					}
				}
			}
			m.Parts = append(m.Parts, part)
			p := &m.Parts[len(m.Parts)-1]
			switch {
			case own != "": // nobody sees it (partToAPI), so nothing is sent
				s.executeOwn(ctx, sess, m.Parts, hist, p)
			case p.State == StateRunning:
				emit(Event{"tool", p})
				s.execute(ctx, sess, tool, p)
				emit(Event{"tool", p})
			default:
				emit(Event{"tool", p})
			}
			m.ToolCalls++
		}
		if ctx.Err() != nil {
			return s.finish(ctx, m, StatusCancelled, "CANCELLED", "", emit)
		}
		if pending(m.Parts) {
			return s.finish(ctx, m, StatusPendingApproval, "", "", emit)
		}
		if asks(m.Parts) {
			return s.finish(ctx, m, StatusComplete, "", "", emit)
		}
		if err := s.save(ctx, m); err != nil {
			return err
		}
	}
}

// normArgs keeps a call's arguments as a JSON object.
func normArgs(a json.RawMessage) json.RawMessage {
	var v map[string]any
	if len(a) == 0 || json.Unmarshal(a, &v) != nil || v == nil {
		return json.RawMessage("{}")
	}
	return a
}

// execute runs a tool for the member, in-process through the API guard,
// and stores its outcome on the part. A write tool is audited.
func (s *Service) execute(ctx context.Context, sess *session, tool *mcp.Tool, part *Part) {
	began := time.Now()
	cctx, out := s.invoke(ctx, sess, tool, part.Args)
	part.Millis = max(1, time.Since(began).Milliseconds())
	part.State = StateDone
	switch {
	case out.IsError:
		part.State = StateError
		part.Result = cut(out.Text, maxResultChars)
	case tool.ReadOnly():
		part.Result = piece(out.Text, part.ID, 0, maxResultChars, listNote(out.Structured))
	default:
		part.Result = cut(out.Text, maxResultChars)
	}
	if !tool.ReadOnly() && out.Status != 0 {
		s.hooks.audit(cctx, sess, actionToolCall, part, tool, out.Status)
	}
}

// invoke runs a tool as the member. Every tool call is the member's own,
// marked as the assistant's (audit via=assistant), with the member's session
// budget.
func (s *Service) invoke(ctx context.Context, sess *session, tool *mcp.Tool, raw json.RawMessage) (context.Context, mcp.Outcome) {
	var args map[string]any
	_ = json.Unmarshal(raw, &args)
	if args == nil {
		args = map[string]any{}
	}
	cctx := asMember(ctx, sess)
	return cctx, s.o.Tools.Invoke(cctx, tool, args)
}

// ownTools are the assistant's own tools with their titles. They change
// nothing and reach nothing the member's tools do not.
var ownTools = map[string]string{toolOpenTools: "Load more tools", toolReadMore: "Read on in a long result"}

// executeOwn runs one of the assistant's own tools.
func (s *Service) executeOwn(ctx context.Context, sess *session, parts []Part, hist []ai.Message, part *Part) {
	ok := true
	switch part.Name {
	case toolOpenTools:
		part.Result, ok = openedResult(sess.tools, openArgs(part.Args))
	case toolReadMore:
		part.Result, ok = s.readMore(ctx, sess, parts, hist, part.Args)
	}
	part.State = StateDone
	if !ok {
		part.State = StateError
	}
}

// readMore answers the next piece of an earlier read, run again as the
// member. A call that changed something is never repeated.
func (s *Service) readMore(ctx context.Context, sess *session, parts []Part, hist []ai.Message, raw json.RawMessage) (string, bool) {
	var a readMoreArgs
	if json.Unmarshal(raw, &a) != nil || a.Result == "" || a.From < 1 {
		return errorJSON("VALIDATION_ERROR", "Give result and from as the cut note names them"), false
	}
	name, args, ok := findCall(a.Result, parts, hist)
	tool := sess.byName[name]
	if !ok || tool == nil || !tool.ReadOnly() {
		return errorJSON("NOT_READABLE", "There is no such result to read on in: call the tool again"), false
	}
	_, out := s.invoke(ctx, sess, tool, args)
	if out.IsError {
		return cut(out.Text, maxResultChars), false
	}
	return piece(out.Text, a.Result, a.From, maxResultChars, listNote(out.Structured)), true
}

// asMember marks ctx as the member's own call through the assistant.
func asMember(ctx context.Context, sess *session) context.Context {
	d := *sess.p
	d.Assistant = &principal.Assistant{ThreadID: sess.thread.ID}
	return apiguard.WithDelegate(principal.With(ctx, &d), &d)
}

// prepareCall checks a call that changes data as the member before it waits
// for approval (mcp.Service.Prepare).
func (s *Service) prepareCall(ctx context.Context, sess *session, tool *mcp.Tool, part *Part) mcp.Preparation {
	if prep, ok := s.checkOwn(ctx, sess, tool, part); ok {
		return prep
	}
	var args map[string]any
	_ = json.Unmarshal(part.Args, &args)
	if args == nil {
		args = map[string]any{}
	}
	return s.o.Tools.Prepare(asMember(ctx, sess), tool, args)
}

// auditTool records an approved (or denied) write tool in the workspace's
// audit log as the member, via the assistant.
func (s *Service) auditTool(ctx context.Context, sess *session, action string, part *Part, tool *mcp.Tool, status int) {
	if principal.From(ctx) == nil || principal.From(ctx).Assistant == nil {
		d := *sess.p
		d.Assistant = &principal.Assistant{ThreadID: sess.thread.ID}
		ctx = principal.With(ctx, &d)
	}
	changes := map[string]any{"tool": part.Name}
	if tool != nil {
		changes["operation"], changes["status"] = tool.Op, status
		var args map[string]any
		_ = json.Unmarshal(part.Args, &args)
		for _, name := range tool.PathParams() {
			if id, err := uuid.Parse(fmt.Sprint(args[name])); err == nil {
				changes["target_id"] = id.String()
				break
			}
		}
	}
	id := sess.thread.ID
	err := s.tx(context.WithoutCancel(ctx), func(q *db.Queries) error {
		return audit.RecordInTenant(ctx, q, audit.Entry{Action: action, EntityType: entityThread, EntityID: &id, Changes: changes})
	})
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "audit assistant tool call", "tool", part.Name, "err", err)
	}
}

// finish stores the run's end and sends it.
func (s *Service) finish(ctx context.Context, m *Msg, status, code, note string, emit Emit) error {
	if note != "" {
		m.Parts = append(m.Parts, Part{Type: PartText, Step: lastStep(m.Parts) + 1, Text: note})
		emit(Event{"text", map[string]any{"delta": note}})
	}
	m.Status, m.ErrorCode = status, code
	if err := s.save(ctx, m); err != nil {
		return err
	}
	emit(Event{"done", map[string]any{"message": m}})
	return nil
}

// fail stores a failed run; the member sees the code (never the
// provider's message, which may name the key's account).
func (s *Service) fail(ctx context.Context, m *Msg, code string, err error, emit Emit) error {
	s.o.Logger.WarnContext(ctx, "assistant run failed", "thread_id", m.ThreadID, "message_id", m.ID, "code", code,
		"error_kind", ai.KindOf(err))
	m.Status, m.ErrorCode = StatusError, code
	if serr := s.save(ctx, m); serr != nil {
		return serr
	}
	emit(Event{"error", map[string]any{"code": code, "message": errorMessage(code)}})
	emit(Event{"done", map[string]any{"message": m}})
	return nil
}

// errorCode is the code a failed model call is stored with.
func errorCode(err error) string {
	switch ai.KindOf(err) {
	case ai.KindCreditsExhausted:
		return "AI_CREDITS_EXHAUSTED"
	case ai.KindDisabled:
		return "AI_DISABLED"
	case ai.KindNotConfigured:
		return "ASSISTANT_NOT_CONFIGURED"
	case ai.KindRateLimited, ai.KindOverloaded:
		return "AI_BUSY"
	case ai.KindRefusal:
		return "AI_REFUSED"
	case "":
		return "INTERNAL"
	}
	return "AI_UNAVAILABLE"
}

func errorMessage(code string) string {
	switch code {
	case "AI_CREDITS_EXHAUSTED":
		return "The workspace's AI credits are used up."
	case "AI_BUSY":
		return "The AI provider is busy: try again in a moment."
	case "AI_REFUSED":
		return "The model declined to answer."
	case "AI_DISABLED":
		return "AI is turned off for the workspace."
	}
	return "The assistant could not answer: try again."
}

// limitNotes end a run that reached a limit: steps, the size of the whole
// answer (tokens), or an answer that stops in the middle (cut).
//
//nolint:misspell // six languages
var limitNotes = map[string]map[string]string{
	"steps": {
		"tr": "%d adımdan sonra durdum. Devam etmemi isterseniz yazın.",
		"en": "I stopped after %d steps. Ask me to continue if you need more.",
		"de": "Ich habe nach %d Schritten angehalten. Schreiben Sie mir, wenn ich weitermachen soll.",
		"fr": "Je me suis arrêté après %d étapes. Écrivez-moi si je dois continuer.",
		"es": "Me detuve después de %d pasos. Escríbame si quiere que siga.",
		"it": "Mi sono fermato dopo %d passaggi. Scrivimi se devo continuare.",
	},
	"tokens": {
		"tr": "Durdum: bu yanıt boyut sınırına ulaştı. Daha dar bir soru sorun.",
		"en": "I stopped: this answer reached its size limit. Ask a narrower question.",
		"de": "Ich habe angehalten: Diese Antwort hat ihre Größengrenze erreicht. Stellen Sie eine engere Frage.",
		"fr": "Je me suis arrêté : cette réponse a atteint sa taille limite. Posez une question plus précise.",
		"es": "Me detuve: esta respuesta alcanzó su límite de tamaño. Haga una pregunta más concreta.",
		"it": "Mi sono fermato: questa risposta ha raggiunto il limite di dimensione. Fai una domanda più mirata.",
	},
	"cut": {
		"tr": "Bu yanıt uzunluk sınırında kesildi, tamamlanmadı. Kalanı için “devam et” yazın.",
		"en": "This answer was cut at the length limit and is not complete. Write “continue” for the rest.",
		"de": "Diese Antwort wurde an der Längengrenze abgeschnitten und ist nicht vollständig. Schreiben Sie „weiter“ für den Rest.",
		"fr": "Cette réponse a été coupée à la limite de longueur et n’est pas complète. Écrivez « continue » pour la suite.",
		"es": "Esta respuesta se cortó en el límite de longitud y no está completa. Escriba «continúa» para ver el resto.",
		"it": "Questa risposta è stata tagliata al limite di lunghezza e non è completa. Scrivi “continua” per il resto.",
	},
}

// limitNote is a note of limitNotes in locale.
func limitNote(locale, which string) string {
	note, ok := limitNotes[which][locale]
	if !ok {
		note = limitNotes[which]["tr"]
	}
	if which == "steps" {
		note = fmt.Sprintf(note, MaxSteps)
	}
	return "\n\n_" + note + "_"
}
