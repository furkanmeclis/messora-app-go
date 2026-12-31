package conversations

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/businesshours"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// "Ask the team" (docs/AI.md): an AI that does not know asks the people who
// can answer the customer, passes the answer on and keeps the conversation.
// Without an answer in time the usual handoff follows.
//
// Whoever changes a question locks its conversation first, then the question.
// Its times are columns (migration 00472): a task looks at them when they are
// due, and the minute task looks after those whose task was lost.

// TypeTeamQuestion looks at a question whose time may be up.
const TypeTeamQuestion = "conversations:team_question"

// TypeTeamQuestionRetention forgets old settled questions (daily).
const TypeTeamQuestionRetention = "conversations:team_question_retention"

// TeamQuestionPayload is the payload of a TypeTeamQuestion task.
type TeamQuestionPayload struct {
	QuestionID uuid.UUID `json:"question_id"`
}

const (
	// teamQuestionTime is how long the team has; nothing extends it.
	teamQuestionTime = 10 * time.Minute
	// teamClaimTime is how long "I'm on it" keeps the question for a person,
	// teamSilence how long it then waits for a word, and teamExtension what
	// "two more minutes" gives, once.
	teamClaimTime = 5 * time.Minute
	teamSilence   = 2 * time.Minute
	teamExtension = 2 * time.Minute
)

// States of a question (team_questions.status).
const (
	TeamQuestionOpen       = "open"
	TeamQuestionClaimed    = "claimed"
	TeamQuestionAnswered   = "answered"
	TeamQuestionHandedOver = "handed_over"
	TeamQuestionTakenOver  = "taken_over"
	TeamQuestionCancelled  = "cancelled"
)

// detailTeamSilent is the handoff detail of a question nobody answered.
const detailTeamSilent = "team_silent"

var (
	errTeamQuestionNotFound = apperr.NotFound("Question not found.")
	errTeamQuestionClosed   = apperr.Conflict("TEAM_QUESTION_CLOSED", "This question is settled already.")
	errTeamQuestionClaimed  = apperr.Conflict("TEAM_QUESTION_CLAIMED", "A colleague is on this question.")
)

// SetTimezone installs the workspace's time zone (business hours).
func (s *Service) SetTimezone(fn func(ctx context.Context) string) { s.timezone = fn }

func (s *Service) location(ctx context.Context) *time.Location {
	if s.timezone != nil {
		if l, err := time.LoadLocation(s.timezone(ctx)); err == nil {
			return l
		}
	}
	return time.UTC
}

// inHours reports whether the conversation's department works now. Without a
// department, or one without hours, somebody may always be there.
func (s *Service) inHours(ctx context.Context, q *db.Queries, c db.Conversation) (bool, error) {
	if c.DepartmentID == nil {
		return true, nil
	}
	d, err := q.GetDepartment(ctx, *c.DepartmentID)
	if errors.Is(err, pgx.ErrNoRows) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	h, err := businesshours.ParseHours(d.BusinessHours)
	if err != nil || h == nil {
		return true, nil //nolint:nilerr // unreadable hours count as none, as for the response targets
	}
	return h.Open(s.now(), s.location(ctx)), nil
}

// asksTeam reports whether a handoff for d becomes a question to the team.
// Only not knowing does: a customer who wants a person, a matter or an action
// that needs one and every failure are handed over at once.
func (s *Service) asksTeam(ctx context.Context, t *turn, d Decision) (bool, error) {
	if t.profile == nil || !t.profile.AsksTeam() || (d.Reason != ReasonNoAnswer && d.Reason != ReasonLowConfidence) || len(d.Refused) > 0 ||
		d.Detail == detailFileNotRead || d.Detail == detailSensitive ||
		t.conv.AiMode != string(ModeAutoReply) || t.conv.Status != "open" {
		return false, nil
	}
	// The answer has to fit into the customer's window.
	if t.conv.LastInboundAt == nil || s.now().Add(teamQuestionTime).After(t.conv.LastInboundAt.Add(messaging.ServiceWindow)) {
		return false, nil
	}
	// A number that is open to a ClickFix connection hands over as before
	// (docs/CLICKFIX.md): its agents do not see the question.
	if a, err := automatic(ctx, s.q, t.conv); err != nil || a.Linked {
		return false, err
	}
	return s.inHours(ctx, s.q, t.conv)
}

