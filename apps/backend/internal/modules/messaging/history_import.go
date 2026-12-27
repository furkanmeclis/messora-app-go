package messaging

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// The import of a coexistence number's address book and chat history
// (docs/WHATSAPP.md "Phone app data"). It works on the kept events
// themselves: one batch per transaction, the event's next_item says how far
// it got, an event that is done is deleted. A worker that dies loses at
// most its open batch; what is imported twice is recognised by its wamid.
// The number's row in coexistence_imports is locked during a batch, so two
// workers never import the same number.

// Task types of the import.
const (
	// TypeHistoryImport imports what is kept for one number
	// (phone_number_id, Meta's id).
	TypeHistoryImport = "whatsapp:history_import"
	// TypeHistoryMedia is TypeMediaDownload for an imported message, behind
	// the files people wait for.
	TypeHistoryMedia = "whatsapp:history_media"
	// TypeMediaDelete deletes the stored file (storage_key) of a message
	// that was deleted on the phone.
	TypeMediaDelete = "whatsapp:media_delete"
	// TypeCoexistenceSweep is the periodic task that runs SweepCoexistence.
	TypeCoexistenceSweep = "whatsapp:coexistence_sweep"
)

// A batch is short, since it holds the locks of the people in it, and a
// run ends early enough to let other bulk work in.
const (
	importRunTime  = 20 * time.Second
	importMessages = 200
	importThreads  = 25
	importPeople   = 100
)

// errHistoryDeclined is Meta's code when the business did not agree to
// share its history in the WhatsApp Business app.
const errHistoryDeclined = 2593109

// SetImportBudget limits a run of the import to n batches (0: to its time).
func (s *Service) SetImportBudget(n int) { s.importBudget = n }

func scheduleImport(ctx context.Context, tx outbox.DBTX, phone string) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeHistoryImport), map[string]string{"phone_number_id": phone}, 0)
	return err
}

// ImportCoexistence is the TypeHistoryImport task.
func (s *Service) ImportCoexistence(ctx context.Context, phone string) error {
	until := time.Now().Add(importRunTime)
	for n := 1; ; n++ {
		more, ev, err := s.importBatch(ctx, phone)
		if err != nil && ev != uuid.Nil && ctx.Err() == nil {
			more, err = s.importFailed(ctx, ev, err)
		}
		if err != nil || !more {
			return err
		}
		if n == s.importBudget || time.Now().After(until) {
			return scheduleImport(ctx, s.pool, phone)
		}
	}
}

// importTries is how often an error that is not about the data may undo a
// batch of an event before the event is put off.
const importTries = 5

// importFailed counts an error that undid a batch of event id, whose own
// transaction is gone. The queue tries it again, but one that keeps coming
// back must not hold up the number: the event then waits, longer each time,
// and the others go on.
func (s *Service) importFailed(ctx context.Context, id uuid.UUID, cause error) (more bool, err error) {
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		more = false
		ev, err := q.CountCoexistenceError(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && ev.Attempts < importTries) {
			return nil
		}
		if err != nil {
			return err
		}
		more = true
		s.log.WarnContext(ctx, "data of the WhatsApp Business app put off after repeated errors", "event_id", id, "field", ev.Field,
			"attempts", ev.Attempts, "error", cause)
		wait := min(math.Pow(4, float64(ev.Attempts-importTries))*60, 24*3600)
		return q.PutOffCoexistenceEvent(ctx, db.PutOffCoexistenceEventParams{ID: id, LastError: ptr(shortReason(cause.Error())), RetrySeconds: wait})
	})
	if err != nil || more {
		return more, err
	}
	return false, cause
}

// SweepCoexistence starts the imports nothing else starts: lost ones, what
// waited for another try or for its number to be connected. What could not
// be imported for 30 days is deleted.
func (s *Service) SweepCoexistence(ctx context.Context) error {
	if n, err := s.q.ExpireCoexistenceEvents(ctx); err != nil {
		return err
	} else if n > 0 {
		s.log.WarnContext(ctx, "data of the WhatsApp Business app that could not be imported for 30 days deleted", "events", n)
	}
	// Whom the imports must not bring back: until they are over.
	importing, err := s.q.NumbersBeingImported(ctx)
	if err != nil {
		return err
	}
	if _, err := s.q.EndForgotten(ctx, append([]string{}, importing...)); err != nil {
		return err
	}
	phones, err := s.q.NumbersWithCoexistenceWork(ctx)
	if err != nil {
		return err
	}
	for _, p := range phones {
		if err := scheduleImport(ctx, s.pool, p); err != nil {
			return err
		}
	}
	return nil
}

