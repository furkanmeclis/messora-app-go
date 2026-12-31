// Package colleagues carries a member's question to a colleague and the
// answer back (docs/ASSISTANT.md "Asking a colleague"). A member asks through
// Ora; the colleague answers in their own words, says they do not know or
// names somebody else. Nobody but the two sees a question, and it goes with
// either of them.
//
// The customer a question is about is stored as a reference. Whether the
// colleague may see them follows the inbox's own rule, when it is asked and
// every time it is shown: without it neither the name nor the number nor a
// word of the conversation leaves.
package colleagues

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/presence"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Statuses of a question.
const (
	Waiting   = "waiting"
	Answered  = "answered"
	Unknown   = "unknown"
	Withdrawn = "withdrawn"
	Expired   = "expired"
)

const (
	// RemindAfter is when a colleague who has not answered is reminded, once.
	// Their quiet hours do not count, here and in EndAfter.
	RemindAfter = time.Hour
	// EndAfter is how long after the reminder the asker hears that no answer
	// came.
	EndAfter = 3 * time.Hour

	// maxWaiting is how many questions of one member may wait at a time.
	maxWaiting = 20

	maxQuestion = 1000
	maxAnswer   = 4000
)

// Task types.
const (
	// TypeLook reminds of a question or ends it when its time has come.
	TypeLook = "colleagues:look"
	// TypeSweep does the same for all that are due (a lost task) and removes
	// old ones, every hour.
	TypeSweep = "colleagues:sweep"
)

// LookPayload is the payload of TypeLook.
type LookPayload struct {
	QuestionID uuid.UUID `json:"question_id"`
}

// Event is colleague_question.updated on the channel of either of the two. It
// carries no words: the client reads them with its own rights.
type Event struct {
	realtime.Envelope
	QuestionID uuid.UUID `json:"question_id"`
	ThreadID   uuid.UUID `json:"thread_id,omitzero"`
	Status     string    `json:"status"`
}

// Options configures the service.
type Options struct {
	Pool *pgxpool.Pool
	// Member is a member as their role is now (identity.MemberPrincipal).
	Member func(ctx context.Context, id uuid.UUID) (*principal.Principal, error)
	// Sees reports whether p may read conversation c (the inbox's rule).
	Sees   func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (bool, error)
	Logger *slog.Logger
}

// Service carries the questions.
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
		return apperr.Forbidden("FORBIDDEN", "Only a member of the workspace asks and answers")
	}
	return nil
}

var errNotFound = apperr.NotFound("Question not found")

// ── Colleagues ─────────────────────────────────────────────────────────────

// Colleague is another member. SeesCustomer is set when a conversation was
// asked about.
type Colleague struct {
	db.ListColleaguesRow
	SeesCustomer *bool
}

// matches reports whether every word of text starts a word of name.
func matches(name, text string) bool {
	have := fold.Words(name)
	for _, w := range fold.Words(text) {
		found := false
		for _, h := range have {
			found = found || strings.HasPrefix(h, w)
		}
		if !found {
			return false
		}
	}
	return true
}

// List finds colleagues by name (text empty: all). With a conversation it
// says who may see its customer.
func (s *Service) List(ctx context.Context, p *principal.Principal, text string, conversation *uuid.UUID) ([]Colleague, error) {
	if err := member(p); err != nil {
		return nil, err
	}
	var c *db.Conversation
	if conversation != nil {
		got, err := s.conversation(ctx, s.q, p, *conversation)
		if err != nil {
			return nil, err
		}
		c = &got
	}
	rows, err := s.q.ListColleagues(ctx, db.ListColleaguesParams{Member: p.ID})
	if err != nil {
		return nil, err
	}
	out := []Colleague{}
	for _, r := range rows {
		if !matches(r.Name, text) {
			continue
		}
		x := Colleague{ListColleaguesRow: r}
		if c != nil {
			sees, err := s.sees(ctx, s.q, r.ID, *c)
			if err != nil {
				return nil, err
			}
			x.SeesCustomer = &sees
		}
		out = append(out, x)
	}
	return out, nil
}

