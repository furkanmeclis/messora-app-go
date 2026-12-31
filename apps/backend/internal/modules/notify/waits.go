package notify

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// ── Customers who wait (docs/NOTIFICATIONS.md) ────────────────────────────
//
// Notifications about customers who wait do not count events, they show how
// many wait now. Each person has at most one unread notification of a kind.
// The first customer rings at once; further ones ring together, with the
// number of that moment, RenotifyAfter later at the earliest: a new
// notification takes the place of the old one. In between the number is kept
// right without a sound, and when nobody waits any more the notification
// counts as read. What could not ring in a person's quiet hours rings once
// after them, as one line about everybody who still waits.
//
// The inbox knows who waits (conversations.Service.tellWaiting); this file
// knows what each person was told (notification_waits).

// RenotifyAfter is the least time between two pushes of a kind to a person.
const RenotifyAfter = 15 * time.Minute

// WaitKinds are the kinds delivered by DeliverWaits.
var WaitKinds = []Kind{ConversationAIHandoff, ConversationWindowClosing, ConversationUnassigned, ConversationWaiting}

// waitLinks open the list of a kind's customers.
var waitLinks = map[Kind]string{
	ConversationAIHandoff:     "/inbox?assignee=unassigned&ai=waiting_human",
	ConversationWindowClosing: "/inbox?waiting=1&window=closing",
	ConversationUnassigned:    "/inbox?assignee=unassigned&waiting=1",
	ConversationWaiting:       "/inbox?assignee=me&waiting=1",
}

// Waits is who waits at the moment of a run, and what is new.
type Waits struct {
	Members []db.ListWaitMembersRow
	// News are the people who hear of somebody new, by kind.
	News map[Kind][]uuid.UUID
	// All brings what everybody was told up to date (the minute task).
	// Otherwise only people with news are looked at.
	All bool
	// Count is how many customers wait of these kinds, each counted once,
	// for a person; the conversation when it is one.
	Count func(user uuid.UUID, kinds ...Kind) (int, uuid.UUID)
	// Params fill the words about one conversation; loc is the reader's
	// time zone.
	Params func(kind Kind, conversation uuid.UUID, loc *time.Location) (map[string]string, error)
}

// waitState is a person's notification_waits row of a kind.
type waitState struct {
	db.ListNotificationWaitsRow
	changed bool
}

// DeliverWaits tells people who waits for them, in tx. It returns who got a
// new notification in the panel, for each kind.
func (s *Service) DeliverWaits(ctx context.Context, tx pgx.Tx, q *db.Queries, w Waits) (map[Kind][]uuid.UUID, error) {
	rows, err := q.ListNotificationWaits(ctx)
	if err != nil {
		return nil, err
	}
	states := map[uuid.UUID]map[Kind]*waitState{}
	for _, r := range rows {
		if states[r.UserID] == nil {
			states[r.UserID] = map[Kind]*waitState{}
		}
		st := &waitState{ListNotificationWaitsRow: r}
		if r.DueAt != nil && r.ReadAt != nil && !r.ReadAt.Before(*r.DueAt) {
			st.DueAt, st.changed = nil, true // seen since
		}
		states[r.UserID][Kind(r.Kind)] = st
	}
	ws, wsDigest, err := workspaceDefaults(ctx, q)
	if err != nil {
		return nil, err
	}
	told, later := map[Kind][]uuid.UUID{}, map[Kind][]uuid.UUID{}
	for _, m := range w.Members {
		d := waitDelivery{s: s, tx: tx, q: q, w: w, m: m, prefs: waitPrefs(m, ws, wsDigest), states: states[m.ID], now: s.now()}
		if d.states == nil {
			d.states = map[Kind]*waitState{}
		}
		if err := d.run(ctx, told, later); err != nil {
			return nil, err
		}
	}
	// Many handoffs in a row: one statement for everybody told a moment ago.
	for _, k := range WaitKinds {
		if len(later[k]) == 0 {
			continue
		}
		if err := q.SetNotificationWaitsDue(ctx, db.SetNotificationWaitsDueParams{Kind: string(k), Users: later[k], At: s.now()}); err != nil {
			return nil, err
		}
	}
	return told, nil
}