// answerersOf are the members who see c and may answer it.
func answerersOf(members []db.ListWaitMembersRow, c db.Conversation, mode bool) []uuid.UUID {
	var out []uuid.UUID
	for _, m := range members {
		if !canAnswer(m) {
			continue
		}
		v := Viewer{UserID: m.ID, SeesAll: slices.Contains(m.Permissions, PermReadAll), CanRead: true, DeptMode: mode, Departments: m.Departments}
		if v.Access(c, false) == AccessFull {
			out = append(out, m.ID)
		}
	}
	return out
}

// Proposal is what the AI would answer, only with the documents it rests on:
// without a passage it was really shown there is none.
func Proposal(r ai.Reply, reason Reason, uses []ai.LookupUse) (string, []uuid.UUID) {
	text := strings.TrimSpace(r.TeamSuggestion)
	if text == "" && reason == ReasonLowConfidence {
		text = strings.TrimSpace(r.Reply)
	}
	cited := ai.Cited(r, uses)
	if text == "" || len(cited) == 0 {
		return "", []uuid.UUID{}
	}
	return truncateRunes(text, 4096), cited
}

// askTeam asks the team in place of the handoff d. asked is false when the
// conversation has to be handed over after all.
func (s *Service) askTeam(ctx context.Context, t *turn, reply ai.Reply, d Decision) (asked bool, err error) {
	if ok, err := s.asksTeam(ctx, t, d); err != nil || !ok {
		return false, err
	}
	mode, err := s.DepartmentsMode(ctx)
	if err != nil {
		return false, err
	}
	members, err := s.q.ListWaitMembers(ctx)
	if err != nil {
		return false, err
	}
	if len(answerersOf(members, t.conv, mode)) == 0 {
		return false, nil // nobody could answer
	}
	return true, s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, ok, err := s.lockReply(ctx, tx, q, t, true)
		if err != nil || !ok {
			return err
		}
		if _, err := s.collect(ctx, tx, q, c, t, reply); err != nil {
			return err
		}
		question := truncateRunes(strings.TrimSpace(reply.Unanswered), 500)
		suggestion, sources := Proposal(reply, d.Reason, t.lookups)
		tq, err := q.LockWaitingTeamQuestion(ctx, c.ID)
		switch {
		case err == nil:
			// The customer wrote on: the same question, with the time it has.
			if tq, err = q.FollowUpTeamQuestion(ctx, db.FollowUpTeamQuestionParams{ID: tq.ID, MessageID: t.msgID, Question: question, KnowledgeQuestionID: t.listed,
				Suggestion: suggestion, SuggestionSources: sources}); err != nil {
				return err
			}
		case errors.Is(err, pgx.ErrNoRows):
			now := s.now()
			if tq, err = q.InsertTeamQuestion(ctx, db.InsertTeamQuestionParams{ConversationID: c.ID, MessageID: t.msgID, PhoneNumberID: c.PhoneNumberID,
				ProfileID: &t.profile.ID, Reason: string(d.Reason), Question: question, Intent: truncateRunes(strings.TrimSpace(reply.Intent), 100),
				Suggestion: suggestion, SuggestionSources: sources, KnowledgeQuestionID: t.listed, ExpiresAt: now.Add(teamQuestionTime), CreatedAt: now}); err != nil {
				return err
			}
			if err := s.announceTeamQuestion(ctx, tx, q, c, tq, t, answerersOf(members, c, mode)); err != nil {
				return err
			}
		default:
			return err
		}
		if _, err := s.setAIStatus(ctx, tx, q, c.ID, "idle", ""); err != nil {
			return err
		}
		return publishTeamQuestion(ctx, tx, c, tq)
	})
}

// announceTeamQuestion tells the people about a new question, and the
// customer when the profile says so.
func (s *Service) announceTeamQuestion(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, tq db.TeamQuestion, t *turn, people []uuid.UUID) error {
	if err := queueTeamQuestion(ctx, tx, tq.ID, teamQuestionTime); err != nil {
		return err
	}
	if _, err := activity.Record(ctx, tx, q, c.ID, activity.TeamQuestion, activity.AI, activity.Data{"event": "asked", "question_id": tq.ID,
		"reason": tq.Reason}); err != nil {
		return err
	}
	if len(people) > 0 {
		if err := notify.Send(ctx, tx, notify.Event{Kind: notify.AssistantTeamQuestion, Users: people, Link: "/inbox?status=all&c=" + c.ID.String(),
			GroupKey: tq.ID.String(), Key: "team_question:" + tq.ID.String(),
			Params: map[string]string{"contact": messaging.ContactLabel(ctx, q, t.contact)},
			Data:   map[string]string{"conversation_id": c.ID.String(), "team_question_id": tq.ID.String()}}); err != nil {
			return err
		}
	}
	return s.sendAside(ctx, tx, q, c, t.profile.HandoffOptions.AskTeam.Notice, c.WaitingSince)
}

