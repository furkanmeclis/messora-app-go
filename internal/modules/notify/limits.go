package notify

import (
	"context"
	"strconv"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// BillingPermission names the people who hear about the plan and payments:
// workspace owners and admins (and custom roles allowed to change the
// settings, which include billing).
const BillingPermission = "settings.update"

// ApproachingPercent is the share of a limit that sends
// plan.limit_approaching.
const ApproachingPercent = 80

// limitNames are the limits' names in the notification text.
var limitNames = map[string][2]string{
	"contacts":             {"kişi", "contacts"},
	"storage_bytes":        {"depolama", "storage"},
	"ai_credits_per_month": {"yapay zekâ kredisi", "AI credits"},
	"api_calls_per_month":  {"API çağrısı", "API calls"},
}

// PlanLimit tells the billing people that the context tenant used used of
// max of resource in the billing period starting at period: at
// ApproachingPercent plan.limit_approaching, when a request was refused
// (reached) plan.limit_reached. Each level is sent once per limit and
// period: the marker (plan_limit_notices) is read first and, only when
// missing, written together with the notification in tx, so retries and concurrent requests do not
// repeat it. Below the threshold, or without a limit, it does nothing.
func PlanLimit(ctx context.Context, tx outbox.DBTX, resource string, used, limit int64, period time.Time, reached bool) error {
	if limit <= 0 {
		return nil
	}
	kind, level := PlanLimitReached, "reached"
	if !reached {
		if used*100 < limit*ApproachingPercent {
			return nil
		}
		kind, level = PlanLimitApproaching, "approaching"
	}
	q := db.New(tx)
	sent, err := q.PlanLimitNoticeExists(ctx, db.PlanLimitNoticeExistsParams{Resource: resource, PeriodStart: period, Level: level})
	if err != nil || sent {
		return err
	}
	n, err := q.InsertPlanLimitNotice(ctx, db.InsertPlanLimitNoticeParams{Resource: resource, PeriodStart: period,
		Level: level, Used: used, Max: limit})
	if err != nil || n == 0 {
		return err
	}
	names, ok := limitNames[resource]
	if !ok {
		names = [2]string{resource, resource}
	}
	usedS, maxS := strconv.FormatInt(used, 10), strconv.FormatInt(limit, 10)
	if resource == "storage_bytes" {
		usedS, maxS = humanBytes(used), humanBytes(limit)
	}
	key := "plan:" + level + ":" + resource + ":" + period.UTC().Format(time.RFC3339)
	return Send(ctx, tx, Event{Kind: kind, Permission: BillingPermission, Link: "/settings/plan", Key: key,
		GroupKey: "plan:" + resource,
		Params:   map[string]string{"resource.tr": names[0], "resource.en": names[1], "used": usedS, "limit": maxS},
		Data:     map[string]string{"resource": resource, "level": level}})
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
