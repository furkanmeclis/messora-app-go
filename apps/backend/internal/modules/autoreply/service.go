package autoreply

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Verdicts (auto_reply_checks.verdict).
const (
	Automatic = "automatic"
	Real      = "real"
	Undecided = "undecided"
)

// Who decided (auto_reply_checks.decided_by).
const (
	BySignals  = "signals"
	ByAI       = "ai"
	ByAgent    = "agent"
	BySameText = "same_text"
)

// States of the question to the AI (auto_reply_checks.ai_state).
const (
	aiNone    = "none"
	aiQueued  = "queued"
	aiAsked   = "asked"
	aiFailed  = "failed"
	aiLimited = "limited"
)

// Tasks.
const (
	// TypeRecheck lets one message go on whose time to wait is over.
	TypeRecheck = "autoreply:recheck"
	// TypeSettle looks at one message again: its delivery report came, or
	// may have come by now. A message kept back is decided earlier by it,
	// and at the latest by TypeRecheck, so it leaves the critical slots to
	// the customers' messages.
	TypeSettle = "autoreply:settle"
	// TypeAI asks the AI about one message.
	TypeAI = "autoreply:ai"
	// TypeSweep is the per-workspace minute task that lets messages go on
	// whose own task was lost.
	TypeSweep = "autoreply:sweep"
)

const (
	// waitDelivery is how long a message waits for a delivery report;
	// waitAI how long for the AI's answer.
	waitDelivery = 5 * time.Second
	waitAI       = 25 * time.Second
	// settle is when a message marked as automatic is looked at once more:
	// a report may have been stored in the very moment it was decided.
	settle = 10 * time.Second
	// cacheTTL bounds how long another process uses settings older than a
	// change made through the API.
	cacheTTL = 15 * time.Second
)

// TaskPayload names the message of a task.
type TaskPayload struct {
	MessageID uuid.UUID `json:"message_id"`
}

// Detector is the AI module as this one uses it.
type Detector interface {
	Enabled(ctx context.Context) bool
	Access(ctx context.Context) (ai.AccessState, error)
	DetectAutoReply(ctx context.Context, in ai.AutoReplyInput) (verdict string, usage *uuid.UUID, err error)
}

// Options connect the service to the rest of the inbox.
type Options struct {
	AI Detector
	// Waiting tells the response clocks that the customer waits after all,
	// or no longer (sla.Service.OnNoReply).
	Waiting func(ctx context.Context, q *db.Queries, c db.Conversation, needed bool) error
	// CanAnswer reports whether the caller may answer in a conversation.
	CanAnswer func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (bool, error)
}

// Service recognises automatic messages and carries out the consequences.
type Service struct {
	pool  *pgxpool.Pool
	q     *db.Queries
	msg   *messaging.Service
	camp  *campaigns.Service
	opts  Options
	log   *slog.Logger
	now   func() time.Time
	cache *tenant.Cache[Stored]
}

// New returns the service.
func New(pool *pgxpool.Pool, msg *messaging.Service, camp *campaigns.Service, opts Options, log *slog.Logger) *Service {
	return &Service{pool: pool, q: db.New(pool), msg: msg, camp: camp, opts: opts, log: log, now: time.Now, cache: tenant.NewCache[Stored](cacheTTL)}
}

// SetAI replaces the AI (tests).
func (s *Service) SetAI(d Detector) { s.opts.AI = d }

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

func (s *Service) settings(ctx context.Context, q *db.Queries) (Stored, error) {
	if v, ok := s.cache.Get(ctx); ok {
		return v, nil
	}
	v, err := Load(ctx, q)
	if err != nil {
		return v, err
	}
	s.cache.Set(ctx, v)
	return v, nil
}

// On reports whether automatic messages are recognised on a number.
func (s *Service) On(ctx context.Context, phone uuid.UUID) (bool, error) {
	st, err := s.settings(ctx, s.q)
	return st.For(phone).Mode != ModeOff, err
}

