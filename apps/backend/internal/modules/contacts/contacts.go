// Package contacts manages the address book: contacts with personalisation
// fields, tags, groups, notes and consent, segments, and file imports.
package contacts

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/mail"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Service is the contacts API.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	log  *slog.Logger
	// importLimit is the platform's import size limit (≤ MaxImportBytes).
	importLimit func(ctx context.Context) int64
	imp         *ImportStore
	// plans caps contacts (fair use: no plan caps them today, the hook
	// stays) and the storage of import files.
	plans entitlements.Provider
	// limits reports plan-limit refusals after their transaction (nil:
	// not reported).
	limits *notify.Limits
	// erasureKey hashes the identities of deleted people (phonedata.go).
	erasureKey ErasureKey
}

// SetPlans installs the plan provider.
func (s *Service) SetPlans(p entitlements.Provider) { s.plans = p }

// SetLimits installs the plan-limit notification reporter.
func (s *Service) SetLimits(l *notify.Limits) { s.limits = l }

// SetImportLimit installs the platform's import size limit (runtime
// settings); it never exceeds MaxImportBytes.
func (s *Service) SetImportLimit(fn func(ctx context.Context) int64) { s.importLimit = fn }

func (s *Service) maxImport(ctx context.Context) int64 {
	if s.importLimit != nil {
		if n := s.importLimit(ctx); n > 0 && n < MaxImportBytes {
			return n
		}
	}
	return MaxImportBytes
}

// New returns the service; import files are kept in the private object
// store, temporary files in its scratch directory.
func New(pool *pgxpool.Pool, stores *storage.Stores, log *slog.Logger) *Service {
	return &Service{pool: pool, q: db.New(pool), log: log, imp: &ImportStore{st: stores.Private, scratch: stores.Scratch}}
}

var e164 = regexp.MustCompile(`^\+[1-9][0-9]{6,14}$`)

// NormalizePhone turns "+90 555 111 22 33", "905551112233" or
// "0090 555…" into E.164.
func NormalizePhone(s string) (string, bool) {
	s = strings.TrimSpace(s)
	var b strings.Builder
	for i, r := range s {
		switch {
		case r >= '0' && r <= '9':
			b.WriteRune(r)
		case r == '+' && i == 0, r == ' ', r == '-', r == '(', r == ')', r == '.', r == ' ':
		default:
			return "", false
		}
	}
	d := strings.TrimPrefix(b.String(), "00") // international dialling prefix
	out := "+" + d
	return out, e164.MatchString(out)
}

// Fields are the editable contact fields; nil means "leave unchanged" on
// update. For optional text fields a pointer to "" clears the value.
type Fields struct {
	// Phone corrects the number (Update only).
	Phone      *string
	Name       *string
	Email      *string
	Vars       [5]*string
	Attributes map[string]string
	Tags       *[]string
	GroupIDs   *[]uuid.UUID
	// ContactType sets the contact's type ("" clears it; nil keeps it).
	ContactType *string
}

func cleanOptional(p *string, field string, max int) (*string, error) {
	if p == nil {
		return nil, nil
	}
	v := strings.TrimSpace(*p)
	if len([]rune(v)) > max {
		return nil, apperr.Validation(field, "Too long.")
	}
	return &v, nil
}

func validateFields(f *Fields) error {
	var err error
	if f.Name != nil {
		n := strings.TrimSpace(*f.Name)
		if len([]rune(n)) > 200 {
			return apperr.Validation("name", "Name is limited to 200 characters.")
		}
		f.Name = &n
	}
	if f.Email, err = cleanOptional(f.Email, "email", 254); err != nil {
		return err
	}
	if f.Email != nil && *f.Email != "" {
		a, perr := mail.ParseAddress(*f.Email)
		if perr != nil || a.Address != *f.Email || !strings.Contains(a.Address[strings.LastIndexByte(a.Address, '@')+1:], ".") {
			return apperr.Validation("email", "E-mail address is not valid.")
		}
	}
	for i := range f.Vars {
		if f.Vars[i], err = cleanOptional(f.Vars[i], "var"+string(rune('1'+i)), 500); err != nil {
			return err
		}
	}
	if len(f.Attributes) > 50 {
		return apperr.Validation("attributes", "At most 50 extra attributes.")
	}
	for k, v := range f.Attributes {
		if k == "" || len(k) > 60 || len(v) > 1000 {
			return apperr.Validation("attributes", "Attribute names are 1–60 characters, values up to 1000.")
		}
	}
	if f.Tags != nil {
		if len(*f.Tags) > 50 {
			return apperr.Validation("tags", "At most 50 tags per contact.")
		}
		for _, t := range *f.Tags {
			if t = strings.TrimSpace(t); t == "" || len([]rune(t)) > 60 {
				return apperr.Validation("tags", "Tags are 1–60 characters.")
			}
		}
	}
	return nil
}

