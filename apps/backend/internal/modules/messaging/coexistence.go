package messaging

import (
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// What the WhatsApp Business app of a coexistence number sends
// (docs/WHATSAPP.md "Phone app data"):
//
//   - Echoes, the messages written on the phone, are applied with the
//     webhook, so that the inbox shows them at once.
//   - The address book and the chat history are kept raw and imported in
//     the background (history_import.go), since one webhook can have
//     thousands of messages.
//
// Meta sends all of it once. What cannot be applied therefore stays in
// coexistence_events with the reason, is tried again, and is deleted after
// 30 days.

// Sources of messages that did not go through Messora: written on the
// phone, and imported from the time before the number was connected. They
// are in no usage, cost, campaign or partner figure and start no automation.
const (
	SourcePhone   = "phone"
	SourceHistory = "history"
)

// sentByPhone is sent_by of a message a person wrote in the phone app.
const sentByPhone = "phone"

// ThroughMessora reports whether a message of this source was sent or
// received through Messora.
func ThroughMessora(source string) bool { return source != SourcePhone && source != SourceHistory }

// errOnPhoneOnly is Meta's code of a message the Cloud API does not get
// (for example a view-once photo); it is in the phone app.
const errOnPhoneOnly = 131060

// OnPhoneOnly reports whether m stands for a message that can only be seen
// in the WhatsApp Business app: one Meta does not pass on, or an imported
// one whose file did not come (yet).
func OnPhoneOnly(m db.Message) bool {
	if m.Type == "media_placeholder" {
		return true
	}
	if m.Type != "unsupported" {
		return false
	}
	var p struct {
		Errors []whatsapp.WebhookError `json:"errors"`
	}
	if json.Unmarshal(m.Payload, &p) != nil {
		return false
	}
	return slices.ContainsFunc(p.Errors, func(e whatsapp.WebhookError) bool { return e.Code == errOnPhoneOnly })
}

// PhoneReplyHook is told, inside the webhook transaction, about every new
// message a person wrote on the phone, and its conversation (the AI steps
// back there).
type PhoneReplyHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message) error

// SetPhoneReplyHook registers the phone reply hook.
func (s *Service) SetPhoneReplyHook(h PhoneReplyHook) { s.phoneReplyHook = h }

// badDataError is data of Meta's that cannot be used as it is.
type badDataError string

func (e badDataError) Error() string { return string(e) }

func badData(format string, args ...any) error { return badDataError(fmt.Sprintf(format, args...)) }

// errInFlight keeps an echo back for half a minute.
var errInFlight = badDataError("a message with this text is being sent through Messora right now")

// errForgotten is data of a person who was deleted during the import: it is
// left out, and not tried again.
var errForgotten = badDataError("the person was deleted")

// forgottenError is errForgotten with how the data named the person
// (hashes), for tried.
type forgottenError struct {
	number          string
	matching, names [][]byte
}

func (e *forgottenError) Error() string { return errForgotten.Error() }
func (e *forgottenError) Unwrap() error { return errForgotten }

// remember keeps all the names the data gave the person: the next part may
// use another one.
func (e *forgottenError) remember(ctx context.Context, q *db.Queries) error {
	return q.ExtendForgotten(ctx, db.ExtendForgottenParams{PhoneNumberID: e.number, Matching: e.matching, Hashes: e.names})
}

// SetErasureKey installs the key deleted people are recognised with (the
// contacts service's).
func (s *Service) SetErasureKey(k contacts.ErasureKey) { s.erasureKey = k }

