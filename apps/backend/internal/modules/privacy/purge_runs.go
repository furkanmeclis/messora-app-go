package privacy

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Purges asked for in the platform admin panel. The API has no access past
// row-level security, so it only records what is asked (purge_runs); the
// worker runs it and the panel reads the outcome.

// Statuses of a purge run.
const (
	purgeCompleted = "completed"
	purgeRefused   = "refused"
	purgeFailed    = "failed"
)

const (
	// purgeStaleAfter is how long a run may take before it counts as lost.
	purgeStaleAfter = time.Hour
	// PurgeTimeout is the limit of one run.
	PurgeTimeout = purgeStaleAfter - 5*time.Minute
	// purgeCheckTTL is how long the report of a check is kept.
	purgeCheckTTL = 24 * time.Hour
)

// StartPurge records a check or a purge and hands it to the worker. A
// purge needs the target's address (company) or e-mail (account) typed in.
func (s *Service) StartPurge(ctx context.Context, req api.CreatePlatformPurgeRequest) (api.PlatformPurgeRun, error) {
	p, err := admin(ctx)
	if err != nil {
		return api.PlatformPurgeRun{}, err
	}
	c := pctx(ctx)
	kind, execute, ended := string(req.Kind), req.Execute != nil && *req.Execute, req.Ended != nil && *req.Ended
	var confirm string
	switch kind {
	case PurgeCompany:
		t, err := s.q.PurgeTargetStatus(c, req.TargetId)
		if noRows(err) {
			return api.PlatformPurgeRun{}, apperr.NotFound("Company not found.")
		}
		if err != nil {
			return api.PlatformPurgeRun{}, err
		}
		if execute && !ended && t.Status == "active" {
			return api.PlatformPurgeRun{}, apperr.Conflict("COMPANY_ACTIVE", "Suspend the company first.")
		}
		if req.TargetId == tenant.DefaultID {
			return api.PlatformPurgeRun{}, apperr.Conflict("PURGE_REFUSED", "The first company cannot be purged.")
		}
		if ended {
			// The worker checks everything again when it deletes.
			due, err := s.q.EndedWorkspaceDue(c, db.EndedWorkspaceDueParams{TenantID: req.TargetId, Now: s.now()})
			if err != nil {
				return api.PlatformPurgeRun{}, err
			}
			if !due {
				return api.PlatformPurgeRun{}, apperr.Conflict("DELETION_NOT_DUE", "The workspace runs again, or its date has not come.")
			}
		}
		confirm = t.Confirm
	case PurgeAccount:
		u, err := s.q.GetUserByID(c, req.TargetId)
		if noRows(err) {
			return api.PlatformPurgeRun{}, apperr.NotFound("Account not found.")
		}
		if err != nil {
			return api.PlatformPurgeRun{}, err
		}
		if u.IsPlatformAdmin {
			return api.PlatformPurgeRun{}, apperr.Conflict("PURGE_REFUSED", "A platform admin cannot be purged.")
		}
		if ended {
			return api.PlatformPurgeRun{}, apperr.Validation("ended", "Only for a company")
		}
		confirm = u.Email
	default:
		return api.PlatformPurgeRun{}, apperr.Validation("kind", "company or account")
	}
	if execute && !strings.EqualFold(strings.TrimSpace(deref(req.Confirm)), confirm) {
		return api.PlatformPurgeRun{}, apperr.Validation("confirm", "It does not match")
	}
	r, err := s.q.InsertPurgeRun(c, db.InsertPurgeRunParams{Kind: kind, Execute: execute, TargetID: req.TargetId, RequestedBy: &p.ID,
		IncludeAccounts: kind == PurgeCompany && (ended || (req.IncludeAccounts != nil && *req.IncludeAccounts)), Ended: ended})
	var pe *pgconn.PgError
	if errors.As(err, &pe) && pe.Code == "23505" {
		return api.PlatformPurgeRun{}, apperr.Conflict("PURGE_RUNNING", "A purge is already running.")
	}
	if err != nil {
		return api.PlatformPurgeRun{}, err
	}
	if s.o.EnqueuePurge != nil {
		if err := s.o.EnqueuePurge(ctx, r.ID); err != nil {
			// The tick starts it within a minute.
			s.o.Logger.WarnContext(ctx, "queue purge", "run_id", r.ID, "err", err)
		}
	}
	return purgeView(r), nil
}

