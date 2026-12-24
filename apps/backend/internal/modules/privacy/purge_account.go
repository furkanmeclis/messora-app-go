package privacy

import (
	"context"
	"fmt"
	"maps"
	"slices"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The permanent purge of an account: the person's row with everything that
// hangs on it (memberships, sessions, sign-in methods, devices), what names
// them outside a foreign key (by ID or by e-mail address) and, afterwards,
// their Sign in with Apple authorization. What the person made in a company
// stays the company's, without its author, as in an account deletion.

// purgedAccount is an account to purge.
type purgedAccount struct {
	ID    uuid.UUID
	Email string
}

func accountIDs(as []purgedAccount) []uuid.UUID {
	out := make([]uuid.UUID, len(as))
	for i, a := range as {
		out[i] = a.ID
	}
	return out
}

// soleAccounts are the accounts that belong to this company only. An erased
// company has no members left: there they are the masked accounts its kept
// records still point at. Platform admins never count.
func soleAccounts(ctx context.Context, q querier, id uuid.UUID) ([]purgedAccount, error) {
	rows, err := q.Query(ctx, `SELECT u.id, u.email::text FROM users u
		WHERE NOT u.is_platform_admin
		  AND NOT EXISTS (SELECT 1 FROM tenant_memberships o WHERE o.user_id = u.id AND o.tenant_id <> $1)
		  AND (EXISTS (SELECT 1 FROM tenant_memberships m WHERE m.user_id = u.id AND m.tenant_id = $1)
			OR (u.email::text LIKE 'erased-%@invalid.messora' AND (
				EXISTS (SELECT 1 FROM data_requests d WHERE d.tenant_id = $1 AND d.requested_by = u.id)
				OR EXISTS (SELECT 1 FROM audit_logs a WHERE a.tenant_id = $1 AND a.actor_id = u.id))))
		ORDER BY u.id`, id)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[purgedAccount])
}

// ownTickets are the e-mail tickets without a company the person wrote.
const ownTickets = `tenant_id IS NULL AND (linked_user_id = $1 OR lower(requester_email) = lower($2))`

// accountLinked are the rows about the account outside a user reference
// ($1 is the account, $2 its e-mail address), in the order they go.
var accountLinked = []struct{ table, where string }{
	{"support_inbound_emails", `$1::uuid IS NOT NULL AND (lower(from_email) = lower($2) OR ticket_id IN (SELECT id FROM support_tickets WHERE ` + ownTickets + `))`},
	{"support_attachments", `ticket_id IN (SELECT id FROM support_tickets WHERE ` + ownTickets + `)`},
	{"support_messages", `ticket_id IN (SELECT id FROM support_tickets WHERE ` + ownTickets + `)`},
	{"support_tickets", ownTickets},
	{"user_invitations", `$1::uuid IS NOT NULL AND lower(email::text) = lower($2)`},
	{"account_deletions", `user_id <> $1 AND lower(email) = lower($2)`},
	// An application for the provider programme that opened no workspace.
	{"partner_applications", `$1::uuid IS NOT NULL AND tenant_id IS NULL AND lower(email) = lower($2)`},
	// The security log's entries about the person; the ones they made in a
	// company keep the former ID only.
	{"audit_logs", `entity_id = $1 OR strpos(lower(changes::text), lower($2)) > 0`},
	{"platform_audit_logs", `entity_id = $1 AND $2::text IS NOT NULL`},
	{"purge_runs", `target_id = $1 AND NOT execute AND $2::text IS NOT NULL`},
}

