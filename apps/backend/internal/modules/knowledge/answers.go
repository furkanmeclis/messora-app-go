package knowledge

import (
	"context"
	"encoding/json"
	"regexp"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// States of a team's answer.
const (
	AnswerPending   = "pending"
	AnswerPublished = "published"
	AnswerRejected  = "rejected"
)

// CodeWarnings is the 409 of an answer that looks like it holds a price, a
// date or personal data, until the caller names those warnings.
const CodeWarnings = "ANSWER_WARNINGS"

// Warnings of an answer.
const (
	WarnPrice    = "price"
	WarnDate     = "date"
	WarnPersonal = "personal"
)

const maxReason = 1000

const (
	money  = `[₺$€£]|(?:tl|try|lira|kuruş|usd|dolar|dollars?|eur|euros?|avro|gbp|pounds?|sterlin)(?:$|[^\p{L}])`
	months = `ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık|` +
		`january|february|march|april|may|june|july|august|september|october|november|december|` +
		`januar|februar|märz|mai|juni|juli|oktober|dezember|` +
		`janvier|février|mars|avril|juin|juillet|août|septembre|octobre|novembre|décembre|` +
		`enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|` +
		`gennaio|febbraio|aprile|maggio|giugno|luglio|settembre|ottobre|dicembre`
	soon = `bugün|yarın|bu hafta|bu ay|today|tomorrow|this week|this month|heute|morgen|diese woche|diesen monat|` +
		`aujourd['’]hui|demain|cette semaine|ce mois|hoy|mañana|esta semana|este mes|oggi|domani|questa settimana|questo mese`
)

var (
	priceRe = regexp.MustCompile(`(?i)[₺$€£]\s*\d|\d\s*(?:` + money + `)`)
	dateRe  = regexp.MustCompile(`(?i)(?:^|\D)(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|(?:19|20)\d\d-\d\d?-\d\d?)(?:$|\D)|` +
		`(?:^|\D)\d{1,2}\.?\s+(?:de\s+)?(?:` + months + `)(?:$|[^\p{L}])|(?:^|[^\p{L}])(?:` + months + `)\s+\d{1,4}(?:$|\D)|` +
		`(?:^|[^\p{L}])(?:` + soon + `)(?:$|[^\p{L}])`)
	// A person's e-mail address or a long number (a link is fine in an
	// answer), and how a person is addressed by name.
	contactRe = regexp.MustCompile(`[^\s@]+@[^\s@]+|\+?\d(?:[\s().-]{0,3}\d){6,}`)
	nameRe    = regexp.MustCompile(`(?:^|[^\p{L}])(?:[Ss]ayın|Mr\.?|Mrs\.?|Ms\.?|Herrn?|Frau|Monsieur|Madame|Señora?|Signora?)\s+\p{Lu}|\p{Lu}\p{Ll}+\s+(?:Bey|Hanım)(?:$|[^\p{L}])`)
	linkRe    = regexp.MustCompile(`https?://\S+`)
)

// Warnings says what in a question and its answer does not belong into the
// knowledge base, or gets old there. It is a hint: a name on its own is not
// recognised.
func Warnings(question, answer string) []string {
	text := linkRe.ReplaceAllString(question+"\n"+answer, " ")
	out := []string{}
	if priceRe.MatchString(text) {
		out = append(out, WarnPrice)
	}
	date := dateRe.MatchString(text)
	if date {
		out = append(out, WarnDate)
	}
	// A date written in digits is no phone number.
	if contactRe.MatchString(dateRe.ReplaceAllString(text, " ")) || nameRe.MatchString(text) {
		out = append(out, WarnPersonal)
	}
	return out
}

// AnswerInput is an answer to an unanswered question. Source is the list it
// goes into; without one ListName starts a new list, and without either the
// answer goes into the list used last.
type AnswerInput struct {
	Source           *uuid.UUID
	ListName         string
	Question, Answer string
	// Personal: the writer says it is for this one customer only.
	Personal bool
	// Accepted are the Warnings the writer has seen.
	Accepted []string
}

func canManage(ctx context.Context) bool {
	p := principal.From(ctx)
	return p != nil && p.Has(PermManage)
}

func via(ctx context.Context) string {
	switch p := principal.From(ctx); {
	case p == nil || p.Kind == principal.KindAPIKey:
		return "api"
	case p.Assistant != nil:
		return "assistant"
	case p.Mobile():
		return "mobile"
	}
	return "panel"
}

// check cleans the words of an answer and refuses what may not be added.
func (in AnswerInput) check() (question, answer string, err error) {
	if in.Personal {
		return "", "", invalid("scope", "customer_only", "An answer for one customer only does not belong into the knowledge base.")
	}
	question, answer, problem := cleanEntry(in.Question, in.Answer)
	if problem != "" {
		return "", "", entryError(problem)
	}
	var open []apperr.Detail
	for _, w := range Warnings(question, answer) {
		if !slices.Contains(in.Accepted, w) {
			open = append(open, apperr.Detail{Field: "accepted_warnings", Code: w, Message: map[string]string{
				WarnPrice: "It seems to hold a price.", WarnDate: "It seems to hold a date.", WarnPersonal: "It seems to hold personal data."}[w]})
		}
	}
	if len(open) > 0 {
		e := apperr.Conflict(CodeWarnings, "Check the answer first: every customer who asks gets it. Send accepted_warnings to add it as it is.")
		e.Details = open
		return "", "", e
	}
	return question, answer, nil
}

// Check is what adding an answer would do.
type Check struct {
	Question, Answer string
	Warnings         []string
	NeedsApproval    bool
	// List is where it goes; its ID is nil for a new one.
	ListID   *uuid.UUID
	ListName string
	// Unused are the AI profiles that could not answer the question and
	// would not find the answer either: they do not search that list.
	Unused []db.ListKnowledgeProfilesRow
}

// CheckAnswer shows what would be added, without adding it.
func (s *Service) CheckAnswer(ctx context.Context, id uuid.UUID, in AnswerInput) (Check, error) {
	l, err := s.line(ctx, s.q, id)
	if err != nil {
		return Check{}, err
	}
	var problem string
	out := Check{NeedsApproval: !canManage(ctx)}
	if out.Question, out.Answer, problem = cleanEntry(in.Question, in.Answer); problem != "" {
		return out, entryError(problem)
	}
	out.Warnings = Warnings(out.Question, out.Answer)
	if out.ListID, out.ListName, err = s.pickList(ctx, s.q, l, in); err != nil {
		return out, err
	}
	profiles, err := s.q.ListKnowledgeProfiles(ctx)
	if err != nil {
		return out, err
	}
	for _, p := range profiles {
		if slices.Contains(l.ProfileIds, p.ID) && !searches(p, out.ListID) {
			out.Unused = append(out.Unused, p)
		}
	}
	return out, nil
}

// searches reports whether a profile looks into a list (nil: a new one).
func searches(p db.ListKnowledgeProfilesRow, list *uuid.UUID) bool {
	var groups []string
	_ = json.Unmarshal(p.Lookups, &groups)
	return slices.Contains(groups, LookupGroup) && (p.SourceIds == nil || list != nil && slices.Contains(p.SourceIds, *list))
}

var defaultList = map[string]string{"tr": "Sık sorulanlar", "en": "Frequent questions", "de": "Häufige Fragen", "fr": "Questions fréquentes",
	"es": "Preguntas frecuentes", "it": "Domande frequenti"}

// pickList is the list an answer goes into: the one chosen, or the one used
// last that the profiles which asked look into. id nil is a new list.
func (s *Service) pickList(ctx context.Context, q *db.Queries, l Line, in AnswerInput) (id *uuid.UUID, name string, err error) {
	if in.Source == nil && strings.TrimSpace(in.ListName) != "" {
		name, err = cleanName(in.ListName)
		return nil, name, err
	}
	lists, err := q.ListKnowledgeAnswerLists(ctx)
	if err != nil {
		return nil, "", err
	}
	if in.Source != nil {
		for _, x := range lists {
			if x.ID == *in.Source {
				return &x.ID, x.Name, nil
			}
		}
		return nil, "", apperr.NotFound("Source not found")
	}
	if len(lists) == 0 {
		locale, _, _ := strings.Cut(consent.WorkspaceLocale(ctx, q), "-")
		if name = defaultList[locale]; name == "" {
			name = defaultList["en"]
		}
		return nil, name, nil
	}
	profiles, err := q.ListKnowledgeProfiles(ctx)
	if err != nil {
		return nil, "", err
	}
	best, most := lists[0], -1
	for _, x := range lists {
		n := 0
		for _, p := range profiles {
			if slices.Contains(l.ProfileIds, p.ID) && searches(p, &x.ID) {
				n++
			}
		}
		if n > most {
			best, most = x, n
		}
	}
	return &best.ID, best.Name, nil
}

// publish writes an answer into the knowledge base and takes the line off
// the list. waiting is the team's answer that was approved, nil for one that
// needed no approval.
func (s *Service) publish(ctx context.Context, q *db.Queries, l Line, in AnswerInput, waiting *db.KnowledgeAnswer) (db.KnowledgeDocument, db.KnowledgeAnswer, error) {
	var doc db.KnowledgeDocument
	var a db.KnowledgeAnswer
	list, name, err := s.pickList(ctx, q, l, in)
	if err != nil {
		return doc, a, err
	}
	if list == nil {
		id, err := s.newList(ctx, q, name)
		if err != nil {
			return doc, a, err
		}
		list = &id
	}
	if doc, err = s.addEntry(ctx, q, *list, in.Question, in.Answer); err != nil {
		return doc, a, err
	}
	asked, err := q.CountKnowledgeTopicConversations(ctx, l.TopicID)
	if err != nil {
		return doc, a, err
	}
	if waiting != nil {
		a, err = q.PublishKnowledgeAnswer(ctx, db.PublishKnowledgeAnswerParams{ID: waiting.ID, DocumentID: &doc.ID, Asked: asked, DecidedBy: actor(ctx)})
	} else {
		a, err = q.InsertKnowledgeAnswer(ctx, db.InsertKnowledgeAnswerParams{Status: AnswerPublished, DocumentID: &doc.ID, Via: via(ctx), Asked: asked,
			WrittenBy: actor(ctx), DecidedBy: actor(ctx)})
	}
	if err != nil {
		return doc, a, err
	}
	return doc, a, q.DeleteKnowledgeTopicQuestions(ctx, l.TopicID)
}

// AnswerQuestion adds the answer to a list and takes the question off
// (POST /knowledge/questions/{id}/answer, for who manages the base).
func (s *Service) AnswerQuestion(ctx context.Context, id uuid.UUID, in AnswerInput) (db.KnowledgeDocument, error) {
	var out db.KnowledgeDocument
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		l, err := s.lockLine(ctx, q, id)
		if err != nil {
			return err
		}
		if _, _, problem := cleanEntry(in.Question, in.Answer); problem != "" {
			return entryError(problem)
		}
		if in.Source == nil {
			if in.ListName, err = cleanName(in.ListName); err != nil {
				return err
			}
		}
		out, _, err = s.publish(ctx, q, l, in, nil)
		return err
	})
	return out, err
}

