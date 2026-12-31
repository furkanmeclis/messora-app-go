package privacy

import (
	"archive/zip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// One person's data (docs/OPERATIONS.md "One person's data"): a company
// answers a data protection request of one of its contacts. A background
// job builds a ZIP with a readable report (report.html), the same data for
// machines (data.json) and the files the person sent or got. An owner asks
// for it after confirming their identity; asking, building and every
// download are in the audit log, and the link expires.
//
// The report names no team member: who wrote a note or an answer is
// another person's data.

// TypeContactExport builds one person's export (payload: export_id).
const TypeContactExport = "privacy:contact_export"

const (
	// contactExportStale is how long a job may take before it is lost.
	contactExportStale = 2 * time.Hour
	// maxOpenContactExports is how many a company prepares at a time.
	maxOpenContactExports = 5
	// maxContactFiles bounds the files put into one export; the report
	// names the ones left out.
	maxContactFiles = int64(1) << 30
)

func contactExportView(e db.ContactExport, name, profile, phone, by *string, live bool, now time.Time) api.ContactDataExport {
	v := api.ContactDataExport{Id: e.ID, Status: api.ContactDataExportStatus(e.Status), CreatedAt: e.CreatedAt, FinishedAt: e.FinishedAt,
		ExpiresAt: e.ExpiresAt, SizeBytes: e.FileSize, Downloads: int(e.DownloadCount), RequestedBy: by}
	if e.Status == StatusReady && e.ExpiresAt != nil && !e.ExpiresAt.After(now) {
		v.Status = StatusExpired
	}
	if e.ContactID != nil && live {
		c := api.ContactDataExportContact{Id: *e.ContactID, Phone: phone, Name: deref(name)}
		if c.Name == "" {
			c.Name = deref(profile)
		}
		v.Contact = &c
	}
	return v
}

// ContactExports lists the company's latest exports of one person.
func (s *Service) ContactExports(ctx context.Context) ([]api.ContactDataExport, error) {
	if _, err := member(ctx); err != nil {
		return nil, err
	}
	rows, err := s.q.ListContactExports(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.ContactDataExport, len(rows))
	for i, r := range rows {
		out[i] = contactExportView(r.ContactExport, r.ContactName, r.ProfileName, r.PhoneE164, r.RequestedByName, r.ContactLive, s.now())
	}
	return out, nil
}

func (s *Service) contactExport(ctx context.Context, id uuid.UUID) (api.ContactDataExport, error) {
	r, err := s.q.GetContactExport(ctx, id)
	if err != nil {
		return api.ContactDataExport{}, err
	}
	return contactExportView(r.ContactExport, r.ContactName, r.ProfileName, r.PhoneE164, r.RequestedByName, r.ContactLive, s.now()), nil
}

// CreateContactExport queues the export of contactID's data.
func (s *Service) CreateContactExport(ctx context.Context, contactID uuid.UUID) (api.ContactDataExport, error) {
	p, err := member(ctx)
	if err != nil {
		return api.ContactDataExport{}, err
	}
	if err := s.o.Identity.RequireReauth(p); err != nil {
		return api.ContactDataExport{}, err
	}
	if s.o.Private == nil {
		return api.ContactDataExport{}, apperr.Conflict("EXPORTS_UNAVAILABLE", "Exports are not configured.")
	}
	u, err := s.q.GetUserByID(tenant.System(ctx), p.ID)
	if err != nil {
		return api.ContactDataExport{}, err
	}
	var e db.ContactExport
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		n, err := q.CountOpenContactExports(ctx)
		if err != nil {
			return err
		}
		if n >= maxOpenContactExports {
			return apperr.RateLimited("RATE_LIMITED", "Several exports are being prepared. Wait until they are ready.", time.Minute)
		}
		// A contact in the trash is not found, like a deleted one.
		if _, err := q.GetContact(ctx, contactID); noRows(err) {
			return apperr.NotFound("Contact not found")
		} else if err != nil {
			return err
		}
		if e, err = q.InsertContactExport(ctx, db.InsertContactExportParams{ContactID: contactID, Locale: templates.Locale(u.Locale), RequestedBy: &p.ID}); err != nil {
			return err
		}
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeContactExport), map[string]string{"export_id": e.ID.String()}, 0); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "contact.data_export", EntityType: "contact", EntityID: &contactID,
			Changes: map[string]any{"export_id": e.ID}})
	})
	var pe *pgconn.PgError
	if errors.As(err, &pe) {
		switch pe.Code {
		case "23505":
			return api.ContactDataExport{}, apperr.Conflict("CONTACT_EXPORT_OPEN", "This person's export is already being prepared.")
		case "23503":
			return api.ContactDataExport{}, apperr.NotFound("Contact not found")
		}
	}
	if err != nil {
		return api.ContactDataExport{}, err
	}
	return s.contactExport(ctx, e.ID)
}

