package contacts

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Adding or updating many contacts by phone in one request
// (POST /contacts/batch), for systems that keep their customers elsewhere.
const (
	// MaxBatch is the most rows of a request.
	MaxBatch = 1000
	// maxBatchTags is the most different tag names of a request.
	maxBatchTags = 200
	// batchPart is how many contacts one transaction takes: other work on
	// the workspace's contacts waits no longer than that.
	batchPart = 100
)

// Results of a row.
const (
	RowCreated   = "created"
	RowUpdated   = "updated"
	RowUnchanged = "unchanged"
	RowError     = "error"
)

// BatchRow is a contact as the caller knows it. Empty values say nothing:
// they never clear what is stored.
type BatchRow struct {
	Phone, Name, Email string
	Attributes         map[string]string
	Tags               []string // added to the contact's tags
}

// Batch is a request.
type Batch struct {
	Rows []BatchRow
	// GroupID takes the contacts in as well.
	GroupID *uuid.UUID
	// Source is the source of new contacts.
	Source string
	// MayUpdate: the caller may change contacts that exist, and groups.
	MayUpdate bool
}

// RowResult is what became of a row.
type RowResult struct {
	Phone     string // E.164; empty when the number could not be read
	ContactID *uuid.UUID
	Status    string
	// DuplicateOf is the first row with the same number: both are one
	// contact.
	DuplicateOf *int
	Err         *apperr.Error
}

// BatchResult counts each contact once: created, updated or unchanged;
// Duplicates are further rows of one, Failed the rows with an error.
type BatchResult struct {
	Rows                                            []RowResult
	Created, Updated, Unchanged, Duplicates, Failed int
	GroupAdded                                      int
}

// person is a contact of the request: the rows with its number, merged.
type person struct {
	phone string
	rows  []int
	Fields
	tags []db.Tag

	id     uuid.UUID
	status string
	err    *apperr.Error
}

// UpsertBatch adds or updates contacts by phone number. A row that cannot be
// taken gets an error and the others go on. Consent is never touched: a new
// contact's is unknown, and a refusal stays.
func (s *Service) UpsertBatch(ctx context.Context, in Batch) (BatchResult, error) {
	out := BatchResult{Rows: make([]RowResult, len(in.Rows))}
	if len(in.Rows) == 0 || len(in.Rows) > MaxBatch {
		return out, apperr.Validation("contacts", fmt.Sprintf("Give 1 to %d contacts.", MaxBatch))
	}
	if in.GroupID != nil {
		if !in.MayUpdate {
			return out, apperr.Forbidden("FORBIDDEN", "Adding contacts to a group needs the permission contacts.update.")
		}
		if _, err := s.q.GetContactGroup(ctx, *in.GroupID); errors.Is(err, pgx.ErrNoRows) {
			return out, errUnknownGroup
		} else if err != nil {
			return out, err
		}
	}
	country, err := s.q.GetTenantCountry(ctx)
	if err != nil {
		return out, err
	}
	people := mergeRows(in.Rows, country, out.Rows)
	if err := s.batchTags(ctx, people); err != nil {
		return out, err
	}
	// Every batch takes the contacts in the same order.
	order := slices.Clone(people)
	slices.SortFunc(order, func(a, b *person) int { return strings.Compare(a.phone, b.phone) })
	for part := range slices.Chunk(order, batchPart) {
		added := 0
		err := database.RetryDeadlock(ctx, s.log, "contact batch", func() error {
			return s.txx(ctx, func(tx pgx.Tx, q *db.Queries) (err error) {
				added, err = s.upsertPart(ctx, tx, q, in, part)
				return err
			})
		})
		if err != nil {
			return out, err
		}
		out.GroupAdded += added
	}
	for _, p := range people {
		p.report(&out)
	}
	for _, r := range out.Rows {
		if r.Status == RowError {
			out.Failed++
		}
	}
	return out, nil
}

var errUnknownGroup = apperr.Validation("group_id", "Unknown group.")

