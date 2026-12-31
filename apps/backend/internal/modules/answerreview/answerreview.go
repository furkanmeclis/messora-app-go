// Package answerreview reviews the answers the team gives customers
// (docs/ANSWER_REVIEWS.md): did the answer cover the question, does its tone
// fit, does it contradict the approved knowledge base. Every word stands
// with its reason. There is no score, no rank and no comparison of people,
// here and in the API, and nothing about anybody's mood or character.
//
// It is off until the platform and then the company switch it on; a company
// in Europe also needs the platform's permit. gate is the one place that
// decides it, asked again before every call of the AI.
//
// The member reads their reviews first and may object; a person decides, and
// an accepted objection removes the review. Managers get topics made of the
// reviews their members have read, only after a second switch, and never see
// whose they are.
package answerreview

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/region"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Permissions.
const (
	// PermDecide sees the topics and decides objections.
	PermDecide = "answer_reviews.decide"
	// PermSettings switches the reviews on and off.
	PermSettings = "settings.update"
)

// TypeSweep reviews the answers of the last hours and removes old reviews,
// every hour.
const TypeSweep = "answerreview:sweep"

// RetentionDays is how long a review is kept.
const RetentionDays = 90

const (
	day = 24 * time.Hour
	// settle is how long an answer rests before it is reviewed: more
	// messages may belong to it.
	settle = 30 * time.Minute
	// lookBack is how old an answer may be; what the limits left out is not
	// made up for later.
	lookBack = 2 * day
	// perMember and perCompany bound the reviews of a day (AI credits).
	perMember  = 10
	perCompany = 200
	// topicDays is the time the topics cover, topicLeast how many
	// conversations make one.
	topicDays  = 30
	topicLeast = 3
	examples   = 3
	pageSize   = 50
	maxWords   = 1000
)

// Statuses of a review the API shows.
const (
	Open     = "open"
	Objected = "objected"
	Kept     = "kept"
)

// AI is the AI module as this one uses it.
type AI interface {
	Enabled(ctx context.Context) bool
	Access(ctx context.Context) (ai.AccessState, error)
	ReviewAnswer(ctx context.Context, in ai.AnswerReviewInput) (ai.AnswerReview, []ai.ReviewSource, error)
}

// Options configures the service.
type Options struct {
	Pool *pgxpool.Pool
	AI   AI
	// Sources finds passages of the approved knowledge base that fit an
	// answer (none without the knowledge base).
	Sources func(ctx context.Context, question, answer string) ([]ai.ReviewSource, error)
	// Sees reports whether p may read conversation c (the inbox's rule).
	Sees func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (bool, error)
	// PlatformTx runs fn as the platform role (the admin's endpoints).
	PlatformTx func(ctx context.Context, fn func(q *db.Queries) error) error
	Logger     *slog.Logger
}

// Service reviews answers.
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

// SetAI replaces the AI (tests).
func (s *Service) SetAI(a AI) { s.o.AI = a }

func (s *Service) tx(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	return pgx.BeginFunc(ctx, s.o.Pool, func(tx pgx.Tx) error { return fn(tx, s.q.WithTx(tx)) })
}

// member refuses everybody but a person of the workspace who acts themselves:
// no API key, connected app, Ora or support session reads or decides.
func member(p *principal.Principal) error {
	if !p.InPerson() || p.Platform || p.Support != nil {
		return apperr.Forbidden("FORBIDDEN", "Only a member of the workspace uses the answer reviews, themselves")
	}
	return nil
}

func allowed(p *principal.Principal, perm string) error {
	if err := member(p); err != nil {
		return err
	}
	if !p.Has(perm) {
		return apperr.Forbidden("FORBIDDEN", "Your role does not allow this")
	}
	return nil
}

var errNotFound = apperr.NotFound("Review not found")

// ── The switches ───────────────────────────────────────────────────────────

// platformSwitch is the row of platform_settings; no row: off.
type platformSwitch struct {
	EnabledAt *time.Time `json:"enabled_at"`
}

const platformKey = "answer_reviews"

func readSwitch(raw []byte) *time.Time {
	var v platformSwitch
	if len(raw) == 0 || json.Unmarshal(raw, &v) != nil {
		return nil
	}
	return v.EnabledAt
}

// Gate is whether the company's answers are reviewed.
type Gate struct {
	// Platform: the platform admin switched the reviews on.
	Platform bool
	// NeedsPermit: a company in Europe without the platform's permit.
	NeedsPermit bool
	// EnabledAt and ManagersAt are the company's switches (nil: off).
	EnabledAt, ManagersAt *time.Time
	// Since is the latest of the moments that had to come: answers from
	// before are never reviewed.
	Since time.Time
}

