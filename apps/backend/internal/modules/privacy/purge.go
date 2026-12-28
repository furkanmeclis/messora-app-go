package privacy

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The permanent purge of a company or an account, on the system pool.
//
// It goes further than the erasure of a data request (erase.go), which
// keeps the tenants row and the money records and only masks accounts: a
// purge leaves no row, stored file or search document behind, only an entry
// of the platform audit log with the former ID and counts. It is meant for
// companies that never paid (tests, demos, abandoned sign-ups), so a company
// with an issued invoice or a received payment is refused: those records
// must be kept by law.
//
// The tables are found in the catalogue, not listed: every column with a
// foreign key to tenants or named …tenant_id counts, so a table added later
// is covered. Before the commit everything is counted again, and a single
// row left rolls the purge back.
//
// Nobody is told: no e-mail, no notification, no webhook delivery.

// Kinds of a purge.
const (
	PurgeCompany = "company"
	PurgeAccount = "account"
)

// PurgeRequest names what to purge.
type PurgeRequest struct {
	Kind string
	// Target is the company's or the account's ID.
	Target uuid.UUID
	// Execute deletes; otherwise the purge only reports (a dry run).
	Execute bool
	// IncludeAccounts purges the accounts whose only company is this one
	// too.
	IncludeAccounts bool
	// Ended is the approved deletion of an ended workspace (ended.go).
	Ended bool
	// Actor is the platform admin who asked (nil: the command line).
	Actor *uuid.UUID
}

// Codes of PurgeBlocker.
const (
	BlockFirstCompany  = "first_company"
	BlockCompanyActive = "company_active"
	BlockInvoices      = "issued_invoices"
	BlockPayments      = "received_payments"
	BlockPlatformAdmin = "platform_admin"
	BlockSoleOwner     = "sole_owner"
	BlockNotDue        = "not_due"
	BlockPending       = "payment_pending"
)

// PurgeBlocker is a reason the target cannot be purged.
type PurgeBlocker struct {
	Code string `json:"code"`
	// Count is how many records block (0 when it is not about records).
	Count int64 `json:"count,omitempty"`
}

// PurgeFiles counts stored files.
type PurgeFiles struct {
	Count int64 `json:"count"`
	Bytes int64 `json:"bytes"`
}

// PurgeReport is what a purge deleted, or would delete.
type PurgeReport struct {
	// Tables are the rows per table (tables without a row are left out).
	Tables map[string]int64 `json:"tables"`
	// Rows is their sum.
	Rows  int64      `json:"rows"`
	Files PurgeFiles `json:"files"`
	// SearchDocuments is nil when there is no search engine to ask.
	SearchDocuments *int64 `json:"search_documents,omitempty"`
	// Accounts are the accounts purged (with the company, or the one).
	Accounts int64 `json:"accounts"`
	// SoleAccounts are the accounts whose only company is this one, purged
	// or not.
	SoleAccounts int64          `json:"sole_accounts"`
	Blockers     []PurgeBlocker `json:"blockers"`
	// KeepsRecords: invoices, payments and accepted contracts stay (an
	// ended workspace).
	KeepsRecords bool `json:"keeps_records,omitempty"`
	// Confirm is what the admin types to confirm (a check only: it names
	// the target).
	Confirm string `json:"confirm,omitempty"`
}

// ErrPurgeRefused is wrapped by the refusal of a purge.
var ErrPurgeRefused = errors.New("the purge is refused")

// ErrPurgeNotFound is returned for a target that does not exist.
var ErrPurgeNotFound = errors.New("there is no such company or account")

var blockerText = map[string]string{
	BlockFirstCompany:  "it is the first company, the installation's own",
	BlockCompanyActive: "the company is active; suspend it first",
	BlockInvoices:      "the company has issued invoices",
	BlockPayments:      "the company has received payments",
	BlockPlatformAdmin: "the account is a platform admin",
	BlockSoleOwner:     "the account is the only owner of a company",
	BlockNotDue:        "the workspace runs again or its date has not come",
	BlockPending:       "a payment of the company is being processed",
}