// inTx runs a transaction with the lock order of a webhook; it may run
// again after a deadlock.
func (s *Service) inTx(ctx context.Context, fn func(ctx context.Context, tx pgx.Tx, q *db.Queries) error) error {
	return s.msg.InTxLikeWebhook(ctx, "auto reply", fn)
}

// reading reads the person's thread and what the signals say about m.
func reading(ctx context.Context, q *db.Queries, st Settings, m db.Message) (Reading, error) {
	thread, err := q.AutoReplyThreads(ctx, db.AutoReplyThreadsParams{ContactIds: []uuid.UUID{m.ContactID}, Since: m.OccurredAt.Add(-lookBack), PerContact: threadLimit})
	if err != nil {
		return Reading{}, err
	}
	return read(st, db.AutoReplyThreadsRow{ID: m.ID, ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID, Type: m.Type, Body: m.Body, OccurredAt: m.OccurredAt}, thread), nil
}

func quoted(m db.Message) bool {
	in := messaging.RawInbound(m)
	return m.ReplyToWamid != nil || in.Context != nil || in.Referral != nil
}

func eligibleMessage(ctx context.Context, q *db.Queries, m db.Message) (bool, error) {
	if m.Direction != "inbound" || m.Type != "text" {
		return false, nil
	}
	set, err := consent.CachedSettings(ctx, q)
	if err != nil {
		return false, err
	}
	return eligible(m.Type, m.Body, quoted(m), set.Keywords), nil
}

// mayAsk reports whether the AI may be asked about messages of a contact.
func (s *Service) mayAsk(ctx context.Context, q *db.Queries, st Settings, contact uuid.UUID) (bool, error) {
	if !st.AI.Enabled || s.opts.AI == nil || !s.opts.AI.Enabled(ctx) {
		return false, nil
	}
	c, err := q.GetContact(ctx, contact)
	return err == nil && !c.AiDisabled, err
}

func payload(id uuid.UUID) TaskPayload { return TaskPayload{MessageID: id} }

// OnInbound is messaging's hook for a new customer text: it decides, or
// keeps back what the message starts until it can. A message it does not
// return a decision for is like any other.
func (s *Service) OnInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, newContact bool) (*db.AutoReplyCheck, error) {
	all, err := s.settings(ctx, q)
	if err != nil {
		return nil, err
	}
	st := all.For(m.PhoneNumberID)
	if st.Mode == ModeOff {
		return nil, nil
	}
	if ok, err := eligibleMessage(ctx, q, m); err != nil || !ok {
		return nil, err
	}
	// Messages of one person are decided one after the other.
	if _, err := q.LockConversationByThread(ctx, db.LockConversationByThreadParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID}); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	k := db.AutoReplyCheck{MessageID: m.ID, ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID, NewContact: newContact,
		Signals: []string{}, Skipped: []string{}, AiState: aiNone, TextHash: hashOf(m.Body), Verdict: Real, DecidedBy: BySignals}
	recheck := time.Duration(0)
	switch said, err := q.GetAutoReplyCorrection(ctx, db.GetAutoReplyCorrectionParams{ContactID: m.ContactID, TextHash: k.TextHash}); {
	case err == nil:
		k.DecidedBy = BySameText
		if said {
			k.Verdict = Automatic
		}
	case !errors.Is(err, pgx.ErrNoRows):
		return nil, err
	default:
		r, err := reading(ctx, q, st, m)
		if err != nil {
			return nil, err
		}
		apply(&k, r)
		switch {
		case r.automatic(st):
			k.Verdict, recheck = Automatic, settle
		case r.worthWaiting(st):
			k.Verdict, recheck = Undecided, waitDelivery
		case r.undecided(st):
			ask, err := s.mayAsk(ctx, q, st, m.ContactID)
			if err != nil || !ask {
				return nil, err
			}
			k.Verdict, k.AiState, recheck = Undecided, aiQueued, waitAI
		default:
			return nil, nil
		}
	}
	switch k.Verdict {
	case Automatic:
		k.Skipped = st.skips()
	case Undecided:
		// The message itself is in the inbox at once; only what cannot be
		// taken back waits.
		k.Skipped = slices.DeleteFunc(st.skips(), func(w string) bool { return w == messaging.SkipUnread })
		if k.Held = len(k.Skipped) > 0; k.Held {
			due := s.now().Add(recheck)
			k.DueAt = &due
		}
	}
	saved, err := q.InsertAutoReplyCheck(ctx, db.InsertAutoReplyCheckParams{MessageID: k.MessageID, ContactID: k.ContactID, PhoneNumberID: k.PhoneNumberID,
		Verdict: k.Verdict, DecidedBy: k.DecidedBy, Signals: k.Signals, Phrase: k.Phrase, DelaySeconds: k.DelaySeconds, ReferenceMessageID: k.ReferenceMessageID,
		Awaiting: k.Awaiting, Held: k.Held, DueAt: k.DueAt, Skipped: k.Skipped, NewContact: k.NewContact, AiState: k.AiState, TextHash: k.TextHash})
	if errors.Is(err, pgx.ErrNoRows) {
		k, err := q.GetAutoReplyCheck(ctx, m.ID) // decided before (a history copy that came again)
		return &k, err
	}
	if err != nil {
		return nil, err
	}
	if saved.Verdict == Automatic {
		if err := s.credit(ctx, tx, q, &saved, m, st); err != nil {
			return nil, err
		}
		if saved, err = save(ctx, q, saved); err != nil {
			return nil, err
		}
		if err := s.progress(ctx, tx, q, saved); err != nil {
			return nil, err
		}
	}
	if saved.AiState == aiQueued {
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeAI), payload(m.ID), 0); err != nil {
			return nil, err
		}
	}
	if recheck > 0 {
		if err := again(ctx, tx, afterWait(saved), m.ID, recheck); err != nil {
			return nil, err
		}
	}
	return &saved, nil
}

