package partners

import (
	"context"
	"encoding/json"
	"net/mail"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Customer statuses.
const (
	CustomerActive    = "active"
	CustomerSuspended = "suspended"
)

// CodeSuspended refuses a reservation for a suspended customer.
const CodeSuspended = "PARTNER_CUSTOMER_SUSPENDED"

// MaxMetadataBytes bounds a customer's metadata (its JSON).
const MaxMetadataBytes = 16 * 1024

// Paging of the lists.
const (
	defaultLimit = 50
	maxLimit     = 200
)

func paging(cursor *string, limit *int) (*uuid.UUID, int32, error) {
	lim := defaultLimit
	if limit != nil {
		lim = min(max(*limit, 1), maxLimit)
	}
	if cursor == nil || *cursor == "" {
		return nil, int32(lim), nil //nolint:gosec // bounded above
	}
	id, err := uuid.Parse(*cursor)
	if err != nil {
		return nil, 0, apperr.Validation("cursor", "Invalid cursor")
	}
	return &id, int32(lim), nil //nolint:gosec // bounded above
}

// customerFields are the validated fields of a create or update.
type customerFields struct {
	name, display             string
	contactName, email, phone *string
	status                    string
	metadata                  []byte
}

func text(field string, v string, maxLen int, required bool) (string, error) {
	v = strings.TrimSpace(v)
	if (required && v == "") || utf8.RuneCountInString(v) > maxLen || strings.IndexFunc(v, unicode.IsControl) >= 0 {
		return "", apperr.Validation(field, "Enter 1 to "+strconv.Itoa(maxLen)+" characters without control characters")
	}
	return v, nil
}

// optText validates an optional text: empty means none.
func optText(field string, v *string, maxLen int) (*string, error) {
	if v == nil {
		return nil, nil
	}
	t, err := text(field, *v, maxLen, false)
	if err != nil || t == "" {
		return nil, err
	}
	return &t, nil
}

func validEmail(v *string) (*string, error) {
	e, err := optText("contact_email", v, 254)
	if err != nil || e == nil {
		return e, err
	}
	if a, err := mail.ParseAddress(*e); err != nil || a.Address != *e {
		return nil, apperr.Validation("contact_email", "Enter a valid e-mail address")
	}
	return e, nil
}

func validMetadata(m map[string]any) ([]byte, error) {
	if m == nil {
		return []byte("{}"), nil
	}
	b, err := json.Marshal(m)
	if err != nil || len(b) > MaxMetadataBytes {
		return nil, apperr.Validation("metadata", "Metadata is a JSON object of at most 16 KB")
	}
	return b, nil
}

// MaxDailyLimit bounds a customer's daily limit.
const MaxDailyLimit = 10_000_000

func validLimits(daily, threshold *int64) error {
	if daily != nil && (*daily < 1 || *daily > MaxDailyLimit) {
		return apperr.Validation("daily_limit", "Between 1 and 10,000,000 messages a day, or null")
	}
	if threshold != nil && (*threshold < 1 || *threshold > MaxThreshold) {
		return apperr.Validation("credit_low_threshold", "Between 1 and 1,000,000,000 credits, or null")
	}
	return nil
}

func validStatus(v *api.PartnerCustomerStatus, def string) (string, error) {
	if v == nil {
		return def, nil
	}
	switch s := string(*v); s {
	case CustomerActive, CustomerSuspended:
		return s, nil
	}
	return "", apperr.Validation("status", "active or suspended")
}

// CreateCustomer records a sub-customer, or returns the one with the same
// external_id unchanged (created false).
func (s *Service) CreateCustomer(ctx context.Context, in api.PartnerCustomerCreate) (api.PartnerCustomer, bool, error) {
	ext, err := text("external_id", in.ExternalId, 128, true)
	if err != nil {
		return api.PartnerCustomer{}, false, err
	}
	var f customerFields
	if f.name, err = text("name", in.Name, 200, true); err != nil {
		return api.PartnerCustomer{}, false, err
	}
	f.display = f.name
	if in.DisplayName != nil {
		if f.display, err = text("display_name", *in.DisplayName, 100, true); err != nil {
			return api.PartnerCustomer{}, false, err
		}
	} else if utf8.RuneCountInString(f.display) > 100 {
		f.display = string([]rune(f.display)[:100])
	}
	if f.contactName, err = optText("contact_name", in.ContactName, 200); err != nil {
		return api.PartnerCustomer{}, false, err
	}
	if f.email, err = validEmail(in.ContactEmail); err != nil {
		return api.PartnerCustomer{}, false, err
	}
	if f.phone, err = optText("contact_phone", in.ContactPhone, 40); err != nil {
		return api.PartnerCustomer{}, false, err
	}
	if f.status, err = validStatus(in.Status, CustomerActive); err != nil {
		return api.PartnerCustomer{}, false, err
	}
	if f.metadata, err = validMetadata(deref(in.Metadata)); err != nil {
		return api.PartnerCustomer{}, false, err
	}
	if err := validLimits(in.DailyLimit, in.CreditLowThreshold); err != nil {
		return api.PartnerCustomer{}, false, err
	}
	var c db.PartnerCustomer
	created := false
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		var err error
		c, err = q.InsertPartnerCustomer(ctx, db.InsertPartnerCustomerParams{ExternalID: ext, Name: f.name, DisplayName: f.display,
			ContactName: f.contactName, ContactEmail: f.email, ContactPhone: f.phone, Status: f.status, Metadata: f.metadata})
		if noRows(err) { // the external_id exists: idempotent
			c, err = q.GetPartnerCustomerByExternalID(ctx, ext)
			return err
		}
		if err != nil {
			return err
		}
		created = true
		if in.DailyLimit != nil || in.CreditLowThreshold != nil {
			if c, err = q.SetPartnerCustomerLimits(ctx, db.SetPartnerCustomerLimitsParams{ID: c.ID, DailyLimit: in.DailyLimit,
				CreditLowThreshold: in.CreditLowThreshold}); err != nil {
				return err
			}
		}
		if deref(in.UnlimitedCredits) {
			if c, err = q.SetPartnerCustomerUnlimited(ctx, db.SetPartnerCustomerUnlimitedParams{ID: c.ID, Unlimited: true}); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "partner_customer.create", EntityType: "partner_customer", EntityID: &c.ID,
			Changes: map[string]any{"external_id": c.ExternalID, "name": c.Name, "display_name": c.DisplayName, "status": c.Status,
				"unlimited_credits": c.UnlimitedCredits}})
	})
	if err != nil {
		return api.PartnerCustomer{}, false, err
	}
	return customerToAPI(c), created, nil
}

