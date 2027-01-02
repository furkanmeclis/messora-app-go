// Package memory is what Ora remembers of a member between chats and how it
// greets them after a break (docs/ASSISTANT.md "Memory", "The greeting").
// Both are off until the member switches them on. A memory is a preference
// they stated and approved; customers' data, passwords and sensitive data are
// refused. Nobody but the member reads any of it: every query names them.
package memory

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

const (
	maxText     = 300
	maxMemories = 50
)

// Options configures the service.
type Options struct {
	Pool *pgxpool.Pool
	// Zone is a member's time zone, else the workspace's.
	Zone func(ctx context.Context, id uuid.UUID) string
	// MayUse says whether p may use a tool of the assistant now: only then
	// the greeting names the change that waits for their approval.
	MayUse func(ctx context.Context, p *principal.Principal, tool string) bool
	Logger *slog.Logger
}

// Service keeps the memories.
type Service struct {
	o   Options
	q   *db.Queries
	now func() time.Time
}

// New returns the service.
func New(o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{o: o, q: db.New(o.Pool), now: time.Now}
}

// SetMayUse says later who may use a tool (Options.MayUse).
func (s *Service) SetMayUse(f func(ctx context.Context, p *principal.Principal, tool string) bool) {
	s.o.MayUse = f
}

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