// OnDelivery is messaging's hook for a delivery or read time of ours that
// became known: replies measured by it are looked at again. It only queues
// (the status transaction holds the message, not the conversation).
func (s *Service) OnDelivery(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error {
	ids, err := q.AutoRepliesMeasuredBy(ctx, &m.ID)
	if err != nil {
		return err
	}
	for _, id := range ids {
		if err := again(ctx, tx, TypeSettle, id, 0); err != nil {
			return err
		}
	}
	return nil
}

// afterWait is the task that looks at a message when its time is over.
func afterWait(k db.AutoReplyCheck) string {
	if k.Held {
		return TypeRecheck
	}
	return TypeSettle
}

// again queues another look at a message.
func again(ctx context.Context, tx pgx.Tx, task string, message uuid.UUID, in time.Duration) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(task), payload(message), in)
	return err
}

// apply records a reading on the check.
func apply(k *db.AutoReplyCheck, r Reading) {
	k.Signals, k.Phrase, k.DelaySeconds, k.ReferenceMessageID, k.Awaiting = r.Signals, r.Phrase, r.Delay, r.Reference, r.Awaiting
}

func save(ctx context.Context, q *db.Queries, k db.AutoReplyCheck) (db.AutoReplyCheck, error) {
	return q.SaveAutoReplyCheck(ctx, db.SaveAutoReplyCheckParams{MessageID: k.MessageID, Verdict: k.Verdict, DecidedBy: k.DecidedBy, Signals: k.Signals,
		Phrase: k.Phrase, DelaySeconds: k.DelaySeconds, ReferenceMessageID: k.ReferenceMessageID, Awaiting: k.Awaiting, Held: k.Held, DueAt: k.DueAt,
		Skipped: k.Skipped, CampaignID: k.CampaignID, RecipientID: k.RecipientID, TagID: k.TagID, AiState: k.AiState, AiUsageID: k.AiUsageID,
		CorrectedBy: k.CorrectedBy, CorrectedAt: k.CorrectedAt})
}

