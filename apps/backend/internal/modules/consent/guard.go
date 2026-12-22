package consent

import (
	"context"
	"sync/atomic"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// MarketingGuard is the İYS extension point: the main app installs the
// İYS module here at start. Rule and Statuses are called only for
// in-scope recipients of a marketing message.
type MarketingGuard interface {
	Rule(ctx context.Context, q *db.Queries) (TurkeyRule, error)
	// Statuses returns the İYS status per +90 number (cache up to a day,
	// else a provider call); a number missing from the map could not be
	// looked up.
	Statuses(ctx context.Context, q *db.Queries, phones []string) (map[string]IYSStatus, error)
}

// CachedStatuses is optionally implemented by a guard: the statuses in its
// cache only, whatever their age, without calling the provider (the last
// check right before Meta).
type CachedStatuses interface {
	CachedStatuses(ctx context.Context, q *db.Queries, phones []string) (map[string]IYSStatus, error)
}

type noGuard struct{}

func (noGuard) Rule(context.Context, *db.Queries) (TurkeyRule, error) { return TurkeyRule{}, nil }
func (noGuard) Statuses(context.Context, *db.Queries, []string) (map[string]IYSStatus, error) {
	return map[string]IYSStatus{}, nil
}

type guardBox struct{ g MarketingGuard }

var guard atomic.Pointer[guardBox]

// SetMarketingGuard installs the guard (one per process; nil removes it).
func SetMarketingGuard(g MarketingGuard) {
	if g == nil {
		guard.Store(nil)
		return
	}
	guard.Store(&guardBox{g: g})
}

// Guard is the installed guard, or one that changes nothing.
func Guard() MarketingGuard {
	if b := guard.Load(); b != nil {
		return b.g
	}
	return noGuard{}
}
