package conversations

import (
	"context"
	"encoding/json"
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
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// detailLookupFailed is the handoff detail of a turn whose lookups failed.
const detailLookupFailed = "lookup_failed"

// TypeAIReply is the worker task of one AI turn (queue ai).
const TypeAIReply = "ai:reply"

// DefaultDebounce is how long an AI turn waits for more customer messages
// of a burst before answering them at once.
const DefaultDebounce = 3 * time.Second

// maxBurstWait bounds how long a customer who keeps writing waits: a reply
// is left to the newer message's turn only while the oldest unanswered
// message is younger than this.
const maxBurstWait = time.Minute

// maxAINotes bounds the notes for the AI given to one turn (latest win).
const maxAINotes = 20

// SetAI connects the AI module (the AI reply loop is off without it).
func (s *Service) SetAI(a *ai.Service) { s.ai = a }

// SetDebounce changes the burst delay (tests).
func (s *Service) SetDebounce(d time.Duration) { s.debounce = d }

// AIReplyPayload is the payload of a TypeAIReply task.
type AIReplyPayload struct {
	ConversationID uuid.UUID `json:"conversation_id"`
	MessageID      uuid.UUID `json:"message_id"`
}

func stateOf(c db.Conversation) State {
	return State{Owner: Owner(c.OwnerType), Mode: Mode(c.AiMode), PendingHandoff: c.PendingHandoffID != nil}
}

// takeoverMode is what the AI does once a person took over.
func takeoverMode(p *ai.Profile) Mode {
	if p != nil && p.Handoff.OnHumanTakeover == ai.TakeoverSuggest {
		return ModeSuggest
	}
	return ModeOff
}

// language is the workspace language of AI texts.
func language(ctx context.Context, q db.Querier) ai.Language {
	if strings.HasPrefix(consent.WorkspaceLocale(ctx, q), "tr") {
		return ai.LangTR
	}
	return ai.LangEN
}

// availability reports whether the AI can work in c: AI is on for the
// company, the number has an active profile and AI is allowed for the
// contact. why is a short reason when it cannot.
func (s *Service) availability(ctx context.Context, c db.Conversation, contact db.Contact) (*ai.Profile, bool, string) {
	if s.ai == nil {
		return nil, false, "disabled"
	}
	if contact.AiDisabled {
		return nil, false, "contact_disabled"
	}
	if !s.ai.Enabled(ctx) {
		return nil, false, "disabled"
	}
	mode, err := s.DepartmentsMode(ctx)
	if err != nil {
		return nil, false, "no_profile"
	}
	p, why := pickProfile(ctx, mode, c, profileSource{access: s.ai.Access, department: s.ai.ProfileForDepartment, number: s.ai.ProfileForNumber})
	if p == nil {
		return nil, false, why
	}
	if p.Status != ai.ProfileActive {
		return p, false, "profile_paused"
	}
	return p, true, ""
}

// profileSource is where pickProfile finds profiles (ai.Service).
type profileSource struct {
	access     func(ctx context.Context) (ai.AccessState, error)
	department func(ctx context.Context, departmentID uuid.UUID) (ai.Profile, error)
	number     func(ctx context.Context, phoneNumberID uuid.UUID) (ai.Profile, error)
}

// pickProfile chooses the AI profile of c (departments spec D9, D24): in
// Departments mode a department with an AI profile answers with it while
// the company has AI access, and not at all without; otherwise the
// number's profile. why is the reason when there is none.
func pickProfile(ctx context.Context, mode bool, c db.Conversation, src profileSource) (*ai.Profile, string) {
	if mode && c.DepartmentID != nil {
		dp, err := src.department(ctx, *c.DepartmentID)
		if err == nil {
			acc, err := src.access(ctx)
			if err != nil || !acc.OK {
				return nil, "no_access"
			}
			return &dp, ""
		}
	}
	p, err := src.number(ctx, c.PhoneNumberID)
	if err != nil {
		return nil, "no_profile"
	}
	return &p, ""
}

var unavailableMessages = map[string]string{
	"disabled":         "AI is turned off for the company.",
	"contact_disabled": "AI is disabled for this contact.",
	"no_profile":       "The conversation's number has no AI profile.",
	"profile_paused":   "The number's AI profile is paused.",
	"no_access":        "The company has no AI access for the department's AI profile.",
}

// persist stores a new ownership state and announces it.
func (s *Service) persist(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, next State, profileID, pending *uuid.UUID, reason string) (db.Conversation, error) {
	if !next.PendingHandoff {
		pending = nil
	}
	if profileID == nil {
		profileID = c.AiProfileID
	}
	var paused *string
	if next.Owner != OwnerAI && reason != "" {
		paused = &reason
	}
	updated, err := q.SetConversationOwnership(ctx, db.SetConversationOwnershipParams{ID: c.ID, OwnerType: string(next.Owner),
		AiMode: string(next.Mode), AiProfileID: profileID, AiPausedReason: paused, PendingHandoffID: pending})
	if err != nil {
		return updated, err
	}
	if next.Owner != OwnerAI || next.Mode != ModeAutoReply {
		// A reply of the AI that waits for its time is no longer wanted.
		if err := s.dropHeld(ctx, tx, q, updated); err != nil {
			return updated, err
		}
		if updated.AiStatus == "thinking" {
			updated.AiStatus = "idle"
		}
	}
	if next.Owner != OwnerAI {
		end := teamQuestionEnd{status: TeamQuestionHandedOver}
		if reason == "manual" {
			end.status = TeamQuestionTakenOver
		}
		if err := s.endTeamQuestion(ctx, tx, q, updated, end); err != nil {
			return updated, err
		}
	}
	if err := realtime.PublishConversationChange(ctx, tx, c, updated); err != nil {
		return updated, err
	}
	channels, err := realtime.AudienceChannels(ctx, tx, updated)
	if err != nil {
		return updated, err
	}
	return updated, realtime.PublishAll(ctx, tx, channels, realtime.HandoffEvent{
		Envelope: realtime.NewEnvelope(realtime.TypeConversationHandoff), ConversationID: updated.ID, HandoffID: pending,
		OwnerType: updated.OwnerType, AIMode: updated.AiMode, Reason: reason, Pending: updated.PendingHandoffID != nil,
		AssigneeID: updated.AssigneeID})
}

// OnInbound is messaging's inbound hook: on the first customer message it
// sets the conversation's AI mode from the number's AI profile, and for a
// conversation the AI answers (or drafts in) it schedules an AI turn after
// the debounce delay. It runs in the webhook transaction.
func (s *Service) OnInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, m db.Message) error {
	if s.ai == nil || m.Type == "reaction" || m.Type == "unsupported" || m.Type == "system" {
		return nil
	}
	contact, err := q.GetContact(ctx, c.ContactID)
	if err != nil {
		return err
	}
	if contact.AiDisabled {
		return nil
	}
	// A consent keyword (STOP, İPTAL …) is answered by the consent rules,
	// never by the AI.
	if set, err := consent.CachedSettings(ctx, q); err == nil && set.Keywords.Match(m.Body) != "" {
		return nil
	}
	if c, err = s.startAI(ctx, tx, q, c, contact); err != nil {
		return err
	}
	if c.OwnerType != string(OwnerAI) && c.AiMode != string(ModeSuggest) {
		return nil
	}
	owned := c.OwnerType == string(OwnerAI)
	if ok, err := aiMayAct(ctx, q, c, owned); err != nil {
		return err
	} else if !ok {
		if owned { // its number answers elsewhere now
			_, err = s.release(ctx, tx, q, c)
		}
		return err
	}
	quiet := s.debounce
	if owned {
		if p, ok, _ := s.availability(ctx, c, contact); ok {
			quiet = p.ReplyPace.Quiet(quiet)
		}
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeAIReply), AIReplyPayload{ConversationID: c.ID, MessageID: m.ID}, quiet)
	return err
}

