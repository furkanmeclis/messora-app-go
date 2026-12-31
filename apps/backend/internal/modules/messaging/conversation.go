package messaging

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// Conversations (the inbox threads) are derived from messages: every message
// write updates its thread in the same transaction, so the inbox can never
// disagree with the message table.

// opensWindow reports whether an inbound message of type typ opens Meta's
// customer service window. Reactions and system notices do not.
func opensWindow(typ string) bool {
	return typ != "reaction" && typ != "unsupported" && typ != "system"
}

// awaitsReply reports whether the customer waits for an answer to m: to
// everything that opens the window, and to what WhatsApp does not pass on (a
// poll, a GIF), but not to mere events and not to what is in the phone.
func awaitsReply(m db.Message) bool {
	if m.Type == "unsupported" {
		return !IsNotice(m) && !OnPhoneOnly(m)
	}
	return opensWindow(m.Type)
}

// UnsupportedKind is Meta's word for what a message it did not pass on was
// ("" for every other message).
func UnsupportedKind(m db.Message) string { return unsupported(m).Unsupported.Kind() }

// IsNotice reports whether m is only an event about another message
// (whatsapp.InboundMessage.IsNotice).
func IsNotice(m db.Message) bool {
	n := unsupported(m)
	return n.IsNotice()
}

func unsupported(m db.Message) whatsapp.InboundMessage {
	out := whatsapp.InboundMessage{Type: m.Type}
	if m.Type != "unsupported" {
		return out
	}
	var p struct {
		Unsupported *whatsapp.Unsupported `json:"unsupported"`
	}
	if json.Unmarshal(m.Payload, &p) == nil {
		out.Unsupported = p.Unsupported
	}
	return out
}

// WindowOpen reports whether free-form messages may be sent in a thread
// whose last window-opening customer message arrived at lastInbound.
func WindowOpen(lastInbound *time.Time, now time.Time) bool {
	return lastInbound != nil && now.Sub(*lastInbound) <= ServiceWindow
}

// WindowExpiresAt is when the customer service window of a thread closes, or
// nil if the customer never wrote.
func WindowExpiresAt(lastInbound *time.Time) *time.Time {
	if lastInbound == nil {
		return nil
	}
	t := lastInbound.Add(ServiceWindow)
	return &t
}

// WindowOpenFor reports whether the customer service window between
// contact and the sending number is open now.
func WindowOpenFor(ctx context.Context, q *db.Queries, contactID, phoneNumberID uuid.UUID) (bool, error) {
	last, err := threadLastInbound(ctx, q, contactID, phoneNumberID)
	return WindowOpen(last, time.Now()), err
}

// threadLastInbound returns the customer's last window-opening message in
// the thread between contact and the sending number (nil: never wrote).
func threadLastInbound(ctx context.Context, q *db.Queries, contactID, phoneNumberID uuid.UUID) (*time.Time, error) {
	c, err := q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: contactID, PhoneNumberID: phoneNumberID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return c.LastInboundAt, nil
}

// recordNew updates the thread of a newly stored message and announces the
// message and the conversation. A customer message reopens a closed
// conversation; that is recorded in its history. quiet (a number in
// notification mode) keeps the thread current for the service window but
// announces nothing to the inbox: no timeline, realtime or assignee
// notification.
//
// check is what the autoreply module decided about it (nil: nothing).
//
// The thread state says whether a customer message reopened the
// conversation and when it had been closed (the routing hook).
func recordNew(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, quiet bool, check *db.AutoReplyCheck) (db.Conversation, threadState, error) {
	inbound := m.Direction == "inbound"
	var st threadState
	if inbound {
		prev, err := q.LockConversationByThread(ctx, db.LockConversationByThreadParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID})
		switch {
		case err == nil:
			if prev.Status == "closed" {
				st = threadState{Reopened: true, PrevClosedAt: prev.ClosedAt}
			}
		case !errors.Is(err, pgx.ErrNoRows):
			return db.Conversation{}, st, err
		}
	}
	c, err := touchThread(ctx, tx, q, m, quiet, st.Reopened, check)
	if err != nil || !st.Reopened || c.AutomaticRepliesPausedAt == nil {
		return c, st, err
	}
	c, err = resumeAutomatic(ctx, tx, q, c)
	return c, st, err
}