func queueTeamQuestion(ctx context.Context, tx pgx.Tx, id uuid.UUID, in time.Duration) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeTeamQuestion), TeamQuestionPayload{QuestionID: id}, max(in, 0))
	return err
}

// publishTeamQuestion announces a question's state to everybody it was shown
// to: also those who no longer see the conversation once it has somebody.
func publishTeamQuestion(ctx context.Context, tx pgx.Tx, c db.Conversation, tq db.TeamQuestion) error {
	channels, err := realtime.AudienceChannels(ctx, tx, c)
	if err != nil {
		return err
	}
	if c.AssigneeID != nil {
		c.AssigneeID = nil
		before, err := realtime.AudienceChannels(ctx, tx, c)
		if err != nil {
			return err
		}
		for _, ch := range before {
			if !slices.Contains(channels, ch) {
				channels = append(channels, ch)
			}
		}
	}
	return realtime.PublishAll(ctx, tx, channels, realtime.TeamQuestionEvent{Envelope: realtime.NewEnvelope(realtime.TypeTeamQuestion),
		QuestionID: tq.ID, ConversationID: tq.ConversationID, Status: tq.Status})
}

// teamQuestionEnd is how a question ends.
type teamQuestionEnd struct {
	status  string
	by      *uuid.UUID // who answered or took over
	message *uuid.UUID // the answer
	how     string     // a detail for the timeline
}

// endTeamQuestion settles the question that waits in a locked conversation,
// if any: nobody is asked any more and the notifications go.
func (s *Service) endTeamQuestion(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, end teamQuestionEnd) error {
	tq, err := q.LockWaitingTeamQuestion(ctx, c.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if tq, err = q.CloseTeamQuestion(ctx, db.CloseTeamQuestionParams{ID: tq.ID, Status: end.status, At: pointerTo(s.now()), AnsweredBy: end.by,
		AnswerMessageID: end.message}); err != nil {
		return err
	}
	if err := notify.EndGroup(ctx, tx, notify.AssistantTeamQuestion, tq.ID.String()); err != nil {
		return err
	}
	actor := activity.System
	if end.by != nil {
		actor = activity.Actor{Type: activity.ActorUser, ID: end.by}
	}
	data := activity.Data{"event": end.status, "question_id": tq.ID}
	if end.how != "" {
		data["how"] = end.how
	}
	if _, err := activity.Record(ctx, tx, q, c.ID, activity.TeamQuestion, actor, data); err != nil {
		return err
	}
	return publishTeamQuestion(ctx, tx, c, tq)
}

func pointerTo[T any](v T) *T { return &v }

// ── The time ──────────────────────────────────────────────────────────────

// HandleTeamQuestion is the TypeTeamQuestion task: a claim nobody kept up is
// open to everybody again, and a question without an answer in time becomes
// the usual handoff. Early or repeated, it changes nothing.
func (s *Service) HandleTeamQuestion(ctx context.Context, id uuid.UUID) error {
	if s.ai == nil {
		return nil
	}
	tq, err := s.q.GetTeamQuestion(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && tq.ClosedAt != nil) {
		return nil
	}
	if err != nil {
		return err
	}
	if s.overdue(tq) {
		return s.expireTeamQuestion(ctx, tq)
	}
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversation(ctx, tq.ConversationID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		cur, err := q.LockWaitingTeamQuestion(ctx, c.ID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil || !s.unkept(cur) {
			return err
		}
		return s.releaseTeamQuestion(ctx, tx, q, c, cur, activity.System)
	})
}

// overdue: the team's time is up; unkept: the claim's is.
func (s *Service) overdue(tq db.TeamQuestion) bool { return !s.now().Before(tq.ExpiresAt) }

func (s *Service) unkept(tq db.TeamQuestion) bool {
	return tq.Status == TeamQuestionClaimed && (tq.ReleaseAt == nil || !s.now().Before(*tq.ReleaseAt))
}

func (s *Service) releaseTeamQuestion(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, tq db.TeamQuestion, by activity.Actor) error {
	tq, err := q.ReleaseTeamQuestion(ctx, tq.ID)
	if err != nil {
		return err
	}
	if _, err := activity.Record(ctx, tx, q, c.ID, activity.TeamQuestion, by, activity.Data{"event": "released", "question_id": tq.ID}); err != nil {
		return err
	}
	return publishTeamQuestion(ctx, tx, c, tq)
}

func (s *Service) expireTeamQuestion(ctx context.Context, tq db.TeamQuestion) error {
	c, err := s.q.GetConversation(ctx, tq.ConversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		// Its contact is in the trash.
		_, err := s.q.CloseTeamQuestion(ctx, db.CloseTeamQuestionParams{ID: tq.ID, Status: TeamQuestionCancelled, At: pointerTo(s.now())})
		return err
	}
	if err != nil {
		return err
	}
	contact, err := s.q.GetContact(ctx, c.ContactID)
	if err != nil {
		return err
	}
	prof, _, _ := s.availability(ctx, c, contact)
	msgs, err := s.threadRows(ctx, c)
	if err != nil {
		return err
	}
	lang := language(ctx, s.q)
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversation(ctx, c.ID)
		if err != nil {
			return err
		}
		cur, err := q.LockWaitingTeamQuestion(ctx, c.ID)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && cur.ID != tq.ID) {
			return nil // answered in the last moment
		}
		if err != nil {
			return err
		}
		if c.OwnerType != string(OwnerAI) || c.Status != "open" {
			return s.endTeamQuestion(ctx, tx, q, c, teamQuestionEnd{status: TeamQuestionCancelled})
		}
		reason, waiting := Reason(cur.Reason), c.WaitingSince
		if c, err = s.escalateTx(ctx, tx, q, c, reason, detailTeamSilent, FallbackSummary(msgs, reason, cur.Intent, lang), nil, prof); err != nil {
			return err
		}
		return s.sendHandoffMessage(ctx, tx, q, c, prof, reason, waiting)
	})
}