// since says what is old for a number.
type since struct {
	onboarded time.Time // when it came to the Cloud API
	requested time.Time // when its history was asked for last
}

// importSince reads since. A number without a known onboarding came now:
// nothing imported opens a service window.
func importSince(ctx context.Context, q *db.Queries, pn db.PhoneNumber) (since, error) {
	row, err := q.CoexistenceSince(ctx, pn.PhoneNumberID)
	if err != nil {
		return since{}, err
	}
	out := since{onboarded: row.OnboardedAt, requested: row.RequestedAt}
	if out.onboarded.Unix() == 0 {
		out.onboarded = time.Now()
	}
	return out, nil
}

// importRun is the import of one batch.
type importRun struct {
	s         *Service
	pn        db.PhoneNumber
	portfolio string
	since     since
	ev        db.CoexistenceEvent

	next     int      // the first item of the next batch
	done     bool     // the event has no more
	problems []string // what could not be imported
	retry    *float64
	// What it did.
	contacts, messages int64
	skipped            int64 // messages of people deleted meanwhile
	progress           *int  // Meta's, of a part of the history
	declined           bool
}

func (r *importRun) problem(err error) {
	r.problems = append(r.problems, err.Error())
	if errors.Is(err, errInFlight) {
		r.retry = ptr(retrySeconds(err))
	}
}

// importBatch imports the next batch of the number; more is false when
// nothing is left for now or another worker is at it. event is the one it
// worked on.
func (s *Service) importBatch(ctx context.Context, phone string) (more bool, event uuid.UUID, err error) {
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		// Old chats of somebody in the trash go there, too.
		if err := q.ShowTrash(ctx, true); err != nil {
			return err
		}
		pn, err := q.GetPhoneNumberByMetaID(ctx, phone)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // not connected (yet): everything waits
		}
		if err != nil {
			return err
		}
		if err := q.EnsureCoexistenceImport(ctx, phone); err != nil {
			return err
		}
		state, err := q.LockCoexistenceImport(ctx, phone)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		ev, err := q.NextCoexistenceEvent(ctx, phone)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		more, event = true, ev.ID
		r := importRun{s: s, pn: pn, ev: ev}
		if r.since, err = importSince(ctx, q, pn); err != nil {
			return err
		}
		if r.portfolio, err = s.portfolioOf(ctx, q, pn); err != nil {
			return err
		}
		if err := r.run(ctx, tx); err != nil {
			return err
		}
		if err := r.settle(ctx, q); err != nil {
			return err
		}
		return r.save(ctx, q, state)
	})
	return more && err == nil, event, err
}

// run imports the batch that starts at the event's next item.
func (r *importRun) run(ctx context.Context, tx pgx.Tx) error {
	var v appValue
	if err := json.Unmarshal(r.ev.Value, &v); err != nil {
		r.problem(err)
		r.done = true
		return nil
	}
	switch r.ev.Field {
	case "smb_app_state_sync":
		return r.people(ctx, tx, v.StateSync)
	case "history":
		return r.history(ctx, tx, v)
	}
	r.done = true
	for _, raw := range v.MessageEchoes {
		refused, err := tried(ctx, tx, func(tx pgx.Tx, q *db.Queries) error {
			return r.s.applyEcho(ctx, tx, q, r.pn, r.portfolio, v.Contacts, raw, r.ev.ReceivedAt)
		})
		if err != nil {
			return err
		}
		if errors.Is(refused, errForgotten) {
			r.skipped++
		} else if refused != nil {
			r.problem(refused)
		}
	}
	return nil
}