// accountMasks clear the person's name and address where the row belongs
// to somebody else ($1 is the account, $2 its e-mail address).
var accountMasks = []string{
	`UPDATE support_tickets SET requester_email = NULL, requester_name = NULL WHERE created_by = $1 OR lower(requester_email) = lower($2)`,
	`UPDATE data_requests SET requester_email = 'anonymized@invalid', requester_name = '', declared_ip = NULL, declared_user_agent = ''
	 WHERE requested_by = $1 OR lower(requester_email) = lower($2)`,
	`UPDATE data_request_events SET actor_name = '' WHERE actor_id = $1 AND $2::text IS NOT NULL`,
	`UPDATE partner_applications SET contact_name = 'Anonymized', email = 'erased-' || id::text || '@invalid.messora', phone = '-',
		submitted_ip = NULL, submitted_user_agent = '', updated_at = now()
	 WHERE $1::uuid IS NOT NULL AND lower(email) = lower($2)`,
	`UPDATE platform_audit_logs SET actor_email = NULL WHERE actor_id = $1 OR lower(actor_email) = lower($2)`,
	`UPDATE platform_audit_logs SET changes = '{}'::jsonb WHERE $1::uuid IS NOT NULL AND strpos(lower(changes::text), lower($2)) > 0`,
}

// userRefs returns the tables that hold rows of an account and their
// columns: a cascading foreign key to users, or a uuid column user_id
// without one.
func userRefs(ctx context.Context, q querier) (map[string][]string, error) {
	return refs(ctx, q, `SELECT c.relname, a.attname FROM pg_class c
		JOIN pg_namespace n ON n.oid = c.relnamespace
		JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
		LEFT JOIN pg_constraint k ON k.conrelid = c.oid AND k.contype = 'f' AND k.confrelid = 'public.users'::regclass
			AND k.conkey = ARRAY[a.attnum]
		WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition AND a.atttypid = 'uuid'::regtype
		  AND (k.confdeltype = 'c' OR (k.oid IS NULL AND a.attname = 'user_id'))
		GROUP BY 1, 2 ORDER BY 1, 2`)
}

// addAccountCounts adds the rows a purge of the accounts deletes to out;
// rows of company (purged with them) are counted already.
func addAccountCounts(ctx context.Context, q querier, out map[string]int64, accounts []purgedAccount, company *uuid.UUID) error {
	if len(accounts) == 0 {
		return nil
	}
	users, err := userRefs(ctx, q)
	if err != nil {
		return err
	}
	tenants, err := tenantRefs(ctx, q)
	if err != nil {
		return err
	}
	// $3 is the company; the condition always uses it, so the statements
	// share their arguments.
	others := func(table string) string {
		cond := " AND ($3::uuid IS NULL OR TRUE)"
		for _, c := range tenants[table] {
			cond += " AND " + ident(c) + " IS DISTINCT FROM $3::uuid"
		}
		return cond
	}
	for _, a := range accounts {
		out["users"]++
		for _, t := range slices.Sorted(maps.Keys(users)) {
			where := anyOf(users[t]) + " AND $2::text IS NOT NULL" + others(t)
			if err := addCount(ctx, q, out, t, where, a.ID, a.Email, company); err != nil {
				return err
			}
		}
		for _, l := range accountLinked {
			if err := addCount(ctx, q, out, l.table, "("+l.where+")"+others(l.table), a.ID, a.Email, company); err != nil {
				return err
			}
		}
	}
	return nil
}