// SweepTeamQuestions looks after the questions whose task was lost.
func (s *Service) SweepTeamQuestions(ctx context.Context) error {
	ids, err := s.q.ListDueTeamQuestions(ctx, s.now())
	if err != nil {
		return err
	}
	var failed error
	for _, id := range ids {
		failed = errors.Join(failed, s.HandleTeamQuestion(ctx, id))
	}
	return failed
}

// ForgetTeamQuestions deletes settled questions after 180 days.
func (s *Service) ForgetTeamQuestions(ctx context.Context) error {
	return s.q.DeleteOldTeamQuestions(ctx)
}

// ── What people do ────────────────────────────────────────────────────────

// onTeamQuestion runs fn on a question that waits, for a member who may
// answer its customer now, with the conversation and the question locked.
func (s *Service) onTeamQuestion(ctx context.Context, p *principal.Principal, id uuid.UUID,
	fn func(tx pgx.Tx, q *db.Queries, c db.Conversation, tq db.TeamQuestion) error) error {
	if p == nil || p.Kind != principal.KindUser || !p.Has(PermReply) {
		return errTeamQuestionNotFound
	}
	row, err := s.q.GetTeamQuestion(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return errTeamQuestionNotFound
	}
	if err != nil {
		return err
	}
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversation(ctx, row.ConversationID)
		if errors.Is(err, pgx.ErrNoRows) {
			return errTeamQuestionNotFound
		}
		if err != nil {
			return err
		}
		tq, err := q.LockWaitingTeamQuestion(ctx, c.ID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		settled := err != nil || tq.ID != id || s.overdue(tq)
		a, err := s.AccessOf(ctx, q, p, c)
		if err != nil {
			return err
		}
		if a != AccessFull {
			if was, err := s.wasAsked(ctx, q, p, c); err != nil || !was || !settled {
				return cmp.Or(err, error(errTeamQuestionNotFound))
			}
			return errTeamQuestionClosed
		}
		if settled {
			return errTeamQuestionClosed
		}
		return fn(tx, q, c, tq)
	})
}