// Available reports whether the company may switch the reviews on.
func (g Gate) Available() bool { return g.Platform && !g.NeedsPermit }

// On reports whether answers are reviewed now.
func (g Gate) On() bool { return g.Available() && g.EnabledAt != nil }

// Managers reports whether managers see topics now.
func (g Gate) Managers() bool { return g.On() && g.ManagersAt != nil }

func toGate(r db.AnswerReviewGateRow) Gate {
	at := readSwitch(r.Platform)
	g := Gate{Platform: at != nil, NeedsPermit: region.Europe(r.Country) && r.PermittedAt == nil, EnabledAt: r.EnabledAt, ManagersAt: r.ManagersAt}
	since := []*time.Time{at, r.EnabledAt}
	if region.Europe(r.Country) {
		since = append(since, r.PermittedAt)
	}
	for _, t := range since {
		if t != nil && t.After(g.Since) {
			g.Since = *t
		}
	}
	return g
}

func gate(ctx context.Context, q *db.Queries, company uuid.UUID) (Gate, error) {
	r, err := q.AnswerReviewGate(ctx, company)
	return toGate(r), err
}

// State is what a member is told about the reviews.
type State struct {
	Gate
	Reviews, Unseen, Objections int
}

// State reads the switches, how many reviews the caller has not read, and
// for who decides them how many objections wait.
func (s *Service) State(ctx context.Context, p *principal.Principal) (State, error) {
	var out State
	if err := member(p); err != nil {
		return out, err
	}
	var err error
	if out.Gate, err = gate(ctx, s.q, tenant.ID(ctx)); err != nil {
		return out, err
	}
	n, err := s.q.CountMyAnswerReviews(ctx, p.ID)
	if err != nil {
		return out, err
	}
	out.Reviews, out.Unseen = int(n.Reviews), int(n.Unseen)
	if p.Has(PermDecide) {
		rows, err := s.Objections(ctx, p)
		if err != nil {
			return out, err
		}
		out.Objections = len(rows)
	}
	return out, nil
}

// Set switches the company's reviews and what managers see. Switching either
// on tells the whole team; only answers written after that count for it.
func (s *Service) Set(ctx context.Context, p *principal.Principal, on, managers bool) error {
	if err := allowed(p, PermSettings); err != nil {
		return err
	}
	if managers && !on {
		return apperr.Validation("managers", "Switch the reviews on first.")
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := q.LockAnswerReviewSettings(ctx); err != nil {
			return err
		}
		g, err := gate(ctx, q, tenant.ID(ctx))
		if err != nil {
			return err
		}
		if on && !g.Platform {
			return apperr.Conflict("ANSWER_REVIEWS_UNAVAILABLE", "The answer reviews are not available.")
		}
		if on && g.NeedsPermit {
			return apperr.Conflict("ANSWER_REVIEWS_REGION", "In your region the answer reviews need a permit of the platform first.")
		}
		was, wasManagers := g.EnabledAt != nil, g.ManagersAt != nil
		if was == on && wasManagers == managers {
			return nil
		}
		now := s.now()
		in := db.SetAnswerReviewSettingsParams{EnabledAt: g.EnabledAt, ManagersAt: g.ManagersAt}
		switch {
		case !on:
			in = db.SetAnswerReviewSettingsParams{}
		case !was:
			in.EnabledAt = &now
		}
		if !managers {
			in.ManagersAt = nil
		} else if !wasManagers {
			in.ManagersAt = &now
		}
		if err := q.SetAnswerReviewSettings(ctx, in); err != nil {
			return err
		}
		if (on && !was) || (managers && !wasManagers) {
			// Everybody hears of it, also who was told of an earlier state.
			if err := q.ForgetAnswerReviewNotices(ctx); err != nil {
				return err
			}
			if err := tell(ctx, tx, q, now, managers); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "answer_review.settings_update", EntityType: "settings",
			Changes: map[string]any{"enabled": []bool{was, on}, "managers": []bool{wasManagers, managers}}})
	})
}

// tell informs every active member who was not told yet.
func tell(ctx context.Context, tx pgx.Tx, q *db.Queries, at time.Time, managers bool) error {
	users, err := q.TellAnswerReviewMembers(ctx, at)
	if err != nil || len(users) == 0 {
		return err
	}
	who := "private"
	if managers {
		who = "managers"
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.AnswerReviewsOn, Users: users, Link: "/answer-reviews",
		Params: notify.InLanguages(map[string]string{}, "who", whoReads[who])})
}