// Propose answers a question: at once for who manages the knowledge base,
// after an approval for everybody else.
func (s *Service) Propose(ctx context.Context, id uuid.UUID, in AnswerInput) (db.ListKnowledgeAnswersRow, error) {
	var out uuid.UUID
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		l, err := s.lockLine(ctx, q, id)
		if err != nil {
			return err
		}
		if in.Question, in.Answer, err = in.check(); err != nil {
			return err
		}
		if l.ClosedAt != nil {
			return apperr.Conflict("QUESTION_CLOSED", "Open the closed question again first.")
		}
		if err := q.MarkTeamAnswersSaved(ctx, l.TopicID); err != nil {
			return err
		}
		if canManage(ctx) {
			_, a, err := s.publish(ctx, q, l, in, nil)
			out = a.ID
			return err
		}
		me := actor(ctx)
		if me == nil {
			return apperr.Forbidden("FORBIDDEN", "Only a member can ask for an approval.")
		}
		if l.waits() && (l.Answer.WrittenBy == nil || *l.Answer.WrittenBy != *me) {
			return apperr.Conflict("ANSWER_WAITING", "A colleague's answer to this question waits for approval already.")
		}
		if err := q.DeleteKnowledgeTopicAnswers(ctx, &l.TopicID); err != nil {
			return err
		}
		a, err := q.InsertKnowledgeAnswer(ctx, db.InsertKnowledgeAnswerParams{Status: AnswerPending, TopicID: &l.TopicID, Question: in.Question, Answer: in.Answer,
			Via: via(ctx), WrittenBy: me})
		if err != nil {
			return err
		}
		out = a.ID
		if err := recordAnswer(ctx, q, "knowledge.answer_request", a.ID); err != nil {
			return err
		}
		return notifyWaiting(ctx, tx, a)
	})
	if err != nil {
		return db.ListKnowledgeAnswersRow{}, err
	}
	return s.answer(ctx, s.q, out)
}