// scheduleUnanswered starts an AI turn for the customer's last message
// when nobody answered it yet (the AI was just given the conversation).
func (s *Service) scheduleUnanswered(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation) error {
	latest, err := q.LatestInboundMessage(ctx, db.LatestInboundMessageParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if (c.AiHandledMessageID != nil && *c.AiHandledMessageID == latest.ID) || !messaging.WindowOpen(c.LastInboundAt, time.Now()) {
		return nil
	}
	// Unanswered: nothing was written after it. Message ids follow insertion
	// order; Meta's timestamps have one-second precision, so
	// last_message_id cannot tell.
	last, err := q.ListThreadMessages(ctx, db.ListThreadMessagesParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID, Lim: 1})
	if err != nil {
		return err
	}
	if len(last) == 0 || last[0].ID != latest.ID {
		return nil
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeAIReply), AIReplyPayload{ConversationID: c.ID, MessageID: latest.ID}, 0)
	return err
}

// setAIStatus records and announces the AI's state in a conversation.
func (s *Service) setAIStatus(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID, status, detail string) (db.Conversation, error) {
	var d *string
	if detail != "" {
		d = &detail
	}
	c, err := q.SetConversationAIStatus(ctx, db.SetConversationAIStatusParams{ID: id, AiStatus: status, AiStatusDetail: d})
	if err != nil {
		return c, err
	}
	return c, realtime.Publish(ctx, tx, realtime.ConversationChannel(id), realtime.AIStatusEvent{
		Envelope: realtime.NewEnvelope(realtime.TypeAIStatus), ConversationID: id, Status: status, Detail: detail})
}