// recordNotice shows an event of the customer's (they deleted a message …) in
// the open thread. The thread itself does not change: it is not unread,
// waiting or reopened, and the list keeps the message before it.
func recordNotice(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error {
	c, err := q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	return realtime.PublishMessage(ctx, tx, realtime.NewMessageEvent(realtime.TypeMessageCreated, m), &c)
}

// threadState is what a new message did to its thread.
type threadState struct {
	Reopened     bool
	PrevClosedAt *time.Time
}

func touchThread(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, quiet, reopened bool, check *db.AutoReplyCheck) (db.Conversation, error) {
	inbound := m.Direction == "inbound"
	at := m.OccurredAt
	if !inbound {
		at = m.CreatedAt
	}
	c, err := q.TouchConversation(ctx, db.TouchConversationParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID,
		MessageID: &m.ID, At: at, OpensWindow: inbound && opensWindow(m.Type), Awaits: inbound && awaitsReply(m) && !skipped(check, SkipUnread, SkipNotifications),
		Inbound: inbound, Unread: inbound && !skipped(check, SkipUnread),
		Uncounted: !ThroughMessora(m.Source)})
	if err != nil {
		return c, err
	}
	if quiet {
		return c, nil
	}
	if err := scheduleLinkPreview(ctx, tx, m); err != nil {
		return c, err
	}
	if reopened {
		if _, err := q.InsertConversationEvent(ctx, db.InsertConversationEventParams{ConversationID: c.ID, Kind: "reopened", ActorType: "system"}); err != nil {
			return c, err
		}
		if _, err := activity.Record(ctx, tx, q, c.ID, activity.Reopened, activity.System, activity.Data{"by": "customer"}); err != nil {
			return c, err
		}
		if err := webhooks.ConversationChanged(ctx, tx, "reopened", c, "system", nil); err != nil {
			return c, err
		}
	}
	if !inbound {
		if err := webhooks.MessageSent(ctx, tx, m, c.ID, func(q *db.Queries) (webhooks.SentExtras, error) { return sentExtras(ctx, q, m) }); err != nil {
			return c, err
		}
	}
	if !inbound && m.Source != "ai" {
		// AI replies have their own timeline item (ai_reply_sent).
		d := activity.Data{"message_id": m.ID, "source": m.Source, "type": m.Type}
		actor := activity.System
		if m.SentBy != nil && (*m.SentBy == activity.ActorUser || *m.SentBy == activity.ActorAPIKey) {
			actor = activity.Actor{Type: *m.SentBy, ID: m.CreatedBy}
		}
		if _, err := activity.Record(ctx, tx, q, c.ID, activity.MessageSent, actor, d); err != nil {
			return c, err
		}
	}
	if err := realtime.PublishMessage(ctx, tx, realtime.NewMessageEvent(realtime.TypeMessageCreated, m), &c); err != nil {
		return c, err
	}
	// A reaction changes the reactions shown on its target.
	if err := announceReactionTarget(ctx, tx, q, m, &c); err != nil {
		return c, err
	}
	if inbound && c.AssigneeID != nil && opensWindow(m.Type) && !skipped(check, SkipNotifications) {
		if err := notifyAssignee(ctx, tx, q, c, m); err != nil {
			return c, err
		}
	}
	return c, realtime.PublishConversation(ctx, tx, c)
}