func waitPrefs(m db.ListWaitMembersRow, ws Overrides, wsDigest string) Prefs {
	quiet := QuietHours{}
	if m.QuietEnabled != nil && m.QuietStart != nil && m.QuietEnd != nil {
		quiet = QuietHours{Enabled: *m.QuietEnabled, Start: int(*m.QuietStart), End: int(*m.QuietEnd)}
	}
	return Resolve(ParseOverrides(m.Events), ws, m.EmailDigest, wsDigest, quiet, m.Timezone)
}

// waitDelivery is one person's part of a run.
type waitDelivery struct {
	s      *Service
	tx     pgx.Tx
	q      *db.Queries
	w      Waits
	m      db.ListWaitMembersRow
	prefs  Prefs
	states map[Kind]*waitState
	now    time.Time
}

// ring is a notification that rings in this run.
type ring struct {
	kind Kind
	id   uuid.UUID
	ch   Channels
}

func (d *waitDelivery) run(ctx context.Context, told, later map[Kind][]uuid.UUID) error {
	quiet := d.prefs.Quiet.Contains(d.now, d.prefs.Location)
	var rings []ring
	for _, k := range WaitKinds {
		st, news := d.states[k], slices.Contains(d.w.News[k], d.m.ID)
		if !news && (st == nil || !d.w.All) {
			continue
		}
		ch := d.prefs.Channels(k)
		if ch == (Channels{}) {
			news = false // switched off: nothing new, what is there ends
		}
		if st == nil {
			if !news {
				continue
			}
			st = &waitState{ListNotificationWaitsRow: db.ListNotificationWaitsRow{UserID: d.m.ID, Kind: string(k)}}
			d.states[k] = st
		}
		if !news && !st.Live && st.DueAt == nil && !st.Held {
			continue
		}
		early := st.AnnouncedAt != nil && d.now.Sub(*st.AnnouncedAt) < RenotifyAfter
		if early && !d.w.All {
			later[k] = append(later[k], d.m.ID)
			continue
		}
		n, only := d.w.Count(d.m.ID, k)
		switch {
		case n == 0 || ch == (Channels{}):
			if err := d.end(ctx, st); err != nil {
				return err
			}
			st.DueAt, st.Held, st.changed = nil, false, true
		case (news || st.DueAt != nil) && !early:
			id, err := d.place(ctx, k, st, ch, n, only)
			if err != nil {
				return err
			}
			at := d.now
			st.AnnouncedAt, st.DueAt, st.changed = &at, nil, true
			if ch.InApp {
				told[k] = append(told[k], d.m.ID)
			}
			if err := d.email(ctx, id, ch, quiet); err != nil {
				return err
			}
			if ch.Push || ch.MobilePush {
				if quiet {
					st.Held = true
				} else {
					rings = append(rings, ring{k, id, ch})
				}
			}
		default:
			if news {
				at := d.now
				st.DueAt, st.changed = &at, true
			}
			if err := d.update(ctx, k, st, ch, n, only); err != nil {
				return err
			}
		}
	}
	if !quiet {
		if err := d.sound(ctx, rings); err != nil {
			return err
		}
	}
	for k, st := range d.states {
		if !st.changed {
			continue
		}
		if err := d.q.SaveNotificationWait(ctx, db.SaveNotificationWaitParams{UserID: d.m.ID, Kind: string(k), NotificationID: st.NotificationID,
			AnnouncedAt: st.AnnouncedAt, DueAt: st.DueAt, Held: st.Held}); err != nil {
			return err
		}
	}
	return nil
}

// words are a notification's text, link and data for n customers.
func (d *waitDelivery) words(k Kind, n int, only uuid.UUID) (title, body, link string, data []byte, err error) {
	params, ids := map[string]string{}, map[string]string{}
	link = waitLinks[k]
	if n == 1 {
		if params, err = d.w.Params(k, only, d.prefs.Location); err != nil {
			return "", "", "", nil, err
		}
		link += "&c=" + only.String()
		ids["conversation_id"] = only.String()
	}
	title, body = byKind[k].Render(d.m.Locale, params, n)
	data, _ = json.Marshal(ids)
	return title, body, link, data, nil
}