// nullIfEmpty maps "" to NULL for storage.
func nullIfEmpty(p *string) *string {
	if p == nil || *p == "" {
		return nil
	}
	return p
}

var errContactExists = apperr.Conflict("CONTACT_EXISTS", "A contact with this phone number already exists.")

var errPhone = apperr.Validation("phone", "Enter a valid phone number: as it is dialled in your country, or with the country code, e.g. +905551112233.")

// LocalPhone reads a number typed by the team, in the company's country.
func (s *Service) LocalPhone(ctx context.Context, phone string) (string, error) {
	country, err := s.q.GetTenantCountry(ctx)
	if err != nil {
		return "", err
	}
	e, ok := LocalPhone(phone, country)
	if !ok {
		return "", errPhone
	}
	return e, nil
}

// Create adds a contact. A duplicate phone number is a conflict.
func (s *Service) Create(ctx context.Context, phone string, f Fields, source string) (db.Contact, error) {
	e, err := s.LocalPhone(ctx, phone)
	if err != nil {
		return db.Contact{}, err
	}
	if err := validateFields(&f); err != nil {
		return db.Contact{}, err
	}
	name := ""
	if f.Name != nil {
		name = *f.Name
	}
	attrs, _ := json.Marshal(nonNil(f.Attributes))
	var c db.Contact
	err = s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		// The contact limit counts the period's unique contacts (deleted ones
		// too): a number the period knows is free to create again.
		res, err := entitlements.ReserveContacts(ctx, q, s.plans, []string{e}, time.Now())
		if err != nil {
			return err
		}
		if !res.Take(e) {
			return res.Err()
		}
		if err := approaching(ctx, tx, res); err != nil {
			return err
		}

		// A number in the trash is that contact again, with its history.
		back, err := RestoreByPhone(ctx, q, e)
		if err != nil {
			return err
		}
		if len(back) > 0 {
			c, err = restoreAs(ctx, tx, q, back[0], f)
			return err
		}
		c, err = q.InsertContact(ctx, db.InsertContactParams{PhoneE164: e, Name: name, Email: nullIfEmpty(f.Email),
			Var1: nullIfEmpty(f.Vars[0]), Var2: nullIfEmpty(f.Vars[1]), Var3: nullIfEmpty(f.Vars[2]), Var4: nullIfEmpty(f.Vars[3]),
			Var5: nullIfEmpty(f.Vars[4]), Attributes: attrs, Source: source})
		if isUnique(err) {
			return errContactExists
		}
		if err != nil {
			return err
		}
		if err := setTagsAndGroups(ctx, tx, q, c.ID, f); err != nil {
			return err
		}
		if err := webhooks.ContactChanged(ctx, tx, webhooks.TypeContactCreated, c.ID); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "contact.create", EntityType: "contact", EntityID: &c.ID})
	})
	// A refusal rolled the transaction back: its notification goes out now.
	s.limits.ReportRefusal(ctx, err)
	return c, err
}

func editParams(id uuid.UUID, f Fields) db.UpdateContactParams {
	p := db.UpdateContactParams{ID: id, Name: f.Name,
		SetEmail: f.Email != nil, Email: nullIfEmpty(f.Email),
		SetVar1: f.Vars[0] != nil, Var1: nullIfEmpty(f.Vars[0]),
		SetVar2: f.Vars[1] != nil, Var2: nullIfEmpty(f.Vars[1]),
		SetVar3: f.Vars[2] != nil, Var3: nullIfEmpty(f.Vars[2]),
		SetVar4: f.Vars[3] != nil, Var4: nullIfEmpty(f.Vars[3]),
		SetVar5: f.Vars[4] != nil, Var5: nullIfEmpty(f.Vars[4])}
	if f.Attributes != nil {
		p.Attributes, _ = json.Marshal(f.Attributes)
	}
	return p
}