// report writes what became of p to its rows.
func (p *person) report(out *BatchResult) {
	for k, i := range p.rows {
		r := RowResult{Phone: p.phone, Status: p.status, Err: p.err}
		if p.err == nil {
			id := p.id
			r.ContactID = &id
		}
		if k > 0 {
			first := p.rows[0]
			r.DuplicateOf = &first
			if p.err == nil {
				out.Duplicates++
			}
		}
		out.Rows[i] = r
	}
	switch p.status {
	case RowCreated:
		out.Created++
	case RowUpdated:
		out.Updated++
	case RowUnchanged:
		out.Unchanged++
	}
}

// mergeRows checks the rows, writing those with an error to res, and puts
// the ones with the same number together: of two values the later row's
// stands, tags add up.
func mergeRows(rows []BatchRow, country string, res []RowResult) []*person {
	var people []*person
	byPhone := map[string]*person{}
	for i, r := range rows {
		phone, f, err := r.check(country)
		if err != nil {
			res[i] = RowResult{Phone: phone, Status: RowError, Err: err}
			continue
		}
		p := byPhone[phone]
		if p == nil {
			p = &person{phone: phone}
			p.Attributes, p.Tags = map[string]string{}, &[]string{}
			byPhone[phone] = p
			people = append(people, p)
		}
		p.rows = append(p.rows, i)
		if f.Name != nil {
			p.Name = f.Name
		}
		if f.Email != nil {
			p.Email = f.Email
		}
		for k, v := range f.Attributes {
			p.Attributes[k] = v
		}
		*p.Tags = append(*p.Tags, *f.Tags...)
	}
	return people
}

// check reads a row: its number and the fields that have a value.
func (r BatchRow) check(country string) (string, Fields, *apperr.Error) {
	var f Fields
	phone, ok := LocalPhone(r.Phone, country)
	if !ok {
		return "", f, errPhone
	}
	given := func(v string) *string {
		if v = strings.TrimSpace(v); v == "" {
			return nil
		}
		return &v
	}
	f.Name, f.Email = given(r.Name), given(r.Email)
	f.Attributes = map[string]string{}
	for k, v := range r.Attributes {
		if strings.TrimSpace(v) != "" {
			f.Attributes[k] = v
		}
	}
	tags := make([]string, 0, len(r.Tags))
	for _, t := range r.Tags {
		tags = append(tags, strings.TrimSpace(t))
	}
	f.Tags = &tags
	for _, v := range append([]string{r.Name, r.Email}, tags...) {
		if strings.ContainsRune(v, 0) {
			return phone, f, errNUL
		}
	}
	for k, v := range f.Attributes {
		if strings.ContainsRune(k, 0) || strings.ContainsRune(v, 0) {
			return phone, f, errNUL
		}
	}
	if err := validateFields(&f); err != nil {
		if ae, ok := apperr.As(err); ok {
			return phone, f, ae
		}
		return phone, f, apperr.Validation("", err.Error())
	}
	return phone, f, nil
}

var errNUL = apperr.Validation("", "Texts cannot contain the character U+0000.")

// batchTags finds or creates the tags the people get, before their
// contacts are locked.
func (s *Service) batchTags(ctx context.Context, people []*person) error {
	key := strings.ToLower
	names := map[string]string{}
	for _, p := range people {
		for _, t := range *p.Tags {
			if _, ok := names[key(t)]; !ok {
				names[key(t)] = t
			}
		}
	}
	if len(names) > maxBatchTags {
		return apperr.Validation("contacts", fmt.Sprintf("A request has at most %d different tags.", maxBatchTags))
	}
	tags := make(map[string]db.Tag, len(names))
	for k, name := range names {
		t, err := namedTag(ctx, s.q, name)
		if err != nil {
			return err
		}
		tags[k] = t
	}
	for _, p := range people {
		for _, t := range *p.Tags {
			p.tags = append(p.tags, tags[key(t)])
		}
	}
	return nil
}

