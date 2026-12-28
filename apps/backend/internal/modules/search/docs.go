package search

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// Querier is a tenant-scoped connection (the application pool or a
// transaction on it): row-level security limits every loader to the
// context's tenant.
type Querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// page selects either the given IDs (incremental sync) or the next page
// after a cursor (reindex): $1 ids (NULL = all), $2 cursor, $3 limit.
const page = ` AND ($1::uuid[] IS NULL OR %[1]s = ANY($1)) AND %[1]s > $2 ORDER BY %[1]s LIMIT $3`

// loader reads documents of one kind. ids nil reads a page of every row
// after cursor.
type loader struct {
	sql  string
	scan func(rows pgx.Rows, o loadOptions) (id uuid.UUID, doc Doc, err error)
}

type loadOptions struct {
	tenantID uuid.UUID
	// messagesSince bounds the indexed messages (recent months only).
	messagesSince time.Time
}

func joinNonEmpty(sep string, parts ...string) string {
	out := parts[:0:0]
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return strings.Join(out, sep)
}

// firstNonEmpty returns the first non-blank value.
func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v = strings.TrimSpace(v); v != "" {
			return v
		}
	}
	return ""
}

// handle is a WhatsApp username as it is shown and searched, ” for none.
func handle(username string) string {
	if username == "" {
		return ""
	}
	return "@" + username
}