// forgotten is errForgotten when who was deleted during the import of the
// number (Meta's id), after the given moment (nil: whenever). Read it after
// looking for their contact: a deletion that committed in between is then
// seen by one of the two. A contact found (uuid.Nil: none) is also known by
// its own names: who was deleted and wrote again is one, and their old chats
// still stay out.
func (s *Service) forgotten(ctx context.Context, q *db.Queries, phone string, who person, contact uuid.UUID, after *time.Time) error {
	ids, usernames := []string{who.phone, who.userID, who.parentID}, []string{who.username}
	if contact != uuid.Nil {
		rows, err := q.IdentitiesOfContacts(ctx, []uuid.UUID{contact})
		if err != nil {
			return err
		}
		for _, r := range rows {
			if r.Kind == identityUsername {
				usernames = append(usernames, r.Value)
			} else {
				ids = append(ids, r.Value)
			}
		}
	}
	own, err := contacts.BusinessOf(ctx, q)
	if err != nil {
		return err
	}
	telling, all, err := s.erasureKey.IdentityHashes(ctx, own, ids, usernames...)
	if err != nil || len(telling) == 0 {
		return err
	}
	e := &forgottenError{number: phone, matching: telling, names: all}
	yes, err := q.ForgottenInImport(ctx, db.ForgottenInImportParams{PhoneNumberID: phone, Hashes: telling, After: after})
	if err == nil && yes {
		return e
	}
	if err == nil && after != nil {
		err = e.remember(ctx, q) // deleted before this new message
	}
	return err
}

// tried runs fn in a savepoint. refused is an error of the data, which
// leaves the transaction usable; err is any other one (the connection, a
// deadlock), for which the whole transaction has to be repeated. What is
// learned about a deleted person is kept.
func tried(ctx context.Context, tx pgx.Tx, fn func(tx pgx.Tx, q *db.Queries) error) (refused, err error) {
	sp, err := tx.Begin(ctx)
	if err != nil {
		return nil, err
	}
	ferr := fn(sp, db.New(sp))
	if ferr == nil {
		return nil, sp.Commit(ctx)
	}
	if !aboutData(ferr) {
		return nil, ferr
	}
	if err := sp.Rollback(ctx); err != nil {
		return ferr, err
	}
	var gone *forgottenError
	if errors.As(ferr, &gone) {
		return ferr, gone.remember(ctx, db.New(tx))
	}
	return ferr, nil
}

func aboutData(err error) bool {
	var bad badDataError
	if errors.As(err, &bad) {
		return true
	}
	var pg *pgconn.PgError
	if !errors.As(err, &pg) || len(pg.Code) < 2 {
		return false
	}
	switch pg.Code[:2] {
	case "08", "40", "53", "55", "57", "58", "XX":
		return false
	}
	return true
}

// fromBusinessApp reports whether a webhook field carries data of the
// WhatsApp Business app.
func fromBusinessApp(field string) bool {
	return field == "history" || field == "smb_app_state_sync" || field == "smb_message_echoes"
}

// appValue is a value of the WhatsApp Business app's fields, its items raw:
// one that cannot be read does not take the others with it.
type appValue struct {
	Metadata struct {
		DisplayPhoneNumber string `json:"display_phone_number"`
		PhoneNumberID      string `json:"phone_number_id"`
	} `json:"metadata"`
	Contacts      []whatsapp.Contact `json:"contacts"`
	MessageEchoes []json.RawMessage  `json:"message_echoes"`
	StateSync     []json.RawMessage  `json:"state_sync"`
	History       []json.RawMessage  `json:"history"`
	Messages      []json.RawMessage  `json:"messages"`
}

// applyBusinessApp takes what the WhatsApp Business app of a number sent.
// false: the number is not a coexistence number, so nobody agreed to have
// its contacts and chats here.
func (s *Service) applyBusinessApp(ctx context.Context, tx pgx.Tx, q *db.Queries, e whatsapp.Entry, c whatsapp.Change) (wanted bool, err error) {
	var v struct {
		Metadata struct {
			PhoneNumberID string `json:"phone_number_id"`
		} `json:"metadata"`
	}
	// A value of another shape is kept too, without its number.
	_ = json.Unmarshal(c.Value, &v)
	phone := v.Metadata.PhoneNumberID
	wanted, err = q.KeepsCoexistenceEvents(ctx, db.KeepsCoexistenceEventsParams{PhoneNumberID: phone, WabaID: e.ID})
	if err != nil || !wanted {
		return false, err
	}
	if c.Field != "smb_message_echoes" {
		return true, s.stageHistory(ctx, tx, q, e.ID, phone, c)
	}
	pn, err := q.GetPhoneNumberByMetaID(ctx, phone)
	if errors.Is(err, pgx.ErrNoRows) {
		// Its onboarding is not finished: applied once it is.
		return true, keepRaw(ctx, q, e.ID, phone, c.Field, c.Value, nil)
	}
	if err != nil {
		return true, err
	}
	return true, s.applyEchoes(ctx, tx, q, pn, e.ID, c)
}

