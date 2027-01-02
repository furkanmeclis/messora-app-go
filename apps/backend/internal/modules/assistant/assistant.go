// Package assistant is the in-panel AI assistant
// (docs/ASSISTANT.md): a chat of a member with an AI model that works in
// the workspace with the MCP server's tools, as the member.
//
// The model runs on Messora's AI keys (the platform settings choose its
// provider and model) and every model call is paid with the workspace's
// AI credits (ai.Service.Assist). Tools are the MCP catalogue's
// (internal/modules/mcp): the same role, plan and pack filtering and the
// same exclusion of critical operations; each call runs in-process through
// the API guard as the member (apiguard.WithDelegate), audited with
// via=assistant. Read tools run at once; a tool that changes something
// waits for the member's explicit approval in the panel.
package assistant

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/colleagues"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Limits of a run and of the stored history.
const (
	// MaxSteps bounds the model calls of one run (a tool round trip is a
	// step).
	MaxSteps = 8
	// MaxMessageLength is the longest message a member can send.
	MaxMessageLength = 4000
	// maxRunDuration and maxRunTokens are the run's time and token budgets.
	maxRunDuration = 4 * time.Minute
	maxRunTokens   = 600_000
	// maxStepOutput caps what one model call writes, thinking included: a
	// model that thinks first may use half of a small limit before the first
	// word. It is a ceiling, not a length: the prompt asks for brief answers,
	// and only what is written is paid. A model that allows less gets its own
	// limit (ai.Service.Assist).
	maxStepOutput = 8192
	// historyMessages is how many earlier turns the model sees.
	historyMessages = 30
	// maxResultChars bounds a tool result given to the model and stored;
	// older turns' results are cut further (historyResultChars).
	maxResultChars     = 24_000
	historyResultChars = 2_000
	// maxThreads per member; older threads are removed.
	maxThreads = 200
	// threadMessages is how many of a thread's newest messages are read.
	threadMessages = 200
	// Run rates: per member and per workspace.
	runsPerMinutePerMember = 10
	runsPerMinutePerTenant = 60
	titleLength            = 60
)

// Audit actions.
const (
	actionToolCall   = "assistant.tool_call"
	actionToolDenied = "assistant.tool_denied"
	entityThread     = "assistant_thread"
)

// Model is the AI service as the assistant uses it (ai.Service).
type Model interface {
	Assist(ctx context.Context, req ai.Request, onText func(string)) (ai.Result, error)
	AssistantReady(ctx context.Context) (string, error)
	AssistantSees(ctx context.Context) *bool
}

// Tools runs catalogue tools in-process (mcp.Service).
type Tools interface {
	Catalogue() *mcp.Catalogue
	Invoke(ctx context.Context, t *mcp.Tool, args map[string]any) mcp.Outcome
	// Prepare checks a call before it waits for approval: a refused call
	// never reaches the member, an extension's privacy declaration goes on
	// the approval card.
	Prepare(ctx context.Context, t *mcp.Tool, args map[string]any) mcp.Preparation
}

// Colleagues are the questions a member asks others through Ora
// (colleagues.Service).
type Colleagues interface {
	Check(ctx context.Context, p *principal.Principal, a colleagues.Ask) error
	Questions(ctx context.Context, p *principal.Principal, thread *uuid.UUID) ([]colleagues.Question, error)
	EndThread(ctx context.Context, tx pgx.Tx, thread uuid.UUID) error
}

// Tenants names a tenant (tenant.Resolver).
type Tenants interface {
	ByID(ctx context.Context, id uuid.UUID) (tenant.Info, error)
}

// Options configures the service.
type Options struct {
	Pool    *pgxpool.Pool
	Model   Model
	Tools   Tools
	Plans   entitlements.Provider
	Tenants Tenants
	Limiter *ratelimit.Limiter
	// Files keeps what members give and what the assistant prepares (nil:
	// no files).
	Files *Files
	// Colleagues carries questions to other members (nil: none).
	Colleagues Colleagues
	// Routines is what Ora does by itself, Memory what it remembers of a
	// member (nil: none).
	Routines Routines
	Memory   Memory
	Logger   *slog.Logger
	Now      func() time.Time
}