// OpenContactExport checks an export can be downloaded, records the
// download and returns its object key in Objects() and a file name.
func (s *Service) OpenContactExport(ctx context.Context, id uuid.UUID) (key, filename string, err error) {
	if _, err := member(ctx); err != nil {
		return "", "", err
	}
	r, err := s.q.GetContactExport(ctx, id)
	if noRows(err) {
		return "", "", apperr.NotFound("Export not found")
	}
	if err != nil {
		return "", "", err
	}
	e := r.ContactExport
	gone := apperr.Conflict("EXPORT_NOT_READY", "The export is not ready or its link has expired.")
	if e.Status != StatusReady || e.FileKey == nil || e.ContactID == nil || !r.ContactLive || e.ExpiresAt == nil || !e.ExpiresAt.After(s.now()) ||
		storage.CheckTenantKey(storage.TenantKey(ctx), *e.FileKey) != nil {
		return "", "", gone
	}
	if _, err := s.o.Private.Stat(ctx, *e.FileKey); errors.Is(err, storage.ErrNotFound) {
		return "", "", gone
	} else if err != nil {
		return "", "", err
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		if err := q.CountContactExportDownload(ctx, e.ID); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "contact.data_export_download", EntityType: "contact", EntityID: e.ContactID,
			Changes: map[string]any{"export_id": e.ID}})
	})
	return *e.FileKey, "messora-contact-data-" + e.CreatedAt.UTC().Format("2006-01-02") + ".zip", err
}

// RunContactExport builds a queued export (the worker's job; ctx carries
// the company).
func (s *Service) RunContactExport(ctx context.Context, id uuid.UUID) error {
	key, err := storage.Key(tenant.ID(ctx).String(), exportPrefix, "zip")
	if err != nil {
		return err
	}
	e, err := s.q.ClaimContactExport(ctx, db.ClaimContactExportParams{ID: id, FileKey: key})
	if noRows(err) {
		return nil // done, failed or running elsewhere
	}
	if err != nil {
		return err
	}
	key = deref(e.FileKey) // a run that starts again keeps its key
	if err := s.buildContactExport(ctx, e, key); err != nil {
		bg := context.WithoutCancel(ctx)
		if s.o.Private != nil {
			_ = s.o.Private.Delete(bg, key) // the platform job tries again
		}
		if ctx.Err() != nil {
			// Shutting down: the queue starts it again.
			_ = s.q.RequeueContactExport(bg, e.ID)
			return err
		}
		s.o.Logger.ErrorContext(ctx, "contact data export", "export_id", e.ID, "err", err)
		_, err := s.q.FailContactExport(bg, e.ID)
		return err
	}
	return nil
}

func (s *Service) buildContactExport(ctx context.Context, e db.ContactExport, key string) error {
	if s.o.Private == nil {
		return errors.New("exports are not configured")
	}
	if e.ContactID == nil {
		return errors.New("the contact was deleted")
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return err
	}
	d, err := s.contactData(ctx, *e.ContactID)
	if err != nil {
		return err
	}
	loc := time.UTC
	if e.RequestedBy != nil {
		if u, err := s.q.GetUserByID(tenant.System(ctx), *e.RequestedBy); err == nil {
			if l, err := time.LoadLocation(u.Timezone); err == nil {
				loc = l
			}
		}
	}
	size, err := storage.PutFunc(ctx, s.o.Private, key, "application/zip", storage.PutOptions{}, func(w io.Writer) error {
		z := zip.NewWriter(w)
		if err := s.addContactFiles(ctx, z, &d); err != nil {
			return err
		}
		fw, err := z.Create("data.json")
		if err != nil {
			return err
		}
		enc := json.NewEncoder(fw)
		enc.SetIndent("", "  ")
		if err := enc.Encode(d); err != nil {
			return err
		}
		if fw, err = z.Create("report.html"); err != nil {
			return err
		}
		if err := writeContactReport(fw, d, e.Locale, loc); err != nil {
			return err
		}
		return z.Close()
	})
	if err != nil {
		return err
	}
	n, err := s.q.FinishContactExport(ctx, db.FinishContactExportParams{ID: e.ID, FileSize: size,
		ExpiresAt: s.now().Add(time.Duration(st.ExportLinkDays) * 24 * time.Hour)})
	if err == nil && n == 0 {
		err = errors.New("the contact was deleted")
	}
	return err
}