// keepRaw stores a value of Meta's as it came; failed is why it could not
// be applied (nil: it was not tried).
func keepRaw(ctx context.Context, q *db.Queries, waba, phone, field string, value []byte, failed error) error {
	sum := sha256.Sum256(value)
	p := db.InsertCoexistenceEventParams{WabaID: waba, PhoneNumberID: phone, Field: field, Value: value, ValueSha256: sum[:]}
	if failed != nil {
		p.LastError, p.RetrySeconds = ptr(shortReason(failed.Error())), ptr(retrySeconds(failed))
	}
	if field == "history" {
		var v struct {
			History []struct {
				Metadata struct {
					Phase      *int32 `json:"phase"`
					ChunkOrder *int32 `json:"chunk_order"`
				} `json:"metadata"`
			} `json:"history"`
		}
		if json.Unmarshal(value, &v) == nil && len(v.History) > 0 {
			p.Phase, p.ChunkOrder = v.History[0].Metadata.Phase, v.History[0].Metadata.ChunkOrder
		}
	}
	return q.InsertCoexistenceEvent(ctx, p)
}

// shortReason is why an event could not be applied, for last_error.
func shortReason(s string) string { return strings.ToValidUTF8(truncate(s, 500), "") }

func retrySeconds(err error) float64 {
	if errors.Is(err, errInFlight) {
		return 30
	}
	return 60
}

// stageHistory keeps a part of the address book or of the history and
// starts the number's import.
func (s *Service) stageHistory(ctx context.Context, tx pgx.Tx, q *db.Queries, waba, phone string, c whatsapp.Change) error {
	if err := keepRaw(ctx, q, waba, phone, c.Field, c.Value, nil); err != nil || phone == "" {
		return err
	}
	return scheduleImport(ctx, tx, phone)
}

// applyEchoes applies the messages of an echo webhook. Those that cannot be
// applied are kept for the import, without the others.
func (s *Service) applyEchoes(ctx context.Context, tx pgx.Tx, q *db.Queries, pn db.PhoneNumber, waba string, c whatsapp.Change) error {
	var v appValue
	if err := json.Unmarshal(c.Value, &v); err != nil {
		return keepRaw(ctx, q, waba, pn.PhoneNumberID, c.Field, c.Value, err)
	}
	portfolio, err := s.portfolioOf(ctx, q, pn)
	if err != nil {
		return err
	}
	var left []json.RawMessage
	var why error
	for _, raw := range v.MessageEchoes {
		refused, err := tried(ctx, tx, func(tx pgx.Tx, q *db.Queries) error {
			return contacts.ShowTrash(ctx, q, func() error {
				return s.applyEcho(ctx, tx, q, pn, portfolio, v.Contacts, raw, time.Now())
			})
		})
		if err != nil {
			return err
		}
		if refused != nil && !errors.Is(refused, errForgotten) {
			s.log.WarnContext(ctx, "message written on the phone not applied, kept for another try", "phone_number_id", pn.ID, "error", refused)
			left, why = append(left, raw), refused
		}
	}
	if len(left) == 0 {
		return nil
	}
	var rest map[string]json.RawMessage
	if err := json.Unmarshal(c.Value, &rest); err != nil {
		return err
	}
	if rest["message_echoes"], err = json.Marshal(left); err != nil {
		return err
	}
	value, err := json.Marshal(rest)
	if err != nil {
		return err
	}
	return keepRaw(ctx, q, waba, pn.PhoneNumberID, c.Field, value, why)
}

