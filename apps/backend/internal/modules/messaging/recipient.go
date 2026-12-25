package messaging

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Why a contact cannot be addressed (campaign skip reasons and preflight
// reasons, next to the consent ones).
const (
	// ReasonAuthenticationNeedsPhone: Meta sends one-time code templates
	// to phone numbers only.
	ReasonAuthenticationNeedsPhone = "authentication_needs_phone"
	// ReasonNoWhatsAppID: the contact has no phone and no user id of the
	// sending number's business portfolio (only a username, or an id
	// another portfolio got: Meta knows it to that portfolio alone).
	ReasonNoWhatsAppID = "no_whatsapp_id"
)

// API error codes of the two.
const (
	CodeTemplateNeedsPhone  = "TEMPLATE_NEEDS_PHONE"
	CodeContactNotReachable = "CONTACT_NOT_REACHABLE"
)

// ReasonContactDeleted means that the contact went to the trash while the message
// waited to be sent.
const ReasonContactDeleted = "contact_deleted"

// NeedsPhone reports whether a template of category (Meta's) can only go
// to a phone number: authentication templates are one-tap, zero-tap or
// copy-code, and Meta refuses all three for a user id (131062).
func NeedsPhone(category string) bool { return strings.EqualFold(category, "AUTHENTICATION") }

// Unaddressable is why a contact cannot get a message, "" when it can:
// hasUserID says whether the sending number can use a user id of it,
// needsPhone whether the message takes a phone number only.
func Unaddressable(hasPhone, hasUserID, needsPhone bool) string {
	switch {
	case hasPhone:
		return ""
	case needsPhone:
		return ReasonAuthenticationNeedsPhone
	case !hasUserID:
		return ReasonNoWhatsAppID
	}
	return ""
}

// unaddressableErr is the API error of an Unaddressable reason.
func unaddressableErr(reason string) *apperr.Error {
	if reason == ReasonAuthenticationNeedsPhone {
		return &apperr.Error{Status: http.StatusUnprocessableEntity, Code: CodeTemplateNeedsPhone,
			Message: "One-time code templates can only be sent to a phone number, and this person hides theirs in WhatsApp. Use another type of template."}
	}
	return &apperr.Error{Status: http.StatusUnprocessableEntity, Code: CodeContactNotReachable,
		Message: "This person hides their phone number and cannot be reached from this WhatsApp number yet. Wait until they write to it, or send from the number they wrote to."}
}

// Address is where a message to a contact goes: To (a phone number, digits
// only) or Recipient (a user id). Never both, and a user id is never put
// in To: Meta accepts that and drops the message.
type Address struct{ To, Recipient string }

// AddressOf finds the address of c for the numbers of account: its phone
// when it has one, else its user id in the account's business portfolio.
// Reason says why there is none.
func AddressOf(ctx context.Context, q *db.Queries, c db.Contact, account uuid.UUID, needsPhone bool) (a Address, reason string, err error) {
	if p := c.Phone(); p != "" {
		return Address{To: strings.TrimPrefix(p, "+")}, "", nil
	}
	if a.Recipient, err = q.ContactSendUserID(ctx, db.ContactSendUserIDParams{ContactID: c.ID, AccountID: account}); err != nil {
		return a, "", err
	}
	if reason = Unaddressable(false, a.Recipient != "", needsPhone); reason != "" {
		return Address{}, reason, nil
	}
	return a, "", nil
}

// CheckAddress refuses a template of category for a contact it cannot be
// sent to (the composer's check, before the parameters are looked at).
func CheckAddress(ctx context.Context, q *db.Queries, c db.Contact, account uuid.UUID, category string) error {
	_, reason, err := AddressOf(ctx, q, c, account, NeedsPhone(category))
	if err != nil || reason == "" {
		return err
	}
	return unaddressableErr(reason)
}

// recipient is the contact a message is queued for: in.ContactID, or the
// contact of the phone number to (created when new).
func (s *Service) recipient(ctx context.Context, tx pgx.Tx, q *db.Queries, in SendInput, to string) (db.Contact, error) {
	if in.ContactID != nil {
		c, err := q.GetContact(ctx, *in.ContactID)
		if errors.Is(err, pgx.ErrNoRows) {
			return c, apperr.Validation("contact_id", "Unknown contact.")
		}
		if err == nil && s.contactGate != nil {
			err = s.contactGate.AllowContact(ctx, tx, c)
		}
		return c, err
	}
	if s.contactGate != nil {
		if err := s.contactGate.AllowNewContact(ctx, tx, to); err != nil {
			return db.Contact{}, err
		}
	}
	// Somebody in the trash is written to again: they are back.
	if _, err := contacts.RestoreByPhone(ctx, q, to); err != nil {
		return db.Contact{}, err
	}
	return q.UpsertContactByPhone(ctx, db.UpsertContactByPhoneParams{PhoneE164: to})
}

// readdress fills the address of a stored message that was queued for a
// contact without a phone: the contact may have got one, or another user
// id, while the message waited.
func (s *Service) readdress(ctx context.Context, m db.Message, account uuid.UUID, wm *whatsapp.Message) (reason string, err error) {
	if wm.To != "" {
		return "", nil
	}
	c, err := s.q.GetContact(ctx, m.ContactID)
	if err != nil {
		return "", err
	}
	// The template was allowed for a user id when it was queued.
	a, reason, err := AddressOf(ctx, s.q, c, account, false)
	wm.To, wm.Recipient = a.To, a.Recipient
	return reason, err
}
