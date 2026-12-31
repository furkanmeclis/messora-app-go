package webhooks

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// EventVersion is the envelope version. Adding fields keeps the version;
// changing or removing one bumps it.
const EventVersion = 1

// Event types endpoints can subscribe to. docs/WEBHOOKS.md documents each
// payload; keep both in sync with the WebhookEventType enum of the API spec.
const (
	TypeMessageReceived      = "message.received"
	TypeMessageAutoReply     = "message.auto_reply"
	TypeMessageStatus        = "message.status"
	TypeConversationAssigned = "conversation.assigned"
	TypeConversationClosed   = "conversation.closed"
	TypeConversationReopened = "conversation.reopened"
	TypeCampaignScheduled    = "campaign.scheduled"
	TypeCampaignUnscheduled  = "campaign.unscheduled"
	TypeCampaignStarted      = "campaign.started"
	TypeCampaignCompleted    = "campaign.completed"
	TypeCampaignFailed       = "campaign.failed"
	TypeCampaignCancelled    = "campaign.cancelled"
	TypeContactCreated       = "contact.created"
	TypeContactUpdated       = "contact.updated"
	TypeContactOptedOut      = "contact.opted_out"
	TypeContactOptedIn       = "contact.opted_in"
	TypeTemplateStatus       = "template.status"
	TypeApprovalRequested    = "approval.requested"
	TypeApprovalDecided      = "approval.decided"
	TypeDepartmentCreated    = "department.created"
	TypeDepartmentUpdated    = "department.updated"
	TypeDepartmentArchived   = "department.archived"
	TypeConversationRouted   = "conversation.routed"
	// TypeConversationRoutingRequested asks the company's classifier
	// (webhook mode) for a conversation's department.
	TypeConversationRoutingRequested = "conversation.routing_requested"
	// TypeConversationTransferred: a conversation moved to another
	// department.
	TypeConversationTransferred = "conversation.transferred"
	// Tickets (departments-tickets).
	TypeTicketCreated       = "ticket.created"
	TypeTicketUpdated       = "ticket.updated"
	TypeTicketStatusChanged = "ticket.status_changed"
	// SLA (departments-sla).
	TypeSLAWarning  = "sla.warning"
	TypeSLABreached = "sla.breached"
	// Events only a ClickFix connection gets (docs/CLICKFIX.md §5).
	TypeMessageSent             = "message.sent"
	TypeMessageMediaStored      = "message.media_stored"
	TypeAutomaticRepliesChanged = "conversation.automatic_replies_changed"
	TypeContactDeleted          = "contact.deleted"
	TypeConnectionUpdated       = "connection.updated"
	TypeConnectionRevoked       = "connection.revoked"
	// TypeTest is sent by "send test event" to one endpoint; it cannot be
	// subscribed to.
	TypeTest = "webhook.test"
)

// EventType describes a subscribable event. Extension names the
// extension whose events these are ("" for the core): while it is not
// active the type is listed as unavailable and nothing emits it.
type EventType struct {
	Type        string
	Description string
	Extension   string
}

// ExtDepartments is the Departmanlar extension's key; ExtTickets its
// tickets sub-extension's.
const (
	ExtDepartments = "departments"
	ExtTickets     = "departments-tickets"
	ExtSLA         = "departments-sla"
)

// Catalogue lists every subscribable event type.
var Catalogue = []EventType{
	{TypeMessageReceived, "A customer sent a message (includes the text).", ""},
	{TypeMessageAutoReply, "A customer message was marked as an automatic greeting or away message, or is one no longer, after message.received was sent.", ""},
	{TypeMessageStatus, "A message's delivery state changed: sent, delivered, read, failed or unknown.", ""},
	{TypeConversationAssigned, "A conversation was assigned to a user or unassigned.", ""},
	{TypeConversationClosed, "A conversation was closed.", ""},
	{TypeConversationReopened, "A conversation was reopened by a user or by a new customer message.", ""},
	{TypeCampaignScheduled, "A campaign was scheduled, or its scheduled time was changed.", ""},
	{TypeCampaignUnscheduled, "A scheduled campaign was taken back to draft.", ""},
	{TypeCampaignStarted, "A campaign began sending: its first messages are on their way. Sent once per campaign.", ""},
	{TypeCampaignCompleted, "A campaign finished sending.", ""},
	{TypeCampaignFailed, "A campaign stopped because of an error.", ""},
	{TypeCampaignCancelled, "A campaign was cancelled.", ""},
	{TypeContactCreated, "A contact was created in the panel or through the API.", ""},
	{TypeContactUpdated, "A contact's fields, tags or groups were changed in the panel or through the API.", ""},
	{TypeContactOptedOut, "A contact opted out of messages.", ""},
	{TypeContactOptedIn, "A contact opted back in.", ""},
	{TypeTemplateStatus, "A message template's review status changed: Meta approved, rejected, paused or disabled it.", ""},
	{TypeApprovalRequested, "A member asked the company's approval for an action (creating a template).", ""},
	{TypeApprovalDecided, "An approval request was approved, rejected, or approved but its action failed.", ""},
	{TypeDepartmentCreated, "A department was created (Departmanlar extension).", ExtDepartments},
	{TypeDepartmentUpdated, "A department's fields, members or default flag changed (Departmanlar extension).", ExtDepartments},
	{TypeDepartmentArchived, "A department was archived (Departmanlar extension).", ExtDepartments},
	{TypeConversationRouted, "A conversation was placed in a department by routing, with the method that decided (Departmanlar extension).", ExtDepartments},
	{TypeConversationTransferred, "A conversation was transferred to another department, with who did it and the note (Departmanlar extension).", ExtDepartments},
	{TypeConversationRoutingRequested, "Routing asks your own system for a new conversation's department; answer through POST /conversations/{id}/route before answer_before (Departmanlar extension).", ExtDepartments},
	{TypeTicketCreated, "A ticket was opened (tickets extension).", ExtTickets},
	{TypeTicketUpdated, "A ticket's subject, priority, department or assignee changed (tickets extension).", ExtTickets},
	{TypeTicketStatusChanged, "A ticket's status changed, with the previous one (tickets extension).", ExtTickets},
	{TypeSLAWarning, "A response or resolution target is near (SLA extension).", ExtSLA},
	{TypeSLABreached, "A response or resolution target passed (SLA extension).", ExtSLA},
}

