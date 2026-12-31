package sla

import (
	"context"
	"fmt"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
)

// TypeTick is the per-workspace minute task.
const TypeTick = "sla:tick"

// LeadAfter is how long after the assignee the department's leads hear of
// a near target that is still not met.
const LeadAfter = 5 * time.Minute

// WindowWarnBefore is how long before the customer's 24-hour window
// closes the assignee is told.
const WindowWarnBefore = 2 * time.Hour

// TickResult counts what a tick did.
type TickResult struct {
	Paused, Resumed, Warned, Breached, Windows int
}

func (s *Service) tx(ctx context.Context, fn func(pgx.Tx, *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// Tick runs the workspace's clocks once: closed conversations pause their
// clocks (from when they closed) and reopened ones resume them; due
// times follow the departments' business hours; the assignee is warned
// warn_before minutes ahead, the leads 5 minutes later; a passed target
// is breached for good (assignee and leads told). Open conversations
// whose customer window closes within two hours tell their assignee
// (wall clock, never a breach), unless the inbox does (its customer waits
// for an answer: conversations.Service.AnnounceWaiting).
func (s *Service) Tick(ctx context.Context) (TickResult, error) {
	var res TickResult
	if on, err := s.on(ctx); err != nil || !on {
		return res, err
	}
	inbox := false
	if s.inboxWarns != nil {
		var err error
		if inbox, err = s.inboxWarns(ctx); err != nil {
			return res, err
		}
	}
	now := s.now()
	loc := s.loc(ctx)
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		toPause, err := q.ConversationClocksToPause(ctx)
		if err != nil {
			return err
		}
		for _, r := range toPause {
			at := now
			if r.ConversationClosedAt != nil && r.ConversationClosedAt.Before(now) {
				at = *r.ConversationClosedAt
			}
			k := db.SlaClock{ID: r.ID, TenantID: r.TenantID, SubjectKind: r.SubjectKind, SubjectID: r.SubjectID, Kind: r.Kind,
				DepartmentID: r.DepartmentID, TargetMinutes: r.TargetMinutes, WarnBeforeMinutes: r.WarnBeforeMinutes, StartedAt: r.StartedAt,
				BusinessElapsedSeconds: r.BusinessElapsedSeconds, RunningSince: r.RunningSince, DueAt: r.DueAt,
				WarnedAssigneeAt: r.WarnedAssigneeAt, WarnedLeadAt: r.WarnedLeadAt, MetAt: r.MetAt, BreachedAt: r.BreachedAt, State: r.State}
			if err := s.pause(ctx, q, k, at); err != nil {
				return err
			}
			res.Paused++
		}
		toResume, err := q.ConversationClocksToResume(ctx)
		if err != nil {
			return err
		}
		for _, k := range toResume {
			if err := s.resume(ctx, q, k, now); err != nil {
				return err
			}
			res.Resumed++
		}
		running, err := q.RunningSLAClocks(ctx)
		if err != nil {
			return err
		}
		for _, k := range running {
			if k.RunningSince == nil {
				continue
			}
			due := hoursOf(ctx, q, k.DepartmentID).Add(*k.RunningSince, max(remaining(k), 0), loc)
			k.DueAt = &due
			switch {
			case !now.Before(due):
				k.State, k.BreachedAt = Breached, &now
				if _, err := save(ctx, q, k); err != nil {
					return err
				}
				if err := event(ctx, q, k.ID, "breached", now, nil); err != nil {
					return err
				}
				if err := s.announce(ctx, tx, q, k, webhooks.TypeSLABreached, notify.SLABreached, true, true, loc); err != nil {
					return err
				}
				res.Breached++
			case k.WarnedAssigneeAt == nil && !now.Before(due.Add(-time.Duration(k.WarnBeforeMinutes)*time.Minute)):
				k.WarnedAssigneeAt = &now
				if _, err := save(ctx, q, k); err != nil {
					return err
				}
				if err := event(ctx, q, k.ID, "warned", now, map[string]any{"to": "assignee"}); err != nil {
					return err
				}
				if err := s.announce(ctx, tx, q, k, webhooks.TypeSLAWarning, notify.SLAWarning, true, false, loc); err != nil {
					return err
				}
				res.Warned++
			case k.WarnedAssigneeAt != nil && k.WarnedLeadAt == nil && !now.Before(k.WarnedAssigneeAt.Add(LeadAfter)):
				k.WarnedLeadAt = &now
				if _, err := save(ctx, q, k); err != nil {
					return err
				}
				if err := event(ctx, q, k.ID, "warned", now, map[string]any{"to": "leads"}); err != nil {
					return err
				}
				if err := s.announce(ctx, tx, q, k, "", notify.SLAWarning, false, true, loc); err != nil {
					return err
				}
				res.Warned++
			default:
				if _, err := save(ctx, q, k); err != nil {
					return err
				}
			}
		}
		closing, err := q.WindowsClosing(ctx, db.WindowsClosingParams{ClosingFrom: ptr(now.Add(WindowWarnBefore - 24*time.Hour)),
			ExpiredBefore: ptr(now.Add(-24 * time.Hour)), Inbox: inbox})
		if err != nil {
			return err
		}
		for _, c := range closing {
			expires := c.LastInboundAt.Add(24 * time.Hour)
			if err := notify.Send(ctx, tx, notify.Event{Kind: notify.ConversationWindowClosing, Users: []uuid.UUID{*c.AssigneeID},
				Params: map[string]string{"contact": conversations.ContactLabel(ctx, q, c.ContactID), "expires": expires.In(loc).Format("15:04")},
				Link:   "/inbox?status=all&c=" + c.ID.String(), GroupKey: c.ID.String(), Key: "window:" + c.ID.String() + ":" + c.LastInboundAt.UTC().Format(time.RFC3339),
				Data: map[string]string{"conversation_id": c.ID.String()}}); err != nil {
				return err
			}
			if err := q.SetWindowWarned(ctx, db.SetWindowWarnedParams{ID: c.ID, At: &now}); err != nil {
				return err
			}
			res.Windows++
		}
		return nil
	})
	return res, err
}