// applyEcho stores one message a person wrote in the WhatsApp Business app
// as an outbound message, once, and announces it to the inbox. It counts as
// the business's answer, but opens no service window and starts no
// automation; what the AI and automations were about to answer is dropped.
// received is when Meta's webhook came.
func (s *Service) applyEcho(ctx context.Context, tx pgx.Tx, q *db.Queries, pn db.PhoneNumber, portfolio string, people []whatsapp.Contact,
	raw json.RawMessage, received time.Time) error {
	var m whatsapp.EchoMessage
	if err := json.Unmarshal(raw, &m); err != nil {
		return badData("unreadable message: %v", err)
	}
	if m.ID == "" {
		return badData("a message without an id")
	}
	at := m.Time()
	if at.IsZero() || at.After(received) {
		at = received
	}
	who := person{phone: m.To, userID: m.ToUserID, parentID: m.ToParentUserID}
	// changed: an edit or a deletion of a message that went with its
	// contact has nothing to wait for.
	changed := func(err error) error {
		if errors.Is(err, errNoMessage) {
			return cmp.Or(s.forgotten(ctx, q, pn.PhoneNumberID, who, uuid.Nil, nil), err)
		}
		return err
	}
	switch {
	case m.Type == "edit" && m.Edit != nil:
		return changed(s.editPhoneMessage(ctx, tx, q, m.Edit.OriginalMessageID, m.Edit.Message, at))
	case m.Type == "revoke" && m.Revoke != nil:
		return changed(s.revokePhoneMessage(ctx, tx, q, m.Revoke.OriginalMessageID, at))
	}
	known, err := q.GetMessageByWAMID(ctx, &m.ID)
	fromHistory := err == nil && known.Source == SourceHistory && known.Direction == "outbound"
	if err == nil && !fromHistory {
		return nil // delivered again, or sent through Messora
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	for _, c := range people {
		if (m.To != "" && c.WaID == m.To) || (m.ToUserID != "" && c.UserID == m.ToUserID) || len(people) == 1 {
			who.phone, who.userID = cmp.Or(who.phone, c.WaID), cmp.Or(who.userID, c.UserID)
			who.parentID, who.username = cmp.Or(who.parentID, c.ParentUserID), c.Profile.Username
			break
		}
	}
	since, err := importSince(ctx, q, pn)
	if err != nil {
		return err
	}
	contact, _, err := s.oldContact(ctx, tx, pn.PhoneNumberID, portfolio, who, at, since.onboarded, &at)
	if err != nil {
		return err
	}
	if contact == uuid.Nil {
		return badData("the message does not say who it was sent to")
	}
	// Written to after they were deleted here: they are back. What is older
	// stays in the trash with them.
	if c, err := q.GetContact(ctx, contact); err != nil {
		return err
	} else if c.InTrash() && at.After(*c.DeletedAt) {
		if err := contacts.RestoreWriter(ctx, q, contact); err != nil {
			return err
		}
	}
	body := m.Body()
	if fromHistory {
		// The chat history had it first: now it is the message it is.
		row, err := q.TakeHistoryMessage(ctx, db.TakeHistoryMessageParams{Wamid: &m.ID, Direction: "outbound", Source: SourcePhone, ContactID: contact,
			OccurredAt: at, Type: messageType(m.Type), Body: body, Payload: raw, ReplyToWamid: repliedTo(&m.InboundMessage)})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		return s.phoneReply(ctx, tx, q, pn, row, &m.InboundMessage, true)
	}
	if flying, err := q.ThreadSendInFlight(ctx, db.ThreadSendInFlightParams{ContactID: contact, PhoneNumberID: pn.ID, Body: body}); err != nil {
		return err
	} else if flying {
		return errInFlight
	}
	p := db.InsertPhoneMessageParams{ID: idAt(time.Now(), 0), PhoneNumberID: pn.ID, ContactID: contact, Wamid: &m.ID,
		Type: messageType(m.Type), Body: body, Payload: raw, ReplyToWamid: repliedTo(&m.InboundMessage), OccurredAt: at, CreatedAt: time.Now()}
	if time.Since(at) > time.Minute {
		// Late: it belongs where it was written, not below what came since.
		p.ID, p.CreatedAt = idAt(at, 0), at
	}
	row, err := q.InsertPhoneMessage(ctx, p)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	return s.phoneReply(ctx, tx, q, pn, row, &m.InboundMessage, false)
}

// phoneReply makes a message written on the phone the business's answer:
// the thread, the inbox, and what was about to answer instead.
func (s *Service) phoneReply(ctx context.Context, tx pgx.Tx, q *db.Queries, pn db.PhoneNumber, row db.Message, m *whatsapp.InboundMessage, fromHistory bool) error {
	if row.RevokedAt == nil { // deleted on the phone already: its file too
		if err := s.attachMedia(ctx, tx, q, row.ID, m, TypeMediaDownload, fromHistory); err != nil {
			return err
		}
	}
	at := row.OccurredAt
	conv, _, err := recordNew(ctx, tx, q, row, pn.NotificationOnly, nil)
	if err != nil || pn.NotificationOnly || row.Type == "reaction" {
		return err
	}
	// A late one does not answer what the customer wrote after it.
	if conv.LastInboundAt != nil && at.Before(conv.LastInboundAt.Truncate(time.Second)) && time.Since(at) > 10*time.Minute {
		return nil
	}
	skipped, err := q.SkipAutoReplies(ctx, db.SkipAutoRepliesParams{ContactID: row.ContactID, PhoneNumberID: pn.ID})
	if err != nil {
		return err
	}
	for _, sk := range skipped {
		if err := announceStatus(ctx, tx, q, sk); err != nil {
			return err
		}
	}
	if s.phoneReplyHook != nil {
		return s.phoneReplyHook(ctx, tx, q, conv, row)
	}
	return nil
}

var errNoMessage = badDataError("a change of a message that is not known (yet)")

// ownMessage is the stored message an edit or a deletion names.
func ownMessage(ctx context.Context, q *db.Queries, wamid string) (db.Message, error) {
	if wamid == "" {
		return db.Message{}, badData("a change of a message it does not name")
	}
	m, err := q.GetMessageByWAMID(ctx, &wamid)
	if errors.Is(err, pgx.ErrNoRows) {
		return m, errNoMessage
	}
	return m, err
}

func (s *Service) editPhoneMessage(ctx context.Context, tx pgx.Tx, q *db.Queries, wamid string, raw json.RawMessage, at time.Time) error {
	m, err := ownMessage(ctx, q, wamid)
	if err != nil {
		return err
	}
	var n whatsapp.InboundMessage
	if err := json.Unmarshal(raw, &n); err != nil {
		return badData("unreadable edit: %v", err)
	}
	if n.Type == "" {
		n.Type = m.Type
	}
	updated, err := q.EditPhoneMessage(ctx, db.EditPhoneMessageParams{ID: m.ID, Body: n.Body(), Payload: raw, At: &at})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // edited again or deleted since
	}
	if err != nil {
		return err
	}
	return announceUpdated(ctx, tx, q, updated, realtime.ChangedContent)
}