// ConnectionCatalogue lists what a ClickFix connection's endpoint may
// subscribe to: it gets these events for its open numbers only.
var ConnectionCatalogue = []EventType{
	{TypeMessageReceived, "A customer sent a message (includes the text).", ""},
	{TypeMessageSent, "A message to a customer was queued, whoever wrote it (campaigns are left out).", ""},
	{TypeMessageStatus, "A message's delivery state changed: sent, delivered, read, failed or unknown (campaigns are left out).", ""},
	{TypeMessageMediaStored, "A received file is stored and can be read, or could not be fetched.", ""},
	{TypeConversationAssigned, "A conversation was assigned to a user or unassigned.", ""},
	{TypeConversationClosed, "A conversation was closed.", ""},
	{TypeConversationReopened, "A conversation was reopened by a user or by a new customer message.", ""},
	{TypeAutomaticRepliesChanged, "The automatic replies of a conversation were paused or switched on again.", ""},
	{TypeContactUpdated, "A contact's fields, tags or groups were changed.", ""},
	{TypeContactOptedOut, "A contact opted out of messages.", ""},
	{TypeContactOptedIn, "A contact opted back in.", ""},
	{TypeContactDeleted, "A contact was deleted for good.", ""},
	{TypeConnectionUpdated, "The connection's numbers or automatic reply settings changed.", ""},
	{TypeConnectionRevoked, "The connection ended; its API key no longer works.", ""},
}

// KnownConnection reports whether t is an event type of connections.
func KnownConnection(t string) bool {
	return slices.ContainsFunc(ConnectionCatalogue, func(e EventType) bool { return e.Type == t })
}

// The Partner API's events (docs/PARTNERS.md "Webhook events"): only a
// workspace with the partner feature subscribes to them, through the
// /partner/webhook-endpoints operations. Their payloads are built by the
// partners module and carry the sub-customer.
const (
	TypePartnerMessageSent      = "message.sent"
	TypePartnerMessageDelivered = "message.delivered"
	TypePartnerMessageRead      = "message.read"
	TypePartnerMessageFailed    = "message.failed"
	TypePartnerMessageUnknown   = "message.unknown"
	TypeCreditLow               = "credit.low"
	TypeCreditExpired           = "credit.expired"
	TypeRecipientOptedOut       = "recipient.opted_out"
	TypeReplyReceived           = "reply.received"
)

// PartnerCatalogue lists the Partner API's event types.
var PartnerCatalogue = []EventType{
	{TypePartnerMessageSent, "Meta sent a notification of a sub-customer (its credits are charged).", ""},
	{TypePartnerMessageDelivered, "A notification was delivered to the recipient's phone.", ""},
	{TypePartnerMessageRead, "The recipient read a notification.", ""},
	{TypePartnerMessageFailed, "A notification failed (its credits are given back).", ""},
	{TypePartnerMessageUnknown, "Meta reported no outcome for a notification within 7 days (its credits are given back).", ""},
	{TypeCreditLow, "A sub-customer's available credits fell below its threshold (once per crossing).", ""},
	{TypeCreditExpired, "Some of a sub-customer's credits expired.", ""},
	{TypeRecipientOptedOut, "A recipient opted out (a stop word or the API).", ""},
	{TypeReplyReceived, "A recipient answered; the reply is attributed to a sub-customer.", ""},
}

// KnownPartner reports whether t is a Partner API event type.
func KnownPartner(t string) bool {
	for _, e := range PartnerCatalogue {
		if e.Type == t {
			return true
		}
	}
	return false
}

// Emit records an event of typ in the caller's transaction when an active
// endpoint subscribes to it; build makes the payload only then (the
// partners module's events).
func Emit(ctx context.Context, tx outbox.DBTX, typ string, build func(q *db.Queries) (any, error)) error {
	return emit(ctx, tx, typ, about{}, build)
}

// about says what an event concerns: a phone number, or a contact. A
// ClickFix connection's endpoint gets an event only when what it concerns
// is open to the connection; an event about neither goes to none of them.
type about struct {
	number, contact *uuid.UUID
}

func (a about) scoped() bool { return a.number != nil || a.contact != nil }

func onNumber(id uuid.UUID) about { return about{number: &id} }

// NumberEvent records an event only connections get, when the active
// connection of the number subscribes to it.
func NumberEvent(ctx context.Context, tx outbox.DBTX, typ string, number uuid.UUID, build func(q *db.Queries) (any, error)) error {
	q := db.New(tx)
	ok, err := q.ConnectionEventWanted(ctx, db.ConnectionEventWantedParams{PhoneNumberID: number, EventType: typ})
	if err != nil || !ok {
		return err
	}
	data, err := build(q)
	if err != nil {
		return err
	}
	return recordFor(ctx, tx, db.InsertOutgoingWebhookEventParams{Type: typ, Audience: audienceConnection, PhoneNumberID: &number}, data)
}