// PurgeRun returns a run.
func (s *Service) PurgeRun(ctx context.Context, id uuid.UUID) (api.PlatformPurgeRun, error) {
	if _, err := admin(ctx); err != nil {
		return api.PlatformPurgeRun{}, err
	}
	r, err := s.q.GetPurgeRun(pctx(ctx), id)
	if noRows(err) {
		return api.PlatformPurgeRun{}, apperr.NotFound("Purge not found.")
	}
	if err != nil {
		return api.PlatformPurgeRun{}, err
	}
	return purgeView(r), nil
}

func purgeView(r db.PurgeRun) api.PlatformPurgeRun {
	v := api.PlatformPurgeRun{Id: r.ID, Kind: api.PlatformPurgeKind(r.Kind), Execute: r.Execute, IncludeAccounts: r.IncludeAccounts, Ended: r.Ended,
		TargetId: r.TargetID, Status: api.PlatformPurgeRunStatus(r.Status), CreatedAt: r.CreatedAt, FinishedAt: r.FinishedAt, Error: nonEmpty(r.Error)}
	if r.Status != purgeCompleted && r.Status != purgeRefused {
		return v
	}
	var rep PurgeReport
	if json.Unmarshal(r.Report, &rep) != nil {
		return v
	}
	out := api.PlatformPurgeReport{Tables: rep.Tables, Rows: rep.Rows, FileCount: rep.Files.Count, FileBytes: rep.Files.Bytes,
		SearchDocuments: rep.SearchDocuments, Accounts: rep.Accounts, SoleAccounts: rep.SoleAccounts, KeepsRecords: &rep.KeepsRecords, Confirm: nonEmpty(rep.Confirm),
		Blockers: make([]api.PlatformPurgeBlocker, len(rep.Blockers))}
	if out.Tables == nil {
		out.Tables = map[string]int64{}
	}
	for i, b := range rep.Blockers {
		out.Blockers[i] = api.PlatformPurgeBlocker{Code: api.PlatformPurgeBlockerCode(b.Code), Count: b.Count}
	}
	v.Report = &out
	return v
}

// RunPurge runs a recorded purge (the worker's privacy:purge). A run that
// is no longer waiting is left alone.
func (s *Service) RunPurge(ctx context.Context, id uuid.UUID) error {
	if s.sys == nil {
		return errors.New("the purge needs the system database pool")
	}
	sctx := tenant.System(ctx)
	q := db.New(s.sys)
	r, err := q.ClaimPurgeRun(sctx, id)
	if noRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	rep, err := s.Purge(ctx, PurgeRequest{Kind: r.Kind, Target: r.TargetID, Execute: r.Execute, IncludeAccounts: r.IncludeAccounts, Ended: r.Ended, Actor: r.RequestedBy})
	status, msg := purgeCompleted, ""
	switch {
	case errors.Is(err, ErrPurgeRefused):
		status = purgeRefused
	case err != nil:
		s.o.Logger.ErrorContext(ctx, "purge", "run_id", r.ID, "kind", r.Kind, "execute", r.Execute, "err", err)
		status, msg = purgeFailed, clip(err.Error(), 1000)
	}
	raw, err := json.Marshal(rep)
	if err != nil {
		return err
	}
	return q.FinishPurgeRun(context.WithoutCancel(sctx), db.FinishPurgeRunParams{ID: r.ID, Status: status, Report: raw, Error: msg})
}

// purgeTick starts the runs nobody picked up, gives up lost ones and
// removes old checks.
func (s *Service) purgeTick(ctx context.Context) (started, lost int, err error) {
	if s.sys == nil {
		return 0, 0, nil
	}
	sctx := tenant.System(ctx)
	q := db.New(s.sys)
	// The database's clock wrote these times.
	now := time.Now()
	n, err := q.FailLostPurgeRuns(sctx, ptr(now.Add(-purgeStaleAfter)))
	if err != nil {
		return 0, 0, err
	}
	if err := q.DeleteOldPurgeChecks(sctx, now.Add(-purgeCheckTTL)); err != nil {
		return 0, int(n), err
	}
	if s.o.EnqueuePurge == nil {
		return 0, int(n), nil
	}
	ids, err := q.QueuedPurgeRuns(sctx)
	if err != nil {
		return 0, int(n), err
	}
	for _, id := range ids {
		if err := s.o.EnqueuePurge(ctx, id); err != nil {
			s.o.Logger.WarnContext(ctx, "queue purge", "run_id", id, "err", err)
			continue
		}
		started++
	}
	return started, int(n), nil
}