// addContactFiles copies the files of the person's messages under files/
// and names them in d.
func (s *Service) addContactFiles(ctx context.Context, z *zip.Writer, d *contactData) error {
	total := int64(0)
	for i := range d.Messages {
		for j := range d.Messages[i].Files {
			f := &d.Messages[i].Files[j]
			if f.key == "" || storage.CheckTenantKey(storage.TenantKey(ctx), f.key) != nil {
				continue
			}
			if total+f.Size > maxContactFiles {
				f.LeftOut = true
				continue
			}
			body, info, err := s.o.Private.Get(ctx, f.key)
			if errors.Is(err, storage.ErrNotFound) {
				continue
			}
			if err != nil {
				return err
			}
			name := fmt.Sprintf("files/%s%s", f.id, fileExtension(f.Name, f.key))
			fw, err := z.Create(name)
			if err == nil {
				_, err = io.Copy(fw, body)
			}
			_ = body.Close()
			if err != nil {
				return err
			}
			total += max(info.Size, f.Size)
			f.Path = name
		}
	}
	return nil
}

// fileExtension is the extension of a file's name, or of its key: letters
// and digits only, so that the name in the archive stays harmless.
func fileExtension(name, key string) string {
	for _, v := range []string{name, key} {
		x := strings.ToLower(path.Ext(v))
		if len(x) < 2 || len(x) > 8 {
			continue
		}
		if strings.Trim(x[1:], "abcdefghijklmnopqrstuvwxyz0123456789") == "" {
			return x
		}
	}
	return ""
}

// contactExportTick fails lost exports and removes the files of lapsed ones
// and of deleted contacts (the platform job).
func (s *Service) contactExportTick(ctx context.Context) (expired int, err error) {
	c, now := pctx(ctx), s.now()
	if _, err := s.q.FailLostContactExports(c, now.Add(-contactExportStale)); err != nil {
		return 0, err
	}
	rows, err := s.q.LapsedContactExports(c, now)
	if err != nil {
		return 0, err
	}
	for _, e := range rows {
		if e.FileKey != nil && s.o.Private != nil && storage.CheckTenantKey(e.TenantID.String(), *e.FileKey) == nil {
			if err := s.o.Private.Delete(tenant.WithID(ctx, e.TenantID), *e.FileKey); err != nil && !errors.Is(err, storage.ErrNotFound) {
				return expired, err
			}
		}
		if _, err := s.q.ExpireContactExport(c, e.ID); err != nil {
			return expired, err
		}
		expired++
	}
	return expired, nil
}

// ── The data ───────────────────────────────────────────────────────────────