// String is the blocker in words (the command line and the error).
func (b PurgeBlocker) String() string {
	if b.Count > 0 {
		return fmt.Sprintf("%s (%d)", blockerText[b.Code], b.Count)
	}
	return blockerText[b.Code]
}

func refused(bs []PurgeBlocker) error {
	parts := make([]string, len(bs))
	for i, b := range bs {
		parts[i] = b.String()
	}
	return fmt.Errorf("%w: %s", ErrPurgeRefused, strings.Join(parts, "; "))
}

// Purge reports what r would delete and, with r.Execute, deletes it.
func (s *Service) Purge(ctx context.Context, r PurgeRequest) (PurgeReport, error) {
	if s.sys == nil {
		return PurgeReport{}, errors.New("the purge needs the system database pool")
	}
	switch r.Kind {
	case PurgeCompany:
		if r.Ended {
			return s.purgeEnded(ctx, r)
		}
		return s.purgeCompany(ctx, r)
	case PurgeAccount:
		return s.purgeAccount(ctx, r)
	}
	return PurgeReport{}, fmt.Errorf("unknown purge %q", r.Kind)
}

// ── A company ──────────────────────────────────────────────────────────────

// companyBlockers are the reasons not to purge the company. lock holds its
// row until the transaction ends.
func companyBlockers(ctx context.Context, q querier, id uuid.UUID, lock bool) ([]PurgeBlocker, error) {
	stmt := `SELECT status FROM tenants WHERE id = $1`
	if lock {
		stmt += ` FOR UPDATE`
	}
	var status string
	if err := q.QueryRow(ctx, stmt, id).Scan(&status); err != nil {
		if noRows(err) {
			return nil, ErrPurgeNotFound
		}
		return nil, err
	}
	out := []PurgeBlocker{}
	if id == tenant.DefaultID {
		out = append(out, PurgeBlocker{Code: BlockFirstCompany})
	}
	if status != "suspended" && status != "deleted" {
		out = append(out, PurgeBlocker{Code: BlockCompanyActive})
	}
	for _, c := range []struct{ code, q string }{
		{BlockInvoices, `SELECT count(*) FROM invoices WHERE tenant_id = $1 AND status = 'issued'`},
		// A payment is received once it is booked, collected by PayTR or
		// matched to the company; a transfer that waits for a match counts
		// too, one the admin ignored does not.
		{BlockPayments, `SELECT (SELECT count(*) FROM billing_payments WHERE tenant_id = $1)
			+ (SELECT count(*) FROM card_payments WHERE tenant_id = $1 AND (status = 'paid' OR paid_at IS NOT NULL OR collected_kurus > 0))
			+ (SELECT count(*) FROM proformas WHERE tenant_id = $1 AND paid_kurus > 0)
			+ (SELECT count(*) FROM bank_transfers WHERE tenant_id = $1 AND status <> 'ignored')`},
	} {
		var n int64
		if err := q.QueryRow(ctx, c.q, id).Scan(&n); err != nil {
			return nil, fmt.Errorf("%s: %w", c.code, err)
		}
		if n > 0 {
			out = append(out, PurgeBlocker{Code: c.code, Count: n})
		}
	}
	return out, nil
}