func recordAnswer(ctx context.Context, q *db.Queries, action string, id uuid.UUID) error {
	return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "knowledge_answer", EntityID: &id})
}

func (s *Service) answer(ctx context.Context, q *db.Queries, id uuid.UUID) (db.ListKnowledgeAnswersRow, error) {
	rows, err := q.ListKnowledgeAnswers(ctx, db.ListKnowledgeAnswersParams{ID: &id, Topics: []uuid.UUID{}, Lim: 1})
	if err == nil && len(rows) == 0 {
		err = pgx.ErrNoRows
	}
	if err != nil {
		return db.ListKnowledgeAnswersRow{}, notFound(err, "Answer")
	}
	return rows[0], nil
}

// Answers lists the team's answers, those that wait first: all of them for
// who reads the knowledge base, a member's own for everybody else.
func (s *Service) Answers(ctx context.Context, status string) ([]db.ListKnowledgeAnswersRow, error) {
	in := db.ListKnowledgeAnswersParams{Topics: []uuid.UUID{}, Lim: maxLines}
	if status != "" {
		in.Status = &status
	}
	if p := principal.From(ctx); p != nil && !p.Has(PermRead) && !p.Has(PermManage) {
		in.Writer = &p.ID
	}
	return s.q.ListKnowledgeAnswers(ctx, in)
}

