package knowledge

import (
	"context"
	"regexp"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/find"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Permissions of the unanswered questions beside PermManage.
const (
	PermRead   = "knowledge.read"
	PermManage = "knowledge.manage"
	// PermAnswer writes answers; without PermManage they wait for approval.
	PermAnswer = "knowledge.answer"
)

// maxLines is how many lines of the list are shown at once, and how many
// are compared for suggestions.
const maxLines = 200

// personal are the parts of a question that could point to a person: an
// e-mail address, a link, and a long number (phone, order, identity, card).
var personal = regexp.MustCompile(`[^\s@]+@[^\s@]+|https?://\S+|\+?\d(?:[\s().-]{0,3}\d){6,}`)

// cleanQuestion is a question as it is kept, and what puts it on one line
// with the same question of others; norm is "" when nothing useful is left.
func cleanQuestion(s string) (question, norm string) {
	question = strings.Join(strings.Fields(personal.ReplaceAllString(s, "…")), " ")
	if r := []rune(question); len(r) > 300 {
		question = strings.TrimSpace(string(r[:300]))
	}
	if len(find.Query(question)) == 0 {
		return question, ""
	}
	return question, sameWords(question)
}

// sameWords is the question without case and the marks at its end: only
// questions equal in this are joined without a person, so that a number, a
// negation, a product or a price always keeps two questions apart.
// Migration 00440 has the same rule in SQL.
func sameWords(q string) string {
	return strings.TrimRight(strings.ToLower(strings.NewReplacer("I", "i", "ı", "i", "İ", "i").Replace(q)), "?!.… ")
}

// Unanswered keeps a question the AI could not answer
// (conversations.Citer) and returns its id (nil: nothing to keep).
func (s *Service) Unanswered(ctx context.Context, conversation, profile uuid.UUID, question string) (*uuid.UUID, error) {
	question, norm := cleanQuestion(question)
	if norm == "" {
		return nil, nil
	}
	p := &profile
	if profile == uuid.Nil {
		p = nil
	}
	id, err := s.q.AddKnowledgeQuestion(ctx, db.AddKnowledgeQuestionParams{ConversationID: conversation, Question: question, Norm: norm, ProfileID: p})
	if err != nil {
		return nil, err
	}
	return &id, nil
}

// Viewer is which conversations a member sees (conversations.Viewer).
type Viewer struct {
	All, None   bool
	DeptMode    bool
	Departments []uuid.UUID
	id          uuid.UUID
}

// viewer is whose conversations count for the caller: all of them for who
// reads the knowledge base, those of their inbox for everybody else.
func (s *Service) viewer(ctx context.Context) (Viewer, error) {
	v := Viewer{All: true}
	if p := principal.From(ctx); p != nil && p.Kind == principal.KindUser && !p.Has(PermRead) && !p.Has(PermManage) && s.o.Viewer != nil {
		var err error
		if v, err = s.o.Viewer(ctx, p); err != nil {
			return v, err
		}
		v.id = p.ID
	}
	v.Departments = append([]uuid.UUID{}, v.Departments...) // never NULL
	return v, nil
}

// QuestionFilter narrows the list.
type QuestionFilter struct {
	// Closed: only the lines closed as not needed, or only the open ones;
	// nil: both.
	Closed *bool
	// Waiting: only lines with an answer that waits for approval.
	Waiting bool
	Query   string
	Profile *uuid.UUID
	topic   *uuid.UUID
}

// Line is one question of the list: what customers asked in one or more
// wordings.
type Line struct {
	db.ListUnansweredQuestionsRow
	// Answer is the team's answer that waits for approval, or the one that
	// was refused last.
	Answer *db.ListKnowledgeAnswersRow
}

// Questions lists what the AI could not answer, most asked first. Who may
// not read the knowledge base sees the questions of the conversations they
// see in the inbox.
func (s *Service) Questions(ctx context.Context, f QuestionFilter) ([]Line, error) {
	return s.lines(ctx, s.q, f)
}

func (s *Service) lines(ctx context.Context, q *db.Queries, f QuestionFilter) ([]Line, error) {
	v, err := s.viewer(ctx)
	if err != nil || v.None {
		return nil, err
	}
	in := db.ListUnansweredQuestionsParams{SeeAll: v.All, ViewerID: v.id, DeptMode: v.DeptMode, MyDepartments: v.Departments, TopicID: f.topic,
		Closed: f.Closed, Waiting: f.Waiting, Q: likeText(f.Query), ProfileID: f.Profile, Lim: maxLines}
	rows, err := q.ListUnansweredQuestions(ctx, in)
	if err != nil || len(rows) == 0 {
		return nil, err
	}
	out := make([]Line, len(rows))
	topics := make([]uuid.UUID, len(rows))
	at := map[uuid.UUID]int{}
	for i, r := range rows {
		out[i] = Line{ListUnansweredQuestionsRow: r}
		topics[i], at[r.TopicID] = r.TopicID, i
	}
	answers, err := q.ListKnowledgeAnswers(ctx, db.ListKnowledgeAnswersParams{Topics: topics, Lim: maxLines})
	if err != nil {
		return nil, err
	}
	for _, a := range answers {
		l := &out[at[*a.TopicID]]
		a.QuestionID = l.ID // not one of a conversation the caller does not see
		l.Answer = &a
	}
	return out, nil
}

// line is the line of a question the caller sees, by the id of any of its
// questions.
func (s *Service) line(ctx context.Context, q *db.Queries, id uuid.UUID) (Line, error) {
	row, err := q.GetKnowledgeQuestion(ctx, id)
	if err != nil {
		return Line{}, notFound(err, "Question")
	}
	rows, err := s.lines(ctx, q, QuestionFilter{topic: &row.TopicID})
	if err == nil && len(rows) == 0 {
		err = pgx.ErrNoRows
	}
	if err != nil {
		return Line{}, notFound(err, "Question")
	}
	return rows[0], nil
}

// lockLine is line, with the line locked until the transaction ends.
func (s *Service) lockLine(ctx context.Context, q *db.Queries, id uuid.UUID) (Line, error) {
	row, err := q.GetKnowledgeQuestion(ctx, id)
	if err != nil {
		return Line{}, notFound(err, "Question")
	}
	if _, err := q.LockKnowledgeTopics(ctx, []uuid.UUID{row.TopicID}); err != nil {
		return Line{}, err
	}
	return s.line(ctx, q, id)
}

// Detail is a line with its different wordings.
type Detail struct {
	Line
	All []db.ListKnowledgeWordingsRow
}

// Question is one line with its wordings.
func (s *Service) Question(ctx context.Context, id uuid.UUID) (Detail, error) {
	return s.detail(ctx, s.q, id)
}

func (s *Service) detail(ctx context.Context, q *db.Queries, id uuid.UUID) (Detail, error) {
	l, err := s.line(ctx, q, id)
	if err != nil {
		return Detail{}, err
	}
	v, err := s.viewer(ctx)
	if err != nil {
		return Detail{}, err
	}
	all, err := q.ListKnowledgeWordings(ctx, db.ListKnowledgeWordingsParams{TopicID: l.TopicID, SeeAll: v.All, ViewerID: v.id, DeptMode: v.DeptMode,
		MyDepartments: v.Departments})
	return Detail{Line: l, All: all}, err
}

func recordQuestion(ctx context.Context, q *db.Queries, action string, id uuid.UUID, changes map[string]any) error {
	return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "knowledge_question", EntityID: &id, Changes: changes})
}

