package privacy

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// TickResult is what one run of the platform job did.
type TickResult struct {
	Started, Retried, Failed, Expired, Alerted int
	// Accounts is what the account erasures did.
	Accounts AccountTickResult
	// Purges are the purge runs started, LostPurges the ones given up.
	Purges, LostPurges int
	// ContactExports are the files of one person's data removed.
	ContactExports int
}

// Tick is the platform job: lost jobs are started again (or fail), due
// requests are handed to the worker, expired exports are removed and
// requests close to the legal deadline raise an alert.
func (s *Service) Tick(ctx context.Context) (TickResult, error) {
	var res TickResult
	c := pctx(ctx)
	now := s.now()
	stale, err := s.q.StaleDataRequests(c, ptr(now.Add(-StaleAfter)))
	if err != nil {
		return res, err
	}
	for _, r := range stale {
		retry := r.Attempts < MaxAttempts
		if err := s.fail(ctx, r, errors.New("the job did not finish"), retry); err != nil {
			return res, err
		}
		if retry {
			res.Retried++
		} else {
			res.Failed++
		}
	}
	due, err := s.q.DueDataRequests(c, &now)
	if err != nil {
		return res, err
	}
	for _, r := range due {
		if s.o.Enqueue == nil {
			break
		}
		if err := s.o.Enqueue(ctx, r.ID, r.Attempts); err != nil {
			s.o.Logger.WarnContext(ctx, "queue data request", "request_id", r.ID, "err", err)
			continue
		}
		res.Started++
	}
	expired, err := s.q.ExpiredDataExports(c, &now)
	if err != nil {
		return res, err
	}
	for _, r := range expired {
		if err := s.expire(ctx, r); err != nil {
			return res, err
		}
		res.Expired++
	}
	alerts, err := s.q.DataRequestsToAlert(c, now.Add(AlertBefore))
	if err != nil {
		return res, err
	}
	for _, a := range alerts {
		if err := s.alertDue(c, a.DataRequest, a.TenantName); err != nil {
			s.o.Logger.WarnContext(ctx, "data request deadline alert", "request_id", a.DataRequest.ID, "err", err)
			continue
		}
		if err := s.q.MarkDataRequestAlerted(c, a.DataRequest.ID); err != nil {
			return res, err
		}
		res.Alerted++
	}
	if res.ContactExports, err = s.contactExportTick(ctx); err != nil {
		return res, err
	}
	if res.Accounts, err = s.AccountTick(ctx); err != nil {
		return res, err
	}
	if res.Purges, res.LostPurges, err = s.purgeTick(ctx); err != nil {
		return res, err
	}
	return res, nil
}

// expire removes an export whose link lapsed.
func (s *Service) expire(ctx context.Context, r db.DataRequest) error {
	if r.FileKey != nil && s.o.Private != nil && storage.CheckTenantKey(r.TenantID.String(), *r.FileKey) == nil {
		if err := s.o.Private.Delete(tenant.WithID(ctx, r.TenantID), *r.FileKey); err != nil {
			return err
		}
	}
	return s.tenantTx(ctx, r.TenantID, func(ctx context.Context, q *db.Queries) error {
		r, err := q.ExpireDataExport(ctx, r.ID)
		if noRows(err) {
			return nil
		}
		if err != nil {
			return err
		}
		return event(ctx, q, r, "expired", "system", nil, "", nil)
	})
}

// fail records a failed run: retry queues it again, otherwise it fails
// for good (the company is told; the platform sees it in the panel).
func (s *Service) fail(ctx context.Context, r db.DataRequest, cause error, retry bool) error {
	ctx = context.WithoutCancel(ctx)
	status, ev := StatusFailed, "failed"
	if retry {
		status, ev = StatusQueued, "retried"
	}
	msg := clip(cause.Error(), 1000)
	var out db.DataRequest
	err := s.tenantTx(ctx, r.TenantID, func(ctx context.Context, q *db.Queries) error {
		var err error
		out, err = q.FailDataRequest(ctx, db.FailDataRequestParams{ID: r.ID, Status: status, Error: msg})
		if noRows(err) {
			return nil
		}
		if err != nil {
			return err
		}
		return event(ctx, q, out, ev, "system", nil, msg, nil)
	})
	if err == nil && out.ID != uuid.Nil && !retry {
		s.mailCustomer(ctx, out, templates.DataRequestFailed, "")
	}
	return err
}

