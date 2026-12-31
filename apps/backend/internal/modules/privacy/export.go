package privacy

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"go.foxforensics.eu/go-zip/zip"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// passwordAlphabet leaves out look-alike characters (0/O, 1/l/I).
const passwordAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789" // gitleaks:allow (an alphabet, not a secret)

// NewPassword returns a random ZIP password: 24 characters of a 57-letter
// alphabet (about 140 bits) in groups of four, e.g. "Hq7d-...".
func NewPassword() (string, error) {
	var b strings.Builder
	limit := big.NewInt(int64(len(passwordAlphabet)))
	for i := range 24 {
		if i > 0 && i%4 == 0 {
			b.WriteByte('-')
		}
		n, err := rand.Int(rand.Reader, limit)
		if err != nil {
			return "", err
		}
		b.WriteByte(passwordAlphabet[n.Int64()])
	}
	return b.String(), nil
}

// entity is one exported data set: data/<name>.json and data/<name>.csv.
type entity struct {
	name  string
	query string
	// hide removes what a company may not see from a row (nil: nothing).
	hide func(row map[string]any)
}

// AI connections and models in records of earlier versions, when a
// company could choose them, are left out (docs/AI.md "Messora AI").

func hideProfileModel(row map[string]any) {
	delete(row, "platform_provider_id")
	delete(row, "provider_id")
	delete(row, "model")
}

func hideSettingsModel(row map[string]any) {
	v, _ := row["value"].(map[string]any)
	if row["key"] != "ai" || v == nil {
		return
	}
	delete(v, "default_provider_id")
	delete(v, "default_model")
}

func hideAuditModel(row map[string]any) {
	action, _ := row["action"].(string)
	if changes, ok := row["changes"].(map[string]any); ok {
		audit.HideAI(action, changes)
	}
}

func hideRunError(row map[string]any) {
	if e, ok := row["error"].(string); ok {
		row["error"] = ai.TrimStoredError(e)
	}
}

func (e entity) hiding(f func(map[string]any)) entity { e.hide = f; return e }

// tableEntity exports every row of table the company sees (row-level
// security keeps it to the company's rows).
func tableEntity(name, table string) entity {
	return entity{name: name, query: "SELECT to_jsonb(t) FROM " + table + " t ORDER BY 1"}
}

// contactEntity exports the rows of table that are not about a contact in the
// trash. Contacts, conversations and tickets in the trash hide themselves
// (row-level security); tables that name one have to be asked.
func contactEntity(name, table string) entity {
	return entity{name: name, query: "SELECT to_jsonb(t) FROM " + table +
		" t WHERE t.contact_id IS NULL OR t.contact_id NOT IN (SELECT trashed_contacts()) ORDER BY 1"}
}

// childEntity exports the rows of table whose parent is exported.
func childEntity(table, column, parent string) entity {
	return entity{name: table, query: "SELECT to_jsonb(t) FROM " + table + " t WHERE t." + column + " IN (SELECT id FROM " + parent + ") ORDER BY 1"}
}

// liveMedia: a file of a message t that no contact in the trash wrote or got.
const liveMedia = `(t.message_id IS NULL OR t.message_id NOT IN (
	SELECT m.id FROM messages m WHERE m.contact_id IN (SELECT trashed_contacts())))`