// contactData is data.json; the report shows the same.
type contactData struct {
	GeneratedAt time.Time `json:"generated_at"`
	Company     string    `json:"company"`
	Person      struct {
		Name            string            `json:"name"`
		ProfileName     string            `json:"whatsapp_profile_name"`
		AddressBookName string            `json:"address_book_name"`
		Phone           *string           `json:"phone"`
		Email           *string           `json:"email"`
		Fields          map[string]string `json:"custom_fields"`
		Source          string            `json:"source"`
		CreatedAt       time.Time         `json:"created_at"`
		UpdatedAt       time.Time         `json:"updated_at"`
		LastInboundAt   *time.Time        `json:"last_message_from_person_at"`
		Marketing       string            `json:"marketing_consent"`
		Service         string            `json:"service_consent"`
		OptedOutAt      *time.Time        `json:"opted_out_at"`
	} `json:"person"`
	Identities []struct {
		Kind      string    `json:"kind"`
		Value     string    `json:"value"`
		CreatedAt time.Time `json:"created_at"`
	} `json:"identities"`
	Tags     []string `json:"tags"`
	Groups   []string `json:"groups"`
	Consents []struct {
		At       time.Time `json:"at"`
		Kind     string    `json:"kind"`
		Category string    `json:"category"`
		Status   string    `json:"status"`
		Source   string    `json:"source"`
		Note     string    `json:"note"`
	} `json:"consent_history"`
	Notes []struct {
		At   time.Time `json:"at"`
		On   string    `json:"on"`
		Body string    `json:"body"`
	} `json:"notes"`
	Referrals []struct {
		At       time.Time `json:"at"`
		Type     string    `json:"type"`
		URL      string    `json:"url"`
		Headline string    `json:"headline"`
	} `json:"ad_clicks"`
	Campaigns []struct {
		Name   string     `json:"name"`
		State  string     `json:"state"`
		SentAt *time.Time `json:"sent_at"`
		ReadAt *time.Time `json:"read_at"`
	} `json:"campaigns"`
	Orders []struct {
		Store    string    `json:"store"`
		Number   string    `json:"number"`
		Status   string    `json:"status"`
		Payment  string    `json:"payment_status"`
		Method   string    `json:"payment_method"`
		Currency string    `json:"currency"`
		Total    string    `json:"total"`
		PlacedAt time.Time `json:"placed_at"`
		Lines    []struct {
			Name     string `json:"name"`
			Options  string `json:"options"`
			Quantity string `json:"quantity"`
			Total    string `json:"total"`
		} `json:"lines"`
		Shipments []struct {
			Carrier  string `json:"carrier"`
			Tracking string `json:"tracking_number"`
			Status   string `json:"status"`
		} `json:"shipments"`
	} `json:"orders"`
	Systems []struct {
		System   string                   `json:"system"`
		Record   string                   `json:"record"`
		URL      string                   `json:"url"`
		SyncedAt time.Time                `json:"synced_at"`
		Values   map[string]sdk.CardValue `json:"values"`
	} `json:"connected_systems"`
	Tickets []struct {
		Number    int64      `json:"number"`
		Subject   string     `json:"subject"`
		Status    string     `json:"status"`
		Priority  string     `json:"priority"`
		CreatedAt time.Time  `json:"created_at"`
		ClosedAt  *time.Time `json:"closed_at"`
	} `json:"tickets"`
	// AnswerReviews: when the AI looked at an answer the team gave this
	// person. What it said is about the answer's writer: their data.
	AnswerReviews []struct {
		At       time.Time `json:"at"`
		AnswerOf time.Time `json:"answer_of"`
	} `json:"answer_reviews"`
	Messages []contactMessage `json:"messages"`
}

type contactMessage struct {
	At          time.Time  `json:"at"`
	Direction   string     `json:"direction"`
	Type        string     `json:"type"`
	Body        string     `json:"body"`
	Status      string     `json:"status"`
	DeliveredAt *time.Time `json:"delivered_at"`
	ReadAt      *time.Time `json:"read_at"`
	// Payload is the message as WhatsApp carried it (a location, a shared
	// contact, a template's values).
	Payload any           `json:"payload,omitempty"`
	Files   []contactFile `json:"files,omitempty"`
	// AutoReply: it was taken for an automatic greeting or away message.
	AutoReply bool `json:"auto_reply,omitempty"`
}

type contactFile struct {
	Name string `json:"name"`
	Type string `json:"type"`
	Size int64  `json:"size"`
	// Path is the file in the archive; "" when it is no longer stored.
	Path string `json:"path"`
	// LeftOut: too large for the archive.
	LeftOut bool `json:"left_out,omitempty"`

	id  uuid.UUID
	key string
}

