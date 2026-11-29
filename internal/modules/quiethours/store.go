package quiethours

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// settingsKey is the workspace setting (settings table, one per tenant).
const settingsKey = "quiet_hours"

// Load reads the setting (Defaults when never saved or unreadable).
func Load(ctx context.Context, q db.Querier) (Settings, error) {
	raw, err := q.GetSetting(ctx, settingsKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return Defaults(), nil
	}
	if err != nil {
		return Defaults(), err
	}
	out := Defaults()
	if err := json.Unmarshal(raw, &out); err != nil {
		return Defaults(), fmt.Errorf("quiet hours: corrupt setting: %w", err)
	}
	if out.Validate() != nil {
		return Defaults(), nil
	}
	return out.Normalized(), nil
}

// Save validates and stores s inside q's transaction (audited by the
// caller). Call Invalidate after the commit.
func Save(ctx context.Context, q db.Querier, s Settings, by *uuid.UUID) (Settings, error) {
	if err := s.Validate(); err != nil {
		return s, err
	}
	s = s.Normalized()
	b, _ := json.Marshal(s)
	return s, q.UpsertSetting(ctx, db.UpsertSettingParams{Key: settingsKey, Value: b, UpdatedBy: by})
}

var cache = tenant.NewCache[Settings](10 * time.Second)

// Cached is Load with a 10 s cache per tenant (every campaign tick and
// automation send reads it).
func Cached(ctx context.Context, q db.Querier) (Settings, error) {
	if v, ok := cache.Get(ctx); ok {
		return v, nil
	}
	v, err := Load(ctx, q)
	if err != nil {
		return v, err
	}
	cache.Set(ctx, v)
	return v, nil
}

// Invalidate drops the cache (of every tenant; changes are rare).
func Invalidate() { cache.Clear() }

// Gate says whether a campaign or automation send at now must wait: quiet
// is true inside the workspace's window, until is then its end.
type Gate func(ctx context.Context, now time.Time) (until time.Time, quiet bool, err error)

// NewGate is the gate of the stored setting in the workspace's time zone
// (tz returns its name).
func NewGate(q db.Querier, tz func(ctx context.Context) (string, error)) Gate {
	return func(ctx context.Context, now time.Time) (time.Time, bool, error) {
		s, err := Cached(ctx, q)
		if err != nil || !s.Enabled {
			return now, false, err
		}
		name, err := tz(ctx)
		if err != nil {
			return now, false, err
		}
		until, quiet := s.Bind(Location(name)).Until(now)
		return until, quiet, nil
	}
}