// credit gives an automatic message's contact the tag and notes the
// campaign it is not counted for.
func (s *Service) credit(ctx context.Context, tx pgx.Tx, q *db.Queries, k *db.AutoReplyCheck, m db.Message, st Settings) error {
	if slices.Contains(k.Skipped, messaging.SkipCampaign) && k.CampaignID == nil {
		var err error
		if k.CampaignID, k.RecipientID, err = s.camp.CreditOf(ctx, q, m); err != nil {
			return err
		}
	}
	tag := st.tag()
	if tag == nil {
		return nil
	}
	k.TagID = tag
	return q.AddAutoReplyTag(ctx, db.AddAutoReplyTagParams{ContactID: m.ContactID, TagID: *tag})
}

func (s *Service) progress(ctx context.Context, tx pgx.Tx, q *db.Queries, k db.AutoReplyCheck) error {
	if k.CampaignID == nil {
		return nil
	}
	return s.publishProgress(ctx, tx, q, *k.CampaignID)
}

// publishProgress may lock the campaign: it waits for the transaction's end.
func (s *Service) publishProgress(ctx context.Context, tx pgx.Tx, q *db.Queries, campaign uuid.UUID) error {
	return messaging.TellCampaign(ctx, tx, q, campaign, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
		return s.camp.PublishProgress(ctx, tx, q, campaign)
	})
}

// locked is a message with its person, conversation and decision, locked in
// the order the webhook takes them.
type locked struct {
	m    db.Message
	conv db.Conversation
	k    db.AutoReplyCheck
	st   Settings
	has  bool // there was a decision
}

func (s *Service) lock(ctx context.Context, q *db.Queries, message uuid.UUID) (*locked, error) {
	m, err := q.GetMessage(ctx, message)
	if err != nil {
		return nil, err
	}
	// The person may be merged into another while we wait.
	for {
		contact := m.ContactID
		if err := contacts.LockPerson(ctx, q, contact); err != nil {
			return nil, err
		}
		if m, err = q.GetMessage(ctx, message); err != nil {
			return nil, err
		}
		if m.ContactID == contact {
			break
		}
	}
	l := &locked{m: m}
	if l.conv, err = q.LockConversationByThread(ctx, db.LockConversationByThreadParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID}); err != nil {
		return nil, err
	}
	l.k, err = q.LockAutoReplyCheck(ctx, message)
	if l.has = err == nil; err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	all, err := s.settings(ctx, q)
	if err != nil {
		return nil, err
	}
	l.st = all.For(m.PhoneNumberID)
	return l, nil
}

// Release is a look at a message only if it is still kept back. Mostly it
// was decided long ago, and that needs no lock; what became known since has
// queued a look of its own.
func (s *Service) Release(ctx context.Context, message uuid.UUID) error {
	k, err := s.q.GetAutoReplyCheck(ctx, message)
	if errors.Is(err, pgx.ErrNoRows) || err == nil && !k.Held {
		return nil
	}
	if err != nil {
		return err
	}
	return s.Recheck(ctx, message)
}