func (s *Service) withTx(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// turn is one AI turn in progress.
type turn struct {
	conv    db.Conversation
	msgID   uuid.UUID
	contact db.Contact
	profile *ai.Profile
	lang    ai.Language
	msgs    []db.Message // context, oldest first
	request ai.Request
	intent  string
	usageID *uuid.UUID // the AI request of the reply
	lookups []ai.LookupUse
	listed  *uuid.UUID                  // the question on the knowledge base's list
	files   map[uuid.UUID]*customerFile // of the customer, read for this turn
	held    bool                        // the reply waited for its time (heldreply.go)
	cited   []uuid.UUID                 // of a held reply
}

// patience is how long a customer who keeps writing waits before a reply is
// sent although they wrote again.
func (t *turn) patience() time.Duration {
	if t.profile == nil {
		return maxBurstWait
	}
	return max(maxBurstWait, 2*t.profile.ReplyPace.Longest())
}

// HandleAIReply runs the AI turn for customer message msgID (task
// TypeAIReply). It is idempotent: a turn acts at most once per message
// (ai_handled_message_id is claimed in the transaction that sends, drafts
// or escalates), and a message followed by a newer one is skipped — the
// newer message's turn answers the burst. It never drops a turn silently:
// when the AI cannot answer a conversation it owns, a person gets it.
func (s *Service) HandleAIReply(ctx context.Context, convID, msgID uuid.UUID) error {
	if s.ai == nil || (s.readOnly != nil && s.readOnly(ctx)) {
		return nil
	}
	c, err := s.q.GetConversation(ctx, convID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	aiOwned := c.OwnerType == string(OwnerAI)
	mode := Mode(c.AiMode)
	if (!aiOwned && mode != ModeSuggest) || handled(c, msgID) {
		return nil
	}
	if ok, err := aiMayAct(ctx, s.q, c, aiOwned); err != nil || !ok {
		return err
	}
	latest, err := s.q.LatestInboundMessage(ctx, db.LatestInboundMessageParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID})
	if err != nil {
		return err
	}
	if latest.ID != msgID {
		return nil // a newer customer message has its own turn
	}
	// Composed already and waiting for its time (the task came again).
	if _, err := s.q.GetHeldAIReply(ctx, msgID); !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	t := &turn{conv: c, msgID: msgID, lang: language(ctx, s.q)}
	if t.contact, err = s.q.GetContact(ctx, c.ContactID); err != nil {
		return err
	}
	// An inactive AI agents extension decides first: before the profile,
	// the rate cap, and without showing
	// "thinking". The handoff summary is built from the messages.
	if err := s.ai.AgentsRefusal(ctx); err != nil {
		if !ai.ExtensionInactive(err) {
			return err
		}
		var lerr error
		if t.msgs, lerr = s.threadRows(ctx, c); lerr != nil {
			return lerr
		}
		return s.fail(ctx, t, ReasonExtensionInactive, ai.ExtensionState(err))
	}
	prof, ok, why := s.availability(ctx, c, t.contact)
	t.profile = prof
	if !ok {
		return s.fail(ctx, t, ReasonAIError, why)
	}
	st, err := s.ai.Settings(ctx)
	if err != nil {
		return err
	}
	n, err := s.q.CountConversationAIRequests(ctx, &c.ID)
	if err != nil {
		return err
	}
	if n >= int64(st.RepliesPerHour()) {
		return s.fail(ctx, t, ReasonAIError, "rate_limited")
	}
	if aiOwned && mode == ModeAutoReply && !messaging.WindowOpen(c.LastInboundAt, time.Now()) {
		return s.fail(ctx, t, ReasonWindowClosed, "")
	}
	if err := s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		_, err := s.setAIStatus(ctx, tx, q, c.ID, "thinking", "")
		return err
	}); err != nil {
		return err
	}

	rows, err := s.threadRows(ctx, c)
	if err != nil {
		return err
	}
	if !aiOwned && answeredByPerson(rows, msgID) {
		return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			_, err := s.setAIStatus(ctx, tx, q, c.ID, "idle", "")
			return err
		})
	}
	rows = unansweredLast(rows, c.AiHandledMessageID)
	t.msgs = rows
	files, waiting, err := s.customerFiles(ctx, *prof, rows)
	if err != nil {
		return err
	}
	if waiting {
		return s.lookAgain(ctx, t)
	}
	t.files = files
	notes, err := s.q.ListAINotes(ctx, db.ListAINotesParams{ConversationID: c.ID, Lim: maxAINotes})
	if err != nil {
		return err
	}
	slices.Reverse(notes)
	t.request = BuildTurn(TurnInput{Profile: *prof, Settings: st, Lang: t.lang, Messages: rows, Notes: notes, Contact: t.contact, Files: t.files})
	purpose := ai.PurposeReply
	if !aiOwned {
		purpose = ai.PurposeSuggest
	}
	// Whose data a lookup may read is decided here, never by the model.
	res, uses, gerr := s.ai.GenerateWithLookups(ctx, ai.Call{Purpose: purpose, ProfileID: &prof.ID, ConversationID: &c.ID, ContactID: &c.ContactID, Request: t.request},
		ai.Lookups{Groups: prof.Lookups, Scope: ai.LookupScope{ProfileID: prof.ID, ConversationID: &c.ID, ContactID: &c.ContactID,
			Phone: t.contact.Phone(), Language: t.lang}})
	t.lookups = uses
	if res.ImagesUnseen {
		t.picturesUnseen()
	}
	if gerr != nil {
		kind := string(ai.KindOf(gerr))
		if kind == "" {
			kind = "error"
		}
		s.log.WarnContext(ctx, "ai turn failed", "conversation_id", c.ID, "kind", kind)
		switch aiFailureReason(gerr) {
		case ReasonExtensionInactive:
			// The AI agents extension is not active: a person answers;
			// the detail is the extension's state.
			return s.fail(ctx, t, ReasonExtensionInactive, ai.ExtensionState(gerr))
		case ReasonAICredits:
			// AI with Messora's keys pauses until the monthly reset or a
			// top-up; the conversation goes to a person, the people who
			// manage AI are told once per month.
			if err := s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error { return s.ai.NotifyCreditsExhausted(ctx, tx, q) }); err != nil {
				return err
			}
			return s.fail(ctx, t, ReasonAICredits, kind)
		}
		return s.fail(ctx, t, ReasonAIError, kind)
	}
	raw := res.Structured
	if len(raw) == 0 {
		raw = []byte(res.Text)
	}
	reply, err := ai.DecodeReply(raw)
	if err != nil {
		return s.fail(ctx, t, ReasonAIError, string(ai.KindInvalidOutput))
	}
	t.intent = reply.Intent
	var usageID *uuid.UUID
	if res.UsageID != uuid.Nil {
		usageID = &res.UsageID
	}
	t.usageID = usageID
	if s.citer != nil && strings.TrimSpace(reply.Unanswered) != "" {
		if t.listed, err = s.citer.Unanswered(ctx, c.ID, prof.ID, reply.Unanswered); err != nil {
			s.log.WarnContext(ctx, "unanswered question not kept", "conversation_id", c.ID, "err", err)
		}
	}
	if ai.LookupsFailed(uses) {
		// The AI could not read what it needed: it does not guess.
		return s.fail(ctx, t, ReasonNoAnswer, detailLookupFailed)
	}
	if !aiOwned {
		return s.draft(ctx, t, "suggestion", reply, usageID)
	}
	d := t.decide(reply, c.AiAskedBack)
	if d.Escalate {
		if quiet, err := s.answersMachine(ctx, t, d.Reason); err != nil {
			return err
		} else if quiet {
			return s.leave(ctx, t)
		}
		if t.sensitive(reply) {
			// Nothing of the document is written down a second time.
			return s.escalate(ctx, t, d.Reason, d.Detail, FallbackSummary(t.msgs, d.Reason, "", t.lang), nil)
		}
		if asked, err := s.askTeam(ctx, t, reply, d); asked || err != nil {
			return err
		}
		sum := s.summarize(ctx, t, d.Reason)
		return s.escalate(ctx, t, d.Reason, d.Detail, sum, reply.ExtractedFields)
	}
	if mode == ModeAwaitingApproval {
		return s.draft(ctx, t, "approval", reply, usageID, d)
	}
	if held, err := s.hold(ctx, t, reply, usageID); held || err != nil {
		return err
	}
	return s.send(ctx, t, reply, usageID, d)
}