func (s *Service) purgeCompany(ctx context.Context, r PurgeRequest) (PurgeReport, error) {
	sctx := tenant.System(ctx)
	blockers, err := companyBlockers(sctx, s.sys, r.Target, false)
	if err != nil {
		return PurgeReport{}, err
	}
	if !r.Execute {
		return s.checkCompany(sctx, r, blockers)
	}
	if len(blockers) > 0 {
		return PurgeReport{Blockers: blockers}, refused(blockers)
	}
	// The company closes first and its outgoing webhooks stop, so nothing
	// below tells anybody; the purge can be started again from here.
	if err := s.silence(sctx, r.Target); err != nil {
		return PurgeReport{}, fmt.Errorf("close the company: %w", err)
	}
	if s.o.Invalidate != nil {
		s.o.Invalidate()
	}
	// Messora's own WhatsApp connections leave the company's accounts (best
	// effort, as in an erasure: the routes go with the rows).
	if s.o.Disconnect != nil {
		if err := s.o.Disconnect(tenant.WithID(ctx, r.Target)); err != nil {
			s.o.Logger.WarnContext(ctx, "disconnect whatsapp before a purge", "err", err)
		}
	}
	// Files and search documents go before the rows: while the company
	// exists a failed purge can be started again.
	rep := PurgeReport{Tables: map[string]int64{}, Blockers: []PurgeBlocker{}}
	keys, err := s.linkedFiles(sctx, s.sys, r.Target)
	if err != nil {
		return rep, err
	}
	if rep.Files, err = s.countFiles(ctx, r.Target, keys); err != nil {
		return rep, fmt.Errorf("files: %w", err)
	}
	if rep.SearchDocuments, err = s.countSearch(ctx, r.Target); err != nil {
		return rep, fmt.Errorf("search documents: %w", err)
	}
	if err := s.deleteFiles(ctx, r.Target, keys); err != nil {
		return rep, fmt.Errorf("files: %w", err)
	}
	if s.o.Search != nil {
		if err := s.o.Search.PurgeTenant(ctx, r.Target, true); err != nil {
			return rep, fmt.Errorf("search documents: %w", err)
		}
	}

	tx, err := s.sys.Begin(sctx)
	if err != nil {
		return rep, err
	}
	defer func() { _ = tx.Rollback(sctx) }()
	// Checked again under the lock: a payment may have arrived.
	if blockers, err = companyBlockers(sctx, tx, r.Target, true); err != nil {
		return rep, err
	}
	if len(blockers) > 0 {
		rep.Blockers = blockers
		return rep, refused(blockers)
	}
	accounts, err := soleAccounts(sctx, tx, r.Target)
	if err != nil {
		return rep, err
	}
	rep.SoleAccounts = int64(len(accounts))
	if !r.IncludeAccounts {
		accounts = nil
	}
	rep.Accounts = int64(len(accounts))
	if rep.Tables, err = countCompany(sctx, tx, r.Target); err != nil {
		return rep, err
	}
	if err := addAccountCounts(sctx, tx, rep.Tables, accounts, &r.Target); err != nil {
		return rep, err
	}
	rep.sum()
	var revoke func(ctx context.Context)
	if s.o.Revocations != nil && len(accounts) > 0 {
		if revoke, err = s.o.Revocations(ctx, accountIDs(accounts)); err != nil {
			return rep, fmt.Errorf("sign-in authorizations: %w", err)
		}
	}
	if err := deleteCompany(sctx, tx, r.Target); err != nil {
		return rep, err
	}
	for _, a := range accounts {
		if err := deleteAccount(sctx, tx, a); err != nil {
			return rep, err
		}
	}
	if err := purgeAudit(sctx, tx, r, "tenant", rep); err != nil {
		return rep, err
	}
	if err := tx.Commit(sctx); err != nil {
		return rep, err
	}
	if revoke != nil {
		revoke(ctx)
	}
	if s.o.Invalidate != nil {
		s.o.Invalidate()
	}
	// Once more, for what a job wrote while the rows were deleted.
	if err := s.deleteFiles(ctx, r.Target, nil); err != nil {
		s.o.Logger.WarnContext(ctx, "files after a purge", "target", r.Target, "err", err)
	}
	if s.o.Search != nil {
		if err := s.o.Search.PurgeTenant(ctx, r.Target, false); err != nil {
			s.o.Logger.WarnContext(ctx, "search documents after a purge", "target", r.Target, "err", err)
		}
	}
	return rep, nil
}