// whoReads says who sees the reviews.
var whoReads = map[string]map[string]string{
	"private": {"tr": "Değerlendirmeleri yalnızca siz görürsünüz", "en": "Only you see your reviews", "de": "Nur Sie sehen Ihre Bewertungen",
		"es": "Solo usted ve sus evaluaciones", "fr": "Vous seul voyez vos évaluations", "it": "Solo lei vede le sue valutazioni"},
	"managers": {"tr": "Siz okuduktan sonra yöneticiler konu özetini görür", "en": "After you have read them, managers see a summary by topic",
		"de": "Nachdem Sie sie gelesen haben, sehen Führungskräfte eine Übersicht nach Themen",
		"es": "Después de que usted las lea, los responsables ven un resumen por temas",
		"fr": "Une fois que vous les avez lues, les responsables voient un résumé par thème",
		"it": "Dopo che lei le ha lette, i responsabili vedono un riepilogo per argomento"},
}

// ── The member's own reviews ───────────────────────────────────────────────

// Review is a review with its conversation as the reader may see it.
type Review struct {
	db.AnswerReview
	Answer string
	// Customer is "" with Hidden when the reader may not see the
	// conversation (any more).
	Customer string
	Hidden   bool
}

func (s *Service) view(ctx context.Context, p *principal.Principal, row db.AnswerReview, answer string) (Review, error) {
	out := Review{AnswerReview: row, Answer: answer}
	c, err := s.q.GetConversation(ctx, row.ConversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		out.Hidden = true
		return out, nil
	}
	if err != nil {
		return out, err
	}
	ok, err := s.o.Sees(ctx, s.q, p, c)
	if err != nil || !ok {
		out.Hidden = true
		return out, err
	}
	ct, err := s.q.GetContact(ctx, c.ContactID)
	if errors.Is(err, pgx.ErrNoRows) {
		out.Hidden = true
		return out, nil
	}
	if err != nil {
		return out, err
	}
	out.Customer = messaging.ContactLabel(ctx, s.q, ct)
	return out, nil
}

// Mine lists the caller's own reviews, newest first; next is the cursor of
// the following page (nil: none). It works with the switches off too: what
// was written about somebody stays theirs to read until it is deleted.
func (s *Service) Mine(ctx context.Context, p *principal.Principal, before *uuid.UUID) (out []Review, next *uuid.UUID, err error) {
	if err := member(p); err != nil {
		return nil, nil, err
	}
	rows, err := s.q.ListMyAnswerReviews(ctx, db.ListMyAnswerReviewsParams{UserID: p.ID, BeforeID: before, Lim: pageSize + 1})
	if err != nil {
		return nil, nil, err
	}
	if len(rows) > pageSize {
		rows = rows[:pageSize]
		next = &rows[pageSize-1].AnswerReview.ID
	}
	out = make([]Review, len(rows))
	for i, r := range rows {
		if out[i], err = s.view(ctx, p, r.AnswerReview, r.Answer); err != nil {
			return nil, nil, err
		}
	}
	return out, next, nil
}

// All is everything kept about the caller (their copy of it).
func (s *Service) All(ctx context.Context, p *principal.Principal) ([]Review, error) {
	var all []Review
	for before := (*uuid.UUID)(nil); ; {
		page, next, err := s.Mine(ctx, p, before)
		if err != nil {
			return nil, err
		}
		all = append(all, page...)
		if next == nil {
			return all, nil
		}
		before = next
	}
}

// See notes that the caller read reviews of theirs.
func (s *Service) See(ctx context.Context, p *principal.Principal, ids []uuid.UUID) error {
	if err := member(p); err != nil {
		return err
	}
	return s.q.SeeAnswerReviews(ctx, db.SeeAnswerReviewsParams{UserID: p.ID, Ids: ids})
}

func words(field, text string, least int) (string, error) {
	text = strings.TrimSpace(text)
	if n := utf8.RuneCountInString(text); n < least || n > maxWords {
		return "", apperr.Validation(field, "Write at most 1000 characters, and not nothing.")
	}
	return text, nil
}

// Object is the member's "I disagree", with their reason. It opens this one
// review to those who decide, also while managers see nothing else.
func (s *Service) Object(ctx context.Context, p *principal.Principal, id uuid.UUID, reason string) (Review, error) {
	if err := member(p); err != nil {
		return Review{}, err
	}
	reason, err := words("reason", reason, 1)
	if err != nil {
		return Review{}, err
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		row, err := lock(ctx, q, id)
		if err != nil {
			return err
		}
		if row.UserID != p.ID {
			return errNotFound
		}
		if row.Status != Open {
			return apperr.Conflict("ANSWER_REVIEW_OBJECTED", "You objected to this review already.")
		}
		if err := q.ObjectToAnswerReview(ctx, db.ObjectToAnswerReviewParams{ID: id, Objection: reason}); err != nil {
			return err
		}
		if err := record(ctx, q, "answer_review.object", id, nil); err != nil {
			return err
		}
		return notify.Send(ctx, tx, notify.Event{Kind: notify.AnswerReviewObjection, Permission: PermDecide, Exclude: []uuid.UUID{p.ID},
			Link: "/answer-reviews?view=objections", GroupKey: "objections", Key: "answer_review_objection:" + id.String()})
	})
	if err != nil {
		return Review{}, err
	}
	return s.get(ctx, p, id)
}