// wasAsked reports whether p could answer c before somebody took it: they
// may hear how its question ended.
func (s *Service) wasAsked(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (bool, error) {
	c.AssigneeID = nil
	a, err := s.AccessOf(ctx, q, p, c)
	return a == AccessFull, err
}

// heldBy reports whether somebody else than p is on the question.
func (s *Service) heldBy(tq db.TeamQuestion, p *principal.Principal) bool {
	return tq.Status == TeamQuestionClaimed && tq.ClaimedBy != nil && *tq.ClaimedBy != p.ID && !s.unkept(tq)
}

func (s *Service) claimTeamQuestion(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, tq db.TeamQuestion, p *principal.Principal,
	keep, silence time.Duration, extended bool) error {
	now := s.now()
	until := earlier(now.Add(keep), tq.ExpiresAt)
	release := earlier(until.Add(silence), tq.ExpiresAt)
	tq, err := q.ClaimTeamQuestion(ctx, db.ClaimTeamQuestionParams{ID: tq.ID, ClaimedBy: &p.ID, ClaimUntil: &until, ReleaseAt: &release, Extended: extended})
	if err != nil {
		return err
	}
	if release.Before(tq.ExpiresAt) {
		if err := queueTeamQuestion(ctx, tx, tq.ID, release.Sub(now)); err != nil {
			return err
		}
	}
	return publishTeamQuestion(ctx, tx, c, tq)
}

func earlier(a, b time.Time) time.Time {
	if b.Before(a) {
		return b
	}
	return a
}

// ClaimTeamQuestion is "I'm on it": the question is the member's for five
// minutes.
func (s *Service) ClaimTeamQuestion(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	return s.onTeamQuestion(ctx, p, id, func(tx pgx.Tx, q *db.Queries, c db.Conversation, tq db.TeamQuestion) error {
		if s.heldBy(tq, p) {
			return errTeamQuestionClaimed
		}
		if tq.Status == TeamQuestionClaimed && !s.unkept(tq) {
			return nil // the member's already
		}
		if _, err := activity.Record(ctx, tx, q, c.ID, activity.TeamQuestion, activity.Of(p), activity.Data{"event": "claimed", "question_id": tq.ID}); err != nil {
			return err
		}
		return s.claimTeamQuestion(ctx, tx, q, c, tq, p, teamClaimTime, teamSilence, false)
	})
}

// ExtendTeamQuestion is "two more minutes", once per claim.
func (s *Service) ExtendTeamQuestion(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	return s.onTeamQuestion(ctx, p, id, func(tx pgx.Tx, q *db.Queries, c db.Conversation, tq db.TeamQuestion) error {
		switch {
		case s.heldBy(tq, p):
			return errTeamQuestionClaimed
		case tq.Status != TeamQuestionClaimed || s.unkept(tq):
			return apperr.Conflict("TEAM_QUESTION_NOT_CLAIMED", "Take the question first.")
		case tq.Extended:
			return apperr.Conflict("TEAM_QUESTION_EXTENDED", "The time was extended once already.")
		}
		keep := teamExtension
		if left := tq.ClaimUntil.Sub(s.now()); left > keep {
			keep = left // asked early: it never gets shorter
		}
		return s.claimTeamQuestion(ctx, tx, q, c, tq, p, keep, 0, true)
	})
}

// ReleaseTeamQuestion gives a claimed question back to everybody.
func (s *Service) ReleaseTeamQuestion(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	return s.onTeamQuestion(ctx, p, id, func(tx pgx.Tx, q *db.Queries, c db.Conversation, tq db.TeamQuestion) error {
		if s.heldBy(tq, p) {
			return errTeamQuestionClaimed
		}
		if tq.Status != TeamQuestionClaimed {
			return nil
		}
		return s.releaseTeamQuestion(ctx, tx, q, c, tq, activity.Of(p))
	})
}

// AnswerTeamQuestion sends the member's answer to the customer, word for
// word, and settles the question; the conversation stays with the AI. seen is
// the customer's last message the member saw: when they wrote again since,
// nothing is sent.
func (s *Service) AnswerTeamQuestion(ctx context.Context, p *principal.Principal, id uuid.UUID, text string, seen uuid.UUID) error {
	if text = strings.TrimSpace(text); text == "" || len([]rune(text)) > 4096 {
		return apperr.Validation("text", "An answer has 1 to 4096 characters.")
	}
	err := s.onTeamQuestion(ctx, p, id, func(tx pgx.Tx, q *db.Queries, c db.Conversation, tq db.TeamQuestion) error {
		if s.heldBy(tq, p) {
			return errTeamQuestionClaimed
		}
		if c.Status != "open" {
			return apperr.Conflict("CONVERSATION_CLOSED", "The conversation is closed.")
		}
		latest, err := q.LatestInboundMessage(ctx, db.LatestInboundMessageParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID})
		if err != nil {
			return err
		}
		if latest.ID != seen {
			return apperr.Conflict("CUSTOMER_WROTE_AGAIN", "The customer wrote again in the meantime. Read it, then send the answer anyway or change it.")
		}
		m, err := s.sendTeamAnswer(ctx, tx, p, c, text)
		if err != nil {
			return err
		}
		// Whatever the AI was about to say is no longer needed.
		if err := s.CancelPendingReply(ctx, tx, q, c.ID); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "team_question.answer", EntityType: "conversation", EntityID: &c.ID,
			Changes: map[string]any{"question_id": tq.ID, "message_id": m.ID}})
	})
	s.msg.ReportRefusal(ctx, err)
	return err
}

