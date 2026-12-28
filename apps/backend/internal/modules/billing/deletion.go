package billing

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Ended workspaces (docs/PURGE.md "Ended workspaces"): the data of a trial
// or a subscription that ended is kept for deletion_days to export and then
// deleted. The billing job warns by e-mail and keeps the date
// (workspace_deletions); a new plan takes it back. This module deletes
// nothing: a platform admin approves each workspace (privacy.Purge).

const (
	// deletionWarning and deletionReminder are how long before the date the
	// two e-mails go.
	deletionWarning  = 14 * 24 * time.Hour
	deletionReminder = 3 * 24 * time.Hour
	// deletionNotice is the least time between the first warning and the
	// date: a job that ran late moves the date.
	deletionNotice = 7 * 24 * time.Hour
)

// endOf is what ended and the day the terms count from: the end of a trial
// (4.2), or the day the workspace turned read-only (15.4). The days until
// then, grace included, the subscription was still running.
func endOf(sub db.Subscription, t db.Tenant) (reason string, at time.Time) {
	if sub.PeriodEnd == nil && t.TrialEndsAt != nil && !t.TrialEndsAt.After(*sub.ReadOnlySince) &&
		(sub.StatusReason == "trial_ended" || sub.StatusReason == reasonCancelledByOwner) {
		return "trial", *t.TrialEndsAt
	}
	return "subscription", *sub.ReadOnlySince
}

func isEnded(id uuid.UUID, sub db.Subscription, t db.Tenant) bool {
	return id != tenant.DefaultID && sub.ReadOnlySince != nil && (t.SubscriptionStatus == StatusReadOnly || t.SubscriptionStatus == StatusCanceled)
}

// announced is the row of this end, nil before its first warning.
func announced(ctx context.Context, q *db.Queries, sub db.Subscription) (*db.WorkspaceDeletion, error) {
	d, err := q.GetWorkspaceDeletion(ctx)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !d.ReadOnlySince.Equal(*sub.ReadOnlySince)) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &d, nil
}

// deletionDate is when the data of an ended workspace may be deleted (nil
// while the subscription runs).
func deletionDate(ctx context.Context, q *db.Queries, id uuid.UUID, sub db.Subscription, t db.Tenant, days int) (*time.Time, error) {
	if !isEnded(id, sub, t) {
		return nil, nil
	}
	d, err := announced(ctx, q, sub)
	if err != nil {
		return nil, err
	}
	if d != nil {
		return &d.DeleteAfter, nil
	}
	_, end := endOf(sub, t)
	at := end.AddDate(0, 0, days)
	return &at, nil
}

// tickEnded is the billing job for an ended workspace: the two warnings.
func (s *Service) tickEnded(ctx context.Context, q *db.Queries, id uuid.UUID, sub db.Subscription, t db.Tenant, days int, now time.Time, fx *effects) error {
	if sub.ReadOnlySince == nil {
		// Ended before the day was kept: it counts from now.
		sub.ReadOnlySince = &now
		return s.save(ctx, q, &sub)
	}
	if !isEnded(id, sub, t) {
		return nil
	}
	reason, end := endOf(sub, t)
	d, err := announced(ctx, q, sub)
	if err != nil {
		return err
	}
	after := end.AddDate(0, 0, days)
	if d == nil {
		if now.Before(after.Add(-deletionWarning)) {
			return nil
		}
		if least := now.Add(deletionNotice); after.Before(least) {
			after = least
		}
		if err := q.SaveWorkspaceDeletion(ctx, db.SaveWorkspaceDeletionParams{Reason: reason, EndedAt: end, ReadOnlySince: *sub.ReadOnlySince,
			DeleteAfter: after, WarnedAt: now}); err != nil {
			return err
		}
		if err := s.auditDeletion(ctx, q, id, "warned", map[string]any{"reason": reason, "ended_at": end, "delete_after": after}); err != nil {
			return err
		}
		fx.later(func(ctx context.Context) { s.mailDeletion(ctx, id, end, after) })
		return nil
	}
	// A longer setting moves the date; a shorter one never moves a date
	// that was announced.
	if after.After(d.DeleteAfter) {
		return q.PostponeWorkspaceDeletion(ctx, after)
	}
	if d.RemindedAt == nil && now.Before(d.DeleteAfter) && !now.Before(d.DeleteAfter.Add(-deletionReminder)) {
		if err := q.MarkWorkspaceDeletionReminded(ctx, &now); err != nil {
			return err
		}
		fx.later(func(ctx context.Context) { s.mailDeletion(ctx, id, end, d.DeleteAfter) })
	}
	return nil
}

// cancelDeletion takes the workspace off the list: it runs again.
func (s *Service) cancelDeletion(ctx context.Context, q *db.Queries, id uuid.UUID) error {
	n, err := q.CancelWorkspaceDeletion(ctx)
	if err != nil || n == 0 {
		return err
	}
	return s.auditDeletion(ctx, q, id, "cancelled", nil)
}

func (s *Service) auditDeletion(ctx context.Context, q *db.Queries, id uuid.UUID, step string, ch map[string]any) error {
	return audit.Record(ctx, q, audit.Entry{Action: "tenant.deletion_" + step, EntityType: "tenant", EntityID: &id, Tenant: &id, Changes: ch})
}

func (s *Service) mailDeletion(ctx context.Context, id uuid.UUID, ended, at time.Time) {
	s.notify(ctx, id, templates.WorkspaceDeletion, func(c templates.Common, link func(string) string, loc *time.Location) templates.Data {
		return templates.WorkspaceDeletionData{Common: c, EndedAt: ended.In(loc), DeleteAfter: at.In(loc), BillingURL: link(BillingPath)}
	})
}
