package iys

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Task types.
const (
	// TypeReport sends the queued reports of a company (outbox).
	TypeReport = "iys:report"
	// TypeReportsTick is the 15-minute job: send what is due and escalate
	// reports waiting for approval near their deadline.
	TypeReportsTick = "iys:reports"
)

// Panel paths of the notifications.
const (
	settingsLink = "/settings/iys"
	reportsLink  = "/settings/iys#reports"
)

// reportDays is the legal deadline in business days (docs/IYS.md §6).
const reportDays = 3

// maxAttempts: a report failing this many times is failed and the company
// is told; approving it queues it again.
const maxAttempts = 3

// backoff is the wait after the n-th failure.
func backoff(n int64) time.Duration {
	switch n {
	case 1:
		return 5 * time.Minute
	case 2:
		return 30 * time.Minute
	}
	return 2 * time.Hour
}

// reportSource maps a consent change's source to İYS's report source.
func reportSource(src string) string {
	switch src {
	case consent.SourceKeyword, consent.SourceImport, consent.SourceAPI, consent.SourceAutomation, consent.SourceMetaUserPreferences:
		return src
	}
	return consent.SourceManual
}

var observerOnce sync.Once

// InstallObservers makes the installed marketing guard (this module) hear
// every marketing opt-out; called once at start, after SetMarketingGuard.
func InstallObservers() {
	observerOnce.Do(func() {
		consent.ObserveOptOuts("iys", func(ctx context.Context, tx pgx.Tx, q *db.Queries, contactID uuid.UUID, at time.Time) error {
			if s, ok := consent.Guard().(*Service); ok {
				return s.OnOptOut(ctx, tx, q, contactID, at)
			}
			return nil
		})
	})
}

// dbtx is the caller's transaction, or the pool.
func (s *Service) dbtx(tx pgx.Tx) outbox.DBTX {
	if tx != nil {
		return tx
	}
	return s.pool
}