// conversation is one the member themselves may read.
func (s *Service) conversation(ctx context.Context, q *db.Queries, p *principal.Principal, id uuid.UUID) (db.Conversation, error) {
	c, err := q.GetConversation(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return c, apperr.NotFound("Conversation not found")
	}
	if err != nil {
		return c, err
	}
	ok, err := s.o.Sees(ctx, q, p, c)
	if err == nil && !ok {
		err = apperr.NotFound("Conversation not found")
	}
	return c, err
}

// sees reports whether a member may read c now. One who may not sign in (an
// ended membership, a missing second factor) sees nothing.
func (s *Service) sees(ctx context.Context, q *db.Queries, id uuid.UUID, c db.Conversation) (bool, error) {
	p, err := s.o.Member(ctx, id)
	if _, refused := apperr.As(err); refused {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return s.o.Sees(ctx, q, p, c)
}

// ── Asking ─────────────────────────────────────────────────────────────────

// Ask is a question to a colleague.
type Ask struct {
	Colleague    uuid.UUID
	Thread       uuid.UUID
	Conversation *uuid.UUID
	Question     string
}

// Check says whether the question could be asked now, before the member
// approves it: the refusal names what to tell them.
func (s *Service) Check(ctx context.Context, p *principal.Principal, a Ask) error {
	_, _, err := s.check(ctx, s.q, p, &a)
	return err
}

func (s *Service) check(ctx context.Context, q *db.Queries, p *principal.Principal, a *Ask) (to db.ListColleaguesRow, about *db.Conversation, err error) {
	if err := member(p); err != nil {
		return to, nil, err
	}
	a.Question = strings.TrimSpace(a.Question)
	if n := utf8.RuneCountInString(a.Question); n == 0 || n > maxQuestion {
		return to, nil, apperr.Validation("question", "A question has 1 to 1000 characters.")
	}
	if a.Colleague == p.ID {
		return to, nil, apperr.Validation("colleague_id", "Choose a colleague, not yourself.")
	}
	rows, err := q.ListColleagues(ctx, db.ListColleaguesParams{Member: p.ID, One: &a.Colleague})
	if err != nil {
		return to, nil, err
	}
	if len(rows) == 0 {
		return to, nil, apperr.NotFound("Colleague not found")
	}
	to = rows[0]
	if !to.TakesQuestions {
		return to, nil, apperr.Conflict("COLLEAGUE_TAKES_NO_QUESTIONS", to.Name+" does not take questions through Ora.")
	}
	if a.Conversation == nil {
		return to, nil, nil
	}
	c, err := s.conversation(ctx, q, p, *a.Conversation)
	if err != nil {
		return to, nil, err
	}
	ok, err := s.sees(ctx, q, a.Colleague, c)
	if err != nil {
		return to, nil, err
	}
	if !ok {
		return to, nil, apperr.Conflict("COLLEAGUE_CANNOT_SEE_CUSTOMER", to.Name+" may not see this customer. Tell the member that nothing about "+
			"the customer goes to them, and ask again without conversation_id: only the member's own question is sent.")
	}
	return to, &c, nil
}

// Ask sends a question. The same one that still waits is not sent twice.
func (s *Service) Ask(ctx context.Context, p *principal.Principal, a Ask) (out Question, err error) {
	var id uuid.UUID
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		to, about, err := s.check(ctx, q, p, &a)
		if err != nil {
			return err
		}
		if _, err := q.GetAssistantThread(ctx, db.GetAssistantThreadParams{ID: a.Thread, UserID: p.ID}); errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Chat not found")
		} else if err != nil {
			return err
		}
		id, err = s.ask(ctx, tx, q, p, a, to, about)
		return err
	})
	if err != nil {
		return out, err
	}
	return s.Get(ctx, p, id)
}