// checkCompany is the dry run: it only reads.
func (s *Service) checkCompany(sctx context.Context, r PurgeRequest, blockers []PurgeBlocker) (PurgeReport, error) {
	rep := PurgeReport{Blockers: blockers}
	tx, err := s.sys.BeginTx(sctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return rep, err
	}
	defer func() { _ = tx.Rollback(sctx) }()
	if err := tx.QueryRow(sctx, `SELECT coalesce((SELECT hostname FROM tenant_domains WHERE tenant_id = t.id AND is_primary), t.slug)
		FROM tenants t WHERE t.id = $1`, r.Target).Scan(&rep.Confirm); err != nil {
		return rep, err
	}
	accounts, err := soleAccounts(sctx, tx, r.Target)
	if err != nil {
		return rep, err
	}
	rep.SoleAccounts = int64(len(accounts))
	if !r.IncludeAccounts {
		accounts = nil
	}
	rep.Accounts = int64(len(accounts))
	if rep.Tables, err = countCompany(sctx, tx, r.Target); err != nil {
		return rep, err
	}
	if err := addAccountCounts(sctx, tx, rep.Tables, accounts, &r.Target); err != nil {
		return rep, err
	}
	rep.sum()
	keys, err := s.linkedFiles(sctx, tx, r.Target)
	if err != nil {
		return rep, err
	}
	if rep.Files, err = s.countFiles(sctx, r.Target, keys); err != nil {
		return rep, fmt.Errorf("files: %w", err)
	}
	if rep.SearchDocuments, err = s.countSearch(sctx, r.Target); err != nil {
		// The count is information only: the check goes on without it.
		s.o.Logger.WarnContext(sctx, "count search documents", "err", err)
		rep.SearchDocuments = nil
	}
	return rep, nil
}