// sendTeamAnswer writes to the customer in the member's name. The send
// path's hook (OnAgentMessage) settles the question with it.
func (s *Service) sendTeamAnswer(ctx context.Context, tx pgx.Tx, p *principal.Principal, c db.Conversation, text string) (db.Message, error) {
	return s.msg.QueueTx(ctx, tx, messaging.SendInput{PhoneNumberID: &c.PhoneNumberID, ContactID: &c.ContactID, Type: "text",
		Text: &whatsapp.Text{Body: text}, CreatedBy: &p.ID, Source: "panel", SentBy: string(p.Kind)})
}

// TakeOverTeamQuestion gives the conversation to the member in place of an
// answer; research: they look into it first.
func (s *Service) TakeOverTeamQuestion(ctx context.Context, p *principal.Principal, id uuid.UUID, research bool) error {
	return s.onTeamQuestion(ctx, p, id, func(tx pgx.Tx, q *db.Queries, c db.Conversation, tq db.TeamQuestion) error {
		if s.heldBy(tq, p) {
			return errTeamQuestionClaimed
		}
		contact, err := q.GetContact(ctx, c.ContactID)
		if err != nil {
			return err
		}
		end := teamQuestionEnd{status: TeamQuestionTakenOver, by: &p.ID}
		if research {
			end.how = "research"
		}
		if err := s.endTeamQuestion(ctx, tx, q, c, end); err != nil {
			return err
		}
		return s.takeOver(ctx, tx, q, p, c, contact, false)
	})
}

// ── What people see ───────────────────────────────────────────────────────

// TeamQuestionView is a question with what its card shows.
type TeamQuestionView struct {
	Question       db.TeamQuestion
	Contact        db.Contact
	ContactLabel   string
	ProfileName    string
	ClaimedByName  string
	AnsweredByName string
	// Messages are the last of the thread, oldest first; LastInbound is the
	// customer's last message, for AnswerTeamQuestion.
	Messages    []db.Message
	LastInbound *uuid.UUID
	// Sources are the documents the proposal rests on.
	Sources []db.ListTeamQuestionSourcesRow
}

// teamQuestionMessages is how much of the thread a card shows.
const teamQuestionMessages = 6

func (s *Service) viewTeamQuestion(ctx context.Context, tq db.TeamQuestion, c db.Conversation) (TeamQuestionView, error) {
	v := TeamQuestionView{Question: tq}
	var err error
	if v.Contact, err = s.q.GetContact(ctx, c.ContactID); err != nil {
		return v, err
	}
	v.ContactLabel = messaging.ContactLabel(ctx, s.q, v.Contact)
	if v.Messages, err = s.q.ListThreadMessages(ctx, db.ListThreadMessagesParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID,
		Lim: teamQuestionMessages}); err != nil {
		return v, err
	}
	slices.Reverse(v.Messages)
	last, err := s.q.LatestInboundMessage(ctx, db.LatestInboundMessageParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID})
	if err == nil {
		v.LastInbound = &last.ID
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return v, err
	}
	if id := tq.KnowledgeQuestionID; id != nil {
		there, err := s.q.KnowledgeQuestionExists(ctx, *id)
		if err != nil {
			return v, err
		}
		if !there {
			v.Question.KnowledgeQuestionID = nil // answered there, or forgotten
		}
	}
	if tq.Suggestion != "" {
		if v.Sources, err = s.q.ListTeamQuestionSources(ctx, tq.SuggestionSources); err != nil {
			return v, err
		}
		if len(v.Sources) == 0 {
			v.Question.Suggestion = "" // what it rested on is gone
		}
	}
	return v, nil
}