func (s *Service) ask(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, a Ask, to db.ListColleaguesRow, about *db.Conversation) (uuid.UUID, error) {
	same, err := q.SameColleagueQuestion(ctx, db.SameColleagueQuestionParams{AskerID: p.ID, ColleagueID: to.ID, ThreadID: a.Thread, Question: a.Question})
	if err == nil {
		return same.ID, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, err
	}
	n, err := q.CountWaitingColleagueQuestions(ctx, p.ID)
	if err != nil {
		return uuid.Nil, err
	}
	if n >= maxWaiting {
		return uuid.Nil, apperr.Conflict("COLLEAGUE_QUESTIONS_FULL", "Twenty of your questions wait already. Withdraw one first.")
	}
	quiet, err := notify.QuietOf(ctx, q, to.ID)
	if err != nil {
		return uuid.Nil, err
	}
	now := s.now()
	arg := db.InsertColleagueQuestionParams{AskerID: p.ID, ColleagueID: to.ID, ThreadID: a.Thread, Question: a.Question,
		RemindAt: quiet.After(now, RemindAfter), CreatedAt: now}
	arg.ExpiresAt = quiet.After(arg.RemindAt, EndAfter)
	if about != nil {
		arg.ConversationID = &about.ID
	}
	row, err := q.InsertColleagueQuestion(ctx, arg)
	if err != nil {
		return uuid.Nil, err
	}
	for _, at := range []time.Time{row.RemindAt, row.ExpiresAt} {
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeLook), LookPayload{QuestionID: row.ID}, max(at.Sub(now), 0)); err != nil {
			return uuid.Nil, err
		}
	}
	if err := publish(ctx, tx, row); err != nil {
		return uuid.Nil, err
	}
	// Whoever is here sees the card; the others are told.
	if !here(to.Status) {
		if err := s.tell(ctx, tx, row, p.Name, "asked"); err != nil {
			return uuid.Nil, err
		}
	}
	// Who asked whom, never what: only the two read that.
	return row.ID, audit.Record(ctx, q, audit.Entry{Action: "colleague_question.ask", EntityType: "colleague_question", EntityID: &row.ID,
		Changes: map[string]any{"colleague_id": to.ID, "customer": about != nil}})
}

// here reports whether a member of this status looks at the panel or the app.
func here(status string) bool { return status == presence.Available || status == presence.Busy }

func publish(ctx context.Context, tx pgx.Tx, row db.ColleagueQuestion) error {
	ev := Event{Envelope: realtime.NewEnvelope(realtime.TypeColleagueQuestion), QuestionID: row.ID, Status: row.Status}
	if err := realtime.Publish(ctx, tx, realtime.UserChannel(row.ColleagueID), ev); err != nil {
		return err
	}
	ev.ThreadID = row.ThreadID
	return realtime.Publish(ctx, tx, realtime.UserChannel(row.AskerID), ev)
}

// tell notifies the colleague. It holds no word of the question: it stays in
// their list when the question is gone.
func (s *Service) tell(ctx context.Context, tx pgx.Tx, row db.ColleagueQuestion, asker, when string) error {
	return notify.Send(ctx, tx, notify.Event{Kind: notify.AssistantColleagueQuestion, Users: notify.Users(&row.ColleagueID),
		Link: "/assistant?question=" + row.ID.String(), GroupKey: row.ID.String(), Key: "colleague_question:" + row.ID.String() + ":" + when,
		Params: map[string]string{"name": asker}, Data: map[string]string{"colleague_question_id": row.ID.String()}})
}

// ── Reading ────────────────────────────────────────────────────────────────

// Question is a question as one of the two sees it.
type Question struct {
	Row                                     db.ColleagueQuestion
	AskerName, ColleagueName, SuggestedName string
	// Mine: the reader asked it.
	Mine bool
	// CustomerName is set only when the reader may see the customer.
	// CustomerHidden: there is one the reader may not see.
	CustomerName   string
	CustomerHidden bool
	// ColleagueSees and SuggestedSees tell the asker whether that colleague
	// may see the customer (false without one).
	ColleagueSees, SuggestedSees bool
}