// upsertPart stores some of the people in the caller's transaction. It may
// run again after a deadlock.
func (s *Service) upsertPart(ctx context.Context, tx pgx.Tx, q *db.Queries, in Batch, part []*person) (added int, err error) {
	phones := make([]string, len(part))
	for i, p := range part {
		p.id, p.status, p.err = uuid.Nil, "", nil
		phones[i] = p.phone
	}
	// Before anything is written, like everywhere the plan's contacts count.
	res, err := entitlements.ReserveContacts(ctx, q, s.plans, phones, time.Now())
	if err != nil {
		return 0, err
	}
	rows, err := q.LockContactsByPhone(ctx, phones)
	if err != nil {
		return 0, err
	}
	stored := make(map[string]db.Contact, len(rows))
	for _, c := range rows {
		stored[deref(c.PhoneE164)] = c
	}
	refused := false
	var members []uuid.UUID
	for _, p := range part {
		c, exists := stored[p.phone]
		if exists && !in.MayUpdate {
			p.fail(errMayNotUpdate)
			continue
		}
		// Whoever counts already passes; a contact only imported from a
		// phone counts once it is on a list, as with a CSV file.
		if (!exists || !c.Counted) && !res.Take(p.phone) {
			refused = true
			ae, _ := apperr.As(res.Err())
			p.fail(ae)
			continue
		}
		// A row the database refuses does not take the others along.
		err := pgx.BeginFunc(ctx, tx, func(sp pgx.Tx) error {
			if exists {
				return p.update(ctx, sp, db.New(sp), c)
			}
			return p.create(ctx, sp, db.New(sp), in.Source)
		})
		if isUnique(err) {
			// Somebody added the number just now: it is that contact.
			err = pgx.BeginFunc(ctx, tx, func(sp pgx.Tx) error {
				q := db.New(sp)
				found, err := q.LockContactsByPhone(ctx, []string{p.phone})
				if err != nil {
					return err
				}
				if len(found) == 0 || !in.MayUpdate {
					return errContactExists
				}
				return p.update(ctx, sp, q, found[0])
			})
		}
		if err != nil {
			ae := batchRowError(err)
			if ae == nil {
				return 0, err
			}
			p.fail(ae)
			continue
		}
		members = append(members, p.id)
	}
	if in.GroupID != nil && len(members) > 0 {
		n, err := q.AddGroupMembers(ctx, db.AddGroupMembersParams{GroupID: *in.GroupID, ContactIds: members})
		if isFK(err) {
			return 0, errUnknownGroup
		}
		if err != nil {
			return 0, err
		}
		added = int(n)
	}
	if !res.Limited {
		return added, nil
	}
	return added, notify.PlanLimit(ctx, tx, notify.Usage{Resource: notify.LimitContacts, Used: res.Used, Limit: res.Limit,
		Period: res.Period.Start, Reached: refused})
}

// A contact has at most this many own fields and tags (validateFields),
// also with what it had before.
const maxOwn = 50

var (
	errTooManyAttributes = apperr.Validation("attributes", "The contact would have more than 50 extra attributes.")
	errTooManyTags       = apperr.Validation("tags", "The contact would have more than 50 tags.")
)

var errMayNotUpdate = apperr.Conflict("CONTACT_EXISTS", "A contact with this phone number already exists; updating it needs the permission contacts.update.")

func (p *person) fail(err *apperr.Error) { p.status, p.err = RowError, err }

// batchRowError is the error of one row, or nil when the whole part failed: the
// data was refused, not the connection or the transaction.
func batchRowError(err error) *apperr.Error {
	if ae, ok := apperr.As(err); ok {
		return ae
	}
	var pg *pgconn.PgError
	if errors.As(err, &pg) && (strings.HasPrefix(pg.Code, "22") || pg.Code == "23514") {
		return apperr.Validation("", "The contact could not be stored with these values.")
	}
	return nil
}