// Service is the assistant.
type Service struct {
	o Options
	q *db.Queries

	// running marks threads with a run in progress (one at a time per
	// thread; the panel has one tab per thread at most).
	running sync.Map
	hooks   runHooks
}

// runHooks are the loop's storage (unit tests replace them).
type runHooks struct {
	save    func(ctx context.Context, m *Msg) error
	history func(ctx context.Context, threadID, before uuid.UUID) ([]ai.Message, error)
	audit   func(ctx context.Context, sess *session, action string, part *Part, tool *mcp.Tool, status int)
	// parts are the chat's tool calls before a message, for the charts and
	// tables that show their answers.
	parts func(ctx context.Context, threadID, before uuid.UUID) ([]Part, error)
	// ask refuses a question to a colleague that would not be sent (nil: none).
	ask func(ctx context.Context, sess *session, args json.RawMessage) string
	// member is the name of a member of the workspace.
	member func(ctx context.Context, id string) string
}

// New returns the service.
func New(o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	if o.Now == nil {
		o.Now = time.Now
	}
	s := &Service{o: o, q: db.New(o.Pool)}
	s.hooks = runHooks{save: s.saveDB, history: s.historyDB, audit: s.auditTool, parts: s.partsDB, ask: s.checkAsk, member: s.memberName}
	return s
}

func (s *Service) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	return s.txWith(ctx, func(_ pgx.Tx, q *db.Queries) error { return fn(q) })
}

func (s *Service) txWith(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	t, err := s.o.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = t.Rollback(ctx) }()
	if err := fn(t, s.q.WithTx(t)); err != nil {
		return err
	}
	return t.Commit(ctx)
}