func (s *Service) view(ctx context.Context, p *principal.Principal, r db.GetColleagueQuestionRow) (Question, error) {
	row := r.ColleagueQuestion
	out := Question{Row: row, AskerName: r.AskerName, ColleagueName: r.ColleagueName, SuggestedName: r.SuggestedName, Mine: row.AskerID == p.ID}
	if row.ConversationID == nil {
		return out, nil
	}
	c, err := s.conversation(ctx, s.q, p, *row.ConversationID)
	if _, refused := apperr.As(err); refused {
		out.CustomerHidden, out.Row.ConversationID = true, nil
		return out, nil
	}
	if err != nil {
		return out, err
	}
	ct, err := s.q.GetContact(ctx, c.ContactID)
	if errors.Is(err, pgx.ErrNoRows) {
		out.CustomerHidden, out.Row.ConversationID = true, nil
		return out, nil
	}
	if err != nil {
		return out, err
	}
	out.CustomerName = messaging.ContactLabel(ctx, s.q, ct)
	if out.Mine {
		if out.ColleagueSees, err = s.sees(ctx, s.q, row.ColleagueID, c); err != nil {
			return out, err
		}
		if row.SuggestedID != nil {
			out.SuggestedSees, err = s.sees(ctx, s.q, *row.SuggestedID, c)
		}
	}
	return out, err
}

// Get is one question of the two.
func (s *Service) Get(ctx context.Context, p *principal.Principal, id uuid.UUID) (Question, error) {
	if err := member(p); err != nil {
		return Question{}, err
	}
	r, err := s.q.GetColleagueQuestion(ctx, db.GetColleagueQuestionParams{ID: id, Member: p.ID})
	if errors.Is(err, pgx.ErrNoRows) {
		return Question{}, errNotFound
	}
	if err != nil {
		return Question{}, err
	}
	return s.view(ctx, p, r)
}

// Questions lists what waits for the member and what they asked (thread nil),
// or everything they asked in one chat.
func (s *Service) Questions(ctx context.Context, p *principal.Principal, thread *uuid.UUID) ([]Question, error) {
	if err := member(p); err != nil {
		return nil, err
	}
	rows, err := s.q.ListColleagueQuestions(ctx, db.ListColleagueQuestionsParams{Member: p.ID, ThreadID: thread})
	if err != nil {
		return nil, err
	}
	out := make([]Question, 0, len(rows))
	for _, r := range rows {
		v, err := s.view(ctx, p, db.GetColleagueQuestionRow(r))
		if err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, nil
}

// SeeThread notes that the asker read how the questions of a chat ended.
func (s *Service) SeeThread(ctx context.Context, p *principal.Principal, thread uuid.UUID) error {
	if err := member(p); err != nil {
		return err
	}
	_, err := s.q.SeeColleagueQuestions(ctx, db.SeeColleagueQuestionsParams{Member: p.ID, ThreadID: thread})
	return err
}

// ── Answering ──────────────────────────────────────────────────────────────

// settle locks a question that waits, for the member it belongs to, and ends
// it.
func (s *Service) settle(ctx context.Context, p *principal.Principal, id uuid.UUID, asker bool, end func(q *db.Queries, row db.ColleagueQuestion) (db.CloseColleagueQuestionParams, error)) error {
	if err := member(p); err != nil {
		return err
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		row, err := q.LockColleagueQuestion(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		if (asker && row.AskerID != p.ID) || (!asker && row.ColleagueID != p.ID) {
			return errNotFound
		}
		if row.Status != Waiting {
			return apperr.Conflict("COLLEAGUE_QUESTION_CLOSED", "This question no longer waits for an answer.")
		}
		arg, err := end(q, row)
		if err != nil {
			return err
		}
		return s.close(ctx, tx, q, row, arg)
	})
}

// close ends a question that waits, takes its notices back and tells the
// asker, unless they withdrew it.
func (s *Service) close(ctx context.Context, tx pgx.Tx, q *db.Queries, row db.ColleagueQuestion, arg db.CloseColleagueQuestionParams) error {
	now := s.now()
	arg.ID, arg.At = row.ID, &now
	row, err := q.CloseColleagueQuestion(ctx, arg)
	if err != nil {
		return err
	}
	if err := notify.EndGroup(ctx, tx, notify.AssistantColleagueQuestion, row.ID.String()); err != nil {
		return err
	}
	if err := publish(ctx, tx, row); err != nil {
		return err
	}
	if row.Status == Withdrawn {
		return nil
	}
	status, err := q.CurrentMemberStatus(ctx, row.AskerID)
	if err != nil || here(status) {
		return err // the answer appears in their chat
	}
	u, err := q.GetUserByID(ctx, row.ColleagueID)
	if err != nil {
		return err
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.AssistantColleagueAnswer, Users: notify.Users(&row.AskerID),
		Link: "/assistant?chat=" + row.ThreadID.String(), GroupKey: row.ID.String(), Key: "colleague_answer:" + row.ID.String(),
		Params: notify.InLanguages(map[string]string{"name": u.Name}, "headline", headlines[row.Status]),
		Data:   map[string]string{"colleague_question_id": row.ID.String(), "thread_id": row.ThreadID.String()}})
}

