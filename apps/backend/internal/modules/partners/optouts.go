package partners

import (
	"context"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Opt-outs (docs/PARTNERS.md "Opt-outs"): a recipient the provider may no
// longer message, from every sub-customer (global) or from one. Sends
// check both (422 RECIPIENT_OPTED_OUT).

// Opt-out sources.
const (
	OptOutAPI     = "api"
	OptOutKeyword = "keyword"
)

// Opt-out scopes in payloads.
const (
	ScopeGlobal   = "global"
	ScopeCustomer = "customer"
)

func phoneOf(field, v string) (string, error) {
	p, ok := messaging.NormalizePhone(v)
	if !ok {
		return "", apperr.Validation(field, "A phone number in international format, e.g. +905551112233")
	}
	return p, nil
}

// waOf are a contact's WhatsApp user id and username, ” when none.
func waOf(ctx context.Context, q *db.Queries, contact uuid.UUID) (db.ContactWhatsAppIDsRow, error) {
	rows, err := q.ContactWhatsAppIDs(ctx, []uuid.UUID{contact})
	if err != nil || len(rows) == 0 {
		return db.ContactWhatsAppIDsRow{}, err
	}
	return rows[0], nil
}

// emitOptedOut tells the provider; wa names the recipient of a keyword
// opt-out next to their phone, or instead of it.
func emitOptedOut(ctx context.Context, tx pgx.Tx, o db.PartnerOptOut, wa db.ContactWhatsAppIDsRow, who *CustomerRef, attribution string) error {
	return webhooks.Emit(ctx, tx, webhooks.TypeRecipientOptedOut, func(*db.Queries) (any, error) {
		scope := ScopeGlobal
		if o.CustomerID != nil {
			scope = ScopeCustomer
		}
		return OptedOutData{Customer: who, Phone: o.PhoneE164, WaUserID: wa.WaUserID, WaUsername: wa.WaUsername, Scope: scope, Source: o.Source, Reason: o.Reason,
			OptedOutAt: o.CreatedAt.UTC(), Attribution: attribution}, nil
	})
}

func optOutToAPI(o db.ListPartnerOptOutsRow, refs map[uuid.UUID]db.PartnerCustomer) api.PartnerOptOut {
	out := api.PartnerOptOut{Id: o.ID, Phone: o.PhoneE164, WaUserId: &o.WaUserID, WaUsername: &o.WaUsername, Source: api.PartnerOptOutSource(o.Source), Reason: o.Reason, CreatedAt: o.CreatedAt}
	if o.CustomerID != nil {
		if c, ok := refs[*o.CustomerID]; ok {
			r := refToAPI(c)
			out.Customer = &r
		}
	}
	return out
}

func customersOf(ctx context.Context, q *db.Queries, rows []db.ListPartnerOptOutsRow) (map[uuid.UUID]db.PartnerCustomer, error) {
	var ids []uuid.UUID
	for _, o := range rows {
		if o.CustomerID != nil {
			ids = append(ids, *o.CustomerID)
		}
	}
	out := map[uuid.UUID]db.PartnerCustomer{}
	if len(ids) == 0 {
		return out, nil
	}
	cs, err := q.ListPartnerCustomersByID(ctx, ids)
	for _, c := range cs {
		out[c.ID] = c
	}
	return out, err
}

// CreateOptOut records an opt-out (created false: it existed already).
func (s *Service) CreateOptOut(ctx context.Context, in api.PartnerOptOutCreate) (api.PartnerOptOut, bool, error) {
	var out api.PartnerOptOut
	phone, err := phoneOf("phone", in.Phone)
	if err != nil {
		return out, false, err
	}
	reason := strings.TrimSpace(deref(in.Reason))
	if utf8.RuneCountInString(reason) > 500 {
		return out, false, apperr.Validation("reason", "At most 500 characters")
	}
	created := false
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		var cust *db.PartnerCustomer
		if in.CustomerId != nil || in.ExternalId != nil {
			c, err := customerByRef(ctx, q, in.CustomerId, in.ExternalId)
			if err != nil {
				return err
			}
			cust = &c
		}
		var cid *uuid.UUID
		if cust != nil {
			cid = &cust.ID
		}
		who := actorOf(ctx)
		o, err := q.InsertPartnerOptOut(ctx, db.InsertPartnerOptOutParams{PhoneE164: phone, CustomerID: cid, Source: OptOutAPI, Reason: reason,
			ActorType: who.kind, ActorID: who.id})
		if noRows(err) {
			o, err = q.GetPartnerOptOut(ctx, db.GetPartnerOptOutParams{PhoneE164: phone, CustomerID: cid})
			if err != nil {
				return err
			}
		} else if err != nil {
			return err
		} else {
			created = true
			var ref *CustomerRef
			if cust != nil {
				r := refOf(*cust)
				ref = &r
			}
			if err := emitOptedOut(ctx, tx, o, db.ContactWhatsAppIDsRow{}, ref, ""); err != nil {
				return err
			}
			if err := audit.Record(ctx, q, audit.Entry{Action: "partner_opt_out.create", EntityType: "partner_opt_out", EntityID: &o.ID,
				Changes: map[string]any{"customer_id": cid}}); err != nil {
				return err
			}
		}
		refs := map[uuid.UUID]db.PartnerCustomer{}
		if cust != nil {
			refs[cust.ID] = *cust
		}
		out = optOutToAPI(db.ListPartnerOptOutsRow{ID: o.ID, PhoneE164: o.PhoneE164, CustomerID: o.CustomerID, Source: o.Source,
			Reason: o.Reason, CreatedAt: o.CreatedAt}, refs)
		return nil
	})
	return out, created, err
}