// ConnectionEvent records an event addressed to one connection and reports
// whether an endpoint of it waits for the event.
func ConnectionEvent(ctx context.Context, tx outbox.DBTX, typ string, connection uuid.UUID, data any) (bool, error) {
	ok, err := db.New(tx).ClickfixEndpointHears(ctx, db.ClickfixEndpointHearsParams{ConnectionID: connection, EventType: typ})
	if err != nil || !ok {
		return false, err
	}
	return true, recordFor(ctx, tx, db.InsertOutgoingWebhookEventParams{Type: typ, Audience: audienceConnection, ConnectionID: &connection}, data)
}

// Known reports whether t is a subscribable event type.
func Known(t string) bool {
	for _, e := range Catalogue {
		if e.Type == t {
			return true
		}
	}
	return false
}

// Envelope is the JSON body every receiver gets.
type Envelope struct {
	ID        uuid.UUID `json:"id"`
	Type      string    `json:"type"`
	Version   int       `json:"version"`
	CreatedAt time.Time `json:"created_at"`
	Data      any       `json:"data"`
}

// emit records an event in the caller's transaction when at least one
// active endpoint subscribes to typ; build is only called then. The worker
// fans it out to endpoints after commit (task webhook:fanout).
func emit(ctx context.Context, tx outbox.DBTX, typ string, on about, build func(q *db.Queries) (any, error)) error {
	q := db.New(tx)
	ok, err := q.WebhookTypeSubscribed(ctx, db.WebhookTypeSubscribedParams{EventType: typ, Scoped: on.scoped()})
	if err != nil || !ok {
		return err
	}
	data, err := build(q)
	if err != nil {
		return err
	}
	return recordFor(ctx, tx, db.InsertOutgoingWebhookEventParams{Type: typ, Audience: audienceAll, PhoneNumberID: on.number, ContactID: on.contact}, data)
}

// Audiences of an event (outgoing_webhook_events.audience).
const (
	audienceAll        = "all"
	audienceConnection = "connection"
)

// recordFor stores the envelope and schedules the fan-out.
func recordFor(ctx context.Context, tx outbox.DBTX, ev db.InsertOutgoingWebhookEventParams, data any) error {
	id, err := insertEvent(ctx, db.New(tx), ev, data)
	if err != nil {
		return fmt.Errorf("webhooks: record %s: %w", ev.Type, err)
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeFanOut), map[string]string{"event_id": id.String()}, 0)
	return err
}

// ContactRef identifies the customer of a message or conversation. Phone is
// empty for someone WhatsApp shows without their number: the user id (your
// business's own id of them) and the username name them then.
type ContactRef struct {
	ID         uuid.UUID `json:"id"`
	Phone      string    `json:"phone"`
	WaUserID   string    `json:"wa_user_id"`
	WaUsername string    `json:"wa_username"`
	Name       string    `json:"name"`
}

// waIDs are a contact's WhatsApp user id and username, ” when none.
func waIDs(ctx context.Context, q *db.Queries, id uuid.UUID) (userID, username string, err error) {
	rows, err := q.ContactWhatsAppIDs(ctx, []uuid.UUID{id})
	if err != nil || len(rows) == 0 {
		return "", "", err
	}
	return rows[0].WaUserID, rows[0].WaUsername, nil
}

func contactRef(ctx context.Context, q *db.Queries, c db.Contact) (ContactRef, error) {
	name := c.Name
	if name == "" {
		name = c.ProfileName
	}
	id, username, err := waIDs(ctx, q, c.ID)
	return ContactRef{ID: c.ID, Phone: c.Phone(), WaUserID: id, WaUsername: username, Name: name}, err
}

// MessageData is the payload of message.received and message.status.
type MessageData struct {
	MessageID      uuid.UUID  `json:"message_id"`
	Wamid          *string    `json:"wamid"`
	ConversationID *uuid.UUID `json:"conversation_id"`
	PhoneNumberID  uuid.UUID  `json:"phone_number_id"`
	Direction      string     `json:"direction"`
	MessageType    string     `json:"message_type"`
	Status         string     `json:"status"`
	Contact        ContactRef `json:"contact"`
	CampaignID     *uuid.UUID `json:"campaign_id,omitempty"`
	// Department and RoutingReason: Departments mode only (the fields are
	// absent while the extension is not active).
	Department    *DepartmentRef `json:"department,omitempty"`
	RoutingReason string         `json:"routing_reason,omitempty"`
	Text          *string        `json:"text,omitempty"`
	ReplyToWamid  *string        `json:"reply_to_wamid,omitempty"`
	Error         *ErrorField    `json:"error,omitempty"`
	// AutoReply: the message was looked at as a possible automatic
	// greeting or away message (docs/AUTO_REPLIES.md).
	AutoReply *AutoReply `json:"auto_reply,omitempty"`
	// message.received only: the message's file (nil: none), when the
	// customer service window it opened ends, and the campaign it answers.
	*ReceivedExtras
	OccurredAt time.Time `json:"occurred_at"`
}

// ReceivedExtras are the fields only message.received has.
type ReceivedExtras struct {
	Media           *Media          `json:"media"`
	WindowExpiresAt *time.Time      `json:"window_expires_at"`
	Campaign        *CampaignAnswer `json:"campaign"`
}

// Media describes a file of a message; it carries neither the file nor an
// address. Status is pending, stored or failed.
type Media struct {
	ID        uuid.UUID `json:"id"`
	MimeType  string    `json:"mime_type"`
	Filename  string    `json:"filename"`
	SizeBytes *int64    `json:"size_bytes"`
	Status    string    `json:"status"`
}

// MediaOf describes a stored or awaited file.
func MediaOf(f db.MediaFile) *Media {
	return &Media{ID: f.ID, MimeType: f.MimeType, Filename: f.Filename, SizeBytes: f.SizeBytes, Status: f.Status}
}

