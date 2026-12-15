package partners

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
)

// The Partner API's webhook events (docs/PARTNERS.md "Webhook events").
// Every payload carries the sub-customer as customer {id, external_id,
// display_name}; it is null only when nobody can be named (a reply from a
// recipient no sub-customer messaged, a global opt-out without one).

// CustomerRef names a sub-customer in payloads.
type CustomerRef struct {
	ID          uuid.UUID `json:"id"`
	ExternalID  string    `json:"external_id"`
	DisplayName string    `json:"display_name"`
}

func refOf(c db.PartnerCustomer) CustomerRef {
	return CustomerRef{ID: c.ID, ExternalID: c.ExternalID, DisplayName: c.DisplayName}
}

func refToAPI(c db.PartnerCustomer) api.PartnerCustomerRef {
	return api.PartnerCustomerRef{Id: c.ID, ExternalId: c.ExternalID, DisplayName: c.DisplayName}
}

// BalanceData is a balance in payloads.
type BalanceData struct {
	Available        int64      `json:"available"`
	Reserved         int64      `json:"reserved"`
	NextExpiry       *time.Time `json:"next_expiry"`
	NextExpiryAmount int64      `json:"next_expiry_amount"`
}

func balanceData(b Balance) BalanceData {
	return BalanceData(b)
}

// CreditLowData is the payload of credit.low.
type CreditLowData struct {
	Customer  CustomerRef `json:"customer"`
	Threshold int64       `json:"threshold"`
	Balance   BalanceData `json:"balance"`
}

// CreditExpiredData is the payload of credit.expired.
type CreditExpiredData struct {
	Customer CustomerRef `json:"customer"`
	Expired  int64       `json:"expired"`
	Balance  BalanceData `json:"balance"`
}

// OptedOutData is the payload of recipient.opted_out.
type OptedOutData struct {
	Customer *CustomerRef `json:"customer"`
	// Phone is empty for a stop word from someone WhatsApp shows without
	// their number; WaUserID and WaUsername name them then.
	Phone      string `json:"phone"`
	WaUserID   string `json:"wa_user_id"`
	WaUsername string `json:"wa_username"`
	// Scope is global (every sub-customer) or customer (the one named).
	Scope      string    `json:"scope"`
	Source     string    `json:"source"`
	Reason     string    `json:"reason"`
	OptedOutAt time.Time `json:"opted_out_at"`
	// Attribution says how a keyword opt-out's customer was found (see
	// reply.received); empty for the API.
	Attribution string `json:"attribution,omitempty"`
}

// ReplyMedia describes the media of a reply.
type ReplyMedia struct {
	// FileID is the stored file (GET /media/{id} once downloaded).
	FileID   *uuid.UUID `json:"file_id"`
	MimeType string     `json:"mime_type"`
	Filename string     `json:"filename,omitempty"`
	SHA256   string     `json:"sha256,omitempty"`
	Caption  string     `json:"caption,omitempty"`
}

// ReplyData is the payload of reply.received.
type ReplyData struct {
	Customer       *CustomerRef  `json:"customer"`
	Attribution    string        `json:"attribution"`
	InReplyTo      *uuid.UUID    `json:"in_reply_to"`
	OtherCustomers []CustomerRef `json:"other_customers"`
	MessageID      uuid.UUID     `json:"message_id"`
	Wamid          *string       `json:"wamid"`
	PhoneNumberID  uuid.UUID     `json:"phone_number_id"`
	// From is empty for someone WhatsApp shows without their number.
	From         string      `json:"from"`
	FromUserID   string      `json:"from_user_id"`
	FromUsername string      `json:"from_username"`
	ProfileName  string      `json:"profile_name"`
	MessageType  string      `json:"message_type"`
	Text         string      `json:"text"`
	Media        *ReplyMedia `json:"media"`
	ReplyToWamid *string     `json:"reply_to_wamid"`
	ReactionTo   *string     `json:"reaction_to,omitempty"`
	ReceivedAt   time.Time   `json:"received_at"`
}

// StateUnknown is the event state of a send whose outcome stayed unknown
// for UnsettledAfter: its credits were released (message.unknown).
const StateUnknown = "unknown"

// messageEvent is the event type of a reported state.
func messageEvent(state string) string {
	switch state {
	case "sent":
		return webhooks.TypePartnerMessageSent
	case "delivered":
		return webhooks.TypePartnerMessageDelivered
	case "read":
		return webhooks.TypePartnerMessageRead
	case "failed":
		return webhooks.TypePartnerMessageFailed
	case StateUnknown:
		return webhooks.TypePartnerMessageUnknown
	}
	return ""
}

// emitMessage emits the event of a reported state with the send (the
// object GET /partner/messages/{id} returns).
func emitMessage(ctx context.Context, tx pgx.Tx, m db.Message, pm db.PartnerMessage, state string) error {
	typ := messageEvent(state)
	if typ == "" {
		return nil
	}
	return webhooks.Emit(ctx, tx, typ, func(q *db.Queries) (any, error) {
		c, err := q.GetPartnerCustomer(ctx, pm.CustomerID)
		if err != nil {
			return nil, err
		}
		return messageToAPI(m, pm, c), nil
	})
}