// Merge joins the line of other to the line of id, because a person says
// they ask the same. It returns the line and one question of each wording
// that was moved, which Split takes to undo it.
func (s *Service) Merge(ctx context.Context, id, other uuid.UUID) (Detail, []uuid.UUID, error) {
	var out Detail
	var moved []uuid.UUID
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		into, err := s.line(ctx, q, id)
		if err != nil {
			return err
		}
		from, err := s.line(ctx, q, other)
		if err != nil {
			return err
		}
		if into.TopicID == from.TopicID {
			return invalid("question_id", "same_line", "These two are one question already.")
		}
		locked, err := q.LockKnowledgeTopics(ctx, []uuid.UUID{into.TopicID, from.TopicID})
		if err != nil {
			return err
		}
		if len(locked) != 2 {
			return apperr.NotFound("Question not found")
		}
		for _, t := range locked {
			if t.ClosedAt != nil {
				return apperr.Conflict("QUESTION_CLOSED", "Open the closed question again first.")
			}
		}
		// Read again under the lock: an answer may have come in between.
		a, b := into.TopicID, from.TopicID
		if into, err = s.line(ctx, q, id); err != nil {
			return err
		}
		if from, err = s.line(ctx, q, other); err != nil {
			return err
		}
		if into.TopicID != a || from.TopicID != b {
			return apperr.Conflict("CONFLICT", "Somebody else changed these questions; try again.")
		}
		if from.waits() {
			if into.waits() {
				return apperr.Conflict("ANSWER_WAITING", "Both questions have an answer waiting for approval; decide one of them first.")
			}
			into, from = from, into // the answer stays where it is
		}
		if moved, err = q.ListKnowledgeWordingIDs(ctx, from.TopicID); err != nil {
			return err
		}
		if err := q.MoveKnowledgeTopic(ctx, db.MoveKnowledgeTopicParams{TopicID: from.TopicID, IntoID: into.TopicID}); err != nil {
			return err
		}
		if err := recordQuestion(ctx, q, "knowledge.question_merge", into.ID, map[string]any{"wordings": len(moved)}); err != nil {
			return err
		}
		out, err = s.detail(ctx, q, into.ID)
		return err
	})
	return out, moved, err
}