// silence closes the company and stops what it would still send.
func (s *Service) silence(ctx context.Context, id uuid.UUID) error {
	tx, err := s.sys.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	for _, q := range []string{
		`UPDATE tenants SET status = 'deleted', deleted_at = coalesce(deleted_at, now()), updated_at = now() WHERE id = $1`,
		`UPDATE webhook_endpoints SET active = false, updated_at = now() WHERE tenant_id = $1`,
		`DELETE FROM webhook_deliveries WHERE tenant_id = $1`,
		// Leaving Meta lets messages that waited for a lost connection go
		// on; a disabled account has none waiting.
		`UPDATE whatsapp_accounts SET status = 'disabled', updated_at = now() WHERE tenant_id = $1 AND status = 'disconnected'`,
		`DELETE FROM outbox_events WHERE tenant_id = $1`,
	} {
		if _, err := tx.Exec(ctx, q, id); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// linkedStatements delete the platform's rows about the company that a
// tenant column alone does not reach ($1 is the company).
var linkedStatements = []struct{ table, where string }{
	// E-mails of tickets without a company of their own that an admin
	// linked to this one (the tickets go with linked_tenant_id).
	{"support_inbound_emails", `ticket_id IN (SELECT id FROM support_tickets WHERE linked_tenant_id = $1 OR tenant_id = $1)`},
	{"support_messages", `tenant_id IS NULL AND ticket_id IN (SELECT id FROM support_tickets WHERE linked_tenant_id = $1)`},
	{"support_attachments", `tenant_id IS NULL AND ticket_id IN (SELECT id FROM support_tickets WHERE linked_tenant_id = $1)`},
	{"partner_application_events", `application_id IN (SELECT id FROM partner_applications WHERE tenant_id = $1)`},
	{"platform_audit_logs", `tenant_id IS DISTINCT FROM $1 AND entity_id = $1`},
	{"purge_runs", `target_id = $1 AND NOT execute`},
}

// tenantRefs returns every table with a reference to a company and its
// columns: a foreign key to tenants, or a column named …tenant_id.
func tenantRefs(ctx context.Context, q querier) (map[string][]string, error) {
	return refs(ctx, q, `SELECT c.relname, a.attname FROM pg_class c
		JOIN pg_namespace n ON n.oid = c.relnamespace
		JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
		WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition AND a.atttypid = 'uuid'::regtype
		  AND (a.attname LIKE '%tenant\_id' OR EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f'
			AND k.confrelid = 'public.tenants'::regclass AND k.conkey = ARRAY[a.attnum]))
		ORDER BY 1, 2`)
}

func refs(ctx context.Context, q querier, stmt string) (map[string][]string, error) {
	rows, err := q.Query(ctx, stmt)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string][]string{}
	for rows.Next() {
		var t, c string
		if err := rows.Scan(&t, &c); err != nil {
			return nil, err
		}
		out[t] = append(out[t], c)
	}
	return out, rows.Err()
}

// anyOf is the condition that one of columns is $1.
func anyOf(columns []string) string {
	parts := make([]string, len(columns))
	for i, c := range columns {
		parts[i] = pgx.Identifier{c}.Sanitize() + " = $1"
	}
	return "(" + strings.Join(parts, " OR ") + ")"
}

func ident(table string) string { return pgx.Identifier{table}.Sanitize() }

// countCompany counts the rows a purge of the company deletes, per table.
func countCompany(ctx context.Context, q querier, id uuid.UUID) (map[string]int64, error) {
	tables, err := tenantRefs(ctx, q)
	if err != nil {
		return nil, err
	}
	// An ignored bank transfer only loses its link: it was not the
	// company's payment.
	delete(tables, "bank_transfers")
	out := map[string]int64{"tenants": 1}
	for _, t := range slices.Sorted(maps.Keys(tables)) {
		if err := addCount(ctx, q, out, t, anyOf(tables[t]), id); err != nil {
			return nil, err
		}
	}
	for _, l := range linkedStatements {
		if err := addCount(ctx, q, out, l.table, l.where, id); err != nil {
			return nil, err
		}
	}
	return out, nil
}

func addCount(ctx context.Context, q querier, out map[string]int64, table, where string, args ...any) error {
	var n int64
	if err := q.QueryRow(ctx, "SELECT count(*) FROM "+ident(table)+" WHERE "+where, args...).Scan(&n); err != nil {
		return fmt.Errorf("count %s: %w", table, err)
	}
	if n > 0 {
		out[table] += n
	}
	return nil
}

// deleteCompany deletes the company with every row about it, and checks
// that none is left.
func deleteCompany(ctx context.Context, tx pgx.Tx, id uuid.UUID) error {
	if _, err := tx.Exec(ctx, `UPDATE bank_transfers SET tenant_id = NULL, updated_at = now() WHERE tenant_id = $1 AND status = 'ignored'`, id); err != nil {
		return fmt.Errorf("bank transfers: %w", err)
	}
	for _, l := range linkedStatements {
		if _, err := tx.Exec(ctx, "DELETE FROM "+ident(l.table)+" WHERE "+l.where, id); err != nil {
			return fmt.Errorf("delete %s: %w", l.table, err)
		}
	}
	tables, err := tenantRefs(ctx, tx)
	if err != nil {
		return err
	}
	pending := slices.Sorted(maps.Keys(tables))
	// Deleting some rows queues others (the search queue is filled by
	// triggers), so the tables are counted again until none has a row.
	for range 5 {
		if err := deleteWhere(ctx, tx, pending, func(t string) string { return anyOf(tables[t]) }, id); err != nil {
			return err
		}
		if pending, err = tablesLeft(ctx, tx, tables, id); err != nil {
			return err
		}
		if len(pending) == 0 {
			break
		}
	}
	if len(pending) > 0 {
		return fmt.Errorf("rows are left in %s", strings.Join(pending, ", "))
	}
	if _, err := tx.Exec(ctx, `DELETE FROM tenants WHERE id = $1`, id); err != nil {
		return fmt.Errorf("delete tenants: %w", err)
	}
	return nil
}

func tablesLeft(ctx context.Context, q querier, tables map[string][]string, id uuid.UUID) ([]string, error) {
	var left []string
	for _, t := range slices.Sorted(maps.Keys(tables)) {
		var has bool
		if err := q.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM "+ident(t)+" WHERE "+anyOf(tables[t])+")", id).Scan(&has); err != nil {
			return nil, fmt.Errorf("check %s: %w", t, err)
		}
		if has {
			left = append(left, t)
		}
	}
	return left, nil
}

// deleteWhere deletes the rows of tables that match where(table). A table
// whose rows are still referenced (a foreign key without cascade) is tried
// again after the others, until a round makes no progress.
func deleteWhere(ctx context.Context, tx pgx.Tx, tables []string, where func(table string) string, id uuid.UUID) error {
	pending := slices.Clone(tables)
	for len(pending) > 0 {
		var later []string
		var last error
		for _, t := range pending {
			sp, err := tx.Begin(ctx)
			if err != nil {
				return err
			}
			if _, err := sp.Exec(ctx, "DELETE FROM "+ident(t)+" WHERE "+where(t), id); err != nil {
				_ = sp.Rollback(ctx)
				var pe *pgconn.PgError
				if errors.As(err, &pe) && (pe.Code == "23503" || pe.Code == "23001") { // still referenced
					later, last = append(later, t), err
					continue
				}
				return fmt.Errorf("delete %s: %w", t, err)
			}
			if err := sp.Commit(ctx); err != nil {
				return err
			}
		}
		if len(later) == len(pending) {
			return fmt.Errorf("delete %s: %w", strings.Join(later, ", "), last)
		}
		pending = later
	}
	return nil
}