// Recheck looks at a message again with what is known now, and lets it go on
// when its time to wait is over. Running it again changes nothing.
func (s *Service) Recheck(ctx context.Context, message uuid.UUID) error {
	err := s.inTx(ctx, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
		l, err := s.lock(ctx, q, message)
		if err != nil || !l.has {
			return err
		}
		k := l.k
		due := k.DueAt == nil || !s.now().Before(*k.DueAt)
		if k.CorrectedAt != nil || k.DecidedBy == BySameText {
			return nil
		}
		if l.st.Mode == ModeOff {
			// Turned off meanwhile: nothing is kept back any more.
			if k.Verdict != Undecided {
				return nil
			}
			return s.decide(ctx, tx, q, l, Real, k.DecidedBy, true)
		}
		r, err := reading(ctx, q, l.st, l.m)
		if err != nil {
			return err
		}
		if k.DecidedBy == ByAI && k.Verdict != Undecided {
			return nil // the AI has read the message itself
		}
		apply(&l.k, r)
		switch {
		case r.automatic(l.st):
			return s.decide(ctx, tx, q, l, Automatic, BySignals, true)
		case k.Verdict == Real:
			_, err := save(ctx, q, l.k)
			return err
		case k.AiState == aiQueued || k.AiState == aiAsked:
			if !due {
				return nil
			}
			// The answer may still come and label the message.
			return s.decide(ctx, tx, q, l, Real, BySignals, true)
		case r.worthWaiting(l.st) && k.Verdict == Undecided && s.now().Before(k.CreatedAt.Add(waitDelivery)):
			return nil
		case r.undecided(l.st) && k.Verdict == Undecided && k.AiState == aiNone:
			ask, err := s.mayAsk(ctx, q, l.st, l.m.ContactID)
			if err != nil {
				return err
			}
			if ask {
				return s.queueAI(ctx, tx, q, l)
			}
		}
		return s.decide(ctx, tx, q, l, Real, BySignals, true)
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // deleted meanwhile
	}
	return err
}

func (s *Service) queueAI(ctx context.Context, tx pgx.Tx, q *db.Queries, l *locked) error {
	l.k.AiState = aiQueued
	if l.k.Held {
		due := s.now().Add(waitAI)
		l.k.DueAt = &due
	}
	if _, err := save(ctx, q, l.k); err != nil {
		return err
	}
	if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeAI), payload(l.m.ID), 0); err != nil {
		return err
	}
	return again(ctx, tx, afterWait(l.k), l.m.ID, waitAI)
}

// Sweep lets messages go on whose time to wait passed a while ago.
func (s *Service) Sweep(ctx context.Context) error {
	ids, err := s.q.AutoRepliesDue(ctx, s.now().Add(-waitDelivery))
	if err != nil {
		return err
	}
	for _, id := range ids {
		if e := s.Recheck(ctx, id); e != nil {
			err = errors.Join(err, e)
		}
	}
	return err
}

// decide stores a verdict and carries out what follows from it: what a real
// message starts and was kept back, or what an automatic one should not have
// counted for. live lets a real message start its notifications,
// automations and the AI as at its arrival; without it (a team member
// corrects an old message) only the counts follow.
func (s *Service) decide(ctx context.Context, tx pgx.Tx, q *db.Queries, l *locked, verdict, by string, live bool) error {
	before, k, conv := l.k, l.k, l.conv
	wasLabelled := before.Verdict == Automatic
	want := []string{}
	if verdict == Automatic {
		want = l.st.skips()
		if wasLabelled {
			want = before.Skipped // decided already; later settings change nothing
		}
	}
	// An automation that ran is not undone; the counts are.
	k.Skipped = slices.DeleteFunc(slices.Clone(want), func(w string) bool {
		return w == messaging.SkipAutomation && !slices.Contains(before.Skipped, w)
	})
	k.Verdict, k.DecidedBy, k.Held, k.DueAt = verdict, by, false, nil
	start, undo := without(before.Skipped, k.Skipped), without(k.Skipped, before.Skipped)
	live = live || before.Held
	if verdict == Real && !live && slices.Contains(start, messaging.SkipAutomation) {
		// It never started the automations: the next message is still the
		// new contact's first.
		k.Skipped = append(k.Skipped, messaging.SkipAutomation)
	}
	if verdict == Automatic {
		if err := s.credit(ctx, tx, q, &k, l.m, l.st); err != nil {
			return err
		}
	}
	tag := before.TagID
	if verdict == Real {
		k.TagID = nil
	}
	// Saved first: the queries below read which messages count.
	k, err := save(ctx, q, k)
	if err != nil {
		return err
	}
	if verdict == Real && tag != nil {
		if _, err := q.RemoveAutoReplyTag(ctx, db.RemoveAutoReplyTagParams{ContactID: l.m.ContactID, TagID: *tag, MessageID: l.m.ID}); err != nil {
			return err
		}
	}
	if err := s.carryOut(ctx, tx, q, l, k, start, undo, live); err != nil {
		return err
	}
	return s.announce(ctx, tx, q, l, conv, before, k)
}

