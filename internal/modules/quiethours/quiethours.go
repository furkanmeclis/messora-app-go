// Package quiethours holds the workspace's quiet hours (docs/NOTIFICATIONS.md
// "Workspace quiet hours"): a daily window in the workspace time zone on
// chosen days. Campaign sends and automation messages that fall inside it
// wait until it ends; inbox replies, the AI's conversation replies,
// consent confirmations and API sends are not affected.
//
// A window belongs to the day it starts on: 22:00–08:00 on Friday runs from
// Friday 22:00 to Saturday 08:00. Times are wall-clock times in the zone,
// so a window keeps its hours across daylight saving time changes (and is
// an hour shorter or longer that night); a start or end that does not exist
// that day (the skipped hour) moves forward as Go's time.Date does.
package quiethours

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// settingsKey is the settings row of the quiet hours.
const settingsKey = "quiet_hours"

// PauseReason is the pause reason of a campaign waiting for quiet hours to
// end (it resumes by itself at the window's end).
const PauseReason = "quiet_hours"

// Days are the day names in time.Weekday order.
var Days = []string{"sun", "mon", "tue", "wed", "thu", "fri", "sat"}

// Settings are the workspace's quiet hours.
type Settings struct {
	Enabled bool `json:"enabled"`
	// Start and End are "HH:MM" in the workspace time zone; an End not
	// after Start ends on the next day.
	Start string `json:"start"`
	End   string `json:"end"`
	// Days are the days a window starts on (Days names).
	Days []string `json:"days"`
}

// Defaults are the initial quiet hours: off, 21:00–09:00 every day.
func Defaults() Settings {
	return Settings{Start: "21:00", End: "09:00", Days: []string{"mon", "tue", "wed", "thu", "fri", "sat", "sun"}}
}

// minutes parses "HH:MM".
func minutes(hm string) (int, bool) {
	if len(hm) != 5 || hm[2] != ':' {
		return 0, false
	}
	digit := func(i int) int { return int(hm[i] - '0') }
	for _, i := range []int{0, 1, 3, 4} {
		if hm[i] < '0' || hm[i] > '9' {
			return 0, false
		}
	}
	h, m := digit(0)*10+digit(1), digit(3)*10+digit(4)
	if h > 23 || m > 59 {
		return 0, false
	}
	return h*60 + m, true
}

// Validate checks s and puts its days in week order (Monday first).
func (s *Settings) Validate() error {
	start, ok := minutes(s.Start)
	if !ok {
		return apperr.Validation("start", "Use HH:MM (00:00–23:59).")
	}
	end, ok := minutes(s.End)
	if !ok {
		return apperr.Validation("end", "Use HH:MM (00:00–23:59).")
	}
	if start == end {
		return apperr.Validation("end", "The window must end at another time than it starts.")
	}
	var days []string
	for _, d := range []string{"mon", "tue", "wed", "thu", "fri", "sat", "sun"} {
		if slices.Contains(s.Days, d) {
			days = append(days, d)
		}
	}
	for _, d := range s.Days {
		if !slices.Contains(Days, d) {
			return apperr.Validation("days", "Unknown day "+d+".")
		}
	}
	if s.Enabled && len(days) == 0 {
		return apperr.Validation("days", "Choose at least one day.")
	}
	if days == nil {
		days = []string{}
	}
	s.Days = days
	return nil
}

// Window is one quiet window [Start, End).
type Window struct{ Start, End time.Time }

// windowOn is the window starting on the calendar day (y, m, d) in loc, if
// that day is chosen.
func (s Settings) windowOn(y int, m time.Month, d int, loc *time.Location) (Window, bool) {
	noon := time.Date(y, m, d, 12, 0, 0, 0, loc)
	if !slices.Contains(s.Days, Days[noon.Weekday()]) {
		return Window{}, false
	}
	start, ok1 := minutes(s.Start)
	end, ok2 := minutes(s.End)
	if !ok1 || !ok2 || start == end {
		return Window{}, false
	}
	ed := d
	if end <= start {
		ed++
	}
	w := Window{Start: time.Date(y, m, d, start/60, start%60, 0, 0, loc), End: time.Date(y, m, ed, end/60, end%60, 0, 0, loc)}
	return w, w.End.After(w.Start)
}