// entities are the exported data sets. Secrets (password hashes, tokens,
// sealed keys) are removed from every row by sanitize.
var entities = []entity{
	tableEntity("contacts", "contacts"),
	tableEntity("tags", "tags"),
	contactEntity("contact_tags", "contact_tags"),
	tableEntity("contact_groups", "contact_groups"),
	contactEntity("contact_group_members", "contact_group_members"),
	contactEntity("contact_notes", "contact_notes"),
	contactEntity("contact_identities", "contact_identities"),
	contactEntity("contact_referrals", "contact_referrals"),
	contactEntity("consent_events", "consent_events"),
	tableEntity("segments", "segments"),
	tableEntity("conversations", "conversations"),
	childEntity("conversation_notes", "conversation_id", "conversations"),
	childEntity("conversation_events", "conversation_id", "conversations"),
	childEntity("conversation_handoffs", "conversation_id", "conversations"),
	childEntity("team_questions", "conversation_id", "conversations"),
	// Ora's own work for a member and what it remembers of them are theirs: the
	// archive goes to the company's admins, so it says that they exist and when
	// they ran, never what a member had it do or what it remembers.
	{name: "assistant_routines", query: `SELECT jsonb_build_object('id', t.id, 'kind', t.kind, 'status', t.status, 'days', t.days, 'at_minute', t.at_minute,
		'timezone', t.timezone, 'created_at', t.created_at) FROM assistant_routines t ORDER BY t.id`},
	{name: "assistant_routine_runs", query: `SELECT jsonb_build_object('id', t.id, 'routine_id', t.routine_id, 'status', t.status, 'due_at', t.due_at,
		'finished_at', t.finished_at, 'credits', t.credits) FROM assistant_routine_runs t ORDER BY t.id`},
	{name: "assistant_memories", query: `SELECT jsonb_build_object('id', t.id, 'created_at', t.created_at, 'updated_at', t.updated_at) FROM assistant_memories t ORDER BY t.id`},
	{name: "ai_profile_suggestions", query: `SELECT to_jsonb(t) - 'tenant_id' FROM ai_profile_suggestions t ORDER BY t.id`},
	// What two members asked each other through Ora stays between the two:
	// the archive goes to the company's admins, so it lists that a question
	// was asked, never by whom, about whom or what it said.
	{name: "colleague_questions", query: `SELECT jsonb_build_object('id', t.id, 'status', t.status, 'created_at', t.created_at, 'closed_at', t.closed_at)
		FROM colleague_questions t ORDER BY t.id`},
	// A review of an answer belongs to the member who wrote the answer, who
	// has a copy of their own (docs/ANSWER_REVIEWS.md): the archive lists
	// that there is one, never whose or what it says.
	{name: "answer_reviews", query: `SELECT jsonb_build_object('id', t.id, 'created_at', t.created_at)
		FROM answer_reviews t WHERE t.status IN ('open', 'objected', 'kept') ORDER BY t.id`},
	contactEntity("messages", "messages"),
	contactEntity("auto_reply_checks", "auto_reply_checks"),
	contactEntity("auto_reply_corrections", "auto_reply_corrections"),
	{name: "media_files", query: "SELECT to_jsonb(t) FROM media_files t WHERE " + liveMedia + " ORDER BY 1"},
	tableEntity("library_assets", "media_assets"),
	tableEntity("campaigns", "campaigns"),
	contactEntity("campaign_recipients", "campaign_recipients"),
	tableEntity("campaign_events", "campaign_events"),
	tableEntity("campaign_tests", "campaign_tests"),
	tableEntity("templates", "message_templates"),
	tableEntity("template_drafts", "template_drafts"),
	tableEntity("template_tags", "template_tags"),
	{name: "template_tag_links", query: "SELECT to_jsonb(t) FROM template_tag_links t ORDER BY t.account_id, t.template_name, t.tag_id"},
	{name: "template_files", query: "SELECT to_jsonb(t) FROM template_files t ORDER BY t.account_id, t.template_name, t.language, t.slot"},
	tableEntity("template_edits", "template_edits"),
	tableEntity("quick_replies", "quick_replies"),
	tableEntity("automations", "automations"),
	contactEntity("automation_runs", "automation_runs").hiding(hideRunError),
	tableEntity("offers", "offers"),
	tableEntity("stores", "stores"),
	tableEntity("store_customers", "store_customers"),
	tableEntity("store_orders", "store_orders"),
	tableEntity("store_order_lines", "store_order_lines"),
	tableEntity("store_shipments", "store_shipments"),
	contactEntity("connected_records", "extension_contacts"),
	tableEntity("whatsapp_accounts", "whatsapp_accounts"),
	tableEntity("phone_numbers", "phone_numbers"),
	tableEntity("webhook_endpoints", "webhook_endpoints"),
	tableEntity("ai_profiles", "ai_profiles").hiding(hideProfileModel),
	childEntity("knowledge_questions", "conversation_id", "conversations"),
	tableEntity("knowledge_topics", "knowledge_topics"),
	{name: "knowledge_answers", query: `SELECT to_jsonb(t) FROM knowledge_answers t
		WHERE t.topic_id IS NULL OR t.topic_id IN (SELECT q.topic_id FROM knowledge_questions q JOIN conversations c ON c.id = q.conversation_id) ORDER BY 1`},
	tableEntity("support_tickets", "support_tickets"),
	tableEntity("support_messages", "support_messages"),
	// What a member told Messora stays between the two (the form says so):
	// the archive goes to the company's admins, so it lists that a form was
	// sent, never by whom or what it said. The company's own permission to
	// be named as a customer is there in full.
	{name: "feedback_responses", query: `SELECT jsonb_build_object('id', t.id, 'kind', t.kind, 'module', t.module, 'created_at', t.created_at)
		FROM feedback_responses t ORDER BY t.id`},
	{name: "customer_listing", query: `SELECT to_jsonb(t) FROM feedback_publications t WHERE t.kind = 'listing' ORDER BY t.id`},
	{name: "module_usage", query: `SELECT jsonb_build_object('module', t.module, 'day', t.day, 'uses', sum(t.uses))
		FROM member_module_usage t GROUP BY t.module, t.day ORDER BY t.day, t.module`},
	tableEntity("audit_log", "audit_logs").hiding(hideAuditModel),
	tableEntity("subscriptions", "subscriptions"),
	tableEntity("billing_profile", "billing_profiles"),
	tableEntity("proformas", "proformas"),
	tableEntity("invoices", "invoices"),
	tableEntity("payments", "billing_payments"),
	tableEntity("message_wallet_entries", "message_wallet_entries"),
	tableEntity("settings", "settings").hiding(hideSettingsModel),
	{name: "members", query: `SELECT jsonb_build_object('id', u.id, 'email', u.email, 'name', u.name, 'role', r.key,
		'membership_status', m.status, 'locale', u.locale, 'timezone', u.timezone, 'two_factor', u.totp_confirmed_at IS NOT NULL,
		'last_login_at', u.last_login_at, 'joined_at', m.created_at)
		FROM tenant_memberships m JOIN users u ON u.id = m.user_id JOIN roles r ON r.id = m.role_id ORDER BY m.created_at`},
}

