package mobileapp

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Issue is a group of reports.
type Issue struct {
	ID                uuid.UUID
	Kind, Name        string
	Message, Culprit  string
	Platforms         []string
	Status            string
	ResolvedInVersion *string
	ResolvedAt        *time.Time
	Count, Installs   int64
	FirstVersion      string
	LastVersion       string
	FirstSeen         time.Time
	LastSeen          time.Time
}

const issueCols = `i.id, i.kind, i.name, i.message, i.culprit, i.platforms, i.status, i.resolved_in_version, i.resolved_at, i.count,
	i.installs, i.first_version, i.last_version, i.first_seen, i.last_seen`

func scanIssue(r pgx.Row) (Issue, error) {
	var i Issue
	err := r.Scan(&i.ID, &i.Kind, &i.Name, &i.Message, &i.Culprit, &i.Platforms, &i.Status, &i.ResolvedInVersion, &i.ResolvedAt,
		&i.Count, &i.Installs, &i.FirstVersion, &i.LastVersion, &i.FirstSeen, &i.LastSeen)
	if strings.HasPrefix(i.Culprit, "{") {
		// Stored before call stack trees were read: the JSON's first line.
		i.Culprit = terminationReason(i.Message)
	}
	return i, err
}

// IssueFilter narrows the list.
type IssueFilter struct {
	Platform, Version, Kind, Status, Query string
	Limit                                  int
}

func likeEscape(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// ListIssues returns the issues most recently seen first.
func (s *Service) ListIssues(ctx context.Context, f IssueFilter) ([]Issue, error) {
	if f.Limit <= 0 || f.Limit > 200 {
		f.Limit = 50
	}
	rows, err := s.pool.Query(tenant.Platform(ctx), `SELECT `+issueCols+` FROM mobile_error_issues i
		WHERE ($1 = '' OR $1 = ANY(i.platforms)) AND ($2 = '' OR i.kind = $2) AND ($3 = '' OR i.status = $3)
		  AND ($4 = '' OR EXISTS (SELECT 1 FROM mobile_error_issue_versions v WHERE v.issue_id = i.id AND v.app_version = $4
		       AND ($1 = '' OR v.platform = $1)))
		  AND ($5 = '' OR i.name ILIKE '%' || $5 || '%' OR i.message ILIKE '%' || $5 || '%' OR i.culprit ILIKE '%' || $5 || '%')
		ORDER BY i.last_seen DESC, i.id DESC LIMIT $6`,
		f.Platform, f.Kind, f.Status, strings.TrimSpace(f.Version), likeEscape(strings.TrimSpace(f.Query)), f.Limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Issue, error) { return scanIssue(r) })
}

// IssueVersion is how often one app version had an issue.
type IssueVersion struct {
	Platform, Version string
	Count             int64
	LastSeen          time.Time
}

// Event is one stored report.
type Event struct {
	ID                                     uuid.UUID
	ReceivedAt, OccurredAt                 time.Time
	Platform, AppVersion, BuildNumber      string
	UpdateID                               *string
	RuntimeVersion, OSVersion, DeviceModel string
	Locale, Kind, Name, Message            string
	Stack, RawStack                        string
	Symbolicated                           bool
	Screen                                 string
	Breadcrumbs                            []string
	SignedIn                               bool
	// CrashedThread says whether an iOS crash's own thread is in the
	// stack (crashedFrames, crashedEmpty, crashedMissing); "" otherwise.
	CrashedThread string
}

// readCallStacks turns an iOS crash's call stack tree into the lines people
// read. Reports stored before trees were read hold the tree as their stack.
func (e *Event) readCallStacks() {
	c, ok := parseCallStacks(e.RawStack)
	if !ok {
		if c, ok = parseCallStacks(e.Stack); !ok {
			return
		}
		e.Stack, e.RawStack = c.text(maxStack), e.Stack
	}
	_, e.CrashedThread = c.crashedThread()
}

// IssueDetail is an issue with its versions and latest reports.
type IssueDetail struct {
	Issue
	Versions []IssueVersion
	Events   []Event
}