// Run runs a request's job (the worker's privacy:run): it builds the
// export or erases the company. A request that is not due (cancelled,
// already running or done) is left alone.
func (s *Service) Run(ctx context.Context, id uuid.UUID) error {
	c := pctx(ctx)
	cur, err := s.q.PlatformGetDataRequest(c, id)
	if noRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	var r db.DataRequest
	err = s.tenantTx(ctx, cur.DataRequest.TenantID, func(ctx context.Context, q *db.Queries) error {
		var err error
		r, err = q.ClaimDataRequest(ctx, db.ClaimDataRequestParams{ID: id, Now: ptr(s.now())})
		if err != nil {
			return err
		}
		return event(ctx, q, r, "started", "system", nil, "", map[string]any{"attempt": r.Attempts})
	})
	if noRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if r.Kind == KindExport {
		err = s.runExport(ctx, r)
	} else {
		err = s.runErase(ctx, r)
	}
	if err != nil {
		if ctx.Err() != nil {
			// Shutting down: the stale check starts it again.
			return err
		}
		s.o.Logger.ErrorContext(ctx, "data request job", "request_id", r.ID, "kind", r.Kind, "err", err)
		return s.fail(ctx, r, err, false)
	}
	return nil
}

// runExport builds, encrypts and stores the export, then seals its
// password.
func (s *Service) runExport(ctx context.Context, r db.DataRequest) error {
	if s.o.Private == nil || s.o.Sealer == nil {
		return errors.New("exports are not configured")
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return err
	}
	password, err := NewPassword()
	if err != nil {
		return err
	}
	tctx := tenant.WithID(ctx, r.TenantID)
	key, size, err := s.buildExport(tctx, r, password)
	if err != nil {
		return err
	}
	sealed, err := s.o.Sealer.Seal([]byte(password), passwordAD(r.ID))
	if err != nil {
		_ = s.o.Private.Delete(tctx, key)
		return err
	}
	expires := s.now().Add(time.Duration(st.ExportLinkDays) * 24 * time.Hour)
	var out db.DataRequest
	err = s.tenantTx(ctx, r.TenantID, func(ctx context.Context, q *db.Queries) error {
		var err error
		out, err = q.FinishDataExport(ctx, db.FinishDataExportParams{ID: r.ID, FileKey: &key, FileSize: &size, PasswordEnc: sealed, ExpiresAt: &expires})
		if err != nil {
			return err
		}
		return event(ctx, q, out, "export_ready", "system", nil, "", map[string]any{"size": size, "expires_at": expires})
	})
	if err != nil {
		_ = s.o.Private.Delete(tctx, key)
		return fmt.Errorf("finish export: %w", err)
	}
	s.mailCustomer(ctx, out, templates.DataRequestReady, "")
	return nil
}

// runErase anonymizes or deletes the company's data, then completes the
// request (its row and timeline are kept).
func (s *Service) runErase(ctx context.Context, r db.DataRequest) error {
	if s.sys == nil {
		return errors.New("the erasure needs the system database pool")
	}
	if err := s.erase(ctx, r); err != nil {
		return err
	}
	var out db.DataRequest
	err := s.tenantTx(ctx, r.TenantID, func(ctx context.Context, q *db.Queries) error {
		var err error
		out, err = q.CompleteDataRequest(ctx, r.ID)
		if err != nil {
			return err
		}
		return event(ctx, q, out, "completed", "system", nil, "", nil)
	})
	if err != nil {
		return err
	}
	s.mailCustomer(ctx, out, templates.DataRequestCompleted, "")
	return nil
}