// EntityNames are the exported data sets (tests, the help center).
func EntityNames() []string {
	out := make([]string, len(entities))
	for i, e := range entities {
		out[i] = e.name
	}
	return out
}

// secretKey reports whether a row key holds a secret that never leaves
// Messora (password hashes, tokens, sealed keys) or the tenant column.
func secretKey(k string) bool {
	k = strings.ToLower(k)
	return k == "tenant_id" || strings.Contains(k, "password") || strings.Contains(k, "secret") ||
		strings.Contains(k, "token") || strings.Contains(k, "hash") || strings.HasSuffix(k, "_enc")
}

// sanitize removes secret keys at every depth.
func sanitize(v any) any {
	switch x := v.(type) {
	case map[string]any:
		for k, val := range x {
			if secretKey(k) {
				delete(x, k)
				continue
			}
			x[k] = sanitize(val)
		}
	case []any:
		for i := range x {
			x[i] = sanitize(x[i])
		}
	}
	return v
}

// cell is a CSV cell of a JSON value; text starting like a formula is
// quoted so spreadsheets do not run it.
func cell(v any) string {
	var s string
	switch x := v.(type) {
	case nil:
		return ""
	case string:
		s = x
	case json.Number:
		return x.String()
	case bool:
		if x {
			return "true"
		}
		return "false"
	default:
		b, _ := json.Marshal(x)
		s = string(b)
	}
	if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
		return "'" + s
	}
	return s
}

func decodeRow(raw []byte, e entity) (map[string]any, error) {
	d := json.NewDecoder(bytes.NewReader(raw))
	d.UseNumber()
	var m map[string]any
	if err := d.Decode(&m); err != nil {
		return nil, err
	}
	sanitize(m)
	if e.hide != nil {
		e.hide(m)
	}
	return m, nil
}