// CampaignAnswer is the campaign message a customer message answers.
type CampaignAnswer struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	MessageID uuid.UUID `json:"message_id"`
	SentAt    time.Time `json:"sent_at"`
	Text      string    `json:"text"`
}

// AutoReply is what Messora decided about a customer message: automatic is
// a guess unless a team member decided (decided_by agent).
type AutoReply struct {
	Automatic bool     `json:"automatic"`
	DecidedBy string   `json:"decided_by"`
	Signals   []string `json:"signals"`
	// Pending: not decided yet; message.auto_reply follows when it is
	// automatic after all.
	Pending bool `json:"pending"`
}

func autoReply(ctx context.Context, q *db.Queries, message uuid.UUID) (*AutoReply, error) {
	k, err := q.GetAutoReplyCheck(ctx, message)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &AutoReply{Automatic: k.Verdict == "automatic", DecidedBy: k.DecidedBy, Signals: k.Signals, Pending: k.Verdict == "undecided"}, nil
}

// ErrorField describes why a message failed.
type ErrorField struct {
	Code  *string `json:"code"`
	Title *string `json:"title"`
}

func messageData(ctx context.Context, q *db.Queries, m db.Message, conv *uuid.UUID) (MessageData, error) {
	c, err := q.GetContact(ctx, m.ContactID)
	if err != nil {
		return MessageData{}, err
	}
	ref, err := contactRef(ctx, q, c)
	if err != nil {
		return MessageData{}, err
	}
	d := MessageData{MessageID: m.ID, Wamid: m.Wamid, ConversationID: conv, PhoneNumberID: m.PhoneNumberID, Direction: m.Direction,
		MessageType: m.Type, Status: m.Status, Contact: ref, CampaignID: m.CampaignID, OccurredAt: m.UpdatedAt.UTC()}
	if m.ErrorCode != nil || m.ErrorTitle != nil {
		d.Error = &ErrorField{Code: m.ErrorCode, Title: m.ErrorTitle}
	}
	if err := withDepartment(ctx, q, conv, &d.Department, &d.RoutingReason); err != nil {
		return MessageData{}, err
	}
	return d, nil
}

// MessageReceived emits message.received for a stored customer message.
// The payload carries the message text: integrations need it, so receivers
// must treat webhook bodies as customer data.
// extras builds the fields of message.received alone; it is called only when
// somebody gets the event.
func MessageReceived(ctx context.Context, tx outbox.DBTX, m db.Message, conversationID uuid.UUID,
	extras func(q *db.Queries) (ReceivedExtras, error)) error {
	return received(ctx, tx, TypeMessageReceived, m, conversationID, extras)
}

// MessageAutoReply emits message.auto_reply: the message's label changed.
func MessageAutoReply(ctx context.Context, tx outbox.DBTX, m db.Message, conversationID uuid.UUID) error {
	return received(ctx, tx, TypeMessageAutoReply, m, conversationID, nil)
}

func received(ctx context.Context, tx outbox.DBTX, typ string, m db.Message, conversationID uuid.UUID,
	extras func(q *db.Queries) (ReceivedExtras, error)) error {
	return emit(ctx, tx, typ, onNumber(m.PhoneNumberID), func(q *db.Queries) (any, error) {
		d, err := messageData(ctx, q, m, &conversationID)
		if err != nil {
			return nil, err
		}
		body := m.Body
		d.Text, d.ReplyToWamid, d.OccurredAt = &body, m.ReplyToWamid, m.OccurredAt.UTC()
		if d.AutoReply, err = autoReply(ctx, q, m.ID); err != nil || extras == nil {
			return d, err
		}
		x, err := extras(q)
		d.ReceivedExtras = &x
		return d, err
	})
}

// Systems a message to a customer comes from (Author.System).
const (
	SystemMessora  = "messora"
	SystemClickfix = "clickfix"
	SystemPhone    = "phone"
)

// Kinds of authors (Author.Kind).
const (
	KindAgent      = "agent"
	KindAI         = "ai"
	KindAutomation = "automation"
)

// Author is who wrote a message to a customer.
type Author struct {
	System string  `json:"system"`
	Kind   string  `json:"kind"`
	ID     *string `json:"id"`
	Name   string  `json:"name"`
}

// SentData is the payload of message.sent.
type SentData struct {
	MessageID      uuid.UUID    `json:"message_id"`
	ConversationID uuid.UUID    `json:"conversation_id"`
	PhoneNumberID  uuid.UUID    `json:"phone_number_id"`
	Contact        ContactRef   `json:"contact"`
	MessageType    string       `json:"message_type"`
	Text           string       `json:"text"`
	Media          *Media       `json:"media"`
	Template       *TemplateRef `json:"template"`
	ReplyToWamid   *string      `json:"reply_to_wamid"`
	Wamid          *string      `json:"wamid"`
	Author         Author       `json:"author"`
	OccurredAt     time.Time    `json:"occurred_at"`
}

// TemplateRef names the template of a message.
type TemplateRef struct {
	Name     string `json:"name"`
	Language string `json:"language"`
}

// SentExtras is what the messaging module knows of a sent message.
type SentExtras struct {
	Media    *Media
	Template *TemplateRef
	Author   Author
}

