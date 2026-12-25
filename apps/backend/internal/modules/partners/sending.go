package partners

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Sending (docs/PARTNERS.md "Sending"): POST /partner/messages checks,
// reserves and queues a template in one transaction; the message's later
// states settle the reservation exactly once (OnMessageState).

// Error codes of sending.
const (
	CodeOptedOut   = "RECIPIENT_OPTED_OUT"
	CodeDailyLimit = "PARTNER_DAILY_LIMIT"
)

// Settlements of a send's credits.
const (
	SettleReserved = "reserved"
	SettleConsumed = "consumed"
	SettleReleased = "released"
	SettleFree     = "free"
)

// errOptedOut refuses a recipient that opted out.
func errOptedOut() *apperr.Error {
	return &apperr.Error{Status: http.StatusUnprocessableEntity, Code: CodeOptedOut, Field: "to",
		Message: "The recipient opted out of this customer's messages"}
}

// errDailyLimit refuses a send over the customer's daily limit until the
// day ends.
func errDailyLimit(limit int64, resets time.Time, now time.Time) *apperr.Error {
	e := apperr.RateLimited(CodeDailyLimit, "The customer reached its daily limit of "+strconv.FormatInt(limit, 10)+" messages",
		max(resets.Sub(now), time.Second))
	e.Details = []apperr.Detail{{Field: "daily_limit", Code: "limit", Message: strconv.FormatInt(limit, 10)},
		{Field: "resets_at", Code: "time", Message: resets.UTC().Format(time.RFC3339)}}
	return e
}

// dayStart returns the start of now's day in the workspace's time zone and
// the start of the next one.
func (s *Service) dayStart(ctx context.Context, now time.Time) (time.Time, time.Time) {
	loc := time.UTC
	if s.o.Timezone != nil {
		if l, err := time.LoadLocation(s.o.Timezone(ctx)); err == nil {
			loc = l
		}
	}
	t := now.In(loc)
	start := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, loc)
	return start, start.AddDate(0, 0, 1)
}

// requestHash identifies a send request (the idempotency check).
func requestHash(in api.PartnerMessageCreate) []byte {
	b, _ := json.Marshal(in)
	h := sha256.Sum256(b)
	return h[:]
}

func validKey(key string) (string, error) {
	key = strings.TrimSpace(key)
	if len(key) < 8 || len(key) > 200 {
		return "", apperr.Validation("Idempotency-Key", "Send an Idempotency-Key header of 8–200 characters")
	}
	return key, nil
}

// customerByRef reads the customer a request names (exactly one of id and
// external id).
func customerByRef(ctx context.Context, q *db.Queries, id *uuid.UUID, ext *string) (db.PartnerCustomer, error) {
	switch {
	case id != nil && ext != nil:
		return db.PartnerCustomer{}, apperr.Validation("customer_id", "Give customer_id or external_id, not both")
	case id != nil:
		c, err := q.GetPartnerCustomer(ctx, *id)
		if noRows(err) {
			return c, errCustomerNotFound
		}
		return c, err
	case ext != nil:
		c, err := q.GetPartnerCustomerByExternalID(ctx, strings.TrimSpace(*ext))
		if noRows(err) {
			return c, errCustomerNotFound
		}
		return c, err
	}
	return db.PartnerCustomer{}, apperr.Validation("customer_id", "Give customer_id or external_id")
}

// sendingNumber is the number a send goes from: the one asked for, else
// the provider's only number in notification mode, else the default.
func (s *Service) sendingNumber(ctx context.Context, q *db.Queries, id *uuid.UUID) (db.PhoneNumber, error) {
	if id != nil {
		pn, err := q.GetPhoneNumber(ctx, *id)
		if noRows(err) {
			return pn, apperr.Validation("phone_number_id", "Unknown phone number")
		}
		return pn, err
	}
	only, err := q.ListNotificationNumbers(ctx)
	if err != nil {
		return db.PhoneNumber{}, err
	}
	if len(only) == 1 {
		return only[0], nil
	}
	pn, err := q.GetDefaultPhoneNumber(ctx)
	if noRows(err) {
		return pn, apperr.Conflict("NO_PHONE_NUMBER", "Connect a WhatsApp account before sending messages.")
	}
	return pn, err
}