// Update edits a contact.
func (s *Service) Update(ctx context.Context, id uuid.UUID, f Fields) (db.Contact, error) {
	if err := validateFields(&f); err != nil {
		return db.Contact{}, err
	}
	var phone string
	if f.Phone != nil {
		var err error
		if phone, err = s.LocalPhone(ctx, *f.Phone); err != nil {
			return db.Contact{}, err
		}
	}
	var c db.Contact
	err := s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if phone != "" {
			// Takes the person's locks before the row's, as webhooks do.
			if err := s.correctPhone(ctx, tx, q, id, phone); err != nil {
				return err
			}
		}
		before, err := q.LockContact(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Contact not found.")
		}
		if err != nil {
			return err
		}
		c, err = q.UpdateContact(ctx, editParams(id, f))
		if err != nil {
			return err
		}
		if err := recordEdits(ctx, q, before, c); err != nil {
			return err
		}
		if err := setTagsAndGroups(ctx, tx, q, id, f); err != nil {
			return err
		}
		if err := webhooks.ContactChanged(ctx, tx, webhooks.TypeContactUpdated, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "contact.update", EntityType: "contact", EntityID: &id})
	})
	return c, err
}

// namedTag is the tag with the name, created when there is none. The id of
// an existing tag means that tag: mobile app versions before December 2026
// send ids, which would otherwise become tags named like an id.
func namedTag(ctx context.Context, q *db.Queries, name string) (db.Tag, error) {
	if id, err := uuid.Parse(name); err == nil {
		t, err := q.GetTag(ctx, id)
		if !errors.Is(err, pgx.ErrNoRows) {
			return t, err
		}
	}
	return q.UpsertTag(ctx, db.UpsertTagParams{Name: name, Color: "gray"})
}

func setTagsAndGroups(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID, f Fields) error {
	if f.Tags != nil {
		before, err := q.ContactTags(ctx, id)
		if err != nil {
			return err
		}
		had := map[uuid.UUID]bool{}
		for _, t := range before {
			had[t.ID] = true
		}
		tags := make([]db.Tag, 0, len(*f.Tags))
		keep := make([]uuid.UUID, 0, len(*f.Tags))
		for _, name := range *f.Tags {
			t, err := namedTag(ctx, q, strings.TrimSpace(name))
			if err != nil {
				return err
			}
			tags, keep = append(tags, t), append(keep, t.ID)
		}
		if err := q.KeepContactTags(ctx, db.KeepContactTagsParams{ContactID: id, TagIds: keep}); err != nil {
			return err
		}
		if err := addTags(ctx, tx, q, id, had, tags); err != nil {
			return err
		}
	}
	if f.ContactType != nil {
		v := strings.TrimSpace(*f.ContactType)
		if len([]rune(v)) > 60 {
			return apperr.Validation("contact_type", "The contact type is at most 60 characters.")
		}
		var ct *string
		if v != "" {
			ct = &v
		}
		if err := q.SetContactType(ctx, db.SetContactTypeParams{ID: id, ContactType: ct}); err != nil {
			return err
		}
	}
	if f.GroupIDs != nil {
		current, err := q.ContactGroupIDs(ctx, id)
		if err != nil {
			return err
		}
		want := map[uuid.UUID]bool{}
		for _, g := range *f.GroupIDs {
			want[g] = true
		}
		for _, g := range current {
			if !want[g] {
				if _, err := q.RemoveGroupMembers(ctx, db.RemoveGroupMembersParams{GroupID: g, ContactIds: []uuid.UUID{id}}); err != nil {
					return err
				}
			}
			delete(want, g)
		}
		for g := range want {
			if _, err := q.AddGroupMembers(ctx, db.AddGroupMembersParams{GroupID: g, ContactIds: []uuid.UUID{id}}); err != nil {
				if isFK(err) {
					return apperr.Validation("group_ids", "Unknown group.")
				}
				return err
			}
		}
	}
	return nil
}

// addTags gives a contact the tags it does not have (had), and marks them.
func addTags(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID, had map[uuid.UUID]bool, tags []db.Tag) error {
	for _, t := range tags {
		if had[t.ID] {
			continue // it stays as it was given
		}
		if err := q.AddContactTag(ctx, db.AddContactTagParams{ContactID: id, TagID: t.ID}); err != nil {
			return err
		}
		had[t.ID] = true
		// The key includes the time: removing and adding a tag again
		// is a new event.
		if err := trigger.Emit(ctx, tx, q, trigger.Event{Type: trigger.TagAdded, Key: fmt.Sprintf("tag:%s:%s:%d", id, t.ID, time.Now().UnixNano()),
			ContactID: id, Tag: t.Name}); err != nil {
			return err
		}
	}
	return nil
}