// threadRows are the last messages of a conversation an AI turn sees, oldest
// first.
func (s *Service) threadRows(ctx context.Context, c db.Conversation) ([]db.Message, error) {
	st, err := s.ai.Settings(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListThreadMessages(ctx, db.ListThreadMessagesParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID,
		Lim: int32(st.ContextSize())}) //nolint:gosec // bounded by MaxContextMessages
	if err != nil {
		return nil, err
	}
	slices.Reverse(rows)
	return rows, nil
}

// customerBurst is the text of the customer's messages since the business
// last wrote (what this turn answers).
func customerBurst(msgs []db.Message) string {
	var parts []string
	for i := len(msgs) - 1; i >= 0 && msgs[i].Direction == "inbound"; i-- {
		parts = append([]string{msgs[i].Body}, parts...)
	}
	return strings.Join(parts, "\n")
}

// aiFailureReason is the handoff reason of a failed AI call: an inactive
// AI agents extension, used-up credits, or an AI error.
func aiFailureReason(err error) Reason {
	switch {
	case ai.ExtensionInactive(err):
		return ReasonExtensionInactive
	case ai.KindOf(err) == ai.KindCreditsExhausted:
		return ReasonAICredits
	}
	return ReasonAIError
}

// fail ends a turn the AI could not do: a conversation the AI owns goes to
// a person (escalation with the reason), a suggestion turn shows the error.
func (s *Service) fail(ctx context.Context, t *turn, reason Reason, detail string) error {
	if t.conv.OwnerType == string(OwnerAI) {
		return s.escalate(ctx, t, reason, detail, FallbackSummary(t.msgs, reason, t.intent, t.lang), nil)
	}
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := q.SetConversationAIHandled(ctx, db.SetConversationAIHandledParams{ID: t.conv.ID, MessageID: &t.msgID}); err != nil {
			return err
		}
		if err := recordLookups(ctx, tx, q, t); err != nil {
			return err
		}
		if _, err := s.setAIStatus(ctx, tx, q, t.conv.ID, "error", detail); err != nil {
			return err
		}
		_, err := activity.Record(ctx, tx, q, t.conv.ID, activity.AIError, activity.AI, activity.Data{"reason": string(reason), "detail": detail})
		return err
	})
}