// settle records how far the event is: it goes on, is deleted, or stays
// for another try.
func (r *importRun) settle(ctx context.Context, q *db.Queries) error {
	var why *string
	if r.ev.NextItem > 0 {
		why = r.ev.LastError // of an earlier batch
	}
	if why == nil && len(r.problems) > 0 {
		why = ptr(r.problems[0])
		if n := len(r.problems); n > 1 {
			why = ptr(fmt.Sprintf("%s (and %d more)", truncate(r.problems[0], 450), n-1))
		}
		why = ptr(shortReason(*why))
	}
	switch {
	case !r.done:
		return q.AdvanceCoexistenceEvent(ctx, db.AdvanceCoexistenceEventParams{ID: r.ev.ID, NextItem: int32(r.next), LastError: why}) //nolint:gosec // bounded by Meta's 3 MB
	case why == nil:
		return q.DeleteCoexistenceEvent(ctx, r.ev.ID)
	}
	r.s.log.WarnContext(ctx, "data of the WhatsApp Business app not imported completely, kept for another try", "event_id", r.ev.ID,
		"field", r.ev.Field, "attempts", r.ev.Attempts+1, "error", *why)
	return q.FailCoexistenceEvent(ctx, db.FailCoexistenceEventParams{ID: r.ev.ID, LastError: why, RetrySeconds: r.retry})
}

// save adds the batch to the number's import. Meta's progress never goes
// back (the parts come in any order); the history is done at 100 percent
// once every part was tried. A history that was requested again starts
// over.
func (r *importRun) save(ctx context.Context, q *db.Queries, st db.CoexistenceImport) error {
	if (r.progress != nil || r.declined) && st.FinishedAt != nil && st.FinishedAt.Before(r.since.requested) {
		st.History, st.Progress, st.Messages, st.Skipped, st.FinishedAt = nil, 0, 0, 0, nil
	}
	st.Contacts += r.contacts
	st.Messages += r.messages
	st.Skipped += r.skipped
	switch {
	case r.declined:
		st.History, st.FinishedAt = ptr("declined"), ptr(time.Now())
	case r.progress != nil:
		if r.done {
			st.Progress = max(st.Progress, int32(min(max(*r.progress, 0), 100))) //nolint:gosec // 0 to 100
		}
		if st.History != nil && *st.History == "done" {
			break
		}
		st.History, st.FinishedAt = ptr("running"), nil
		if st.Progress < 100 {
			break
		}
		left, err := q.HistoryLeft(ctx, r.pn.PhoneNumberID)
		if err != nil {
			return err
		}
		if !left {
			st.History, st.FinishedAt = ptr("done"), ptr(time.Now())
		}
	}
	return q.SaveCoexistenceImport(ctx, db.SaveCoexistenceImportParams{PhoneNumberID: st.PhoneNumberID, History: st.History, Progress: st.Progress,
		Contacts: st.Contacts, Messages: st.Messages, Skipped: st.Skipped, FinishedAt: st.FinishedAt})
}

// ── The address book ───────────────────────────────────────────────────────

func (r *importRun) people(ctx context.Context, tx pgx.Tx, items []json.RawMessage) error {
	first := min(int(r.ev.NextItem), len(items))
	r.next = min(first+importPeople, len(items))
	r.done = r.next == len(items)
	for _, raw := range items[first:r.next] {
		created := false
		refused, err := tried(ctx, tx, func(tx pgx.Tx, q *db.Queries) (err error) {
			created, err = r.addressBook(ctx, tx, q, raw)
			return err
		})
		if err != nil {
			return err
		}
		if refused != nil && !errors.Is(refused, errForgotten) {
			r.problem(refused)
		} else if created {
			r.contacts++
		}
	}
	return nil
}