// zipWriter adds AES-256 encrypted entries with one password.
type zipWriter struct {
	z        *zip.Writer
	password string
}

func (w *zipWriter) create(name string) (io.Writer, error) {
	return w.z.Encrypt(name, w.password, zip.AES256Encryption)
}

// writeEntity writes e as JSON (an array) and CSV and returns its rows.
func writeEntity(ctx context.Context, tx pgx.Tx, w *zipWriter, e entity) (int, error) {
	jw, err := w.create("data/" + e.name + ".json")
	if err != nil {
		return 0, err
	}
	rows, err := tx.Query(ctx, e.query)
	if err != nil {
		return 0, fmt.Errorf("%s: %w", e.name, err)
	}
	n := 0
	if _, err := io.WriteString(jw, "[\n"); err != nil {
		rows.Close()
		return 0, err
	}
	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			rows.Close()
			return 0, err
		}
		m, err := decodeRow(raw, e)
		if err != nil {
			rows.Close()
			return 0, err
		}
		b, _ := json.Marshal(m)
		if n > 0 {
			if _, err := io.WriteString(jw, ",\n"); err != nil {
				rows.Close()
				return 0, err
			}
		}
		if _, err := jw.Write(b); err != nil {
			rows.Close()
			return 0, err
		}
		n++
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, fmt.Errorf("%s: %w", e.name, err)
	}
	if _, err := io.WriteString(jw, "\n]\n"); err != nil {
		return 0, err
	}
	// The CSV: a second pass over the same snapshot (repeatable read).
	cw, err := w.create("data/" + e.name + ".csv")
	if err != nil {
		return 0, err
	}
	if _, err := cw.Write(utf8BOM); err != nil { // Excel reads UTF-8 with the BOM
		return 0, err
	}
	out := csv.NewWriter(cw)
	rows, err = tx.Query(ctx, e.query)
	if err != nil {
		return 0, fmt.Errorf("%s: %w", e.name, err)
	}
	defer rows.Close()
	var cols []string
	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			return 0, err
		}
		m, err := decodeRow(raw, e)
		if err != nil {
			return 0, err
		}
		if cols == nil {
			for k := range m {
				cols = append(cols, k)
			}
			slices.Sort(cols)
			if err := out.Write(cols); err != nil {
				return 0, err
			}
		}
		rec := make([]string, len(cols))
		for i, c := range cols {
			rec[i] = cell(m[c])
		}
		if err := out.Write(rec); err != nil {
			return 0, err
		}
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	out.Flush()
	return n, out.Error()
}

var utf8BOM = []byte{0xef, 0xbb, 0xbf}

// exportPrefix is the storage kind of the export files themselves (left
// out of the next export).
const exportPrefix = "dataexports"

// trashedFiles are the stored files of messages with contacts in the trash.
func trashedFiles(ctx context.Context, tx pgx.Tx) (map[string]bool, error) {
	rows, err := tx.Query(ctx, "SELECT t.storage_key FROM media_files t WHERE t.storage_key IS NOT NULL AND NOT "+liveMedia)
	if err != nil {
		return nil, err
	}
	keys, err := pgx.CollectRows(rows, pgx.RowTo[string])
	out := make(map[string]bool, len(keys))
	for _, k := range keys {
		out[k] = true
	}
	return out, err
}

// copyFiles adds every stored object of the company under dir, except
// hidden ones.
func copyFiles(ctx context.Context, w *zipWriter, st storage.Store, dir string, tenantID string, hidden map[string]bool) (int, error) {
	if st == nil {
		return 0, nil
	}
	prefix := storage.TenantPrefix(tenantID)
	skip := prefix + exportPrefix + "/"
	previews := prefix + storage.PreviewKind + "/" // small copies of files that are in the export
	n := 0
	err := storage.List(ctx, st, prefix, func(in storage.Info) error {
		if strings.HasPrefix(in.Key, skip) || strings.HasPrefix(in.Key, previews) || hidden[in.Key] {
			return nil
		}
		body, _, err := st.Get(ctx, in.Key)
		if errors.Is(err, storage.ErrNotFound) {
			return nil
		}
		if err != nil {
			return err
		}
		defer func() { _ = body.Close() }()
		fw, err := w.create(dir + "/" + strings.TrimPrefix(in.Key, prefix))
		if err != nil {
			return err
		}
		if _, err := io.Copy(fw, body); err != nil {
			return err
		}
		n++
		return nil
	})
	if errors.Is(err, storage.ErrListUnsupported) {
		return n, nil
	}
	return n, err
}