// summarize asks the AI for the handoff summary; when it cannot (or the
// turn failed because of the AI), the summary is built from the messages.
func (s *Service) summarize(ctx context.Context, t *turn, reason Reason) Summary {
	fallback := FallbackSummary(t.msgs, reason, t.intent, t.lang)
	// No AI call when the AI failed or its extension is not active.
	if reason == ReasonAIError || reason == ReasonExtensionInactive || t.profile == nil || len(t.request.Messages) == 0 {
		return fallback
	}
	res, err := s.ai.Generate(ctx, ai.Call{Purpose: ai.PurposeSummarize, ProfileID: &t.profile.ID, ConversationID: &t.conv.ID,
		ContactID: &t.conv.ContactID, Request: summaryRequest(t.request, reason, t.lang)})
	if err != nil {
		return fallback
	}
	raw := res.Structured
	if len(raw) == 0 {
		raw = []byte(res.Text)
	}
	var sum Summary
	if json.Unmarshal(raw, &sum) != nil || strings.TrimSpace(sum.Text) == "" {
		return fallback
	}
	sum.Source = "ai"
	if sum.Need == "" {
		sum.Need = fallback.Need
	}
	if sum.NextAction == "" {
		sum.NextAction = fallback.NextAction
	}
	return sum
}

// Citer keeps which records an AI answer is based on, so that people in
// the inbox can see them (the knowledge base).
type Citer interface {
	Cite(ctx context.Context, q *db.Queries, conversation, usage uuid.UUID, records []uuid.UUID) error
	// Unanswered keeps a question the AI, with this profile, could not answer.
	Unanswered(ctx context.Context, conversation, profile uuid.UUID, question string) (*uuid.UUID, error)
}

// SetCiter connects the knowledge base.
func (s *Service) SetCiter(c Citer) { s.citer = c }

func (s *Service) cite(ctx context.Context, q *db.Queries, t *turn, reply ai.Reply) error {
	ids := t.cited
	if !t.held {
		ids = ai.Cited(reply, t.lookups)
	}
	if s.citer == nil || t.usageID == nil || len(ids) == 0 {
		return nil
	}
	return s.citer.Cite(ctx, q, t.conv.ID, *t.usageID, ids)
}

// recordLookups puts the turn's lookups on the timeline: which tool, how it
// ended and how much it found.
func recordLookups(ctx context.Context, tx pgx.Tx, q *db.Queries, t *turn) error {
	for _, u := range t.lookups {
		if _, err := activity.Record(ctx, tx, q, t.conv.ID, activity.AILookup, activity.AI, activity.Data{"tool": u.Tool,
			"group": u.Group, "status": string(u.Status), "count": u.Count}); err != nil {
			return err
		}
	}
	return nil
}

// lockTurn locks the conversation and checks that the turn may still act:
// the AI still owns it (or still drafts in it) and the message is not
// handled yet. It claims the message. A turn that may not act clears the
// "thinking" status it set.
func (s *Service) lockTurn(ctx context.Context, tx pgx.Tx, q *db.Queries, t *turn, needAI bool) (db.Conversation, bool, error) {
	c, err := q.LockConversation(ctx, t.conv.ID)
	if err != nil {
		return c, false, err
	}
	// Whatever becomes of the turn, nothing waits any more.
	if err := q.DeleteHeldAIReplies(ctx, c.ID); err != nil {
		return c, false, err
	}
	may, err := aiMayAct(ctx, q, c, needAI)
	if err != nil {
		return c, false, err
	}
	done := handled(c, t.msgID)
	if !done {
		// The AI read the data even when its answer is no longer needed.
		if err := recordLookups(ctx, tx, q, t); err != nil {
			return c, false, err
		}
	}
	if done || !may ||
		(needAI && c.OwnerType != string(OwnerAI)) || (!needAI && c.AiMode != string(ModeSuggest)) {
		// Done already, a person took over meanwhile, or the AI may not
		// answer here any more.
		if c.AiStatus == "thinking" {
			_, err = s.setAIStatus(ctx, tx, q, c.ID, "idle", "")
		}
		return c, false, err
	}
	// Somebody answered the message from the phone meanwhile.
	asked, err := q.GetMessage(ctx, t.msgID)
	if err != nil {
		return c, false, err
	}
	answered, err := messaging.RepliedFromPhone(ctx, q, c.ContactID, c.PhoneNumberID, asked.OccurredAt)
	if err != nil {
		return c, false, err
	}
	if answered {
		if c.AiStatus == "thinking" {
			_, err = s.setAIStatus(ctx, tx, q, c.ID, "idle", "")
		}
		return c, false, err
	}
	return c, true, q.SetConversationAIHandled(ctx, db.SetConversationAIHandledParams{ID: c.ID, MessageID: &t.msgID})
}

// lockReply is lockTurn for a reply or a draft: when the customer wrote again
// while it was composed, it is left out, and the newer message's turn
// answers everything at once (at most for maxBurstWait).
func (s *Service) lockReply(ctx context.Context, tx pgx.Tx, q *db.Queries, t *turn, needAI bool) (db.Conversation, bool, error) {
	c, err := q.LockConversation(ctx, t.conv.ID)
	if err != nil {
		return c, false, err
	}
	latest, err := q.LatestInboundMessage(ctx, db.LatestInboundMessageParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID})
	if err != nil {
		return c, false, err
	}
	if after(latest.ID, t.msgID) && (t.held || time.Since(burstStart(t.msgs)) < t.patience()) {
		// The AI read the data all the same.
		if err := recordLookups(ctx, tx, q, t); err != nil {
			return c, false, err
		}
		if err := q.DeleteHeldAIReplies(ctx, c.ID); err != nil {
			return c, false, err
		}
		_, err := s.setAIStatus(ctx, tx, q, c.ID, "idle", "")
		return c, false, err
	}
	return s.lockTurn(ctx, tx, q, t, needAI)
}