// create adds the contact as Create does. A number in the trash is that
// contact again, with its history; what it had and the row does not say
// stays.
func (p *person) create(ctx context.Context, tx pgx.Tx, q *db.Queries, source string) error {
	back, err := RestoreByPhone(ctx, q, p.phone)
	if err != nil {
		return err
	}
	if len(back) > 0 {
		c, err := q.LockContact(ctx, back[0])
		if err != nil {
			return err
		}
		if _, err := p.write(ctx, tx, q, c); err != nil {
			return err
		}
		if err := q.CountContact(ctx, c.ID); err != nil {
			return err
		}
		p.id, p.status = c.ID, RowCreated
		return webhooks.ContactChanged(ctx, tx, webhooks.TypeContactCreated, c.ID)
	}
	// Rows with the same number can be too much together.
	if len(p.Attributes) > maxOwn {
		return errTooManyAttributes
	}
	tags := map[uuid.UUID]bool{}
	for _, t := range p.tags {
		tags[t.ID] = true
	}
	if len(tags) > maxOwn {
		return errTooManyTags
	}
	attrs, _ := json.Marshal(p.Attributes)
	c, err := q.InsertContact(ctx, db.InsertContactParams{PhoneE164: p.phone, Name: deref(p.Name), Email: p.Email, Attributes: attrs, Source: source})
	if err != nil {
		return err
	}
	if err := addTags(ctx, tx, q, c.ID, map[uuid.UUID]bool{}, p.tags); err != nil {
		return err
	}
	if err := webhooks.ContactChanged(ctx, tx, webhooks.TypeContactCreated, c.ID); err != nil {
		return err
	}
	p.id, p.status = c.ID, RowCreated
	return audit.Record(ctx, q, audit.Entry{Action: "contact.create", EntityType: "contact", EntityID: &c.ID})
}

// update changes c, locked by the caller, as Update does, when the rows say
// something new.
func (p *person) update(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Contact) error {
	if !c.Counted {
		if err := q.CountContact(ctx, c.ID); err != nil {
			return err
		}
	}
	changed, err := p.write(ctx, tx, q, c)
	if err != nil {
		return err
	}
	p.id, p.status = c.ID, RowUnchanged
	if !changed {
		return nil
	}
	p.status = RowUpdated
	if err := webhooks.ContactChanged(ctx, tx, webhooks.TypeContactUpdated, c.ID); err != nil {
		return err
	}
	return audit.Record(ctx, q, audit.Entry{Action: "contact.update", EntityType: "contact", EntityID: &c.ID})
}

// write stores what the rows say and c does not have yet.
func (p *person) write(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Contact) (changed bool, err error) {
	var f Fields
	if p.Name != nil && *p.Name != c.Name {
		f.Name, changed = p.Name, true
	}
	if p.Email != nil && *p.Email != deref(c.Email) {
		f.Email, changed = p.Email, true
	}
	edit := editParams(c.ID, f)
	attrs := map[string]any{}
	if len(c.Attributes) > 0 {
		if err := json.Unmarshal(c.Attributes, &attrs); err != nil {
			return false, err
		}
	}
	other := false
	for k, v := range p.Attributes {
		if old, ok := attrs[k]; !ok || old != any(v) {
			attrs[k], other = v, true
		}
	}
	if other {
		if len(attrs) > maxOwn {
			return false, errTooManyAttributes
		}
		edit.Attributes, _ = json.Marshal(attrs)
		changed = true
	}
	if changed {
		after, err := q.UpdateContact(ctx, edit)
		if err != nil {
			return false, err
		}
		if err := recordEdits(ctx, q, c, after); err != nil {
			return false, err
		}
	}
	before, err := q.ContactTags(ctx, c.ID)
	if err != nil {
		return false, err
	}
	had := make(map[uuid.UUID]bool, len(before))
	for _, t := range before {
		had[t.ID] = true
	}
	all := maps.Clone(had)
	for _, t := range p.tags {
		all[t.ID] = true
	}
	if len(all) > len(had) {
		if len(all) > maxOwn {
			return false, errTooManyTags
		}
		changed = true
	}
	return changed, addTags(ctx, tx, q, c.ID, had, p.tags)
}