// ── Files and search ───────────────────────────────────────────────────────

// linkedFiles are the keys of files outside the company's prefix: the
// attachments of e-mail tickets linked to it (t/platform/…).
func (s *Service) linkedFiles(ctx context.Context, q querier, id uuid.UUID) ([]storedFile, error) {
	rows, err := q.Query(ctx, `SELECT a.storage_key, a.size_bytes FROM support_attachments a JOIN support_tickets t ON t.id = a.ticket_id
		WHERE t.linked_tenant_id = $1 AND a.tenant_id IS NULL`, id)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[storedFile])
}

type storedFile struct {
	Key  string
	Size int64
}

// platformFiles is the storage prefix segment of files without a company
// (support.platformOwner).
const platformFiles = "platform"

func (s *Service) deleteLinked(ctx context.Context, files []storedFile) error {
	if s.o.Private == nil {
		return nil
	}
	ctx = storage.WithTenant(ctx, platformFiles)
	for _, f := range files {
		if storage.CheckTenantKey(platformFiles, f.Key) != nil {
			continue
		}
		if err := s.o.Private.Delete(ctx, f.Key); err != nil && !errors.Is(err, storage.ErrNotFound) {
			return err
		}
	}
	return nil
}

func (s *Service) deleteFiles(ctx context.Context, id uuid.UUID, linked []storedFile) error {
	if err := s.deleteLinked(ctx, linked); err != nil {
		return err
	}
	tctx := tenant.WithID(ctx, id)
	for _, st := range []storage.Store{s.o.Private, s.o.Public} {
		if err := purgeFiles(tctx, st, id.String(), nil); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) countFiles(ctx context.Context, id uuid.UUID, linked []storedFile) (PurgeFiles, error) {
	var out PurgeFiles
	for _, f := range linked {
		out.Count++
		out.Bytes += f.Size
	}
	tctx := tenant.WithID(ctx, id)
	for _, st := range []storage.Store{s.o.Private, s.o.Public} {
		if st == nil {
			continue
		}
		err := storage.List(tctx, st, storage.TenantPrefix(id.String()), func(in storage.Info) error {
			out.Count++
			out.Bytes += in.Size
			return nil
		})
		if err != nil && !errors.Is(err, storage.ErrListUnsupported) {
			return out, err
		}
	}
	return out, nil
}

func (s *Service) countSearch(ctx context.Context, id uuid.UUID) (*int64, error) {
	if s.o.Search == nil {
		return nil, nil
	}
	n, err := s.o.Search.CountTenant(ctx, id)
	if err != nil {
		return nil, err
	}
	return &n, nil
}

// ── The record ─────────────────────────────────────────────────────────────

func (r *PurgeReport) sum() {
	r.Rows = 0
	for _, n := range r.Tables {
		r.Rows += n
	}
}

// purgeAudit records the purge in the platform's audit log: the former ID,
// who asked (an ID) and counts, nothing that names the company or a person.
func purgeAudit(ctx context.Context, tx pgx.Tx, r PurgeRequest, entity string, rep PurgeReport) error {
	changes, err := json.Marshal(map[string]any{"rows": rep.Rows, "tables": rep.Tables, "files": rep.Files.Count, "accounts": rep.Accounts,
		"from": map[bool]string{true: "panel", false: "cli"}[r.Actor != nil], "ended": r.Ended, "kept_records": rep.KeepsRecords})
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `INSERT INTO platform_audit_logs (actor_id, action, entity_type, entity_id, changes) VALUES ($1, $2, $3, $4, $5)`,
		r.Actor, entity+".purged", entity, r.Target, changes)
	return err
}

// querier is a pool or a transaction.
type querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}