// CancelPendingReply drops the AI's turn for everything the customer wrote so
// far: a turn that waits or is being composed neither sends nor drafts. The
// next customer message gets a turn again if the AI still answers the
// conversation. For whoever answers in the AI's place without taking the
// conversation over; a change of owner stops the AI by itself. It locks the
// conversation in tx.
func (s *Service) CancelPendingReply(ctx context.Context, tx pgx.Tx, q *db.Queries, conversation uuid.UUID) error {
	c, err := q.LockConversation(ctx, conversation)
	if err != nil {
		return err
	}
	latest, err := q.LatestInboundMessage(ctx, db.LatestInboundMessageParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID})
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if err == nil && !handled(c, latest.ID) {
		if err := q.SetConversationAIHandled(ctx, db.SetConversationAIHandledParams{ID: c.ID, MessageID: &latest.ID}); err != nil {
			return err
		}
	}
	return s.dropHeld(ctx, tx, q, c)
}

// CancelPendingRepliesOfNumber is CancelPendingReply for every conversation of
// a number (its id at Messora): something else answers the number from now on.
// It locks them in tx, in the order of their ids.
func (s *Service) CancelPendingRepliesOfNumber(ctx context.Context, tx pgx.Tx, q *db.Queries, phoneNumber uuid.UUID) error {
	ids, err := q.LockAIConversationsOfNumber(ctx, phoneNumber)
	if err != nil {
		return err
	}
	for _, id := range ids {
		if err := s.CancelPendingReply(ctx, tx, q, id); err != nil {
			return err
		}
	}
	return nil
}

// escalate hands the conversation of a turn to a person.
func (s *Service) escalate(ctx context.Context, t *turn, reason Reason, detail string, sum Summary, fields map[string]*string) error {
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, ok, err := s.lockTurn(ctx, tx, q, t, true)
		if err != nil || !ok {
			return err
		}
		waiting := c.WaitingSince
		if c, err = s.escalateTx(ctx, tx, q, c, reason, detail, sum, fields, t.profile); err != nil {
			return err
		}
		return s.sendHandoffMessage(ctx, tx, q, c, t.profile, reason, waiting)
	})
}