// DeleteOptOut removes the global opt-out of phone (customer nil) or its
// opt-out of one customer. A stop word also opted the contact out of
// marketing: removing the global opt-out lifts that consent too, so the
// provider can message the recipient again. A consent changed by anything
// else (an agent, the recipient's "Stop" in WhatsApp) stays.
func (s *Service) DeleteOptOut(ctx context.Context, phone string, customer *uuid.UUID) error {
	p, err := phoneOf("phone", phone)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		_, err := q.DeletePartnerOptOut(ctx, db.DeletePartnerOptOutParams{PhoneE164: p, CustomerID: customer})
		found := err == nil
		if err != nil && !noRows(err) {
			return err
		}
		if customer == nil {
			// The stop word the recipient sent before their phone was known.
			n, err := q.DeletePartnerContactOptOut(ctx, p)
			if err != nil {
				return err
			}
			found = found || n > 0
		}
		if !found {
			return apperr.NotFound("No such opt-out")
		}
		if customer == nil {
			if err := liftKeywordConsent(ctx, tx, q, p); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "partner_opt_out.delete", EntityType: "partner_opt_out",
			Changes: map[string]any{"customer_id": customer}})
	})
}

// liftKeywordConsent resubscribes the contact of phone to marketing when a
// stop word is what opted it out.
func liftKeywordConsent(ctx context.Context, tx pgx.Tx, q *db.Queries, phone string) error {
	c, err := q.GetContactByPhone(ctx, phone)
	if noRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if c.MarketingConsent != string(consent.OptedOut) || deref(c.MarketingConsentSource) != consent.SourceKeyword {
		return nil
	}
	ch := consent.Change{ContactID: c.ID, Categories: []string{consent.CatMarketing}, Status: consent.Resubscribed,
		Source: consent.SourceAPI, Reason: "The provider removed the opt-out"}
	if who := actorOf(ctx); who.kind == "user" {
		ch.Source, ch.ActorID = consent.SourceManual, who.id
	}
	_, err = consent.Apply(ctx, tx, q, ch)
	return err
}

// OptOuts returns a page of opt-outs (newest first) and the next cursor.
func (s *Service) OptOuts(ctx context.Context, p api.ListPartnerOptOutsParams) ([]api.PartnerOptOut, string, error) {
	after, lim, err := paging(p.Cursor, p.Limit)
	if err != nil {
		return nil, "", err
	}
	params := db.ListPartnerOptOutsParams{CustomerID: p.CustomerId, OnlyGlobal: p.Scope != nil, After: after, Lim: lim + 1}
	if p.Phone != nil && strings.TrimSpace(*p.Phone) != "" {
		ph, err := phoneOf("phone", *p.Phone)
		if err != nil {
			return nil, "", err
		}
		params.PhoneE164 = &ph
	}
	rows, err := s.q.ListPartnerOptOuts(ctx, params)
	if err != nil {
		return nil, "", err
	}
	next := ""
	if len(rows) > int(lim) {
		rows = rows[:lim]
		next = rows[len(rows)-1].ID.String()
	}
	refs, err := customersOf(ctx, s.q, rows)
	if err != nil {
		return nil, "", err
	}
	out := make([]api.PartnerOptOut, len(rows))
	for i, o := range rows {
		out[i] = optOutToAPI(o, refs)
	}
	return out, next, nil
}