// OnOptOut queues the İYS report of a marketing opt-out of a +90 number
// while the extension is set up (awaiting approval, or queued in automatic
// mode) and tells the company. Idempotent per change.
func (s *Service) OnOptOut(ctx context.Context, tx pgx.Tx, q *db.Queries, contactID uuid.UUID, at time.Time) error {
	c, err := q.GetContact(ctx, contactID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if c.PhoneE164 == nil || !turkishNumber.MatchString(*c.PhoneE164) {
		return nil
	}
	st, err := s.extensionState(ctx, tenant.ID(ctx))
	if err != nil {
		s.o.Logger.WarnContext(ctx, "iys: opt-out: extension state", "err", err)
		return nil
	}
	row, exists, err := load(ctx, q)
	if err != nil {
		return err
	}
	if !active(st) || !exists || !configuredOf(row) {
		return nil
	}
	params := map[string]string{"phone": *c.PhoneE164, "contact": contactName(c)}
	if row.ReportMode != "off" {
		src := consent.SourceManual
		if ev, err := q.LatestMarketingConsentEvent(ctx, contactID); err == nil {
			src = ev.Source
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		state := "awaiting_approval"
		if row.ReportMode == "automatic" {
			state = "queued"
		}
		at = at.UTC().Truncate(time.Second)
		rep, err := q.InsertIysReport(ctx, db.InsertIysReportParams{ContactID: &contactID, PhoneE164: *c.PhoneE164, Status: provider.Ret,
			RecipientType: row.RecipientType, ConsentAt: at, Source: reportSource(src), DueAt: BusinessDaysAfter(at, reportDays), State: state})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // reported already (a retried observer)
		}
		if err != nil {
			return err
		}
		params["due"] = rep.DueAt.In(provider.Istanbul).Format("2006-01-02 15:04")
		if state == "queued" {
			if _, err := outbox.Write(ctx, s.dbtx(tx), outbox.TaskTopic(TypeReport), map[string]string{}, 0); err != nil {
				return err
			}
		}
	}
	return s.o.Notifier.NotifyIYS(ctx, s.dbtx(tx), "iys.opt_out", row.NotifyUserIds, params, reportsLink)
}

func contactName(c db.Contact) string {
	if strings.TrimSpace(c.Name) != "" {
		return c.Name
	}
	if c.PhoneE164 != nil {
		return *c.PhoneE164
	}
	return ""
}

// SendReports sends the company's queued reports that are due, in the
// integrator's batches. It returns how many were sent.
func (s *Service) SendReports(ctx context.Context) (int, error) {
	row, exists, err := load(ctx, s.q)
	if err != nil || !exists || !configuredOf(row) {
		return 0, err
	}
	st, err := s.extensionState(ctx, tenant.ID(ctx))
	if err != nil || !active(st) {
		return 0, err
	}
	p, cfg, err := s.config(row)
	if err != nil {
		if errors.Is(err, errNotConfigured) {
			return 0, nil
		}
		return 0, err
	}
	sent := 0
	for {
		n, more, err := s.sendBatch(ctx, p, cfg)
		sent += n
		if err != nil || !more {
			return sent, err
		}
	}
}

// sendBatch sends one batch; more: a full batch was taken (there may be
// more).
func (s *Service) sendBatch(ctx context.Context, p provider.Provider, cfg provider.Config) (n int, more bool, err error) {
	limit := max(p.MaxBatch(), 1)
	limit = min(limit, 1000)
	var authErr error
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		now := s.o.Now()
		due, err := q.ListDueIysReports(ctx, db.ListDueIysReportsParams{Now: &now, Lim: int32(limit)}) //nolint:gosec // bounded above
		if err != nil || len(due) == 0 {
			return err
		}
		more = len(due) == limit
		changes := make([]provider.Change, len(due))
		for i, r := range due {
			changes[i] = provider.Change{Phone: r.PhoneE164, Status: r.Status, Type: r.RecipientType, At: r.ConsentAt, Source: "HS_MESAJ"}
		}
		results, perr := p.Report(ctx, cfg, changes)
		byPhone := map[string]provider.Result{}
		for _, res := range results {
			byPhone[res.Phone] = res
		}
		var failedIDs []db.IysReport
		for _, r := range due {
			res, answered := byPhone[r.PhoneE164]
			switch {
			case answered && res.Error == "":
				ref := res.Ref
				if err := q.SetIysReportResult(ctx, db.SetIysReportResultParams{ID: r.ID, State: "sent", AddAttempt: 1, ProviderRef: nonEmpty(ref)}); err != nil {
					return err
				}
				if err := q.UpsertIysStatus(ctx, db.UpsertIysStatusParams{PhoneE164: r.PhoneE164, MessageStatus: r.Status, Source: "check", CheckedAt: now}); err != nil {
					return err
				}
				n++
			default:
				msg := res.Error
				if msg == "" && perr != nil {
					msg = perr.Error()
				}
				if msg == "" {
					msg = "the integrator did not answer for this number"
				}
				msg = clipText(msg, 1000)
				attempts := r.Attempts + 1
				state, next := "queued", now.Add(backoff(attempts))
				nextPtr := &next
				if attempts >= maxAttempts {
					state, nextPtr = "failed", nil
					failedIDs = append(failedIDs, r)
				}
				if err := q.SetIysReportResult(ctx, db.SetIysReportResultParams{ID: r.ID, State: state, AddAttempt: 1, LastError: &msg, NextTryAt: nextPtr}); err != nil {
					return err
				}
			}
		}
		for _, r := range failedIDs {
			if r.FailureNotifiedAt != nil {
				continue
			}
			if err := q.MarkIysReportFailureNotified(ctx, r.ID); err != nil {
				return err
			}
			if err := s.o.Notifier.NotifyIYS(ctx, tx, "iys.report_failed", nil, map[string]string{"phone": r.PhoneE164,
				"due": r.DueAt.In(provider.Istanbul).Format("2006-01-02 15:04")}, reportsLink); err != nil {
				return err
			}
		}
		if perr != nil {
			authErr = perr
			more = false
		}
		return nil
	})
	if authErr != nil {
		s.onProviderError(ctx, s.q, authErr, func() error { return s.q.MarkIysVerified(ctx, nil) })
	}
	return n, more, err
}

func nonEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func clipText(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}

// EscalateDue tells the company once about reports waiting for approval
// that are due within a business day.
func (s *Service) EscalateDue(ctx context.Context) (int, error) {
	n := 0
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		rows, err := q.ListIysReportsDueSoon(ctx, BusinessDaysAfter(s.o.Now(), 1))
		if err != nil || len(rows) == 0 {
			return err
		}
		row, _, err := load(ctx, q)
		if err != nil {
			return err
		}
		ids := make([]uuid.UUID, len(rows))
		for i, r := range rows {
			ids[i] = r.ID
		}
		if err := q.MarkIysReportDueNotified(ctx, ids); err != nil {
			return err
		}
		n = len(rows)
		return s.o.Notifier.NotifyIYS(ctx, tx, "iys.report_due", row.NotifyUserIds, map[string]string{"count": fmt.Sprint(n),
			"due": rows[0].DueAt.In(provider.Istanbul).Format("2006-01-02 15:04")}, reportsLink)
	})
	return n, err
}

