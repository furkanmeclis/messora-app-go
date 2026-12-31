package conversations

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// Who hears that customers wait (docs/INBOX.md "Waiting customers"). A run
// marks what is new in the conversations, counts who waits now with one
// query for the whole company, and hands both to notify.DeliverWaits, so
// its cost follows the number of members, not of customers.

// TypeTellTeam tells the team at once about a conversation handed over to
// it; the minute task (TypeWaitingTick) does the rest.
const TypeTellTeam = "conversations:tell_team"

// TeamNotice is the payload of TypeTellTeam. Kind is the event open panels
// show (NoticeEscalated or NoticeHandedOver).
type TeamNotice struct {
	ConversationID uuid.UUID `json:"conversation_id"`
	Kind           string    `json:"kind"`
}

// Kinds of a TeamNotice.
const (
	NoticeEscalated  = "conversation.escalated"
	NoticeHandedOver = "conversation.handed_over"
)

// NotifyTeam tells the team, once tx commits, that a conversation waits for
// somebody to take it. Any module that hands one over calls it in the
// transaction of its change. Who hears of it and how is decided when the task
// runs, from the conversation: the lasting notification goes out for a
// pending handoff by the AI (conversation_handoffs.actor_type "ai"), and
// for one that somebody took meanwhile nothing does.
func NotifyTeam(ctx context.Context, tx outbox.DBTX, conversation uuid.UUID, kind string) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeTellTeam), TeamNotice{ConversationID: conversation, Kind: kind}, 0)
	return err
}

const (
	// waitingFloor: a wait older than this is no news any more (the job was
	// down, the notification was just switched on).
	waitingFloor = 24 * time.Hour
	// waitingBatch bounds one run; the next minute continues.
	waitingBatch = 200
	// remindAfter: the team is reminded once of a conversation the AI handed
	// over that nobody has taken since.
	remindAfter = time.Hour
	// lastCallBefore is how long before the customer's 24-hour window ends
	// the last warning goes out.
	lastCallBefore = 2 * time.Hour
)

// WaitDelivery is notify.Service.DeliverWaits.
type WaitDelivery func(ctx context.Context, tx pgx.Tx, q *db.Queries, w notify.Waits) (map[notify.Kind][]uuid.UUID, error)

// SetWaitDelivery installs the notifications about customers who wait.
func (s *Service) SetWaitDelivery(fn WaitDelivery) { s.deliverWaits = fn }

// AnnounceWaiting tells the person responsible that a customer has waited
// too long, the team that nobody has taken a conversation or that one the AI
// handed over still waits, and whoever can answer that a customer's 24-hour
// window is about to close; each once per wait. It also keeps the numbers in
// earlier notifications right. It returns how many conversations are news.
func (s *Service) AnnounceWaiting(ctx context.Context) (int, error) { return s.tellWaiting(ctx, nil) }

// TellTeam handles a TypeTellTeam task.
func (s *Service) TellTeam(ctx context.Context, n TeamNotice) error {
	_, err := s.tellWaiting(ctx, &n)
	return err
}

func (s *Service) tellWaiting(ctx context.Context, notice *TeamNotice) (int, error) {
	// Read before the transaction: it needs no second connection while it
	// holds locks.
	a := settings.WaitingAlerts{}
	sla := false
	var err error
	if s.waitingAlerts != nil && s.deliverWaits != nil {
		if a, err = s.waitingAlerts(ctx); err != nil {
			return 0, err
		}
	}
	if s.slaActive != nil {
		if sla, err = s.slaActive(ctx); err != nil {
			return 0, err
		}
	}
	mode, err := s.DepartmentsMode(ctx)
	if err != nil {
		return 0, err
	}
	n := 0
	err = s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := q.LockWaitNotices(ctx); err != nil {
			return err
		}
		r := &waitRun{q: q, a: a, sla: sla, mode: mode, now: s.now(), reminded: map[uuid.UUID]bool{}}
		news, err := r.claim(ctx, notice == nil)
		if err != nil {
			return err
		}
		n = len(news)
		open := false
		if notice == nil && n == 0 && s.deliverWaits != nil {
			if open, err = q.OpenNotificationWaits(ctx); err != nil {
				return err
			}
		}
		if notice == nil && n == 0 && !open {
			return nil
		}
		if r.members, err = q.ListWaitMembers(ctx); err != nil {
			return err
		}
		told := map[notify.Kind][]uuid.UUID{}
		if s.deliverWaits != nil && (n > 0 || open) {
			if err := r.count(ctx); err != nil {
				return err
			}
			if told, err = s.deliverWaits(ctx, tx, q, notify.Waits{Members: r.members, News: r.newsFor(news), All: notice == nil,
				Count: r.waitingFor, Params: func(k notify.Kind, c uuid.UUID, loc *time.Location) (map[string]string, error) {
					return r.params(ctx, k, c, loc)
				}}); err != nil {
				return err
			}
		}
		if notice == nil {
			return nil
		}
		return s.showNotice(ctx, tx, r, *notice, told[notify.ConversationAIHandoff])
	})
	return n, err
}