// deleteAccount deletes the account with every row about it.
func deleteAccount(ctx context.Context, tx pgx.Tx, a purgedAccount) error {
	for _, l := range accountLinked {
		if _, err := tx.Exec(ctx, "DELETE FROM "+ident(l.table)+" WHERE "+l.where, a.ID, a.Email); err != nil {
			return fmt.Errorf("delete %s of an account: %w", l.table, err)
		}
	}
	for _, q := range accountMasks {
		if _, err := tx.Exec(ctx, q, a.ID, a.Email); err != nil {
			return fmt.Errorf("mask an account: %w", err)
		}
	}
	users, err := userRefs(ctx, tx)
	if err != nil {
		return err
	}
	// Their API keys stop working, as in an account deletion.
	if _, err := tx.Exec(ctx, `UPDATE api_keys SET revoked_at = now() WHERE created_by = $1 AND revoked_at IS NULL`, a.ID); err != nil {
		return err
	}
	if err := deleteWhere(ctx, tx, slices.Sorted(maps.Keys(users)), func(t string) string { return anyOf(users[t]) }, a.ID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM users WHERE id = $1`, a.ID); err != nil {
		return fmt.Errorf("delete users: %w", err)
	}
	left, err := tablesLeft(ctx, tx, users, a.ID)
	if err != nil {
		return err
	}
	if len(left) > 0 {
		return fmt.Errorf("rows of an account are left in %v", left)
	}
	return nil
}

// accountBlockers are the reasons not to purge the account. lock holds its
// row until the transaction ends.
func accountBlockers(ctx context.Context, q querier, id uuid.UUID, lock bool) (purgedAccount, []PurgeBlocker, error) {
	stmt := `SELECT email::text, is_platform_admin FROM users WHERE id = $1`
	if lock {
		stmt += ` FOR UPDATE`
	}
	a := purgedAccount{ID: id}
	var admin bool
	if err := q.QueryRow(ctx, stmt, id).Scan(&a.Email, &admin); err != nil {
		if noRows(err) {
			return a, nil, ErrPurgeNotFound
		}
		return a, nil, err
	}
	out := []PurgeBlocker{}
	if admin {
		out = append(out, PurgeBlocker{Code: BlockPlatformAdmin})
	}
	// A company that goes on must keep an owner.
	var owned int64
	if err := q.QueryRow(ctx, `SELECT count(*) FROM tenant_memberships m JOIN roles r ON r.id = m.role_id JOIN tenants t ON t.id = m.tenant_id
		WHERE m.user_id = $1 AND r.key = 'owner' AND t.status <> 'deleted'
		  AND NOT EXISTS (SELECT 1 FROM tenant_memberships o JOIN roles x ON x.id = o.role_id
			WHERE o.tenant_id = m.tenant_id AND o.user_id <> $1 AND x.key = 'owner' AND o.status = 'active')`, id).Scan(&owned); err != nil {
		return a, nil, err
	}
	if owned > 0 {
		out = append(out, PurgeBlocker{Code: BlockSoleOwner, Count: owned})
	}
	return a, out, nil
}

func (s *Service) purgeAccount(ctx context.Context, r PurgeRequest) (PurgeReport, error) {
	sctx := tenant.System(ctx)
	rep := PurgeReport{Tables: map[string]int64{}, Blockers: []PurgeBlocker{}, Accounts: 1, SoleAccounts: 1}
	opts := pgx.TxOptions{}
	if !r.Execute {
		opts = pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly}
	}
	tx, err := s.sys.BeginTx(sctx, opts)
	if err != nil {
		return rep, err
	}
	defer func() { _ = tx.Rollback(sctx) }()
	a, blockers, err := accountBlockers(sctx, tx, r.Target, r.Execute)
	if err != nil {
		return rep, err
	}
	rep.Blockers = blockers
	if r.Execute && len(blockers) > 0 {
		return rep, refused(blockers)
	}
	if err := addAccountCounts(sctx, tx, rep.Tables, []purgedAccount{a}, nil); err != nil {
		return rep, err
	}
	rep.sum()
	rows, err := tx.Query(sctx, `SELECT storage_key, size_bytes FROM support_attachments
		WHERE tenant_id IS NULL AND ticket_id IN (SELECT id FROM support_tickets WHERE `+ownTickets+`)`, a.ID, a.Email)
	if err != nil {
		return rep, err
	}
	files, err := pgx.CollectRows(rows, pgx.RowToStructByPos[storedFile])
	if err != nil {
		return rep, err
	}
	for _, f := range files {
		rep.Files.Count++
		rep.Files.Bytes += f.Size
	}
	if !r.Execute {
		rep.Confirm = a.Email
		return rep, nil
	}
	var revoke func(ctx context.Context)
	if s.o.Revocations != nil {
		if revoke, err = s.o.Revocations(ctx, []uuid.UUID{a.ID}); err != nil {
			return rep, fmt.Errorf("sign-in authorizations: %w", err)
		}
	}
	if err := s.deleteLinked(ctx, files); err != nil {
		return rep, fmt.Errorf("files: %w", err)
	}
	if err := deleteAccount(sctx, tx, a); err != nil {
		return rep, err
	}
	if err := purgeAudit(sctx, tx, r, "user", rep); err != nil {
		return rep, err
	}
	if err := tx.Commit(sctx); err != nil {
		return rep, err
	}
	if revoke != nil {
		revoke(ctx)
	}
	return rep, nil
}