// addressBook applies one change of the phone's address book. The name
// there is kept next to the one the team gave.
func (r *importRun) addressBook(ctx context.Context, tx pgx.Tx, q *db.Queries, raw json.RawMessage) (created bool, err error) {
	var it whatsapp.StateSyncItem
	if err := json.Unmarshal(raw, &it); err != nil {
		return false, badData("unreadable address book entry: %v", err)
	}
	if it.Type != "contact" && it.Type != "" {
		return false, badData("unknown address book entry %q", it.Type)
	}
	c := it.Contact
	who := person{phone: c.PhoneNumber, userID: c.UserID, parentID: c.ParentUserID, username: c.Username}
	at := unixTime(it.Metadata.Timestamp, r.ev.ReceivedAt)
	name := truncate(strings.TrimSpace(cmp.Or(c.FullName, c.FirstName)), 300)
	var contact uuid.UUID
	switch it.Action {
	case "remove":
		id, ids, err := r.s.findOld(ctx, tx, r.portfolio, who)
		if err != nil {
			return false, err
		}
		if ids != nil && id == uuid.Nil {
			return false, r.s.forgotten(ctx, q, r.pn.PhoneNumberID, *ids, uuid.Nil, nil)
		}
		contact, name = id, ""
	case "add", "edit", "update", "":
		if contact, created, err = r.s.oldContact(ctx, tx, r.pn.PhoneNumberID, r.portfolio, who, at, r.since.onboarded, nil); err != nil {
			return false, err
		}
	default:
		return false, badData("unknown address book action %q", it.Action)
	}
	if contact == uuid.Nil {
		return false, badData("an address book entry without a usable phone number or user id")
	}
	return created, q.SetAddressBookName(ctx, db.SetAddressBookNameParams{ID: contact, Name: strings.ToValidUTF8(name, ""), At: at})
}

func unixTime(s string, otherwise time.Time) time.Time {
	m := whatsapp.InboundMessage{Timestamp: s}
	if t := m.Time(); !t.IsZero() && !t.After(otherwise) {
		return t
	}
	return otherwise
}

// ── The history ────────────────────────────────────────────────────────────

// chat is the messages of one thread in an event.
type chat struct {
	who  person
	msgs []json.RawMessage
	// echoes: the business wrote them, whatever "from" says.
	echoes bool
}

// chats lists the threads of a history value: the ones of its chunks, then
// the media messages Meta sends separately (each a thread of its own).
func (r *importRun) chats(v appValue) (out []chat) {
	for _, raw := range v.History {
		var c struct {
			Metadata json.RawMessage         `json:"metadata"`
			Threads  []json.RawMessage       `json:"threads"`
			Errors   []whatsapp.WebhookError `json:"errors"`
		}
		if err := json.Unmarshal(raw, &c); err != nil {
			r.problem(badData("unreadable history: %v", err))
			continue
		}
		for _, e := range c.Errors {
			if e.Code == errHistoryDeclined {
				r.declined = true
				continue
			}
			r.problem(badData("Meta: %d %s", e.Code, e.Title))
		}
		var md struct {
			Progress *int `json:"progress"`
		}
		if json.Unmarshal(c.Metadata, &md) == nil && md.Progress != nil {
			if r.progress == nil || *md.Progress > *r.progress {
				r.progress = md.Progress
			}
		} else if len(c.Threads) > 0 && r.progress == nil {
			r.progress = ptr(0)
		}
		for _, raw := range c.Threads {
			var t struct {
				ID       string                  `json:"id"`
				Context  whatsapp.HistoryContext `json:"context"`
				Messages []json.RawMessage       `json:"messages"`
			}
			if err := json.Unmarshal(raw, &t); err != nil {
				r.problem(badData("unreadable chat: %v", err))
				continue
			}
			who := person{phone: t.Context.WaID, userID: t.Context.UserID, parentID: t.Context.ParentUserID, username: t.Context.Username}
			if _, ok := NormalizePhone(t.ID); ok && who.phone == "" {
				who.phone = t.ID
			}
			out = append(out, chat{who: who, msgs: t.Messages})
		}
	}
	for _, raw := range v.Messages {
		out = append(out, chat{msgs: []json.RawMessage{raw}})
	}
	for _, raw := range v.MessageEchoes {
		out = append(out, chat{msgs: []json.RawMessage{raw}, echoes: true})
	}
	return out
}

// history imports the next messages of a history event. Its items are the
// messages of all its chats, one after the other.
func (r *importRun) history(ctx context.Context, tx pgx.Tx, v appValue) error {
	chats := r.chats(v)
	if r.ev.NextItem > 0 {
		r.problems = nil // said by the first batch
	}
	first, last := int(r.ev.NextItem), int(r.ev.NextItem)+importMessages
	item, threads := 0, 0
	r.done = true
	for _, c := range chats {
		from, to := max(first-item, 0), min(last-item, len(c.msgs))
		start := item
		item += len(c.msgs)
		if from >= len(c.msgs) {
			continue
		}
		if to <= 0 || threads == importThreads {
			r.done = false
			break
		}
		threads++
		if err := r.chat(ctx, tx, c, from, to, start, biz(r.pn, v)); err != nil {
			return err
		}
		r.next = start + to
		if to < len(c.msgs) {
			r.done = false
			break
		}
	}
	return nil
}