func strOr(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// attributeValues flattens custom field values into searchable strings.
func attributeValues(raw []byte, vars ...*string) []string {
	var out []string
	var m map[string]any
	if len(raw) > 0 && json.Unmarshal(raw, &m) == nil {
		keys := make([]string, 0, len(m))
		for k := range m {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			switch v := m[k].(type) {
			case string:
				if v != "" {
					out = append(out, v)
				}
			case float64, bool:
				out = append(out, fmt.Sprint(v))
			}
		}
	}
	for _, v := range vars {
		if s := strOr(v); s != "" {
			out = append(out, s)
		}
	}
	return out
}

func assignee(id *uuid.UUID) string {
	if id == nil {
		return "none"
	}
	return id.String()
}

// department is a conversation's department for the visibility filter:
// "pending" while routing runs, "none" without one, else its id.
func department(id *uuid.UUID, routing string) string {
	switch {
	case routing == "pending":
		return "pending"
	case id == nil:
		return "none"
	}
	return id.String()
}

// readersSQL lists who holds live read-only access to conversation cv
// (D10): granted users, and "dept:<id>" of granted departments.
const readersSQL = `coalesce((SELECT array_agg(coalesce(g.user_id::text, 'dept:' || g.department_id::text) ORDER BY g.id)
			FROM conversation_access_grants g WHERE g.conversation_id = cv.id AND g.revoked_at IS NULL), '{}')`

func base(o loadOptions, id uuid.UUID, folded ...string) Doc {
	return Doc{"id": id.String(), "tenant_id": o.tenantID.String(), "folded": Fold(joinNonEmpty(" ", folded...))}
}

var loaders = map[Kind]loader{
	KindContacts: {
		sql: `SELECT c.id, c.name, c.profile_name, coalesce(c.phone_e164, ''), contact_wa_username(c.id), c.email, c.attributes, c.var1, c.var2, c.var3, c.var4, c.var5,
			coalesce((SELECT array_agg(t.name ORDER BY t.name) FROM contact_tags ct JOIN tags t ON t.id = ct.tag_id WHERE ct.contact_id = c.id), '{}'),
			c.updated_at
			FROM contacts c WHERE true` + fmt.Sprintf(page, "c.id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var name, profile, phone, username string
			var email, v1, v2, v3, v4, v5 *string
			var attrs []byte
			var tags []string
			var updated time.Time
			if err := rows.Scan(&id, &name, &profile, &phone, &username, &email, &attrs, &v1, &v2, &v3, &v4, &v5, &tags, &updated); err != nil {
				return id, nil, err
			}
			fields := attributeValues(attrs, v1, v2, v3, v4, v5)
			d := base(o, id, name, profile, strOr(email), strings.Join(tags, " "), strings.Join(fields, " "))
			d["name"], d["profile_name"], d["phone"], d["phones"] = name, profile, phone, phoneForms(phone)
			d["username"] = handle(username)
			d["email"], d["tags"], d["fields"], d["updated_at"] = strOr(email), tags, fields, updated.Unix()
			return id, d, nil
		},
	},
	KindConversations: {
		sql: `SELECT cv.id, cv.contact_id, cv.status, cv.assignee_id, cv.last_message_at, c.name, c.profile_name, coalesce(c.phone_e164, ''), contact_wa_username(c.id),
			coalesce(nullif(m.body, ''), m.template_snapshot->'body'->>'text', ''), cv.department_id, cv.routing_state, ` + readersSQL + `
			FROM conversations cv JOIN contacts c ON c.id = cv.contact_id
			LEFT JOIN messages m ON m.id = cv.last_message_id WHERE true` + fmt.Sprintf(page, "cv.id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id, contact uuid.UUID
			var status, name, profile, phone, username, snippet string
			var asg, dept *uuid.UUID
			var at time.Time
			var routing string
			var readers []string
			if err := rows.Scan(&id, &contact, &status, &asg, &at, &name, &profile, &phone, &username, &snippet, &dept, &routing, &readers); err != nil {
				return id, nil, err
			}
			title := firstNonEmpty(name)
			if title == "" {
				title = firstNonEmpty(profile, phone, handle(username))
			}
			d := base(o, id, name, profile, snippet)
			d["contact_id"], d["contact_name"], d["phone"], d["phones"] = contact.String(), title, phone, phoneForms(phone)
			d["username"] = handle(username)
			d["status"], d["assignee"], d["snippet"], d["at"] = status, assignee(asg), truncate(snippet, 500), at.Unix()
			d["department"], d["readers"] = department(dept, routing), readers
			return id, d, nil
		},
	},
	KindMessages: {
		sql: `SELECT m.id, m.contact_id, cv.id, cv.assignee_id, m.direction, m.occurred_at, c.name, c.profile_name, coalesce(c.phone_e164, ''), contact_wa_username(c.id),
			coalesce(nullif(m.body, ''), concat_ws(' ', m.template_snapshot->'header'->'text'->>'text', m.template_snapshot->'body'->>'text', m.template_snapshot->>'footer'), ''),
			cv.department_id, cv.routing_state, ` + readersSQL + `
			FROM messages m
			JOIN conversations cv ON cv.contact_id = m.contact_id AND cv.phone_number_id = m.phone_number_id
			JOIN contacts c ON c.id = m.contact_id
			WHERE m.campaign_id IS NULL AND m.occurred_at >= $4 AND (m.body <> '' OR m.template_snapshot IS NOT NULL)` + fmt.Sprintf(page, "m.id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id, contact, conv uuid.UUID
			var asg, dept *uuid.UUID
			var dir, name, profile, phone, username, body, routing string
			var at time.Time
			var readers []string
			if err := rows.Scan(&id, &contact, &conv, &asg, &dir, &at, &name, &profile, &phone, &username, &body, &dept, &routing, &readers); err != nil {
				return id, nil, err
			}
			if strings.TrimSpace(body) == "" {
				return id, nil, nil
			}
			title := firstNonEmpty(name)
			if title == "" {
				title = firstNonEmpty(profile, phone, handle(username))
			}
			body = truncate(body, 4000)
			d := base(o, id, body)
			d["contact_id"], d["conversation_id"], d["assignee"], d["direction"] = contact.String(), conv.String(), assignee(asg), dir
			d["contact_name"], d["body"], d["at"] = title, body, at.Unix()
			d["department"], d["readers"] = department(dept, routing), readers
			return id, d, nil
		},
	},
	KindCampaigns: {
		sql: `SELECT id, name, status, template_name, updated_at,
			array(SELECT trim(l.group_name || ' ' || l.name) FROM campaign_label_links k JOIN campaign_labels l ON l.id = k.label_id
				WHERE k.campaign_id = campaigns.id ORDER BY 1) FROM campaigns WHERE true` + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var name, status, tpl string
			var at time.Time
			var labels []string
			if err := rows.Scan(&id, &name, &status, &tpl, &at, &labels); err != nil {
				return id, nil, err
			}
			d := base(o, id, append([]string{name, tpl}, labels...)...)
			d["name"], d["status"], d["template_name"], d["updated_at"], d["labels"] = name, status, tpl, at.Unix(), labels
			return id, d, nil
		},
	},
	KindTemplates: {
		sql: `SELECT t.id, t.name, t.language, t.status, t.category,
			coalesce((SELECT string_agg(x->>'text', ' ') FROM jsonb_array_elements(CASE WHEN jsonb_typeof(t.components) = 'array' THEN t.components ELSE '[]'::jsonb END) x
				WHERE upper(x->>'type') IN ('HEADER', 'BODY', 'FOOTER') AND x->>'text' IS NOT NULL), '')
			FROM message_templates t WHERE true` + fmt.Sprintf(page, "t.id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var name, lang, status, cat, body string
			if err := rows.Scan(&id, &name, &lang, &status, &cat, &body); err != nil {
				return id, nil, err
			}
			body = truncate(body, 2000)
			d := base(o, id, name, body)
			d["name"], d["language"], d["status"], d["category"], d["body"] = name, lang, strings.ToLower(status), cat, body
			return id, d, nil
		},
	},
	KindAutomations: {
		sql: `SELECT id, name, description, active FROM automations WHERE true` + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var name, desc string
			var active bool
			if err := rows.Scan(&id, &name, &desc, &active); err != nil {
				return id, nil, err
			}
			status := "inactive"
			if active {
				status = "active"
			}
			d := base(o, id, name, desc)
			d["name"], d["description"], d["status"] = name, truncate(desc, 1000), status
			return id, d, nil
		},
	},
	KindOffers: {
		sql: `SELECT id, title, description, product, coupon_code, status FROM offers WHERE true` + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var title, desc, product, status string
			var coupon *string
			if err := rows.Scan(&id, &title, &desc, &product, &coupon, &status); err != nil {
				return id, nil, err
			}
			d := base(o, id, title, product, desc)
			d["title"], d["description"], d["product"], d["coupon_code"], d["status"] = title, truncate(desc, 1000), product, strOr(coupon), status
			return id, d, nil
		},
	},
	KindLibrary: {
		sql: `SELECT id, name, kind, folder, tags, visibility, owner_id, updated_at FROM media_assets WHERE true` + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var name, kind, folder, vis string
			var tags []string
			var owner *uuid.UUID
			var at time.Time
			if err := rows.Scan(&id, &name, &kind, &folder, &tags, &vis, &owner, &at); err != nil {
				return id, nil, err
			}
			d := base(o, id, name, folder, strings.Join(tags, " "))
			d["name"], d["kind"], d["folder"], d["tags"], d["visibility"], d["updated_at"] = name, kind, folder, tags, vis, at.Unix()
			d["owner"] = ""
			if owner != nil {
				d["owner"] = owner.String()
			}
			return id, d, nil
		},
	},
	KindGroups: namedLoader(`SELECT id, name, description FROM contact_groups WHERE true`),
	// Never the segment's rules: they may hold personal values.
	KindSegments: namedLoader(`SELECT id, name, description FROM segments WHERE true`),
	KindTags:     namedLoader(`SELECT id, name, '' FROM tags WHERE true`),
	// Every number of the company, also of a switched off account.
	KindPhoneNumbers: {
		sql: `SELECT id, verified_name, display_phone_number FROM phone_numbers WHERE true` + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var name, phone string
			if err := rows.Scan(&id, &name, &phone); err != nil {
				return id, nil, err
			}
			d := base(o, id, name)
			d["name"], d["phone"], d["phones"] = name, phone, phoneForms(phone)
			return id, d, nil
		},
	},
	KindQuickReplies: {
		sql: `SELECT id, shortcut, title, body FROM quick_replies WHERE true` + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var shortcut, title, body string
			if err := rows.Scan(&id, &shortcut, &title, &body); err != nil {
				return id, nil, err
			}
			body = truncate(body, 2000)
			d := base(o, id, shortcut, title, body)
			d["shortcut"], d["title"], d["body"] = "/"+shortcut, title, body
			return id, d, nil
		},
	},
	// Only the subject and the number: never the description, the messages,
	// an e-mail address or the page context. A merged ticket is left out;
	// the one it was merged into is found.
	KindSupportTickets: {
		sql: `SELECT id, number, subject FROM support_tickets WHERE merged_into IS NULL` + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var n int64
			var subject string
			if err := rows.Scan(&id, &n, &subject); err != nil {
				return id, nil, err
			}
			number, forms := ticketNumber(n)
			d := base(o, id, subject)
			// A ticket can move to another company: with one ID for both, the
			// old company's delete could remove the new one's document.
			d["id"] = docID(KindSupportTickets, o.tenantID, id)
			d["ticket_id"] = id.String()
			d["subject"], d["number"], d["numbers"] = subject, number, forms
			return id, d, nil
		},
	},
	KindAIProfiles: {
		sql: `SELECT id, name, status FROM ai_profiles WHERE true` + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var name, status string
			if err := rows.Scan(&id, &name, &status); err != nil {
				return id, nil, err
			}
			d := base(o, id, name)
			d["name"], d["status"] = name, status
			return id, d, nil
		},
	},
	KindWebhooks: {
		sql: `SELECT id, url, description, event_types, active FROM webhook_endpoints WHERE true` + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var raw, desc string
			var events []string
			var active bool
			if err := rows.Scan(&id, &raw, &desc, &events, &active); err != nil {
				return id, nil, err
			}
			status := "inactive"
			if active {
				status = "active"
			}
			d := base(o, id)
			// Only the address without credentials or query is indexed.
			d["url"], d["description"], d["events"], d["status"] = redactURL(raw), desc, events, status
			return id, d, nil
		},
	},
	KindUsers: {
		sql: `SELECT u.id, u.name, u.email, r.name, m.status FROM tenant_memberships m
			JOIN users u ON u.id = m.user_id JOIN roles r ON r.id = m.role_id WHERE true` + fmt.Sprintf(page, "m.user_id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var name, email, role, status string
			if err := rows.Scan(&id, &name, &email, &role, &status); err != nil {
				return id, nil, err
			}
			d := base(o, id, name, email)
			// Users are global: one document per membership.
			d["id"] = docID(KindUsers, o.tenantID, id)
			d["user_id"], d["name"], d["email"], d["role"], d["status"] = id.String(), name, email, role, status
			return id, d, nil
		},
	},
}