func (s *Service) revokePhoneMessage(ctx context.Context, tx pgx.Tx, q *db.Queries, wamid string, at time.Time) error {
	m, err := ownMessage(ctx, q, wamid)
	if err != nil {
		return err
	}
	updated, err := q.RevokePhoneMessage(ctx, db.RevokePhoneMessageParams{ID: m.ID, At: &at})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if !ThroughMessora(m.Source) {
		// Its file was fetched for this message only.
		keys, err := q.DeleteMediaOfMessage(ctx, &m.ID)
		if err != nil {
			return err
		}
		for _, k := range keys {
			if k == nil {
				continue // not stored yet: its download finds no row and drops it
			}
			if err := deleteFileLater(ctx, tx, *k); err != nil {
				return err
			}
		}
	}
	return announceUpdated(ctx, tx, q, updated, realtime.ChangedContent)
}

// attachMedia records the file of a stored message and queues its download
// as task. known: the message may have its file already.
func (s *Service) attachMedia(ctx context.Context, tx pgx.Tx, q *db.Queries, message uuid.UUID, m *whatsapp.InboundMessage, task string, known bool) error {
	md := m.Media()
	if md == nil || md.ID == "" {
		return nil
	}
	f, err := messageFile(ctx, q, message, known, db.InsertMediaFileParams{MessageID: &message, MetaMediaID: &md.ID,
		MimeType: md.MimeType, Filename: md.Filename, Sha256: md.SHA256})
	if err != nil {
		return err
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(task), map[string]string{"media_id": f.ID.String()}, 0)
	return err
}