// CustomerPatch is a partial change; the Set flags say which nullable
// fields were sent (null clears them).
type CustomerPatch struct {
	api.PartnerCustomerUpdate
	SetContactName, SetContactEmail, SetContactPhone bool
	SetDailyLimit, SetCreditLowThreshold             bool
}

// UpdateCustomer changes the fields of p.
func (s *Service) UpdateCustomer(ctx context.Context, id uuid.UUID, p CustomerPatch) (api.PartnerCustomer, error) {
	var c db.PartnerCustomer
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		cur, err := q.LockPartnerCustomer(ctx, id)
		if noRows(err) {
			return errCustomerNotFound
		}
		if err != nil {
			return err
		}
		f := customerFields{name: cur.Name, display: cur.DisplayName, contactName: cur.ContactName, email: cur.ContactEmail,
			phone: cur.ContactPhone, status: cur.Status, metadata: cur.Metadata}
		if p.Name != nil {
			if f.name, err = text("name", *p.Name, 200, true); err != nil {
				return err
			}
		}
		if p.DisplayName != nil {
			if f.display, err = text("display_name", *p.DisplayName, 100, true); err != nil {
				return err
			}
		}
		if p.SetContactName {
			if f.contactName, err = optText("contact_name", p.ContactName, 200); err != nil {
				return err
			}
		}
		if p.SetContactEmail {
			if f.email, err = validEmail(p.ContactEmail); err != nil {
				return err
			}
		}
		if p.SetContactPhone {
			if f.phone, err = optText("contact_phone", p.ContactPhone, 40); err != nil {
				return err
			}
		}
		if f.status, err = validStatus(p.Status, cur.Status); err != nil {
			return err
		}
		if p.Metadata != nil {
			if f.metadata, err = validMetadata(*p.Metadata); err != nil {
				return err
			}
		}
		c, err = q.UpdatePartnerCustomer(ctx, db.UpdatePartnerCustomerParams{ID: id, Name: f.name, DisplayName: f.display,
			ContactName: f.contactName, ContactEmail: f.email, ContactPhone: f.phone, Status: f.status, Metadata: f.metadata})
		if err != nil {
			return err
		}
		daily, threshold := cur.DailyLimit, cur.CreditLowThreshold
		if p.SetDailyLimit {
			daily = p.DailyLimit
		}
		if p.SetCreditLowThreshold {
			threshold = p.CreditLowThreshold
		}
		if p.SetDailyLimit || p.SetCreditLowThreshold {
			if err := validLimits(daily, threshold); err != nil {
				return err
			}
			if c, err = q.SetPartnerCustomerLimits(ctx, db.SetPartnerCustomerLimitsParams{ID: id, DailyLimit: daily,
				CreditLowThreshold: threshold}); err != nil {
				return err
			}
		}
		changes := map[string]any{}
		unlimited := p.UnlimitedCredits != nil && *p.UnlimitedCredits != cur.UnlimitedCredits
		if unlimited {
			changes["unlimited_credits"] = []bool{cur.UnlimitedCredits, *p.UnlimitedCredits}
			if c, err = q.SetPartnerCustomerUnlimited(ctx, db.SetPartnerCustomerUnlimitedParams{ID: id, Unlimited: *p.UnlimitedCredits}); err != nil {
				return err
			}
		}
		if p.SetDailyLimit {
			changes["daily_limit"] = daily
		}
		if p.SetCreditLowThreshold {
			changes["credit_low_threshold"] = threshold
		}
		if p.SetCreditLowThreshold || unlimited {
			// A new threshold, or the end of unlimited credits, may make the
			// balance low now (or no more).
			if err := s.balanceChanged(ctx, tx, q, id); err != nil {
				return err
			}
			if c, err = q.GetPartnerCustomer(ctx, id); err != nil {
				return err
			}
		}
		if cur.Name != c.Name {
			changes["name"] = []string{cur.Name, c.Name}
		}
		if cur.DisplayName != c.DisplayName {
			changes["display_name"] = []string{cur.DisplayName, c.DisplayName}
		}
		if cur.Status != c.Status {
			changes["status"] = []string{cur.Status, c.Status}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "partner_customer.update", EntityType: "partner_customer", EntityID: &c.ID, Changes: changes})
	})
	if err != nil {
		return api.PartnerCustomer{}, err
	}
	return customerToAPI(c), nil
}