// contactSections are the lists of contactData, each one JSON array of the
// contact $1. Row-level security keeps every table to the company.
var contactSections = []struct {
	query string
	into  func(*contactData) any
}{
	{`SELECT jsonb_agg(jsonb_build_object('kind', kind, 'value', value, 'created_at', created_at) ORDER BY created_at)
		FROM contact_identities WHERE contact_id = $1`, func(d *contactData) any { return &d.Identities }},
	{`SELECT jsonb_agg(t.name ORDER BY t.name) FROM contact_tags x JOIN tags t ON t.id = x.tag_id WHERE x.contact_id = $1`,
		func(d *contactData) any { return &d.Tags }},
	{`SELECT jsonb_agg(g.name ORDER BY g.name) FROM contact_group_members x JOIN contact_groups g ON g.id = x.group_id WHERE x.contact_id = $1`,
		func(d *contactData) any { return &d.Groups }},
	{`SELECT jsonb_agg(jsonb_build_object('at', created_at, 'kind', kind, 'category', coalesce(category, ''), 'status', coalesce(status, ''),
		'source', source, 'note', note) ORDER BY id) FROM consent_events WHERE contact_id = $1`, func(d *contactData) any { return &d.Consents }},
	{`SELECT jsonb_agg(jsonb_build_object('at', n.at, 'on', n.kind, 'body', n.body) ORDER BY n.at) FROM (
		SELECT created_at AS at, 'contact' AS kind, body FROM contact_notes WHERE contact_id = $1
		UNION ALL SELECT n.created_at, 'conversation', n.body FROM conversation_notes n JOIN conversations c ON c.id = n.conversation_id WHERE c.contact_id = $1
		UNION ALL SELECT n.created_at, 'ticket', n.body FROM ticket_notes n JOIN tickets t ON t.id = n.ticket_id WHERE t.contact_id = $1) n`,
		func(d *contactData) any { return &d.Notes }},
	{`SELECT jsonb_agg(jsonb_build_object('at', created_at, 'type', source_type, 'url', source_url, 'headline', headline) ORDER BY id)
		FROM contact_referrals WHERE contact_id = $1`, func(d *contactData) any { return &d.Referrals }},
	{`SELECT jsonb_agg(jsonb_build_object('name', c.name, 'state', r.state, 'sent_at', r.sent_at, 'read_at', r.read_at) ORDER BY r.created_at)
		FROM campaign_recipients r JOIN campaigns c ON c.id = r.campaign_id WHERE r.contact_id = $1`, func(d *contactData) any { return &d.Campaigns }},
	{`SELECT jsonb_agg(jsonb_build_object('store', s.name, 'number', o.number, 'status', o.status, 'payment_status', o.payment_status,
		'payment_method', o.payment_method, 'currency', o.currency, 'total', coalesce(trim_scale(o.total)::text, ''), 'placed_at', o.placed_at,
		'lines', (SELECT jsonb_agg(jsonb_build_object('name', l.name, 'options', l.options, 'quantity', trim_scale(l.quantity)::text,
			'total', coalesce(trim_scale(l.total)::text, '')) ORDER BY l.position) FROM store_order_lines l WHERE l.order_id = o.id),
		'shipments', (SELECT jsonb_agg(jsonb_build_object('carrier', h.carrier, 'tracking_number', h.tracking_number, 'status', h.status)
			ORDER BY h.external_id) FROM store_shipments h WHERE h.order_id = o.id)) ORDER BY o.placed_at)
		FROM store_orders o JOIN stores s ON s.id = o.store_id WHERE o.erased_at IS NULL AND (
			(o.phone_e164 = (SELECT k.phone_e164 FROM contacts k WHERE k.id = $1)
				AND NOT EXISTS (SELECT 1 FROM store_customers u WHERE u.id = o.customer_id AND u.contact_id <> $1)) -- a number two people share
			OR o.customer_id IN (SELECT u.id FROM store_customers u WHERE u.contact_id = $1))`, func(d *contactData) any { return &d.Orders }},
	{`SELECT jsonb_agg(jsonb_build_object('system', c.name, 'record', x.external_id, 'url', x.external_url, 'synced_at', x.synced_at, 'values', x.card)
		ORDER BY c.id) FROM extension_contacts x JOIN extension_connections c ON c.id = x.connection_id
		WHERE x.contact_id = $1 AND x.external_id <> ''`, func(d *contactData) any { return &d.Systems }},
	{`SELECT jsonb_agg(jsonb_build_object('number', number, 'subject', subject, 'status', status, 'priority', priority, 'created_at', created_at,
		'closed_at', closed_at) ORDER BY id) FROM tickets WHERE contact_id = $1`, func(d *contactData) any { return &d.Tickets }},
	{`SELECT jsonb_agg(jsonb_build_object('at', r.created_at, 'answer_of', r.answered_at) ORDER BY r.id)
		FROM answer_reviews r JOIN conversations c ON c.id = r.conversation_id
		WHERE c.contact_id = $1 AND r.status IN ('open', 'objected', 'kept')`, func(d *contactData) any { return &d.AnswerReviews }},
}