// place writes a new notification in the place of the one before.
func (d *waitDelivery) place(ctx context.Context, k Kind, st *waitState, ch Channels, n int, only uuid.UUID) (uuid.UUID, error) {
	title, body, link, data, err := d.words(k, n, only)
	if err != nil {
		return uuid.Nil, err
	}
	if err := d.end(ctx, st); err != nil {
		return uuid.Nil, err
	}
	note, err := d.q.InsertWaitNotification(ctx, db.InsertWaitNotificationParams{UserID: d.m.ID, Kind: string(k), Category: byKind[k].Category,
		GroupKey: gatheringKinds[k], Title: title, Body: body, Link: link, Data: data, InApp: ch.InApp, Count: int32(n)}) //nolint:gosec // conversations of one company
	if err != nil {
		return uuid.Nil, err
	}
	st.NotificationID, st.Live, st.changed = &note.ID, true, true
	return note.ID, d.announce(ctx, note, false)
}

// update keeps the number of the unread notification right, without a sound.
// Somebody new after the person read it shows in the panel at once.
func (d *waitDelivery) update(ctx context.Context, k Kind, st *waitState, ch Channels, n int, only uuid.UUID) error {
	if !st.Live {
		if st.DueAt == nil || !ch.InApp {
			return nil
		}
		_, err := d.place(ctx, k, st, ch, n, only)
		return err
	}
	conversation := ""
	if n == 1 {
		conversation = only.String()
	}
	if int(st.Shown) == n && st.Conversation == conversation {
		return nil
	}
	title, body, link, data, err := d.words(k, n, only)
	if err != nil {
		return err
	}
	notes, err := d.q.UpdateWaitNotification(ctx, db.UpdateWaitNotificationParams{ID: *st.NotificationID, Title: title, Body: body,
		Link: link, Data: data, Count: int32(n)}) //nolint:gosec // conversations of one company
	if err != nil || len(notes) == 0 {
		return err
	}
	return d.announce(ctx, notes[0], true)
}

// end marks the unread notification read.
func (d *waitDelivery) end(ctx context.Context, st *waitState) error {
	if !st.Live || st.NotificationID == nil {
		return nil
	}
	st.Live = false
	notes, err := d.q.EndWaitNotification(ctx, *st.NotificationID)
	if err != nil || len(notes) == 0 || !notes[0].InApp {
		return err
	}
	unread, err := d.q.CountUnreadNotifications(ctx, d.m.ID)
	if err != nil {
		return err
	}
	return realtime.Publish(ctx, d.tx, realtime.UserChannel(d.m.ID), centerEvent{Envelope: realtime.NewEnvelope(TypeNotificationRead),
		NotificationID: &notes[0].ID, UnreadCount: unread, At: d.now.UTC()})
}

func (d *waitDelivery) announce(ctx context.Context, n db.Notification, coalesced bool) error {
	if !n.InApp {
		return nil
	}
	unread, err := d.q.CountUnreadNotifications(ctx, d.m.ID)
	if err != nil {
		return err
	}
	return realtime.Publish(ctx, d.tx, realtime.UserChannel(d.m.ID), newCenterEvent(n, coalesced, unread))
}

func (d *waitDelivery) email(ctx context.Context, id uuid.UUID, ch Channels, quiet bool) error {
	if !ch.Email {
		return nil
	}
	if d.prefs.Digest == Immediate && !quiet {
		_, err := outbox.Write(ctx, d.tx, outbox.TaskTopic(TypeEmail), idPayload{id}, 0)
		return err
	}
	return d.q.SetNotificationEmailPending(ctx, id)
}