func truncateRunes(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

// escalateTx records an escalation of conversation c (owned by the AI):
// the handoff with the summary, the new ownership (a person, waiting),
// the AI status, the timeline, the audit log, and notices to the people
// who may take it: the assignee, or everyone who can answer it.
func (s *Service) escalateTx(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, reason Reason, detail string, sum Summary,
	fields map[string]*string, prof *ai.Profile) (db.Conversation, error) {
	c, err := s.assignOnHandoff(ctx, tx, q, c, prof)
	if err != nil {
		return c, err
	}
	next, err := Next(stateOf(c), Event{Action: Escalate, TakeoverMode: takeoverMode(prof), AIAvailable: prof != nil})
	if err != nil {
		return c, err
	}
	collected := map[string]string{}
	for k, v := range fields {
		if v != nil && strings.TrimSpace(*v) != "" {
			collected[k] = truncateRunes(strings.TrimSpace(*v), 500)
		}
	}
	raw, _ := json.Marshal(collected)
	to := "pool"
	if c.AssigneeID != nil {
		to = "human"
	}
	source := sum.Source
	if source == "" {
		source = "none"
	}
	h, err := q.InsertConversationHandoff(ctx, db.InsertConversationHandoffParams{ConversationID: c.ID, FromType: "ai", ToType: to,
		ToUserID: c.AssigneeID, Reason: string(reason), ReasonDetail: truncateRunes(detail, 500), Summary: truncateRunes(sum.Text, 4000),
		SummarySource: source, DetectedNeed: truncateRunes(sum.Need, 1000), SuggestedNextAction: truncateRunes(sum.NextAction, 1000),
		CollectedFields: raw, ActorType: activity.ActorAI})
	if err != nil {
		return c, err
	}
	var profileID *uuid.UUID
	if prof != nil {
		profileID = &prof.ID
	}
	updated, err := s.persist(ctx, tx, q, c, next, profileID, &h.ID, string(reason))
	if err != nil {
		return updated, err
	}
	status, statusDetail := "idle", ""
	if reason == ReasonAIError {
		status, statusDetail = "error", detail
	}
	if updated, err = s.setAIStatus(ctx, tx, q, c.ID, status, statusDetail); err != nil {
		return updated, err
	}
	if _, err := activity.Record(ctx, tx, q, c.ID, activity.Escalation, activity.AI, activity.Data{"handoff_id": h.ID,
		"reason": string(reason), "detail": detail, "to": to}); err != nil {
		return updated, err
	}
	// Automations may react to the escalation (trigger ai_escalation).
	if err := trigger.Emit(ctx, tx, q, trigger.Event{Type: trigger.AIEscalation, Key: "escalation:" + h.ID.String(), ContactID: c.ContactID,
		ConversationID: &c.ID, PhoneNumberID: &c.PhoneNumberID, Reason: string(reason), Body: sum.Text}); err != nil {
		return updated, err
	}
	if err := audit.Record(ctx, q, audit.Entry{Action: "conversation.escalate", EntityType: "conversation", EntityID: &c.ID,
		Changes: map[string]any{"reason": string(reason), "handoff_id": h.ID, "owner_type": []any{c.OwnerType, updated.OwnerType}}}); err != nil {
		return updated, err
	}
	return updated, s.notify(ctx, tx, q, updated, NoticeEscalated, nil)
}

// notify tells the people who may take conversation c about it: target,
// else its assignee, else the team (tellTeam: who can answer it).
func (s *Service) notify(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, kind string, target *uuid.UUID) error {
	if target == nil {
		target = c.AssigneeID
	}
	if target == nil {
		return NotifyTeam(ctx, tx, c.ID, kind)
	}
	if err := notifyHandedOver(ctx, tx, q, c, []uuid.UUID{*target}); err != nil {
		return err
	}
	return noticeEvent(ctx, tx, c, kind, []uuid.UUID{*target})
}

// noticeEvent shows a notice of c in the open panels of users.
func noticeEvent(ctx context.Context, tx pgx.Tx, c db.Conversation, kind string, users []uuid.UUID) error {
	ev := realtime.NewNotificationEvent(kind)
	ev.ContactID, ev.ConversationID = &c.ContactID, &c.ID
	channels := make([]string, len(users))
	for i, u := range users {
		channels[i] = realtime.PersonalChannel(u)
	}
	return realtime.PublishAll(ctx, tx, channels, ev)
}

// disclosed returns the reply with the AI disclosure in front when the
// profile discloses in the first message and the conversation has not had
// it yet.
func (s *Service) disclosed(ctx context.Context, q *db.Queries, c db.Conversation, p *ai.Profile, lang ai.Language, text string) (string, bool) {
	if p == nil || p.DisclosureMode != ai.DiscloseFirstMessage || c.AiDisclosedAt != nil {
		return text, false
	}
	st, err := s.ai.Settings(ctx)
	if err != nil {
		return text, false
	}
	d := strings.TrimSpace(st.Disclosure.For(lang))
	if d == "" {
		return text, false
	}
	return d + "\n\n" + text, true
}

// send delivers an auto reply through the normal send path (window and
// consent rules apply) and runs the actions the reply asked for.
func (s *Service) send(ctx context.Context, t *turn, reply ai.Reply, usageID *uuid.UUID, d Decision) error {
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, ok, err := s.lockReply(ctx, tx, q, t, true)
		if err != nil || !ok {
			return err
		}
		text, disclose := s.disclosed(ctx, q, c, t.profile, t.lang, strings.TrimSpace(reply.Reply))
		if len([]rune(text)) > 4096 {
			text = string([]rune(text)[:4096])
		}
		sp, err := tx.Begin(ctx)
		if err != nil {
			return err
		}
		m, err := s.msg.QueueTx(ctx, sp, messaging.SendInput{PhoneNumberID: &c.PhoneNumberID, ContactID: &c.ContactID, Type: "text",
			Text: &whatsapp.Text{Body: text}, Source: "ai", Automatic: webhooks.KindAI, SentBy: activity.ActorAI, AIUsageID: usageID})
		if ae, isApp := apperr.As(err); isApp {
			_ = sp.Rollback(ctx)
			reason, detail := ReasonAIError, ae.Code
			if ae.Code == "OUTSIDE_SERVICE_WINDOW" {
				reason, detail = ReasonWindowClosed, ""
			}
			_, err := s.escalateTx(ctx, tx, q, c, reason, detail, FallbackSummary(t.msgs, reason, reply.Intent, t.lang), reply.ExtractedFields, t.profile)
			return err
		}
		if err != nil {
			return err
		}
		if err := sp.Commit(ctx); err != nil {
			return err
		}
		if err := q.SetConversationAIAskedBack(ctx, db.SetConversationAIAskedBackParams{ID: c.ID, Asked: d.AskBack}); err != nil {
			return err
		}
		if disclose {
			if err := q.MarkConversationAIDisclosed(ctx, c.ID); err != nil {
				return err
			}
		}
		if _, err := activity.Record(ctx, tx, q, c.ID, activity.AIReplySent, activity.AI, activity.Data{"message_id": m.ID,
			"confidence": reply.Confidence, "intent": reply.Intent}); err != nil {
			return err
		}
		if err := s.cite(ctx, q, t, reply); err != nil {
			return err
		}
		completed, err := s.act(ctx, tx, q, c, t, reply, d)
		if err != nil {
			return err
		}
		if completed && t.profile != nil && t.profile.DataCollection.HandoffWhenComplete {
			if c, err = q.GetConversation(ctx, c.ID); err != nil {
				return err
			}
			sum := FallbackSummary(t.msgs, ReasonProfileComplete, reply.Intent, t.lang)
			_, err = s.escalateTx(ctx, tx, q, c, ReasonProfileComplete, "", sum, reply.ExtractedFields, t.profile)
			return err
		}
		_, err = s.setAIStatus(ctx, tx, q, c.ID, "idle", "")
		return err
	})
}