// Send checks, reserves and queues a send for a sub-customer
// (created false: the send made earlier with this Idempotency-Key).
func (s *Service) Send(ctx context.Context, in api.PartnerMessageCreate, key string) (api.PartnerMessage, bool, error) {
	var out api.PartnerMessage
	key, err := validKey(key)
	if err != nil {
		return out, false, err
	}
	to, ok := messaging.NormalizePhone(in.To)
	if !ok {
		return out, false, apperr.Validation("to", "The recipient is a phone number in international format, e.g. +905551112233")
	}
	if !templateName.MatchString(in.Template.Name) || !languageCode.MatchString(in.Template.Language) {
		return out, false, apperr.Validation("template", "Give the template's name and language")
	}
	if s.o.Messaging == nil {
		return out, false, errors.New("partners: no messaging service")
	}
	hash := requestHash(in)
	created := false
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := customerByRef(ctx, q, in.CustomerId, in.ExternalId)
		if err != nil {
			return err
		}
		// The customer's row first (the ledger's lock order): sends of one
		// customer, and a retry racing its first attempt, run one after
		// the other.
		if c, err = q.LockPartnerCustomer(ctx, c.ID); err != nil {
			return err
		}
		if prev, err := q.GetPartnerMessageByKey(ctx, key); err == nil {
			out, err = s.replay(ctx, q, prev, hash)
			return err
		} else if !noRows(err) {
			return err
		}
		// 1. The customer is active.
		if c.Status != CustomerActive {
			return apperr.Conflict(CodeSuspended, "The customer is suspended")
		}
		// 2. The recipient has not opted out.
		if out, err := q.PartnerOptedOut(ctx, db.PartnerOptedOutParams{PhoneE164: to, CustomerID: c.ID}); err != nil {
			return err
		} else if out {
			return errOptedOut()
		}
		// 3. The template is approved on the sending number's account.
		pn, err := s.sendingNumber(ctx, q, in.PhoneNumberId)
		if err != nil {
			return err
		}
		// Before any credit is taken.
		if err := channels.CheckConnected(ctx, q, pn.AccountID); err != nil {
			return err
		}
		t, err := q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: in.Template.Name, Language: in.Template.Language})
		if noRows(err) {
			return apperr.Validation("template.name", "No template with this name and language on the sending number's account")
		}
		if err != nil {
			return err
		}
		if t.Status != "APPROVED" {
			return apperr.Validation("template.name", "The template is "+t.Status+"; only approved templates can be sent")
		}
		mapped := ""
		if set, err := q.GetPartnerTemplateSetting(ctx, t.Name); err == nil {
			mapped = set.CompanyNameVariable
		} else if !noRows(err) {
			return err
		}
		tpl, err := Compose(t, mapped, variablesOf(in), headerMediaOf(in), c.DisplayName)
		if err != nil {
			return err
		}
		// 4. What it costs.
		cost, err := s.TemplateCost(ctx, q, t.Name, t.Language)
		if err != nil {
			return err
		}
		// The daily limit.
		if c.DailyLimit != nil {
			now := s.now()
			start, next := s.dayStart(ctx, now)
			n, err := q.CountPartnerSendsSince(ctx, db.CountPartnerSendsSinceParams{CustomerID: c.ID, Since: start})
			if err != nil {
				return err
			}
			if n >= *c.DailyLimit {
				return errDailyLimit(*c.DailyLimit, next, now)
			}
		}
		// 5. The reservation, then 6. the message, in this transaction.
		id := uuid.Must(uuid.NewV7())
		var reservation *uuid.UUID
		settlement := SettleFree
		unlimited := c.UnlimitedCredits && cost > 0
		switch {
		case unlimited: // counted like any send, nothing held in the ledger
			settlement = SettleReserved
		case cost > 0:
			r, err := s.Reserve(ctx, tx, c.ID, cost, "message:"+id.String())
			if err != nil {
				return err
			}
			reservation, settlement = &r.ID, SettleReserved
		}
		p := principal.From(ctx)
		send := messaging.SendInput{ID: &id, PhoneNumberID: &pn.ID, To: to, Type: "template", Template: &tpl, Source: messaging.SourcePartner,
			IncludeUnknownConsent: in.IncludeUnknownConsent != nil && *in.IncludeUnknownConsent}
		if p != nil {
			send.CreatedBy = &p.ID
			send.SentBy = "user"
			if p.Kind == principal.KindAPIKey {
				send.SentBy = "api_key"
			}
		}
		m, err := s.o.Messaging.QueueTx(ctx, tx, send)
		if err != nil {
			return err
		}
		pm, err := q.InsertPartnerMessage(ctx, db.InsertPartnerMessageParams{MessageID: m.ID, CustomerID: c.ID, ReservationID: reservation,
			Credits: cost, Settlement: settlement, IdempotencyKey: key, RequestHash: hash, ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID,
			Recipient: to, TemplateName: t.Name, Language: t.Language, Unlimited: unlimited})
		if err != nil {
			return err
		}
		out, created = messageToAPI(m, pm, c), true
		return nil
	})
	var pe *pgconn.PgError
	if errors.As(err, &pe) && pe.Code == "23505" && pe.ConstraintName == "partner_messages_idempotency_key" {
		// A request with the same key for another customer won the race:
		// answer as a retry.
		created = false
		err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
			prev, err := q.GetPartnerMessageByKey(ctx, key)
			if err != nil {
				return err
			}
			out, err = s.replay(ctx, q, prev, hash)
			return err
		})
	}
	return out, created, err
}

