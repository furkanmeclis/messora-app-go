package partners

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
)

// Reply attribution (docs/PARTNERS.md "Replies"; the owner's rule):
//
//   - a reply that quotes (or reacts to) a send belongs to that send's
//     sub-customer: "quoted";
//   - otherwise to the sub-customer whose send reached the recipient last
//     from the same number: "last_sent";
//   - nobody messaged the recipient from it: no customer, "none".
//
// other_customers lists the other sub-customers that messaged the
// recipient from the number in the last 30 days, the latest first.

// Attributions.
const (
	AttrQuoted   = "quoted"
	AttrLastSent = "last_sent"
	AttrNone     = "none"
)

// OtherWindow is how far back other_customers looks.
const OtherWindow = 30 * 24 * time.Hour

// Attribution is the owner of a reply and the others that messaged the
// recipient.
type Attribution struct {
	Kind     string
	Customer *uuid.UUID
	// Message is the send the reply belongs to (quoted: the quoted one,
	// last_sent: the last one).
	Message *uuid.UUID
	Others  []uuid.UUID
}

// Attribute applies the rule: quoted is the quoted send's customer and
// message (nil when the reply quotes none of them), last the newest send to
// the recipient (nil: none), recent the customers that messaged the
// recipient in the window, the latest first.
func Attribute(quoted, last *db.PartnerMessage, recent []uuid.UUID) Attribution {
	var a Attribution
	switch {
	case quoted != nil:
		a = Attribution{Kind: AttrQuoted, Customer: &quoted.CustomerID, Message: &quoted.MessageID}
	case last != nil:
		a = Attribution{Kind: AttrLastSent, Customer: &last.CustomerID, Message: &last.MessageID}
	default:
		a = Attribution{Kind: AttrNone}
	}
	a.Others = []uuid.UUID{}
	for _, c := range recent {
		if a.Customer == nil || c != *a.Customer {
			a.Others = append(a.Others, c)
		}
	}
	return a
}

// attribute reads what the rule needs for a reply.
func (s *Service) attribute(ctx context.Context, q *db.Queries, in messaging.PartnerInbound) (Attribution, error) {
	var quoted *db.PartnerMessage
	target := in.ReactionTo
	if target == "" && in.Message.ReplyToWamid != nil {
		target = *in.Message.ReplyToWamid
	}
	if target != "" {
		pm, err := q.GetPartnerMessageByWAMID(ctx, target)
		switch {
		case err == nil && pm.PhoneNumberID == in.Number.ID && pm.ContactID == in.Contact.ID:
			quoted = &pm
		case err != nil && !noRows(err):
			return Attribution{}, err
		}
	}
	var last *db.PartnerMessage
	pm, err := q.LastPartnerMessageTo(ctx, db.LastPartnerMessageToParams{ContactID: in.Contact.ID, PhoneNumberID: in.Number.ID})
	switch {
	case err == nil:
		last = &pm
	case !noRows(err):
		return Attribution{}, err
	}
	recent, err := q.RecentPartnerCustomersTo(ctx, db.RecentPartnerCustomersToParams{ContactID: in.Contact.ID, PhoneNumberID: in.Number.ID,
		Since: s.now().Add(-OtherWindow)})
	if err != nil {
		return Attribution{}, err
	}
	return Attribute(quoted, last, recent), nil
}