func (s *Service) plan(ctx context.Context) (*entitlements.Plan, error) {
	if s.o.Plans == nil {
		return nil, nil
	}
	p, err := entitlements.For(ctx, s.o.Plans)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// member checks that p may use the assistant at all: a member of the
// workspace in their own session (support sessions spend nothing of the
// workspace's credits and change nothing for it).
func member(p *principal.Principal) error {
	switch {
	case p == nil || p.Kind != principal.KindUser || p.Platform:
		return apperr.Forbidden("FORBIDDEN", "The assistant is for members of the workspace")
	case p.Support != nil:
		return apperr.Forbidden("ASSISTANT_SUPPORT_SESSION", "The assistant is not available in support sessions")
	}
	return nil
}

// ToolSet is the catalogue's tools the member may use now. Tools for
// connected apps only (the ready-made automations) are left out.
func (s *Service) ToolSet(p *principal.Principal, plan *entitlements.Plan) []*mcp.Tool {
	var out []*mcp.Tool
	for _, t := range s.o.Tools.Catalogue().Tools() {
		if !t.NotForAssistant && t.Usable(p, plan) {
			out = append(out, t)
		}
	}
	return out
}

// MayUse reports whether the member may use a tool of the assistant now.
func (s *Service) MayUse(ctx context.Context, p *principal.Principal, name string) bool {
	plan, err := s.plan(ctx)
	if err != nil {
		return false
	}
	t, ok := s.o.Tools.Catalogue().Tool(name)
	return ok && !t.NotForAssistant && t.Usable(p, plan)
}

// ── Threads ────────────────────────────────────────────────────────────────

// ErrNotFound is an unknown thread (or another member's).
var ErrNotFound = apperr.NotFound("Thread not found")

func (s *Service) thread(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.AssistantThread, error) {
	t, err := s.q.GetAssistantThread(ctx, db.GetAssistantThreadParams{ID: id, UserID: p.ID})
	if errors.Is(err, pgx.ErrNoRows) {
		return t, ErrNotFound
	}
	return t, err
}

func cleanTitle(t string) (string, error) {
	t = strings.Join(strings.Fields(t), " ")
	if utf8.RuneCountInString(t) > 200 {
		return "", apperr.Validation("title", "The title is at most 200 characters")
	}
	return t, nil
}

// CreateThread starts a thread; a member keeps the newest maxThreads.
func (s *Service) CreateThread(ctx context.Context, p *principal.Principal, title string) (db.AssistantThread, error) {
	if err := member(p); err != nil {
		return db.AssistantThread{}, err
	}
	title, err := cleanTitle(title)
	if err != nil {
		return db.AssistantThread{}, err
	}
	var t db.AssistantThread
	err = s.tx(ctx, func(q *db.Queries) error {
		if t, err = q.InsertAssistantThread(ctx, db.InsertAssistantThreadParams{UserID: p.ID, Title: title}); err != nil {
			return err
		}
		n, err := q.CountAssistantThreads(ctx, p.ID)
		if err != nil || n <= maxThreads {
			return err
		}
		return q.DeleteOldestAssistantThreads(ctx, db.DeleteOldestAssistantThreadsParams{OwnerID: p.ID, Keep: maxThreads})
	})
	return t, err
}

// ListThreads returns the member's threads, most recently used first.
func (s *Service) ListThreads(ctx context.Context, p *principal.Principal, cursor string, limit int) ([]db.AssistantThread, string, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	params := db.ListAssistantThreadsParams{UserID: p.ID, PageSize: int32(limit + 1)} //nolint:gosec // bounded above
	if cursor != "" {
		at, id, ok := decodeCursor(cursor)
		if !ok {
			return nil, "", apperr.Validation("cursor", "Invalid cursor")
		}
		params.BeforeAt, params.BeforeID = &at, &id
	}
	rows, err := s.q.ListAssistantThreads(ctx, params)
	if err != nil {
		return nil, "", err
	}
	next := ""
	if len(rows) > limit {
		rows = rows[:limit]
		last := rows[len(rows)-1]
		next = encodeCursor(last.UpdatedAt, last.ID)
	}
	return rows, next, nil
}

func encodeCursor(at time.Time, id uuid.UUID) string {
	return base64.RawURLEncoding.EncodeToString([]byte(at.UTC().Format(time.RFC3339Nano) + "|" + id.String()))
}

func decodeCursor(c string) (time.Time, uuid.UUID, bool) {
	raw, err := base64.RawURLEncoding.DecodeString(c)
	if err != nil {
		return time.Time{}, uuid.Nil, false
	}
	a, b, ok := strings.Cut(string(raw), "|")
	if !ok {
		return time.Time{}, uuid.Nil, false
	}
	at, err := time.Parse(time.RFC3339Nano, a)
	if err != nil {
		return time.Time{}, uuid.Nil, false
	}
	id, err := uuid.Parse(b)
	return at, id, err == nil
}

// Thread returns a thread with its newest 200 messages.
func (s *Service) Thread(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.AssistantThread, []db.AssistantMessage, error) {
	t, err := s.thread(ctx, p, id)
	if err != nil {
		return t, nil, err
	}
	msgs, err := s.q.ListAssistantMessages(ctx, db.ListAssistantMessagesParams{ThreadID: id, PageSize: threadMessages})
	return t, msgs, err
}

// RenameThread changes a thread's title.
func (s *Service) RenameThread(ctx context.Context, p *principal.Principal, id uuid.UUID, title string) (db.AssistantThread, error) {
	title, err := cleanTitle(title)
	if err != nil {
		return db.AssistantThread{}, err
	}
	t, err := s.q.RenameAssistantThread(ctx, db.RenameAssistantThreadParams{ID: id, UserID: p.ID, Title: title})
	if errors.Is(err, pgx.ErrNoRows) {
		return t, ErrNotFound
	}
	return t, err
}

// DeleteThread removes a thread, its messages and its files.
func (s *Service) DeleteThread(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	return s.txWith(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if s.o.Colleagues != nil {
			if _, err := q.GetAssistantThread(ctx, db.GetAssistantThreadParams{ID: id, UserID: p.ID}); errors.Is(err, pgx.ErrNoRows) {
				return ErrNotFound
			} else if err != nil {
				return err
			}
			if err := s.o.Colleagues.EndThread(ctx, tx, id); err != nil {
				return err
			}
		}
		n, err := q.DeleteAssistantThread(ctx, db.DeleteAssistantThreadParams{ID: id, UserID: p.ID})
		if err != nil {
			return err
		}
		if n == 0 {
			return ErrNotFound
		}
		return sweepSoon(ctx, tx)
	})
}