// sound sends the pushes of this run. After quiet hours it is one for
// everything that was held back.
func (d *waitDelivery) sound(ctx context.Context, rings []ring) error {
	var held []Kind
	var id uuid.UUID
	on := Channels{}
	for _, k := range WaitKinds {
		st := d.states[k]
		if st == nil || !st.Held {
			continue
		}
		at := d.now
		st.Held, st.AnnouncedAt, st.changed = false, &at, true
		ch := d.prefs.Channels(k)
		if st.NotificationID == nil || (!ch.Push && !ch.MobilePush) {
			continue
		}
		held, id = append(held, k), *st.NotificationID
		on.Push, on.MobilePush = on.Push || ch.Push, on.MobilePush || ch.MobilePush
	}
	if len(held) == 0 {
		for _, r := range rings {
			if err := d.push(ctx, r.ch, pushPayload{NotificationID: r.id}); err != nil {
				return err
			}
		}
		return nil
	}
	for _, r := range rings {
		if !slices.Contains(held, r.kind) {
			held = append(held, r.kind)
		}
		on.Push, on.MobilePush = on.Push || r.ch.Push, on.MobilePush || r.ch.MobilePush
	}
	n, only := d.w.Count(d.m.ID, held...)
	if n == 0 {
		return nil
	}
	link := "/inbox?waiting=1"
	switch {
	case n == 1:
		link = "/inbox?status=all&c=" + only.String()
	case len(held) == 1:
		link = waitLinks[held[0]]
	}
	return d.push(ctx, on, pushPayload{NotificationID: id, Waiting: n, Link: link})
}

func (d *waitDelivery) push(ctx context.Context, ch Channels, p pushPayload) error {
	if ch.Push {
		if _, err := outbox.Write(ctx, d.tx, outbox.TaskTopic(TypePush), p, 0); err != nil {
			return err
		}
	}
	if ch.MobilePush {
		if _, err := outbox.Write(ctx, d.tx, outbox.TaskTopic(TypeMobilePush), p, 0); err != nil {
			return err
		}
	}
	return nil
}

// pushPayload is a notify:push or notify:mobile_push task: a notification,
// or after quiet hours (Waiting) how many customers wait, with the list to
// open.
type pushPayload struct {
	NotificationID uuid.UUID `json:"notification_id"`
	Waiting        int       `json:"waiting,omitempty"`
	Link           string    `json:"link,omitempty"`
}

// pushTag is what a later push replaces on the device.
func pushTag(n db.Notification, p pushPayload) string {
	switch {
	case p.Waiting > 0:
		return "conversation.waiting:summary"
	case n.GroupKey == "":
		return n.ID.String()
	}
	return n.Kind + ":" + n.GroupKey
}

var waitingLines = map[string][2]string{
	"tr": {"Bir müşteri yanıt bekliyor", "{count} müşteri yanıt bekliyor"},
	"en": {"A customer is waiting for a reply", "{count} customers are waiting for a reply"},
	"de": {"Ein Kunde wartet auf eine Antwort", "{count} Kunden warten auf eine Antwort"},
	"es": {"Un cliente espera una respuesta", "{count} clientes esperan una respuesta"}, //nolint:misspell // Spanish "clientes"
	"fr": {"Un client attend une réponse", "{count} clients attendent une réponse"},     //nolint:misspell // French "attendent"
	"it": {"Un cliente attende una risposta", "{count} clienti attendono una risposta"},
}

// waitingLine says how many customers wait, without a name.
func waitingLine(locale string, n int) string {
	l, ok := waitingLines[langOf(locale)]
	if !ok {
		l = waitingLines["en"]
	}
	if n == 1 {
		return l[0]
	}
	return fill(l[1], nil, "", n)
}

// withoutNames is the push of a person who allows no previews: for customers
// who wait how many there are, else title and body as they are.
func withoutNames(n db.Notification, locale, title, body string) (string, string) {
	if gatheringKinds[Kind(n.Kind)] == "" || n.GroupKey != gatheringKinds[Kind(n.Kind)] {
		return title, body
	}
	if n.Count == 1 {
		return "Messora", waitingLine(locale, 1)
	}
	line, _ := byKind[Kind(n.Kind)].Render(locale, nil, int(n.Count))
	return "Messora", strings.TrimSpace(line)
}