// draft stores an AI reply for a person: a suggestion (suggest mode) or a
// reply waiting for approval.
func (s *Service) draft(ctx context.Context, t *turn, kind string, reply ai.Reply, usageID *uuid.UUID, decision ...Decision) error {
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, ok, err := s.lockReply(ctx, tx, q, t, kind == "approval")
		if err != nil || !ok {
			return err
		}
		body := strings.TrimSpace(reply.Reply)
		if kind == "approval" {
			body, _ = s.disclosed(ctx, q, c, t.profile, t.lang, body)
		}
		if body != "" {
			if err := q.SupersedeAIDrafts(ctx, c.ID); err != nil {
				return err
			}
			dr, err := q.InsertAIDraft(ctx, db.InsertAIDraftParams{ConversationID: c.ID, MessageID: &t.msgID, Kind: kind,
				Body: truncateRunes(body, 4096), Confidence: reply.Confidence, Intent: truncateRunes(reply.Intent, 100), AiUsageID: usageID})
			if err != nil {
				return err
			}
			if _, err := activity.Record(ctx, tx, q, c.ID, activity.AIDraftCreated, activity.AI, activity.Data{"draft_id": dr.ID,
				"kind": kind, "confidence": reply.Confidence, "intent": reply.Intent}); err != nil {
				return err
			}
			if err := s.cite(ctx, q, t, reply); err != nil {
				return err
			}
		}
		if len(decision) > 0 {
			if _, err := s.act(ctx, tx, q, c, t, reply, decision[0]); err != nil {
				return err
			}
		}
		_, err = s.setAIStatus(ctx, tx, q, c.ID, "idle", "")
		return err
	})
}

// act applies what an AI reply asked for and the profile allows: collected
// contact fields and automations. Refused actions are recorded. completed
// reports that this turn completed the profile of a new contact.
func (s *Service) act(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, t *turn, reply ai.Reply, d Decision) (bool, error) {
	completed, err := s.collect(ctx, tx, q, c, t, reply)
	if err != nil {
		return false, err
	}
	for _, a := range d.Actions {
		id, ok := strings.CutPrefix(a, "automation:")
		if !ok {
			if _, err := activity.Record(ctx, tx, q, c.ID, activity.AIAction, activity.AI, activity.Data{"action": a, "status": "requested"}); err != nil {
				return false, err
			}
			continue
		}
		autoID, err := uuid.Parse(id)
		if err != nil {
			continue
		}
		if err := s.startAutomation(ctx, tx, q, c, t.msgID, autoID); err != nil {
			return false, err
		}
	}
	for _, a := range d.Refused {
		if _, err := activity.Record(ctx, tx, q, c.ID, activity.AIAction, activity.AI, activity.Data{"action": a, "status": "not_allowed"}); err != nil {
			return false, err
		}
	}
	return completed, nil
}

// setContactField stores a field the AI collected.
func setContactField(ctx context.Context, q *db.Queries, contactID uuid.UUID, key, val string) error {
	if attr, ok := strings.CutPrefix(key, "attr:"); ok {
		return q.SetContactAttribute(ctx, db.SetContactAttributeParams{ID: contactID, Key: attr, Value: val})
	}
	p := db.UpdateContactParams{ID: contactID}
	switch key {
	case "name":
		p.Name = &val
	case "email":
		p.SetEmail, p.Email = true, &val
	case "var1":
		p.SetVar1, p.Var1 = true, &val
	case "var2":
		p.SetVar2, p.Var2 = true, &val
	case "var3":
		p.SetVar3, p.Var3 = true, &val
	case "var4":
		p.SetVar4, p.Var4 = true, &val
	case "var5":
		p.SetVar5, p.Var5 = true, &val
	default:
		return nil
	}
	_, err := q.UpdateContact(ctx, p)
	return err
}

// startAutomation runs an automation the AI asked for (and the profile
// allows) for the conversation, once per customer message.
func (s *Service) startAutomation(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, msgID, autoID uuid.UUID) error {
	a, err := q.GetAutomation(ctx, autoID)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !a.Active) {
		_, err := activity.Record(ctx, tx, q, c.ID, activity.AIAction, activity.AI, activity.Data{"action": "start_automation",
			"automation_id": autoID, "status": "unavailable"})
		return err
	}
	if err != nil {
		return err
	}
	key := "ai:" + msgID.String() + ":" + autoID.String()
	ev := trigger.Event{Type: "ai_action", Key: key, ContactID: c.ContactID, ConversationID: &c.ID, PhoneNumberID: &c.PhoneNumberID, MessageID: &msgID}
	raw, _ := json.Marshal(ev)
	runID, err := q.InsertAutomationRun(ctx, db.InsertAutomationRunParams{AutomationID: a.ID, AutomationVersion: a.Version, EventKey: key,
		Event: raw, ContactID: &c.ContactID, ConversationID: &c.ID, StartedBy: activity.ActorAI})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // already started for this message
	}
	if err != nil {
		return err
	}
	if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(automation.TypeRun), automation.RunPayload(runID, true), 0); err != nil {
		return err
	}
	if _, err := activity.Record(ctx, tx, q, c.ID, activity.AIAction, activity.AI, activity.Data{"action": "start_automation",
		"automation_id": a.ID, "automation_name": a.Name, "run_id": runID}); err != nil {
		return err
	}
	return activity.AnnounceRun(ctx, tx, q, runID, true)
}
