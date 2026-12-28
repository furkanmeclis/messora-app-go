package privacy

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Ended workspaces (docs/PURGE.md "Ended workspaces"): the billing job warns
// a workspace whose trial or subscription ended and writes its date
// (workspace_deletions). Once the date passed, a platform admin approves the
// deletion of that one workspace; nothing here runs by itself.
//
// A workspace that never paid is purged. One with invoices, payments or
// accepted contracts is erased like a company's own deletion request
// (erase.go), which keeps those records.

// WorkspaceDeletions lists the ended workspaces.
func (s *Service) WorkspaceDeletions(ctx context.Context) ([]api.PlatformWorkspaceDeletion, error) {
	if _, err := admin(ctx); err != nil {
		return nil, err
	}
	rows, err := s.q.ListWorkspaceDeletions(pctx(ctx), s.now())
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformWorkspaceDeletion, len(rows))
	for i, r := range rows {
		out[i] = api.PlatformWorkspaceDeletion{TenantId: r.TenantID, Name: r.Name, Slug: r.Slug, Reason: api.PlatformWorkspaceDeletionReason(r.Reason),
			EndedAt: r.EndedAt, DeleteAfter: r.DeleteAfter, Due: r.Due, WarnedAt: r.WarnedAt, RemindedAt: r.RemindedAt, KeepsRecords: r.KeepsRecords}
		if r.RunStatus != "" {
			st := api.PlatformWorkspaceDeletionRunStatus(r.RunStatus)
			out[i].RunStatus = &st
		}
	}
	return out, nil
}

// endedBlockers are the reasons not to delete the ended workspace now.
// lock holds the company's row until the transaction ends: a payment and a
// plan change take the same lock first.
func (s *Service) endedBlockers(ctx context.Context, q db.DBTX, id uuid.UUID, lock bool) ([]PurgeBlocker, error) {
	stmt := `SELECT id FROM tenants WHERE id = $1`
	if lock {
		stmt += ` FOR UPDATE`
	}
	if err := q.QueryRow(ctx, stmt, id).Scan(&id); err != nil {
		if noRows(err) {
			return nil, ErrPurgeNotFound
		}
		return nil, err
	}
	out := []PurgeBlocker{}
	if id == tenant.DefaultID {
		out = append(out, PurgeBlocker{Code: BlockFirstCompany})
	}
	due, err := db.New(q).EndedWorkspaceDue(ctx, db.EndedWorkspaceDueParams{TenantID: id, Now: s.now()})
	if err != nil {
		return nil, err
	}
	if !due {
		out = append(out, PurgeBlocker{Code: BlockNotDue})
	}
	// Money on its way: a card payment without an answer yet, a transfer
	// with a reference of the company that waits for the admin, a proforma paid in part.
	var n int64
	if err := q.QueryRow(ctx, `SELECT (SELECT count(*) FROM card_payments WHERE tenant_id = $1 AND status = 'pending' AND created_at > now() - interval '1 day')
		+ (SELECT count(*) FROM bank_transfers b WHERE b.status = 'unmatched' AND (b.tenant_id = $1 OR EXISTS (SELECT 1 FROM proformas p
			WHERE p.tenant_id = $1 AND (p.id = b.suggested_proforma_id OR p.reference = b.reference))))
		+ (SELECT count(*) FROM proformas WHERE tenant_id = $1 AND status = 'partially_paid')`, id).Scan(&n); err != nil {
		return nil, err
	}
	if n > 0 {
		out = append(out, PurgeBlocker{Code: BlockPending, Count: n})
	}
	return out, nil
}

// keepsRecords: the workspace has records the law requires to be kept.
func keepsRecords(ctx context.Context, q querier, id uuid.UUID) (keeps bool, err error) {
	blockers, err := companyBlockers(ctx, q, id, false)
	if err != nil {
		return false, err
	}
	for _, b := range blockers {
		if b.Code == BlockInvoices || b.Code == BlockPayments {
			return true, nil
		}
	}
	err = q.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM contract_acceptances WHERE tenant_id = $1) OR EXISTS (SELECT 1 FROM invoices WHERE tenant_id = $1)`, id).Scan(&keeps)
	return keeps, err
}

func (s *Service) purgeEnded(ctx context.Context, r PurgeRequest) (PurgeReport, error) {
	sctx := tenant.System(ctx)
	r.IncludeAccounts = true
	if !r.Execute {
		blockers, err := s.endedBlockers(sctx, s.sys, r.Target, false)
		if err != nil {
			return PurgeReport{}, err
		}
		rep, err := s.checkCompany(sctx, r, blockers)
		if err != nil {
			return rep, err
		}
		return s.withKept(sctx, r.Target, rep)
	}
	keeps, blockers, err := s.closeEnded(sctx, r.Target)
	if err != nil {
		return PurgeReport{}, err
	}
	if len(blockers) > 0 {
		return PurgeReport{Blockers: blockers}, refused(blockers)
	}
	if s.o.Invalidate != nil {
		s.o.Invalidate()
	}
	if !keeps {
		return s.purgeCompany(ctx, r)
	}
	rep, err := s.checkCompany(sctx, r, []PurgeBlocker{})
	if err != nil {
		return rep, err
	}
	if rep, err = s.withKept(sctx, r.Target, rep); err != nil {
		return rep, err
	}
	rep.Confirm = ""
	if err := s.erase(ctx, db.DataRequest{ID: uuid.New(), TenantID: r.Target, Kind: KindDelete}); err != nil {
		return rep, err
	}
	return rep, s.auditErased(sctx, r, rep)
}

// closeEnded checks everything once more under the lock and closes the
// workspace, so nothing can be bought between here and the deletion. A
// deletion that fails afterwards can be approved again.
func (s *Service) closeEnded(ctx context.Context, id uuid.UUID) (keeps bool, blockers []PurgeBlocker, err error) {
	tx, err := s.sys.Begin(ctx)
	if err != nil {
		return false, nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if blockers, err = s.endedBlockers(ctx, tx, id, true); err != nil || len(blockers) > 0 {
		return false, blockers, err
	}
	if keeps, err = keepsRecords(ctx, tx, id); err != nil {
		return false, nil, err
	}
	if _, err := tx.Exec(ctx, `UPDATE tenants SET status = 'deleted', deleted_at = coalesce(deleted_at, now()), updated_at = now() WHERE id = $1`, id); err != nil {
		return false, nil, err
	}
	return keeps, nil, tx.Commit(ctx)
}

// withKept takes the records that stay out of the report.
func (s *Service) withKept(ctx context.Context, id uuid.UUID, rep PurgeReport) (PurgeReport, error) {
	keeps, err := keepsRecords(ctx, s.sys, id)
	if err != nil || !keeps {
		return rep, err
	}
	rep.KeepsRecords = true
	for _, t := range retained {
		delete(rep.Tables, t)
	}
	// Accounts are masked and closed, their row stays.
	delete(rep.Tables, "users")
	rep.sum()
	return rep, nil
}

func (s *Service) auditErased(ctx context.Context, r PurgeRequest, rep PurgeReport) error {
	err := pgx.BeginFunc(ctx, s.sys, func(tx pgx.Tx) error { return purgeAudit(ctx, tx, r, "tenant", rep) })
	if err != nil {
		return errors.Join(errors.New("the data is deleted; the audit entry is missing"), fmt.Errorf("audit: %w", err))
	}
	return nil
}