// contactData reads everything the company keeps about contact id, from
// one snapshot.
func (s *Service) contactData(ctx context.Context, id uuid.UUID) (contactData, error) {
	d := contactData{GeneratedAt: s.now().UTC()}
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return d, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if t, err := s.q.GetTenant(tenant.System(ctx), tenant.ID(ctx)); err == nil {
		d.Company = t.Name
	}
	c, err := s.q.WithTx(tx).GetContact(ctx, id)
	if err != nil {
		return d, err
	}
	p := &d.Person
	p.Name, p.ProfileName, p.AddressBookName, p.Phone, p.Email, p.Source = c.Name, c.ProfileName, c.AddressBookName, c.PhoneE164, c.Email, c.Source
	p.CreatedAt, p.UpdatedAt, p.LastInboundAt, p.OptedOutAt = c.CreatedAt, c.UpdatedAt, c.LastInboundAt, c.OptedOutAt
	p.Marketing, p.Service = c.MarketingConsent, c.ServiceConsent
	p.Fields = map[string]string{}
	_ = json.Unmarshal(c.Attributes, &p.Fields)
	for i, v := range []*string{c.Var1, c.Var2, c.Var3, c.Var4, c.Var5} {
		if v != nil && *v != "" {
			p.Fields[fmt.Sprintf("var%d", i+1)] = *v
		}
	}
	for _, sec := range contactSections {
		var raw []byte
		if err := tx.QueryRow(ctx, sec.query, id).Scan(&raw); err != nil {
			return d, err
		}
		if raw == nil {
			raw = []byte("[]")
		}
		if err := json.Unmarshal(raw, sec.into(&d)); err != nil {
			return d, err
		}
	}
	if d.Messages, err = contactMessages(ctx, tx, id); err != nil {
		return d, err
	}
	return d, nil
}

func contactMessages(ctx context.Context, tx pgx.Tx, id uuid.UUID) ([]contactMessage, error) {
	rows, err := tx.Query(ctx, `SELECT m.id, m.occurred_at, m.direction, m.type, m.body, m.status, m.delivered_at, m.read_at, m.payload,
			coalesce(k.verdict = 'automatic', false)
		FROM messages m LEFT JOIN auto_reply_checks k ON k.message_id = m.id WHERE m.contact_id = $1 ORDER BY m.occurred_at, m.id`, id)
	if err != nil {
		return nil, err
	}
	out, at := []contactMessage{}, map[uuid.UUID]int{}
	for rows.Next() {
		var mid uuid.UUID
		var m contactMessage
		var raw []byte
		if err := rows.Scan(&mid, &m.At, &m.Direction, &m.Type, &m.Body, &m.Status, &m.DeliveredAt, &m.ReadAt, &raw, &m.AutoReply); err != nil {
			rows.Close()
			return nil, err
		}
		if len(raw) > 0 && json.Unmarshal(raw, &m.Payload) == nil {
			m.Payload = sanitize(m.Payload)
		}
		at[mid] = len(out)
		out = append(out, m)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	rows, err = tx.Query(ctx, `SELECT f.message_id, f.id, f.filename, f.mime_type, coalesce(f.size_bytes, 0), coalesce(f.storage_key, '')
		FROM media_files f JOIN messages m ON m.id = f.message_id WHERE m.contact_id = $1 ORDER BY f.id`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var mid uuid.UUID
		var f contactFile
		if err := rows.Scan(&mid, &f.id, &f.Name, &f.Type, &f.Size, &f.key); err != nil {
			return nil, err
		}
		if i, ok := at[mid]; ok {
			out[i].Files = append(out[i].Files, f)
		}
	}
	return out, rows.Err()
}
