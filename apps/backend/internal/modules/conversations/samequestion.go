package conversations

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The same answer for other customers who asked the same (docs/AI.md "Ask the
// team"). A member reads each customer's own words and chooses; every
// conversation is checked and written to in a transaction of its own.

// maxSameAnswers bounds one request.
const maxSameAnswers = 50

// SameQuestion is another customer who asked the same.
type SameQuestion struct {
	Conversation db.Conversation
	ContactLabel string
	Words        string
	LastInbound  uuid.UUID
	AskedAt      time.Time
}

// SameTarget is a customer the member chose, with their last message as the
// member saw it.
type SameTarget struct {
	Conversation, Seen uuid.UUID
}

// Why a customer did not get the answer (SameResult.Reason).
const (
	SameGone       = "gone"        // answered, closed, taken by a colleague, 24 hours over or not the member's to see
	SameWroteAgain = "wrote_again" // since the member read it
	SameRefused    = "refused"     // the send path said no (consent, the account)
)

// SameResult is what became of one of them.
type SameResult struct {
	Conversation uuid.UUID
	Sent         bool
	Reason       string
}

// answeredQuestion is a question p answered, whose answer may go to others.
func (s *Service) answeredQuestion(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.TeamQuestion, error) {
	if p == nil || p.Kind != principal.KindUser || !p.Has(PermReply) {
		return db.TeamQuestion{}, errTeamQuestionNotFound
	}
	tq, err := s.q.GetTeamQuestion(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (tq.AnsweredBy == nil || *tq.AnsweredBy != p.ID)) {
		return tq, errTeamQuestionNotFound
	}
	if err == nil && tq.Status != TeamQuestionAnswered {
		return tq, apperr.Conflict("TEAM_QUESTION_NOT_ANSWERED", "Answer the question first.")
	}
	return tq, err
}

// same lists who asked the same and whom p may answer; only: one of them.
func (s *Service) same(ctx context.Context, q *db.Queries, p *principal.Principal, tq db.TeamQuestion, only *uuid.UUID) ([]db.ListSameQuestionsRow, error) {
	if tq.KnowledgeQuestionID == nil {
		return nil, nil
	}
	v, err := s.ViewerFor(ctx, q, p)
	if err != nil {
		return nil, err
	}
	rows, err := q.ListSameQuestions(ctx, db.ListSameQuestionsParams{KnowledgeQuestionID: *tq.KnowledgeQuestionID,
		WindowFloor: s.now().Add(-messaging.ServiceWindow), ConversationID: only, Member: p.ID, Now: s.now()})
	if err != nil {
		return nil, err
	}
	seen := map[uuid.UUID]bool{}
	return slices.DeleteFunc(rows, func(r db.ListSameQuestionsRow) bool {
		c := r.Conversation
		// What a colleague is responsible for stays theirs; a customer with two
		// wordings of the question is there once.
		gone := seen[c.ID] || v.Access(c, false) != AccessFull || (c.AssigneeID != nil && *c.AssigneeID != p.ID)
		seen[c.ID] = true
		return gone
	}), nil
}

// SameQuestions lists the other customers who asked what p just answered.
func (s *Service) SameQuestions(ctx context.Context, p *principal.Principal, id uuid.UUID) ([]SameQuestion, error) {
	tq, err := s.answeredQuestion(ctx, p, id)
	if err != nil {
		return nil, err
	}
	rows, err := s.same(ctx, s.q, p, tq, nil)
	if err != nil {
		return nil, err
	}
	out := make([]SameQuestion, 0, len(rows))
	for _, r := range rows {
		ct, err := s.q.GetContact(ctx, r.Conversation.ContactID)
		if errors.Is(err, pgx.ErrNoRows) {
			continue
		}
		if err != nil {
			return nil, err
		}
		out = append(out, SameQuestion{Conversation: r.Conversation, ContactLabel: messaging.ContactLabel(ctx, s.q, ct), Words: r.Words,
			LastInbound: r.LastMessageID, AskedAt: r.AskedAt})
	}
	return out, nil
}

// AnswerSame sends text to the customers p chose, each on its own: one that
// fails stops none of the others.
func (s *Service) AnswerSame(ctx context.Context, p *principal.Principal, id uuid.UUID, text string, to []SameTarget) ([]SameResult, error) {
	if text = strings.TrimSpace(text); text == "" || len([]rune(text)) > 4096 {
		return nil, apperr.Validation("text", "An answer has 1 to 4096 characters.")
	}
	if len(to) == 0 || len(to) > maxSameAnswers {
		return nil, apperr.Validation("conversations", "Choose 1 to 50 customers.")
	}
	tq, err := s.answeredQuestion(ctx, p, id)
	if err != nil {
		return nil, err
	}
	out := make([]SameResult, 0, len(to))
	done := map[uuid.UUID]bool{}
	for _, x := range to {
		if done[x.Conversation] {
			continue
		}
		done[x.Conversation] = true
		reason, err := s.answerOneSame(ctx, p, tq, text, x)
		if err != nil {
			s.log.ErrorContext(ctx, "same answer", "conversation_id", x.Conversation, "err", err)
			reason = SameRefused
		}
		out = append(out, SameResult{Conversation: x.Conversation, Sent: reason == "", Reason: reason})
	}
	return out, nil
}

func (s *Service) answerOneSame(ctx context.Context, p *principal.Principal, tq db.TeamQuestion, text string, to SameTarget) (reason string, err error) {
	err = s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversation(ctx, to.Conversation)
		if errors.Is(err, pgx.ErrNoRows) {
			reason = SameGone
			return nil
		}
		if err != nil {
			return err
		}
		// Everything again, now that nobody else can change it.
		rows, err := s.same(ctx, q, p, tq, &c.ID)
		if err != nil {
			return err
		}
		switch {
		case len(rows) == 0:
			reason = SameGone
			return nil
		case rows[0].LastMessageID != to.Seen:
			reason = SameWroteAgain
			return nil
		}
		m, err := s.sendTeamAnswer(ctx, tx, p, c, text)
		if err != nil {
			return err
		}
		if err := s.CancelPendingReply(ctx, tx, q, c.ID); err != nil {
			return err
		}
		if c.PendingHandoffID != nil {
			// It waited for a person, who is there now, as after any answer.
			contact, err := q.GetContact(ctx, c.ContactID)
			if err != nil {
				return err
			}
			if err := s.takeOver(ctx, tx, q, p, c, contact, true); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "team_question.answer", EntityType: "conversation", EntityID: &c.ID,
			Changes: map[string]any{"question_id": tq.ID, "message_id": m.ID, "same": true}})
	})
	if _, refused := apperr.As(err); refused {
		s.msg.ReportRefusal(ctx, err)
		return SameRefused, nil
	}
	return reason, err
}