// ContactLabel is how a contact is named in a notification: its name, the
// one in the phone's address book, its WhatsApp name, its phone or its @username ("" when it has none of them).
func ContactLabel(ctx context.Context, q *db.Queries, c db.Contact) string {
	for _, v := range []string{c.Name, c.AddressBookName, c.ProfileName, c.Phone()} {
		if v != "" {
			return v
		}
	}
	if ids, err := q.ContactWhatsAppIDs(ctx, []uuid.UUID{c.ID}); err == nil && len(ids) == 1 && ids[0].WaUsername != "" {
		return "@" + ids[0].WaUsername
	}
	return ""
}

// notifyAssignee tells the person a conversation is assigned to that the
// customer wrote (one notification per conversation while unread, see
// notify.ConversationMessage).
func notifyAssignee(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, m db.Message) error {
	label := ""
	if ct, err := q.GetContact(ctx, m.ContactID); err == nil {
		label = ContactLabel(ctx, q, ct)
	}
	body := m.Body
	if r := []rune(body); len(r) > 140 {
		body = string(r[:139]) + "…"
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.ConversationMessage, Users: []uuid.UUID{*c.AssigneeID},
		Params: map[string]string{"contact": label, "preview": body}, Link: "/inbox?status=all&c=" + c.ID.String(),
		GroupKey: c.ID.String(), Key: "msg:" + m.ID.String(), Data: map[string]string{"conversation_id": c.ID.String()}})
}

// announceStatus publishes a delivery state change of m on the channels of
// its conversation (realtime.ConversationChannels).
func announceStatus(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error {
	var conv *db.Conversation
	c, err := q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID})
	switch {
	case err == nil:
		conv = &c
	case !errors.Is(err, pgx.ErrNoRows):
		return err
	}
	var convID *uuid.UUID
	if conv != nil {
		convID = &conv.ID
	}
	if ThroughMessora(m.Source) {
		if err := webhooks.MessageStatus(ctx, tx, m, convID); err != nil {
			return err
		}
	}
	if m.CampaignID == nil {
		// A number in notification mode has no inbox to tell.
		quiet, err := q.PhoneNumberNotificationOnly(ctx, m.PhoneNumberID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if quiet {
			return nil
		}
	}
	if m.Type == "reaction" && !countsAsReaction(m.Status) {
		// A reaction that failed no longer shows on its target.
		if err := announceReactionTarget(ctx, tx, q, m, conv); err != nil {
			return err
		}
	}
	ev := realtime.NewMessageEvent(realtime.TypeMessageStatus, m)
	if m.CampaignID != nil {
		// A campaign's delivery ticks reach only the open thread: on the
		// inbox channels a 100k-recipient campaign would flood every panel.
		// Campaign progress is published on the campaign's own channel.
		if conv == nil {
			return nil
		}
		ev.ConversationID = &conv.ID
		return realtime.Publish(ctx, tx, realtime.ConversationChannel(conv.ID), ev)
	}
	return realtime.PublishMessage(ctx, tx, ev, conv)
}

// recordFailure puts a failed message in its conversation's timeline.
func recordFailure(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error {
	c, err := q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if _, err := q.RestoreWaiting(ctx, db.RestoreWaitingParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID}); err != nil {
		return err
	}
	d := activity.Data{"message_id": m.ID, "source": m.Source}
	if m.ErrorCode != nil {
		d["error_code"] = *m.ErrorCode
	}
	if m.FailureClass != nil {
		d["failure_class"] = *m.FailureClass
	}
	_, err = activity.Record(ctx, tx, q, c.ID, activity.MessageFailed, activity.System, d)
	return err
}

// RecordCampaignMessage keeps the thread of a campaign message current, in
// the caller's transaction. It does not announce each message on the inbox
// channel: campaign progress is published on the campaign's own channel, and
// a 100k-recipient campaign must not flood every open inbox. An existing
// conversation keeps its place in the list.
func RecordCampaignMessage(ctx context.Context, q *db.Queries, m db.Message) error {
	return q.RecordCampaignMessage(ctx, db.RecordCampaignMessageParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID,
		MessageID: &m.ID, At: m.CreatedAt})
}