// waiting locks an answer that waits for approval, with its line (the line
// first, as everywhere).
func (s *Service) waiting(ctx context.Context, q *db.Queries, id uuid.UUID) (db.KnowledgeAnswer, error) {
	row, err := s.answer(ctx, q, id)
	if err != nil {
		return db.KnowledgeAnswer{}, err
	}
	if row.TopicID != nil {
		if _, err := q.LockKnowledgeTopics(ctx, []uuid.UUID{*row.TopicID}); err != nil {
			return db.KnowledgeAnswer{}, err
		}
	}
	a, err := q.LockKnowledgeAnswer(ctx, id)
	if err != nil {
		return a, notFound(err, "Answer")
	}
	if a.Status != AnswerPending {
		return a, apperr.Conflict("ANSWER_DECIDED", "This answer was decided already.")
	}
	return a, nil
}

// Approve publishes an answer that waits, as it is or as the approver
// changed it.
func (s *Service) Approve(ctx context.Context, id uuid.UUID, in AnswerInput) (db.ListKnowledgeAnswersRow, error) {
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		a, err := s.waiting(ctx, q, id)
		if err != nil {
			return err
		}
		if in.Question == "" {
			in.Question = a.Question
		}
		if in.Answer == "" {
			in.Answer = a.Answer
		}
		if in.Question, in.Answer, err = in.check(); err != nil {
			return err
		}
		rows, err := s.lines(ctx, q, QuestionFilter{topic: a.TopicID})
		if err != nil || len(rows) == 0 {
			return notFound(orNoRows(err), "Question")
		}
		_, done, err := s.publish(ctx, q, rows[0], in, &a)
		if err != nil {
			return err
		}
		if err := recordAnswer(ctx, q, "knowledge.answer_approve", id); err != nil {
			return err
		}
		return notifyDecided(ctx, tx, done)
	})
	if err != nil {
		return db.ListKnowledgeAnswersRow{}, err
	}
	return s.answer(ctx, s.q, id)
}

