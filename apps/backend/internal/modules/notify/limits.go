package notify

import (
	"context"
	"log/slog"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// BillingPermission names the people who hear about the plan and payments:
// workspace owners and admins (and custom roles allowed to change the
// settings, which include billing).
const BillingPermission = "settings.update"

// ApproachingPercent is the share of a limit that sends
// plan.limit_approaching.
const ApproachingPercent = 80

// Plan limits with notifications (the keys of the plan's limits).
const (
	LimitContacts  = "contacts"
	LimitStorage   = "storage_bytes"
	LimitAICredits = "ai_credits_per_month" //nolint:gosec // a plan limit key, not a credential
	LimitAPICalls  = "api_calls_per_month"
)

// limitNames are the limits' names in the notification text.
var limitNames = map[string]map[string]string{
	LimitContacts:  {"tr": "kişi", "en": "contacts", "de": "Kontakte", "es": "contactos", "fr": "contacts", "it": "contatti"}, //nolint:misspell // Spanish "contactos"
	LimitStorage:   {"tr": "depolama", "en": "storage", "de": "Speicher", "es": "almacenamiento", "fr": "stockage", "it": "spazio di archiviazione"},
	LimitAICredits: {"tr": "yapay zekâ kredisi", "en": "AI credits", "de": "KI-Credits", "es": "créditos de IA", "fr": "crédits IA", "it": "crediti IA"},
	LimitAPICalls:  {"tr": "API çağrısı", "en": "API calls", "de": "API-Aufrufe", "es": "llamadas a la API", "fr": "appels API", "it": "chiamate API"},
}

// Usage is one observation of a plan limit: Used of Limit of Resource in
// the period starting at Period. Reached means a request was refused (or,
// for AI credits, the balance ran out); otherwise the observation sends
// plan.limit_approaching once Used is ApproachingPercent of Limit.
type Usage struct {
	Resource    string
	Used, Limit int64
	Period      time.Time
	Reached     bool
}

// Approaching reports whether used of limit is at the approaching
// threshold.
func Approaching(used, limit int64) bool {
	return limit > 0 && used*100 >= limit*ApproachingPercent
}

// MonthPeriod is the calendar month (UTC) containing t: the period of the
// monthly limits (AI credits, API calls) and of the storage notices.
func MonthPeriod(t time.Time) time.Time {
	t = t.UTC()
	return time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, time.UTC)
}

// PlanLimit tells the billing people about u in tx (the context tenant's
// transaction): plan.limit_approaching at ApproachingPercent, and
// plan.limit_reached when u.Reached. Each level is sent once per limit and
// period: the marker (plan_limit_notices) is read first, so requests above
// the threshold do not write (and wait on) it every time, and written with
// the notification only when missing, so retries and concurrent requests
// do not repeat it. An approaching notice after the limit was reached is
// not sent. Below the threshold, or without a limit, it does nothing.
func PlanLimit(ctx context.Context, tx outbox.DBTX, u Usage) error {
	if u.Limit <= 0 {
		return nil
	}
	kind, level := PlanLimitReached, "reached"
	if !u.Reached {
		if !Approaching(u.Used, u.Limit) {
			return nil
		}
		kind, level = PlanLimitApproaching, "approaching"
	}
	q := db.New(tx)
	levels := []string{level}
	if !u.Reached {
		levels = append(levels, "reached")
	}
	for _, l := range levels {
		sent, err := q.PlanLimitNoticeExists(ctx, db.PlanLimitNoticeExistsParams{Resource: u.Resource, PeriodStart: u.Period, Level: l})
		if err != nil || sent {
			return err
		}
	}
	n, err := q.InsertPlanLimitNotice(ctx, db.InsertPlanLimitNoticeParams{Resource: u.Resource, PeriodStart: u.Period,
		Level: level, Used: u.Used, Max: u.Limit})
	if err != nil || n == 0 {
		return err
	}
	names, ok := limitNames[u.Resource]
	if !ok {
		names = map[string]string{"en": u.Resource}
	}
	usedS, maxS := strconv.FormatInt(u.Used, 10), strconv.FormatInt(u.Limit, 10)
	if u.Resource == LimitStorage {
		usedS, maxS = humanBytes(u.Used), humanBytes(u.Limit)
	}
	key := "plan:" + level + ":" + u.Resource + ":" + u.Period.UTC().Format(time.RFC3339)
	return Send(ctx, tx, Event{Kind: kind, Permission: BillingPermission, Link: "/settings/plan", Key: key,
		GroupKey: "plan:" + u.Resource,
		Params:   InLanguages(map[string]string{"used": usedS, "limit": maxS}, "resource", names),
		Data:     map[string]string{"resource": u.Resource, "level": level}})
}

// Limits reports plan-limit usage where no transaction of the caller is
// open (a refused request whose transaction rolled back, the API guard):
// each report is its own short transaction in the context's tenant. A nil
// *Limits reports nothing.
type Limits struct {
	pool *pgxpool.Pool
	log  *slog.Logger
}

// NewLimits returns the reporter.
func NewLimits(pool *pgxpool.Pool, log *slog.Logger) *Limits {
	if log == nil {
		log = slog.Default()
	}
	return &Limits{pool: pool, log: log}
}

// Report queues the notification of u (PlanLimit) in a transaction of its
// own. Call it after the caller's transaction ended, never inside one: it
// takes a second connection. Failures are logged, not returned (the
// request it describes already has its answer).
func (l *Limits) Report(ctx context.Context, u Usage) {
	if l == nil || u.Limit <= 0 || (!u.Reached && !Approaching(u.Used, u.Limit)) {
		return
	}
	ctx = context.WithoutCancel(ctx)
	err := database.InTx(ctx, l.pool, func(tx pgx.Tx) error { return PlanLimit(ctx, tx, u) })
	if err != nil {
		l.log.WarnContext(ctx, "queue the plan limit notification", "resource", u.Resource, "err", err)
	}
}

func humanBytes(n int64) string {
	const unit = 1024
	if n < unit {
		return strconv.FormatInt(n, 10) + " B"
	}
	div, exp := int64(unit), 0
	for m := n / unit; m >= unit; m /= unit {
		div *= unit
		exp++
	}
	return strconv.FormatFloat(float64(n)/float64(div), 'f', 1, 64) + " " + string("KMGTPE"[exp]) + "iB"
}

// Refused is the plan.limit_reached usage of a plan limit refusal in err
// (entitlements.Refusal), for the owner of the refused transaction to
// report once it ended.
func Refused(err error) (Usage, bool) {
	r, ok := entitlements.AsRefusal(err)
	if !ok {
		return Usage{}, false
	}
	return Usage{Resource: string(r.Resource), Used: r.Used, Limit: r.Limit, Period: r.Period, Reached: true}, true
}

// ReportRefusal reports the refusal in err, if any (Report).
func (l *Limits) ReportRefusal(ctx context.Context, err error) {
	if u, ok := Refused(err); ok {
		l.Report(ctx, u)
	}
}