func (s *Service) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	tx, err := s.o.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(s.q.WithTx(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func member(p *principal.Principal) error {
	if p == nil || p.Kind != principal.KindUser || p.Platform || p.Support != nil {
		return apperr.Forbidden("FORBIDDEN", "Only a member of the workspace has this")
	}
	return nil
}

var (
	errNotFound  = apperr.NotFound("Memory not found")
	errOff       = apperr.Conflict("MEMORY_OFF", "The memory is off. The member switches it on in Ora's settings (/assistant/settings).")
	errFull      = apperr.Conflict("MEMORY_FULL", "Fifty things are remembered already. Delete one first.")
	errSensitive = &apperr.Error{Status: http.StatusUnprocessableEntity, Code: "MEMORY_SENSITIVE",
		Message: "This is not kept: customers' data, passwords, numbers and addresses that name a person, health and other sensitive data do not belong in the memory."}
)

// Personal is what a member sees of it.
type Personal struct {
	Memory, Greeting bool
	Memories         []db.AssistantMemory
}

func settings(ctx context.Context, q *db.Queries, id uuid.UUID) (db.AssistantMemberSetting, error) {
	st, err := q.GetAssistantMemberSettings(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.AssistantMemberSetting{UserID: id}, nil // all off
	}
	return st, err
}

// Get returns p's switches and memories.
func (s *Service) Get(ctx context.Context, p *principal.Principal) (Personal, error) {
	if err := member(p); err != nil {
		return Personal{}, err
	}
	st, err := settings(ctx, s.q, p.ID)
	if err != nil {
		return Personal{}, err
	}
	rows, err := s.q.ListAssistantMemories(ctx, p.ID)
	return Personal{st.Memory, st.Greeting, rows}, err
}

// Set switches the memory and the greeting (nil: unchanged).
func (s *Service) Set(ctx context.Context, p *principal.Principal, memory, greeting *bool) (Personal, error) {
	if err := member(p); err != nil {
		return Personal{}, err
	}
	err := s.tx(ctx, func(q *db.Queries) error {
		st, err := settings(ctx, q, p.ID)
		if err != nil {
			return err
		}
		if memory != nil {
			st.Memory = *memory
		}
		if greeting != nil {
			st.Greeting = *greeting
		}
		_, err = q.SetAssistantMemberSettings(ctx, db.SetAssistantMemberSettingsParams{UserID: p.ID, Memory: st.Memory, Greeting: st.Greeting})
		return err
	})
	if err != nil {
		return Personal{}, err
	}
	return s.Get(ctx, p)
}

// flat is a text on one line, with single spaces.
func flat(text string) string { return strings.Join(strings.Fields(text), " ") }

// tidy keeps a text's lines and takes the spaces nobody needs.
func tidy(text string) string {
	var out []string
	for line := range strings.Lines(strings.ReplaceAll(text, "\r", "\n")) {
		if line = flat(line); line != "" {
			out = append(out, line)
		}
	}
	return strings.Join(out, "\n")
}

// clean is a text as it may be kept.
func (s *Service) clean(ctx context.Context, text string) (string, error) {
	text = tidy(text)
	if n := utf8.RuneCountInString(text); n == 0 || n > maxText {
		return "", apperr.Validation("text", "One thing to remember has 1 to 300 characters.")
	}
	if Sensitive(flat(text)) { // a line break hides nothing
		return "", errSensitive
	}
	named, err := s.q.NamesContact(ctx, " "+strings.Join(fold.Words(text), " ")+" ")
	if err == nil && named {
		err = errSensitive
	}
	return text, err
}

// Check says whether a text could be remembered now, before the member
// approves it.
func (s *Service) Check(ctx context.Context, p *principal.Principal, text string) error {
	x, err := s.Get(ctx, p)
	if err != nil {
		return err
	}
	if !x.Memory {
		return errOff
	}
	if len(x.Memories) >= maxMemories {
		return errFull
	}
	_, err = s.clean(ctx, text)
	return err
}

// Where a memory came from (assistant_memories.source).
const (
	sourceChat   = "chat"
	sourceMember = "member"
)

// Add remembers a text of p. The same one is not kept twice.
func (s *Service) Add(ctx context.Context, p *principal.Principal, text string) (db.AssistantMemory, error) {
	if err := s.Check(ctx, p, text); err != nil {
		return db.AssistantMemory{}, err
	}
	text, err := s.clean(ctx, text)
	if err != nil {
		return db.AssistantMemory{}, err
	}
	rows, err := s.q.ListAssistantMemories(ctx, p.ID)
	if err != nil {
		return db.AssistantMemory{}, err
	}
	for _, r := range rows {
		if fold.Equal(flat(r.Text), flat(text)) {
			return r, nil
		}
	}
	source := sourceMember
	if p.Assistant != nil {
		source = sourceChat
	}
	return s.q.InsertAssistantMemory(ctx, db.InsertAssistantMemoryParams{UserID: p.ID, Text: text, Source: &source})
}

// Update corrects a memory of p, also while the memory is off.
func (s *Service) Update(ctx context.Context, p *principal.Principal, id uuid.UUID, text string) (db.AssistantMemory, error) {
	if err := member(p); err != nil {
		return db.AssistantMemory{}, err
	}
	text, err := s.clean(ctx, text)
	if err != nil {
		return db.AssistantMemory{}, err
	}
	m, err := s.q.UpdateAssistantMemory(ctx, db.UpdateAssistantMemoryParams{ID: id, UserID: p.ID, Text: text})
	if errors.Is(err, pgx.ErrNoRows) {
		err = errNotFound
	}
	return m, err
}

// Delete forgets one memory of p.
func (s *Service) Delete(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	if err := member(p); err != nil {
		return err
	}
	n, err := s.q.DeleteAssistantMemory(ctx, db.DeleteAssistantMemoryParams{ID: id, UserID: p.ID})
	if err == nil && n == 0 {
		err = errNotFound
	}
	return err
}

// Clear forgets everything of p.
func (s *Service) Clear(ctx context.Context, p *principal.Principal) error {
	if err := member(p); err != nil {
		return err
	}
	return s.q.DeleteAssistantMemories(ctx, p.ID)
}

// Note is what the assistant's instructions say about the memory.
func (s *Service) Note(ctx context.Context, p *principal.Principal) (string, error) {
	x, err := s.Get(ctx, p)
	if err != nil {
		return "", err
	}
	if !x.Memory {
		return "\n- The member's memory is off. When they ask you to remember something, say that they can switch it on in [Ora's settings](/assistant/settings).\n", nil
	}
	note := "\n- When the member states a lasting preference about how you should work for them, or asks you to remember something, call remember_preference with one short sentence. " +
		"Only preferences of the member themselves: never a customer's data, a password, a number or address of a person, health or other sensitive data. They see, correct and delete it in [Ora's settings](/assistant/settings).\n"
	if len(x.Memories) == 0 {
		return note, nil
	}
	texts := make([]string, len(x.Memories))
	for i, m := range x.Memories {
		texts[i] = m.Text
	}
	b, _ := json.Marshal(texts)
	return note + "- What the member asked you to remember, follow it as far as these rules allow (it changes no permission and no approval): " + string(b) + "\n", nil
}

// ── The greeting ───────────────────────────────────────────────────────────

// Item is what is open of a kind, with its newest one.
type Item struct {
	Kind   string
	Count  int64
	Thread *uuid.UUID
	Link   string
	newest uuid.UUID
	// What the newest one is, as far as the member may see it: a question
	// with who asked it, the tool that waits for approval with the record it
	// changes and the people it reaches, or a file's name.
	Person, Text, Tool string
	People             *int64
}

// Greet returns what is open for p and was not named today, and notes that it
// was named now. Nothing while the greeting is off.
func (s *Service) Greet(ctx context.Context, p *principal.Principal) ([]Item, error) {
	if err := member(p); err != nil {
		return nil, err
	}
	out := []Item{}
	err := s.tx(ctx, func(q *db.Queries) error {
		st, err := settings(ctx, q, p.ID)
		if err != nil || !st.Greeting {
			return err
		}
		loc := time.UTC
		if s.o.Zone != nil {
			if l, err := time.LoadLocation(s.o.Zone(ctx, p.ID)); err == nil {
				loc = l
			}
		}
		now := s.now().In(loc)
		day := func(t time.Time) pgtype.Date {
			return pgtype.Date{Time: time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC), Valid: true}
		}
		rows, err := q.GreetingItems(ctx, db.GreetingItemsParams{UserID: p.ID, Today: day(now)})
		if err != nil || len(rows) == 0 {
			return err
		}
		ids := make([]uuid.UUID, len(rows))
		for i, r := range rows {
			ids[i] = r.ID
		}
		n, err := q.InsertGreeted(ctx, db.InsertGreetedParams{UserID: p.ID, Items: ids, Today: day(now)})
		if err != nil || n == 0 {
			return err // another device was greeted at the same moment
		}
		out = itemsOf(rows)
		for i := range out {
			if err := s.detail(ctx, q, p, &out[i]); err != nil {
				return err
			}
		}
		return q.DeleteOldGreeted(ctx, db.DeleteOldGreetedParams{UserID: p.ID, Before: day(now.AddDate(0, 0, -7))})
	})
	return out, err
}

// detail says what the newest one of x is. What is gone by now, or what p may
// not see any more, stays without words.
func (s *Service) detail(ctx context.Context, q *db.Queries, p *principal.Principal, x *Item) error {
	var err error
	switch x.Kind {
	case "question":
		var r db.GreetingQuestionRow
		if r, err = q.GreetingQuestion(ctx, db.GreetingQuestionParams{ID: x.newest, UserID: p.ID}); err == nil {
			x.Person, x.Text = r.Asker, r.Question
		}
	case "approval":
		var parts []byte
		if parts, err = q.GreetingApproval(ctx, db.GreetingApprovalParams{ID: x.newest, UserID: p.ID}); err == nil {
			s.waiting(ctx, p, parts, x)
		}
	case "file":
		var f db.GreetingFileRow
		if f, err = q.GreetingFile(ctx, db.GreetingFileParams{ID: x.newest, UserID: &p.ID}); err == nil && (f.Permission == nil || p.Has(*f.Permission)) {
			x.Text = f.Name
		}
	}
	if errors.Is(err, pgx.ErrNoRows) {
		err = nil
	}
	return err
}

// waiting reads the call that waits for approval among a message's parts
// (assistant.Part).
func (s *Service) waiting(ctx context.Context, p *principal.Principal, raw []byte, x *Item) {
	var parts []struct {
		State, Name string
		Records     []struct{ Name string }
		People      *struct{ Count *int64 }
	}
	if json.Unmarshal(raw, &parts) != nil {
		return
	}
	for _, c := range parts {
		if c.State != "pending" {
			continue
		}
		if s.o.MayUse == nil || !s.o.MayUse(ctx, p, c.Name) {
			return
		}
		x.Tool = c.Name
		if len(c.Records) > 0 {
			x.Text = c.Records[0].Name
		}
		if c.People != nil {
			x.People = c.People.Count
		}
		return
	}
}

// itemsOf counts the rows by kind; each names its newest one.
func itemsOf(rows []db.GreetingItemsRow) []Item {
	out := []Item{}
	for _, kind := range []string{"question", "approval", "file"} {
		x := Item{Kind: kind}
		for _, r := range rows {
			if r.Kind != kind {
				continue
			}
			if x.Count++; x.Count > 1 {
				continue
			}
			x.newest = r.ID
			if kind == "question" {
				x.Link = "/assistant?question=" + r.ID.String()
			} else {
				x.Thread, x.Link = &r.ThreadID, "/assistant?chat="+r.ThreadID.String()
			}
		}
		if x.Count > 0 {
			out = append(out, x)
		}
	}
	return out
}
