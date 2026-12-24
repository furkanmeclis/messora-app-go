package ai

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
)

// MonthStart is the first instant of t's calendar month in UTC.
func MonthStart(t time.Time) time.Time {
	t = t.UTC()
	return time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, time.UTC)
}

// creditsNoticeKey marks the month whose used-up AI credits admins were
// told about.
func creditsNoticeKey(month time.Time) string {
	return "ai_credits_notified." + month.Format("2006_01")
}

// NotifyCreditsExhausted tells the people who manage AI (once per month)
// that the company's AI credits are used up and AI is
// paused, and writes the audit log. It runs in the caller's transaction.
func (s *Service) NotifyCreditsExhausted(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
	month := MonthStart(s.opts.Now())
	n, err := q.InsertSettingIfAbsent(ctx, db.InsertSettingIfAbsentParams{Key: creditsNoticeKey(month), Value: []byte(`{}`)})
	if err != nil || n == 0 {
		return err
	}
	users, err := q.ListAIManagers(ctx)
	if err != nil {
		return err
	}
	if len(users) > 0 {
		channels := make([]string, len(users))
		for i, u := range users {
			channels[i] = realtime.PersonalChannel(u)
		}
		if err := realtime.PublishAll(ctx, tx, channels, realtime.NewNotificationEvent("ai.credits_exhausted")); err != nil {
			return err
		}
	}
	return audit.Record(ctx, q, audit.Entry{Action: "ai.credits_exhausted", EntityType: "ai_settings",
		Changes: map[string]any{"month": month.Format("2006-01")}})
}