func messageType(t string) string {
	if t == "" {
		return "unsupported"
	}
	return truncate(t, 40)
}

func repliedTo(m *whatsapp.InboundMessage) *string {
	if m.Context == nil || m.Context.ID == "" {
		return nil
	}
	return &m.Context.ID
}

// idAt is a message id (UUIDv7) of the moment t. Threads are read in the
// order of ids; seq orders messages of the same millisecond (WhatsApp's
// times have whole seconds), from 1 to 4095; 0 is none.
func idAt(t time.Time, seq int) uuid.UUID {
	id := uuid.New()
	ms := t.UnixMilli()
	for i := range 6 {
		id[i] = byte(ms >> (40 - 8*i)) //nolint:gosec // one byte of the timestamp at a time
	}
	if seq > 0 {
		id[6], id[7] = byte(seq>>8)&0x0f, byte(seq) //nolint:gosec // the 12 bits after the version
	}
	id[6] = id[6]&0x0f | 0x70
	return id
}

func digits(s string) string {
	return strings.Map(func(r rune) rune {
		if r < '0' || r > '9' {
			return -1
		}
		return r
	}, s)
}

// idFrom is the lowest id of a message that is not older than t, to the
// second WhatsApp's times have.
func idFrom(t time.Time) uuid.UUID {
	id := idAt(t.Truncate(time.Second), 0)
	id[6], id[7] = 0x70, 0
	for i := 8; i < len(id); i++ {
		id[i] = 0
	}
	return id
}

// RepliedFromPhone reports whether somebody answered in a thread from the
// phone at or after since.
func RepliedFromPhone(ctx context.Context, q *db.Queries, contact, number uuid.UUID, since time.Time) (bool, error) {
	from := idFrom(since)
	return q.RepliedFromPhone(ctx, db.RepliedFromPhoneParams{ContactID: contact, PhoneNumberID: number, Since: &since, FromID: &from})
}

// AutoReplyAnswered reports whether somebody answered the customer message of
// since from the phone, for an automatic answer of run to it.
func AutoReplyAnswered(ctx context.Context, q *db.Queries, contact, number, run uuid.UUID, since time.Time) (bool, error) {
	return q.AutoReplyAnswered(ctx, db.AutoReplyAnsweredParams{ContactID: contact, PhoneNumberID: number, Since: since, RunID: run, FromID: idFrom(since)})
}

// skipAnswered drops an automatic answer that waited (for a retry, for its
// account to be connected again) while a person answered from the phone.
// What a person wrote is never dropped.
func (s *Service) skipAnswered(ctx context.Context, id uuid.UUID) (skipped bool, err error) {
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		skipped = false
		m, err := q.AutoReplyToSend(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		answered, err := RepliedFromPhone(ctx, q, m.ContactID, m.PhoneNumberID, m.Since)
		if err != nil || !answered {
			return err
		}
		row, err := q.SkipAutoReply(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		skipped = true
		return announceStatus(ctx, tx, q, row)
	})
	return skipped, err
}