// MessageSent tells the number's connection that a message to a customer
// was queued (or written on the phone), once per message. Campaign messages
// do not come here: they would fill the workspace's delivery budget.
func MessageSent(ctx context.Context, tx outbox.DBTX, m db.Message, conversationID uuid.UUID, extras func(q *db.Queries) (SentExtras, error)) error {
	return NumberEvent(ctx, tx, TypeMessageSent, m.PhoneNumberID, func(q *db.Queries) (any, error) {
		c, err := q.GetContact(ctx, m.ContactID)
		if err != nil {
			return nil, err
		}
		ref, err := contactRef(ctx, q, c)
		if err != nil {
			return nil, err
		}
		x, err := extras(q)
		at := m.OccurredAt
		if m.Source != "phone" {
			at = m.CreatedAt
		}
		return SentData{MessageID: m.ID, ConversationID: conversationID, PhoneNumberID: m.PhoneNumberID, Contact: ref, MessageType: m.Type,
			Text: m.Body, Media: x.Media, Template: x.Template, ReplyToWamid: m.ReplyToWamid, Wamid: m.Wamid, Author: x.Author, OccurredAt: at.UTC()}, err
	})
}

// MediaStoredData is the payload of message.media_stored.
type MediaStoredData struct {
	MessageID      uuid.UUID `json:"message_id"`
	ConversationID uuid.UUID `json:"conversation_id"`
	PhoneNumberID  uuid.UUID `json:"phone_number_id"`
	Media          *Media    `json:"media"`
}

// MediaStored tells the number's connection that a message's file can be
// read now, or could not be fetched (media.status).
func MediaStored(ctx context.Context, tx outbox.DBTX, m db.Message, f db.MediaFile) error {
	return NumberEvent(ctx, tx, TypeMessageMediaStored, m.PhoneNumberID, func(q *db.Queries) (any, error) {
		c, err := q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID})
		return MediaStoredData{MessageID: m.ID, ConversationID: c.ID, PhoneNumberID: m.PhoneNumberID, Media: MediaOf(f)}, err
	})
}

// ContactsDeleted tells the connections that know the contacts that they
// are deleted for good; call it before the rows are gone.
func ContactsDeleted(ctx context.Context, tx outbox.DBTX, ids []uuid.UUID) error {
	rows, err := db.New(tx).ConnectionsOfContacts(ctx, ids)
	if err != nil {
		return err
	}
	for _, r := range rows {
		if _, err := ConnectionEvent(ctx, tx, TypeContactDeleted, r.ConnectionID, map[string]uuid.UUID{"contact_id": r.ContactID}); err != nil {
			return err
		}
	}
	return nil
}

// MessageStatus emits message.status after a message's state changed.
func MessageStatus(ctx context.Context, tx outbox.DBTX, m db.Message, conversationID *uuid.UUID) error {
	on := onNumber(m.PhoneNumberID)
	if m.CampaignID != nil {
		on = about{} // a campaign's statuses never go to a connection
	}
	return emit(ctx, tx, TypeMessageStatus, on, func(q *db.Queries) (any, error) {
		return messageData(ctx, q, m, conversationID)
	})
}

// Actor is who caused a change; type is user, api_key or system.
type Actor struct {
	Type string     `json:"type"`
	ID   *uuid.UUID `json:"id"`
	// ConnectionID: the ClickFix connection whose key did it.
	ConnectionID *uuid.UUID `json:"connection_id,omitempty"`
}

// ActorOf describes the actor of a change; the acting connection comes from
// the request.
func ActorOf(ctx context.Context, typ string, id *uuid.UUID) Actor {
	a := Actor{Type: typ, ID: id}
	if p := principal.From(ctx); p != nil && p.Connection != nil && typ == string(principal.KindAPIKey) {
		c := p.Connection.ID
		a.ConnectionID = &c
	}
	return a
}

// ConversationData is the payload of conversation.* events.
type ConversationData struct {
	ConversationID uuid.UUID  `json:"conversation_id"`
	Contact        ContactRef `json:"contact"`
	PhoneNumberID  uuid.UUID  `json:"phone_number_id"`
	Status         string     `json:"status"`
	AssigneeID     *uuid.UUID `json:"assignee_id"`
	Actor          Actor      `json:"actor"`
	// Department and RoutingReason: Departments mode only.
	Department    *DepartmentRef `json:"department,omitempty"`
	RoutingReason string         `json:"routing_reason,omitempty"`
}

// DepartmentRefFunc is a conversation's department for payloads: nil
// unless the Departmanlar extension is active.
type DepartmentRefFunc func(ctx context.Context, q *db.Queries, conversationID uuid.UUID) (*DepartmentRef, string, error)

var departmentRef atomic.Pointer[DepartmentRefFunc]

// SetDepartmentRef installs the departments lookup of payloads (process
// wide, at wiring time). Installing again replaces it: apps built again
// (tests) never stack lookups; nil removes it.
func SetDepartmentRef(fn DepartmentRefFunc) {
	if fn == nil {
		departmentRef.Store(nil)
		return
	}
	departmentRef.Store(&fn)
}

// withDepartment fills a payload's department fields.
func withDepartment(ctx context.Context, q *db.Queries, conversationID *uuid.UUID, dept **DepartmentRef, reason *string) error {
	ref := departmentRef.Load()
	if ref == nil || conversationID == nil {
		return nil
	}
	d, r, err := (*ref)(ctx, q, *conversationID)
	if err != nil {
		return err
	}
	*dept, *reason = d, r
	return nil
}

// ConversationChanged emits the event matching a conversation history kind
// (assigned, unassigned, closed, reopened); other kinds are ignored.
func ConversationChanged(ctx context.Context, tx outbox.DBTX, kind string, c db.Conversation, actorType string, actorID *uuid.UUID) error {
	var typ string
	switch kind {
	case "assigned", "unassigned":
		typ = TypeConversationAssigned
	case "closed":
		typ = TypeConversationClosed
	case "reopened":
		typ = TypeConversationReopened
	default:
		return nil
	}
	return emit(ctx, tx, typ, onNumber(c.PhoneNumberID), func(q *db.Queries) (any, error) {
		ct, err := q.GetContact(ctx, c.ContactID)
		if err != nil {
			return nil, err
		}
		ref, err := contactRef(ctx, q, ct)
		if err != nil {
			return nil, err
		}
		d := ConversationData{ConversationID: c.ID, Contact: ref, PhoneNumberID: c.PhoneNumberID, Status: c.Status,
			AssigneeID: c.AssigneeID, Actor: ActorOf(ctx, actorType, actorID)}
		if err := withDepartment(ctx, q, &c.ID, &d.Department, &d.RoutingReason); err != nil {
			return nil, err
		}
		return d, nil
	})
}

