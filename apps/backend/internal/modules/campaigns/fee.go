package campaigns

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/metacost"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/phonecountry"
)

// Fee statuses, and why a fee is unknown.
const (
	FeeCharged = "charged"
	FeeFree    = "free"
	FeeUnknown = "unknown"

	FeeNoCountry  = "no_country"
	FeeNoCurrency = "no_currency"
	FeeNoRate     = "no_rate"
)

// Fee is what Meta would charge for one template message now.
type Fee struct {
	Status     string
	Category   string
	Currency   string
	Amount     string // "" when unknown
	Country    string
	WindowOpen bool
	Reason     string // of an unknown fee
}

// FeeInput names the template, its sender (nil: the default number) and
// the one recipient.
type FeeInput struct {
	PhoneNumberID *uuid.UUID
	Name          string
	Language      string
	ContactID     *uuid.UUID
	To            string
}

// TemplateFee estimates the fee of one template message with a campaign
// forecast's calculation (estimateCost).
func (s *Service) TemplateFee(ctx context.Context, in FeeInput) (Fee, error) {
	if (in.ContactID == nil) == (in.To == "") {
		return Fee{}, apperr.Validation("to", "Name the recipient with either to (a phone number) or contact_id.")
	}
	pn, err := s.sender(ctx, in.PhoneNumberID)
	if err != nil {
		return Fee{}, err
	}
	t, err := s.q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: in.Name, Language: in.Language})
	if errors.Is(err, pgx.ErrNoRows) {
		return Fee{}, apperr.Validation("template_name", "The template does not exist on the sender's account; sync templates first.")
	}
	if err != nil {
		return Fee{}, err
	}
	var contact db.Contact
	var phone string
	if in.ContactID != nil {
		contact, err = s.q.GetContact(ctx, *in.ContactID)
		if errors.Is(err, pgx.ErrNoRows) {
			return Fee{}, apperr.NotFound("Contact not found.")
		}
		phone = contact.Phone()
	} else {
		if phone, err = s.testNumber(ctx, in.To); err != nil {
			return Fee{}, err
		}
		contact, err = s.q.GetContactByPhone(ctx, phone)
		if errors.Is(err, pgx.ErrNoRows) {
			err = nil // nobody wrote from it: no open window
		}
	}
	if err != nil {
		return Fee{}, err
	}
	open := false
	if contact.ID != uuid.Nil {
		c, err := s.q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: contact.ID, PhoneNumberID: pn.ID})
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return Fee{}, err
		}
		open = err == nil && messaging.WindowOpen(c.LastInboundAt, time.Now())
	}
	card, currency, err := s.rateCard(ctx, pn)
	if err != nil {
		return Fee{}, err
	}
	return feeOf(card, currency, metacost.TemplateCategory(t.Category), phonecountry.Of(phone), open, time.Now().UTC()), nil
}

// feeOf reads one message's fee off the forecast's cost.
func feeOf(card metacost.Card, currency, category, country string, open bool, at time.Time) Fee {
	c := estimateCost(card, []costGroup{{Country: country, WindowOpen: open, N: 1}}, category, at)
	// Without the account's currency the forecast takes the first rate of any
	// currency: too much of a guess for one message.
	f := Fee{Category: category, Currency: currency, Country: country, WindowOpen: open}
	switch {
	case c.Free > 0:
		f.Status, f.Amount = FeeFree, "0"
	case c.Priced > 0 && currency != "":
		f.Status, f.Amount = FeeCharged, trimZeros(c.Amount)
	default:
		f.Status, f.Reason = FeeUnknown, FeeNoRate
		if country == "" {
			f.Reason = FeeNoCountry
		} else if currency == "" {
			f.Reason = FeeNoCurrency
		}
	}
	return f
}

// trimZeros writes a decimal without zeros at its end ("0.015000").
func trimZeros(d string) string {
	if strings.Contains(d, ".") {
		d = strings.TrimSuffix(strings.TrimRight(d, "0"), ".")
	}
	return d
}

// rateCard is the rate card in the billing currency of the number's
// account ("" when Meta has not told it).
func (s *Service) rateCard(ctx context.Context, pn db.PhoneNumber) (metacost.Card, string, error) {
	acc, err := s.q.GetWhatsAppAccount(ctx, pn.AccountID)
	if err != nil {
		return metacost.Card{}, "", err
	}
	currency := deref(acc.Currency)
	card, err := metacost.LoadCard(ctx, s.q, currency)
	return card, currency, err
}

// sender is the number asked for, else the default one.
func (s *Service) sender(ctx context.Context, id *uuid.UUID) (db.PhoneNumber, error) {
	if id == nil {
		pn, err := s.q.GetDefaultPhoneNumber(ctx)
		if errors.Is(err, pgx.ErrNoRows) {
			return pn, apperr.Conflict("NO_PHONE_NUMBER", "Connect a WhatsApp account before creating campaigns.")
		}
		return pn, err
	}
	pn, err := s.q.GetPhoneNumber(ctx, *id)
	if errors.Is(err, pgx.ErrNoRows) {
		return pn, apperr.Validation("phone_number_id", "Unknown phone number.")
	}
	return pn, err
}