// GetIssue returns an issue with its version distribution and its latest
// reports (at most events).
func (s *Service) GetIssue(ctx context.Context, id uuid.UUID, events int) (IssueDetail, error) {
	ctx = tenant.Platform(ctx)
	i, err := scanIssue(s.pool.QueryRow(ctx, `SELECT `+issueCols+` FROM mobile_error_issues i WHERE i.id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return IssueDetail{}, apperr.NotFound("Issue not found")
	}
	if err != nil {
		return IssueDetail{}, err
	}
	out := IssueDetail{Issue: i}
	rows, err := s.pool.Query(ctx, `SELECT platform, app_version, count, last_seen FROM mobile_error_issue_versions
		WHERE issue_id = $1`, id)
	if err != nil {
		return IssueDetail{}, err
	}
	if out.Versions, err = pgx.CollectRows(rows, func(r pgx.CollectableRow) (IssueVersion, error) {
		var v IssueVersion
		err := r.Scan(&v.Platform, &v.Version, &v.Count, &v.LastSeen)
		return v, err
	}); err != nil {
		return IssueDetail{}, err
	}
	sortIssueVersions(out.Versions)
	rows, err = s.pool.Query(ctx, `SELECT id, received_at, occurred_at, platform, app_version, build_number, update_id, runtime_version,
		  os_version, device_model, locale, kind, name, message, stack, raw_stack, symbolicated, screen, breadcrumbs, signed_in
		FROM mobile_error_events WHERE issue_id = $1 ORDER BY received_at DESC, id DESC LIMIT $2`, id, max(events, 1))
	if err != nil {
		return IssueDetail{}, err
	}
	out.Events, err = pgx.CollectRows(rows, func(r pgx.CollectableRow) (Event, error) {
		var e Event
		err := r.Scan(&e.ID, &e.ReceivedAt, &e.OccurredAt, &e.Platform, &e.AppVersion, &e.BuildNumber, &e.UpdateID, &e.RuntimeVersion,
			&e.OSVersion, &e.DeviceModel, &e.Locale, &e.Kind, &e.Name, &e.Message, &e.Stack, &e.RawStack, &e.Symbolicated, &e.Screen,
			&e.Breadcrumbs, &e.SignedIn)
		e.readCallStacks()
		return e, err
	})
	return out, err
}

// sortIssueVersions orders newest version first.
func sortIssueVersions(v []IssueVersion) {
	for i := 1; i < len(v); i++ {
		for j := i; j > 0; j-- {
			c, ok := CompareStrings(v[j].Version, v[j-1].Version)
			if !ok {
				c = strings.Compare(v[j].Version, v[j-1].Version)
			}
			if c < 0 || c == 0 && v[j].Platform >= v[j-1].Platform {
				break
			}
			v[j], v[j-1] = v[j-1], v[j]
		}
	}
}

// Issue statuses.
const (
	StatusOpen     = "open"
	StatusResolved = "resolved"
	StatusIgnored  = "ignored"
)

// SetIssueStatus resolves, ignores or reopens an issue. Resolving records
// the newest version that had it: a report from a newer version reopens
// the issue.
func (s *Service) SetIssueStatus(ctx context.Context, id uuid.UUID, status string) (Issue, error) {
	if status != StatusOpen && status != StatusResolved && status != StatusIgnored {
		return Issue{}, apperr.Validation("status", "Use open, resolved or ignored.")
	}
	ctx = tenant.Platform(ctx)
	var out Issue
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		old, err := scanIssue(tx.QueryRow(ctx, `SELECT `+issueCols+` FROM mobile_error_issues i WHERE i.id = $1 FOR UPDATE`, id))
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Issue not found")
		}
		if err != nil {
			return err
		}
		out, err = scanIssue(tx.QueryRow(ctx, `UPDATE mobile_error_issues i SET status = $2,
			  resolved_in_version = CASE WHEN $2 = 'resolved' THEN nullif(i.last_version, '') ELSE NULL END,
			  resolved_at = CASE WHEN $2 = 'resolved' THEN now() ELSE NULL END
			WHERE i.id = $1 RETURNING `+issueCols, id, status))
		if err != nil {
			return err
		}
		return audit.Record(ctx, db.New(tx), audit.Entry{Action: "mobile_error.update", EntityType: "mobile_error_issue", EntityID: &id,
			Changes: map[string]any{"status": []string{old.Status, status}}})
	})
	return out, err
}