func without(a, b []string) []string {
	return slices.DeleteFunc(slices.Clone(a), func(w string) bool { return slices.Contains(b, w) })
}

func containsAny(list []string, what ...string) bool {
	return slices.ContainsFunc(what, func(w string) bool { return slices.Contains(list, w) })
}

func (s *Service) carryOut(ctx context.Context, tx pgx.Tx, q *db.Queries, l *locked, k db.AutoReplyCheck, start, undo []string, live bool) error {
	has := func(list []string, what ...string) bool { return containsAny(list, what...) }
	if has(start, messaging.SkipUnread) {
		if err := q.CountUnread(ctx, l.conv.ID); err != nil {
			return err
		}
	}
	if has(undo, messaging.SkipUnread) {
		if _, err := q.UncountUnread(ctx, db.UncountUnreadParams{ID: l.conv.ID, MessageID: l.m.ID}); err != nil {
			return err
		}
	}
	// A message that is not unread, or that nobody is told about, waits for
	// no answer.
	rested, rests := has(l.k.Skipped, messaging.SkipUnread, messaging.SkipNotifications), has(k.Skipped, messaging.SkipUnread, messaging.SkipNotifications)
	if rested != rests || len(start)+len(undo) > 0 {
		was := l.conv.WaitingSince
		var err error
		if l.conv, err = q.RefreshWaiting(ctx, l.conv.ID); err != nil {
			return err
		}
		now := l.conv.WaitingSince
		// A live real message starts its response clock below, as at its
		// arrival.
		if s.opts.Waiting != nil && (was == nil) != (now == nil) && (now == nil || !live) {
			if err := s.opts.Waiting(ctx, q, l.conv, now != nil); err != nil {
				return err
			}
		}
	}
	if has(undo, messaging.SkipCampaign) && k.CampaignID != nil {
		if err := s.camp.UncountReply(ctx, tx, q, *k.CampaignID, *k.RecipientID, l.m, live); err != nil {
			return err
		}
	}
	if live {
		return s.msg.ReleaseInbound(ctx, tx, q, l.conv, l.m, k.NewContact, rested && !rests, start)
	}
	if has(start, messaging.SkipCampaign) {
		return s.camp.CountReply(ctx, q, l.m)
	}
	return nil
}

// announce tells open panels, webhooks and the campaign about a changed
// label. Most rechecks change nothing: they say nothing either, since every
// event stands in one line with the news of other messages. conv is the
// conversation before the decision.
func (s *Service) announce(ctx context.Context, tx pgx.Tx, q *db.Queries, l *locked, conv db.Conversation, before, k db.AutoReplyCheck) error {
	relabelled := (before.Verdict == Automatic) != (k.Verdict == Automatic)
	if relabelled {
		ev := realtime.NewMessageEvent(realtime.TypeMessageUpdated, l.m)
		ev.Changed = realtime.ChangedAutoReply
		if err := realtime.PublishMessage(ctx, tx, ev, &l.conv); err != nil {
			return err
		}
		if err := webhooks.MessageAutoReply(ctx, tx, l.m, l.conv.ID); err != nil {
			return err
		}
	}
	rests := func(k db.AutoReplyCheck) bool {
		return containsAny(k.Skipped, messaging.SkipUnread, messaging.SkipNotifications)
	}
	if (before.TagID == nil) != (k.TagID == nil) || conv.UnreadCount != l.conv.UnreadCount || (conv.WaitingSince == nil) != (l.conv.WaitingSince == nil) ||
		(conv.WaitingSince != nil && !conv.WaitingSince.Equal(*l.conv.WaitingSince)) || rests(before) != rests(k) {
		if err := realtime.PublishConversation(ctx, tx, l.conv); err != nil {
			return err
		}
	}
	if !relabelled && (before.CampaignID == nil) == (k.CampaignID == nil) && slices.Equal(before.Skipped, k.Skipped) {
		return nil
	}
	return s.progress(ctx, tx, q, k)
}