// titleOf names a thread after its first message.
func titleOf(text string) string {
	t := strings.Join(strings.Fields(text), " ")
	if utf8.RuneCountInString(t) <= titleLength {
		return t
	}
	r := []rune(t)[:titleLength]
	if i := strings.LastIndex(string(r), " "); i > titleLength/2 {
		return strings.TrimSpace(string(r)[:i]) + "…"
	}
	return string(r) + "…"
}

// ── Availability ───────────────────────────────────────────────────────────

// Info is the assistant's state for a member.
type Info struct {
	Available bool
	Reason    string
	InPlan    bool
	Model     string
	Tools     []*mcp.Tool
	// Sees reports whether the model sees pictures; nil = unknown.
	Sees *bool
}

// Reasons the assistant cannot answer (api.AssistantInfoReason).
const (
	ReasonNotInPlan        = "not_in_plan"
	ReasonAIDisabled       = "ai_disabled"
	ReasonCreditsExhausted = "credits_exhausted"
	ReasonNotConfigured    = "not_configured"
	ReasonSupportSession   = "support_session"
)

// Info reports whether the assistant can answer the member now.
func (s *Service) Info(ctx context.Context, p *principal.Principal) (Info, error) {
	plan, err := s.plan(ctx)
	if err != nil {
		return Info{}, err
	}
	out := Info{InPlan: plan == nil || plan.Has(entitlements.AIAssistant)}
	if p != nil && p.Support == nil && out.InPlan {
		out.Tools = s.ToolSet(p, plan)
	}
	if p != nil && p.Support != nil {
		out.Reason = ReasonSupportSession
		return out, nil
	}
	if !out.InPlan {
		out.Reason = ReasonNotInPlan
		return out, nil
	}
	model, err := s.o.Model.AssistantReady(ctx)
	out.Model = model
	if err != nil {
		r, ok := reasonOf(err)
		if !ok {
			return out, err
		}
		out.Reason = r
		return out, nil
	}
	out.Available, out.Sees = true, s.o.Model.AssistantSees(ctx)
	return out, nil
}

// reasonOf maps the AI service's refusal to a reason.
func reasonOf(err error) (string, bool) {
	switch ai.KindOf(err) {
	case ai.KindNotInPlan:
		return ReasonNotInPlan, true
	case ai.KindDisabled:
		return ReasonAIDisabled, true
	case ai.KindCreditsExhausted:
		return ReasonCreditsExhausted, true
	case ai.KindNotConfigured:
		return ReasonNotConfigured, true
	}
	return "", false
}

// refusal is the API error of a run the AI service refused before it
// started.
func refusal(err error) error {
	switch ai.KindOf(err) {
	case ai.KindNotInPlan:
		// The plan's own refusal: EXTENSION_NOT_ACTIVE when the
		// assistant's extension is not active (preflight F-09).
		var ae *ai.Error
		if errors.As(err, &ae) && ae.Plan != nil {
			return ae.Plan
		}
		return entitlements.ErrFeature(entitlements.AIAssistant)
	case ai.KindDisabled:
		return apperr.Conflict("AI_DISABLED", "AI is turned off for the workspace (Settings → AI)")
	case ai.KindCreditsExhausted:
		return apperr.PaymentRequired("AI_CREDITS_EXHAUSTED", "The workspace's AI credits are used up")
	case ai.KindNotConfigured:
		return apperr.Unavailable("ASSISTANT_NOT_CONFIGURED", "The assistant has no AI model yet")
	}
	return err
}