// AutomaticRepliesData is the payload of
// conversation.automatic_replies_changed.
type AutomaticRepliesData struct {
	ConversationID uuid.UUID `json:"conversation_id"`
	PhoneNumberID  uuid.UUID `json:"phone_number_id"`
	Paused         bool      `json:"paused"`
	Actor          Actor     `json:"actor"`
}

// AutomaticRepliesChanged tells the number's connection that the automatic
// replies of a conversation were paused, or go on.
func AutomaticRepliesChanged(ctx context.Context, tx outbox.DBTX, c db.Conversation, paused bool, actorType string, actorID *uuid.UUID) error {
	return NumberEvent(ctx, tx, TypeAutomaticRepliesChanged, c.PhoneNumberID, func(*db.Queries) (any, error) {
		return AutomaticRepliesData{ConversationID: c.ID, PhoneNumberID: c.PhoneNumberID, Paused: paused, Actor: ActorOf(ctx, actorType, actorID)}, nil
	})
}

// CampaignData is the payload of campaign.* events.
type CampaignData struct {
	CampaignID      uuid.UUID        `json:"campaign_id"`
	Name            string           `json:"name"`
	Status          string           `json:"status"`
	TotalRecipients int64            `json:"total_recipients"`
	Counts          map[string]int64 `json:"counts"`
	LastError       *string          `json:"last_error"`
	// EndReason says why a cancelled campaign ended when no person
	// cancelled it (ended_while_disconnected, offer_ended).
	EndReason *string `json:"end_reason"`
	// ScheduledAt is the time the campaign is (or was) scheduled for.
	ScheduledAt *time.Time `json:"scheduled_at"`
	StartedAt   *time.Time `json:"started_at"`
	FinishedAt  *time.Time `json:"finished_at"`
	// Labels are the workspace's own labels of the campaign.
	Labels []CampaignLabel `json:"labels"`
}

// CampaignLabel is a label of a campaign; Group is empty without one.
type CampaignLabel struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Color string    `json:"color"`
	Group string    `json:"group"`
}

// CampaignFinished emits campaign.completed, .failed or .cancelled when c is
// in that state; other states are ignored.
func CampaignFinished(ctx context.Context, tx outbox.DBTX, c db.Campaign) error {
	typ := map[string]string{"completed": TypeCampaignCompleted, "failed": TypeCampaignFailed, "cancelled": TypeCampaignCancelled}[c.Status]
	if typ == "" {
		return nil
	}
	return CampaignChanged(ctx, tx, typ, c)
}

// CampaignChanged emits typ (one of the campaign.* types) for c with its
// counts in the caller's transaction.
func CampaignChanged(ctx context.Context, tx outbox.DBTX, typ string, c db.Campaign) error {
	return emit(ctx, tx, typ, about{}, func(q *db.Queries) (any, error) {
		counts := map[string]int64{}
		ms, err := q.CampaignMessageStats(ctx, &c.ID)
		if err != nil {
			return nil, err
		}
		for _, m := range ms {
			counts[m.Status] = m.N
		}
		rs, err := q.CampaignRecipientStats(ctx, c.ID)
		if err != nil {
			return nil, err
		}
		for _, r := range rs {
			counts["recipients_"+r.State] = r.N
		}
		ls, err := q.LabelsOfCampaigns(ctx, []uuid.UUID{c.ID})
		if err != nil {
			return nil, err
		}
		labels := make([]CampaignLabel, len(ls))
		for i, l := range ls {
			labels[i] = CampaignLabel{ID: l.ID, Name: l.Name, Color: l.Color, Group: l.GroupName}
		}
		return CampaignData{CampaignID: c.ID, Name: c.Name, Status: c.Status, TotalRecipients: c.TotalRecipients, Counts: counts,
			LastError: c.LastError, EndReason: c.EndReason, ScheduledAt: c.ScheduledAt, StartedAt: c.StartedAt, FinishedAt: c.FinishedAt, Labels: labels}, nil
	})
}

// ContactData is the payload of contact.* events.
type ContactData struct {
	ContactID  uuid.UUID  `json:"contact_id"`
	Phone      string     `json:"phone"`
	WaUserID   string     `json:"wa_user_id"`
	WaUsername string     `json:"wa_username"`
	Name       string     `json:"name"`
	Email      *string    `json:"email"`
	OptedOut   bool       `json:"opted_out"`
	Source     string     `json:"source"`
	UpdatedAt  time.Time  `json:"updated_at"`
	OptedOutAt *time.Time `json:"opted_out_at,omitempty"`
}

// ContactChanged emits typ (one of the contact.* types) for the contact id,
// read in the caller's transaction so the payload shows the new state.
func ContactChanged(ctx context.Context, tx outbox.DBTX, typ string, id uuid.UUID) error {
	return emit(ctx, tx, typ, about{contact: &id}, func(q *db.Queries) (any, error) {
		c, err := q.GetContact(ctx, id)
		if err != nil {
			return nil, err
		}
		userID, username, err := waIDs(ctx, q, c.ID)
		if err != nil {
			return nil, err
		}
		return ContactData{ContactID: c.ID, Phone: c.Phone(), WaUserID: userID, WaUsername: username, Name: c.Name, Email: c.Email, OptedOut: c.OptedOutAt != nil,
			Source: c.Source, UpdatedAt: c.UpdatedAt.UTC(), OptedOutAt: c.OptedOutAt}, nil
	})
}