// AskAI asks the AI about one message (TypeAI) and takes its answer.
// Anything but a clear "automatic" is a real message.
func (s *Service) AskAI(ctx context.Context, message uuid.UUID) error {
	k, err := s.q.GetAutoReplyCheck(ctx, message)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil || k.AiState != aiQueued {
		return err // asked already: a lost answer is no reason to pay twice
	}
	m, err := s.q.GetMessage(ctx, message)
	if err != nil {
		return err
	}
	all, err := s.settings(ctx, s.q)
	if err != nil {
		return err
	}
	st := all.For(m.PhoneNumberID)
	if ok, err := s.mayAsk(ctx, s.q, st, m.ContactID); err != nil {
		return err
	} else if !ok || st.Mode == ModeOff {
		return s.answered(ctx, message, aiFailed, nil)
	}
	if acc, err := s.opts.AI.Access(ctx); err != nil || !acc.OK {
		return s.answered(ctx, message, aiFailed, nil)
	}
	state := ""
	err = s.inTx(ctx, func(ctx context.Context, _ pgx.Tx, q *db.Queries) error {
		state = aiAsked
		n, err := q.ClaimAutoReplyAI(ctx, message)
		if err != nil || n == 0 {
			state = ""
			return err
		}
		n, err = q.TakeAutoReplyAIUse(ctx, db.TakeAutoReplyAIUseParams{Month: monthOf(s.now()), Lim: int64(st.AI.MonthlyLimit)})
		if n == 0 {
			state = aiLimited
		}
		return err
	})
	if err != nil || state == "" {
		return err
	}
	if state == aiLimited {
		return s.answered(ctx, message, aiLimited, nil)
	}
	in, err := s.transcript(ctx, m)
	if err != nil {
		return err
	}
	verdict, usage, err := s.opts.AI.DetectAutoReply(ctx, in)
	if err != nil {
		s.log.InfoContext(ctx, "auto reply: no answer of the ai, taken as a real message", "message_id", message, "kind", ai.KindOf(err))
		verdict = aiFailed
	}
	return s.answered(ctx, message, verdict, usage)
}

// transcriptMessages is how many messages the AI sees.
const transcriptMessages = 6

func (s *Service) transcript(ctx context.Context, m db.Message) (ai.AutoReplyInput, error) {
	in := ai.AutoReplyInput{ContactID: &m.ContactID}
	conv, err := s.q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID})
	if err != nil {
		return in, err
	}
	in.ConversationID = &conv.ID
	thread, err := s.q.AutoReplyThreads(ctx, db.AutoReplyThreadsParams{ContactIds: []uuid.UUID{m.ContactID}, Since: m.OccurredAt.Add(-lookBack), PerContact: threadLimit})
	if err != nil {
		return in, err
	}
	in.Messages = []ai.AutoReplyMessage{{FromCustomer: true, Text: m.Body, At: m.OccurredAt}}
	for _, x := range thread { // newest first
		at := x.OccurredAt
		if x.Direction == "outbound" {
			at = x.SentAt
		}
		if x.ID == m.ID || x.PhoneNumberID != m.PhoneNumberID || x.Body == "" || at.After(m.OccurredAt) {
			continue
		}
		in.Messages = append(in.Messages, ai.AutoReplyMessage{FromCustomer: x.Direction == "inbound", Text: x.Body, At: at})
		if len(in.Messages) == transcriptMessages {
			break
		}
	}
	slices.SortStableFunc(in.Messages[1:], func(a, b ai.AutoReplyMessage) int { return a.At.Compare(b.At) })
	in.Messages = append(in.Messages[1:], in.Messages[0])
	return in, nil
}