// showNotice shows a handover in the open panels of who can answer it,
// except those whose notification center just got a new notification: that
// one pops up by itself.
func (s *Service) showNotice(ctx context.Context, tx pgx.Tx, r *waitRun, n TeamNotice, told []uuid.UUID) error {
	c, err := r.q.GetConversation(ctx, n.ConversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if c.AssigneeID != nil || c.PendingHandoffID == nil || c.Status != "open" || c.RoutingState == "pending" {
		return nil // somebody was faster
	}
	users := r.answerers(c.DepartmentID)
	if n.Kind == NoticeEscalated {
		users = without(users, told)
	}
	if len(users) == 0 {
		return nil
	}
	return noticeEvent(ctx, tx, c, n.Kind, users)
}

// waitRun is one run of tellWaiting.
type waitRun struct {
	q        *db.Queries
	a        settings.WaitingAlerts
	sla      bool
	mode     bool // Departments mode
	now      time.Time
	members  []db.ListWaitMembersRow
	groups   []db.CountWaitsRow
	reminded map[uuid.UUID]bool // conversations that are only a reminder
	waits    map[uuid.UUID]waitWords
}

// waitNews is a conversation somebody hears of.
type waitNews struct {
	kind       notify.Kind
	assignee   *uuid.UUID
	department *uuid.UUID
}

// claim marks what the company hears of now; all: also what waits too long
// and whose window closes.
func (r *waitRun) claim(ctx context.Context, all bool) ([]waitNews, error) {
	var out []waitNews
	floor := r.now.Add(-waitingFloor)
	if r.a.UnassignedEnabled {
		rows, err := r.q.ClaimHandoffsToAnnounce(ctx, db.ClaimHandoffsToAnnounceParams{Floor: floor, WaitBefore: r.now.Add(-r.a.Unassigned()),
			RemindBefore: r.now.Add(-remindAfter), At: r.now, Lim: waitingBatch})
		if err != nil {
			return nil, err
		}
		for _, c := range rows {
			r.reminded[c.ID] = c.Reminder
			out = append(out, waitNews{notify.ConversationAIHandoff, nil, c.DepartmentID})
		}
	}
	if !all {
		return out, nil
	}
	if r.a.UnassignedEnabled {
		rows, err := r.q.ClaimWindowsClosing(ctx, db.ClaimWindowsClosingParams{ClosingFrom: r.now.Add(lastCallBefore - messaging.ServiceWindow),
			ExpiredBefore: r.now.Add(-messaging.ServiceWindow), At: r.now, Lim: waitingBatch})
		if err != nil {
			return nil, err
		}
		for _, c := range rows {
			out = append(out, waitNews{notify.ConversationWindowClosing, c.AssigneeID, c.DepartmentID})
		}
	}
	if !r.a.WaitingEnabled && !r.a.UnassignedEnabled {
		return out, nil
	}
	p := db.ConversationsToAnnounceParams{Floor: floor, Sla: r.sla, Lim: waitingBatch}
	if r.a.WaitingEnabled {
		t := r.now.Add(-r.a.Waiting())
		p.LateBefore = &t
	}
	if r.a.UnassignedEnabled {
		t := r.now.Add(-r.a.Unassigned())
		p.PoolBefore = &t
	}
	rows, err := r.q.ConversationsToAnnounce(ctx, p)
	if err != nil || len(rows) == 0 {
		return out, err
	}
	ids := make([]uuid.UUID, len(rows))
	for i, c := range rows {
		ids[i] = c.ID
		kind := notify.ConversationWaiting
		if c.Untaken {
			kind = notify.ConversationUnassigned
		}
		out = append(out, waitNews{kind, c.AssigneeID, c.DepartmentID})
	}
	return out, r.q.SetWaitAnnounced(ctx, ids)
}

// newsFor is who hears of news: the person responsible, else who can answer.
func (r *waitRun) newsFor(news []waitNews) map[notify.Kind][]uuid.UUID {
	out := map[notify.Kind][]uuid.UUID{}
	add := func(k notify.Kind, ids ...uuid.UUID) {
		for _, id := range ids {
			if !slices.Contains(out[k], id) {
				out[k] = append(out[k], id)
			}
		}
	}
	for _, n := range news {
		if n.assignee != nil {
			add(n.kind, *n.assignee)
		} else {
			add(n.kind, r.answerers(n.department)...)
		}
	}
	return out
}

func canAnswer(m db.ListWaitMembersRow) bool {
	return slices.Contains(m.Permissions, PermReply) && (slices.Contains(m.Permissions, PermRead) || slices.Contains(m.Permissions, PermReadAll))
}

// answerers are the members who hear of a conversation nobody has taken:
// those who can see and answer it. In Departments mode they are the
// department's; outside every department, and for one without anybody who
// can answer, whoever sees everything.
func (r *waitRun) answerers(department *uuid.UUID) []uuid.UUID {
	var all, seeAll, inDepartment []uuid.UUID
	for _, m := range r.members {
		if !canAnswer(m) {
			continue
		}
		all = append(all, m.ID)
		if slices.Contains(m.Permissions, PermReadAll) {
			seeAll = append(seeAll, m.ID)
		}
		if department != nil && slices.Contains(m.Departments, *department) {
			inDepartment = append(inDepartment, m.ID)
		}
	}
	switch {
	case !r.mode:
		return all
	case len(inDepartment) > 0:
		return inDepartment
	}
	return seeAll
}

// count reads who waits now.
func (r *waitRun) count(ctx context.Context) (err error) {
	r.groups, err = r.q.CountWaits(ctx, db.CountWaitsParams{PoolBefore: r.now.Add(-r.a.Unassigned()), LateBefore: r.now.Add(-r.a.Waiting()),
		Sla: r.sla, ClosingFrom: r.now.Add(lastCallBefore - messaging.ServiceWindow), ExpiredBefore: r.now.Add(-messaging.ServiceWindow)})
	return err
}

// waitingFor is how many customers wait of these kinds for a member: their
// own, and those nobody has taken that they see and can answer (the
// predicate of the inbox's lists, migration 00183).
func (r *waitRun) waitingFor(user uuid.UUID, kinds ...notify.Kind) (int, uuid.UUID) {
	i := slices.IndexFunc(r.members, func(m db.ListWaitMembersRow) bool { return m.ID == user })
	if i < 0 {
		return 0, uuid.Nil
	}
	m := r.members[i]
	n, one := 0, uuid.Nil
	for _, g := range r.groups {
		if !slices.ContainsFunc(kinds, func(k notify.Kind) bool { return r.of(g, k) }) || !r.sees(m, g) {
			continue
		}
		n, one = n+int(g.N), g.One
	}
	return n, one
}

// of reports whether the conversations of g are what kind k tells of; a kind
// the company switched off tells of none.
func (r *waitRun) of(g db.CountWaitsRow, k notify.Kind) bool {
	switch k {
	case notify.ConversationAIHandoff:
		return r.a.UnassignedEnabled && g.HandedOver
	case notify.ConversationUnassigned:
		return r.a.UnassignedEnabled && g.Untaken
	case notify.ConversationWindowClosing:
		return r.a.UnassignedEnabled && g.Closing
	case notify.ConversationWaiting:
		return r.a.WaitingEnabled && g.Late
	}
	return false
}

func (r *waitRun) sees(m db.ListWaitMembersRow, g db.CountWaitsRow) bool {
	switch {
	case g.AssigneeID != nil:
		return *g.AssigneeID == m.ID
	case !canAnswer(m):
		return false
	case !r.mode || slices.Contains(m.Permissions, PermReadAll):
		return true
	case g.DepartmentID != nil:
		return slices.Contains(m.Departments, *g.DepartmentID)
	}
	return len(m.Departments) == 0
}

// waitWords is what a notification says about one conversation.
type waitWords struct {
	contact string
	reason  Reason
	ends    time.Time // of the 24-hour window
}

func (r *waitRun) params(ctx context.Context, k notify.Kind, id uuid.UUID, loc *time.Location) (map[string]string, error) {
	w, ok := r.waits[id]
	if !ok {
		row, err := r.q.GetWait(ctx, id)
		if err != nil {
			return nil, err
		}
		w = waitWords{contact: ContactLabel(ctx, r.q, row.ContactID), reason: Reason(row.Reason)}
		if row.LastInboundAt != nil {
			w.ends = row.LastInboundAt.Add(messaging.ServiceWindow)
		}
		if r.waits == nil {
			r.waits = map[uuid.UUID]waitWords{}
		}
		r.waits[id] = w
	}
	p := map[string]string{"contact": w.contact}
	switch k {
	case notify.ConversationAIHandoff:
		words := handoffWords(w.reason)
		if r.reminded[id] {
			words = reminderWords
		}
		notify.InLanguages(p, "reason", words)
	case notify.ConversationWindowClosing:
		p["expires"] = w.ends.In(loc).Format("15:04")
	}
	return p, nil
}

var reminderWords = map[string]string{
	"tr": "Bir saattir kimse almadı.",
	"en": "Nobody has taken it for an hour.",
	"de": "Seit einer Stunde hat sie niemand übernommen.",
	"es": "Nadie se ha hecho cargo desde hace una hora.",
	"fr": "Personne ne l’a prise en charge depuis une heure.",
	"it": "Nessuno l’ha presa in carico da un’ora.",
}

// handoffWords says in plain words why the AI handed a conversation over.
func handoffWords(r Reason) map[string]string {
	switch r {
	case ReasonCustomerRequest:
		return map[string]string{
			"tr": "Müşteri bir yetkiliyle görüşmek istedi.",
			"en": "The customer asked for a person.",
			"de": "Der Kunde möchte mit einem Menschen sprechen.",
			"es": "El cliente ha pedido hablar con una persona.",
			"fr": "Le client a demandé à parler à une personne.",
			"it": "Il cliente ha chiesto di parlare con una persona.",
		}
	case ReasonNoAnswer, ReasonLowConfidence:
		return map[string]string{
			"tr": "Yapay zekâ cevabı bulamadı.",
			"en": "The AI did not find the answer.",
			"de": "Die KI hat keine Antwort gefunden.",
			"es": "La IA no encontró la respuesta.",
			"fr": "L’IA n’a pas trouvé la réponse.",
			"it": "L’IA non ha trovato la risposta.",
		}
	case ReasonCriticalIntent, ReasonUnauthorizedAction:
		return map[string]string{
			"tr": "Bu konuyla bir kişinin ilgilenmesi gerekiyor.",
			"en": "This matter needs a person.",
			"de": "Darum muss sich ein Mensch kümmern.",
			"es": "Este asunto requiere la atención de una persona.",
			"fr": "Ce sujet doit être traité par une personne.",
			"it": "Questa richiesta deve essere seguita da una persona.",
		}
	case ReasonAIError, ReasonAIBudget, ReasonAICredits, ReasonExtensionInactive:
		return map[string]string{
			"tr": "Yapay zekâ teknik bir nedenle yanıt veremedi.",
			"en": "The AI could not answer for a technical reason.",
			"de": "Die KI konnte aus technischen Gründen nicht antworten.",
			"es": "La IA no pudo responder por un motivo técnico.",
			"fr": "L’IA n’a pas pu répondre pour une raison technique.",
			"it": "L’IA non ha potuto rispondere per un motivo tecnico.",
		}
	case ReasonProfileComplete:
		return map[string]string{
			"tr": "Yapay zekâ gerekli bilgileri topladı, sıra ekipte.",
			"en": "The AI collected the details; it is the team’s turn.",
			"de": "Die KI hat die Angaben gesammelt, jetzt ist das Team an der Reihe.",
			"es": "La IA ha reunido los datos; ahora le toca al equipo.",
			"fr": "L’IA a recueilli les informations ; c’est au tour de l’équipe.",
			"it": "L’IA ha raccolto i dati; ora tocca al team.",
		}
	}
	return map[string]string{
		"tr": "Yapay zekâ konuşmayı ekibe devretti.",
		"en": "The AI handed the conversation over to the team.",
		"de": "Die KI hat die Unterhaltung an das Team übergeben.",
		"es": "La IA ha pasado la conversación al equipo.",
		"fr": "L’IA a transmis la conversation à l’équipe.",
		"it": "L’IA ha passato la conversazione al team.",
	}
}
