package knowledge

import (
	"context"
	"errors"
	"regexp"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/find"
)

// personal are the parts of a question that could point to a person: an
// e-mail address, a link, and a long number (phone, order, identity, card).
var personal = regexp.MustCompile(`[^\s@]+@[^\s@]+|https?://\S+|\+?\d(?:[\s().-]{0,3}\d){6,}`)

// cleanQuestion is a question as it is kept, and what groups it with the
// same question of others; norm is "" when nothing useful is left.
func cleanQuestion(s string) (question, norm string) {
	question = strings.Join(strings.Fields(personal.ReplaceAllString(s, "…")), " ")
	if r := []rune(question); len(r) > 300 {
		question = string(r[:300])
	}
	return question, strings.Join(find.Query(question), " ")
}

// Unanswered keeps a question the AI could not answer
// (conversations.Citer).
func (s *Service) Unanswered(ctx context.Context, conversation uuid.UUID, question string) error {
	question, norm := cleanQuestion(question)
	if norm == "" {
		return nil
	}
	return s.q.AddKnowledgeQuestion(ctx, db.AddKnowledgeQuestionParams{ConversationID: conversation, Question: question, Norm: norm})
}

// Questions lists what the AI could not answer, most asked first.
func (s *Service) Questions(ctx context.Context) ([]db.ListUnansweredQuestionsRow, error) {
	return s.q.ListUnansweredQuestions(ctx)
}

// AnswerInput turns an unanswered question into one with an answer. Source
// is the list it goes into; nil starts a new one called ListName.
type AnswerInput struct {
	Source           *uuid.UUID
	ListName         string
	Question, Answer string
}

// AnswerQuestion adds the answer to a list and takes the question off.
func (s *Service) AnswerQuestion(ctx context.Context, id uuid.UUID, in AnswerInput) (db.KnowledgeDocument, error) {
	var none db.KnowledgeDocument
	row, err := s.q.GetKnowledgeQuestion(ctx, id)
	if err != nil {
		return none, notFound(err, "Question")
	}
	if _, _, problem := cleanEntry(in.Question, in.Answer); problem != "" {
		return none, entryError(problem)
	}
	source := deref(in.Source)
	if in.Source == nil {
		src, err := s.Create(ctx, CreateInput{Kind: "faq", Name: in.ListName})
		if err != nil {
			return none, err
		}
		source = src.ID
	}
	doc, err := s.AddEntry(ctx, source, in.Question, in.Answer)
	if err != nil {
		if in.Source == nil { // no empty list stays behind
			err = errors.Join(err, s.Delete(ctx, source))
		}
		return none, err
	}
	return doc, s.q.DeleteKnowledgeQuestions(ctx, row.Norm)
}

// DismissQuestion takes a question off the list; it comes back when a
// customer asks it again.
func (s *Service) DismissQuestion(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		row, err := q.GetKnowledgeQuestion(ctx, id)
		if err != nil {
			return notFound(err, "Question")
		}
		if err := q.DeleteKnowledgeQuestions(ctx, row.Norm); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "knowledge.question_dismiss", EntityType: "knowledge_question", EntityID: &id})
	})
}