// answered takes the AI's answer, or that there is none.
func (s *Service) answered(ctx context.Context, message uuid.UUID, state string, usage *uuid.UUID) error {
	err := s.inTx(ctx, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
		l, err := s.lock(ctx, q, message)
		if err != nil || !l.has {
			return err
		}
		l.k.AiState = state
		if usage != nil {
			l.k.AiUsageID = usage
		}
		open := l.k.Verdict == Undecided
		if l.k.CorrectedAt != nil || l.k.Verdict == Automatic || l.st.Mode == ModeOff || (!open && state != ai.AutoReplyAutomatic) {
			_, err := save(ctx, q, l.k)
			if err == nil && open {
				err = s.decide(ctx, tx, q, l, Real, BySignals, true)
			}
			return err
		}
		if state == ai.AutoReplyAutomatic {
			return s.decide(ctx, tx, q, l, Automatic, ByAI, true)
		}
		return s.decide(ctx, tx, q, l, Real, byOf(state), true)
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	return err
}

func byOf(state string) string {
	if state == ai.AutoReplyReal || state == ai.AutoReplyUnsure {
		return ByAI
	}
	return BySignals
}

var (
	errOff         = apperr.Conflict("AUTO_REPLIES_OFF", "The recognition of automatic replies is off for this number.")
	errNotEligible = apperr.Conflict("NOT_AN_AUTO_REPLY", "Only a plain text message can be an automatic reply; answers to buttons, media, reactions and opt-outs never are.")
)

// Correct is a team member's word on one message, and on the same text of
// the same person from now on. It adds or takes back the counts; it notifies
// nobody and starts no automation, unless the message was still waiting.
func (s *Service) Correct(ctx context.Context, p *principal.Principal, conversation, message uuid.UUID, automatic bool) (db.AutoReplyCheck, error) {
	var out db.AutoReplyCheck
	err := s.inTx(ctx, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
		conv, err := q.GetConversation(ctx, conversation)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Conversation not found.")
		}
		if err != nil {
			return err
		}
		if ok, err := s.opts.CanAnswer(ctx, q, p, conv); err != nil {
			return err
		} else if !ok {
			return apperr.NotFound("Conversation not found.")
		}
		m, err := q.GetMessage(ctx, message)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && (m.ContactID != conv.ContactID || m.PhoneNumberID != conv.PhoneNumberID)) {
			return apperr.NotFound("Message not found.")
		}
		if err != nil {
			return err
		}
		l, err := s.lock(ctx, q, message)
		if err != nil {
			return err
		}
		if l.st.Mode == ModeOff {
			return errOff
		}
		if ok, err := eligibleMessage(ctx, q, m); err != nil {
			return err
		} else if !ok {
			return errNotEligible
		}
		hash := hashOf(m.Body)
		if !l.has {
			// It was a message like any other until now.
			if l.k, err = q.InsertAutoReplyCheck(ctx, db.InsertAutoReplyCheckParams{MessageID: m.ID, ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID,
				Verdict: Real, DecidedBy: BySignals, Signals: []string{}, Skipped: []string{}, AiState: aiNone, TextHash: hash}); err != nil {
				return err
			}
		}
		if err := q.UpsertAutoReplyCorrection(ctx, db.UpsertAutoReplyCorrectionParams{ContactID: m.ContactID, TextHash: hash, Automatic: automatic, CreatedBy: &p.ID}); err != nil {
			return err
		}
		was, verdict := l.k.Verdict, Real
		if automatic {
			verdict = Automatic
		}
		at := s.now()
		l.k.CorrectedBy, l.k.CorrectedAt = &p.ID, &at
		if err := s.decide(ctx, tx, q, l, verdict, ByAgent, false); err != nil {
			return err
		}
		if out, err = q.GetAutoReplyCheck(ctx, message); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "message.auto_reply_correct", EntityType: "message", EntityID: &m.ID,
			Changes: map[string]any{"verdict": []string{was, verdict}, "conversation_id": conv.ID}})
	})
	return out, err
}

func monthOf(t time.Time) pgtype.Date {
	t = t.UTC()
	return pgtype.Date{Time: time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, time.UTC), Valid: true}
}