// headlines say how a question ended.
var headlines = map[string]map[string]string{
	Answered: {"tr": "Sorunuz yanıtlandı", "en": "Your question was answered", "de": "Ihre Frage wurde beantwortet",
		"es": "Su pregunta tiene respuesta", "fr": "Votre question a reçu une réponse", "it": "La sua domanda ha una risposta"},
	Unknown: {"tr": "Sorunuzun yanıtı bilinmiyor", "en": "Your colleague does not know the answer", "de": "Ihre Kollegin oder Ihr Kollege weiß die Antwort nicht",
		"es": "Su colega no sabe la respuesta", "fr": "Votre collègue ne connaît pas la réponse", "it": "Il collega non conosce la risposta"},
	Expired: {"tr": "Sorunuza yanıt gelmedi", "en": "Your question got no answer", "de": "Ihre Frage blieb ohne Antwort",
		"es": "Su pregunta no tuvo respuesta", "fr": "Votre question est restée sans réponse", "it": "La sua domanda non ha avuto risposta"},
}

// Answer is the colleague's answer, in their own words.
func (s *Service) Answer(ctx context.Context, p *principal.Principal, id uuid.UUID, text string) error {
	text = strings.TrimSpace(text)
	if n := utf8.RuneCountInString(text); n == 0 || n > maxAnswer {
		return apperr.Validation("text", "An answer has 1 to 4000 characters.")
	}
	return s.settle(ctx, p, id, false, func(*db.Queries, db.ColleagueQuestion) (db.CloseColleagueQuestionParams, error) {
		return db.CloseColleagueQuestionParams{Status: Answered, Answer: text}, nil
	})
}

// DoNotKnow ends a question without an answer; suggested is whom the
// colleague names instead. Nothing goes to that person by itself.
func (s *Service) DoNotKnow(ctx context.Context, p *principal.Principal, id uuid.UUID, suggested *uuid.UUID) error {
	return s.settle(ctx, p, id, false, func(q *db.Queries, row db.ColleagueQuestion) (db.CloseColleagueQuestionParams, error) {
		out := db.CloseColleagueQuestionParams{Status: Unknown, SuggestedID: suggested}
		if suggested == nil {
			return out, nil
		}
		if *suggested == row.AskerID || *suggested == row.ColleagueID {
			return out, apperr.Validation("suggested_id", "Name somebody else.")
		}
		rows, err := q.ListColleagues(ctx, db.ListColleaguesParams{Member: p.ID, One: suggested})
		if err == nil && len(rows) == 0 {
			err = apperr.NotFound("Colleague not found")
		}
		return out, err
	})
}