// TeamQuestions lists the questions that wait for p.
func (s *Service) TeamQuestions(ctx context.Context, p *principal.Principal) ([]TeamQuestionView, error) {
	if p == nil || p.Kind != principal.KindUser || !p.Has(PermReply) {
		return nil, nil
	}
	v, err := s.ViewerFor(ctx, s.q, p)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListWaitingTeamQuestions(ctx, s.now())
	if err != nil {
		return nil, err
	}
	var out []TeamQuestionView
	for _, r := range rows {
		if v.Access(r.Conversation, false) != AccessFull {
			continue
		}
		x, err := s.viewTeamQuestion(ctx, r.TeamQuestion, r.Conversation)
		if errors.Is(err, pgx.ErrNoRows) {
			continue
		}
		if err != nil {
			return nil, err
		}
		x.ClaimedByName, x.ProfileName = r.ClaimedByName, r.ProfileName
		out = append(out, x)
	}
	return out, nil
}

// TeamQuestion returns one question. Once it is settled, whoever could have
// answered it still reads how it ended, without the customer's words when
// the conversation is no longer theirs to see.
func (s *Service) TeamQuestion(ctx context.Context, p *principal.Principal, id uuid.UUID) (TeamQuestionView, error) {
	if p == nil || p.Kind != principal.KindUser || !p.Has(PermReply) {
		return TeamQuestionView{}, errTeamQuestionNotFound
	}
	r, err := s.q.GetTeamQuestionRow(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return TeamQuestionView{}, errTeamQuestionNotFound
	}
	if err != nil {
		return TeamQuestionView{}, err
	}
	a, err := s.AccessOf(ctx, s.q, p, r.Conversation)
	if err != nil {
		return TeamQuestionView{}, err
	}
	if a != AccessFull {
		if was, err := s.wasAsked(ctx, s.q, p, r.Conversation); err != nil || !was || r.TeamQuestion.ClosedAt == nil {
			return TeamQuestionView{}, cmp.Or(err, error(errTeamQuestionNotFound))
		}
		tq := r.TeamQuestion
		tq.Question, tq.Intent, tq.Suggestion = "", "", ""
		return TeamQuestionView{Question: tq, AnsweredByName: r.AnsweredByName}, nil
	}
	x, err := s.viewTeamQuestion(ctx, r.TeamQuestion, r.Conversation)
	x.ClaimedByName, x.ProfileName, x.AnsweredByName = r.ClaimedByName, r.ProfileName, r.AnsweredByName
	return x, err
}

// permTeamReport goes with conversations.read_all for the team's figures:
// owners, admins and managers have it, an agent who sees every conversation
// does not.
const permTeamReport = "ai.read"

// TeamQuestionReport is the summary of a period: the team's for owners,
// admins and managers, and the member's own part for everybody.
type TeamQuestionReport struct {
	Team   *db.TeamQuestionTotalsRow
	Topics []db.TeamQuestionTopicsRow
	Hours  []db.TeamQuestionHoursRow
	Mine   db.TeamQuestionTotalsRow
}

// TeamQuestionSummary reports the questions of the last days.
func (s *Service) TeamQuestionSummary(ctx context.Context, p *principal.Principal, days int) (TeamQuestionReport, error) {
	var out TeamQuestionReport
	if p == nil || p.Kind != principal.KindUser {
		return out, errTeamQuestionNotFound
	}
	since := s.now().AddDate(0, 0, -min(max(days, 1), 90))
	var err error
	if out.Mine, err = s.q.TeamQuestionTotals(ctx, db.TeamQuestionTotalsParams{Since: since, Member: &p.ID}); err != nil || !SeesAll(p) || !p.Has(permTeamReport) {
		return out, err
	}
	team, err := s.q.TeamQuestionTotals(ctx, db.TeamQuestionTotalsParams{Since: since})
	if err != nil {
		return out, err
	}
	out.Team = &team
	if out.Topics, err = s.q.TeamQuestionTopics(ctx, since); err != nil {
		return out, err
	}
	out.Hours, err = s.q.TeamQuestionHours(ctx, db.TeamQuestionHoursParams{Since: since, Timezone: s.location(ctx).String()})
	return out, err
}