func ptr[T any](v T) *T { return &v }

// announce tells the subject's assignee and/or the department's leads and
// emits the webhook (typ empty: none).
func (s *Service) announce(ctx context.Context, tx pgx.Tx, q *db.Queries, k db.SlaClock, typ string, kind notify.Kind, assignee, leads bool,
	loc *time.Location) error {
	subject, link, who, err := s.subject(ctx, q, k)
	if err != nil {
		return err
	}
	var users []uuid.UUID
	if assignee && who != nil {
		users = append(users, *who)
	}
	if leads {
		ids, err := q.DepartmentLeadIDs(ctx, k.DepartmentID)
		if err != nil {
			return err
		}
		for _, id := range ids {
			if who == nil || id != *who || !assignee {
				users = append(users, id)
			}
		}
	}
	due := ""
	if k.DueAt != nil {
		due = k.DueAt.In(loc).Format("15:04")
	}
	if len(users) > 0 {
		if err := notify.Send(ctx, tx, notify.Event{Kind: kind, Users: users,
			Params: map[string]string{"subject": subject, "target": targetName(k.Kind), "due": due},
			Link:   link, Key: string(kind) + ":" + k.ID.String() + ":" + strconv.FormatBool(assignee) + strconv.FormatBool(leads),
			Data: map[string]string{"clock_id": k.ID.String(), "subject_kind": k.SubjectKind, "subject_id": k.SubjectID.String()}}); err != nil {
			return err
		}
	}
	if typ == "" {
		return nil
	}
	data := webhooks.SLAData{ClockID: k.ID, Kind: k.Kind, SubjectKind: k.SubjectKind, SubjectID: k.SubjectID, AssigneeID: who, DueAt: k.DueAt,
		OccurredAt: s.now().UTC()}
	if d, err := q.GetDepartment(ctx, k.DepartmentID); err == nil {
		data.Department = &webhooks.DepartmentRef{ID: d.ID, Code: d.Code, Name: d.Name}
	}
	return webhooks.SLAEvent(ctx, tx, typ, data)
}

// subject names a clock's conversation or ticket, its panel link and its
// assignee.
func (s *Service) subject(ctx context.Context, q *db.Queries, k db.SlaClock) (string, string, *uuid.UUID, error) {
	if k.SubjectKind == "ticket" {
		t, err := q.GetTicket(ctx, k.SubjectID)
		if err != nil {
			return "", "", nil, err
		}
		return fmt.Sprintf("#%d %s", t.Number, t.Subject), "/tickets/" + t.ID.String(), t.AssigneeID, nil
	}
	c, err := q.GetConversation(ctx, k.SubjectID)
	if err != nil {
		return "", "", nil, err
	}
	return conversations.ContactLabel(ctx, q, c.ContactID), "/inbox?status=all&c=" + c.ID.String(), c.AssigneeID, nil
}

func targetName(kind string) string {
	switch kind {
	case FirstResponse:
		return "first response"
	case NextResponse:
		return "next response"
	}
	return "resolution"
}