// Withdraw takes a question back.
func (s *Service) Withdraw(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	return s.settle(ctx, p, id, true, func(*db.Queries, db.ColleagueQuestion) (db.CloseColleagueQuestionParams, error) {
		return db.CloseColleagueQuestionParams{Status: Withdrawn}, nil
	})
}

// Forward asks the colleague who was named instead: the asker's own press of
// a button. The customer goes along only when that colleague may see them.
func (s *Service) Forward(ctx context.Context, p *principal.Principal, id uuid.UUID) (Question, error) {
	v, err := s.Get(ctx, p, id)
	if err != nil {
		return v, err
	}
	if !v.Mine || v.Row.Status != Unknown || v.Row.SuggestedID == nil {
		return v, apperr.Conflict("COLLEAGUE_NOBODY_NAMED", "Your colleague named nobody else.")
	}
	a := Ask{Colleague: *v.Row.SuggestedID, Thread: v.Row.ThreadID, Question: v.Row.Question}
	if v.SuggestedSees {
		a.Conversation = v.Row.ConversationID
	}
	return s.Ask(ctx, p, a)
}

// ── Time ───────────────────────────────────────────────────────────────────

// Look reminds of a question or ends it when its time has come.
func (s *Service) Look(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		row, err := q.LockColleagueQuestion(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && row.Status != Waiting) {
			return nil
		}
		if err != nil {
			return err
		}
		now := s.now()
		// Whoever left the workspace answers nothing any more.
		rows, err := q.ListColleagues(ctx, db.ListColleaguesParams{Member: row.AskerID, One: &row.ColleagueID})
		switch {
		case err != nil:
			return err
		case len(rows) == 0 || !now.Before(row.ExpiresAt):
			return s.close(ctx, tx, q, row, db.CloseColleagueQuestionParams{Status: Expired})
		case row.RemindedAt != nil || now.Before(row.RemindAt):
			return nil
		}
		if err := q.RemindColleagueQuestion(ctx, db.RemindColleagueQuestionParams{ID: row.ID, At: &now}); err != nil {
			return err
		}
		u, err := q.GetUserByID(ctx, row.AskerID)
		if err != nil {
			return err
		}
		return s.tell(ctx, tx, row, u.Name, "reminder")
	})
}

// Sweep looks at every question that is due and removes old ones.
func (s *Service) Sweep(ctx context.Context) error {
	ids, err := s.q.ListDueColleagueQuestions(ctx, s.now())
	if err != nil {
		return err
	}
	var errs []error
	for _, id := range ids {
		errs = append(errs, s.Look(ctx, id))
	}
	return errors.Join(append(errs, s.q.DeleteOldColleagueQuestions(ctx))...)
}

// EndThread withdraws what waits in a chat that is deleted, in its
// transaction: the colleagues' cards and notices go too.
func (s *Service) EndThread(ctx context.Context, tx pgx.Tx, thread uuid.UUID) error {
	q := s.q.WithTx(tx)
	rows, err := q.WaitingColleagueQuestionsOfThread(ctx, thread)
	if err != nil {
		return err
	}
	for _, row := range rows {
		if err := s.close(ctx, tx, q, row, db.CloseColleagueQuestionParams{Status: Withdrawn}); err != nil {
			return err
		}
	}
	return nil
}

// ── The member's setting ───────────────────────────────────────────────────

// Takes reports whether the member takes questions through Ora.
func (s *Service) Takes(ctx context.Context, p *principal.Principal) (bool, error) {
	if err := member(p); err != nil {
		return false, err
	}
	refuses, err := s.q.RefusesColleagueQuestions(ctx, p.ID)
	return !refuses, err
}

// SetTakes switches it. Questions that wait already stay.
func (s *Service) SetTakes(ctx context.Context, p *principal.Principal, on bool) error {
	if err := member(p); err != nil {
		return err
	}
	if on {
		return s.q.AcceptColleagueQuestions(ctx, p.ID)
	}
	return s.q.RefuseColleagueQuestions(ctx, p.ID)
}