// windows lists the windows starting from the day before t (in loc) for
// n days, in order. A window is shorter than a day, so they never overlap;
// one that touches the previous one (the zone's clock jumped) is merged.
func (s Settings) windows(t time.Time, loc *time.Location, n int) []Window {
	l := t.In(loc)
	var out []Window
	for off := -1; off < n; off++ {
		w, ok := s.windowOn(l.Year(), l.Month(), l.Day()+off, loc)
		if !ok {
			continue
		}
		if k := len(out); k > 0 && !w.Start.After(out[k-1].End) {
			out[k-1].End = maxTime(out[k-1].End, w.End)
			continue
		}
		out = append(out, w)
	}
	return out
}

func maxTime(a, b time.Time) time.Time {
	if a.After(b) {
		return a
	}
	return b
}

// Active reports whether now is inside a window and, if so, when it ends.
func (s Settings) Active(now time.Time, loc *time.Location) (time.Time, bool) {
	w, ok := s.Next(now, loc)
	if !ok || now.Before(w.Start) {
		return time.Time{}, false
	}
	return w.End, true
}

// Next is the window in effect at now, else the next one within a week.
func (s Settings) Next(now time.Time, loc *time.Location) (Window, bool) {
	if !s.Enabled {
		return Window{}, false
	}
	// Nine days: yesterday's window may still run, and a merged chain may
	// reach past a week.
	for _, w := range s.windows(now, loc, 9) {
		if now.Before(w.End) {
			return w, true
		}
	}
	return Window{}, false
}

// Load reads the context tenant's quiet hours (the defaults when unset).
func Load(ctx context.Context, q db.Querier) (Settings, error) {
	out := Defaults()
	raw, err := q.GetSetting(ctx, settingsKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return Defaults(), fmt.Errorf("quiet hours: corrupt settings: %w", err)
	}
	return out, nil
}

// save validates and stores s in q's transaction.
func save(ctx context.Context, q db.Querier, s Settings, by *uuid.UUID) (Settings, error) {
	if err := s.Validate(); err != nil {
		return s, err
	}
	b, _ := json.Marshal(s)
	return s, q.UpsertSetting(ctx, db.UpsertSettingParams{Key: settingsKey, Value: b, UpdatedBy: by})
}

// cacheTTL bounds how long another process (the worker) uses quiet hours
// older than a change made through the API.
const cacheTTL = 15 * time.Second

// Service answers whether the context tenant is in quiet hours now.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	zone func(ctx context.Context) string
	now  func() time.Time
	log  *slog.Logger
	// cache is the tenant's settings and zone (per service, so test
	// harnesses with the same tenant ID never share it).
	cache *tenant.Cache[cached]
}

type cached struct {
	s   Settings
	loc *time.Location
}

// New returns the service; zone is the workspace time zone (IANA name).
func New(pool *pgxpool.Pool, zone func(ctx context.Context) string, log *slog.Logger) *Service {
	if log == nil {
		log = slog.Default()
	}
	return &Service{pool: pool, q: db.New(pool), zone: zone, now: time.Now, log: log, cache: tenant.NewCache[cached](cacheTTL)}
}

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

// Now is the service's clock.
func (s *Service) Now() time.Time { return s.now() }

// Location loads the IANA zone name (UTC when unknown or empty).
func Location(name string) *time.Location {
	if name == "" {
		return time.UTC
	}
	loc, err := time.LoadLocation(name)
	if err != nil {
		return time.UTC
	}
	return loc
}

func (s *Service) zoneName(ctx context.Context) string {
	if s.zone == nil {
		return "UTC"
	}
	if z := s.zone(ctx); z != "" {
		return z
	}
	return "UTC"
}

func (s *Service) current(ctx context.Context) (cached, error) {
	if v, ok := s.cache.Get(ctx); ok {
		return v, nil
	}
	st, err := Load(ctx, s.q)
	if err != nil {
		return cached{}, err
	}
	v := cached{s: st, loc: Location(s.zoneName(ctx))}
	s.cache.Set(ctx, v)
	return v, nil
}

// Until reports whether the context tenant is inside a quiet window now
// and when it ends. A read error is logged and counts as not quiet: quiet
// hours defer sends, they never lose them, and failing open keeps the
// sends flowing.
func (s *Service) Until(ctx context.Context) (time.Time, bool) {
	if s == nil {
		return time.Time{}, false
	}
	c, err := s.current(ctx)
	if err != nil {
		s.log.WarnContext(ctx, "read the quiet hours; sending", "err", err)
		return time.Time{}, false
	}
	return c.s.Active(s.now(), c.loc)
}

// Invalidate drops the context tenant's cached settings.
func (s *Service) Invalidate(ctx context.Context) { s.cache.Invalidate(ctx) }