const readme = `Messora data export / Messora veri dışa aktarımı

data/<name>.json  every record of one kind, as a JSON array (one object per record)
data/<name>.csv   the same records as a CSV table (UTF-8)
files/private/    stored files: inbound and outbound media, imports, attachments
files/public/     public files such as the logo
manifest.json     what the export holds

data/<ad>.json    bir türün tüm kayıtları, JSON dizisi olarak
data/<ad>.csv     aynı kayıtlar CSV tablosu olarak (UTF-8)
files/private/    saklanan dosyalar: gelen ve giden medya, içe aktarmalar, ekler
files/public/     logo gibi herkese açık dosyalar
manifest.json     dışa aktarımın içeriği

Passwords, access tokens and other secrets are never exported.
Şifreler, erişim anahtarları ve diğer gizli bilgiler dışa aktarılmaz.
`

// buildExport writes the encrypted ZIP to the private store and returns its
// key and size. ctx carries the company.
func (s *Service) buildExport(ctx context.Context, r db.DataRequest, password string) (string, int64, error) {
	dir := s.o.Scratch
	if dir == "" {
		dir = os.TempDir()
	}
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return "", 0, err
	}
	f, err := os.CreateTemp(dir, "data-export-*.zip")
	if err != nil {
		return "", 0, err
	}
	defer func() { _ = f.Close(); _ = os.Remove(f.Name()) }()
	w := &zipWriter{z: zip.NewWriter(f), password: password}

	counts := map[string]int{}
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return "", 0, err
	}
	for _, e := range entities {
		n, err := writeEntity(ctx, tx, w, e)
		if err != nil {
			_ = tx.Rollback(ctx)
			return "", 0, err
		}
		counts[e.name] = n
	}
	hidden, err := trashedFiles(ctx, tx)
	_ = tx.Rollback(ctx)
	if err != nil {
		return "", 0, err
	}
	tid := r.TenantID.String()
	private, err := copyFiles(ctx, w, s.o.Private, "files/private", tid, hidden)
	if err != nil {
		return "", 0, fmt.Errorf("files: %w", err)
	}
	public, err := copyFiles(ctx, w, s.o.Public, "files/public", tid, nil)
	if err != nil {
		return "", 0, fmt.Errorf("public files: %w", err)
	}
	t, _ := s.q.GetTenant(tenant.System(ctx), r.TenantID)
	manifest, _ := json.MarshalIndent(map[string]any{
		"generated_at": s.now().UTC().Format(time.RFC3339), "request_id": r.ID,
		"workspace": map[string]any{"id": r.TenantID, "name": t.Name, "slug": t.Slug},
		"entities":  counts, "files": map[string]int{"private": private, "public": public},
		"encryption": "AES-256 (WinZip AES)",
	}, "", "  ")
	for name, body := range map[string][]byte{"manifest.json": manifest, "README.txt": []byte(readme)} {
		fw, err := w.create(name)
		if err != nil {
			return "", 0, err
		}
		if _, err := fw.Write(body); err != nil {
			return "", 0, err
		}
	}
	if err := w.z.Close(); err != nil {
		return "", 0, err
	}
	size, err := f.Seek(0, io.SeekEnd)
	if err != nil {
		return "", 0, err
	}
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return "", 0, err
	}
	key, err := storage.Key(tid, exportPrefix, "zip")
	if err != nil {
		return "", 0, err
	}
	if err := s.o.Private.Put(ctx, key, f, size, "application/zip", storage.PutOptions{}); err != nil {
		return "", 0, err
	}
	return key, size, nil
}