// Reject refuses an answer that waits; the question stays on the list.
func (s *Service) Reject(ctx context.Context, id uuid.UUID, reason string) (db.ListKnowledgeAnswersRow, error) {
	reason = strings.TrimSpace(reason)
	if runes(reason) > maxReason {
		return db.ListKnowledgeAnswersRow{}, apperr.Validation("reason", "The reason is at most 1000 characters.")
	}
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := s.waiting(ctx, q, id); err != nil {
			return err
		}
		a, err := q.RejectKnowledgeAnswer(ctx, db.RejectKnowledgeAnswerParams{ID: id, Reason: reason, DecidedBy: actor(ctx)})
		if err != nil {
			return err
		}
		if err := recordAnswer(ctx, q, "knowledge.answer_reject", id); err != nil {
			return err
		}
		return notifyDecided(ctx, tx, a)
	})
	if err != nil {
		return db.ListKnowledgeAnswersRow{}, err
	}
	return s.answer(ctx, s.q, id)
}

// Withdraw takes back one's own answer that waits.
func (s *Service) Withdraw(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		a, err := s.waiting(ctx, q, id)
		me := actor(ctx)
		if a.WrittenBy == nil || me == nil || *a.WrittenBy != *me {
			return apperr.NotFound("Answer not found")
		}
		if err != nil {
			return err
		}
		if err := q.DeleteKnowledgeAnswer(ctx, id); err != nil {
			return err
		}
		return recordAnswer(ctx, q, "knowledge.answer_withdraw", id)
	})
}

// ── Notifications ──────────────────────────────────────────────────────────

// The notifications name no question: they stay when the conversation it came
// from is deleted.
var (
	aboutAnswer = map[string]string{"tr": "AI bilgi bankası için bir yanıt", "en": "An answer for the AI knowledge base",
		"de": "Eine Antwort für die KI-Wissensdatenbank", "es": "Una respuesta para la base de conocimiento de IA",
		"fr": "Une réponse pour la base de connaissances IA", "it": "Una risposta per la base di conoscenza IA"}
	decisions = map[string]map[string]string{
		AnswerPublished: {"tr": "onaylandı", "en": "approved", "de": "genehmigt", "es": "aprobada", "fr": "approuvée", "it": "approvata"},
		AnswerRejected:  {"tr": "reddedildi", "en": "rejected", "de": "abgelehnt", "es": "rechazada", "fr": "refusée", "it": "rifiutata"},
	}
)

func notifyWaiting(ctx context.Context, tx pgx.Tx, a db.KnowledgeAnswer) error {
	name := ""
	if p := principal.From(ctx); p != nil {
		name = p.Name
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.ApprovalRequested, Permission: PermManage, Exclude: notify.Users(a.WrittenBy),
		Link: "/ai-knowledge?tab=questions&show=waiting", GroupKey: "knowledge_answers", Key: "knowledge_answer:" + a.ID.String(),
		Params: notify.InLanguages(map[string]string{"actor": name}, "summary", aboutAnswer)})
}

func notifyDecided(ctx context.Context, tx pgx.Tx, a db.KnowledgeAnswer) error {
	if a.WrittenBy == nil || a.DecidedBy != nil && *a.DecidedBy == *a.WrittenBy {
		return nil
	}
	params := notify.InLanguages(map[string]string{}, "summary", aboutAnswer)
	return notify.Send(ctx, tx, notify.Event{Kind: notify.ApprovalDecided, Users: notify.Users(a.WrittenBy), Link: "/ai-knowledge?tab=answers",
		Key: "knowledge_answer:" + a.ID.String() + ":" + a.Status, Params: notify.InLanguages(params, "decision", decisions[a.Status])})
}