// restoreAs gives a contact that came back from the trash the fields it was
// added with again.
func restoreAs(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID, f Fields) (db.Contact, error) {
	c, err := q.UpdateContact(ctx, editParams(id, f))
	if err != nil {
		return c, err
	}
	if err := setTagsAndGroups(ctx, tx, q, id, f); err != nil {
		return c, err
	}
	return c, webhooks.ContactChanged(ctx, tx, webhooks.TypeContactCreated, id)
}

// Delete puts a contact into the trash (Erase deletes one for good).
func (s *Service) Delete(ctx context.Context, id uuid.UUID, actor *uuid.UUID) error {
	return s.tx(ctx, func(q *db.Queries) error {
		n, err := trash(ctx, q, []uuid.UUID{id}, actor)
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.NotFound("Contact not found.")
		}
		return audit.Record(ctx, q, audit.Entry{Action: "contact.delete", EntityType: "contact", EntityID: &id})
	})
}

// Get returns a contact with its tags and groups.
func (s *Service) Get(ctx context.Context, id uuid.UUID) (db.Contact, []db.Tag, []uuid.UUID, error) {
	c, err := s.q.GetContact(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return c, nil, nil, apperr.NotFound("Contact not found.")
	}
	if err != nil {
		return c, nil, nil, err
	}
	tags, err := s.q.ContactTags(ctx, id)
	if err != nil {
		return c, nil, nil, err
	}
	groups, err := s.q.ContactGroupIDs(ctx, id)
	return c, tags, groups, err
}

// ConsentInput is a consent change made in the panel or through the API.
type ConsentInput struct {
	// Categories to change (consent.CatMarketing, consent.CatService);
	// empty = both.
	Categories []string
	Status     consent.Status
	Source     string // consent.SourceManual or consent.SourceAPI
	Reason     string
	Actor      *uuid.UUID
}

// SetConsent records a consent decision in the contact's history and the
// audit log.
func (s *Service) SetConsent(ctx context.Context, id uuid.UUID, in ConsentInput) error {
	if len(in.Reason) > 500 {
		return apperr.Validation("note", "Note is limited to 500 characters.")
	}
	return s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		res, err := consent.Apply(ctx, tx, q, consent.Change{ContactID: id, Categories: in.Categories, Status: in.Status,
			Source: in.Source, Reason: in.Reason, ActorID: in.Actor})
		if err != nil {
			return err
		}
		action := "contact.consent"
		switch {
		case in.Status == consent.OptedOut && len(in.Categories) == 0:
			action = "contact.opt_out"
		case in.Status == consent.OptedIn && len(in.Categories) == 0:
			action = "contact.opt_in"
		}
		cats := in.Categories
		if len(cats) == 0 {
			cats = []string{consent.CatMarketing, consent.CatService}
		}
		changed := res.Changed
		if changed == nil {
			changed = []string{}
		}
		return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "contact", EntityID: &id, Changes: map[string]any{
			"status": string(in.Status), "categories": cats, "changed": changed, "reason": in.Reason}})
	})
}

// ConsentEvents returns the contact's consent history, newest first.
func (s *Service) ConsentEvents(ctx context.Context, id uuid.UUID) ([]db.ListConsentEventsRow, error) {
	if err := s.exists(ctx, id); err != nil {
		return nil, err
	}
	return s.q.ListConsentEvents(ctx, id)
}

// Notes returns a contact's internal notes, newest first.
func (s *Service) Notes(ctx context.Context, id uuid.UUID) ([]db.ListContactNotesRow, error) {
	if err := s.exists(ctx, id); err != nil {
		return nil, err
	}
	return s.q.ListContactNotes(ctx, id)
}

// exists answers 404 for a contact that is not there, or in the trash.
func (s *Service) exists(ctx context.Context, id uuid.UUID) error {
	_, err := s.q.GetContact(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Contact not found.")
	}
	return err
}

func (s *Service) tx(ctx context.Context, fn func(*db.Queries) error) error {
	return s.txx(ctx, func(_ pgx.Tx, q *db.Queries) error { return fn(q) })
}

func (s *Service) txx(ctx context.Context, fn func(pgx.Tx, *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func isUnique(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "23505"
}

func isFK(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "23503"
}

func nonNil(m map[string]string) map[string]string {
	if m == nil {
		return map[string]string{}
	}
	return m
}