// replay answers a send repeated with its Idempotency-Key.
func (s *Service) replay(ctx context.Context, q *db.Queries, pm db.PartnerMessage, hash []byte) (api.PartnerMessage, error) {
	if !bytes.Equal(pm.RequestHash, hash) {
		return api.PartnerMessage{}, apperr.Conflict("IDEMPOTENCY_KEY_REUSED", "This Idempotency-Key was used for a different send")
	}
	return s.messageOf(ctx, q, pm)
}

func (s *Service) messageOf(ctx context.Context, q *db.Queries, pm db.PartnerMessage) (api.PartnerMessage, error) {
	m, err := q.GetMessage(ctx, pm.MessageID)
	if err != nil {
		return api.PartnerMessage{}, err
	}
	c, err := q.GetPartnerCustomer(ctx, pm.CustomerID)
	if err != nil {
		return api.PartnerMessage{}, err
	}
	return messageToAPI(m, pm, c), nil
}

// Message returns a send.
func (s *Service) Message(ctx context.Context, id uuid.UUID) (api.PartnerMessage, error) {
	pm, err := s.q.GetPartnerMessage(ctx, id)
	if noRows(err) {
		return api.PartnerMessage{}, apperr.NotFound("Message not found")
	}
	if err != nil {
		return api.PartnerMessage{}, err
	}
	return s.messageOf(ctx, s.q, pm)
}

func variablesOf(in api.PartnerMessageCreate) Variables {
	var v Variables
	if in.Variables != nil {
		v.Header, v.Body, v.Buttons = deref(in.Variables.Header), deref(in.Variables.Body), deref(in.Variables.Buttons)
	}
	return v
}

func headerMediaOf(in api.PartnerMessageCreate) *HeaderMedia {
	if in.HeaderMedia == nil {
		return nil
	}
	return &HeaderMedia{Link: in.HeaderMedia.Link, Filename: deref(in.HeaderMedia.Filename)}
}

// metaSent reports whether Meta reported the send as sent (a message's own
// state is "sent" as soon as Meta takes the request).
func metaSent(status string, events []string) bool {
	return status == "delivered" || status == "read" || slices.Contains(events, "sent") ||
		slices.Contains(events, "delivered") || slices.Contains(events, "read")
}

// apiStatus maps a message's state to the Partner API's: "sent" is Meta's
// report, which charges the credits; before it, a send Meta took is
// "accepted".
func apiStatus(status string, events []string) api.PartnerMessageStatus {
	switch status {
	case "sent":
		if !metaSent(status, events) {
			return api.PartnerMessageStatusAccepted
		}
		return api.PartnerMessageStatusSent
	case "accepted", "delivered", "read", "unknown":
		return api.PartnerMessageStatus(status)
	case "failed", "skipped", "cancelled":
		return api.PartnerMessageStatusFailed
	}
	return api.PartnerMessageStatusQueued
}