// namedLoader loads records with a name and a description from sql, which
// selects id, name, description and ends in a WHERE clause.
func namedLoader(sql string) loader {
	return loader{
		sql: sql + fmt.Sprintf(page, "id"),
		scan: func(rows pgx.Rows, o loadOptions) (uuid.UUID, Doc, error) {
			var id uuid.UUID
			var name, desc string
			if err := rows.Scan(&id, &name, &desc); err != nil {
				return id, nil, err
			}
			d := base(o, id, name, desc)
			d["name"], d["description"] = name, desc
			return id, d, nil
		},
	}
}

// ticketNumber is a support ticket's number as people see it
// (support.Number) and the forms it is searched by.
func ticketNumber(n int64) (number string, forms []string) {
	number = fmt.Sprintf("MSR-T-%06d", n)
	return number, []string{number, strconv.FormatInt(n, 10)}
}

// docID is the document ID of record id of kind k. Members (of several
// companies) and tickets (that move) have one per company.
func docID(k Kind, tenantID, id uuid.UUID) string {
	if k == KindUsers || k == KindSupportTickets {
		return tenantID.String() + "_" + id.String()
	}
	return id.String()
}

func truncate(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}

// redactURL keeps scheme, host and path of a webhook address.
func redactURL(raw string) string {
	if i := strings.IndexAny(raw, "?#"); i >= 0 {
		raw = raw[:i]
	}
	if i := strings.Index(raw, "://"); i >= 0 {
		rest := raw[i+3:]
		if at := strings.LastIndex(strings.SplitN(rest, "/", 2)[0], "@"); at >= 0 {
			raw = raw[:i+3] + rest[at+1:]
		}
	}
	return raw
}

// load reads documents of kind k: the given ids, or (ids nil) up to limit
// rows after cursor. found lists every ID read (also rows that produced no
// document), so the caller can delete the documents of IDs not found.
func load(ctx context.Context, q Querier, k Kind, o loadOptions, ids []uuid.UUID, cursor uuid.UUID, limit int) (docs []Doc, found []uuid.UUID, err error) {
	l := loaders[k]
	args := []any{ids, cursor, limit}
	if ids == nil {
		args[0] = nil
	}
	if k == KindMessages {
		args = append(args, o.messagesSince)
	}
	rows, err := q.Query(ctx, l.sql, args...)
	if err != nil {
		return nil, nil, fmt.Errorf("search: load %s: %w", k, err)
	}
	defer rows.Close()
	for rows.Next() {
		id, d, err := l.scan(rows, o)
		if err != nil {
			return nil, nil, fmt.Errorf("search: scan %s: %w", k, err)
		}
		found = append(found, id)
		if d != nil {
			docs = append(docs, d)
		}
	}
	return docs, found, rows.Err()
}