// GetCustomer returns one customer.
func (s *Service) GetCustomer(ctx context.Context, id uuid.UUID) (api.PartnerCustomer, error) {
	c, err := s.q.GetPartnerCustomer(ctx, id)
	if noRows(err) {
		return api.PartnerCustomer{}, errCustomerNotFound
	}
	if err != nil {
		return api.PartnerCustomer{}, err
	}
	return customerToAPI(c), nil
}

// ListCustomers returns a page of customers (newest first) and the next
// cursor.
func (s *Service) ListCustomers(ctx context.Context, p api.ListPartnerCustomersParams) ([]api.PartnerCustomer, string, error) {
	after, lim, err := paging(p.Cursor, p.Limit)
	if err != nil {
		return nil, "", err
	}
	params := db.ListPartnerCustomersParams{After: after, Lim: lim + 1}
	if p.Status != nil {
		params.Status = ptr(string(*p.Status))
	}
	if p.Q != nil {
		if q := strings.TrimSpace(*p.Q); q != "" {
			params.Q = &q
		}
	}
	rows, err := s.q.ListPartnerCustomers(ctx, params)
	if err != nil {
		return nil, "", err
	}
	next := ""
	if len(rows) > int(lim) {
		rows = rows[:lim]
		next = rows[len(rows)-1].ID.String()
	}
	out := make([]api.PartnerCustomer, len(rows))
	for i, c := range rows {
		out[i] = customerToAPI(c)
	}
	return out, next, nil
}

func customerToAPI(c db.PartnerCustomer) api.PartnerCustomer {
	md := map[string]any{}
	_ = json.Unmarshal(c.Metadata, &md)
	return api.PartnerCustomer{Id: c.ID, ExternalId: c.ExternalID, Name: c.Name, DisplayName: c.DisplayName, ContactName: c.ContactName,
		ContactEmail: c.ContactEmail, ContactPhone: c.ContactPhone, Status: api.PartnerCustomerStatus(c.Status), Metadata: md,
		DailyLimit: c.DailyLimit, CreditLowThreshold: c.CreditLowThreshold, UnlimitedCredits: c.UnlimitedCredits, CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt}
}