// TemplateChange is a message template whose review status changed.
// Source is "meta" (Meta's message_template_status_update webhook) or
// "sync" (a template sync found the new status).
type TemplateChange struct {
	ID             uuid.UUID
	AccountID      uuid.UUID
	MetaTemplateID string
	Name           string
	Language       string
	Category       string
	Status         string
	PreviousStatus string
	Reason         string
	Detail         string
	Source         string
}

// TemplateData is the payload of template.status.
type TemplateData struct {
	TemplateID     uuid.UUID `json:"template_id"`
	MetaTemplateID string    `json:"meta_template_id"`
	AccountID      uuid.UUID `json:"account_id"`
	WabaID         string    `json:"waba_id"`
	Name           string    `json:"name"`
	Language       string    `json:"language"`
	Category       string    `json:"category"`
	Status         string    `json:"status"`
	PreviousStatus *string   `json:"previous_status"`
	Reason         *string   `json:"reason"`
	Detail         *string   `json:"detail"`
	Source         string    `json:"source"`
	OccurredAt     time.Time `json:"occurred_at"`
}

// templateData builds the payload; Meta's "NONE" reason means none.
func templateData(c TemplateChange, wabaID string, at time.Time) TemplateData {
	opt := func(s string) *string {
		if s == "" || s == "NONE" {
			return nil
		}
		return &s
	}
	return TemplateData{TemplateID: c.ID, MetaTemplateID: c.MetaTemplateID, AccountID: c.AccountID, WabaID: wabaID, Name: c.Name,
		Language: c.Language, Category: c.Category, Status: c.Status, PreviousStatus: opt(c.PreviousStatus), Reason: opt(c.Reason),
		Detail: opt(c.Detail), Source: c.Source, OccurredAt: at.UTC()}
}

// TemplateStatus emits template.status when c's status differs from the
// one it had before.
func TemplateStatus(ctx context.Context, tx outbox.DBTX, c TemplateChange) error {
	if c.Status == c.PreviousStatus {
		return nil
	}
	return emit(ctx, tx, TypeTemplateStatus, about{}, func(q *db.Queries) (any, error) {
		acc, err := q.GetWhatsAppAccount(ctx, c.AccountID)
		if err != nil {
			return nil, err
		}
		return templateData(c, acc.WabaID, time.Now()), nil
	})
}

// ApprovalPerson names a member in an approval payload.
type ApprovalPerson struct {
	ID   *uuid.UUID `json:"id"`
	Name string     `json:"name"`
}

// ApprovalData is the payload of approval.requested and approval.decided.
type ApprovalData struct {
	ApprovalID uuid.UUID       `json:"approval_id"`
	ActionType string          `json:"action_type"`
	Status     string          `json:"status"`
	Summary    string          `json:"summary"`
	Requester  ApprovalPerson  `json:"requester"`
	DecidedBy  *ApprovalPerson `json:"decided_by"`
	Reason     *string         `json:"reason"`
	OccurredAt time.Time       `json:"occurred_at"`
}

// Approval emits typ (TypeApprovalRequested or TypeApprovalDecided) with d.
func Approval(ctx context.Context, tx outbox.DBTX, typ string, d ApprovalData) error {
	return emit(ctx, tx, typ, about{}, func(*db.Queries) (any, error) { return d, nil })
}

// DepartmentData is the payload of department.created, department.updated
// and department.archived.
type DepartmentData struct {
	DepartmentID   uuid.UUID  `json:"department_id"`
	Name           string     `json:"name"`
	Code           string     `json:"code"`
	IsDefault      bool       `json:"is_default"`
	Status         string     `json:"status"`
	AssignmentMode string     `json:"assignment_mode"`
	MemberCount    int        `json:"member_count"`
	Changed        []string   `json:"changed"`
	ArchivedAt     *time.Time `json:"archived_at"`
	OccurredAt     time.Time  `json:"occurred_at"`
}

// Department emits typ (TypeDepartmentCreated, TypeDepartmentUpdated or
// TypeDepartmentArchived) with d.
func Department(ctx context.Context, tx outbox.DBTX, typ string, d DepartmentData) error {
	if d.Changed == nil {
		d.Changed = []string{}
	}
	return emit(ctx, tx, typ, about{}, func(*db.Queries) (any, error) { return d, nil })
}

// DepartmentRef names a department in a payload.
type DepartmentRef struct {
	ID   uuid.UUID `json:"id"`
	Code string    `json:"code"`
	Name string    `json:"name"`
}

// ConversationRoutingRequested emits conversation.routing_requested with
// data (the departments classifier's request and its answer_before).
func ConversationRoutingRequested(ctx context.Context, tx outbox.DBTX, data any) error {
	return emit(ctx, tx, TypeConversationRoutingRequested, about{}, func(*db.Queries) (any, error) { return data, nil })
}

// TransferActor is who transferred a conversation.
type TransferActor struct {
	Type string     `json:"type"`
	ID   *uuid.UUID `json:"id"`
}

// ConversationTransferredData is the payload of conversation.transferred.
type ConversationTransferredData struct {
	ConversationID uuid.UUID      `json:"conversation_id"`
	Contact        ContactRef     `json:"contact"`
	PhoneNumberID  uuid.UUID      `json:"phone_number_id"`
	From           *DepartmentRef `json:"from"`
	To             DepartmentRef  `json:"to"`
	AssigneeID     *uuid.UUID     `json:"assignee_id"`
	Actor          TransferActor  `json:"actor"`
	Note           *string        `json:"note"`
	TransferID     uuid.UUID      `json:"transfer_id"`
	OccurredAt     time.Time      `json:"occurred_at"`
}