func (s *Service) get(ctx context.Context, p *principal.Principal, id uuid.UUID) (Review, error) {
	r, err := s.q.GetAnswerReview(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return Review{}, errNotFound
	}
	if err != nil {
		return Review{}, err
	}
	return s.view(ctx, p, r.AnswerReview, r.Answer)
}

// lock takes a review that can be read; the others do not exist for anybody.
func lock(ctx context.Context, q *db.Queries, id uuid.UUID) (db.AnswerReview, error) {
	row, err := q.LockAnswerReview(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && row.Status != Open && row.Status != Objected && row.Status != Kept) {
		return row, errNotFound
	}
	return row, err
}

// record writes the audit log: that it happened, never whose review it was
// or what it said.
func record(ctx context.Context, q *db.Queries, action string, id uuid.UUID, changes map[string]any) error {
	return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "answer_review", EntityID: &id, Changes: changes})
}

// ── Objections ─────────────────────────────────────────────────────────────

// Objections are those that wait for a person, oldest first: not the
// caller's own, and only of conversations the caller may read.
func (s *Service) Objections(ctx context.Context, p *principal.Principal) ([]Review, error) {
	if err := allowed(p, PermDecide); err != nil {
		return nil, err
	}
	rows, err := s.q.ListAnswerReviewObjections(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	out := []Review{}
	for _, r := range rows {
		v, err := s.view(ctx, p, r.AnswerReview, r.Answer)
		if err != nil {
			return nil, err
		}
		if !v.Hidden {
			out = append(out, v)
		}
	}
	return out, nil
}

// Decide ends an objection. Accepted: the review is removed with everything
// it said. Nobody decides about their own.
func (s *Service) Decide(ctx context.Context, p *principal.Principal, id uuid.UUID, accept bool, note string) error {
	if err := allowed(p, PermDecide); err != nil {
		return err
	}
	least := 1 // who refuses an objection says why
	if accept {
		least = 0
	}
	note, err := words("note", note, least)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		row, err := lock(ctx, q, id)
		if err != nil {
			return err
		}
		if row.Status == Open {
			return errNotFound // private to its member
		}
		if row.UserID == p.ID {
			return apperr.Conflict("ANSWER_REVIEW_OWN", "Somebody else decides about your own review.")
		}
		c, err := q.GetConversation(ctx, row.ConversationID)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		if ok, err := s.o.Sees(ctx, q, p, c); err != nil {
			return err
		} else if !ok {
			return errNotFound
		}
		if row.Status != Objected {
			return apperr.Conflict("ANSWER_REVIEW_DECIDED", "Somebody decided this objection already.")
		}
		result := "refused"
		if accept {
			result = "accepted"
			err = q.RemoveAnswerReview(ctx, db.RemoveAnswerReviewParams{ID: id, DecidedBy: &p.ID})
		} else {
			err = q.KeepAnswerReview(ctx, db.KeepAnswerReviewParams{ID: id, DecidedBy: &p.ID, Note: note})
		}
		if err != nil {
			return err
		}
		if err := record(ctx, q, "answer_review.decide", id, map[string]any{"result": result}); err != nil {
			return err
		}
		return notify.Send(ctx, tx, notify.Event{Kind: notify.AnswerReviewDecided, Users: notify.Users(&row.UserID), Link: "/answer-reviews",
			Key: "answer_review_decided:" + id.String(), Params: notify.InLanguages(map[string]string{}, "result", results[result])})
	})
}

var results = map[string]map[string]string{
	"accepted": {"tr": "İtirazınız kabul edildi, değerlendirme kaldırıldı", "en": "Your objection was accepted and the review removed",
		"de": "Ihr Einwand wurde angenommen, die Bewertung ist entfernt", "es": "Su objeción se ha aceptado y la evaluación se ha eliminado",
		"fr": "Votre objection a été acceptée et l’évaluation supprimée", "it": "La sua obiezione è stata accettata e la valutazione rimossa"},
	"refused": {"tr": "Değerlendirme kaldı, nedenini okuyabilirsiniz", "en": "The review stays; you can read why",
		"de": "Die Bewertung bleibt bestehen; die Begründung können Sie lesen", "es": "La evaluación se mantiene; puede leer el motivo",
		"fr": "L’évaluation est maintenue ; vous pouvez en lire la raison", "it": "La valutazione resta; può leggerne il motivo"},
}
