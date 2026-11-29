package settings

import (
	"context"
	"net/http"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/quiethours"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// QuietHoursGate is the quiet hours check of campaigns and automations:
// the stored window in the workspace's default time zone.
func (s *Store) QuietHoursGate(q db.Querier) quiethours.Gate {
	return quiethours.NewGate(q, func(ctx context.Context) (string, error) {
		v, err := s.Get(ctx)
		return v.DefaultTimezone, err
	})
}

func quietHoursAPI(s quiethours.Settings, tz string, now time.Time) api.QuietHours {
	days := make([]api.QuietHoursWeekday, len(s.Weekdays))
	for i, d := range s.Weekdays {
		days[i] = api.QuietHoursWeekday(d)
	}
	w := s.Bind(quiethours.Location(tz))
	at := func(t time.Time) *time.Time {
		if t.IsZero() {
			return nil
		}
		t = t.UTC()
		return &t
	}
	return api.QuietHours{Enabled: s.Enabled, Start: s.Start, End: s.End, Weekdays: days, Timezone: tz,
		Active: w.Inside(now), NextWindowStart: at(w.NextStart(now)), NextWindowEnd: at(w.NextEnd(now))}
}

// GetQuietHoursSettings implements api.ServerInterface.
func (h *Handler) GetQuietHoursSettings(w http.ResponseWriter, r *http.Request) {
	ws, err := h.store.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	s, err := quiethours.Load(r.Context(), db.New(h.pool))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, quietHoursAPI(s, ws.DefaultTimezone, time.Now()))
}

// UpdateQuietHoursSettings implements api.ServerInterface.
func (h *Handler) UpdateQuietHoursSettings(w http.ResponseWriter, r *http.Request) {
	var req api.QuietHoursSettings
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if req.Weekdays == nil {
		httpx.WriteError(w, r, apperr.Validation("weekdays", "Choose the weekdays (an empty list for none)."), h.log)
		return
	}
	in := quiethours.Settings{Enabled: req.Enabled, Start: req.Start, End: req.End, Weekdays: make([]string, len(req.Weekdays))}
	for i, d := range req.Weekdays {
		in.Weekdays[i] = string(d)
	}
	if err := in.Validate(); err != nil {
		httpx.WriteError(w, r, apperr.Validation("", err.Error()+"."), h.log)
		return
	}
	ws, err := h.store.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	actor := principal.From(r.Context())
	var saved quiethours.Settings
	err = inTx(r.Context(), h.pool, func(q *db.Queries) error {
		old, err := quiethours.Load(r.Context(), q)
		if err != nil {
			return err
		}
		if saved, err = quiethours.Save(r.Context(), q, in, &actor.ID); err != nil {
			return err
		}
		return audit.Record(r.Context(), q, audit.Entry{Action: "settings.quiet_hours_update", EntityType: "settings",
			Changes: map[string]any{"before": old, "after": saved}})
	})
	quiethours.Invalidate()
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, quietHoursAPI(saved, ws.DefaultTimezone, time.Now()))
}