func (l Line) waits() bool { return l.Answer != nil && l.Answer.Status == AnswerPending }

// Split takes wordings out of a line into one of their own: it undoes a
// Merge. The two are not suggested as the same again.
func (s *Service) Split(ctx context.Context, id uuid.UUID, wordings []uuid.UUID) (Detail, error) {
	var out Detail
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		l, err := s.lockLine(ctx, q, id)
		if err != nil {
			return err
		}
		t, err := q.InsertKnowledgeTopic(ctx)
		if err != nil {
			return err
		}
		n, err := q.MoveKnowledgeWordings(ctx, db.MoveKnowledgeWordingsParams{TopicID: l.TopicID, IntoID: t.ID, Wordings: wordings})
		if err != nil {
			return err
		}
		left, err := q.CountKnowledgeTopicConversations(ctx, l.TopicID)
		if err != nil {
			return err
		}
		if n == 0 || left == 0 {
			return invalid("wording_ids", "wordings", "Name one or more wordings of this question, but not all of them.")
		}
		if err := q.KeepKnowledgeTopicsApart(ctx, db.KeepKnowledgeTopicsApartParams{A: l.TopicID, B: t.ID}); err != nil {
			return err
		}
		rows, err := s.lines(ctx, q, QuestionFilter{topic: &t.ID})
		if err != nil || len(rows) == 0 {
			return notFound(orNoRows(err), "Question")
		}
		if err := recordQuestion(ctx, q, "knowledge.question_split", rows[0].ID, nil); err != nil {
			return err
		}
		out, err = s.detail(ctx, q, rows[0].ID)
		return err
	})
	return out, err
}

func orNoRows(err error) error {
	if err == nil {
		return pgx.ErrNoRows
	}
	return err
}