func (s *Service) refs(ctx context.Context, q *db.Queries, ids []uuid.UUID) (map[uuid.UUID]CustomerRef, error) {
	out := map[uuid.UUID]CustomerRef{}
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.ListPartnerCustomersByID(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, c := range rows {
		out[c.ID] = refOf(c)
	}
	return out, nil
}

// OnInbound is messaging's partner Inbound hook, in the webhook's
// transaction: a stop word sent to a number in notification mode, or to a
// recipient a sub-customer messaged, records a global opt-out
// (recipient.opted_out); every reply goes to reply.received with its
// attribution.
func (s *Service) OnInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, in messaging.PartnerInbound) error {
	var attr *Attribution
	get := func() (Attribution, error) {
		if attr != nil {
			return *attr, nil
		}
		a, err := s.attribute(ctx, q, in)
		if err != nil {
			return a, err
		}
		attr = &a
		return a, nil
	}
	if in.Keyword == consent.KindStop {
		a, err := get()
		if err != nil {
			return err
		}
		if in.Number.NotificationOnly || a.Kind != AttrNone {
			if err := s.keywordOptOut(ctx, tx, q, in, a); err != nil {
				return err
			}
		}
	}
	// reply.received is for numbers in notification mode only (the
	// owner's rule): a reply to any other number belongs to the inbox, and
	// the workspace's own message.received carries it.
	if !in.Number.NotificationOnly {
		return nil
	}
	return webhooks.Emit(ctx, tx, webhooks.TypeReplyReceived, func(*db.Queries) (any, error) {
		a, err := get()
		if err != nil {
			return nil, err
		}
		ids := append([]uuid.UUID{}, a.Others...)
		if a.Customer != nil {
			ids = append(ids, *a.Customer)
		}
		refs, err := s.refs(ctx, q, ids)
		if err != nil {
			return nil, err
		}
		wa, err := waOf(ctx, q, in.Contact.ID)
		if err != nil {
			return nil, err
		}
		m := in.Message
		d := ReplyData{Attribution: a.Kind, InReplyTo: a.Message, OtherCustomers: []CustomerRef{}, MessageID: m.ID, Wamid: m.Wamid,
			PhoneNumberID: m.PhoneNumberID, From: in.Contact.Phone(), FromUserID: wa.WaUserID, FromUsername: wa.WaUsername, ProfileName: in.Contact.ProfileName, MessageType: m.Type,
			Text: m.Body, ReplyToWamid: m.ReplyToWamid, ReceivedAt: m.OccurredAt.UTC()}
		if a.Kind != AttrQuoted {
			d.InReplyTo = nil
		}
		if a.Customer != nil {
			if r, ok := refs[*a.Customer]; ok {
				d.Customer = &r
			}
		}
		for _, id := range a.Others {
			if r, ok := refs[id]; ok {
				d.OtherCustomers = append(d.OtherCustomers, r)
			}
		}
		if in.ReactionTo != "" {
			d.ReactionTo = &in.ReactionTo
		}
		if md := in.Media; md != nil {
			d.Media = &ReplyMedia{FileID: in.MediaFileID, MimeType: md.MimeType, Filename: md.Filename, SHA256: md.SHA256, Caption: md.Caption}
		}
		return d, nil
	})
}

// keywordOptOut records a stop word as a global opt-out (the recipient
// stops the number, whoever wrote last) and tells the provider, naming
// the sub-customer the stop word answered.
func (s *Service) keywordOptOut(ctx context.Context, tx pgx.Tx, q *db.Queries, in messaging.PartnerInbound, a Attribution) error {
	reason := "Keyword: " + in.Message.Body
	if r := []rune(reason); len(r) > 200 {
		reason = string(r[:200])
	}
	if in.Contact.Phone() == "" {
		return s.contactOptOut(ctx, tx, q, in, a, reason)
	}
	o, err := q.InsertPartnerOptOut(ctx, db.InsertPartnerOptOutParams{PhoneE164: in.Contact.Phone(), Source: OptOutKeyword, Reason: reason,
		ActorType: systemActor.kind})
	if noRows(err) {
		return nil // already out
	}
	if err != nil {
		return err
	}
	return s.tellOptedOut(ctx, tx, q, in, a, o)
}

// contactOptOut is keywordOptOut for a recipient without a phone number:
// the opt-out is the contact's, and holds for the phone it may get later.
func (s *Service) contactOptOut(ctx context.Context, tx pgx.Tx, q *db.Queries, in messaging.PartnerInbound, a Attribution, reason string) error {
	o, err := q.InsertPartnerContactOptOut(ctx, db.InsertPartnerContactOptOutParams{ContactID: in.Contact.ID, Reason: reason})
	if noRows(err) {
		return nil // already out
	}
	if err != nil {
		return err
	}
	return s.tellOptedOut(ctx, tx, q, in, a, db.PartnerOptOut{ID: o.ID, Source: OptOutKeyword, Reason: o.Reason, CreatedAt: o.CreatedAt})
}

func (s *Service) tellOptedOut(ctx context.Context, tx pgx.Tx, q *db.Queries, in messaging.PartnerInbound, a Attribution, o db.PartnerOptOut) error {
	var who *CustomerRef
	if a.Customer != nil {
		refs, err := s.refs(ctx, q, []uuid.UUID{*a.Customer})
		if err != nil {
			return err
		}
		if r, ok := refs[*a.Customer]; ok {
			who = &r
		}
	}
	wa, err := waOf(ctx, q, in.Contact.ID)
	if err != nil {
		return err
	}
	return emitOptedOut(ctx, tx, o, wa, who, a.Kind)
}