// biz are the business's own numbers as a history names them.
func biz(pn db.PhoneNumber, v appValue) []string {
	return []string{digits(pn.DisplayPhoneNumber), digits(v.Metadata.DisplayPhoneNumber)}
}

// chat imports the messages from ≤ i < to of c, together; when that fails,
// one by one, so that only the bad ones are left out. start is the item
// number of the chat's first message.
func (r *importRun) chat(ctx context.Context, tx pgx.Tx, c chat, from, to, start int, own []string) error {
	c.who = completed(c.who, c.msgs)
	try := func(from, to int) (refused, err error) {
		var contacts, messages int64
		refused, err = tried(ctx, tx, func(tx pgx.Tx, q *db.Queries) (err error) {
			contacts, messages, err = r.chatPart(ctx, tx, q, c, from, to, start, own)
			return err
		})
		if refused == nil && err == nil {
			r.contacts += contacts
			r.messages += messages
		}
		return refused, err
	}
	refused, err := try(from, to)
	if err != nil || refused == nil {
		return err
	}
	if errors.Is(refused, errForgotten) {
		r.skipped += int64(to - from)
		return nil
	}
	if to-from == 1 {
		r.problem(refused)
		return nil
	}
	for i := from; i < to; i++ {
		if refused, err = try(i, i+1); err != nil {
			return err
		}
		if errors.Is(refused, errForgotten) {
			r.skipped++
		} else if refused != nil {
			r.problem(refused)
		}
	}
	return nil
}

func (r *importRun) chatPart(ctx context.Context, tx pgx.Tx, q *db.Queries, c chat, from, to, start int, own []string) (contacts, messages int64, err error) {
	msgs := make([]whatsapp.EchoMessage, to-from)
	for i := range msgs {
		if err := json.Unmarshal(c.msgs[from+i], &msgs[i]); err != nil {
			return 0, 0, badData("unreadable message: %v", err)
		}
		if msgs[i].ID == "" {
			return 0, 0, badData("a message without an id")
		}
	}
	who := c.who
	if who == (person{}) {
		who = customerOf(msgs, c.echoes, own)
	}
	oldest := r.ev.ReceivedAt
	for i := range msgs {
		if t := unixTime(msgs[i].Timestamp, r.ev.ReceivedAt); t.Before(oldest) {
			oldest = t
		}
	}
	contact, created, err := r.s.oldContact(ctx, tx, r.pn.PhoneNumberID, r.portfolio, who, oldest, r.since.onboarded, nil)
	if err != nil {
		return 0, 0, err
	}
	if contact == uuid.Nil {
		return 0, 0, badData("a chat that does not say who it is with")
	}
	if created {
		contacts = 1
	}
	var newest time.Time
	var newestID uuid.UUID
	var opened *time.Time // the customer's newest message that opened a window
	for i := range msgs {
		m := &msgs[i]
		at := unixTime(m.Timestamp, r.ev.ReceivedAt)
		out := c.echoes || written(m, who, own)
		p := db.InsertHistoryMessageParams{ID: idAt(at, (start+from+i)%4095+1), PhoneNumberID: r.pn.ID, ContactID: contact, Direction: "inbound",
			Wamid: &m.ID, Type: messageType(m.Type), Body: m.Body(), Payload: c.msgs[from+i], Status: "received", ReplyToWamid: repliedTo(&m.InboundMessage), OccurredAt: at}
		if out {
			p.Direction, p.SentBy = "outbound", ptr(sentByPhone)
			p.Status = historyStatus(m)
			p.StatusRank = statusRank[p.Status]
		}
		n, err := q.InsertHistoryMessage(ctx, p)
		if err != nil {
			return 0, 0, err
		}
		if n == 0 {
			if err := r.fillMedia(ctx, tx, q, m, p); err != nil {
				return 0, 0, err
			}
			continue
		}
		messages++
		if err := r.s.attachMedia(ctx, tx, q, p.ID, &m.InboundMessage, TypeHistoryMedia, false); err != nil {
			return 0, 0, err
		}
		if m.IsNotice() {
			continue // the list shows what was written
		}
		if !at.Before(newest) {
			newest, newestID = at, p.ID
		}
		if !out && opensWindow(m.Type) && at.After(r.since.onboarded) && time.Since(at) < ServiceWindow && (opened == nil || at.After(*opened)) {
			opened = &at
		}
	}
	if messages == 0 || newestID == uuid.Nil {
		return contacts, messages, nil
	}
	if _, err := q.UpsertHistoryConversation(ctx, db.UpsertHistoryConversationParams{ContactID: contact, PhoneNumberID: r.pn.ID, At: newest,
		MessageID: &newestID, LastInboundAt: opened, FirstAt: oldest}); err != nil {
		return 0, 0, err
	}
	if opened != nil {
		if err := q.TouchContactInbound(ctx, db.TouchContactInboundParams{ID: contact, At: opened}); err != nil {
			return 0, 0, err
		}
	}
	return contacts, messages, nil
}