// KeepApart says that two lines are different questions; they are not
// suggested as the same again.
func (s *Service) KeepApart(ctx context.Context, id, other uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		a, err := s.line(ctx, q, id)
		if err != nil {
			return err
		}
		b, err := s.line(ctx, q, other)
		if err != nil {
			return err
		}
		if a.TopicID == b.TopicID {
			return invalid("question_id", "same_line", "These two are one question already.")
		}
		return q.KeepKnowledgeTopicsApart(ctx, db.KeepKnowledgeTopicsApartParams{A: a.TopicID, B: b.TopicID})
	})
}

// Close takes a line off the open list because it needs no answer; it stays
// closed when a customer asks it again.
func (s *Service) Close(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		l, err := s.lockLine(ctx, q, id)
		if err != nil || l.ClosedAt != nil {
			return err
		}
		if l.waits() {
			return apperr.Conflict("ANSWER_WAITING", "An answer to this question waits for approval; decide it first.")
		}
		if err := q.CloseKnowledgeTopic(ctx, db.CloseKnowledgeTopicParams{ID: l.TopicID, ClosedBy: actor(ctx)}); err != nil {
			return err
		}
		return recordQuestion(ctx, q, "knowledge.question_close", l.ID, nil)
	})
}

// Reopen puts a closed line back on the open list.
func (s *Service) Reopen(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		l, err := s.lockLine(ctx, q, id)
		if err != nil || l.ClosedAt == nil {
			return err
		}
		if err := q.ReopenKnowledgeTopic(ctx, l.TopicID); err != nil {
			return err
		}
		return recordQuestion(ctx, q, "knowledge.question_reopen", l.ID, nil)
	})
}

// DismissQuestion deletes a question from the list; it comes back when a
// customer asks it again (Close keeps it off).
func (s *Service) DismissQuestion(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		l, err := s.lockLine(ctx, q, id)
		if err != nil {
			return err
		}
		if err := q.DeleteKnowledgeTopicQuestions(ctx, l.TopicID); err != nil {
			return err
		}
		return recordQuestion(ctx, q, "knowledge.question_dismiss", id, nil)
	})
}

// Suggestion is a pair of lines that may ask the same.
type Suggestion struct {
	First, Second Line
	// OnlyFirst and OnlySecond are the words that only one of them has.
	OnlyFirst, OnlySecond []string
}

// maxSuggestions is how many pairs are suggested at once.
const maxSuggestions = 20

// Suggestions are open lines that may ask the same, most asked first; each
// line is in one pair at most. Nothing is joined until a person says so.
func (s *Service) Suggestions(ctx context.Context) ([]Suggestion, error) {
	open := false
	lines, err := s.Questions(ctx, QuestionFilter{Closed: &open})
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListKnowledgeTopicsApart(ctx)
	if err != nil {
		return nil, err
	}
	apart := map[[2]uuid.UUID]bool{}
	for _, r := range rows {
		apart[[2]uuid.UUID{r.FirstID, r.SecondID}], apart[[2]uuid.UUID{r.SecondID, r.FirstID}] = true, true
	}
	asked := make([]find.Question, len(lines))
	for i, l := range lines {
		asked[i] = find.ParseQuestion(l.Question)
	}
	var out []Suggestion
	used := make([]bool, len(lines))
	for i := range lines {
		best, score := -1, 0.0
		for j := i + 1; j < len(lines) && !used[i]; j++ {
			if used[j] || apart[[2]uuid.UUID{lines[i].TopicID, lines[j].TopicID}] {
				continue
			}
			if x := asked[i].Alike(asked[j]); x > score {
				best, score = j, x
			}
		}
		if best < 0 {
			continue
		}
		used[i], used[best] = true, true
		out = append(out, Suggestion{First: lines[i], Second: lines[best], OnlyFirst: asked[i].Without(asked[best]), OnlySecond: asked[best].Without(asked[i])})
		if len(out) == maxSuggestions {
			break
		}
	}
	return out, nil
}