// ConversationTransferred emits conversation.transferred.
func ConversationTransferred(ctx context.Context, tx outbox.DBTX, c db.Conversation, from *db.Department, to db.Department,
	t db.ConversationTransfer) error {
	return emit(ctx, tx, TypeConversationTransferred, about{}, func(q *db.Queries) (any, error) {
		ct, err := q.GetContact(ctx, c.ContactID)
		if err != nil {
			return nil, err
		}
		ref, err := contactRef(ctx, q, ct)
		if err != nil {
			return nil, err
		}
		out := ConversationTransferredData{ConversationID: c.ID, Contact: ref, PhoneNumberID: c.PhoneNumberID,
			To: DepartmentRef{ID: to.ID, Code: to.Code, Name: to.Name}, AssigneeID: c.AssigneeID,
			Actor: TransferActor{Type: t.ActorType, ID: t.ActorID}, Note: t.Note, TransferID: t.ID, OccurredAt: time.Now().UTC()}
		if from != nil {
			out.From = &DepartmentRef{ID: from.ID, Code: from.Code, Name: from.Name}
		}
		return out, nil
	})
}

// ConversationRoutedData is the payload of conversation.routed.
type ConversationRoutedData struct {
	ConversationID uuid.UUID      `json:"conversation_id"`
	Contact        ContactRef     `json:"contact"`
	PhoneNumberID  uuid.UUID      `json:"phone_number_id"`
	Department     DepartmentRef  `json:"department"`
	RoutingReason  string         `json:"routing_reason"`
	Detail         map[string]any `json:"detail"`
	OccurredAt     time.Time      `json:"occurred_at"`
}

// ConversationRouted emits conversation.routed: routing placed c in d for
// reason (the method, default, sticky or campaign); detail lists what was
// tried.
func ConversationRouted(ctx context.Context, tx outbox.DBTX, c db.Conversation, d db.Department, reason string, detail map[string]any) error {
	return emit(ctx, tx, TypeConversationRouted, about{}, func(q *db.Queries) (any, error) {
		ct, err := q.GetContact(ctx, c.ContactID)
		if err != nil {
			return nil, err
		}
		ref, err := contactRef(ctx, q, ct)
		if err != nil {
			return nil, err
		}
		if detail == nil {
			detail = map[string]any{}
		}
		return ConversationRoutedData{ConversationID: c.ID, Contact: ref, PhoneNumberID: c.PhoneNumberID,
			Department: DepartmentRef{ID: d.ID, Code: d.Code, Name: d.Name}, RoutingReason: reason, Detail: detail,
			OccurredAt: time.Now().UTC()}, nil
	})
}

// TicketRef is a ticket in the ticket.* payloads.
type TicketRef struct {
	ID             uuid.UUID      `json:"id"`
	Number         int64          `json:"number"`
	Subject        string         `json:"subject"`
	Status         string         `json:"status"`
	Priority       string         `json:"priority"`
	Department     *DepartmentRef `json:"department,omitempty"`
	AssigneeID     *uuid.UUID     `json:"assignee_id,omitempty"`
	Contact        ContactRef     `json:"contact"`
	ConversationID *uuid.UUID     `json:"conversation_id,omitempty"`
}

// TicketData is the payload of the ticket.* events. PreviousStatus is set
// for ticket.status_changed; Changed names the fields of ticket.updated.
type TicketData struct {
	Ticket         TicketRef `json:"ticket"`
	PreviousStatus string    `json:"previous_status,omitempty"`
	Changed        []string  `json:"changed,omitempty"`
	OccurredAt     time.Time `json:"occurred_at"`
}

// TicketEvent emits a ticket.* event.
func TicketEvent(ctx context.Context, tx outbox.DBTX, typ string, t db.Ticket, previousStatus string, changed []string) error {
	return emit(ctx, tx, typ, about{}, func(q *db.Queries) (any, error) {
		ct, err := q.GetContact(ctx, t.ContactID)
		if err != nil {
			return nil, err
		}
		ref, err := contactRef(ctx, q, ct)
		if err != nil {
			return nil, err
		}
		out := TicketData{Ticket: TicketRef{ID: t.ID, Number: t.Number, Subject: t.Subject, Status: t.Status, Priority: t.Priority,
			AssigneeID: t.AssigneeID, Contact: ref, ConversationID: t.ConversationID},
			PreviousStatus: previousStatus, Changed: changed, OccurredAt: time.Now().UTC()}
		if t.DepartmentID != nil {
			if d, err := q.GetDepartment(ctx, *t.DepartmentID); err == nil {
				out.Ticket.Department = &DepartmentRef{ID: d.ID, Code: d.Code, Name: d.Name}
			}
		}
		return out, nil
	})
}

// SLAData is the payload of sla.warning and sla.breached.
type SLAData struct {
	ClockID     uuid.UUID      `json:"clock_id"`
	Kind        string         `json:"kind"`
	SubjectKind string         `json:"subject_kind"`
	SubjectID   uuid.UUID      `json:"subject_id"`
	Department  *DepartmentRef `json:"department,omitempty"`
	AssigneeID  *uuid.UUID     `json:"assignee_id,omitempty"`
	DueAt       *time.Time     `json:"due_at"`
	OccurredAt  time.Time      `json:"occurred_at"`
}

// SLAEvent emits sla.warning or sla.breached.
func SLAEvent(ctx context.Context, tx outbox.DBTX, typ string, data SLAData) error {
	return emit(ctx, tx, typ, about{}, func(*db.Queries) (any, error) { return data, nil })
}