// fillMedia completes a known message that had only a placeholder for its
// file: Meta sends the files of the last two weeks separately.
func (r *importRun) fillMedia(ctx context.Context, tx pgx.Tx, q *db.Queries, m *whatsapp.EchoMessage, p db.InsertHistoryMessageParams) error {
	if md := m.Media(); md == nil || md.ID == "" {
		return nil
	}
	old, err := q.GetMessageByWAMID(ctx, p.Wamid)
	if err != nil {
		return err
	}
	if _, err := q.FillHistoryMedia(ctx, db.FillHistoryMediaParams{ID: old.ID, Type: p.Type, Body: p.Body, Payload: p.Payload}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // has its file, or is not an imported one
		}
		return err
	}
	return r.s.attachMedia(ctx, tx, q, old.ID, &m.InboundMessage, TypeHistoryMedia, false)
}

// written reports whether the business wrote m, in a chat with who.
func written(m *whatsapp.EchoMessage, who person, own []string) bool {
	from := digits(m.From)
	if from == "" {
		return m.FromUserID == "" && (m.To != "" || m.ToUserID != "")
	}
	for _, o := range own {
		if from == o {
			return true
		}
	}
	if m.FromUserID != "" && m.FromUserID == who.userID {
		return false // the customer, from another phone of theirs
	}
	p := digits(who.phone)
	return p != "" && from != p
}

// completed adds the phone or the user id of who that only the messages of
// the chat name: next to the one the chat has.
func completed(who person, msgs []json.RawMessage) person {
	if who == (person{}) {
		return who // customerOf finds it
	}
	for _, raw := range msgs {
		if who.phone != "" && who.userID != "" {
			break
		}
		var m whatsapp.EchoMessage
		if json.Unmarshal(raw, &m) != nil {
			continue
		}
		for _, p := range []person{{phone: m.From, userID: m.FromUserID, parentID: m.FromParentUserID}, {phone: m.To, userID: m.ToUserID, parentID: m.ToParentUserID}} {
			if (p.userID != "" && p.userID == who.userID) || (digits(p.phone) != "" && digits(p.phone) == digits(who.phone)) {
				who.phone, who.userID, who.parentID = cmp.Or(who.phone, p.phone), cmp.Or(who.userID, p.userID), cmp.Or(who.parentID, p.parentID)
			}
		}
	}
	return who
}

// customerOf is who messages without a chat around them are with.
func customerOf(msgs []whatsapp.EchoMessage, echoes bool, own []string) person {
	for i := range msgs {
		m := &msgs[i]
		p := person{phone: m.From, userID: m.FromUserID, parentID: m.FromParentUserID}
		if echoes || written(m, person{}, own) {
			p = person{phone: m.To, userID: m.ToUserID, parentID: m.ToParentUserID}
		}
		if p != (person{}) {
			return p
		}
	}
	return person{}
}

// historyStatus is how far a message the business wrote got.
func historyStatus(m *whatsapp.EchoMessage) string {
	if m.HistoryContext != nil {
		switch strings.ToUpper(m.HistoryContext.Status) {
		case "READ", "PLAYED":
			return "read"
		case "DELIVERED":
			return "delivered"
		case "ERROR":
			return "failed"
		}
	}
	return "sent"
}