func messageToAPI(m db.Message, pm db.PartnerMessage, c db.PartnerCustomer) api.PartnerMessage {
	out := api.PartnerMessage{Id: m.ID, Customer: refToAPI(c), To: pm.Recipient, PhoneNumberId: m.PhoneNumberID, Status: apiStatus(m.Status, pm.Events),
		Wamid: m.Wamid, CreatedAt: m.CreatedAt, DeliveredAt: m.DeliveredAt, ReadAt: m.ReadAt, FailedAt: m.FailedAt}
	if metaSent(m.Status, pm.Events) {
		out.SentAt = m.SentAt
	}
	out.Template.Name, out.Template.Language = pm.TemplateName, pm.Language
	out.Credits.Amount, out.Credits.State = pm.Credits, api.PartnerMessageCreditState(pm.Settlement)
	out.Credits.Unlimited = pm.Unlimited
	if m.ErrorCode != nil || m.ErrorTitle != nil {
		out.Error = &struct {
			Code  *string `json:"code"`
			Title *string `json:"title"`
		}{Code: m.ErrorCode, Title: m.ErrorTitle}
	}
	return out
}

// settlementOf is how a reported state settles a reservation ("": it
// does not). Meta accepting the request is not a report: a send settles
// when Meta reports it sent, delivered or read (consumed) or failed
// (released).
func settlementOf(state string) string {
	switch state {
	case "sent", "delivered", "read":
		return SettleConsumed
	case "failed":
		return SettleReleased
	}
	return ""
}

// failedStatus reports whether a message's status is a final failure.
func failedStatus(status string) bool {
	return status == "failed" || status == "skipped" || status == "cancelled"
}

// reportedState is the state a hook call reports: Meta's report, or a
// failure of the send attempt ("" when the attempt decided nothing).
func reportedState(report, status string) string {
	switch {
	case report == "played":
		return "read"
	case report != "":
		if report == "failed" && !failedStatus(status) {
			return "" // a failure after delivery changes nothing
		}
		return report
	case failedStatus(status):
		return "failed"
	}
	return ""
}

// OnMessageState is messaging's partner State hook, in the transaction
// that records the change. The first report that decides the outcome
// settles the reservation: sent, delivered or read consume it, a failure
// (Meta's, or of the send attempt) releases it. SettlePartnerMessage
// changes the send's row only while it is reserved, under the row's lock,
// so a retried or concurrent webhook finds it settled and nothing is
// charged or refunded twice. Each state reaches the webhooks once
// (MarkPartnerMessageEvent).
func (s *Service) OnMessageState(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, report string) error {
	state := reportedState(report, m.Status)
	if state == "" {
		return nil
	}
	pm, err := q.GetPartnerMessage(ctx, m.ID)
	if noRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if to := settlementOf(state); to != "" && pm.Settlement == SettleReserved {
		_, err := q.SettlePartnerMessage(ctx, db.SettlePartnerMessageParams{MessageID: m.ID, Settlement: to})
		switch {
		case noRows(err):
			// Settled meanwhile by another transaction.
		case err != nil:
			return err
		case pm.ReservationID == nil:
			// Unlimited credits: counted, nothing in the ledger.
		default:
			if to == SettleConsumed {
				err = s.Consume(ctx, tx, *pm.ReservationID)
			} else {
				err = s.Release(ctx, tx, *pm.ReservationID)
			}
			if ae, ok := apperr.As(err); ok && ae.Code == CodeSettled {
				err = nil // the ledger has it settled already: nothing to do
			}
			if err != nil {
				return err
			}
		}
	}
	marked, err := q.MarkPartnerMessageEvent(ctx, db.MarkPartnerMessageEventParams{MessageID: m.ID, Event: state})
	if noRows(err) {
		return nil // the provider was told already
	}
	if err != nil {
		return err
	}
	if state == "failed" {
		if err := s.warnFailed(ctx, tx, q); err != nil {
			return err
		}
	}
	return emitMessage(ctx, tx, m, marked, state)
}
