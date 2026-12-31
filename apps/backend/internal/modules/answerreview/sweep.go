package answerreview

import (
	"context"
	"encoding/binary"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// languages are what the AI is told to write in.
var languages = map[string]string{"tr": "Turkish", "en": "English", "de": "German", "fr": "French", "es": "Spanish", "it": "Italian"}

func language(locale string) string {
	if l := languages[strings.ToLower(locale[:min(2, len(locale))])]; l != "" {
		return l
	}
	return languages["en"]
}

// firstID is the smallest message id (UUIDv7) of moment t.
func firstID(t time.Time) uuid.UUID {
	var ms [8]byte
	binary.BigEndian.PutUint64(ms[:], uint64(max(t.UnixMilli(), 0))) //nolint:gosec // not negative
	var id uuid.UUID
	copy(id[:6], ms[2:])
	id[6], id[8] = 0x70, 0x80
	return id
}

// Sweep removes what is too old, whatever the switches say; while they are
// on it tells members who joined and reviews the answers that rested.
func (s *Service) Sweep(ctx context.Context) error {
	now := s.now()
	if err := s.q.DeleteOldAnswerReviews(ctx, db.DeleteOldAnswerReviewsParams{Before: now.Add(-RetentionDays * day), Lost: now.Add(-3 * time.Hour)}); err != nil {
		return err
	}
	g, err := gate(ctx, s.q, tenant.ID(ctx))
	if err != nil || !g.On() {
		return err
	}
	if err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error { return tell(ctx, tx, q, now, g.Managers()) }); err != nil {
		return err
	}
	if !s.o.AI.Enabled(ctx) {
		return nil
	}
	if a, err := s.o.AI.Access(ctx); err != nil || !a.OK {
		return err
	}
	since := g.Since
	if old := now.Add(-lookBack); old.After(since) {
		since = old
	}
	answers, err := s.q.ListAnswersToReview(ctx, db.ListAnswersToReviewParams{Since: since, FirstID: firstID(since), Until: now.Add(-settle)})
	if err != nil || len(answers) == 0 {
		return err
	}
	counts, err := s.q.AnswerReviewsToday(ctx, now.Add(-day))
	if err != nil {
		return err
	}
	total, of := 0, map[uuid.UUID]int{}
	for _, c := range counts {
		of[c.UserID] = int(c.Reviews)
		total += int(c.Reviews)
	}
	for _, a := range answers {
		if total >= perCompany {
			return nil
		}
		if of[a.UserID] >= perMember {
			continue
		}
		// Somebody may have switched it off meanwhile.
		if g, err = gate(ctx, s.q, tenant.ID(ctx)); err != nil || !g.On() || !a.CreatedAt.After(g.Since) {
			return err
		}
		did, err := s.review(ctx, a, now)
		if kind := ai.KindOf(err); kind != "" {
			s.o.Logger.WarnContext(ctx, "answer reviews wait for the AI", "error_kind", kind)
			return nil // the next sweep goes on
		}
		if err != nil {
			return err
		}
		if did {
			of[a.UserID]++
			total++
		}
	}
	return nil
}

// review looks at one answer. An error means that the AI could not be
// asked: the answer is left for the next time.
func (s *Service) review(ctx context.Context, a db.ListAnswersToReviewRow, now time.Time) (bool, error) {
	id, err := s.q.ClaimAnswerReview(ctx, db.ClaimAnswerReviewParams{ConversationID: a.ConversationID, MessageID: a.ID, UserID: a.UserID,
		AnsweredAt: a.CreatedAt, CreatedAt: now})
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	in, err := s.input(ctx, a)
	if err == nil && in == nil {
		return false, s.q.SkipAnswerReview(ctx, id) // no question before it
	}
	var r ai.AnswerReview
	var used []ai.ReviewSource
	if err == nil {
		r, used, err = s.o.AI.ReviewAnswer(ctx, *in)
	}
	switch {
	case ai.UnusableAnswer(err):
		s.o.Logger.InfoContext(ctx, "answer review skipped", "review_id", id, "err", err)
		return true, s.q.SkipAnswerReview(ctx, id)
	case err != nil:
		return false, errors.Join(err, s.q.ReleaseAnswerReview(context.WithoutCancel(ctx), id))
	case !r.Applicable:
		return true, s.q.SkipAnswerReview(ctx, id)
	}
	titles := []string{}
	for _, u := range used {
		if !slices.Contains(titles, u.Title) {
			titles = append(titles, u.Title)
		}
	}
	return true, s.q.FinishAnswerReview(ctx, db.FinishAnswerReviewParams{ID: id, Topic: r.Topic, Helped: r.Helped, HelpedReason: r.HelpedReason,
		Tone: r.Tone, ToneReason: r.ToneReason, Facts: r.Facts, FactsReason: r.FactsReason, FactsSources: titles, Suggestion: r.Suggestion})
}

// input is what the AI reads: the messages since everybody involved was
// told, and the knowledge base's passages about them. nil: nothing the
// customer wrote is answered.
func (s *Service) input(ctx context.Context, a db.ListAnswersToReviewRow) (*ai.AnswerReviewInput, error) {
	rows, err := s.q.AnswerReviewThread(ctx, db.AnswerReviewThreadParams{ContactID: a.ContactID, PhoneNumberID: a.PhoneNumberID, LastID: a.ID, Since: a.Since})
	if err != nil {
		return nil, err
	}
	// Newest first: the answer, what the customer wrote before it, the rest.
	var question, answer []string
	in := ai.AnswerReviewInput{Language: language(a.Locale), Call: ai.Call{ConversationID: &a.ConversationID, ContactID: &a.ContactID}}
	part := 0
	for _, m := range rows {
		customer := m.Direction == "inbound"
		mine := !customer && m.CreatedBy != nil && *m.CreatedBy == a.UserID
		switch {
		case part == 0 && !mine:
			part = 1
			if !customer {
				return nil, nil // it follows somebody else's message
			}
		case part == 1 && !customer:
			part = 2
		}
		text := strings.TrimSpace(m.Body)
		if text == "" {
			text = "[" + m.Type + "]"
		}
		switch {
		case part == 0:
			answer = append(answer, text)
		case part == 1:
			question = append(question, text)
		}
		in.Messages = append(in.Messages, ai.ReviewMessage{FromCustomer: customer, Text: text, Answer: part == 0})
	}
	if len(question) == 0 || len(answer) == 0 {
		return nil, nil
	}
	slices.Reverse(in.Messages)
	slices.Reverse(question)
	slices.Reverse(answer)
	if s.o.Sources != nil {
		if in.Sources, err = s.o.Sources(ctx, strings.Join(question, "\n"), strings.Join(answer, "\n")); err != nil {
			return nil, err
		}
	}
	return &in, nil
}