// Tick is the 15-minute job of a company.
func (s *Service) Tick(ctx context.Context) error {
	if _, err := s.EscalateDue(ctx); err != nil {
		return err
	}
	_, err := s.SendReports(ctx)
	return err
}

func reportView(r db.IysReport) api.IysReport {
	return api.IysReport{Id: r.ID, ContactId: r.ContactID, Phone: r.PhoneE164, Status: api.IysReportStatus(r.Status), ConsentAt: r.ConsentAt,
		Source: api.IysReportSource(r.Source), DueAt: r.DueAt, State: api.IysReportState(r.State), Attempts: r.Attempts,
		LastError: r.LastError, ProviderRef: r.ProviderRef, CancelReason: r.CancelReason, DecidedBy: r.DecidedBy, DecidedAt: r.DecidedAt,
		SentAt: r.SentAt, CreatedAt: r.CreatedAt}
}

// Reports lists the reports, newest first; cursor is the last id seen.
func (s *Service) Reports(ctx context.Context, state *string, cursor *string, limit int) ([]api.IysReport, string, error) {
	if err := s.ensureActive(ctx); err != nil {
		return nil, "", err
	}
	var before *uuid.UUID
	if cursor != nil && *cursor != "" {
		id, err := uuid.Parse(*cursor)
		if err != nil {
			return nil, "", apperr.Validation("cursor", "Invalid cursor")
		}
		before = &id
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := s.q.ListIysReports(ctx, db.ListIysReportsParams{State: state, Before: before, Lim: int32(limit + 1)})
	if err != nil {
		return nil, "", err
	}
	next := ""
	if len(rows) > limit {
		rows = rows[:limit]
		next = rows[limit-1].ID.String()
	}
	out := make([]api.IysReport, len(rows))
	for i, r := range rows {
		out[i] = reportView(r)
	}
	return out, next, nil
}

// Decide approves (queued) or cancels (with a reason) a report, audited.
func (s *Service) Decide(ctx context.Context, id uuid.UUID, approve bool, reason string) (api.IysReport, error) {
	if err := s.ensureActive(ctx); err != nil {
		return api.IysReport{}, err
	}
	reason = strings.TrimSpace(reason)
	if !approve && reason == "" {
		return api.IysReport{}, apperr.Validation("reason", "Say why the report is not sent")
	}
	var out db.IysReport
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		cur, err := q.GetIysReportForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Report not found.")
		}
		if err != nil {
			return err
		}
		allowed := cur.State == "awaiting_approval" || cur.State == "failed"
		if !approve {
			allowed = allowed || cur.State == "queued"
		}
		if !allowed {
			return apperr.Conflict("IYS_REPORT_STATE", fmt.Sprintf("A %s report cannot be changed.", strings.ReplaceAll(cur.State, "_", " ")))
		}
		p := db.DecideIysReportParams{ID: id, State: "queued", DecidedBy: actorOf(ctx)}
		action, changes := "iys.report_approve", map[string]any{"phone": cur.PhoneE164, "state": []string{cur.State, "queued"}}
		if !approve {
			p.State, p.CancelReason = "cancelled", &reason
			action, changes = "iys.report_cancel", map[string]any{"phone": cur.PhoneE164, "state": []string{cur.State, "cancelled"}, "reason": reason}
		}
		if out, err = q.DecideIysReport(ctx, p); err != nil {
			return err
		}
		if approve {
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeReport), map[string]string{}, 0); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "iys_report", EntityID: &id, Changes: changes})
	})
	return reportView(out), err
}

// ── NetGSM consent changes ────────────────────────────────────────────────

// ApplyConsentChanges stores İYS statuses an integrator pushed (D6: the
// status cache only; the contact's own consent in Messora is unchanged).
func (s *Service) ApplyConsentChanges(ctx context.Context, q *db.Queries, sts []provider.Status) (int, error) {
	n := 0
	for _, st := range sts {
		if !turkishNumber.MatchString(st.Phone) || st.Message == "" {
			continue
		}
		var call *string
		if st.Call != "" {
			call = &st.Call
		}
		if err := q.UpsertIysStatus(ctx, db.UpsertIysStatusParams{PhoneE164: st.Phone, MessageStatus: st.Message, CallStatus: call,
			Source: "webhook", CheckedAt: s.o.Now()}); err != nil {
			return n, err
		}
		n++
	}
	return n, nil
}
